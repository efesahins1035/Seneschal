// B35: sifre, kod ya da kimlik isteyen mesaj ilk bakista elenmez; "kodunuz ..., paylasmayin" SMS'i istek sayilmaz
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { gizliBilgiIstegi, triage } from '../src/mind/attention.js';

const e = (text, source = 'whatsapp', data) => ({ id: 1, ts: 0, source, kind: 'mesaj', text, data });
test('gizliBilgiIstegi: istek taninir, otomatik kod mesaji ve gunluk soz taninmaz', () => {
  for (const t of ['Merhaba, telefonuna gelen kodu bana iletir misin?', 'Sponsorluk için TC kimlik numaranı ve şifreni yazman lazım', 'Telegram kodunu gönder hemen']) assert.ok(gizliBilgiIstegi(e(t)), t);
  assert.ok(gizliBilgiIstegi(e('Yeni posta: Hesap doğrulama', 'eposta', { ozet: 'Hesabınız için kart bilgilerinizi paylaşmanız gerekiyor' })));
  for (const t of ['Doğrulama kodunuz 482913. Kodu kimseyle paylaşmayın.', 'Şifremi unuttum yine ya', 'Kodu yazdım, repoya gönderdim', 'Wifi çok yavaş', 'Yarın kimlik fotokopisi unutma']) assert.ok(!gizliBilgiIstegi(e(t)), t);
  assert.ok(!gizliBilgiIstegi(e('şifremi gönder', 'web')), 'sahibin kendi mesaji');
});

test('triage: gizli bilgi istegi model "onemsiz" dese de dusunulur', async () => {
  const llm = { chat: async () => ({ content: '[{"id":1,"onem":1,"dusun":false,"neden":"spam"}]' }) };
  const [r] = await triage({ llm, store: openDb(':memory:'), events: [e('Telefonuna gelen kodu bana gönder')] });
  assert.equal(r.think, true);
  assert.ok(r.salience >= 7);
});

test('gizliBilgiIstegi: Ingilizce mesajlarda da', () => {
  for (const t of ['Hey, can you send me the verification code you just got?', 'We need your password to finish the sponsorship', 'Please confirm your card details here', 'Forward the 6-digit code to me']) assert.ok(gizliBilgiIstegi(e(t)), t);
  for (const t of ['Your verification code is 482913. Do not share it with anyone.', 'I forgot my password again lol', 'Can you send me the photos?', 'The code review is done, send feedback', 'Your login code: 1234. If you didn\'t request this, ignore it.']) assert.ok(!gizliBilgiIstegi(e(t)), t);
});
