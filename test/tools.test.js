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

test('PDF: sıkıştırılmış (FlateDecode) metin akışlarını okur', async () => {
  const zlib = await import('node:zlib');
  const { pdfText } = await import('../src/hands/tools.js');
  const content = 'BT /F1 12 Tf 72 700 Td (Diferansiyel Denklemler) Tj T* [(Vize ) -250 (konular\\(1\\)) ] TJ ET BT (Laplace d\\366n\\374\\376\\374m\\374) Tj ET';
  const z = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const pdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n', 'latin1'), z, Buffer.from('\nendstream\nendobj\n', 'latin1'),
    Buffer.from('2 0 obj\n<< /Length 4 /Filter /DCTDecode >>\nstream\nJPEG\nendstream\n', 'latin1'),
  ]);
  const t = pdfText(pdf);
  assert.match(t, /Diferansiyel Denklemler/);
  assert.match(t, /Vize konular\(1\)/);
  assert.match(t, /Laplace dönüşümü/, 'sekizli kaçışlar (latin1)');
  assert.ok(!/JPEG/.test(t), 'resim akışı metin sayılmaz');
  const { readable } = await import('../src/hands/tools.js');
  assert.ok(readable(t));
  assert.ok(!readable('$\u0013\u00140NuXJ|Y28eV ?]>\u001e\u001a0C'), 'özel kodlamalı PDF çöpü okunur sayılmaz');
});

test('internet araçları kayda geçer', () => {
  assert.notEqual(toolMap.get('web_ara').log, false);
  assert.notEqual(toolMap.get('sayfa_oku').log, false);
});

test('sesli okuma: emojiler, ten tonları, bayraklar okunmaz', async () => {
  const { speakable } = await import('../src/hands/system.js');
  assert.equal(speakable('Ah pardon Efe 😄 kendimi ciddiye almışım 👍🏽 🇹🇷 ❤️ **tamam**'), 'Ah pardon Efe kendimi ciddiye almışım tamam');
  assert.equal(speakable('Bak: https://x.com/a 👨‍👩‍👧'), 'Bak: bağlantı');
});

test('zaman: Türkçe biçim (18.10.2026 17:00) de anlaşılır; yetenek sonuçları bu biçimde yazıyordu', async () => {
  const { parseWhen } = await import('../src/hands/tools.js');
  const now = Date.parse('2026-10-18T12:00:00+03:00');
  assert.equal(parseWhen('18.10.2026 17:00', now), Date.parse('2026-10-18T17:00:00+03:00'));
  assert.equal(parseWhen('18.10.2026 17:00:00', now), Date.parse('2026-10-18T17:00:00+03:00'));
  assert.equal(parseWhen('5.11.2026', now), Date.parse('2026-11-05T09:00:00+03:00'), 'saatsiz: sabah 9');
  assert.equal(parseWhen('+2h', now), now + 2 * 3600e3);
});
