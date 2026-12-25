import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Email } from '../src/senses/email.js';

const settings = { get: () => ({ email: { enabled: true, user: 'a@b.com', password: 'p', imapHost: 'imap.x.com', imapPort: 993, smtpHost: 'smtp.x.com', smtpPort: 465, checkMinutes: 5 } }) };
const mk = (extra = {}) => new Email({ settings, bus: { publish() {} }, store: { get: () => null, set() {} }, ...extra });

test('E-posta: IMAP istemcisinin soket "error" olayı süreci düşürmez', () => {
  const imap = new EventEmitter();
  imap.close = () => {};
  const e = mk({ imapFactory: () => imap });
  const c = e.client();
  assert.equal(c, imap);
  assert.ok(imap.listenerCount('error') >= 1, 'error dinleyicisi var');
  assert.doesNotThrow(() => imap.emit('error', new Error('ECONNRESET')));
});

test('E-posta: gerçek ImapFlow örneğine de error dinleyicisi takılır', () => {
  const c = mk().client();
  assert.ok(c.listenerCount('error') >= 1);
  assert.doesNotThrow(() => c.emit('error', new Error('ECONNRESET')));
});

test('E-posta: SMTP taşıyıcısı zaman aşımlarıyla kurulur ve gönderimden sonra kapatılır', async () => {
  let secenek; let kapandi = 0;
  const e = mk({ transportFactory: (o) => { secenek = o; return { sendMail: async () => ({ messageId: 'id1' }), close: () => { kapandi++; } }; } });
  assert.match(await e.send({ kime: 'x@y.com', konu: 'k', metin: 'm' }), /id1/);
  assert.equal(secenek.connectionTimeout, 20000);
  assert.equal(secenek.greetingTimeout, 20000);
  assert.equal(secenek.socketTimeout, 20000);
  assert.equal(kapandi, 1);
});

test('E-posta: gönderim hata verse de taşıyıcı kapatılır', async () => {
  let kapandi = 0;
  const e = mk({ transportFactory: () => ({ sendMail: async () => { throw new Error('SMTP yok'); }, close: () => { kapandi++; } }) });
  await assert.rejects(e.send({ kime: 'x', konu: 'k', metin: 'm' }), /SMTP yok/);
  assert.equal(kapandi, 1);
});

test('E-posta: telefonda okunmuş yeni posta "görüldü" işaretiyle gelir ve bildirim değil sessiz not olur', async () => {
  const kv = new Map([['email_last_uid:a@b.com', 5], ['email_last_uid:a@b.com:validity', '1']]);
  const olay = [];
  const posta = (uid, konu, flags) => ({ uid, flags: new Set(flags), envelope: { subject: konu, from: [{ address: 'x@ornek.test' }] } });
  const imap = { on() {}, connect: async () => {}, logout: async () => {}, close() {}, mailbox: { uidNext: 8, uidValidity: 1 }, getMailboxLock: async () => ({ release() {} }),
    async *fetch() { yield posta(6, 'Okunmuş', ['\\Seen']); yield posta(7, 'Yeni', []); } };
  const e = mk({ imapFactory: () => imap, bus: { publish: (x) => olay.push(x) }, store: { get: (k, d) => kv.get(k) ?? d, set: (k, v) => kv.set(k, v) } });
  assert.equal((await e.check()).yeni, 2);
  assert.equal(olay[0].data.goruldu, true);
  assert.match(olay[0].text, /zaten okudu/);
  assert.equal(olay[1].data.goruldu, undefined);
  assert.doesNotMatch(olay[1].text, /zaten okudu/);
  const { tools } = await import('../src/hands/tools.js');
  const said = [];
  const soyle = (event) => tools.find((t) => t.name === 'sahibine_soyle').run({ mesaj: 'Bankadan ekstre geldi, son ödeme 15 Ocak.' }, { say: async (t, o) => { said.push(o.urgency); return {}; }, trigger: 'olay', event: { id: 1, ...event } });
  await soyle(olay[0]); await soyle(olay[1]);
  assert.deepEqual(said, ['sessiz', 'normal']);
});
