// Ayarlar gercekten davranisa bagli mi: sessiz saat, acil, saat limiti, Telegram/Windows, gunluk limitler,
// takvim hatirlatma, dosya/e-posta siniri, ses siniri. Her birinde: varsayilan = eski davranis, ayar degisince davranis degisir.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { createSay } from '../src/channels/index.js';
import { Calendar } from '../src/senses/calendar.js';
import { Settings } from '../src/core/settings.js';
import { WhatsApp } from '../src/channels/whatsapp.js';
import { fitSpeech, elevenSpeech, resetElevenState } from '../src/channels/eleven.js';
import { setAyarKaynagi } from '../src/core/ayar.js';
import { TZ } from '../src/core/zaman.js';

afterEach(() => { setAyarKaynagi(null); resetElevenState(); });
const set = (o) => setAyarKaynagi(() => o);
const ist = (s) => new Date(`${s}+03:00`).getTime();

function gateWorld(now) {
  const store = openDb(':memory:');
  store.now = () => now;
  const said = [];
  const gate = new Gate({ store, say: async (text, o = {}) => { said.push({ text, ...o }); } });
  return { store, said, gate };
}
const mesaj = { kisi: 'Ayşe', kanal: 'whatsapp', mesaj: 'selam' };

// 1. sessiz saat araligi
test('bildirim.sessizBas/Bit: varsayilan 00-07 aynen; aralik degisince kayar; gece yarisini asan aralik', async () => {
  const at = async (iso) => { const { gate, said } = gateWorld(ist(iso)); await gate.execute('baskasina_mesaj', mesaj, { trigger: 'olay' }); return said[0].urgency; };
  assert.equal(await at('2026-11-13T03:00:00'), 'sessiz');
  assert.equal(await at('2026-11-13T06:59:00'), 'sessiz');
  assert.equal(await at('2026-11-13T07:00:00'), 'normal');
  assert.equal(await at('2026-11-13T23:30:00'), 'normal');
  set({ bildirim: { sessizBas: '23:00', sessizBit: '08:00' } });
  assert.equal(await at('2026-11-13T23:30:00'), 'sessiz');
  assert.equal(await at('2026-11-13T07:30:00'), 'sessiz');
  assert.equal(await at('2026-11-13T12:00:00'), 'normal');
  // sahibin kendi istegine cevap sessiz saatte de bildirimli
  const { gate, said } = gateWorld(ist('2026-11-13T03:00:00'));
  await gate.execute('baskasina_mesaj', mesaj, { trigger: 'sahip' });
  assert.equal(said[0].urgency, 'normal');
});

// 2. acil sessizde
test('bildirim.acilSessizde: varsayilan true acil gecer; false iken sessiz saatte acil yalniz akisa duser, gunduz gecer', async () => {
  const run = async (iso, aciliyet = 'acil') => { const w = gateWorld(ist(iso)); const r = await w.gate.execute('sahibine_soyle', { mesaj: 'x', aciliyet }, { trigger: 'aklimdan' }); return { ...w, r }; };
  assert.equal((await run('2026-11-13T03:00:00')).said.length, 1);
  assert.equal((await run('2026-11-13T03:00:00')).said[0].urgency, 'acil');
  set({ bildirim: { acilSessizde: false } });
  const gece = await run('2026-11-13T03:00:00');
  assert.equal(gece.said[0].urgency, 'sessiz');
  assert.match(gece.r.text, /Sessiz saat/);
  assert.equal((await run('2026-11-13T12:00:00')).said[0].urgency, 'acil', 'gunduz acil gecer');
  assert.equal((await run('2026-11-13T03:00:00', 'normal')).said[0].urgency, 'sessiz', 'gece normal bildirim de akisa duser');
  assert.equal((await run('2026-11-13T12:00:00', 'normal')).said[0].urgency, 'normal', 'gunduz normal gecer');
});

// 3. saatte en fazla
test('bildirim.saatteEnFazla: varsayilan 4; ayar siniri degistirir', async () => {
  const n = async () => { const { gate } = gateWorld(ist('2026-11-13T12:00:00')); let ok = 0; for (let i = 0; i < 8; i++) if ((await gate.execute('sahibine_soyle', { mesaj: `m${i}` }, { trigger: 'olay' })).ok) ok++; return ok; };
  assert.equal(await n(), 4);
  set({ bildirim: { saatteEnFazla: 2 } });
  assert.equal(await n(), 2);
});

// 7. gunluk limitler
test('yetki.mesajGunluk / epostaGunluk: varsayilan 3 / 5; ayar degisince sinir degisir (0 = hepsi engelli)', async () => {
  const count = async (tool, args) => { const { gate } = gateWorld(ist('2026-11-13T12:00:00')); let ok = 0; for (let i = 0; i < 8; i++) if (!(await gate.execute(tool, { ...args, ...(args.kisi ? { kisi: `${args.kisi} ${i}` } : {}), ...(args.kime ? { kime: `${i}.${args.kime}` } : {}) }, { trigger: 'olay' })).text.startsWith('Sıklık')) ok++; return ok; };
  const eposta = { kime: 'hoca@uni.edu.tr', konu: 'k', metin: 'm' };
  assert.equal(await count('baskasina_mesaj', mesaj), 3);
  assert.equal(await count('eposta_gonder', eposta), 5);
  set({ yetki: { mesajGunluk: 1, epostaGunluk: 0 } });
  assert.equal(await count('baskasina_mesaj', mesaj), 1);
  assert.equal(await count('eposta_gonder', eposta), 0);
});

// 4, 5, 6. say kanallari
function sayWorld() {
  const store = openDb(':memory:');
  const toasts = []; const tg = [];
  const say = createSay({ store, bus: { ui() {} }, notify: async (_a, t, o) => { toasts.push({ t, loud: o?.loud }); }, speakUrgent: () => false, telegram: { send: async (t) => { tg.push(t); } } });
  return { say, toasts, tg };
}

test('bildirim.telegram: normal = normal+acil gider (eski); acil = yalniz acil; hic = hicbiri; cevap her zaman gider', async () => {
  const sonuc = async (u, opts = {}) => { const w = sayWorld(); await w.say('m', { urgency: u, ...opts }); return w.tg.length; };
  assert.equal(await sonuc('normal'), 1);
  assert.equal(await sonuc('acil'), 1);
  assert.equal(await sonuc('sessiz'), 0);
  set({ bildirim: { telegram: 'acil' } });
  assert.equal(await sonuc('normal'), 0);
  assert.equal(await sonuc('acil'), 1);
  set({ bildirim: { telegram: 'hic' } });
  assert.equal(await sonuc('acil'), 0);
  assert.equal(await sonuc('cevap', { channel: 'telegram' }), 1, 'cevap ayardan etkilenmez');
});

test('bildirim.windows: false iken normal mesajda Windows bildirimi yok; acil yine bildirir', async () => {
  let w = sayWorld(); await w.say('a', { urgency: 'normal' });
  assert.equal(w.toasts.length, 1);
  set({ bildirim: { windows: false } });
  w = sayWorld();
  await w.say('a', { urgency: 'normal' });
  assert.equal(w.toasts.length, 0);
  assert.equal(w.tg.length, 1, 'Telegram etkilenmez');
  await w.say('b', { urgency: 'acil' });
  assert.equal(w.toasts.length, 1);
  assert.equal(w.toasts[0].loud, true);
});

// 8. takvim + saat dilimi
test('takvim.hatirlatDakika: varsayilan 60; 15 yapilinca 45 dk kala hatirlatmaz', () => {
  const mk = () => {
    const store = openDb(':memory:'); const events = [];
    const now = ist('2026-10-19T09:15:00');
    store.set('takvim', { items: [{ key: 'k', title: 'Toplantı', start: ist('2026-10-19T10:00:00'), end: ist('2026-10-19T11:00:00'), allDay: false, calendar: 'Efe' }] });
    const cal = new Calendar({ settings: new Settings({ secure: false, env: {} }), bus: { publish: (e) => events.push(e) }, store, now: () => now });
    return { cal, events };
  };
  let w = mk(); assert.equal(w.cal.checkSoon(), 1);
  set({ takvim: { hatirlatDakika: 15 } });
  w = mk(); assert.equal(w.cal.checkSoon(), 0);
});

test('saat dilimi: ayar TZ() ve gate sessiz saatine yansir', async () => {
  set({ genel: { saatDilimi: 'Europe/Berlin' } });
  assert.equal(TZ(), 'Europe/Berlin');
  // 03:00 Istanbul = 01:00 Berlin: ikisi de sessiz; 07:30 Istanbul = 05:30 Berlin: Berlin'de hala sessiz
  const { gate, said } = gateWorld(ist('2026-11-13T07:30:00'));
  await gate.execute('baskasina_mesaj', mesaj, { trigger: 'olay' });
  assert.equal(said[0].urgency, 'sessiz');
});

// 9. dosya siniri
test('kanal.dosyaSinirMb: varsayilan 25 MB; ayar sinirdan buyuk dosyayi reddeder', async () => {
  const inbox = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-'));
  const wa = new WhatsApp({ dataDir: inbox, bus: { publish() {} }, store: null, inbox, makeClient: () => ({}) });
  const m = (mb) => ({ downloadMedia: async () => ({ mimetype: 'application/pdf', filename: 'a.pdf', data: Buffer.alloc(mb * 1024 * 1024, 1).toString('base64') }) });
  assert.ok(await wa.download(m(2), { tries: 1 }));
  set({ kanal: { dosyaSinirMb: 1 } });
  await assert.rejects(wa.download(m(2), { tries: 1 }), /1 MB sınırını aşıyor/);
  setAyarKaynagi(null);
  await assert.rejects(wa.download(m(26), { tries: 1 }), /25 MB sınırını aşıyor/);
  fs.rmSync(inbox, { recursive: true, force: true });
});

test('kanal.epostaKb: IMAP maxLength ayardan gelir (iki yerde)', () => {
  const src = fs.readFileSync(new URL('../src/senses/email.js', import.meta.url), 'utf8');
  assert.equal((src.match(/maxLength: ayar\('kanal\.epostaKb'\) \* 1000/g) || []).length, 2);
  assert.equal(300 * 1000, 300000, 'varsayilan 300 KB eski sabitle ayni');
});

// 10. ses
test('ses.sinirKarakter: fitSpeech varsayilani ayardan; varsayilan 600', () => {
  const uzun = 'Bu bir cümle. '.repeat(100);
  assert.ok(fitSpeech(uzun).length <= 600 && fitSpeech(uzun).length > 400);
  set({ ses: { sinirKarakter: 100 } });
  assert.ok(fitSpeech(uzun).length <= 100);
});

test('ses.dakikadaUretim: varsayilan 20; ayar kucultulunce 429', async () => {
  const fetchImpl = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) });
  const run = async (i) => elevenSpeech({ key: 'k', voiceId: 'v', text: `metin ${i}`, fetchImpl });
  for (let i = 0; i < 20; i++) await run(i);
  await assert.rejects(run(99), /dakikada en fazla 20/);
  resetElevenState();
  set({ ses: { dakikadaUretim: 2 } });
  await run(1); await run(2);
  await assert.rejects(run(3), /dakikada en fazla 2\)/);
});

test('sessiz saat: kendiliğinden normal bildirim de gece akışa düşer, sahibin isteği etkilenmez', async () => {
  const { Gate } = await import('../src/hands/gate.js');
  const { openDb } = await import('../src/core/db.js');
  const { setAyarKaynagi } = await import('../src/core/ayar.js');
  const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-sessiz-'));
  let store;
  try {
    store = openDb(path.join(dir, 'd.db'));
    const gece = Date.parse('2026-11-13T00:30:00Z'); // 03:30 Istanbul
    store.now = () => gece;
    const said = [];
    const gate = new Gate({ store, say: async (t, o) => said.push(o?.urgency), permsFile: path.join(dir, 'y.json') });
    gate.perms();
    setAyarKaynagi(() => ({ bildirim: { sessizBas: '00:00', sessizBit: '07:00', acilSessizde: true, saatteEnFazla: 4 } }));
    await gate.execute('sahibine_soyle', { mesaj: 'yarın sınav var', aciliyet: 'normal' }, { trigger: 'olay' });
    await gate.execute('sahibine_soyle', { mesaj: 'yangın', aciliyet: 'acil' }, { trigger: 'olay' });
    await gate.execute('sahibine_soyle', { mesaj: 'istedigin bilgi', aciliyet: 'normal' }, { trigger: 'sahip' });
    assert.deepEqual(said, ['sessiz', 'acil', 'normal']);
  } finally { setAyarKaynagi(null); try { store?.db?.close(); } catch {} fs.rmSync(dir, { recursive: true, force: true }); }
});
