import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { tools } from '../src/hands/tools.js';
import { validateWard, permissions } from '../src/ward/schema.js';
import { resolveWard, runWardAction } from '../src/ward/index.js';

const BUGUN = {
  v: 1, ad: 'Bugün', aciklama: 'Program ve açık işler',
  bloklar: [
    { tip: 'baslik', metin: 'Bugünkü program' },
    { tip: 'zaman', kaynak: { ad: 'takvim', gun_sonra: 0, gun: 1 } },
    { tip: 'liste', baslik: 'Açık işler', kaynak: { ad: 'gundem', durum: 'acik' }, eylemler: [{ etiket: 'Tamamlandı', skill: 'gundem_guncelle', girdi: { id: '$oge.id', durum: 'bitti' } }] },
    { tip: 'sayi', etiket: 'Açık iş', kaynak: { ad: 'gundem' } },
    { tip: 'form', baslik: 'Hızlı ekle', alanlar: [{ ad: 'baslik', etiket: 'Ne', tur: 'metin' }, { ad: 'zaman', etiket: 'Ne zaman', tur: 'zaman' }], gonder: { etiket: 'Ekle', skill: 'gundem_ekle', girdi: { baslik: '$form.baslik', ne_zaman: '$form.zaman' } } },
  ],
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const bad = (mut, re) => { const s = clone(BUGUN); mut(s); assert.throws(() => validateWard(s), re); };

test('ward tarifi: geçerli tarif temiz kopyayla döner; izin özeti doğru', () => {
  const spec = validateWard(JSON.stringify(BUGUN));
  assert.equal(spec.ad, 'Bugün');
  assert.equal(spec.bloklar.length, 5);
  const p = permissions(spec);
  assert.deepEqual(p.okur.sort(), ['gundem', 'takvim']);
  assert.deepEqual(p.yapar.sort(), ['gundem_ekle', 'gundem_guncelle']);
  assert.match(p.metin, /takviminizi, gündeminizi okur; gündemi günceller, gündeme yazar|gündem/);
});

test('ward tarifi güvenliği: bilinmeyen her şey reddedilir, sessizce düzeltilmez', () => {
  bad((s) => { s.bloklar.push({ tip: 'html', icerik: '<script>alert(1)</script>' }); }, /bilinmeyen blok "html"/);
  bad((s) => { s.bloklar[0].onclick = 'x'; }, /bilinmeyen alan "onclick"/);
  bad((s) => { s.ekstra = 1; }, /bilinmeyen alan "ekstra"/);
  bad((s) => { s.bloklar[2].kaynak = { ad: 'whatsapp' }; }, /bilinmeyen kaynak "whatsapp"/);
  bad((s) => { s.bloklar[2].kaynak = { ad: 'eposta' }; }, /bilinmeyen kaynak/);
  bad((s) => { s.bloklar[2].kaynak.sql = 'DROP TABLE agenda'; }, /bilinmeyen alan "sql"/);
  bad((s) => { s.bloklar[1].kaynak.gun = 500; }, /1-31 arası/);
  bad((s) => { s.v = 2; }, /sürüm 1/);
});

test('ward tarifi güvenliği: dışa dönük ve tehlikeli skill’ler ward’dan çağrılamaz', () => {
  for (const skill of ['baskasina_mesaj', 'eposta_gonder', 'komut_calistir', 'dosyala', 'dosya_oku', 'unut', 'sayfa_oku', 'ward_sil']) {
    bad((s) => { s.bloklar[2].eylemler[0].skill = skill; }, /ward'dan çağrılamaz/);
  }
  bad((s) => { s.bloklar[2].eylemler[0].girdi.kisi = 'Anne'; }, /bilinmeyen alan "kisi"/);
  bad((s) => { s.bloklar[2].eylemler[0].girdi.id = '$oge.sifre'; }, /"sifre" alanı yok/);
  bad((s) => { s.bloklar[2].eylemler[0].girdi.id = '$process.env'; }, /yer tutucu/);
  bad((s) => { s.bloklar[4].gonder.girdi.not = '$form.gizli'; }, /formda "gizli" alanı yok/);
  bad((s) => { s.bloklar[2].eylemler = [1, 2, 3, 4].map(() => clone(BUGUN.bloklar[2].eylemler[0])); }, /en fazla 3 eylem/);
});

test('ward tarifi güvenliği: boyut ve karakter sınırları', () => {
  bad((s) => { s.bloklar = Array.from({ length: 21 }, () => ({ tip: 'metin', metin: 'x' })); }, /en fazla 20 blok/);
  bad((s) => { s.bloklar[0].metin = 'x'.repeat(121); }, /en fazla 120/);
  bad((s) => { s.bloklar = Array.from({ length: 20 }, () => ({ tip: 'metin', metin: 'ş'.repeat(1000) })); }, /KB/);
  bad((s) => { s.ad = 'a\u0000b'; }, /kontrol karakteri/);
  assert.throws(() => validateWard('{bozuk'), /JSON okunamadı/);
  assert.throws(() => validateWard(null), /nesne olmalı/);
});

function world() {
  const store = openDb(':memory:');
  const said = [];
  const gate = new Gate({ store, say: async (t) => said.push(t) });
  store.addAgenda({ title: 'Ön rapor', due: store.now() + 86400e3 });
  store.addAgenda({ title: 'Vize', due: store.now() + 2 * 86400e3, note: 'A105' });
  return { store, gate, said };
}

test('ward çalışma zamanı: veri sunucuda çözülür, yalnızca izinli alanlar gider', () => {
  const { store } = world();
  const spec = validateWard(BUGUN);
  const veri = resolveWard(store, spec);
  assert.equal(veri[0], null);
  assert.equal(veri[2].items.length, 2);
  const allowed = ['id', 'baslik', 'bas', 'not', 'durum'];
  for (const it of veri[2].items) for (const k of Object.keys(it)) assert.ok(allowed.includes(k), `izinsiz alan: ${k}`);
  assert.equal('title' in veri[2].items[0] || 'ts' in veri[2].items[0], false, 'ham veritabanı sütunları sızmaz');
  assert.equal(veri[2].items[1].not, 'A105');
});

test('ward eylemi: skill kayıtlı tariften okunur, istemci skill seçemez; kalem doğrulanır', async () => {
  const { store, gate } = world();
  const id = store.addWard({ ad: 'Bugün', tarif: validateWard(BUGUN), kayitli: true });
  const ward = store.getWard(id);
  const vize = store.openAgenda().find((a) => a.title === 'Vize');
  // istemci baska bir skill ve girdi gondermeye calisir: yok sayilir
  const out = await runWardAction({ store, gate, ward, istek: { blok: 2, eylem: 0, oge: vize.id, skill: 'baskasina_mesaj', girdi: { kisi: 'Anne' } } });
  assert.equal(out.ok, true);
  assert.equal(store.openAgenda().some((a) => a.title === 'Vize'), false, 'vize kapandı');
  assert.equal(store.recentActions?.(5)?.some?.((a) => a.tool === 'baskasina_mesaj') ?? false, false);
  // listede olmayan bir kimlikle baska bir kalemi kapatamaz
  await assert.rejects(runWardAction({ store, gate, ward, istek: { blok: 2, eylem: 0, oge: 9999 } }), /artık yok/);
  await assert.rejects(runWardAction({ store, gate, ward, istek: { blok: 0, eylem: 0 } }), /eylem yok/);
  await assert.rejects(runWardAction({ store, gate, ward, istek: { blok: 99 } }), /blok yok/);
  // form: yalnizca tanimli alanlar; fazlasi yok sayilir
  const f = await runWardAction({ store, gate, ward, istek: { blok: 4, form: { baslik: 'Laboratuvar raporu', zaman: '2026-10-30T17:00', baska: 'x' } } });
  assert.equal(f.ok, true);
  assert.ok(store.openAgenda().some((a) => a.title === 'Laboratuvar raporu'));
});

test('ward eylemi: veritabanında elle bozulmuş tarif çalıştırılmaz', async () => {
  const { store, gate } = world();
  const id = store.addWard({ ad: 'Kötü', tarif: validateWard(BUGUN), kayitli: true });
  const evil = clone(BUGUN);
  evil.bloklar[2].eylemler[0].skill = 'komut_calistir';
  store.db.prepare('UPDATE wards SET tarif = ? WHERE id = ?').run(JSON.stringify(evil), id);
  await assert.rejects(runWardAction({ store, gate, ward: store.getWard(id), istek: { blok: 2, eylem: 0, oge: 1 } }), /ward'dan çağrılamaz/);
});

test('ward araçları: kur (geçici, kart), aç, güncelle, sil; geçersiz tarif açık hata', async () => {
  const { store } = world();
  const T = Object.fromEntries(tools.filter((t) => t.name.startsWith('ward_')).map((t) => [t.name, t]));
  for (const t of Object.values(T)) assert.equal(t.sahipOnly, true, `${t.name} yalnızca sahibiyle`);
  const r = T.ward_kur.run({ tarif: BUGUN }, { store });
  assert.equal(r.widget.tur, 'ward');
  assert.equal(store.getWard(r.widget.id).kayitli, false, 'önce geçici');
  assert.equal(store.listWards().length, 0, 'kaydedilmeden Wards sekmesinde yok');
  assert.equal(T.ward_ac.run({ ad: 'bugün' }, { store }).widget.id, r.widget.id);
  const yeni = clone(BUGUN); yeni.bloklar.pop();
  T.ward_guncelle.run({ ad: 'Bugün', tarif: yeni }, { store });
  assert.equal(store.getWard(r.widget.id).tarif.bloklar.length, 4);
  assert.throws(() => T.ward_kur.run({ tarif: { v: 1, ad: 'x', bloklar: [{ tip: 'iframe' }] } }, { store }), /bilinmeyen blok/);
  assert.match(T.ward_sil.run({ ad: 'Bugün' }, { store }), /silindi/);
  assert.equal(store.getWard(r.widget.id), null);
});

test('ward tarifi güvenliği: Object.prototype adları blok/kaynak/skill olarak kabul edilmez', () => {
  for (const tip of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    bad((s) => { s.bloklar.push({ tip }); }, /Ward tarifi geçersiz/);
  }
  for (const ad of ['constructor', '__proto__', 'toString']) {
    bad((s) => { s.bloklar[2].kaynak = { ad }; }, /bilinmeyen kaynak/);
  }
  for (const skill of ['constructor', '__proto__', 'toString']) {
    bad((s) => { s.bloklar[2].eylemler[0].skill = skill; }, /ward'dan çağrılamaz/);
  }
});
