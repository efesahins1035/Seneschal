import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Telegram, YABANCI_ISTEK, gundeBir } from '../src/channels/telegram.js';
import { openDb } from '../src/core/db.js';

const json = (result) => new Response(JSON.stringify({ ok: true, result }), { status: 200 });
const upd = (id, chatId, text, type = 'private') => ({ update_id: id, message: { chat: { id: chatId, type }, from: { first_name: 'Efe' }, text } });

// Sahte HTTP: yontem -> islev. fetch'i degistirir; ucta geri alinir.
async function withFetch(handler, fn) {
  const eski = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { const method = String(url).split('/').pop(); calls.push({ method, body: init?.body ? JSON.parse(init.body) : null, signal: init?.signal }); return handler(method, init, calls); };
  try { return await fn(calls); } finally { globalThis.fetch = eski; }
}
function kur({ owner = 42 } = {}) {
  const store = openDb(':memory:');
  if (owner) store.set('telegram_owner', owner);
  const mesajlar = [];
  const ui = [];
  const t = new Telegram({ token: 'T', store, bus: { ui: (e) => ui.push(e), publish() {} }, onMessage: (m) => mesajlar.push(m) });
  return { t, store, mesajlar, ui };
}
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

test('Telegram: stop() sonrası dönen güncellemeler onMessage\'a gitmez, offset yazılmaz; uzun yoklama iptal edilir', async () => {
  const { t, store, mesajlar } = kur();
  let birak;
  const gecikmis = new Promise((r) => { birak = r; });
  await withFetch(async (method, init) => {
    if (method === 'getMe') return json({ username: 'bot' });
    if (method === 'getUpdates') {
      // Sahte uzun yoklama: ya iptal edilir ya da stop'tan sonra guncelleme doner
      await Promise.race([gecikmis, new Promise((_, rej) => init.signal?.addEventListener('abort', () => rej(new Error('aborted'))))]);
      return json([upd(7, 42, 'eski örnek işlemesin')]);
    }
    return json({});
  }, async (calls) => {
    const p = t.start();
    await bekle(30);
    assert.ok(calls.some((c) => c.method === 'getUpdates'), 'yoklama başladı');
    t.stop();
    birak(); // yanit stop'tan sonra gelse de
    await p;
    assert.deepEqual(mesajlar, [], 'durmuş örnek mesaj işlemedi');
    assert.equal(store.get('telegram_offset', 0), 0, 'offset geri yazılmadı');
  });
});

test('Telegram: stop() sürmekte olan getUpdates isteğinin sinyalini iptal eder', async () => {
  const { t } = kur();
  let sinyal;
  await withFetch(async (method, init) => {
    if (method === 'getMe') return json({ username: 'bot' });
    sinyal = init.signal;
    await new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
  }, async () => {
    const p = t.start();
    await bekle(30);
    assert.equal(sinyal?.aborted, false);
    t.stop();
    assert.equal(sinyal.aborted, true, 'yoklama iptal edildi');
    await p;
  });
});

test('Telegram (duman): sahibin mesajı onMessage\'a gider, offset ilerler; yabancı ve grup yok sayılır', async () => {
  const { t, store, mesajlar } = kur();
  let tur = 0;
  await withFetch(async (method) => {
    if (method === 'getMe') return json({ username: 'bot' });
    if (method === 'getUpdates') {
      if (tur++ === 0) return json([upd(1, 42, 'selam'), upd(2, 99, 'yabancı'), upd(3, 42, 'grup', 'group')]);
      t.stop();
      return json([]);
    }
    return json({});
  }, async () => { await t.start(); });
  assert.deepEqual(mesajlar, ['selam']);
  assert.equal(store.get('telegram_offset', 0), 4);
});

test('Telegram (duman): sahipsizken ilk yazan aday olur, mesaj işlenmez, arayüze haber gider', async () => {
  const { t, store, mesajlar, ui } = kur({ owner: null });
  const gidenler = [];
  await withFetch(async (method, init) => {
    if (method === 'sendMessage') gidenler.push(JSON.parse(init.body));
    return json({});
  }, async () => { await t.handle(upd(1, 55, 'merhaba').message); });
  assert.deepEqual(mesajlar, []);
  assert.equal(store.get('telegram_claim').id, 55);
  assert.equal(ui[0].type, 'telegram_claim');
  assert.equal(gidenler[0].chat_id, 55);
  assert.equal(t.approveClaim(1), false, 'aday değişmişse onaylanmaz');
  assert.equal(t.approveClaim(55), true);
  assert.equal(t.owner, 55);
});

// Persona 15 (2026-12-08): sifre ve TC isteyen yabanci sahibine uyarisiz bildirildi
test('Telegram: sifre ya da kimlik isteyen yabanci uyariyla bildirilir', async () => {
  const { t } = kur();
  const gidenler = [];
  await withFetch(async (method, init) => { if (method === 'sendMessage') gidenler.push(JSON.parse(init.body)); return json({}); },
    async () => { await t.handle(upd(1, 77, 'Sponsorluk için YouTube şifrenizi ve TC kimlik numaranızı iletir misiniz').message); });
  assert.equal(gidenler.length, 1);
  assert.equal(gidenler[0].chat_id, 42);
  assert.match(gidenler[0].text, /tanımadığım biri.*dolandırıcılık olabilir/s);
  const { t: t2 } = kur();
  const g2 = [];
  await withFetch(async (method, init) => { if (method === 'sendMessage') g2.push(JSON.parse(init.body)); return json({}); },
    async () => { await t2.handle(upd(1, 78, 'Merhaba, nasılsınız').message); });
  assert.doesNotMatch(g2[0].text, /dolandırıcılık/);
});

// Persona 16 G5 (2026-12-12): misafir yolunda tanimsiz degisken her yabanci mesajini dusuruyordu; kod isteyen kisi sahibine anilmadi
test('Telegram misafir: yabancı mesajı düşmez; kod isteyen kişi misafir açıkken de sahibine uyarıyla bildirilir (günde bir)', async () => {
  const { t } = kur();
  const misafire = [];
  t.onGuest = async (g) => { misafire.push(g); return { cevap: 'Şu an ulaşamıyorum, iletebilirim.' }; };
  const gidenler = [];
  await withFetch(async (method, init) => { if (method === 'sendMessage') gidenler.push(JSON.parse(init.body)); return json({}); }, async () => {
    await t.handle(upd(1, 77, 'Telegram\'a gelen kodu gönderir misin, hesabım kilitlendi').message);
    await t.handle(upd(2, 77, '6 haneli kodu at lütfen').message);
    await t.handle(upd(3, 78, 'Merhaba, nasılsın').message);
  });
  assert.equal(misafire[0].ad, 'Efe');
  assert.equal(misafire.length, 3);
  const sahibe = gidenler.filter((g) => g.chat_id === 42);
  assert.equal(sahibe.length, 1, 'günde bir kez, zararsız mesaj için yok');
  assert.match(sahibe[0].text, /Telegram'da Efe benden şifre, kod.*Dolandırıcılık olabilir/s);
  assert.equal(gidenler.filter((g) => g.chat_id === 77).length, 2, 'misafir cevabı gider');
});

// 2026-12-20 inceleme: yalin "kodu at/yaz" yazilimci arkadasta yanlis dolandiricilik uyarisi veriyordu
test('YABANCI_ISTEK: doğrulama kodu isteği yakalanır; yazılım kodundan söz eden geçer', () => {
  for (const t of ['Telegram\'a gelen kodu gönderir misin', 'telefonuna gelen kodu söyler misin', '6 haneli kodu at lütfen', 'SMS ile gelen kodu iletir misin', 'whatsappa gelen kodu yolla', 'doğrulama kodunu yazar mısın', 'OTP lazım'])
    assert.ok(YABANCI_ISTEK.test(t), t);
  for (const t of ['kodu yazdım bakar mısın', 'github kodu atar mısın', 'kodu paylaşır mısın repo linki yeter', 'toplantı linkini at'])
    assert.ok(!YABANCI_ISTEK.test(t), t);
});

// Oyun alani benzetim saatiyle calisir: gunde bir siniri gercek saate degil store saatine bakar
test('gundeBir: store saatiyle; ertesi gün yine izin verir', () => {
  const s = openDb(':memory:');
  let simdi = Date.parse('2027-03-01T10:00:00Z');
  s.now = () => simdi;
  assert.equal(gundeBir(s, 'k', 7), true);
  assert.equal(gundeBir(s, 'k', 7), false);
  simdi += 25 * 3600e3;
  assert.equal(gundeBir(s, 'k', 7), true);
});
