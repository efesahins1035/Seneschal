// Duyu: Windows bildirimleri. Her uygulamanin (Discord, Teams, tarayicidaki Instagram...) bildirimi ayri
// entegrasyon yazmadan Seneschal'a akar. Windows'un kendi bildirim veritabanini SALT OKUNUR acar; hicbir
// bildirime dokunmaz, silmez, kapatmaz. Ilk acilista eskileri sel gibi akitmaz; o andan sonrakileri gorur.
// Varsayilan kapali: sahibi Ayarlar'dan acar (bildirim metni modele gider).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const defaultDbFile = (env = process.env) =>
  env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Notifications', 'wpndatabase.db') : null;

// Seneschal'in kendi bildirimleri (hands/system.js toast) PowerShell adiyla gider: kendini duymasin
const OWN = /WindowsPowerShell\\v1\.0\\powershell\.exe$/i;

const KNOWN = [
  [/discord/i, 'Discord'], [/whatsapp/i, 'WhatsApp'], [/telegram/i, 'Telegram'], [/teams/i, 'Teams'],
  [/^chrome$|google\.chrome|chrome\.exe/i, 'Chrome'], [/msedge|microsoftedge/i, 'Edge'], [/opera/i, 'Opera'],
  [/firefox/i, 'Firefox'], [/outlook|windowscommunicationsapps/i, 'Outlook'], [/spotify/i, 'Spotify'],
  [/steam/i, 'Steam'], [/slack/i, 'Slack'], [/instagram/i, 'Instagram'], [/zoom/i, 'Zoom'],
  // Gelistirme araclari once: Claude/Codex bildirimi "Windows" ya da "Electron" diye gecmesin
  [/claude/i, 'Claude'], [/codex/i, 'Codex'], [/cursor/i, 'Cursor'], [/antigravity/i, 'Antigravity'],
  [/microsoft\.visualstudiocode|vscode|\\code\.exe$/i, 'VS Code'], [/windowsterminal/i, 'Terminal'], [/githubdesktop|github desktop/i, 'GitHub Desktop'],
  [/^Windows\.SystemToast\./i, 'Windows'], [/^Microsoft\.Windows\./i, 'Windows'],
];
// Kod yazdiran araclar: bildirimleri sahibinin hayatina dair degil, o an suren gelistirme isine dair (test sayisi,
// surec numarasi...). Gorulur ama hafizaya yazilmaz (hands/tools.js hatirla).
export const GELISTIRME = new Set(['Claude', 'Codex', 'Cursor', 'Antigravity', 'VS Code', 'Terminal', 'GitHub Desktop']);

// "com.squirrel.Discord.Discord" -> Discord; "{GUID}\\...\\app.exe" -> app; "Firma.Uygulama_xyz!App" -> Uygulama
export function appName(id) {
  const s = String(id || '');
  for (const [re, n] of KNOWN) if (re.test(s)) return n;
  if (/[\\/]/.test(s)) return path.win32.basename(s).replace(/\.exe$/i, '') || s;
  const pkg = s.split('!')[0].split('_')[0];
  return pkg.split('.').filter(Boolean).pop() || s || '?';
}

const decode = (t) => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// Bildirim XML'i: <toast><visual><binding><text>Baslik</text><text>Metin</text><text placement="attribution">site</text>
export function parseToast(xml) {
  const texts = [];
  let kaynak = null;
  for (const m of String(xml || '').matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi)) {
    const v = decode(m[2]);
    if (!v) continue;
    if (/placement\s*=\s*["']attribution["']/i.test(m[1])) kaynak = v; else texts.push(v);
  }
  if (!texts.length) return null;
  return { baslik: texts[0].slice(0, 200), metin: texts.slice(1).join(' · ').slice(0, 1000), kaynak };
}

export class WindowsNotifications {
  // skipNote: tek tek bildirimi ele (or. engelli WhatsApp sohbeti)
  // gelistirme: gelistirme aracinin bildirimi yayinlaninca (ev) -> (app.js: mind/gelistirme.js; dusunulmez)
  constructor({ bus, store, file = defaultDbFile(), every = 10e3, skip = () => [], skipNote = () => false, onStatus = () => {}, gelistirme = null }) {
    Object.assign(this, { bus, store, file, every, skip, skipNote, onStatus, gelistirme });
    this.db = null;
    this.timer = null;
    this.recent = new Map(); // ayni bildirim guncellenince (yeni id, ayni metin) iki kez duyulmasin
  }

  start() {
    this.stop();
    if (!this.file || !fs.existsSync(this.file)) { this.onStatus({ ok: false, error: 'Windows bildirim veritabanı bulunamadı.' }); return; }
    try { this.poll(); } catch { /* poll durumu bildirir */ }
    this.timer = setInterval(() => { try { this.poll(); } catch { /* sonraki turda yeniden */ } }, this.every);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    try { this.db?.close(); } catch { /* zaten kapali */ }
    this.db = null;
  }

  open() {
    if (!this.db) this.db = new DatabaseSync(this.file, { readOnly: true });
    return this.db;
  }

  poll() {
    let rows;
    try {
      const db = this.open();
      const max = Number(db.prepare("SELECT COALESCE(MAX(Id), 0) m FROM Notification").get().m);
      let last = this.store.get('bildirim_son_id', null);
      // Ilk kez ya da Windows veritabanini sifirlamis: simdiye kadarkileri bildirme
      if (last == null || last > max) { this.store.set('bildirim_son_id', max); this.onStatus({ ok: true, error: null, last: Date.now() }); return 0; }
      rows = db.prepare(`SELECT n.Id id, h.PrimaryId app, CAST(n.Payload AS TEXT) p FROM Notification n
        JOIN NotificationHandler h ON h.RecordId = n.HandlerId WHERE n.Type = 'toast' AND n.Id > ? ORDER BY n.Id LIMIT 30`).all(last);
      if (!rows.length && max > last) this.store.set('bildirim_son_id', max); // araya sadece rozet/kutucuk girdi
    } catch (e) {
      try { this.db?.close(); } catch { /* bozuk baglanti */ }
      this.db = null;
      this.onStatus({ ok: false, error: `Bildirimler okunamadı: ${e.message}`, last: Date.now() });
      throw e;
    }
    const skip = (this.skip() || []).map((s) => String(s).toLocaleLowerCase('tr'));
    const now = Date.now();
    for (const [k, t] of this.recent) if (now - t > 5 * 60e3) this.recent.delete(k);
    let yeni = 0;
    for (const r of rows) {
      this.store.set('bildirim_son_id', Number(r.id));
      if (OWN.test(r.app || '')) continue;
      const uygulama = appName(r.app);
      if (skip.includes(uygulama.toLocaleLowerCase('tr'))) continue;
      const t = parseToast(r.p);
      if (!t || this.skipNote({ uygulama, ...t })) continue;
      const key = `${uygulama}|${t.baslik}|${t.metin}`;
      if (this.recent.has(key)) continue;
      this.recent.set(key, now);
      const gelistirme = GELISTIRME.has(uygulama);
      const nereden = `${t.kaynak ? `${uygulama} (${t.kaynak})` : uygulama}${gelistirme ? ' [geliştirme aracı]' : ''}`;
      const ev = this.bus.publish({
        source: 'bildirim', kind: 'bildirim',
        text: `Bildirim — ${nereden}: ${t.baslik}${t.metin ? `: ${t.metin}` : ''}`,
        data: { uygulama, ...t, ...(gelistirme ? { gelistirme: true } : {}) },
      });
      if (ev && gelistirme && this.gelistirme) this.gelistirme(ev);
      yeni++;
    }
    this.onStatus({ ok: true, error: null, last: Date.now() });
    return yeni;
  }
}
