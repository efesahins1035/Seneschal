import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Arama, hazirMi, twiml, aramaMetni } from '../src/channels/arama.js';
import { Ulasma, adimlar } from '../src/channels/ulasma.js';
import { setAyarKaynagi } from '../src/core/ayar.js';
import { DEFAULTS } from '../src/core/settings.js';

afterEach(() => setAyarKaynagi(null));
const SID = `AC${'0123456789abcdef'.repeat(2)}`;
function ayarla(arama = {}, ulasma = {}) {
  const s = JSON.parse(JSON.stringify(DEFAULTS));
  Object.assign(s.arama, { sid: SID, token: 'gizli', from: '+15550001111', to: '+905551112233' }, arama);
  Object.assign(s.ulasma, ulasma);
  setAyarKaynagi(() => s);
}
function kur(cevap = { status: 201, body: { sid: 'CA123' } }) {
  const store = openDb(':memory:');
  let t = Date.parse('2026-11-22T12:00:00Z');
  store.now = () => t;
  store.set('kimlik', { ad: 'Asaf', sahip: { ad: 'Efe' } });
  const istekler = [];
  const fetchFn = async (url, o) => { istekler.push({ url, o }); return { ok: cevap.status < 300, status: cevap.status, json: async () => cevap.body }; };
  return { store, istekler, a: new Arama({ ref: { store }, fetchFn }), ileri: (ms) => { t += ms; } };
}

test('arama: kurulu değilse aramaz; kuruluysa Twilio Calls.json\'a doğru istek', async () => {
  setAyarKaynagi(() => DEFAULTS);
  assert.equal(hazirMi(), false);
  const k0 = kur();
  assert.match((await k0.a.ara('x')).hata, /kurulu değil/);
  assert.equal(k0.istekler.length, 0);
  ayarla();
  assert.equal(hazirMi(), true);
  const { a, istekler } = kur();
  const r = await a.ara('Baban hastanede');
  assert.deepEqual(r, { ok: true, sid: 'CA123' });
  assert.equal(istekler[0].url, `https://api.twilio.com/2010-04-01/Accounts/${SID}/Calls.json`);
  assert.equal(istekler[0].o.headers.Authorization, `Basic ${Buffer.from(`${SID}:gizli`).toString('base64')}`);
  const body = istekler[0].o.body;
  assert.equal(body.get('To'), '+905551112233');
  assert.equal(body.get('From'), '+15550001111');
  assert.doesNotMatch(body.get('Twiml'), /hastane/, 'içerik varsayılan söylenmez');
  assert.match(body.get('Twiml'), /Efe, ben Asaf\. Sana acil bir mesajım var\. Telefonundaki Telegram/);
});

test('arama: içerik ayarı açıksa söylenir; TwiML kaçışlı, iki kez okunur', () => {
  ayarla({ icerik: true });
  const { store } = kur();
  assert.match(aramaMetni(store, 'Baban <hastanede>'), /Sana acil bir mesajım var\. Baban <hastanede>/);
  const x = twiml('a & <b>');
  assert.equal(x, '<Response><Say language="tr-TR" voice="Polly.Filiz">a &amp; &lt;b&gt;</Say><Pause length="1"/><Say language="tr-TR" voice="Polly.Filiz">a &amp; &lt;b&gt;</Say></Response>');
});

test('arama: günlük sınır; ertesi gün sıfırlanır; Twilio hatası düzgün döner', async () => {
  ayarla({ gunluk: 2 });
  const { a, ileri } = kur();
  assert.equal((await a.ara('1')).ok, true);
  assert.equal((await a.ara('2')).ok, true);
  assert.match((await a.ara('3')).hata, /sınırı doldu \(2\)/);
  ileri(86400e3);
  assert.equal((await a.ara('4')).ok, true);
  const h = kur({ status: 400, body: { message: 'The number is unverified' } });
  assert.match((await h.a.ara('x')).hata, /Twilio: The number is unverified/);
});

test('arama: ulaşma zincirinde yalnız kuruluysa adım olur; zincir sahibini arar', async () => {
  ayarla({ sid: '' }, { aramaDk: 10 });
  assert.deepEqual(adimlar().map((x) => x.ad), ['telegram', 'ses']);
  ayarla({}, { aramaDk: 10, sesDk: 0 });
  assert.deepEqual(adimlar().map((x) => x.ad), ['telegram', 'arama']);
  const { store, a, istekler, ileri } = kur();
  const u = new Ulasma({ ref: { store }, gate: null, telegram: () => null, arama: a });
  u.baslat({ metin: 'acil' });
  ileri(5 * 60e3); await u.tick();
  ileri(5 * 60e3);
  const r = await u.tick();
  assert.equal(r[0].ad, 'arama');
  assert.equal(r[0].sonuc, 'telefonla arandı');
  assert.equal(istekler.length, 1);
});
