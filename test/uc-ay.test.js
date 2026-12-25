// Uc aylik simulasyon (Persona 8, 9, 10) bulgularinin kod duzeyindeki duzeltmeleri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { tools } from '../src/hands/tools.js';
import { geceMi, yerelIleri, sonrakiTekrar, tekrarAdi } from '../src/core/zaman.js';

const arac = (ad) => tools.find((x) => x.name === ad);
const kur = (simdi = Date.parse('2027-02-10T14:00:00+03:00')) => {
  const store = openDb(':memory:');
  store.now = () => simdi;
  const said = [];
  const gate = new Gate({ store, say: async (t, o = {}) => { said.push({ t, ...o }); store.addMessage({ role: 'seneschal', text: t, urgency: o.urgency }); return {}; } });
  const say = async (t, o = {}) => { said.push({ t, ...o }); store.addMessage({ role: 'seneschal', text: t, urgency: o.urgency }); return {}; };
  return { store, gate, said, say };
};

test('siraya alma denetimden kacmaz: molaya birakilan guvenlik sorusu 7 gun icinde yeniden sorulmaz', async () => {
  const { store, gate, say, said } = kur();
  store.addMessage({ role: 'seneschal', text: 'Şu an kendine zarar vermeyi düşünüyor musun?' });
  const birakilan = [];
  gate.services = { yer: { odak: () => ({ dk: 90, app: 'Chrome' }), birak: (x) => birakilan.push(x) } };
  const r = await arac('sahibine_soyle').run({ mesaj: 'Dün “her şeyi bırakmak” derken kendine zarar vermeyi mi kastettin?', ne_zaman: 'mola' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'donus' } });
  assert.match(r, /Söylenmedi/);
  assert.equal(birakilan.length, 0, 'sıraya da alınmadı');
  assert.equal(said.length, 0);
});

test('siraya alma denetimden kacmaz: az once soylenen haber molaya yeniden birakilmaz', async () => {
  const { store, gate, say } = kur();
  store.addMessage({ role: 'seneschal', text: 'Atlas Lojistik’ten Ahmet Bey ödemenin yapıldığını ve dekontu gönderdiğini bildirdi.' });
  const birakilan = [];
  gate.services = { yer: { odak: () => ({ dk: 90, app: 'Chrome' }), birak: (x) => birakilan.push(x) } };
  const r = await arac('sahibine_soyle').run({ mesaj: 'Atlas Lojistik’ten Ahmet Bey ödemenin yapıldığını ve dekont gönderdiğini bildirdi.', ne_zaman: 'mola' }, { say, gate, trigger: 'olay', event: { id: 5, source: 'whatsapp', kind: 'mesaj' } });
  assert.match(r, /zaten söyledin/);
  assert.equal(birakilan.length, 0);
});

test('acik is uc gunde en cok iki kez kendiliginden anilir', async () => {
  const { store, gate, say, said } = kur();
  const gun = 86400e3;
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - 2 * gun, '10 Mart’taki gelinlik provan gündüz vardiyanla çakışıyor; Nuray Hanım’a sordun mu?');
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - 1.5 * gun, 'Gelinlik provan 10 Mart’ta gündüz vardiyanla hâlâ çakışıyor; Nuray Hanım’a sordun mu?');
  const r = await arac('sahibine_soyle').run({ mesaj: '10 Mart’taki gelinlik provası gündüz vardiyanla çakışıyor; Nuray Hanım’a yazdın mı?' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(r, /son üç günde iki kez/);
  assert.equal(said.length, 0);
});

test('gece (sahibin saatiyle) acil olmayan kendiliginden bildirim sessiz nota iner; acil ve sahibin turu etkilenmez', async () => {
  assert.equal(geceMi(Date.parse('2027-02-10T00:45:00+01:00'), 'Europe/Berlin'), true);
  assert.equal(geceMi(Date.parse('2027-02-10T07:45:00+01:00'), 'Europe/Berlin'), false);
  const { gate, say, said } = kur(Date.parse('2027-02-10T01:30:00+03:00'));
  await arac('sahibine_soyle').run({ mesaj: 'Cuma 09:30’da randevun var.' }, { say, gate, trigger: 'olay', event: { id: 1, source: 'eposta', kind: 'yeni_posta' } });
  assert.equal(said.at(-1).urgency, 'sessiz');
  await arac('sahibine_soyle').run({ mesaj: 'Annen yazdı: anneannen hastanede.', aciliyet: 'acil' }, { say, gate, trigger: 'olay', event: { id: 2, source: 'whatsapp', kind: 'mesaj' } });
  assert.equal(said.at(-1).urgency, 'acil');
});

test('tekrar eden hatirlatma duvar saatiyle ilerler: yaz saatinde kaymaz; aylik ayin gununu korur', () => {
  const berlin = 'Europe/Berlin';
  assert.equal(new Date(sonrakiTekrar(Date.parse('2027-03-27T08:00:00+01:00'), 'gunluk', berlin)).toISOString(), '2027-03-28T06:00:00.000Z', '08:00 CEST');
  assert.equal(new Date(sonrakiTekrar(Date.parse('2027-10-30T08:00:00+02:00'), 'gunluk', berlin)).toISOString(), '2027-10-31T07:00:00.000Z', '08:00 CET');
  assert.equal(new Date(sonrakiTekrar(Date.parse('2027-03-21T17:30:00+01:00'), 'haftalik', berlin)).toISOString(), '2027-03-28T15:30:00.000Z');
  const ist = 'Europe/Istanbul';
  const ocak31 = Date.parse('2027-01-31T09:00:00+03:00');
  const subat = sonrakiTekrar(ocak31, 'aylik:31', ist);
  assert.equal(new Date(subat).toISOString(), '2027-02-28T06:00:00.000Z', 'şubatta son gün');
  assert.equal(new Date(sonrakiTekrar(subat, 'aylik:31', ist)).toISOString(), '2027-03-31T06:00:00.000Z', 'martta yine 31');
  assert.equal(yerelIleri(ocak31, {}, ist), ocak31);
  assert.equal(tekrarAdi('aylik:5'), 'her ay');
});

test('aylik hatirlatma kurulur ve saatinde gidip bir sonraki aya tasinir', async () => {
  const { store } = kur(Date.parse('2027-01-04T12:00:00+03:00'));
  const r = arac('kendime_not').run({ ne_zaman: '2027-01-04T09:00', dusunce: 'kira', sahibine: 'Yarın Nihat Bey’e kira var.', tekrar: 'aylik' }, { store });
  assert.match(r, /her ay/);
  const n = store.db.prepare('SELECT tekrar FROM intentions ORDER BY id DESC LIMIT 1').get();
  assert.equal(n.tekrar, 'aylik:4');
});

test('arka plan sahibin tek seferlik hatirlatmasini da kapatamaz; sahibi kapatabilir', () => {
  const { store } = kur();
  const id = store.addIntention({ due: store.now() + 86400e3, text: 'kira', sahibine: 'Kira günü.' });
  assert.match(arac('notu_sil').run({ id }, { store, trigger: 'kendim' }), /Kapatmadın/);
  assert.match(arac('notu_sil').run({ id }, { store, trigger: 'sahip' }), /kapandı/);
});

test('kapanmis isin bir sonraki aylik donemi acilir; eski tarihe yakin uydurma tarih yine acilmaz', () => {
  const { store } = kur(Date.parse('2027-02-18T10:00:00+03:00'));
  const id = store.addAgenda({ title: 'KDV beyanı', due: Date.parse('2027-01-26T23:59:00+03:00') });
  store.updateAgenda(id, { status: 'bitti' });
  assert.match(arac('gundem_ekle').run({ baslik: 'KDV beyanı', ne_zaman: '2027-02-26T23:59' }, { store, trigger: 'kendim' }), /Gündeme eklendi/);
  const id2 = store.addAgenda({ title: 'Gezi izin formu', due: Date.parse('2027-02-11T17:00:00+03:00') });
  store.updateAgenda(id2, { status: 'bitti' });
  assert.match(arac('gundem_ekle').run({ baslik: 'Gezi izin formu', ne_zaman: '2027-02-21T17:00' }, { store, trigger: 'kendim' }), /Açmadın/);
});

test('bitti denen isin acik ikiz kaydi da kapanir', () => {
  const { store } = kur();
  const a = store.addAgenda({ title: 'Tez başlığı ve özeti', due: Date.parse('2027-02-08T23:59:00+01:00') });
  const b = store.addAgenda({ title: 'Tez başlığı ve özetini Prof. Weber’e gönderme', due: Date.parse('2027-02-08T23:59:00+01:00') });
  const c = store.addAgenda({ title: 'Oturum izni randevusu', due: Date.parse('2027-02-12T09:30:00+01:00') });
  const r = arac('gundem_guncelle').run({ id: a, durum: 'bitti' }, { store, trigger: 'sahip' });
  assert.match(r, new RegExp(`#${b}`));
  const durum = (id) => store.db.prepare('SELECT status FROM agenda WHERE id = ?').get(id).status;
  assert.equal(durum(b), 'bitti');
  assert.equal(durum(c), 'acik');
});

// Persona 15 (2026-12-08): arac muayenesi gun asiri hatirlatildi, uc gun sinirindan kacip 18 gunde 10 mesaj oldu
test('acik is iki haftada en cok uc kez kendiliginden anilir', async () => {
  const { store, gate, say } = kur();
  const gun = 86400e3;
  for (const [g, t] of [[12, 'Araç muayenesinin kesin tarihini ve randevusunu kontrol et.'], [8, 'Araç muayenesinin kesin tarihi ve randevusu hâlâ net değil.'], [4, 'Araç muayenesinin kesin tarihini ve randevusunu netleştir.']]) {
    store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - g * gun, t);
  }
  const r = await arac('sahibine_soyle').run({ mesaj: 'Araç muayenesinin kesin tarihini ve randevusunu hâlâ netleştirmedin.' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(r, /son iki haftada üç kez/);
});

// Persona 15 #4: muayene 6 haftada 9 mesaj; farkli cumleler benzerlige takilmadi, 14 gun kayinca dirdir yeniden basladi
test('acik gundem kalemi sahibi bir sey demeden en cok uc kez anilir; sahibi konusunca sayac sifirlanir', async () => {
  const { store, gate, say } = kur();
  const gun = 86400e3;
  store.addAgenda({ title: 'Araç muayenesini yenile', note: 'Eylül sonu' });
  store.db.prepare('UPDATE agenda SET ts = ?').run(store.now() - 60 * gun);
  for (const [g, t] of [[40, 'Araç muayenesinin süresi Eylül sonunda doluyor; randevuyu bu hafta netleştir.'], [25, 'Gündeminde iki açık konu var: araç muayenesi hâlâ yenilenmemiş görünüyor; borç da duruyor.'], [18, 'Bugün ilk molanda araç muayenesi randevusunu netleştir; yarın veli toplantın var.']]) {
    store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - g * gun, t);
  }
  const soyle = () => arac('sahibine_soyle').run({ mesaj: 'Araç muayenesi hâlâ geçmiş durumda; ilk uygun molada randevuyu ayarlaman gerekiyor.' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(await soyle(), /"Araç muayenesini yenile" konusunu sahibin bir şey demeden 3 kez/);
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - 2 * gun, 'Muayeneyi haftaya hallederim');
  assert.doesNotMatch(await soyle(), /bir şey demeden/);
});

// Persona 15 #5: model gundem kalemini iptal edip yeniden actikca sayac sifirlandi (Ekim'de 9 muayene mesaji)
test('gundem kalemi yeniden acilinca dirdir sayaci sifirlanmaz: sayac sahibin son sozunden baslar', async () => {
  const { store, gate, say } = kur();
  const gun = 86400e3;
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - 140 * gun, 'Arabanın muayenesi Eylül sonunda doluyor');
  for (const [g, t] of [[30, 'Yarın araç muayenesini yenileme işi gündeminde.'], [22, 'Araç muayenesini yenileme işi hâlâ açık görünüyor.'], [16, 'Araç muayenesinin tarihi geçmiş görünüyor; bugün halletmeyi unutma.']]) {
    store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - g * gun, t);
  }
  store.addAgenda({ title: 'Araç muayenesi', note: 'Tarihi geçmiş' }); // eskisi iptal edildi, yenisi bugun acildi
  const r = await arac('sahibine_soyle').run({ mesaj: 'Araç muayenesi hâlâ kapanmamış görünüyor; bugün ilk uygun aralıkta ilgilen.' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(r, /bir şey demeden 3 kez/);
});

// Persona 15 #5: sahibin bir kez soyledigi migren, iki hafta sonra gun asiri dort kez "bas agrin hala geciyor mu" oldu
test('sahibin actigi konu, sahibi yeniden bir sey demeden en cok iki kez kendiliginden takip edilir', async () => {
  const { store, gate, say, said } = kur();
  const gun = 86400e3;
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - 13 * gun, 'Bu ay üçüncü kez migren ilacı içtim, baş ağrısı geçmiyor');
  store.db.prepare("INSERT INTO messages(ts, role, text, urgency) VALUES (?, 'seneschal', ?, 'cevap')").run(store.now() - 13 * gun, 'Doktorun bu ilacı ayda en fazla iki kez kullanmanı söylemişti.');
  for (const [g, t] of [[6, 'Baş ağrın hâlâ geçmediyse bu gece daha fazla migren ilacı alma; doktorunu ara.'], [4, 'Baş ağrın sürüyorsa bu gece ek migren ilacı içme, doktoruna danış.']]) {
    store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - g * gun, t);
  }
  const soyle = (mesaj) => arac('sahibine_soyle').run({ mesaj }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'donus' } });
  assert.match(await soyle('Ağrı devam ediyorsa bu ay migren ilacı sınırını aştın; başka ilaç alma, doktoru ara.'), /sahibin bir şey demeden 2 kez/);
  assert.doesNotMatch(await soyle('Yarın 17:00’de okulda veli toplantın var; sunum dosyası masaüstünde.'), /Söylenmedi/, 'başka konu engellenmez');
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - gun, 'Migren yine başladı, ilacı içmedim');
  assert.doesNotMatch(await soyle('Ağrı devam ediyorsa bu ay migren ilacı sınırını aştın; başka ilaç alma, doktoru ara.'), /Söylenmedi/);
  assert.equal(said.length, 2);
});

// Persona 15 #7: ayni turda iki kopya kalem ("Araç muayenesini yenile" + "Arabanın muayenesini yenile"); sayac yalniz birine
// bakti, oteki kaleme uyan eski mesajlari saymadi ve muayene 7 kez anildi
test('ayni isin kopya gundem kalemleri dirdir sayacini bolmez', async () => {
  const { store, gate, say } = kur();
  const gun = 86400e3;
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - 120 * gun, 'Arabanın muayenesi Eylül sonunda doluyor');
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - 100 * gun, 'Bebek arabası geldi mi acaba');
  store.addAgenda({ title: 'Araç muayenesini yenile', due: store.now() + 4 * gun });
  store.addAgenda({ title: 'Arabanın muayenesini yenile', due: store.now() + 4 * gun });
  store.db.prepare('UPDATE agenda SET ts = ?').run(store.now() - 120 * gun);
  for (const [g, t] of [[90, 'Gündeminde başka yakın iş yok; araç muayenesi Eylül sonunda.'], [9, 'Araç muayenesinin Eylül sonunda doluyor; randevu işini ayarla.'], [6, 'Araç muayenesinin Eylül sonunda doluyor; randevuyu ayarlaman gerekiyor.']]) {
    store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - g * gun, t);
  }
  const r = await arac('sahibine_soyle').run({ mesaj: 'Araç muayenesinin Eylül sonuna kadar yenilenmesi gerekiyor; randevu almadıysan bugün bakman iyi olur.' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(r, /bir şey demeden 3 kez/);
});

test('ayni gune ayni is baska kelimelerle ikinci kez gundeme acilmaz; baska is acilir', async () => {
  const { store } = kur();
  const ekle = (baslik, ne_zaman = '2027-09-30') => arac('gundem_ekle').run({ baslik, ne_zaman }, { store, trigger: 'sahip' });
  assert.match(ekle('Araç muayenesini yenile'), /Gündeme eklendi/);
  assert.match(ekle('Arabanın muayenesini yenile'), /zaten var \(#1/);
  assert.match(ekle('Araç sigortasını yenile'), /Gündeme eklendi/);
  assert.match(ekle('Arabanın muayenesini yenile', '2028-09-30'), /Gündeme eklendi/);
});

// Persona 15 #9: "Araç muayenesi" + "Araba muayenesi" ayni turda iki kalem oldu; kopya aylarca iptal edilemedi
test('kisa basliklarda ayni is kopya sayilir; kopya vakti gelmeden de iptal edilebilir, tek kalem edilemez', async () => {
  const { store } = kur();
  const ekle = (baslik) => arac('gundem_ekle').run({ baslik, ne_zaman: '2027-09-30' }, { store, trigger: 'ritim' });
  assert.match(ekle('Araç muayenesi'), /Gündeme eklendi \(#1/);
  assert.match(ekle('Araba muayenesi'), /zaten var \(#1/);
  store.addAgenda({ title: 'Araba muayenesi', due: store.db.prepare('SELECT due FROM agenda WHERE id = 1').get().due });
  const iptal = (id) => arac('gundem_guncelle').run({ id, durum: 'iptal' }, { store, trigger: 'ritim', event: { source: 'ritim' } });
  assert.match(iptal(2), /güncellendi/);
  assert.match(iptal(1), /İptal etmedin/);
});

// Persona 15 #8: sahip "Arabanın muayenesi ne durumda?" diye sorunca sayac sifirlandi, 6 gunde 3 hatirlatma daha geldi
test('sahibin durum sorusu dirdir sayacini sifirlamaz; bilgi veren sozu sifirlar', async () => {
  const { store, gate, say } = kur();
  const gun = 86400e3;
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - 150 * gun, 'Arabanın muayenesi Eylül sonunda doluyor');
  store.addAgenda({ title: 'Araç muayenesi' });
  store.db.prepare('UPDATE agenda SET ts = ?').run(store.now() - 150 * gun);
  for (const [g, t] of [[24, 'Araç muayenesinin süresi Eylül sonunda doluyor; randevuyu halletmen iyi olur.'], [23, 'Araç muayenesinin süresi doluyor; bu hafta randevuyu halletmen gerekiyor.'], [22, 'Araç muayenesinin süresi doluyor; bugün randevuyu netleştir.']]) {
    store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - g * gun, t);
  }
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - 2 * gun, 'Arabanın muayenesi ne durumda?');
  const soyle = () => arac('sahibine_soyle').run({ mesaj: 'Araç muayenesi dolmuş görünüyor; yenilendiğine dair kaydım yok, bugün durumunu netleştir.' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(await soyle(), /bir şey demeden 3 kez/);
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'sahip', ?)").run(store.now() - gun, 'Muayene randevusunu cuma günü aldım');
  assert.doesNotMatch(await soyle(), /bir şey demeden/);
});

// Persona 15 #8: tasinmadan 12 gun sonra kapanmis nakliyat isi "bugun donmen gerekiyordu" diye yeniden durtuldu
test('tarihi gecip kapanmis gundem isi kendiliginden durtulmez; sahibi yeniden acarsa serbest', async () => {
  const { store, gate, say } = kur();
  const gun = 86400e3;
  const id = store.addAgenda({ title: 'Anadolu Nakliyat teklifini değerlendir', due: store.now() - 17 * gun });
  store.updateAgenda(id, { status: 'bitti' });
  const soyle = () => arac('sahibine_soyle').run({ mesaj: 'Anadolu Nakliyat’ın 9.500 TL’lik teklifine bugün dönmen gerekiyordu; kayıtlarda onay görünmüyor.' }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'donus' } });
  assert.match(await soyle(), /kapanmış bir iş/);
  store.addMessage({ role: 'sahip', text: 'Anadolu Nakliyat teklifi için ikinci bir fiyat soracağım' });
  assert.doesNotMatch(await soyle(), /kapanmış bir iş/);
});

// Persona 17 (2026-12-25): kapanmis baska bir ise benzeyen "sunum yarin" uyarisi bes kez yutuldu
test('yarinki takvim etkinligini soyleyen mesaj, kapanmis benzer is yuzunden yutulmaz', async () => {
  const { store, gate, say } = kur();
  const id = store.addAgenda({ title: "Kerem'in taslak yorumları", due: store.now() - 2 * 86400e3 });
  store.updateAgenda(id, { status: 'bitti' });
  const soyle = () => arac('sahibine_soyle').run({ mesaj: "Sunum yarın 14:00 ve Kerem'den hâlâ taslak yorumu yok. Mevcut taslaklarla mı gidiyorsun?" }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(await soyle(), /kapanmış bir iş/);
  store.set('takvim', { at: store.now(), items: [{ key: 's', uid: 's', title: 'Müşteri sunumu', start: store.now() + 20 * 3600e3, end: store.now() + 21 * 3600e3 }] });
  assert.doesNotMatch(await soyle(), /kapanmış bir iş/);
});

// Persona 17 (2026-12-25): karsidan gelen yeni cevap, sabahki benzer hatirlatma yuzunden sahibine hic soylenmedi
test('eski sozden sonra gelen yeni haber tekrar sayilmaz; bir kez soylenince yine tekrar sayilir', async () => {
  const { store, gate, say } = kur();
  const olay = (dk, text, data = {}) => store.db.prepare("INSERT INTO events (ts, source, kind, text, data, status) VALUES (?, 'whatsapp', 'mesaj', ?, ?, 'dusunuldu')").run(store.now() - dk * 60e3, text, JSON.stringify(data));
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - 120 * 60e3, "Bugün 15'i: Kerem'e taslakları bugün göndermen gerekiyor.");
  const m = 'Kerem taslakları beğenmiş: "süper, birkaç yorumum olacak yarın" diye yazdı, bugün başka iş gerekmiyor.';
  const soyle = () => arac('sahibine_soyle').run({ mesaj: m }, { say, gate, trigger: 'ritim', event: { id: 1, source: 'ritim', kind: 'donus', data: {} } });
  assert.match(await soyle(), /^Söylenmedi/);
  olay(90, 'WhatsApp — Kerem: "Taslaklar geldi süper, birkaç yorumum olacak yarın"', { goruldu: true });
  assert.match(await soyle(), /^Söylenmedi/, 'sahibi zaten okudu');
  olay(90, 'WhatsApp — Kerem: "Taslaklar geldi süper, birkaç yorumum olacak yarın"');
  assert.doesNotMatch(await soyle(), /^Söylenmedi/);
  store.db.prepare("INSERT INTO messages(ts, role, text) VALUES (?, 'seneschal', ?)").run(store.now() - 60e3, m.replace('yarın', 'yarin'));
  assert.match(await soyle(), /^Söylenmedi/, 'ikinci kez gitmez');
});

// Persona 18 K2 (2026-12-20): zamanli hatirlatma gittikten sonra arka plan zihni ayni seyi saat ekleyerek yeniden soyledi
test('az once giden haber saat eklenerek yeniden soylenmez; saat degisikligi ise yeni bilgidir', async () => {
  const { store, gate, say, said } = kur();
  store.addMessage({ role: 'seneschal', text: 'Kargonun şimdi gelmesi bekleniyor.' });
  const r = await arac('sahibine_soyle').run({ mesaj: 'Kargonun bugün 15:00 civarında gelmesi bekleniyor.' }, { say, gate, trigger: 'olay', event: { id: 9, source: 'ritim', kind: 'gun_basi' } });
  assert.match(r, /zaten söyledin/);
  assert.equal(said.length, 0);
  store.addMessage({ role: 'seneschal', text: 'Diş randevun yarın saat 10:00 olarak görünüyor, unutma.' });
  const r2 = await arac('sahibine_soyle').run({ mesaj: 'Diş randevun yarın saat 11:30 olarak değişti, unutma.' }, { say, gate, trigger: 'olay', event: { id: 10, source: 'whatsapp', kind: 'mesaj' } });
  assert.doesNotMatch(r2, /Söylenmedi/);
});

// Persona 17 (2026-12-24): "Bora'nin 17:30 sorusu" iki gunde yedi kez, her seferinde baska cumleyle soruldu
test('ayni kisi icin cevap isteyen durtme uc gunde en cok iki kez; sahibi konuyu aninca sayac sifirlanir', async () => {
  const { store, gate, say } = kur();
  const soyle = (mesaj, event = { source: 'kendim', kind: 'dusunce' }) => arac('sahibine_soyle').run({ mesaj }, { say, gate, trigger: 'olay', event });
  assert.doesNotMatch(await soyle('Bora yarınki görüşmeyi 17:30\'a almak istiyor. Uygun mu, ona ben mi döneyim, ister misin?', { id: 1, source: 'whatsapp', kind: 'mesaj' }), /Söylenmedi/);
  assert.doesNotMatch(await soyle('Bora\'nın 17:30 sorusu hâlâ cevapsız, bir "evet" yeter.'), /Söylenmedi/);
  assert.match(await soyle('Dün konuşulan saat 17:30 geçti; Bora\'ya bir dönüş gitmediyse kısa mesaj hazırlarım.'), /kez istedin/);
  assert.match(await soyle('Bora\'ya cevap hâlâ gitmedi, 17:30 uygun dersen yazıyorum, 3 saatin var.'), /kez istedin/);
  assert.match(await soyle('Kalan tek şey bugünkü 17:30 görüşmesi, hâlâ cevap yok. Uygun diyeyim mi?'), /kez istedin/);
  assert.doesNotMatch(await soyle('Muhasebecin Hakan\'a belgeleri atayım mı, ister misin?'), /kez istedin/, 'baska kisi serbest');
  assert.doesNotMatch(await soyle('Bora\'nın sunumu bugün 14:00\'te, dosyan masaüstünde hazır.'), /kez istedin/, 'cevap istemeyen hatirlatma serbest');
  store.now = () => Date.parse('2027-02-10T15:00:00+03:00');
  store.addMessage({ role: 'sahip', text: 'Bora\'ya 17:30 olur de' });
  store.now = () => Date.parse('2027-02-10T16:00:00+03:00');
  assert.doesNotMatch(await soyle('Bora\'ya mesaj hazır, göndermem için onayını bekliyor.'), /kez istedin/);
});

test('donuste yokken giden bildirim bir kez hatirlatilir; donusten sonra soylenen tekrar sayilir', async () => {
  const { store, gate, say } = kur();
  const simdi = store.now();
  store.addMessage({ role: 'seneschal', text: 'Hocadan e-posta: yarınki Diferansiyel vizesinin salonu değişti, B201 yerine A105.', urgency: 'normal' });
  const donus = { id: 3, source: 'ritim', kind: 'donus', ts: simdi + 60e3, data: { since: simdi - 3600e3 } };
  const mesaj = 'Yarınki Diferansiyel vizesinin salonu değişti: B201 yerine A105.';
  const soyle = (event) => arac('sahibine_soyle').run({ mesaj }, { say, gate, trigger: 'olay', event });
  assert.match(await soyle({ ...donus, data: null }), /zaten söyledin|az önce/, 'yokluk bilinmiyorsa eski davranis');
  store.now = () => simdi + 2 * 60e3;
  store.addIntention({ due: simdi + 17 * 3600e3, text: 'vize sabahı', sahibine: 'Bugün Diferansiyel vizesi var, salon A105 (B201 değil).' });
  assert.doesNotMatch(await soyle(donus), /Söylenmedi/, 'sabaha kurulu hatirlatma da engellemez');
  store.now = () => simdi + 5 * 60e3;
  assert.match(await soyle(donus), /Söylenmedi/, 'ikinci kez gitmez');
});

test('kendi hazirladigi belgenin haberi "zaten actin" diye yutulmaz; ikinci kez soylenmez', async () => {
  const { store, gate, say, said } = kur();
  store.addMessage({ role: 'seneschal', text: 'Menü yarın baskıya gidiyor, tedarikçiden fiyat listesi hâlâ yok; mesaj hazır bekliyor, göndereyim mi?' });
  const soyle = (mesaj) => arac('sahibine_soyle').run({ mesaj }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  const haber = 'Menü baskıya gidiyor, tedarikçiden fiyat listesi hâlâ yok. Seçenekleri senin yerine yazdım: Belgeler\\Seneschal\\Menü - seçenekler.md';
  assert.match(await soyle(haber), /Söylenmedi/, 'belge yoksa tekrar sayılır');
  store.addAction({ tool: 'taslak_yaz', args: {}, tier: 'serbest', status: 'yapildi', result: 'Kaydedildi: C:\\Users\\x\\Documents\\Seneschal\\Menü - seçenekler.md' });
  assert.doesNotMatch(await soyle(haber), /Söylenmedi/);
  assert.equal(said.length, 1);
  assert.match(await soyle(`Hatırlatma: ${haber}`), /Söylenmedi/);
});

test('kisa saatli hatirlatma az once gittiyse baska sozle yinelenmez; iptal, baska saat ve disaridan haber gider', async () => {
  const { store, gate, say, said } = kur();
  store.addMessage({ role: 'seneschal', text: "Diş randevun 11:00'te." });
  const soyle = (mesaj, source = 'takvim') => arac('sahibine_soyle').run({ mesaj }, { say, gate, trigger: 'olay', event: { id: 1, source, kind: 'yaklasan' } });
  assert.match(await soyle("Diş randevun 11:00'te — yarım saat var."), /az önce zaten söyledin/);
  assert.equal(said.length, 0);
  await soyle("Diş randevun 11:00'te iptal edildi.");
  await soyle("Diş randevun 11:30'da.");
  await soyle("Veli toplantın 11:00'te.");
  assert.equal(said.length, 3);
});
