import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';

const yap = (store, ad, a) => tools.find((t) => t.name === ad).run(a, { store, trigger: 'sahip' });
const GUN = 86400e3;

test('biten is ayni kisiyle ilgili baska isi kapatmaz; gercek ikizi kapatir', () => {
  const s = openDb(':memory:');
  const t = Date.now();
  const durum = (id) => s.db.prepare('SELECT status FROM agenda WHERE id = ?').get(id).status;
  s.addAgenda({ title: "Raporun 3. bölümünü düzeltip Prof. Demir'e gönder", due: t + 3 * GUN });
  s.addAgenda({ title: "Prof. Demir'in odasına uğra", due: t + 4 * GUN });
  yap(s, 'gundem_guncelle', { id: 1, durum: 'bitti' });
  assert.equal(durum(2), 'acik');
  s.addAgenda({ title: 'Tez özeti', due: t + 5 * GUN });
  s.addAgenda({ title: "Özeti Weber'e gönder", due: t + 5 * GUN });
  assert.match(yap(s, 'gundem_guncelle', { id: 3, durum: 'bitti' }), /Weber/);
  assert.equal(durum(4), 'bitti');
});

test('tekrar eden hatirlatma: sahibi Turkce, Ingilizce ya da onayla silince kapanir; yalniz degistirince kapanmaz', () => {
  const dene = (metin) => {
    const s = openDb(':memory:');
    const id = s.addIntention({ due: Date.now() + GUN, text: 'x', sahibine: 'Kirayı öde.', tekrar: 'aylik:1' });
    s.addMessage({ role: 'sahip', text: metin, channel: 'web' });
    yap(s, 'notu_sil', { id });
    return Boolean(s.db.prepare('SELECT done FROM intentions WHERE id = ?').get(id).done);
  };
  for (const m of ['Delete that reminder.', "I don't need it anymore", 'onu kaldır', 'vazgeçtim ondan', 'evet', 'Yes please', 'Stop reminding me']) assert.equal(dene(m), true, m);
  for (const m of ["kira 18.500 oldu, ayın 10'unda", 'Rent is 900 now, on the 10th', 'Move it to the 10th']) assert.equal(dene(m), false, m);
});

test('izin karari Ingilizce: olumsuz cumledeki "ok" onay sayilmaz', async () => {
  const { ownerDecision, dogrula } = await import('../src/hands/tools.js');
  for (const m of ["Ok, don't send it", 'okay cancel that', 'Ok wait', 'No', 'yes but not now', 'Ok, never mind, leave it', 'OK do not do it', 'nope', "Sure? no, don't"]) assert.equal(ownerDecision(m, 'evet', 3), false, m);
  for (const m of ['Yes', 'yeah go ahead', 'SEND IT', 'okay', 'Sure', 'No problem, go ahead', 'evet, not al', 'evet gönder, telefon no doğru']) assert.equal(ownerDecision(m, 'evet', 3), true, m);
  for (const m of ["No", "don't", 'cancel it']) assert.equal(ownerDecision(m, 'hayir', 3), true, m);
  assert.equal(ownerDecision('Should I send it?', 'evet', 3), false);
  const s = openDb(':memory:');
  const d = Date.parse(`${new Date(Date.now() + GUN).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' })}T09:00:00+03:00`);
  const soyle = (m) => { s.addMessage({ role: 'sahip', text: m, channel: 'web' }); return dogrula(s, 1, +d); };
  assert.match(soyle('Remind me tomorrow at 9'), /sabah mı akşam mı/);
  assert.doesNotMatch(soyle('Remind me tomorrow at 9 am') || '', /sabah mı akşam mı/);
  assert.doesNotMatch(soyle('Remind me tomorrow morning at 9') || '', /sabah mı akşam mı/);
});

test('tarih celiskisi Ingilizce mesajda da yakalanir', async () => {
  const { tarihCeliskisi } = await import('../src/hands/tools.js');
  const cuma = Date.parse('2026-12-25T12:00:00+03:00');
  for (const m of ['Your exam is tomorrow, Sunday.', 'Dentist tomorrow (December 27) at 9', 'It is due today, 24 December.']) assert.ok(tarihCeliskisi(m, cuma), m);
  for (const m of ['Your exam is tomorrow, Saturday.', 'Dentist tomorrow, December 26 at 9', 'See you tomorrow at 10', 'Tomorrow 10:30, then Sunday is free', 'due today, 25th December']) assert.equal(tarihCeliskisi(m, cuma), null, m);
});

test('polis ve acil servis Ingilizce adla ya da baska ulke numarasiyla da "asla"; siradan kisi ve numara degil', async () => {
  const { toolMap } = await import('../src/hands/tools.js');
  const kademe = (kisi, kanal = 'telefon') => { const t = toolMap.get('baskasina_mesaj').tier; return typeof t === 'function' ? t({ kisi, kanal, mesaj: 'x' }, {}) : t; };
  for (const k of ['police', 'POLICE', 'the ambulance', 'Fire department', 'emergency services', '999', '911', 'Polise']) assert.equal(kademe(k), 'asla', k);
  for (const k of ['Selin', '+44 7700 900999', 'Policy team', 'Ambrose']) assert.notEqual(kademe(k), 'asla', k);
});

test('dikkat atlarsa Ingilizce tarihli olay da dusunulur', async () => {
  const { temkinli } = await import('../src/mind/attention.js');
  for (const text of ['Exam on March 9th', 'due tomorrow', 'Meeting Tuesday', '21 of June deadline']) assert.ok(temkinli({ source: 'x', text }), text);
  for (const text of ['It may rain', 'march on', 'Update installed']) assert.ok(!temkinli({ source: 'x', text }), text);
});

test('yapilan is Ingilizce "not sent" diye inkar edilmez', async () => {
  const { inkarDuzelt } = await import('../src/mind/index.js');
  for (const m of ["The email hasn't been sent yet.", "It wasn't sent.", 'I could not send it.']) assert.notEqual(inkarDuzelt(m, 'Sent.'), m, m);
  assert.equal(inkarDuzelt('Done, I sent it.', 'Sent.'), 'Done, I sent it.');
});
