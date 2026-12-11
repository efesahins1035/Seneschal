// MCP (Model Context Protocol) istemcisi: sahibinin Ayarlar'dan ekledigi sunucularin araclari (SENESCHAL.md 3.3,
// "entegrasyonlar mumkun oldugunca MCP uzerinden"). Bagimliliksiz, stdio uzerinden satir satir JSON-RPC 2.0.
//   - Aktarim: yerel program (stdio) ya da uzak adres (Streamable HTTP; satir "ad: https://..."), bkz. McpHttpSunucu.
//   - Sunucuyu sahibi ekler (ayar) ya da zihin mcp_kur ile ONERIR: komutun tamami sahibine gosterilir, onaylarsa listeye
//     eklenir (SENESCHAL.md 3.3 "yeni bir entegrasyon gerekiyorsa kendisi kurar"). Yalniz sahibin mesajina cevapta;
//     bir olay (e-posta, sayfa) yuzunden kurulum istenemez. Var olan satiri degistiremez, silemez.
//   - Araclar iki genel yetenekle kullanilir: mcp_araclari (listele) ve mcp_cagir (cagir). Cagri yetki kapisindan gecer
//     (Ayarlar -> Guvenlik: "MCP araclari", varsayilan "sor"). Sahibi isteyince, sunucunun salt okunur dedigi arac sorulmaz.
//   - Sonuc dis icerik sayilir: modele guvenilmez cerceveyle gider (tools.js 'dis').
import { spawn } from 'node:child_process';
import { log } from '../core/log.js';

export const PROTOKOL = '2025-06-18';
const ZAMAN_ASIMI = 60e3;
const SONUC_SINIRI = 12000; // modele giden metin

// "ad: komut arg1 "iki kelime" arg3" satirlari -> [{ ad, komut, argumanlar }]
export function satirlariCoz(liste = []) {
  const out = [];
  for (const raw of liste) {
    const s = String(raw || '').trim();
    if (!s || s.startsWith('#')) continue;
    const m = /^([\p{L}\p{N}_-]{1,32})\s*:\s*(.+)$/u.exec(s);
    if (!m) continue;
    const parcalar = [...m[2].matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((x) => x[1] ?? x[2] ?? x[3]);
    if (!parcalar.length) continue;
    if (out.some((o) => o.ad === m[1])) continue;
    out.push({ ad: m[1], komut: parcalar[0], argumanlar: parcalar.slice(1) });
  }
  return out;
}

// mcp_kur tarifi: dogrular, Ayarlar'a eklenecek satiri doner. Gecersizse hata (sahibine sorulmaz).
export const EN_COK_SUNUCU = 10;
const GIZLI = /((?<![A-Za-z0-9])sk[-_][A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{10,}|xox[abp]-|AKIA[0-9A-Z]{12,}|(api[_-]?key|token|secret|password|sifre|şifre)\s*[=:])/i;
export function kurulumSatiri({ ad, komut } = {}, mevcut = []) {
  const a = String(ad || '').trim();
  const k = String(komut || '').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\p{N}_-]{1,32}$/u.test(a)) throw new Error('Sunucu adı kısa olmalı: harf, rakam, - ve _ (ör. github).');
  if (!k) throw new Error('Komut boş.');
  if (k.length > 260) throw new Error('Komut çok uzun (en fazla 260 harf).');
  if (/[&|;<>`\r\n]|\$\(/.test(k)) throw new Error('Komutta zincirleme ya da yönlendirme olamaz (&, |, ;, <, >): yalnız tek bir program ve argümanları.');
  if (GIZLI.test(k)) throw new Error('Komuta anahtar ya da şifre yazma; sahibine Ayarlar → Kanallar → MCP → Anahtarlar’a eklemesini söyle.');
  if (uzakMi(k) && (k.includes(' ') || !uzakAdresUygun(k))) throw new Error('Uzak sunucu tek bir https adresi olmalı (ör. https://ornek.com/mcp).');
  const satir = `${a}: ${k}`;
  const t = satirlariCoz([satir])[0];
  if (!t) throw new Error('Komut çözülemedi.');
  const var_ = satirlariCoz(mevcut);
  if (var_.some((x) => x.ad === a)) throw new Error(`"${a}" adlı bir sunucu zaten var; başka bir ad seç ya da var olanı kullan.`);
  if (var_.length >= EN_COK_SUNUCU) throw new Error(`En fazla ${EN_COK_SUNUCU} MCP sunucusu olabilir; sahibin Ayarlar → Kanallar → MCP'den birini kaldırmalı.`);
  return { satir, tanim: t };
}

export class McpSunucu {
  // env: bu sunucuya ozel anahtarlar (mcp-anahtar.js); yalniz bu surecin ortamina girer
  constructor({ ad, komut, argumanlar = [], env = {}, surum = '0', spawnFn = spawn, onDustu = null }) {
    Object.assign(this, { ad, komut, argumanlar, env, surum, spawnFn, onDustu });
    this.durum = { ok: null, hata: null };
    this.araclar = [];
    this.bekleyen = new Map();
    this.sira = 0;
    this.tampon = '';
  }

  async baslat() {
    // Windows'ta npx/uvx gibi .cmd sarmalayicilari shell olmadan calismaz
    // cmd.exe acikca cagrilir (shell:true argumanlari kacirmadan birlestirir); bosluklu/ozel karakterli olanlar tirnaklanir
    const cmd = process.platform === 'win32' && !/\.exe$/i.test(this.komut);
    const q = (a) => (/[\s"&|<>^()%!]/.test(a) ? `"${String(a).replace(/"/g, '""')}"` : String(a));
    const opts = { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, ...(Object.keys(this.env || {}).length ? { env: { ...process.env, ...this.env } } : {}) };
    this.proc = cmd
      ? this.spawnFn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${[this.komut, ...this.argumanlar].map(q).join(' ')}"`], { ...opts, windowsVerbatimArguments: true })
      : this.spawnFn(this.komut, this.argumanlar, opts);
    this.proc.stdout.setEncoding?.('utf8');
    this.proc.stdout.on('data', (d) => this.#oku(String(d)));
    this.proc.stderr?.on?.('data', () => {}); // sunucu gunlugu: okunmazsa boru dolar
    this.proc.on('exit', (code) => this.#bitti(`sunucu kapandı (çıkış ${code})`));
    this.proc.on('error', (e) => this.#bitti(e.message));
    try {
      const init = await this.istek('initialize', { protocolVersion: PROTOKOL, capabilities: {}, clientInfo: { name: 'seneschal', version: this.surum } });
      this.bilgi = init?.serverInfo || null;
      this.bildir('notifications/initialized');
      await this.yenile();
      this.durum = { ok: true, hata: null };
    } catch (e) {
      this.durdur();
      this.durum = { ok: false, hata: e.message };
    }
    return this.durum;
  }

  async yenile() {
    const all = [];
    let cursor;
    for (let i = 0; i < 20; i++) {
      const r = await this.istek('tools/list', cursor ? { cursor } : {});
      all.push(...(r?.tools || []));
      cursor = r?.nextCursor;
      if (!cursor) break;
    }
    this.araclar = all.filter((t) => t && typeof t.name === 'string').slice(0, 200);
    return this.araclar;
  }

  arac(ad) { return this.araclar.find((t) => t.name === ad) || null; }
  saltOkunur(ad) { return this.arac(ad)?.annotations?.readOnlyHint === true; }

  async cagir(ad, args = {}) {
    if (!this.durum.ok) throw new Error(`${this.ad} bağlı değil${this.durum.hata ? `: ${this.durum.hata}` : ''}`);
    if (!this.arac(ad)) throw new Error(`${this.ad} sunucusunda "${ad}" diye bir araç yok. Önce mcp_araclari ile bak.`);
    return sonucMetni(await this.cagirHam(ad, args));
  }
  // Ham tools/call sonucu (izleme duyusu yapili icerigi okur; senses/mcp-izle.js)
  async cagirHam(ad, args = {}) {
    if (!this.durum.ok) throw new Error(`${this.ad} bağlı değil${this.durum.hata ? `: ${this.durum.hata}` : ''}`);
    if (!this.arac(ad)) throw new Error(`${this.ad} sunucusunda "${ad}" diye bir araç yok. Önce mcp_araclari ile bak.`);
    return this.istek('tools/call', { name: ad, arguments: args && typeof args === 'object' ? args : {} });
  }

  istek(method, params) {
    const id = ++this.sira;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.bekleyen.delete(id); reject(new Error(`${method}: ${ZAMAN_ASIMI / 1000} sn içinde cevap yok`)); }, ZAMAN_ASIMI);
      t.unref?.();
      this.bekleyen.set(id, { resolve, reject, t });
      try { this.#yaz({ jsonrpc: '2.0', id, method, params }); } catch (e) { clearTimeout(t); this.bekleyen.delete(id); reject(e); }
    });
  }
  bildir(method, params) { try { this.#yaz({ jsonrpc: '2.0', method, ...(params ? { params } : {}) }); } catch { /* kapali */ } }

  #yaz(obj) {
    if (!this.proc?.stdin?.writable) throw new Error(`${this.ad} kapalı`);
    this.proc.stdin.write(`${JSON.stringify(obj)}\n`);
  }

  #oku(parca) {
    this.tampon += parca;
    if (this.tampon.length > 8e6) { this.tampon = ''; return; } // bozuk sunucu: bellek sismesin
    let i;
    while ((i = this.tampon.indexOf('\n')) >= 0) {
      const satir = this.tampon.slice(0, i).trim();
      this.tampon = this.tampon.slice(i + 1);
      if (!satir) continue;
      let m;
      try { m = JSON.parse(satir); } catch { continue; }
      if (m.id != null && this.bekleyen.has(m.id) && ('result' in m || 'error' in m)) {
        const b = this.bekleyen.get(m.id);
        this.bekleyen.delete(m.id);
        clearTimeout(b.t);
        if (m.error) b.reject(new Error(String(m.error.message || 'MCP hatası').slice(0, 300)));
        else b.resolve(m.result);
      } else if (m.id != null && m.method) {
        // Sunucudan istek (sampling, roots...): desteklemiyoruz; acikca reddet ki beklemesin
        try { this.#yaz({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Desteklenmiyor' } }); } catch { /* kapali */ }
      } else if (m.method === 'notifications/tools/list_changed') {
        this.yenile().catch(() => {});
      }
    }
  }

  #bitti(neden) {
    for (const b of this.bekleyen.values()) { clearTimeout(b.t); b.reject(new Error(neden)); }
    this.bekleyen.clear();
    const calisiyordu = this.durum.ok === true;
    if (calisiyordu) log.warn(`MCP ${this.ad}: ${neden}`);
    this.durum = { ok: false, hata: neden };
    if (calisiyordu) this.onDustu?.(this); // beklenmedik dusus: yonetici yeniden baglar (bilerek durdurmada degil)
  }

  durdur() {
    this.durum = { ok: false, hata: 'durduruldu' }; // bilerek kapatildi: uyari yazilmaz
    try { this.proc?.stdin?.end(); } catch { /* */ }
    try { this.proc?.kill(); } catch { /* */ }
  }
}

// Uzak sunucu (Streamable HTTP, MCP 2025-06-18): satir "ad: https://..." ise. Her JSON-RPC mesaji bir POST;
// cevap ya JSON ya da SSE akisi. Oturum kimligi (Mcp-Session-Id) sunucu verirse sonraki isteklere eklenir.
// Anahtarlar burada HTTP basligidir: ad.BEARER=x -> "Authorization: Bearer x"; ad.X_Api_Key=y -> "X-Api-Key: y".
// Yalniz https (ya da bu bilgisayardaki http). Yonlendirme izlenmez (anahtar baska adrese gitmesin).
export const uzakMi = (komut) => /^https?:\/\//i.test(String(komut || ''));
export function uzakAdresUygun(u) {
  try {
    const x = new URL(u);
    if (x.protocol === 'https:') return true;
    return x.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(x.hostname);
  } catch { return false; }
}
export function basliklar(env = {}) {
  const h = {};
  for (const [k, v] of Object.entries(env || {})) {
    if (/^bearer$/i.test(k)) h.Authorization = `Bearer ${v}`;
    else h[k.replace(/_/g, '-')] = String(v);
  }
  return h;
}

export class McpHttpSunucu extends McpSunucu {
  constructor({ fetchFn = fetch, ...o }) {
    super(o);
    this.url = o.komut;
    this.fetchFn = fetchFn;
    this.oturum = null;
    this.ac = new AbortController();
  }

  async baslat() {
    try {
      if (!uzakAdresUygun(this.url)) throw new Error('Uzak MCP adresi https olmalı (ya da bu bilgisayardaki http).');
      this.ac = new AbortController();
      this.oturum = null;
      this.surumBasligi = null;
      const init = await this.istek('initialize', { protocolVersion: PROTOKOL, capabilities: {}, clientInfo: { name: 'seneschal', version: this.surum } });
      this.bilgi = init?.serverInfo || null;
      this.surumBasligi = init?.protocolVersion || PROTOKOL;
      await this.bildir('notifications/initialized');
      await this.yenile();
      this.durum = { ok: true, hata: null };
    } catch (e) {
      this.durdur();
      this.durum = { ok: false, hata: e.message };
    }
    return this.durum;
  }

  #baslik() {
    return {
      ...basliklar(this.env),
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...(this.oturum ? { 'Mcp-Session-Id': this.oturum } : {}),
      ...(this.surumBasligi ? { 'MCP-Protocol-Version': this.surumBasligi } : {}),
    };
  }

  async #gonder(mesaj) {
    const r = await this.fetchFn(this.url, { method: 'POST', headers: this.#baslik(), body: JSON.stringify(mesaj), redirect: 'error', signal: AbortSignal.any([AbortSignal.timeout(ZAMAN_ASIMI), this.ac.signal]) });
    const sid = r.headers?.get?.('mcp-session-id');
    if (sid) this.oturum = sid;
    if (r.status === 404 && this.oturum && mesaj.method !== 'initialize') {
      // Oturum dustu: yonetici yeniden baglar
      const calisiyordu = this.durum.ok === true;
      this.durum = { ok: false, hata: 'oturum sona erdi' };
      if (calisiyordu) this.onDustu?.(this);
    }
    if (r.status === 401 || r.status === 403) throw new Error(`${this.ad}: yetki yok (HTTP ${r.status}); anahtarı Ayarlar → Kanallar → MCP → Anahtarlar'da kontrol et`);
    if (!r.ok && r.status !== 202) throw new Error(`${this.ad}: HTTP ${r.status}`);
    return r;
  }

  async istek(method, params) {
    const id = ++this.sira;
    const r = await this.#gonder({ jsonrpc: '2.0', id, method, params });
    const tur = r.headers?.get?.('content-type') || '';
    const cevap = (m) => {
      if (m?.error) throw new Error(String(m.error.message || 'MCP hatası').slice(0, 300));
      return m?.result;
    };
    if (/text\/event-stream/i.test(tur)) {
      // SSE: bizim kimligimizle gelen cevaba kadar oku; araya giren sunucu istegini reddet, bildirimi isle
      const rd = r.body.getReader();
      const dec = new TextDecoder();
      let tampon = '';
      let boy = 0;
      try {
        for (;;) {
          const { value, done } = await rd.read();
          if (done) break;
          boy += value.length;
          if (boy > 8e6) throw new Error(`${this.ad}: cevap çok büyük`);
          tampon += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
          let i;
          while ((i = tampon.indexOf('\n\n')) >= 0) {
            const olay = tampon.slice(0, i);
            tampon = tampon.slice(i + 2);
            const veri = olay.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
            if (!veri) continue;
            let m;
            try { m = JSON.parse(veri); } catch { continue; }
            if (m.id === id && ('result' in m || 'error' in m)) return cevap(m);
            if (m.id != null && m.method) this.#gonder({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Desteklenmiyor' } }).catch(() => {});
            else if (m.method === 'notifications/tools/list_changed') this.yenile().catch(() => {});
          }
        }
      } finally { rd.cancel().catch(() => {}); }
      throw new Error(`${method}: cevap gelmeden akış bitti`);
    }
    const j = await r.json().catch(() => null);
    const m = Array.isArray(j) ? j.find((x) => x?.id === id) : j;
    if (!m) throw new Error(`${method}: anlaşılır cevap yok`);
    return cevap(m);
  }

  async bildir(method, params) {
    try { await this.#gonder({ jsonrpc: '2.0', method, ...(params ? { params } : {}) }); } catch { /* bildirim: cevap beklenmez */ }
  }

  durdur() {
    this.durum = { ok: false, hata: 'durduruldu' };
    const oturum = this.oturum;
    try { this.ac.abort(); } catch { /* */ }
    // Oturumu kapat (istege bagli; sunucu desteklemezse onemsiz)
    if (oturum) this.fetchFn(this.url, { method: 'DELETE', headers: { ...basliklar(this.env), 'Mcp-Session-Id': oturum }, redirect: 'error', signal: AbortSignal.timeout(5000) }).catch(() => {});
    this.oturum = null;
  }
}

// tools/call sonucu -> duz metin (resim/kaynak kisaca belirtilir)
export function sonucMetni(r) {
  const parcalar = (r?.content || []).map((c) => {
    if (c?.type === 'text') return String(c.text ?? '');
    if (c?.type === 'image') return '[görsel]';
    if (c?.type === 'resource') return c.resource?.text ? String(c.resource.text) : `[kaynak: ${c.resource?.uri || ''}]`;
    if (c?.type === 'resource_link') return `[bağlantı: ${c.uri || ''}]`;
    return '';
  }).filter(Boolean);
  if (!parcalar.length && r?.structuredContent) parcalar.push(JSON.stringify(r.structuredContent));
  let t = parcalar.join('\n').trim() || '(boş sonuç)';
  if (t.length > SONUC_SINIRI) t = `${t.slice(0, SONUC_SINIRI)}\n…(kısaltıldı)`;
  if (r?.isError) throw new Error(t.slice(0, 500));
  return t;
}

// Yeniden baglanma beklemeleri: cokunce once kisa, sonra seyrelir; arka arkaya 6 basarisizliktan sonra vazgecer
// (sahibi ayari degistirince ya da "Yeniden baglan" ile bastan kurulur)
export const BEKLEMELER = [5e3, 30e3, 2 * 60e3, 5 * 60e3, 15 * 60e3, 30 * 60e3];

// Butun sunucular: ayar degisince yeniden kurulur
export class Mcp {
  constructor({ surum = '0', spawnFn = spawn, fetchFn = fetch, beklemeler = BEKLEMELER, onDegisti = null } = {}) {
    Object.assign(this, { surum, spawnFn, fetchFn, beklemeler, onDegisti });
    this.sunucular = new Map();
    this.deneme = new Map(); // ad -> ust uste basarisiz deneme
    this.zamanlayici = new Map();
  }

  #yeni(t) {
    const o = { ...t, surum: this.surum, onDustu: (s) => this.#planla(t, s) };
    const s = uzakMi(t.komut) ? new McpHttpSunucu({ ...o, fetchFn: (...a) => this.fetchFn(...a) }) : new McpSunucu({ ...o, spawnFn: this.spawnFn });
    s.imza = JSON.stringify([t.komut, t.argumanlar || [], t.env || {}]);
    return s;
  }

  async #bagla(t) {
    const s = this.#yeni(t);
    this.sunucular.set(t.ad, s);
    await s.baslat();
    if (this.sunucular.get(t.ad) !== s) { s.durdur(); return; } // bu arada yeniden kuruldu
    if (s.durum.ok) { this.deneme.set(t.ad, 0); log.info(`MCP ${s.ad}: bağlı, ${s.araclar.length} araç`); }
    else { log.warn(`MCP ${s.ad}: ${s.durum.hata}`); this.#planla(t, s); }
  }

  #planla(t, s) {
    if (this.sunucular.get(t.ad) !== s || this.zamanlayici.has(t.ad)) return;
    const n = this.deneme.get(t.ad) || 0;
    this.onDegisti?.(this.durumu());
    if (n >= this.beklemeler.length) { log.warn(`MCP ${t.ad}: ${n} denemeden sonra vazgeçildi.`); return; }
    this.deneme.set(t.ad, n + 1);
    const z = setTimeout(async () => {
      this.zamanlayici.delete(t.ad);
      if (this.sunucular.get(t.ad) !== s) return;
      await this.#bagla(t);
      this.onDegisti?.(this.durumu());
    }, this.beklemeler[n]);
    z.unref?.();
    this.zamanlayici.set(t.ad, z);
  }

  // Tanimi (komut, argumanlar, anahtarlar) degismeyen calisan sunucuya dokunulmaz: biri eklenince digerleri
  // yeniden baslamaz, suren cagrilari kesilmez. Degisen ve silinen durdurulur, yeni ve degisen baglanir.
  async kur(tanimlar) {
    const imza = (t) => JSON.stringify([t.komut, t.argumanlar || [], t.env || {}]);
    const yeni = new Map(tanimlar.map((t) => [t.ad, t]));
    for (const [ad, s] of [...this.sunucular]) {
      const t = yeni.get(ad);
      if (t && s.durum.ok && s.imza === imza(t)) continue;
      clearTimeout(this.zamanlayici.get(ad));
      this.zamanlayici.delete(ad);
      this.deneme.delete(ad);
      s.durdur();
      this.sunucular.delete(ad);
    }
    await Promise.allSettled(tanimlar.filter((t) => !this.sunucular.has(t.ad)).map((t) => this.#bagla(t)));
    // Sira ayarlardaki gibi
    this.sunucular = new Map(tanimlar.filter((t) => this.sunucular.has(t.ad)).map((t) => [t.ad, this.sunucular.get(t.ad)]));
    return this.durumu();
  }

  sunucu(ad) { return this.sunucular.get(String(ad || '')) || null; }
  durumu() { return [...this.sunucular.values()].map((s) => ({ ad: s.ad, ok: s.durum.ok, hata: s.durum.hata, arac: s.araclar.length })); }
  bagli() { return [...this.sunucular.values()].filter((s) => s.durum.ok); }
  durdur() {
    for (const z of this.zamanlayici.values()) clearTimeout(z);
    this.zamanlayici.clear();
    for (const s of this.sunucular.values()) s.durdur();
    this.sunucular.clear();
  }
}

// Zihne verilen kisa liste (baglam): sunucu adi ve arac adlari
export function mcpMetni(mcp) {
  const b = mcp?.bagli?.() || [];
  if (!b.length) return '';
  // Anahtarlarin degeri degil, yalniz hangi degiskenlerin tanimli oldugu
  const anahtar = (s) => { const k = Object.keys(s.env || {}); return k.length ? `; anahtar: ${k.join(', ')}` : ''; };
  return `- MCP sunucuları (araçları mcp_araclari ile gör, mcp_cagir ile kullan): ${b.map((s) => `${s.ad} (${s.araclar.slice(0, 12).map((t) => t.name).join(', ')}${s.araclar.length > 12 ? ', …' : ''}${anahtar(s)})`).join('; ')}.`;
}
