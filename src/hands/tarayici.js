// El: Seneschal'in kendi tarayicisi (Chromium, puppeteer). Sayfayi gercek tarayicidaki gibi acar: JavaScript calisir,
// metni, kaynagi ve ekran goruntusunu alir, baglanti izler, arar. Sahibin tarayicisi ve oturumlari degildir: ayri profil.
// Sinirlar: yerel ag ve Seneschal'in kendi paneli acilmaz (sayfanin icinden istek de), indirme yok, sifre alanina yazilmaz.
// Tiklama ve yazma (form, dugme) her zaman yetki kapisindan gecer (tools.js). Sayfa icerigi guvenilmez veridir.
import path from 'node:path';
import fs from 'node:fs';

const BOSTA_KAPAT_MS = 10 * 60e3;
const SAYFA_MS = 30000;
const SEKME_EN_COK = 8;

// Yerel ve ozel ag: Seneschal'in paneli (127.0.0.1) ve evdeki cihazlar sayfadan ya da modelden acilmaz
export function guvenliUrl(u) {
  let x;
  try { x = new URL(String(u)); } catch { return false; }
  if (['data:', 'blob:', 'about:'].includes(x.protocol)) return x.protocol !== 'about:' || x.href === 'about:blank';
  if (!['http:', 'https:'].includes(x.protocol)) return false;
  const h = x.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '0.0.0.0' || h === '::' || h === '::1') return false;
  const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 127 || a === 10 || a === 0 || (a === 169 && b === 254) || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127)) return false;
  }
  if (/^(fc|fd|fe80)/.test(h) && h.includes(':')) return false;
  if (/^::ffff:/.test(h)) return false;
  if (/^\d+$/.test(h)) return false; // 2130706433 = 127.0.0.1
  return true;
}

const kisalt = (s, n) => { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n)}\n…(kısaltıldı)` : s; };

export class Tarayici {
  // profil: ayri kullanici klasoru; exe: () => tarayici yolu; baslat: test icin (varsayilan puppeteer-core.launch)
  // bildir: sayfa degisince ({acik, url, baslik}) panelin yan penceresi icin (Efe, 2026-12-11: "yan pencereler Claude gibi")
  constructor({ profil, exe, baslat = null, bostaMs = BOSTA_KAPAT_MS, bildir = null } = {}) {
    this.bildir = bildir;
    this.profil = profil;
    this.exe = exe;
    this.baslat = baslat;
    this.bostaMs = bostaMs;
    this.browser = null;
    this.sayfa = null; // etkin sekme
    this.sekmeler = new Map(); // id -> sayfa (Efe, 2026-12-11: yan pencerede sekmeler, Claude gibi)
    this.aktif = null;
    this.sira = 0;
    this.zaman = null;
  }

  // yeni: yeni sekmede ac (en cok SEKME_EN_COK; en eskisi kapanir)
  async #ac({ yeni = false } = {}) {
    clearTimeout(this.zaman);
    this.zaman = setTimeout(() => { this.kapat().catch(() => {}); }, this.bostaMs);
    this.zaman.unref?.();
    if (!yeni && this.sayfa && !this.sayfa.isClosed?.()) return this.sayfa;
    if (!this.browser) {
      const exe = this.exe?.();
      if (!this.baslat && !exe) throw new Error('Tarayıcı bulunamadı (Chrome ya da Edge yok).');
      if (this.profil) fs.mkdirSync(this.profil, { recursive: true });
      const opt = { executablePath: exe, headless: true, userDataDir: this.profil, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu', '--lang=tr-TR'], defaultViewport: { width: 1280, height: 900 } };
      this.browser = this.baslat ? await this.baslat(opt) : await (await import('puppeteer-core')).default.launch(opt);
      this.browser.on?.('disconnected', () => { this.browser = null; this.sayfa = null; this.sekmeler.clear(); this.aktif = null; });
      // Indirme yok: sayfa dosya indiremez (indirme ayri bir istek ve izin konusudur)
      try { const s = await this.browser.target().createCDPSession(); await s.send('Browser.setDownloadBehavior', { behavior: 'deny' }); } catch { /* eski surum */ }
    }
    const p = await this.browser.newPage();
    await p.setRequestInterception(true);
    p.on('request', (r) => (guvenliUrl(r.url()) ? r.continue() : r.abort('blockedbyclient')).catch?.(() => {}));
    p.on('dialog', (d) => d.dismiss().catch(() => {})); // alert/confirm sayfayi kilitlemesin
    const id = ++this.sira;
    this.sekmeler.set(id, p);
    p.on('close', () => this.#sekmeGitti(id));
    p.on('load', () => this.#degisti()); // sahibin tiklamasi ya da sayfanin kendi yonlendirmesi: sekme seridi tazelenir
    while (this.sekmeler.size > SEKME_EN_COK) { const [eski] = this.sekmeler.keys(); await this.sekmeKapat(eski); }
    this.aktif = id;
    this.sayfa = p;
    return p;
  }

  #sekmeGitti(id) {
    if (!this.sekmeler.delete(id)) return;
    if (this.aktif === id) { const son = [...this.sekmeler.keys()].at(-1) ?? null; this.aktif = son; this.sayfa = son ? this.sekmeler.get(son) : null; }
    this.#degisti();
  }
  async sekmeKapat(id) {
    const p = this.sekmeler.get(Number(id));
    if (!p) return false;
    this.#sekmeGitti(Number(id));
    try { await p.close(); } catch { /* zaten kapali */ }
    if (!this.sekmeler.size) await this.kapat();
    return true;
  }
  async sekmeSec(id) {
    const p = this.sekmeler.get(Number(id));
    if (!p) throw new Error(`#${id} diye bir sekme yok.`);
    this.aktif = Number(id); this.sayfa = p;
    return `${await this.#baslik(p)}\n\n${await this.oku()}`;
  }

  // Sahibin dokunusu (yan pencere): izin kapisindan gecmez, cunku eli sahibin kendisi. Adres yine guvenliUrl'den gecer.
  #sahipSayfa(id) {
    const p = this.sekmeler.get(Number(id ?? this.aktif));
    if (!p || p.isClosed?.()) throw new Error('Sekme kapalı.');
    clearTimeout(this.zaman);
    this.zaman = setTimeout(() => { this.kapat().catch(() => {}); }, this.bostaMs);
    this.zaman.unref?.();
    return p;
  }
  #sonra(p) { setTimeout(() => this.#degisti(), 400).unref?.(); return p; }
  async sahipTikla(id, x, y) { const p = this.#sahipSayfa(id); await p.mouse.click(Number(x) || 0, Number(y) || 0); this.#sonra(p); }
  async sahipYaz(id, metin) { const p = this.#sahipSayfa(id); await p.keyboard.type(String(metin || '').slice(0, 2000)); }
  async sahipTus(id, tus) { const p = this.#sahipSayfa(id); await p.keyboard.press(String(tus)); this.#sonra(p); }
  async sahipKaydir(id, dy) { const p = this.#sahipSayfa(id); await p.mouse.wheel({ deltaY: Math.max(-4000, Math.min(4000, Number(dy) || 0)) }); }
  async sahipGeri(id) { const p = this.#sahipSayfa(id); await p.goBack({ waitUntil: 'domcontentloaded', timeout: SAYFA_MS }).catch(() => {}); this.#degisti(); }
  async sahipYenile(id) { const p = this.#sahipSayfa(id); await p.reload({ waitUntil: 'domcontentloaded', timeout: SAYFA_MS }).catch(() => {}); this.#degisti(); }
  // Adres cubugu: sema yoksa https eklenir; bosluklu yazi aramaya gider. yeni ya da hic sekme yoksa yeni sekme
  async sahipGit(id, adres, { yeni = false } = {}) {
    let u = String(adres || '').trim();
    if (!u) return;
    if (/\s/.test(u) || !/[.:]/.test(u)) u = `https://duckduckgo.com/?q=${encodeURIComponent(u)}`;
    else if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    if (!yeni && this.sekmeler.size) { const p = this.sekmeler.get(Number(id ?? this.aktif)); if (p) { this.aktif = Number(id ?? this.aktif); this.sayfa = p; } }
    await this.git(u, { yeni: yeni || !this.sekmeler.size });
    this.#degisti();
  }

  async #baslik(p) { this.#degisti(); return `Sayfa: ${await p.title().catch(() => '')} — ${p.url()}`; }

  // Yan pencere: tarayiciyi ACMADAN durum ve anlik goruntu (bosta sayacini da uzatmaz)
  async durum() {
    const sekmeler = [];
    for (const [id, p] of this.sekmeler) if (!p.isClosed?.()) sekmeler.push({ id, url: p.url(), baslik: await p.title().catch(() => '') });
    if (!sekmeler.length) return { acik: false, url: '', baslik: '', aktif: null, sekmeler: [] };
    const a = sekmeler.find((s) => s.id === this.aktif) || sekmeler.at(-1);
    return { acik: true, url: a.url, baslik: a.baslik, aktif: a.id, sekmeler };
  }
  // sekme verilmezse etkin sekme
  async anlik(sekme = null) {
    const p = this.sekmeler.get(Number(sekme ?? this.aktif));
    if (!p || p.isClosed?.()) return null;
    try { return await p.screenshot({ type: 'jpeg', quality: 60, encoding: 'binary' }); } catch { return null; }
  }
  // Model icin sekme listesi
  async sekmeListesi() {
    const d = await this.durum();
    if (!d.acik) return 'Açık sekme yok.';
    return d.sekmeler.map((s) => `#${s.id}${s.id === d.aktif ? ' (etkin)' : ''} ${s.baslik || '(başlıksız)'} — ${s.url}`).join('\n');
  }
  #degisti() { if (this.bildir) this.durum().then((d) => this.bildir(d)).catch(() => {}); }

  async git(url, { yeni = false } = {}) {
    if (!/^https?:\/\//i.test(String(url))) throw new Error('Yalnız http(s) adresi açılır.');
    if (!guvenliUrl(url)) throw new Error('Yerel ağ ya da bu bilgisayardaki adresler açılmaz.');
    const p = await this.#ac({ yeni });
    const r = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: SAYFA_MS });
    await p.waitForNetworkIdle?.({ idleTime: 500, timeout: 5000 }).catch(() => {});
    return { durum: r?.status?.() ?? null };
  }

  async ac(url, { yeni = false } = {}) {
    const { durum } = await this.git(url, { yeni });
    return `${await this.#baslik(this.sayfa)}${durum && durum >= 400 ? ` (HTTP ${durum})` : ''}\n\n${await this.oku()}`;
  }

  async oku(secici = null) {
    const p = await this.#ac();
    const r = await p.evaluate((sel) => {
      const kok = sel ? document.querySelector(sel) : document.body;
      if (!kok) return null;
      const metin = kok.innerText || '';
      const linkler = [...kok.querySelectorAll('a[href]')].map((a) => ({ t: (a.innerText || a.title || '').trim().replace(/\s+/g, ' ').slice(0, 80), h: a.href }))
        .filter((l) => l.t && /^https?:/.test(l.h)).slice(0, 40);
      return { metin, linkler };
    }, secici);
    if (!r) return `"${secici}" bulunamadı.`;
    const l = r.linkler.length ? `\n\nBağlantılar:\n${r.linkler.map((x) => `- ${x.t} → ${x.h}`).join('\n')}` : '';
    return `${kisalt(r.metin.replace(/\n{3,}/g, '\n\n').trim(), 8000)}${l}`;
  }

  async kaynak(secici = null) {
    const p = await this.#ac();
    const html = secici ? await p.evaluate((s) => document.querySelector(s)?.outerHTML ?? null, secici) : await p.content();
    if (html == null) return `"${secici}" bulunamadı.`;
    return `${await this.#baslik(p)}\n\n${kisalt(html, 15000)}`;
  }

  async goruntu({ tamSayfa = false } = {}) {
    const p = await this.#ac();
    const data = await p.screenshot({ type: 'png', fullPage: Boolean(tamSayfa), encoding: 'base64' });
    return { text: `${await this.#baslik(p)}\nEkran görüntüsü alındı; görsel bir sonraki mesajda.`, images: [{ mime: 'image/png', data }] };
  }

  // Bir baglantiyi izle (metniyle ya da seciciyle): yalniz <a href>; adres yine denetlenir
  async izle({ secici, metin }) {
    const p = await this.#ac();
    const href = await p.evaluate((sel, m) => {
      const a = sel ? document.querySelector(sel)?.closest('a[href]')
        : [...document.querySelectorAll('a[href]')].find((x) => (x.innerText || '').trim().toLocaleLowerCase('tr').includes(String(m).toLocaleLowerCase('tr')));
      return a?.href ?? null;
    }, secici ?? null, metin ?? '');
    if (!href) throw new Error('Böyle bir bağlantı bulunamadı; önce oku ile bağlantılara bak.');
    return this.ac(href);
  }

  // Tikla (dugme, sekme, form): yetki kapisindan gecmis olarak cagrilir
  async tikla({ secici, metin }) {
    const p = await this.#ac();
    const ok = await p.evaluate((sel, m) => {
      const el = sel ? document.querySelector(sel)
        : [...document.querySelectorAll('button, a, [role=button], input[type=submit], input[type=button], summary, label')]
          .find((x) => ((x.innerText || x.value || '').trim().toLocaleLowerCase('tr').includes(String(m).toLocaleLowerCase('tr'))));
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    }, secici ?? null, metin ?? '');
    if (!ok) throw new Error('Tıklanacak öğe bulunamadı.');
    await p.waitForNetworkIdle?.({ idleTime: 500, timeout: 8000 }).catch(() => {});
    return `${await this.#baslik(p)}\n\n${await this.oku()}`;
  }

  // Bir alana yaz: sifre ve kart alanlarina asla
  async yaz({ secici, metin, tus }) {
    if (!secici) throw new Error('Yazılacak alanın seçicisi gerekli.');
    const p = await this.#ac();
    const tur = await p.evaluate((s) => { const e = document.querySelector(s); return e ? `${e.type || ''} ${e.autocomplete || ''} ${e.name || ''}` : null; }, secici);
    if (tur == null) throw new Error('Alan bulunamadı.');
    if (/password|cc-|card|cvc|cvv|iban/i.test(tur)) throw new Error('Şifre ya da kart alanına yazmam; bunu sahibin kendisi yapar.');
    await p.type(secici, String(metin ?? ''), { delay: 20 });
    if (tus) { await p.keyboard.press(tus); await p.waitForNetworkIdle?.({ idleTime: 500, timeout: 8000 }).catch(() => {}); }
    return `${await this.#baslik(p)}\nYazıldı.${tus ? `\n\n${await this.oku()}` : ''}`;
  }

  async kaydir() {
    const p = await this.#ac();
    await p.evaluate(() => window.scrollBy(0, window.innerHeight * 0.9));
    return `${await this.#baslik(p)}\nAşağı kaydırıldı.`;
  }

  async geri() {
    const p = await this.#ac();
    await p.goBack({ waitUntil: 'domcontentloaded', timeout: SAYFA_MS }).catch(() => {});
    return `${await this.#baslik(p)}\n\n${await this.oku()}`;
  }

  async kapat() {
    clearTimeout(this.zaman);
    const b = this.browser;
    this.browser = null;
    this.sayfa = null;
    this.sekmeler.clear();
    this.aktif = null;
    try { await b?.close(); } catch { /* zaten kapali */ }
    if (b) this.bildir?.({ acik: false, url: '', baslik: '', aktif: null, sekmeler: [] });
  }
}

export const profilYolu = (dataDir) => path.join(dataDir, 'tarayici');
