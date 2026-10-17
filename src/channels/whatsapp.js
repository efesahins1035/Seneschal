// Duyu ve el: WhatsApp (WhatsApp Web, whatsapp-web.js). Resmi degildir; WhatsApp numarayi engelleyebilir.
// Riski azaltmak icin: mesajlar okunur ve olay olur; gonderme her zaman yetki kapisindan gecer
// (varsayilan golge: sahibi "yap" demedikce tek mesaj gitmez), gunluk siklik siniri vardir.
// Giris: sahibi QR'i kendi telefonuyla okutur; oturum data/whatsapp altinda kalir.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const DOC_TYPES = new Set(['document', 'image', 'video', 'audio', 'ptt']);
const MAX_MB = 25;

// Once projeye indirilen Chrome for Testing (.tarayici/), sonra Chrome; Edge en son: Windows'taki Edge
// "baslangic hizlandirma" yuzunden otomasyona baglanmadan kendini devrediyor.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
function localShell() {
  const base = path.join(ROOT, '.tarayici', 'chrome-headless-shell');
  try {
    for (const v of fs.readdirSync(base).sort().reverse()) {
      const exe = path.join(base, v, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
      if (fs.existsSync(exe)) return exe;
    }
  } catch { /* indirilmemis */ }
  return null;
}
export function findBrowser(env = process.env) {
  const list = [env.SENESCHAL_BROWSER, localShell(), env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'), 'C:/Program Files/Google/Chrome/Application/chrome.exe', ...EDGE].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const digits = (s) => String(s || '').replace(/\D/g, '');
// Turkiye numaralari: 0532..., 532..., +90 532... -> 90532...
export const toIntl = (num) => (num.length === 10 && num.startsWith('5') ? `90${num}` : num.length === 11 && num.startsWith('0') ? `9${num}` : num);

export class WhatsApp {
  // makeClient: test icin; verilmezse whatsapp-web.js ile gercek istemci
  constructor({ dataDir, bus, store, inbox, onStatus = () => {}, makeClient = null, env = process.env }) {
    Object.assign(this, { dataDir, bus, store, inbox, onStatus, makeClient, env });
    this.state = { ok: null, error: null, qr: null, me: null, syncing: false };
  }

  status(patch) {
    this.state = { ...this.state, ...patch };
    this.onStatus({ ...this.state });
  }

  // WhatsApp Web sayfasi acilirken kendini yenileyebilir ("Execution context was destroyed"); birkac kez dene
  async start({ attempts = 3, waitMs = 3000 } = {}) {
    let last = null;
    for (let i = 0; i < attempts && !this.stopped; i++) {
      const c = this.makeClient ? await this.makeClient() : await this.realClient();
      if (!c) return;
      this.client = c;
      c.on('qr', (qr) => this.status({ ok: null, qr, error: null }));
      // Kutuphane (1.34.7) dogrulamadan sonraki hazirlikta kabaca her 2-3 acilista bir takilir ("ready" hic gelmez;
      // attachEventListeners icindeki exposeFunction). Normalde 1-2 sn surer:
      // belli bir surede hazir olmazsa kopmus say; uygulama yeniden baslatir
      c.on('authenticated', () => {
        this.status({ qr: null, syncing: true, error: null });
        clearTimeout(this.readyTimer);
        this.readyTimer = setTimeout(() => {
          if (this.client === c && !this.state.ok) this.status({ ok: false, syncing: false, error: 'Eşleşti ama hazır olmadı; yeniden deniyorum.' });
        }, this.readyMs ?? 30e3);
        this.readyTimer.unref?.();
      });
      c.on('auth_failure', (m) => this.status({ ok: false, qr: null, syncing: false, error: `Giriş başarısız: ${m}` }));
      c.on('ready', () => clearTimeout(this.readyTimer));
      c.on('ready', () => this.status({ ok: true, qr: null, error: null, syncing: false, me: c.info?.pushname || null }));
      c.on('disconnected', (r) => this.status({ ok: false, error: `Bağlantı kesildi: ${r}` }));
      c.on('message', (m) => this.handle(m).catch(() => {}));
      try { await c.initialize(); return; } catch (e) {
        last = e;
        try { await c.destroy(); } catch { /* zaten kapali */ }
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    if (last) this.status({ ok: false, error: `Başlatılamadı: ${last.message}` });
  }

  async realClient() {
    const exe = findBrowser(this.env);
    if (!exe) { this.status({ ok: false, error: 'Edge ya da Chrome bulunamadı.' }); return null; }
    const { default: wweb } = await import('whatsapp-web.js');
    return new wweb.Client({
      authStrategy: new wweb.LocalAuth({ dataPath: path.join(this.dataDir, 'whatsapp') }),
      puppeteer: { executablePath: exe, headless: true, args: ['--no-first-run', '--disable-gpu'] },
    });
  }

  async stop() { this.stopped = true; clearTimeout(this.readyTimer); try { await this.client?.destroy(); } catch { /* zaten kapali */ } }

  async handle(m) {
    if (!m || m.fromMe || m.isStatus || m.from === 'status@broadcast') return;
    const chat = await m.getChat();
    const contact = await m.getContact();
    const who = contact?.name || contact?.pushname || contact?.number || m.from;
    const where = chat?.isGroup ? ` (grup: ${chat.name})` : '';
    let file = null;
    if (m.hasMedia && DOC_TYPES.has(m.type)) {
      try { file = await this.download(m); } catch (e) { file = `(indirilemedi: ${e.message})`; }
    }
    const kind = m.type === 'chat' ? '' : m.type === 'document' ? ' [belge]' : m.type === 'image' ? ' [fotoğraf]' : m.type === 'ptt' || m.type === 'audio' ? ' [sesli mesaj]' : m.type === 'video' ? ' [video]' : ` [${m.type}]`;
    const body = String(m.body || '').slice(0, 1500);
    this.bus.publish({
      source: 'whatsapp', kind: 'mesaj',
      text: `WhatsApp — ${who}${where}${kind}: ${body ? `"${body.slice(0, 400)}"` : '(metin yok)'}${file ? ` · kaydedildi: ${file}` : ''}`,
      data: { kimden: who, sohbet: chat?.name || who, grup: Boolean(chat?.isGroup), tur: m.type, metin: body, dosya: file },
    });
  }

  async download(m) {
    const media = await m.downloadMedia();
    if (!media?.data) throw new Error('içerik yok');
    const buf = Buffer.from(media.data, 'base64');
    if (buf.length > MAX_MB * 1024 * 1024) throw new Error(`${MAX_MB} MB sınırını aşıyor`);
    const ext = (media.mimetype || '').split('/')[1]?.split(';')[0] || 'bin';
    const base = (media.filename || `whatsapp-${Date.now().toString(36)}.${ext}`).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120);
    const day = new Date().toISOString().slice(0, 10);
    const dir = path.join(this.inbox, 'whatsapp', day);
    fs.mkdirSync(dir, { recursive: true });
    let dest = path.join(dir, base);
    if (fs.existsSync(dest)) dest = path.join(dir, `${Date.now().toString(36)}-${base}`);
    fs.writeFileSync(dest, buf);
    return dest;
  }

  // Kisi: ad (kayitli ya da gorunen), sohbet adi ya da numara. Tek eslesme yoksa gondermez.
  async resolve(kisi) {
    if (!this.state.ok) throw new Error('WhatsApp bağlı değil (Ayarlar → WhatsApp).');
    const q = norm(kisi);
    const num = digits(kisi);
    if (num.length >= 10) return `${toIntl(num)}@c.us`;
    const chats = await this.client.getChats();
    const exact = chats.filter((c) => norm(c.name) === q);
    const partial = exact.length ? exact : chats.filter((c) => norm(c.name).includes(q));
    if (partial.length === 1) return partial[0].id._serialized;
    if (!partial.length) throw new Error(`WhatsApp'ta "${kisi}" diye bir sohbet bulamadım; numarasını ya da kayıtlı adını söyle.`);
    throw new Error(`"${kisi}" birden fazla sohbetle eşleşiyor (${partial.slice(0, 4).map((c) => c.name).join(', ')}); hangisi olduğunu söyle.`);
  }

  // Sahibi isteyince: bir sohbetin son mesajlari / son sohbetler
  async read(kisi, n = 20) {
    const id = await this.resolve(kisi);
    const chat = await this.client.getChatById(id);
    const msgs = await chat.fetchMessages({ limit: Math.max(1, Math.min(50, Number(n) || 20)) });
    const fmt = (m) => {
      const t = new Date(m.timestamp * 1000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const who = m.fromMe ? 'Sahibin' : chat.isGroup ? (m._data?.notifyName || m.author || '?') : chat.name;
      const kind = m.type === 'chat' ? '' : ` [${m.type}]`;
      return `${t} ${who}${kind}: ${String(m.body || '').slice(0, 500)}`;
    };
    return msgs.length ? `${chat.name} sohbeti, son ${msgs.length} mesaj:\n${msgs.map(fmt).join('\n')}` : `${chat.name} sohbetinde mesaj yok.`;
  }

  async recentChats(n = 15) {
    const chats = (await this.client.getChats()).filter((c) => !c.archived).slice(0, Math.max(1, Math.min(30, Number(n) || 15)));
    return `Son sohbetler:\n${chats.map((c) => {
      const last = c.lastMessage;
      const t = c.timestamp ? new Date(c.timestamp * 1000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      return `- ${c.name}${c.isGroup ? ' (grup)' : ''} · ${t}${c.unreadCount ? ` · ${c.unreadCount} okunmamış` : ''}${last ? ` · ${last.fromMe ? 'sen' : 'o'}: ${String(last.body || `[${last.type}]`).slice(0, 80)}` : ''}`;
    }).join('\n')}`;
  }

  async send(kisi, mesaj) {
    const id = await this.resolve(kisi);
    await this.client.sendMessage(id, String(mesaj));
    return `WhatsApp'tan gönderildi: ${kisi}.`;
  }
}
