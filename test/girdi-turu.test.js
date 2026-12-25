import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';

const kur = () => { const store = openDb(':memory:'); return { store, gate: new Gate({ store, say: async () => ({}) }) }; };

test('kapi: istege bagli alana null yazilirsa varsayilan kullanilir', async () => {
  const { store, gate } = kur();
  const girdi = { tur: null, konu: null, bilgi: 'Sabahları çay içer', cekirdek: null };
  const r = await gate.execute('hatirla', girdi, { trigger: 'sahip', ownerText: 'sabahları çay içerim' });
  assert.ok(r.ok, r.text);
  assert.equal(store.allMemories()[0].kind, 'gercek');
  assert.equal(girdi.tur, null); // cagiranin nesnesi degismez
});

test('kapi: metin alanina nesne gelirse yazilmaz, model neyi duzeltecegini ogrenir', async () => {
  const { store, gate } = kur();
  const r = await gate.execute('hatirla', { bilgi: { a: 1 } }, { trigger: 'sahip' });
  assert.equal(r.ok, false);
  assert.match(r.text, /bilgi düz metin olmalı/);
  assert.equal(store.allMemories().length, 0);
  assert.match((await gate.execute('hatirla', { bilgi: null }, { trigger: 'sahip' })).text, /Eksik girdi: bilgi/);
});

test('kapi: yarim kalmis yetki dosyasi hicbir yetkiyi kendiliginden acmaz; yeni secim dosyayi onarir', async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-yetki-'));
  try {
    const permsFile = path.join(dir, 'y.json');
    const gate = new Gate({ store: openDb(':memory:'), say: async () => ({}), permsFile });
    fs.writeFileSync(permsFile, '{"komut_calistir": "gol');
    assert.ok(!Object.values(gate.perms()).includes('izinli'));
    const { tool } = gate.permList()[0];
    gate.setPerm(tool, 'golge');
    assert.equal(JSON.parse(fs.readFileSync(permsFile, 'utf8'))[tool], 'golge');
    assert.deepEqual(fs.readdirSync(dir), ['y.json']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('izin cevabi: sartli evet onay degildir; kisa cevaplar anlasilir', async () => {
  const { ownerDecision } = await import('../src/hands/tools.js');
  for (const m of ['Evet ama önce bana göster', 'onaylıyorum ama saatini değiştir', 'yes but change the time', 'ok, show me first', 'yok ya', 'tamam, metni düzelt']) assert.equal(ownerDecision(m, 'evet', 5), false, m);
  for (const m of ['evet', 'peki', '👍', 'hadi yap', 'evet sorun yok gönder', 'yes please', 'sure']) assert.equal(ownerDecision(m, 'evet', 5), true, m);
  for (const m of ['yok', 'istemem', 'nah', 'hayır']) assert.equal(ownerDecision(m, 'hayir', 5), true, m);
});
