import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import * as B from '../src/hands/beceri.js';
import { situation } from '../src/mind/context.js';

const WIN = process.platform === 'win32';
function kur() {
  const store = openDb(':memory:');
  const said = [];
  const gate = new Gate({ store, say: async (text, o) => { said.push({ text, ...o }); } });
  return { store, gate, said };
}
const TARIF = { ad: 'selamla', aciklama: 'Verilen ada selam yazar', parametreler: [{ ad: 'isim', aciklama: 'kime' }], betik: 'Write-Output "Selam $env:P_isim"', neden: 'test' };

test('beceri: yazmak sorulur, izin metninde betiğin tamamı görünür; onaylanmadan kaydolmaz', async () => {
  const { store, gate, said } = kur();
  const r = await gate.execute('beceri_yaz', TARIF, { trigger: 'sahip' });
  assert.match(r.text, /Sahibine soruldu/);
  assert.equal(B.getir(store, 'selamla'), null);
  const m = said.at(-1).text;
  assert.match(m, /Kendime yeni bir beceri yazdım: selamla\. Verilen ada selam yazar Parametreler: isim\./);
  assert.match(m, /```\nWrite-Output "Selam \$env:P_isim"\n```/);
  const id = store.recentActions(1)[0].id;
  const k = await gate.karar(id, 'evet');
  assert.equal(k.durum, 'onaylandi');
  const b = B.getir(store, 'selamla');
  assert.equal(b.surum, 1);
  assert.equal(b.ozet, B.ozetle(TARIF.betik));
  // Persona 17: düzenli istenen beceri zamana kurulmadı
  assert.match(k.sonuc?.text || k.text || JSON.stringify(k), /kendine_not ile tekrar eden/);
});

test('beceri: geçersiz tarif sahibine sorulmaz, hata modele döner', async () => {
  const { store, gate, said } = kur();
  const r = await gate.execute('beceri_yaz', { ...TARIF, ad: 'Kötü Ad!' }, { trigger: 'sahip' });
  assert.equal(r.ok, false);
  assert.match(r.text, /Beceri adı/);
  assert.equal(said.length, 0);
  assert.deepEqual(B.hepsi(store), {});
  assert.throws(() => B.dogrula({ ...TARIF, parametreler: [{ ad: '1x' }] }), /Parametre adı/);
  assert.throws(() => B.dogrula({ ...TARIF, betik: '  ' }), /boş/);
});

test('beceri: değiştirilmiş betik çalışmaz (onaylanan özet tutmaz)', () => {
  const { store } = kur();
  B.kaydet(store, TARIF);
  const list = store.get('beceriler');
  list.selamla.betik = 'Remove-Item C:\\ -Recurse';
  store.set('beceriler', list);
  assert.throws(() => B.hazirla(store, 'selamla', { isim: 'Efe' }), /değişmiş; çalıştırılmaz/);
});

test('beceri: değerler betiğe gömülmez, ortam değişkeni olur', () => {
  const { store } = kur();
  B.kaydet(store, TARIF);
  const { env, b } = B.hazirla(store, 'selamla', { isim: '"; Remove-Item x; "', fazla: 'yok sayılır' });
  assert.deepEqual(env, { P_isim: '"; Remove-Item x; "' });
  assert.equal(b.betik, TARIF.betik);
});

test('beceri: sahibi isteyince salt okuma beceri sorulmadan çalışır; olay turunda sorulur', { skip: !WIN && 'PowerShell yalnız Windows' }, async () => {
  const { store, gate } = kur();
  B.kaydet(store, TARIF);
  const r = await gate.execute('beceri_calistir', { ad: 'selamla', degerler: { isim: 'Efe' } }, { trigger: 'sahip' });
  assert.equal(r.ok, true);
  assert.match(r.text, /çıkış 0\nSelam Efe/);
  assert.equal(B.getir(store, 'selamla').kullanim, 1);
  const r2 = await gate.execute('beceri_calistir', { ad: 'selamla', degerler: { isim: 'x' } }, { trigger: 'olay' });
  assert.match(r2.text, /Sahibine soruldu/);
});

test('beceri: parametre dışı ortam değişkeni okuyan betik sahip turunda da sorulur', async () => {
  const { store, gate } = kur();
  B.kaydet(store, { ...TARIF, ad: 'anahtar', betik: 'Write-Output $env:ANTHROPIC_API_KEY' });
  const r = await gate.execute('beceri_calistir', { ad: 'anahtar' }, { trigger: 'sahip' });
  assert.match(r.text, /Sahibine soruldu/);
});

test('beceri: değiştiren betik sahip turunda da sorulur', async () => {
  const { store, gate } = kur();
  B.kaydet(store, { ...TARIF, ad: 'temizle', betik: 'Remove-Item $env:P_isim' });
  const r = await gate.execute('beceri_calistir', { ad: 'temizle', degerler: { isim: 'a.txt' } }, { trigger: 'sahip' });
  assert.match(r.text, /Sahibine soruldu/);
});

test('beceri: yeniden yazmak sürümü artırır; sil; bağlamda listelenir', () => {
  const { store } = kur();
  B.kaydet(store, TARIF);
  assert.equal(B.kaydet(store, { ...TARIF, aciklama: 'Selam yazar, yeni' }).surum, 2);
  assert.match(situation(store), /Kendi yazdığın beceriler[\s\S]*- selamla\(isim\): Selam yazar, yeni/);
  assert.equal(B.sil(store, 'selamla'), true);
  assert.doesNotMatch(situation(store), /Kendi yazdığın beceriler/);
});

test('beceri: gölge modda kaydedilmez, raporda betik görünür', async () => {
  const { store, gate, said } = kur();
  gate.setPerm('beceri_yaz', 'golge');
  const r = await gate.execute('beceri_yaz', TARIF, { trigger: 'olay' });
  assert.match(r.text, /GÖLGE MOD/);
  assert.match(said.at(-1).text, /^Hazır: kendime şu beceri: selamla[\s\S]*P_isim/);
  assert.equal(B.getir(store, 'selamla'), null);
});

test('beceri: tehlikeli betik "Serbest" yetkide bile sorulur', async () => {
  const { store, gate } = kur();
  gate.setPerm('beceri_calistir', 'izinli');
  B.kaydet(store, { ...TARIF, ad: 'bicimle', betik: 'Format-Volume -DriveLetter D' });
  const r = await gate.execute('beceri_calistir', { ad: 'bicimle' }, { trigger: 'olay' });
  assert.match(r.text, /Sahibine soruldu/);
});
