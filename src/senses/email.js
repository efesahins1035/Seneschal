// Duyu ve el: e-posta. Gelen kutusuna belirli araliklarla bakar, yeni postalari olay olarak bildirir.
// Postalara dokunmaz: okundu isaretlemez, silmez, tasimaz (BODY.PEEK). Ilk baglantida eski postalari
// sel gibi akitmaz; o andan sonra gelenleri gorur. Gonderim sadece yetki kapisindan gecen arac ile.
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import nodemailer from 'nodemailer';
import { ayar } from '../core/ayar.js';
import { TZ } from '../core/zaman.js';

export class Email {
  // imapFactory/transportFactory: test icin sahte nesne enjekte edilebilir
  constructor({ settings, bus, store, kapi = null, onStatus = () => {}, imapFactory = (o) => new ImapFlow(o), transportFactory = (o) => nodemailer.createTransport(o) }) {
    Object.assign(this, { settings, bus, store, kapi, onStatus, imapFactory, transportFactory });
    this.timer = null;
    this.busy = false;
  }

  get cfg() { return this.settings.get().email; }
  get ready() { const c = this.cfg; return Boolean(c.enabled && c.user && c.password && c.imapHost); }

  start() {
    this.stop();
    if (!this.ready) { this.onStatus({ ok: null, error: null, last: null }); return; }
    const every = Math.max(1, this.cfg.checkMinutes) * 60e3;
    this.timer = setInterval(() => this.check().catch(() => {}), every);
    this.timer.unref?.();
    this.check().catch(() => {});
  }

  stop() { clearInterval(this.timer); this.timer = null; }

  client() {
    const c = this.cfg;
    const imap = this.imapFactory({ host: c.imapHost, port: c.imapPort, secure: c.imapPort === 993, auth: { user: c.user, pass: c.password }, logger: false, socketTimeout: 60000 });
    // Dinleyici yoksa soket hatasi (ECONNRESET vb.) uncaughtException olup sureci dusurur; hata zaten
    // connect()/fetch() reddinden de gelir, burada sadece yutulur
    imap.on?.('error', () => {});
    return imap;
  }

  async check() {
    if (!this.ready) throw new Error('E-posta ayarları eksik');
    if (this.busy) return { ok: true, yeni: 0 };
    this.busy = true;
    const key = `email_last_uid:${this.cfg.user}`;
    const imap = this.client();
    try {
      await imap.connect();
      // Salt okunur (EXAMINE): kutuda hicbir isaret degisemez, okundu bile olmaz
      const lock = await imap.getMailboxLock('INBOX', { readOnly: true });
      let yeni = 0;
      try {
        const box = imap.mailbox;
        const last = this.store.get(key, null);
        if (last == null || this.store.get(`${key}:validity`) !== String(box.uidValidity)) {
          // Ilk kez: simdiye kadarkileri bildirme, bundan sonrasini izle
          this.store.set(key, Math.max(0, box.uidNext - 1));
          this.store.set(`${key}:validity`, String(box.uidValidity));
        } else if (box.uidNext - 1 > last) {
          let max = last;
          for await (const msg of imap.fetch(`${last + 1}:*`, { uid: true, envelope: true, size: true, flags: true, source: { maxLength: ayar('kanal.epostaKb') * 1000 } }, { uid: true })) {
            if (msg.uid <= last) continue;
            yeni++;
            this.publish({ ...(await describe(msg)), ...(msg.flags?.has?.('\\Seen') ? { goruldu: true } : {}) });
            // Her postadan sonra kaydet: baglanti yarida koparsa bildirilenler tekrar bildirilmez
            if (msg.uid > max) this.store.set(key, (max = msg.uid));
            if (yeni >= 20) break; // bir seferde en fazla 20
          }
        }
      } finally { lock.release(); }
      await imap.logout();
      this.onStatus({ ok: true, error: null, last: Date.now() });
      return { ok: true, yeni };
    } catch (e) {
      const error = /auth|login|credentials|invalid/i.test(e.message + (e.responseText || '')) ? 'Giriş reddedildi: adres ya da uygulama şifresi yanlış.' : `Bağlanılamadı: ${e.message}`;
      this.onStatus({ ok: false, error, last: Date.now() });
      try { imap.close(); } catch { /* zaten kapali */ }
      throw new Error(error);
    } finally { this.busy = false; }
  }

  publish(m) {
    const ekler = m.ekler.length ? ` · ekler: ${m.ekler.join(', ')}` : '';
    // Gonderilme zamani Turkiye saatiyle metinde: postadaki "yarin/bugun" buna gore cozulur
    const ne = m.tarih ? ` · gönderildi: ${trTime(m.tarih)}` : '';
    this.bus.publish({
      source: 'eposta', kind: 'yeni_posta',
      // Sahibi telefonda ya da baska yerde okuduysa haberi var: WhatsApp'taki gibi sessiz not olur
      text: `E-posta — ${m.kimden}: "${m.konu}"${ekler}${ne}${m.goruldu ? '\n(Sahibin bu postayı zaten okudu: ona ayrıca söyleme; gerekiyorsa sessiz not al.)' : ''}`,
      data: m,
    });
  }

  // Sahibi isteyince kutudan okur (salt okunur): uid verilirse o postanin metni, yoksa son postalar
  // (ara: gonderen ya da konuda gecen kelime). Hicbir isaret degismez.
  async read({ ara = '', adet = 10, uid = null } = {}) {
    if (!this.ready) throw new Error('E-posta bağlı değil (Ayarlar → E-posta).');
    const imap = this.client();
    try {
      await imap.connect();
      const lock = await imap.getMailboxLock('INBOX', { readOnly: true });
      try {
        if (uid) {
          const msg = await imap.fetchOne(String(uid), { uid: true, envelope: true, source: { maxLength: ayar('kanal.epostaKb') * 1000 } }, { uid: true });
          if (!msg) return `#${uid} numaralı posta bulunamadı.`;
          const m = await describe(msg);
          if (this.kapi?.kisi(m.kimden)) return `#${uid} numaralı postayı açmıyorum: gönderen, sahibinin okumamı istemediği biri.`;
          return `Kimden: ${m.kimden}\nKonu: ${m.konu}\nTarih: ${m.tarih ? trTime(m.tarih) : '?'}${m.ekler.length ? `\nEkler: ${m.ekler.join(', ')}` : ''}\n\n${m.ozet || '(metin yok)'}`;
        }
        const n = Math.max(1, Math.min(30, Number(adet) || 10));
        let uids;
        const q = String(ara || '').trim();
        // Gmail'de duz IMAP aramasi buyuk kutuda dakikalar surer; Gmail'in kendi aramasi (X-GM-RAW) saniyeler
        const gmail = /gmail\.com$/i.test(this.cfg.imapHost) || imap.capabilities?.has?.('X-GM-EXT-1');
        if (q) uids = (await imap.search(gmail ? { gmraw: `from:(${q}) OR subject:(${q})` } : { or: [{ from: q }, { subject: q }] }, { uid: true })) || [];
        // Son n posta sira numarasiyla: uid'ler arsivleme ve silmeyle seyrelir, uid araligi bos cikip "posta yok" dedirtiyordu
        const toplam = imap.mailbox.exists;
        if (!q) uids = toplam > 0 ? [`${Math.max(1, toplam - n + 1)}:${toplam}`] : [];
        if (!uids.length) return q ? `"${q}" ile eşleşen posta yok.` : 'Gelen kutusu boş.';
        const range = Array.isArray(uids) && typeof uids[0] === 'number' ? uids.slice(-n).join(',') : uids[0];
        const out = [];
        for await (const msg of imap.fetch(range, { uid: true, envelope: true, flags: true }, { uid: Boolean(q) })) {
          const e = msg.envelope || {};
          const f = e.from?.[0] || {};
          out.push({ uid: msg.uid, t: e.date ? new Date(e.date) : null, okunmadi: !msg.flags?.has('\\Seen'), kimden: f.name || f.address || '?', konu: e.subject || '(konu yok)' });
        }
        out.sort((a, b) => b.uid - a.uid);
        // Sahibinin okunmasini istemedigi gonderenler listede yok (konusu bile)
        const gizli = this.kapi ? out.filter((m) => this.kapi.kisi(m.kimden)).length : 0;
        const acik = gizli ? out.filter((m) => !this.kapi.kisi(m.kimden)) : out;
        if (!acik.length) return 'Gösterebileceğim posta yok.';
        return (gizli ? `(Sahibinin okumamı istemediği kişilerden ${gizli} posta listede yok.)\n` : '') + acik.slice(0, n).map((m) => `#${m.uid}${m.okunmadi ? ' [okunmamış]' : ''} ${m.t ? trTime(m.t.toISOString()) : ''} — ${m.kimden}: ${m.konu}`).join('\n')
          + '\n(Bir postanın metni için uid ile tekrar oku.)';
      } finally { lock.release(); }
    } finally { try { await imap.logout(); } catch { /* zaten kapali */ } }
  }

  async send({ kime, konu, metin }) {
    const c = this.settings.get().email;
    if (!c.smtpHost || !c.user || !c.password) throw new Error('Giden posta (SMTP) ayarları eksik');
    const t = this.transportFactory({ host: c.smtpHost, port: c.smtpPort, secure: c.smtpPort === 465, auth: { user: c.user, pass: c.password }, connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 20000 });
    let info;
    try { info = await t.sendMail({ from: c.user, to: kime, subject: konu, text: metin }); } finally { try { t.close?.(); } catch { /* zaten kapali */ } }
    return `Gönderildi (${info.messageId}).`;
  }
}

export const trTime = (iso) => new Date(iso).toLocaleString('tr-TR', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export async function describe(msg) {
  const env = msg.envelope || {};
  const from = env.from?.[0] || {};
  let ozet = '';
  let ekler = [];
  if (msg.source) {
    try {
      const p = await simpleParser(msg.source);
      ozet = String(p.text || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
      ekler = (p.attachments || []).map((a) => a.filename).filter(Boolean).slice(0, 10);
    } catch { /* cozumlenemedi */ }
  }
  return {
    kimden: from.name ? `${from.name} <${from.address}>` : from.address || '?',
    konu: env.subject || '(konu yok)',
    tarih: env.date ? new Date(env.date).toISOString() : null,
    ozet,
    ekler,
  };
}
