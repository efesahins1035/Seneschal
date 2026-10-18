// Duyu ve el: e-posta. Gelen kutusuna belirli araliklarla bakar, yeni postalari olay olarak bildirir.
// Postalara dokunmaz: okundu isaretlemez, silmez, tasimaz (BODY.PEEK). Ilk baglantida eski postalari
// sel gibi akitmaz; o andan sonra gelenleri gorur. Gonderim sadece yetki kapisindan gecen arac ile.
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import nodemailer from 'nodemailer';

export class Email {
  constructor({ settings, bus, store, onStatus = () => {} }) {
    Object.assign(this, { settings, bus, store, onStatus });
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
    return new ImapFlow({ host: c.imapHost, port: c.imapPort, secure: c.imapPort === 993, auth: { user: c.user, pass: c.password }, logger: false, socketTimeout: 60000 });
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
          for await (const msg of imap.fetch(`${last + 1}:*`, { uid: true, envelope: true, size: true, source: { maxLength: 300000 } }, { uid: true })) {
            if (msg.uid <= last) continue;
            yeni++;
            this.publish(await describe(msg));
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
      text: `E-posta — ${m.kimden}: "${m.konu}"${ekler}${ne}`,
      data: m,
    });
  }

  async send({ kime, konu, metin }) {
    const c = this.settings.get().email;
    if (!c.smtpHost || !c.user || !c.password) throw new Error('Giden posta (SMTP) ayarları eksik');
    const t = nodemailer.createTransport({ host: c.smtpHost, port: c.smtpPort, secure: c.smtpPort === 465, auth: { user: c.user, pass: c.password } });
    const info = await t.sendMail({ from: c.user, to: kime, subject: konu, text: metin });
    return `Gönderildi (${info.messageId}).`;
  }
}

export const trTime = (iso) => new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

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
