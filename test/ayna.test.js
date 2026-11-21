import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import * as I from '../src/memory/iliski.js';
import * as B from '../src/mind/beklenti.js';
import { esitle, varlikOku, dosyaAdi } from '../src/memory/ayna.js';

function kur() {
  const store = openDb(':memory:');
  store.set('kimlik', { ad: 'Vera', sahip: { ad: 'Efe' } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ayna-'));
  const oku = (f) => fs.readFileSync(path.join(dir, 'iliskiler', f), 'utf8');
  const yaz = (f, s) => fs.writeFileSync(path.join(dir, 'iliskiler', f), s);
  return { store, dir, oku, yaz };
}

test('ayna: her varlık bir MD dosyası; bağlar [[Ad]] bağlantısı, olaydan öğrenilenler işaretli', () => {
  const { store, dir, oku } = kur();
  I.tani(store, { ad: 'amcam', takma: 'Ahmet abi', kanal: 'whatsapp', deger: 'Ahmet Yılmaz', bilgi: 'Emekli öğretmen' });
  I.bagla(store, { a: 'amcam', tur: 'amcası', b: 'sahibim' });
  I.bagla(store, { a: 'amcam', tur: 'sahibi', b: 'Yılmaz Kırtasiye', bTur: 'isyeri', kaynak: 'olay:whatsapp' });
  const r = esitle(store, dir);
  assert.equal(r.yazilan, 3);
  const md = oku('amcam.md');
  assert.match(md, /^---\nid: \d+\ntur: kişi\n---\n\n# amcam/);
  assert.match(md, /Diğer adları: Ahmet abi/);
  assert.match(md, /Kimlikleri: WhatsApp: Ahmet Yılmaz/);
  assert.match(md, /- amcası → \[\[Efe\]\]/);
  assert.match(md, /- sahibi → \[\[Yılmaz Kırtasiye\]\] _\(olaydan\)_/);
  assert.match(md, /- Emekli öğretmen/);
  assert.match(oku('Efe.md'), /- \[\[amcam\]\] → amcası → bu/);
  assert.match(oku('Yılmaz Kırtasiye.md'), /tur: iş yeri/);
  // Değişiklik yoksa tekrar yazılmaz
  assert.equal(esitle(store, dir).yazilan, 0);
  assert.match(fs.readFileSync(path.join(dir, 'beklentiler.md'), 'utf8'), /^# Beklentiler/);
});

test('ayna: sahibin dosyadaki düzeltmesi veritabanına geçer (ad, takma, kimlik, bilgi, bağ)', () => {
  const { store, dir, oku, yaz } = kur();
  const v = I.tani(store, { ad: 'amcam', bilgi: 'Yanlış bilgi', kanal: 'whatsapp', deger: 'Ahmet Y' });
  I.bagla(store, { a: 'amcam', tur: 'komşusu', b: 'Mehmet' });
  esitle(store, dir);
  const md = oku('amcam.md')
    .replace('# amcam', '# Ahmet Amca')
    .replace('Diğer adları: ', 'Diğer adları: amcam, Ahmet abi')
    .replace('WhatsApp: Ahmet Y', 'WhatsApp: Ahmet Yılmaz · Telefon: 0532 111 22 33')
    .replace('- Yanlış bilgi', '- Dükkanı salı kapalı')
    .replace('- komşusu → [[Mehmet]]', '- sahibi → [[Yılmaz Kırtasiye]]\n- kardeşi → [[Babam]] (büyük)');
  yaz('amcam.md', md);
  const r = esitle(store, dir);
  assert.equal(r.okunan, 1);
  const k = I.kart(store, v.id);
  assert.match(k, /#\d+ Ahmet Amca \[kişi\] · diğer adları: amcam, Ahmet abi/);
  assert.match(k, /WhatsApp: Ahmet Yılmaz, telefon: 0532 111 22 33/);
  assert.match(k, /Dükkanı salı kapalı \[bilgi/);
  assert.doesNotMatch(k, /Yanlış bilgi|komşusu/);
  assert.match(k, /sahibi → #\d+ Yılmaz Kırtasiye/);
  assert.match(k, /kardeşi → #\d+ Babam \(büyük\)/);
  assert.doesNotMatch(k, /olaydan/, 'sahibin eklediği işaretsiz');
  // Ad değişti: dosya yeni adıyla yazılır, eskisi kalkar; takma adla bulunur
  assert.ok(fs.existsSync(path.join(dir, 'iliskiler', 'Ahmet Amca.md')));
  assert.ok(!fs.existsSync(path.join(dir, 'iliskiler', 'amcam.md')));
  assert.equal(I.bul(store, 'amcam')[0].id, v.id);
});

test('ayna: sahibin elle açtığı dosya yeni varlık olur; "sil: evet" varlığı siler; silinen dosya geri yazılır', () => {
  const { store, dir, yaz } = kur();
  I.tani(store, { ad: 'Zeynep' });
  esitle(store, dir);
  yaz('yeni.md', '# Hasan Usta\ntur: iş yeri\n\n## Bildikleri\n- Arabanın tamircisi\n');
  esitle(store, dir);
  const h = I.bul(store, 'Hasan Usta')[0];
  assert.equal(h.tur, 'isyeri');
  assert.match(I.kart(store, h.id), /Arabanın tamircisi/);
  assert.ok(!fs.existsSync(path.join(dir, 'iliskiler', 'yeni.md')), 'kendi adıyla yeniden yazıldı');
  assert.ok(fs.existsSync(path.join(dir, 'iliskiler', 'Hasan Usta.md')));
  // Elle silinen dosya varlığı silmez
  fs.unlinkSync(path.join(dir, 'iliskiler', 'Zeynep.md'));
  esitle(store, dir);
  assert.ok(I.bul(store, 'Zeynep').length);
  assert.ok(fs.existsSync(path.join(dir, 'iliskiler', 'Zeynep.md')));
  // "sil: evet"
  const f = path.join(dir, 'iliskiler', 'Zeynep.md');
  fs.writeFileSync(f, `sil: evet\n${fs.readFileSync(f, 'utf8')}`);
  esitle(store, dir);
  assert.equal(I.bul(store, 'Zeynep').length, 0);
  assert.ok(!fs.existsSync(f));
});

test('ayna: aynı adda iki varlık ayrı dosyalara; dosya adı Windows için temizlenir', () => {
  const { store, dir } = kur();
  I.tani(store, { ad: 'Ali' });
  assert.throws(() => I.bagla(store, { a: '#999', tur: 'x', b: 'y' }), /#999 diye bir varlık yok/);
  store.db.prepare("INSERT INTO varliklar(ts, updated, ad, tur) VALUES (1, 1, 'Ali', 'kisi')").run();
  esitle(store, dir);
  const files = fs.readdirSync(path.join(dir, 'iliskiler'));
  assert.ok(files.includes('Ali.md'));
  assert.ok(files.some((f) => /^Ali \(\d+\)\.md$/.test(f)));
  assert.equal(dosyaAdi('A/B: "C"?'), 'A B C');
  assert.equal(dosyaAdi('Kırtasiye...'), 'Kırtasiye');
});

test('ayna: beklentiler.md bekleyenleri ve kapananları gösterir', () => {
  const { store, dir } = kur();
  B.ekle(store, { ne: 'Hoca notları atacak', son: store.now() + 864e5, kimden: 'Hoca' });
  const id = B.ekle(store, { ne: 'Kargo', son: store.now() + 864e5 });
  B.guncelle(store, id, { durum: 'geldi' });
  esitle(store, dir);
  const md = fs.readFileSync(path.join(dir, 'beklentiler.md'), 'utf8');
  assert.match(md, /## Sözler\n- \*\*Hoca notları atacak\*\* — .* · kimden: Hoca/);
  assert.match(md, /## Son 30 gün\n- Kargo: geldi/);
});

test('ayna: okuyucu yorumları ve gelen bağları yok sayar', () => {
  const r = varlikOku('---\nid: 3\ntur: kurum\n---\n# Belediye\n<!-- - x → [[Y]] -->\n## Bağları\n- [[Zeynep]] → çalışıyor → bu\n- bağlı → [[Valilik]]\n## Bildikleri\n- Hafta içi açık _(olaydan)_\n');
  assert.equal(r.id, 3);
  assert.equal(r.tur, 'kurum');
  assert.deepEqual(r.baglar, [{ tur: 'bağlı', hedef: 'Valilik', notu: null }]);
  assert.deepEqual(r.bilgiler, ['Hafta içi açık']);
});
