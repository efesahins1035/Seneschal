// Duyu ve el: WhatsApp (WhatsApp Web, whatsapp-web.js). Resmi degildir; WhatsApp numarayi engelleyebilir.
// Riski azaltmak icin: mesajlar okunur ve olay olur; gonderme her zaman yetki kapisindan gecer
// (varsayilan golge: sahibi "yap" demedikce tek mesaj gitmez), gunluk siklik siniri vardir.
// Giris: sahibi QR'i kendi telefonuyla okutur; oturum data/whatsapp altinda kalir.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ayar } from '../core/ayar.js';
import { TZ } from '../core/zaman.js';

const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const DOC_TYPES = new Set(['document', 'image', 'video', 'audio', 'ptt']);
const SEEN_MAX = 5000;
const maxMb = () => ayar('kanal.dosyaSinirMb'); // Ayarlar > Kanallar
const KIND = { document: 'belge', image: 'fotoğraf', video: 'video', audio: 'ses', ptt: 'sesli mesaj', sticker: 'çıkartma', location: 'konum', vcard: 'kişi kartı' };

// Once projeye indirilen Chrome for Testing (.tarayici/), sonra Chrome; Edge en son: Windows'taki Edge
// "baslangic hizlandirma" yuzunden otomasyona baglanmadan kendini devrediyor.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
function localShell() {
  // Kurulu uygulamada program klasoru salt kurulum icindir: indirilen tarayici veri klasorunun yaninda durur
  const kok = process.env.SENESCHAL_PAKET_EXE && process.env.SENESCHAL_DATA ? path.join(process.env.SENESCHAL_DATA, '..') : ROOT;
  const base = path.join(kok, '.tarayici', 'chrome-headless-shell');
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

// whatsapp-web.js 1.34.7 her 'framenavigated'de kurulumu bastan yapiyor: iframe'lerde ve WhatsApp'in
// senkrondan sonra yaptigi ayni belge ici adres degisikliginde (history) de. Bu ikinci kurulum, ilk kurulum
// hala exposeFunction cagirirken baslayinca ikisi kilitleniyor ve "ready" hic gelmiyor.
// Dinleyiciyi sar: sadece ana sayfada ve gercekten yeni bir belge yuklendiyse (isaret yoksa) calissin.
export function mainFrameOnly(page) {
  if (!page?.listeners) return;
  const orig = page.listeners('framenavigated');
  if (!orig.length) return;
  const mark = () => page.evaluate(() => { window.__seneschalDoc = true; }).catch(() => {});
  mark();
  page.removeAllListeners('framenavigated');
  page.on('framenavigated', async (frame) => {
    if (frame !== page.mainFrame()) return;
    const same = await page.evaluate(() => window.__seneschalDoc === true).catch(() => false);
    if (same && !frame.url().includes('post_logout=1')) return;
    for (const l of orig) await l(frame);
    mark();
  });
}

// Sayfanin icinde calisir (kendi basina olmali): hazir mi, ben kimim, since'ten beri gelen mesajlar.
// Medya mesajlarinda body kucuk resmin base64'udur; metin olarak sadece aciklama (caption) alinir.
const SKIP_TYPES = ['e2e_notification', 'notification_template', 'notification', 'gp2', 'protocol', 'ciphertext', 'revoked', 'call_log', 'ephemeral'];
export function pollPage(since, skip = SKIP_TYPES) {
  const C = window.require('WAWebCollections');
  if (!C?.Chat || !C.Chat.getModelsArray().length) return { ready: false, msgs: [] };
  let me = null;
  try { me = window.require('WAWebConnModel').Conn.pushname || null; } catch { /* ad yok */ }
  const msgs = [];
  for (const m of C.Msg.getModelsArray()) {
    try {
      if (!m.t || m.t <= since || m.id?.fromMe || m.isNotification || skip.includes(m.type)) continue;
      // WhatsApp Web _serialized alanini bazi surumlerde $1 diye adlandiriyor (whatsapp-web.js 1.34.8)
      const remote = m.id.remote?._serialized || m.id.remote?.$1 || String(m.id.remote);
      // Durumlar, WhatsApp Kanallari (@newsletter: haber, takim, marka yayinlari) ve yayin listeleri kisisel degil
      if (remote === 'status@broadcast' || remote.endsWith('@newsletter') || remote.endsWith('@broadcast')) continue;
      const chat = C.Chat.get(remote);
      let chatName = null;
      try { chatName = chat?.formattedTitle || chat?.name || null; } catch { /* ad yok */ }
      let sender = null;
      try { sender = m.senderObj?.name || m.senderObj?.pushname || m.notifyName || null; } catch { /* ad yok */ }
      // Bazi mesajlarda (or. kanal) _serialized bos: tekrar engeli icin her zaman dolu bir kimlik
      const id = m.id._serialized || m.id.$1 || [remote, m.id.id || m.serverId || '', m.t, m.type].join('|');
      msgs.push({ id, remote, t: m.t, type: m.type, body: String((m.type === 'chat' ? m.body : m.caption) || ''),
        isGroup: Boolean(chat?.isGroup || chat?.groupMetadata || remote.endsWith('@g.us')), chatName, sender, isMedia: Boolean(m.mediaData || m.directPath), size: Number(m.size || m.mediaData?.size || 0) || null });
    } catch { /* bu mesaj okunamadi */ }
  }
  return { ready: true, me, msgs };
}

const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const when = (t) => (t ? new Date(t * 1000).toLocaleString('tr-TR', { timeZone: TZ(), day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const digits = (s) => String(s || '').replace(/\D/g, '');
// Turkiye numaralari: 0532..., 532..., +90 532... -> 90532...
export const toIntl = (num) => (num.length === 10 && num.startsWith('5') ? `90${num}` : num.length === 11 && num.startsWith('0') ? `9${num}` : num);

export class WhatsApp {
  // makeClient: test icin; verilmezse whatsapp-web.js ile gercek istemci
  // blocked: sahibinin okunmasini istemedigi sohbetler [{id, name}] (Ayarlar → WhatsApp)
  // okunduMs: mesaj olay olmadan once beklenen sure; bu surede sahibi sohbeti (telefonda ya da baska yerde) okuduysa
  // olay "goruldu" isaretiyle gider ve bildirim olmaz. Test istemcisinde varsayilan 0 (hemen, kontrol yok).
  static OKUNDU_MS = 45e3;
  constructor({ dataDir, bus, store, inbox, onStatus = () => {}, makeClient = null, env = process.env, blocked = () => [], kapi = null, okunduMs = null }) {
    Object.assign(this, { dataDir, bus, store, inbox, onStatus, makeClient, env, blocked, kapi });
    this.okunduMs = okunduMs ?? (makeClient ? 0 : WhatsApp.OKUNDU_MS);
    this.bekleyen = new Set();
    this.state = { ok: null, error: null, qr: null, me: null, syncing: false };
    this.seen = new Set();
  }

  // Kimlikle; kimlik bicimi degismis olabilir (@lid / @c.us), o yuzden ayni sohbet adi da sayilir
  isBlocked(id, name) {
    const list = this.blocked() || [];
    if (!list.length) return false;
    const n = name ? norm(name) : null;
    return list.some((c) => c.id === id || (n && c.name && norm(c.name) === n));
  }

  // Gruptaki bir gonderen sahibinin okunmasini istemedigi biri mi (ad ya da numara; bkz. core/kapi.js)
  isBlockedSender(who) {
    if (!who) return false;
    return this.kapi ? this.kapi.kisi(who) : (this.blocked() || []).some((c) => c.name && norm(c.name) === norm(who));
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
      c.on('ready', () => this.ready(c.info?.pushname || null));
      c.on('disconnected', (r) => { clearInterval(this.poller); this.status({ ok: false, error: `Bağlantı kesildi: ${r}` }); });
      // Mesajlar sadece sayfa yoklamasindan gelir (watch). Kutuphanenin 'message' olayi da dinlenince ayni mesaj
      // iki kimlik bicimiyle (@lid / @c.us) iki kez olay oluyordu; ayrica sistem bildirimleri ve kapaliyken gelen
      // eski mesajlar da sel gibi akiyordu.
      try { await c.initialize(); mainFrameOnly(c.pupPage); this.watch(c); return; } catch (e) {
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

  async stop() { this.stopped = true; clearTimeout(this.readyTimer); clearTimeout(this.kacanTimer); clearInterval(this.poller); for (const z of this.bekleyen) clearTimeout(z); this.bekleyen.clear(); try { await this.client?.destroy(); } catch { /* zaten kapali */ } }

  ready(me) {
    clearTimeout(this.readyTimer);
    if (!this.state.ok) this.status({ ok: true, qr: null, error: null, syncing: false, me: me || this.state.me });
  }

  // Kutuphanenin "ready"si ve mesaj dinleyicileri yaris yuzunden guvenilmez (bkz. mainFrameOnly).
  // Bu yuzden sayfaya birkac saniyede bir kendimiz bakariz: sohbetler yuklendiyse hazirdir, yeni gelen
  // mesajlar olay olur. Kutuphanenin 'message' olayi da gelirse ayni mesaj iki kez islenmez (seen).
  watch(c, everyMs = 4000) {
    if (!c.pupPage) return;
    clearInterval(this.poller);
    const since = Math.floor(Date.now() / 1000) - 10;
    const son = Number(this.store?.get?.('whatsapp_son', 0)) || 0; // onceki calismada en son bakilan an (sn)
    let kacanBakildi = false;
    let busy = false;
    this.poller = setInterval(async () => {
      if (this.client !== c || busy) return;
      busy = true;
      try {
        const r = await c.pupPage.evaluate(pollPage, since, SKIP_TYPES);
        if (!r.ready) return;
        this.ready(r.me);
        if (!kacanBakildi) {
          kacanBakildi = true;
          // Okundu bilgisi ve son mesajlar esitlensin diye kisa bir bekleme
          if (son) { this.kacanTimer = setTimeout(() => this.kacanlar(son, since).catch(() => {}), this.kacanMs ?? 20e3); this.kacanTimer.unref?.(); }
        }
        this.sonKaydet();
        for (const raw of r.msgs) await this.handle(this.fromRaw(raw, c)).catch(() => {});
      } catch { /* sayfa yenileniyor ya da kapandi: bir sonraki turda */ } finally { busy = false; }
    }, everyMs);
    this.poller.unref?.();
  }

  // En son bakilan an; olay olmayi bekleyen mesaj varsa ondan oncesi (o sirada kapanirsa mesaj kaybolmaz)
  sonKaydet() {
    const now = Math.floor(Date.now() / 1000);
    const bekleyen = [...this.bekleyen].map((z) => z.mesajT).filter(Boolean);
    const son = Math.min(now, ...bekleyen.map((t) => t - 1));
    if (this.sonYazilan && son > this.sonYazilan && son - this.sonYazilan < 30) return; // 30 sn'de bir yeter
    this.sonYazilan = son;
    this.store?.set?.('whatsapp_son', son);
  }

  // Bilgisayar kapaliyken gelenler: yalniz hala okunmamis sohbetler, kisi basina tek olay (en cok 8), gruplar tek ozet.
  // Eski mesajlar tek tek akmaz; bir gunden eskisi alinmaz.
  async kacanlar(son, since) {
    if (this.stopped) return 0;
    const alt = Math.max(son, since - 86400);
    const l = (await this.listChats()).filter((c) => c.unread > 0 && !c.archived && c.t > alt && c.t <= since && c.last && !c.last.fromMe
      && !/@(newsletter|broadcast)$/.test(c.id) && !this.isBlocked(c.id, c.name));
    const metin = (c) => (c.last.body ? `"${c.last.body.replace(/\s+/g, ' ').slice(0, 400)}"` : `[${KIND[c.last.type] || c.last.type}]`);
    const kisiler = l.filter((c) => !c.isGroup).slice(0, 8);
    for (const c of kisiler) {
      this.bus.publish({
        source: 'whatsapp', kind: 'mesaj',
        text: `WhatsApp — ${c.name}: ${metin(c)} (${when(c.t)}, bilgisayar kapalıyken geldi; okunmamış ${c.unread} mesaj${c.unread > 1 ? ', bu sonuncusu' : ''})`,
        data: { kimden: c.name, sohbet: c.name, grup: false, tur: c.last.type, metin: String(c.last.body || '').slice(0, 1500), kapaliyken: true },
      });
    }
    const gruplar = l.filter((c) => c.isGroup && !this.isBlockedSender(c.last.who)).slice(0, 6);
    if (gruplar.length) {
      this.bus.publish({
        source: 'whatsapp', kind: 'mesaj',
        text: `WhatsApp — bilgisayar kapalıyken gruplarda yazılanlar (her grubun son mesajı):\n${gruplar.map((c) => `- ${c.name}, okunmamış ${c.unread}, ${when(c.t)}: ${c.last.who ? `${c.last.who}: ` : ''}${metin(c)}`).join('\n')}`,
        data: { kimden: null, sohbet: null, grup: true, tur: 'ozet', kapaliyken: true },
      });
    }
    return kisiler.length + (gruplar.length ? 1 : 0);
  }

  // Sayfadan gelen ham mesaji, kutuphanenin mesaj nesnesine benzer hale getir (handle ve download ayni kalsin)
  fromRaw(raw, c) {
    const name = raw.isGroup ? raw.sender : raw.chatName || raw.sender;
    return {
      id: { _serialized: raw.id, remote: raw.remote }, from: raw.remote, fromMe: false, isStatus: false,
      type: raw.type, body: raw.body, t: raw.t, hasMedia: raw.isMedia, size: raw.size, _data: { notifyName: raw.sender },
      getChat: async () => ({ name: raw.chatName || name || raw.remote, isGroup: raw.isGroup }),
      getContact: async () => ({ name }),
      downloadMedia: async () => {
        const { default: wweb } = await import('whatsapp-web.js');
        return wweb.Message.prototype.downloadMedia.call({ hasMedia: true, client: c, id: { _serialized: raw.id } });
      },
    };
  }

  async handle(m) {
    if (!m || m.fromMe || m.isStatus || m.from === 'status@broadcast' || SKIP_TYPES.includes(m.type)) return;
    if (/@(newsletter|broadcast)$/.test(m.from || '')) return;
    const mid = m.id?._serialized || `${m.from}|${m.timestamp || ''}|${m.type}|${String(m.body || '').slice(0, 80)}`;
    if (mid) {
      if (this.seen.has(mid)) return;
      this.seen.add(mid);
      // Sinirsiz buyumesin: en eski kimlik atilir (Set ekleme sirasini korur)
      if (this.seen.size > SEEN_MAX) this.seen.delete(this.seen.values().next().value);
    }
    // Kutuphanenin getChat/getContact'i yeni kimlikli (@lid) sohbetlerde patlayabiliyor: mesaj kaybolmasin
    let chat = null;
    let contact = null;
    try { chat = await m.getChat(); } catch { chat = (await this.listChats().catch(() => [])).find((c) => c.id === (m.id?.remote || m.from)) || null; }
    try { contact = await m.getContact(); } catch { /* ad mesajdan */ }
    // Sahibi bu sohbeti okumamasini istedi: olay yok, dosya inmez
    if (this.isBlocked(m.id?.remote || m.from, chat?.name)) return;
    const who = contact?.name || contact?.pushname || m._data?.notifyName || contact?.number || (chat && !chat.isGroup ? chat.name : null) || m.from;
    // Grupta yazan kisi engelliyse de: olay yok, dosya inmez (numarasi da sayilir)
    if (this.isBlockedSender(who) || this.isBlockedSender(m.author || contact?.number)) return;
    const where = chat?.isGroup ? ` (grup: ${chat.name})` : '';
    let file = null;
    if (m.hasMedia && DOC_TYPES.has(m.type)) {
      // Boyut onceden biliniyorsa sinir asilan medya hic indirilmez (bellek/disk)
      const size = Number(m.size ?? m._data?.size ?? 0);
      if (size > maxMb() * 1024 * 1024) file = `(indirilemedi: ${maxMb()} MB sınırını aşıyor)`;
      else try { file = await this.download(m); } catch (e) { file = `(indirilemedi: ${e.message})`; }
    }
    const kind = m.type === 'chat' ? '' : m.type === 'document' ? ' [belge]' : m.type === 'image' ? ' [fotoğraf]' : m.type === 'ptt' || m.type === 'audio' ? ' [sesli mesaj]' : m.type === 'video' ? ' [video]' : ` [${m.type}]`;
    const body = String(m.body || '').slice(0, 1500);
    const remote = m.id?.remote || m.from;
    const oncesi = await this.oncesi(remote, m, chat).catch(() => []);
    const baglam = oncesi.length ? `\nSohbetin öncesi:\n${oncesi.map((x) => `- ${x.gun ? `(${x.gun}, eski) ` : ''}${x.kim}: ${x.metin}`).join('\n')}` : '';
    const ev = {
      source: 'whatsapp', kind: 'mesaj',
      text: `WhatsApp — ${who}${where}${kind}: ${body ? `"${body.slice(0, 400)}"` : '(metin yok)'}${file ? ` · kaydedildi: ${file}` : ''}${baglam}`,
      data: { kimden: who, sohbet: chat?.name || who, grup: Boolean(chat?.isGroup), tur: m.type, metin: body, dosya: file, ...(oncesi.length ? { oncesi } : {}) },
    };
    if (!this.okunduMs) { this.bus.publish(ev); return; }
    // Sahibi bu arada sohbeti okuduysa (okunmamis sayisi 0) haberi zaten var: olay sessiz not olur
    const z = setTimeout(async () => {
      this.bekleyen.delete(z);
      if (this.stopped) return;
      let okundu = false;
      try { okundu = (await this.listChats()).find((c) => c.id === remote)?.unread === 0; } catch { /* bilinmiyor: okunmamis say */ }
      if (okundu) { ev.data.goruldu = true; ev.text += "\n(Sahibin bu mesajı WhatsApp'ta zaten okudu: ona ayrıca söyleme; gerekiyorsa sessiz not al.)"; }
      this.bus.publish(ev);
    }, this.okunduMs);
    z.unref?.();
    z.mesajT = Number(m.t) || 0;
    this.bekleyen.add(z);
  }

  // Karsidan mesaj gelince sohbetin son 3-4 mesaji (sahibinin kendi yazdiklari "Sen" olarak) baglam olur;
  // sahibinin mesaji ayri olay degildir. Grupta okunmasi istenmeyen kisinin mesaji girmez.
  async oncesi(remote, m, chat) {
    if (!this.client || (!this.client.chatMessages && !this.client.pupPage)) return [];
    const son = await this.chatMessages(remote, 6);
    const govde = String(m.body || '');
    const liste = son.filter((x) => !m.t || !x.t || x.t <= m.t);
    // gelen mesajin kendisi listenin sonundaysa cikar
    const i = liste.map((x) => !x.fromMe && String(x.body || '') === govde).lastIndexOf(true);
    if (i >= 0 && i >= liste.length - 2) liste.splice(i, 1);
    return liste.slice(-4)
      .filter((x) => x.fromMe || !chat?.isGroup || !this.isBlockedSender(x.who))
      .filter((x) => x.type !== 'ciphertext')
      .map((x) => ({
        kim: x.fromMe ? 'Sen' : chat?.isGroup ? (x.who || '?') : (chat?.name || 'o'),
        metin: (x.body || `[${KIND[x.type] || x.type}]`).slice(0, 200),
        // Gelen mesajdan 6 saatten eski: gunu yazilir (Persona 17: 17 gun onceki "ameliyat bitti" yeni haber sanildi)
        ...(m.t && x.t && m.t - x.t > 6 * 3600 ? { gun: new Date(x.t * 1000).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: TZ() }) } : {}),
      }));
  }

  // Mesaj geldigi anda WhatsApp medyayi henuz cekmemis olabilir ("icerik yok"): hazir olana kadar birkac kez dene
  async download(m, { tries = 4, waitMs = this.mediaWaitMs ?? 2500 } = {}) {
    let media = null;
    let err = null;
    for (let i = 0; i < tries && !media?.data; i++) {
      if (i) await new Promise((r) => setTimeout(r, waitMs));
      try { media = await m.downloadMedia(); err = null; } catch (e) { err = e; }
    }
    if (!media?.data && err) throw new Error(err.message || err.name || String(err));
    if (!media?.data) throw new Error('içerik yok');
    const buf = Buffer.from(media.data, 'base64');
    if (buf.length > maxMb() * 1024 * 1024) throw new Error(`${maxMb()} MB sınırını aşıyor`);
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
    if (num.length >= 10 && /^\+?[\d\s().-]+$/.test(String(kisi).trim())) return `${toIntl(num)}@c.us`;
    const chats = await this.listChats();
    const exact = chats.filter((c) => norm(c.name) === q);
    const partial = exact.length ? exact : chats.filter((c) => norm(c.name).includes(q));
    if (partial.length === 1) return partial[0].id;
    if (!partial.length) throw new Error(`WhatsApp'ta "${kisi}" diye bir sohbet bulamadım; numarasını ya da kayıtlı adını söyle.`);
    throw new Error(`"${kisi}" birden fazla sohbetle eşleşiyor (${partial.slice(0, 4).map((c) => (this.isBlocked(c.id, c.name) ? 'gizli bir sohbet' : c.name)).join(', ')}); hangisi olduğunu söyle.`);
  }

  // Sohbet listesi ve mesajlar dogrudan sayfadan: kutuphanenin getChats'i tek bir @lid sohbette
  // (IndexedDB "No key") butun listeyi dusuruyor. Her sohbet ayri ve hataya dayanikli okunur.
  async listChats() {
    if (this.client.listChats) return this.client.listChats(); // test istemcisi
    try {
      return await this.client.pupPage.evaluate(() => {
        const out = [];
        for (const c of window.require('WAWebCollections').Chat.getModelsArray()) {
          try {
            let name = null;
            try { name = c.formattedTitle || c.name || c.contact?.name || c.contact?.pushname || c.contact?.verifiedName || null; } catch { /* ad yok */ }
            let last = null;
            try { const m = c.msgs?.last?.(); if (m) { let who = null; try { who = m.senderObj?.name || m.senderObj?.pushname || m.notifyName || m.author?.user || null; } catch { /* ad yok */ } last = { fromMe: Boolean(m.id?.fromMe), body: String((m.type === 'chat' ? m.body : m.caption) || ''), type: m.type, who }; } } catch { /* son mesaj yok */ }
            out.push({ id: c.id._serialized || c.id.$1 || String(c.id), name: name || c.id.user || '?', isGroup: Boolean(c.isGroup || c.groupMetadata || c.id.server === 'g.us'), unread: c.unreadCount || 0, t: c.t || 0, archived: Boolean(c.archive), last });
          } catch { /* bu sohbet okunamadi */ }
        }
        return out.sort((a, b) => b.t - a.t);
      });
    } catch (e) { throw new Error(`WhatsApp sohbetleri okunamadı (${e.message || e.name || e}).`); }
  }

  async chatMessages(id, n) {
    if (this.client.chatMessages) return this.client.chatMessages(id, n); // test istemcisi
    try {
      return await this.client.pupPage.evaluate(async (id, n, skip) => {
        const chat = window.require('WAWebCollections').Chat.get(id);
        if (!chat) return [];
        const usable = () => chat.msgs.getModelsArray().filter((m) => !skip.includes(m.type) || m.type === 'ciphertext');
        let msgs = usable();
        for (let i = 0; msgs.length < n && i < 10; i++) {
          let more = null;
          try { more = await window.require('WAWebChatLoadMessages').loadEarlierMsgs({ chat }); } catch { /* eldekilerle */ }
          if (!more?.length) break;
          msgs = usable();
        }
        msgs.sort((a, b) => (a.t || 0) - (b.t || 0));
        return msgs.slice(-n).map((m) => {
          let who = null;
          try { who = m.senderObj?.name || m.senderObj?.pushname || m.notifyName || m.author?.user || null; } catch { /* ad yok */ }
          // Medyada body kucuk resmin base64'u: metin olarak sadece aciklama
          return { fromMe: Boolean(m.id?.fromMe), body: String((m.type === 'chat' ? m.body : m.caption) || ''), type: m.type, t: m.t || 0, who };
        });
      }, id, n, SKIP_TYPES);
    } catch (e) { throw new Error(`WhatsApp mesajları okunamadı (${e.message || e.name || e}).`); }
  }

  // Sahibi isteyince: bir sohbetin son mesajlari / son sohbetler
  async read(kisi, n = 20) {
    const id = await this.resolve(kisi);
    const chat = (await this.listChats()).find((c) => c.id === id);
    if (!chat) throw new Error(`WhatsApp'ta "${kisi}" diye bir sohbet bulamadım; kayıtlı adını söyle.`);
    if (this.isBlocked(id, chat.name)) throw new Error(`Sahibin ${kisi} sohbetini okumamı istemiyor (Ayarlar → WhatsApp → Okumayacağı sohbetler).`);
    const all = await this.chatMessages(id, Math.max(1, Math.min(50, Number(n) || 20)));
    // Grupta sahibinin okunmasini istemedigi birinin mesajlari: icerik yok, sadece sayi
    const msgs = chat.isGroup ? all.filter((m) => m.fromMe || !this.isBlockedSender(m.who)) : all;
    const gizli = all.length - msgs.length;
    const fmt = (m) => {
      const t = when(m.t);
      const who = m.fromMe ? 'Sahibin' : chat.isGroup ? (m.who || '?') : chat.name;
      if (m.type === 'ciphertext') return `${t} ${who}: (bu cihaza henüz inmemiş mesaj; telefonda okunabilir)`;
      const kind = m.type === 'chat' ? '' : ` [${KIND[m.type] || m.type}]`;
      return `${t} ${who}${kind}: ${m.body.slice(0, 500)}`;
    };
    const not = gizli ? `\n(Sahibinin okumamı istemediği birinin ${gizli} mesajı gösterilmedi.)` : '';
    return msgs.length ? `${chat.name} sohbeti, son ${msgs.length} mesaj:\n${msgs.map(fmt).join('\n')}${not}` : (gizli ? `${chat.name} sohbetinde gösterebileceğim mesaj yok.${not}` : `${chat.name} sohbetinde yüklü mesaj yok.`);
  }

  async recentChats(n = 15) {
    const all = (await this.listChats()).filter((c) => !c.archived && !c.id.endsWith('@newsletter'));
    const chats = all.filter((c) => !this.isBlocked(c.id, c.name)).slice(0, Math.max(1, Math.min(30, Number(n) || 15)));
    const gizli = all.length - all.filter((c) => !this.isBlocked(c.id, c.name)).length;
    return `Son sohbetler${gizli ? ` (sahibinin okumamı istemediği ${gizli} sohbet listede yok)` : ''}:\n${chats.map((c) => `- ${c.name}${c.isGroup ? ' (grup)' : ''} · ${when(c.t)}${c.unread ? ` · ${c.unread} okunmamış` : ''}${c.last && (c.last.fromMe || !c.isGroup || !this.isBlockedSender(c.last.who)) ? ` · ${c.last.fromMe ? 'sen' : 'o'}: ${(c.last.body || `[${c.last.type}]`).slice(0, 80)}` : ''}`).join('\n')}`;
  }

  async send(kisi, mesaj) {
    const id = await this.resolve(kisi);
    await this.client.sendMessage(id, String(mesaj));
    return `WhatsApp'tan gönderildi: ${kisi}.`;
  }
}
