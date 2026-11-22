// MCP (Model Context Protocol) istemcisi: sahibinin Ayarlar'dan ekledigi sunucularin araclari (SENESCHAL.md 3.3,
// "entegrasyonlar mumkun oldugunca MCP uzerinden"). Bagimliliksiz, stdio uzerinden satir satir JSON-RPC 2.0.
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
    const r = await this.istek('tools/call', { name: ad, arguments: args && typeof args === 'object' ? args : {} });
    return sonucMetni(r);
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
  constructor({ surum = '0', spawnFn = spawn, beklemeler = BEKLEMELER, onDegisti = null } = {}) {
    Object.assign(this, { surum, spawnFn, beklemeler, onDegisti });
    this.sunucular = new Map();
    this.deneme = new Map(); // ad -> ust uste basarisiz deneme
    this.zamanlayici = new Map();
  }

  #yeni(t) { return new McpSunucu({ ...t, surum: this.surum, spawnFn: this.spawnFn, onDustu: (s) => this.#planla(t, s) }); }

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

  async kur(tanimlar) {
    this.durdur();
    this.deneme.clear();
    await Promise.allSettled(tanimlar.map((t) => this.#bagla(t)));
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
