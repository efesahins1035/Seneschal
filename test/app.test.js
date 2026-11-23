import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings } from '../src/core/settings.js';
import { createApp } from '../src/app.js';
import { nameSelf } from '../src/core/identity.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sen-test-'));

test('ayarlar: varsayılan < dosya < ortam; gizliler maskeli, ortamdan gelenler kilitli', () => {
  const dir = tmp();
  const file = path.join(dir, 'ayarlar.json');
  const s = new Settings({ file, env: { OLLAMA_MODEL: 'qwen' }, secure: false });
  assert.equal(s.get().llm.provider, 'ollama');
  assert.equal(s.get().llm.ollamaModel, 'qwen');
  const changed = [];
  s.on('change', (k) => changed.push(...k));
  s.update({ llm: { anthropicKey: ' sk-ant-1234567890abcd​ ', provider: 'anthropic' }, pulseMinutes: 99999, bilinmeyen: 1 });
  assert.deepEqual(changed.sort(), ['llm.anthropicKey', 'llm.provider', 'pulseMinutes']);
  assert.equal(s.get().llm.anthropicKey, 'sk-ant-1234567890abcd', 'boşluk ve görünmez karakter temizlenir');
  assert.equal(s.get().pulseMinutes, 1440, 'sınırlanır');
  const v = s.view();
  assert.deepEqual(v.llm.anthropicKey, { set: true, hint: 'sk-…cd' });
  assert.ok(!JSON.stringify(v).includes('1234567890'), 'arayüze tam anahtar gitmez');
  assert.deepEqual(v.locked, ['llm.ollamaModel']);
  // dosyadan geri okunur
  const s2 = new Settings({ file, env: {}, secure: false });
  assert.equal(s2.get().llm.provider, 'anthropic');
  assert.throws(() => s.update({ llm: { provider: 'bilinmeyen' } }), /Bilinmeyen/);
});

test('ayarlar: ipucu gizli değerin en fazla dörtte birini gösterir', async () => {
  const { mask } = await import('../src/core/secret.js');
  const shown = (h) => h.replace('…', '').replace(/•/g, '').length;
  for (const s of ['abcd efgh ijkl mnop'.replace(/ /g, ''), 'sk-ant-api03-' + 'x'.repeat(80), '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw']) {
    assert.ok(shown(mask(s)) <= s.length / 4, `${s.length} haneden ${shown(mask(s))} görünüyor`);
  }
  assert.equal(mask('kisa1'), '••••', 'kısa şifrenin hiçbir hanesi görünmez');
  assert.equal(mask(''), '');
});

test('ayarlar: Windows şifrelemesiyle saklanır', { skip: process.platform !== 'win32' }, () => {
  const dir = tmp();
  const file = path.join(dir, 'ayarlar.json');
  const s = new Settings({ file, env: {} });
  s.update({ telegram: { token: '123:gizli-token' } });
  const raw = fs.readFileSync(file, 'utf8');
  assert.ok(!raw.includes('gizli-token'));
  assert.match(raw, /dpapi:/);
  assert.equal(new Settings({ file, env: {} }).get().telegram.token, '123:gizli-token');
});

let nextPort = 0;
async function startTestApp() {
  const dir = tmp();
  const port = 18300 + (process.pid % 20) * 2 + (nextPort++); // 79xx: gercek Seneschal ve deneme ornekleriyle cakisiyordu
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const base = `http://127.0.0.1:${port}`;
  const post = (p, body, headers = { 'X-Seneschal': '1' }) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { app, dir, base, post };
}

test('API: arayüz klasörünün dışına çıkılamaz; başka porta ait Host reddedilir; Telegram onayı aday ister', async () => {
  const { app, base, post } = await startTestApp();
  try {
    const http = await import('node:http');
    const raw = (p, headers = {}) => new Promise((resolve) => {
      const u = new URL(base);
      http.get({ host: u.hostname, port: u.port, path: p, headers }, (r) => { let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => resolve({ code: r.statusCode, body: b })); });
    });
    for (const p of ['/../src/app.js', '/..%2f..%2fsrc%2fapp.js', '/%2e%2e/%2e%2e/package.json', '/..\\..\\package.json', '/../data/ayarlar.json']) {
      const r = await raw(p);
      assert.ok(!r.body.includes('createApp') && !r.body.includes('"dependencies"'), `${p} dışarı sızdı`);
    }
    assert.equal((await raw('/app.css')).code, 200, 'arayüz dosyaları sunulur');
    // DNS yeniden baglama: dogru adres ama baska port
    assert.equal((await raw('/api/state', { Host: '127.0.0.1:1' })).code, 403);
    assert.equal((await post('/api/telegram/claim', {})).status, 400, 'hangi aday onaylandığı belirtilmeli');
  } finally { await app.stop(); }
});

test('API: yerel olmayan Host ve başlıksız POST reddedilir; model yoksa durum söylenir', async () => {
  const { app, base, post } = await startTestApp();
  try {
    const http = await import('node:http');
    const code = await new Promise((resolve) => {
      http.get(`${base}/api/state`, { headers: { Host: 'kotu-site.com' } }, (r) => { r.resume(); resolve(r.statusCode); });
    });
    assert.equal(code, 403);
    assert.equal((await post('/api/sus', { on: true }, {})).status, 403);
    assert.equal((await post('/api/sus', { on: true })).status, 200);
    assert.equal(app.gate.muted, true);
    const m = await app.checkModel();
    assert.equal(m.ok, false);
    assert.match(m.error, /ulaşılamıyor/);
    const st = await (await fetch(`${base}/api/settings`)).json();
    assert.ok(st.perms.some((p) => p.tool === 'baskasina_mesaj' && p.mode === 'golge'));
    assert.equal((await post('/api/perms', { tool: 'baskasina_mesaj', mode: 'saçma' })).status, 400);
    assert.equal((await post('/api/perms', { tool: 'baskasina_mesaj', mode: 'sor' })).status, 200);
    assert.equal(app.gate.perms().baskasina_mesaj, 'sor');
  } finally { await app.stop(); }
});

test('veri: dışa aktar ve yedekleyerek sıfırla', async () => {
  const { app, base, post, dir } = await startTestApp();
  try {
    nameSelf(app.store, 'Mira', 'test');
    app.store.remember({ kind: 'kisi', subject: 'Can', text: 'arkadaşı' });
    app.store.set('telegram_owner', 4242);
    app.store.set('email_last_uid:a@b.c', 77);
    assert.throws(() => app.exportData(), /Onay/, 'onaysız dışa aktarım yok');
    assert.equal((await fetch(`${base}/api/export`)).status, 404, 'GET bağlantısı yok');
    assert.equal((await post('/api/export', {})).status, 400, 'onay metni olmadan inmez');
    assert.equal((await post('/api/export', { onay: 'AKTAR' }, {})).status, 403, 'özel başlık olmadan inmez');
    const ex = await post('/api/export', { onay: 'AKTAR' });
    assert.match(ex.headers.get('content-disposition'), /Mira-/);
    const data = await ex.json();
    assert.equal(data.kimlik.ad, 'Mira');
    assert.ok(data.hafiza.some((m) => m.subject === 'Can'));
    assert.equal((await post('/api/reset', { onay: 'evet' })).status, 400);
    const r = await (await post('/api/reset', { onay: 'SIFIRLA' })).json();
    assert.ok(fs.existsSync(path.join(r.yedek, 'seneschal.db')), 'eski veri yedekte');
    const st = await (await fetch(`${base}/api/state`)).json();
    assert.equal(st.kimlik.ad, null, 'yeni ve adsız doğar');
    assert.ok(!st.memories.some((m) => m.subject === 'Can'));
    assert.ok(r.yedek.startsWith(dir));
    // Yeniden dogan kisilik; sahibin Telegram baglantisi ve okunmus e-posta isareti korunur
    assert.equal(app.store.get('telegram_owner', null), 4242);
    assert.equal(app.store.get('email_last_uid:a@b.c', null), 77);
  } finally { await app.stop(); }
});

test('telegram: sadece sahibi; dosyayı indirip kaydeder ve zihne söyler', async () => {
  const { Telegram } = await import('../src/channels/telegram.js');
  const { openDb } = await import('../src/core/db.js');
  const store = openDb(':memory:');
  const heard = [];
  const sent = [];
  const inbox = tmp();
  const tg = new Telegram({ token: 'T', store, bus: { ui() {} }, inbox, onMessage: (t) => heard.push(t) });
  tg.call = async (method, body) => {
    if (method === 'sendMessage') { sent.push(body); return {}; }
    if (method === 'getFile') return { file_path: 'documents/file_1.pdf' };
    throw new Error(method);
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('PDF-ICERIK');
  try {
    // sahipsizken ilk yazan aday olur, mesaji islenmez
    await tg.handle({ chat: { id: 5, type: 'private' }, from: { first_name: 'Deniz' }, text: 'selam' });
    assert.equal(heard.length, 0);
    assert.equal(store.get('telegram_claim').id, 5);
    // sahibi Deniz'i gorurken arada bir yabanci yazarsa, onay yabanciyi baglamamali
    await tg.handle({ chat: { id: 7, type: 'private' }, from: { first_name: 'Yabancı' }, text: 'ben de' });
    assert.equal(tg.approveClaim(5), false, 'gösterilen aday değişti; onaylanmaz');
    assert.equal(store.get('telegram_owner'), null);
    await tg.handle({ chat: { id: 5, type: 'private' }, from: { first_name: 'Deniz' }, text: 'selam' });
    assert.ok(tg.approveClaim(5));
    await tg.handle({ chat: { id: 9, type: 'private' }, text: 'yabancı' });
    assert.equal(heard.length, 0, 'yabancı yok sayılır');
    await tg.handle({ chat: { id: 5, type: 'private' }, document: { file_id: 'f', file_name: 'Vize: konular.pdf', file_size: 10 }, caption: 'çalışmam lazım' });
    assert.equal(heard.length, 1);
    assert.match(heard[0], /Vize_ konular\.pdf/);
    assert.match(heard[0], /çalışmam lazım/);
    const saved = heard[0].match(/Kaydedildi: (.+)\.\]$/)[1];
    assert.equal(fs.readFileSync(saved, 'utf8'), 'PDF-ICERIK');
  } finally { globalThis.fetch = realFetch; }
});

test('e-posta: olay metninde gönderilme zamanı Türkiye saatiyle yazar', async () => {
  const { Email } = await import('../src/senses/email.js');
  const got = [];
  Email.prototype.publish.call({ bus: { publish: (e) => got.push(e) } }, { kimden: 'a@b.c', konu: 'Vize', ekler: [], tarih: '2026-10-16T19:30:00.000Z' });
  assert.match(got[0].text, /gönderildi: .*16 Ekim.*22:30/, 'UTC 19:30 = İstanbul 22:30');
});

test('e-posta: postayı çözümler; göndermek gölge modda yapılmaz', async () => {
  const { describe } = await import('../src/senses/email.js');
  const source = Buffer.from('From: Hoca <hoca@uni.edu.tr>\r\nTo: ben@x.com\r\nSubject: =?UTF-8?B?Vml6ZSB0YXJpaGk=?=\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nVize 22 Ekim saat 10:00, B201.\r\n--b\r\nContent-Type: application/pdf; name=konular.pdf\r\nContent-Disposition: attachment; filename=konular.pdf\r\n\r\nJVBERi0=\r\n--b--\r\n');
  const m = await describe({ envelope: { from: [{ name: 'Hoca', address: 'hoca@uni.edu.tr' }], subject: 'Vize tarihi', date: new Date('2026-10-15') }, source });
  assert.equal(m.kimden, 'Hoca <hoca@uni.edu.tr>');
  assert.match(m.ozet, /22 Ekim/);
  assert.deepEqual(m.ekler, ['konular.pdf']);

  const { app } = await startTestApp();
  try {
    let sent = 0;
    app.gate.services.email = { send: async () => { sent++; return 'gönderildi'; } };
    const r = await app.gate.execute('eposta_gonder', { kime: 'hoca@uni.edu.tr', konu: 'Soru', metin: 'Merhaba', neden: 'sınav' }, { trigger: 'olay' });
    assert.match(r.text, /GÖLGE/);
    assert.equal(sent, 0);
    const id = app.store.recentActions(1)[0].id;
    await app.gate.decide(id, 'evet');
    assert.equal(sent, 0, 'gölge raporda "evet" sadece "doğru düşünmüşsün" demek; gönderilmez');
    assert.match(await app.gate.decide(id, 'evet'), /zaten "doğru"/);
    await app.gate.decide(id, 'yap');
    assert.equal(sent, 1, 'sahibi açıkça "yap" deyince gönderilir');
    const p = await app.gate.execute('eposta_gonder', { kime: '112 acil', konu: 'x', metin: 'x', neden: 'x' }, { trigger: 'olay' });
    assert.match(p.text, /ENGELLENDİ/);
    app.settings.update({ email: { password: 'uygulama-sifresi', checkMinutes: 999 } });
    assert.equal(app.settings.get().email.checkMinutes, 120);
    assert.ok(!JSON.stringify(app.settings.view()).includes('uygulama-sifresi'));
  } finally { await app.stop(); }
});

test('görünüm: sahibi giydirince Seneschal\'a kendi zevkiyle tepki vermesi için olay gider', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-test-'));
  const app = await createApp({ dataDir: dir, port: 18299, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  try {
    const post = (b) => fetch('http://127.0.0.1:18299/api/gorunum', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify(b) }).then((r) => r.json());
    await post({ cinsiyet: 'kadin', tilsim: '#b388ff' });
    const v = await post({ giy: { kapuson: 'kedi', ust: 'kazak', ustRenk: '#ff8800' } });
    assert.equal(v.bugun?.kim, 'sahip', JSON.stringify(v).slice(0, 300));
    const ev = app.store.recentEvents(5).find((e) => e.source === 'gorunum');
    assert.ok(ev, 'olay yayınlandı');
    assert.match(ev.text, /Sahibin görünümünü değiştirdi.*Kedi kulaklı.*Kendi zevkine göre/s);
    const st = await fetch('http://127.0.0.1:18299/api/state').then((r) => r.json());
    assert.equal(st.tilsim, '#b388ff');
    const js = await fetch('http://127.0.0.1:18299/wardrobe.js');
    assert.match(js.headers.get('content-type'), /javascript/);
  } finally { await app.stop(); }
});

test('Telegram: açılışta ağ yoksa vazgeçmez, yeniden dener; token hatasında durur', async () => {
  const { Telegram } = await import('../src/channels/telegram.js');
  const { openDb } = await import('../src/core/db.js');
  const statuses = [];
  const tg = new Telegram({ token: 'T', store: openDb(':memory:'), bus: { ui() {} }, onMessage: () => {} });
  tg.retryMs = 5;
  tg.onStatus = (s) => statuses.push(s);
  let tries = 0;
  tg.call = async (method) => {
    if (method === 'getMe') { if (++tries < 3) throw new Error('fetch failed'); return { username: 'timur_bot' }; }
    tg.stop(); // ilk getUpdates'te dur
    return [];
  };
  await tg.start();
  assert.equal(tries, 3);
  assert.match(statuses[0].error, /yeniden denenecek/);
  assert.ok(statuses.some((s) => s.ok === true && s.bot === 'timur_bot'));
  const bad = new Telegram({ token: 'T', store: openDb(':memory:'), bus: { ui() {} }, onMessage: () => {} });
  const st = [];
  bad.onStatus = (s) => st.push(s);
  let n = 0;
  bad.call = async () => { n++; throw new Error('401 Unauthorized'); };
  await bad.start();
  assert.equal(n, 1);
  assert.equal(st[0].error, 'Telegram token geçersiz.');
});
