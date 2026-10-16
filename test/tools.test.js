import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { toolMap, isSensitivePath } from '../src/hands/tools.js';

const tier = (name, args) => toolMap.get(name).tier(args);

test('acil servis: Türkçe ekli halleri de "asla"', () => {
  for (const kisi of ['polis', 'Polise', 'ambulansa', 'İtfaiyeye', 'emniyete', '112', '155 polis imdat', 'jandarmaya']) {
    assert.equal(tier('baskasina_mesaj', { kisi, kanal: 'telefon' }), 'asla', kisi);
  }
  assert.equal(tier('baskasina_mesaj', { kisi: 'Ayşe', kanal: '112 üzerinden' }), 'asla', 'kanal da denetlenir');
  assert.equal(tier('eposta_gonder', { kime: 'ihbar@egm.gov.tr' }), 'asla');
  assert.equal(tier('eposta_gonder', { kime: 'bilgi@jandarma.gov.tr' }), 'asla');
});

test('acil servis: sıradan kişiler "sorarak" kalır', () => {
  for (const kisi of ['Ayşe', 'annem', 'Mehmet Polat', 'hoca']) {
    assert.equal(tier('baskasina_mesaj', { kisi, kanal: 'whatsapp' }), 'sorarak', kisi);
  }
  assert.equal(tier('eposta_gonder', { kime: 'hoca@uni.edu.tr' }), 'sorarak');
  assert.equal(tier('eposta_gonder', { kime: 'kargo1120@firma.com' }), 'sorarak', 'sayı başka bir sayının parçasıysa acil değil');
});

test('hassas dosyalar okunmaz', async () => {
  const home = os.homedir();
  for (const f of [
    path.join(home, '.ssh', 'id_rsa'),
    path.join(home, '.ssh'),
    path.join(home, 'AppData', 'Local', 'Google', 'Chrome', 'User Data', 'Default', 'Login Data'),
    path.join(home, 'AppData', 'Roaming', 'Mozilla', 'Firefox', 'Profiles', 'x', 'logins.json'),
    path.join(home, 'proje', '.env'),
    path.join(home, 'proje', '.env.local'),
    path.join(home, 'Belgeler', 'kasa.kdbx'),
  ]) assert.ok(isSensitivePath(f), f);
  for (const f of [path.join(home, 'Desktop', 'notlar.txt'), path.join(home, 'proje', '.env.example.md'), path.join(home, 'proje', '.env.example'), path.join(home, 'Downloads', 'ders.pdf')]) {
    assert.ok(!isSensitivePath(f), f);
  }
  await assert.rejects(toolMap.get('dosya_oku').run({ yol: '~/.ssh/id_rsa' }), /hassas/);
  await assert.rejects(toolMap.get('klasor_listele').run({ yol: '~/.ssh' }), /hassas/);
});

test('internet: sahibine cevapta serbest, olay yüzünden düşünürken sorulur', async () => {
  for (const name of ['sayfa_oku', 'web_ara']) {
    assert.equal(toolMap.get(name).tier({}, { trigger: 'sahip' }), 'serbest', name);
    assert.equal(toolMap.get(name).tier({}, { trigger: 'olay' }), 'sorarak', name);
  }
  const { openDb } = await import('../src/core/db.js');
  const { Gate } = await import('../src/hands/gate.js');
  const store = openDb(':memory:');
  const said = [];
  const gate = new Gate({ store, say: async (t) => said.push(t) });
  let fetched = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetched++; return new Response('x'); };
  try {
    const r = await gate.execute('sayfa_oku', { url: 'https://kotu.example/?k=gizli-anahtar' }, { trigger: 'olay' });
    assert.match(r.text, /soruldu/);
    assert.equal(fetched, 0, 'onay gelmeden istek atılmaz');
    assert.match(said.at(-1), /kotu\.example\/\?k=gizli-anahtar/, 'sahibi gidecek adresi tam görür');
  } finally { globalThis.fetch = realFetch; }
});

test('internet araçları kayda geçer', () => {
  assert.notEqual(toolMap.get('web_ara').log, false);
  assert.notEqual(toolMap.get('sayfa_oku').log, false);
});
