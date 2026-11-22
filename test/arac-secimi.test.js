// Arac secimi: cekirdek hep, gruplar ipucuna/kaynaga gore, bilinmeyen kaynakta hepsi; arac_ac eksik grubu acar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tools } from '../src/hands/tools.js';
import { secAraclar, GRUPLAR, grubuOf } from '../src/mind/arac-secimi.js';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { think } from '../src/mind/think.js';
import { nameSelf } from '../src/core/identity.js';

const adlar = (r) => r.secili.map((t) => t.name);

test('her grup gerçek araçlara karşılık gelir; çekirdek her zaman gider', () => {
  const var_ = new Set(tools.map((t) => t.name));
  for (const [g, a] of Object.entries(GRUPLAR)) for (const ad of a) assert.ok(var_.has(ad), `${g}/${ad} yok`);
  const r = secAraclar(tools, { trigger: 'sahip', metin: 'naber' });
  for (const ad of ['sahibine_soyle', 'hatirla', 'hafizada_ara', 'kendime_not', 'gundem_ekle', 'kim_bu', 'bekle']) assert.ok(adlar(r).includes(ad), ad);
  assert.ok(!adlar(r).includes('komut_calistir'));
  assert.ok(r.secili.length < tools.length / 2, `sohbette araçların yarısından azı (${r.secili.length}/${tools.length})`);
});

test('sahip turu: mesajdaki ipucu ilgili grubu açar', () => {
  const g = (metin) => secAraclar(tools, { trigger: 'sahip', metin }).gruplar;
  assert.ok(g('yarın derslerim ne var').includes('takvim'));
  assert.ok(g("Ayşe'ye whatsapptan yaz").includes('mesaj'));
  assert.ok(g('masaüstündeki pdf dosyasını bul').includes('dosya'));
  assert.ok(g('bilgisayarın pil durumu nasıl').includes('bilgisayar'));
  assert.ok(g('github entegrasyonu kur').includes('mcp'));
  assert.ok(g('hocaya e-posta yaz').includes('eposta'));
});

test('olay turu: kaynağa göre; bilinmeyen kaynakta hepsi', () => {
  const r = secAraclar(tools, { trigger: 'olay', olaylar: [{ source: 'eposta', text: 'Ödev teslimi uzadı' }] });
  assert.ok(r.gruplar.includes('eposta') && r.gruplar.includes('takvim'));
  assert.ok(!adlar(r).includes('komut_calistir'));
  const b = secAraclar(tools, { trigger: 'olay', olaylar: [{ source: 'yeni_bir_duyu', text: 'x' }] });
  assert.equal(b.secili.length, tools.length);
});

test('muhakeme: arac_ac eksik grubu bir sonraki adımda açar, yetki kapısına gitmez', async () => {
  const store = openDb(':memory:');
  nameSelf(store, 'Nüra', 'test');
  const gate = new Gate({ store, say: async () => {} });
  const istekler = [];
  let adim = 0;
  const llm = { chat: async (req) => {
    istekler.push(req.tools.map((t) => t.name));
    adim++;
    if (adim === 1) return { content: '', toolCalls: [{ id: 'a', name: 'arac_ac', args: { grup: 'bilgisayar' } }] };
    return { content: 'tamam', toolCalls: [] };
  } };
  await think({ llm, store, gate, events: [{ id: 1, source: 'web', kind: 'mesaj', text: 'merhaba' }], trigger: 'sahip', userText: 'merhaba' });
  assert.ok(!istekler[0].includes('sistem_durumu'));
  assert.ok(istekler[0].includes('arac_ac'));
  assert.ok(istekler[1].includes('sistem_durumu'), 'açılan grup ikinci adımda');
  assert.equal(store.recentActions(10).filter((a) => a.tool === 'arac_ac').length, 0);
  assert.equal(grubuOf('sistem_durumu'), 'bilgisayar');
});
