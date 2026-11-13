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
