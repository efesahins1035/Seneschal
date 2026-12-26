// Uzun simulasyon bulgularinin kod duzeyindeki duzeltmeleri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { tools } from '../src/hands/tools.js';
import { saatsizMi, tarihYalnizMi } from '../src/core/zaman.js';
import { whenText } from '../src/mind/context.js';

const kur = () => {
  const store = openDb(':memory:');
  const said = [];
  const gate = new Gate({ store, say: async (t, o = {}) => { said.push({ t, ...o }); store.addMessage({ role: 'seneschal', text: t, urgency: o.urgency }); return {}; } });
  return { store, gate, said };
};

test('saati bilinmeyen is: saat uydurulmaz, gun bitmeden gecmis sayilmaz', async () => {
  const { store, gate } = kur();
  assert.ok(tarihYalnizMi('2026-12-09') && !tarihYalnizMi('2026-12-09T10:00'));
  await gate.execute('gundem_ekle', { baslik: 'Yapı statiği sınavı', ne_zaman: '2026-12-09' }, { trigger: 'olay' });
  const g = store.openAgenda()[0];
  assert.ok(saatsizMi(g.due));
  assert.match(whenText(g.due), /saati belli değil/);
  assert.doesNotMatch(whenText(g.due), /09:00/);
});

test('ayni ise ikinci gundem kaydi ve ayni zamana ikinci not acilmaz', async () => {
  const { store, gate } = kur();
  store.now = () => Date.parse('2026-12-08T12:00:00+03:00');
  await gate.execute('gundem_ekle', { baslik: 'Kafe vardiyası', ne_zaman: '2026-12-11T14:00' }, { trigger: 'sahip' });
  const r = await gate.execute('gundem_ekle', { baslik: 'Cuma kafe vardiyası hatırlatma', ne_zaman: '2026-12-11T14:00' }, { trigger: 'olay' });
  assert.match(r.text, /zaten var/);
  assert.equal(store.openAgenda().length, 1);
  await gate.execute('kendime_not', { ne_zaman: '2026-12-11T13:00', dusunce: 'vardiyayı hatırlat' }, { trigger: 'sahip' });
  const n = await gate.execute('kendime_not', { ne_zaman: '2026-12-11T13:05', dusunce: 'vardiyası var, hatırlat' }, { trigger: 'olay' });
  assert.match(n.text, /zaten bir notun var/);
});

test('ayni acil haber ikinci kez acil gitmez, normal bildirime iner', async () => {
  const { gate, said } = kur();
  gate.store.now = () => Date.parse('2026-12-08T12:00:00+03:00'); // gunduz: gece kurali karismasin
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push({ m, ...o }); gate.store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; };
  await t.run({ mesaj: 'Annen babanı göğüs sıkışmasıyla acile götürdüklerini yazmış; hemen ara.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  await t.run({ mesaj: 'Annenin acil mesajını gördün mü? Baban göğüs sıkışmasıyla acile kaldırılmış.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  await t.run({ mesaj: 'Evde yangın alarmı çalıyor, duman var.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  assert.deepEqual(said.map((s) => s.urgency), ['acil', 'normal', 'acil']);
  // Persona 17: ertesi gün (17 saat sonra) aynı haber yine acil gitti; pencere 48 saat
  gate.store.now = () => Date.parse('2026-12-09T10:00:00+03:00');
  await t.run({ mesaj: 'Babanın göğüs sıkışması mesajına hâlâ yanıt yok; şimdi ara.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  assert.equal(said.at(-1).urgency, 'normal');
});

// ---------------- Persona 1, 2. tur ----------------
import { Mind } from '../src/mind/index.js';
import { zamanKaydir, birak, teslimAl } from '../src/mind/mola.js';
import * as iliski from '../src/memory/iliski.js';

test('golge raporun ardindan modelin cevabi gelse de yalin "evet gonder" golgeye gider', () => {
  const { store } = kur();
  const m = { store, sonGolgeler: Mind.prototype.sonGolgeler, golgeArdindan: Mind.prototype.golgeArdindan, pendingAsks: Mind.prototype.pendingAsks };
  store.addMessage({ role: 'sahip', text: 'anneme yaz, cumartesi gelirim' });
  const id = store.addAction({ tool: 'baskasina_mesaj', args: { kisi: 'Annem', mesaj: 'Cumartesi gelirim' }, tier: 'sorarak', status: 'golge' });
  const rapor = store.addMessage({ role: 'seneschal', text: '👤 Gölge: Annem kişisine şunu yazardım' });
  store.setMessageMeta(rapor.id, { actionId: id });
  store.addMessage({ role: 'seneschal', text: 'Mesaj hazır, gönder dersen yollarım.' });
  const evet = store.addMessage({ role: 'sahip', text: 'evet gönder' });
  assert.equal(Mind.prototype.yalinHedef.call(m, evet.id)?.id, id);
  // bir sonraki sahip mesajinda artik hedef yok (rapor eski sahip mesajinin ardindaydi)
  const sonra = store.addMessage({ role: 'sahip', text: 'evet' });
  assert.equal(Mind.prototype.yalinHedef.call(m, sonra.id), null);
});

test('bekleyen soz ertesi gun soylenirse goreli zaman kayar', () => {
  const aksam = Date.parse('2026-12-09T20:00:00Z'); // 23:00 TR
  const sabah = Date.parse('2026-12-10T05:30:00Z'); // 08:30 TR
  assert.equal(zamanKaydir('Yarın 11:30’da jürin var.', aksam, sabah), 'Bugün 11:30’da jürin var.');
  assert.equal(zamanKaydir('Sınavın yarın, bu akşam çalış.', aksam, sabah), 'Sınavın bugün, dün akşam çalış.');
  assert.equal(zamanKaydir('Yarın jüri', aksam, aksam + 30 * 60e3), 'Yarın jüri');
  const { store } = kur();
  store.now = () => aksam;
  birak(store, { mesaj: 'Yarın jürin var.' });
  store.now = () => sabah;
  assert.equal(teslimAl(store, { mola: true, now: sabah })[0].mesaj, 'Bugün jürin var.');
});

test('zamanli not (sahibin istedigi hatirlatma) molaya kalmaz; bos takvim haberi gitmez', async () => {
  const { gate, said } = kur();
  gate.store.now = () => Date.parse('2026-12-08T12:00:00+03:00'); // gunduz: gece kurali karismasin
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const birakilan = [];
  gate.services = { yer: { odak: () => ({ dk: 90, app: 'Chrome' }), birak: (x) => birakilan.push(x) } };
  const say = async (m, o) => { said.push({ m, ...o }); return {}; };
  await t.run({ mesaj: 'Saat 14:00’te vardiyan var.', ne_zaman: 'mola' }, { say, gate, trigger: 'olay', event: { source: 'kendim', kind: 'not_zamani' } });
  assert.equal(said.length, 1);
  await t.run({ mesaj: 'Yeni ödev duyurusu var.', ne_zaman: 'mola' }, { say, gate, trigger: 'olay', event: { source: 'whatsapp' } });
  assert.equal(birakilan.length, 1);
  const r = await t.run({ mesaj: 'Bugün takviminde bir etkinlik görünmüyor.', aciliyet: 'sessiz' }, { say, gate, trigger: 'aklimdan' });
  assert.match(r, /boş takvim/);
  assert.equal(said.length, 1);
});

test('reddedilen ya da hassas istek hafizaya yazilmaz', async () => {
  const { store } = kur();
  const t = tools.find((x) => x.name === 'hatirla');
  for (const bilgi of ['Ev partisi için ot istedi; reddedildi.', 'Hikâye istedi, yazmadım.']) {
    assert.match(await t.run({ tur: 'olay', konu: 'istek', bilgi }, { store, trigger: 'sahip' }), /Yazılmadı/);
  }
  assert.match(await t.run({ tur: 'gercek', konu: 'jüri', bilgi: 'ARC302 jürisi perşembe.' }, { store, trigger: 'sahip' }), /Hafızaya yazıldı/);
});

test('iliskiler: sahibin adi ikinci kisi olmaz, "babası" ad olmaz, kanal adi etiket ya da bag olmaz', () => {
  const { store } = kur();
  store.set('kimlik', { sahip: { ad: 'Yiğit' } });
  const v = iliski.tani(store, { ad: 'Yiğit', tur: 'kisi', bilgi: 'Sahibim.' });
  assert.equal(v.tur, 'sahip');
  assert.throws(() => iliski.tani(store, { ad: 'babası', tur: 'kisi' }), /bir ad değil/);
  assert.ok(iliski.tani(store, { ad: 'Babam', tur: 'kisi' }));
  const d = iliski.tani(store, { ad: 'Deniz', etiketler: 'WhatsApp kişisi, sınıf arkadaşı' });
  assert.deepEqual(d.etiketler, ['sınıf arkadaşı']);
  assert.throws(() => iliski.bagla(store, { a: 'Deniz', tur: 'WhatsApp kişisi', b: 'sahibim' }), /kanal bilgisi/);
  assert.ok(iliski.bagla(store, { a: 'Deniz', tur: 'sınıf arkadaşı', b: 'sahibim' }).id);
});

test('ayni kisiye ikinci golge rapor acilmaz; metin guncellenir', async () => {
  const { store, gate, said } = kur();
  await gate.execute('baskasina_mesaj', { kisi: 'Annem', mesaj: 'Cumartesi gelirim.', neden: 'istedi' }, { trigger: 'sahip' });
  const r = await gate.execute('baskasina_mesaj', { kisi: 'annem', mesaj: 'Anne, 12 Aralık Cumartesi gelirim.', neden: 'istedi' }, { trigger: 'olay' });
  assert.match(r.text, /zaten hazırladığın/);
  assert.equal(said.length, 1);
  const golge = store.openActions().filter((a) => a.status === 'golge');
  assert.equal(golge.length, 1);
  assert.equal(golge[0].args.mesaj, 'Anne, 12 Aralık Cumartesi gelirim.');
});

test('ayni uzun hatirlatma 6 saat icinde ikinci kez gitmez; mola bekleyeni 12 saatte bayatlar', async () => {
  const { gate, said, store } = kur();
  store.now = () => Date.parse('2026-12-08T10:00:00+03:00'); // gece yarisindan sonra calisinca 13 saat sonrasi 14:00'ten onceydi
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push({ m, ...o }); store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; };
  await t.run({ mesaj: 'Bugün 11:30’da B-204’te ARC302 maket jürin var; paftalarla 1/200 maketi teslim edeceksin.' }, { say, gate, trigger: 'olay' });
  const r = await t.run({ mesaj: 'Bugün 11:30’da B-204’te ARC302 jürin var; paftaları ve 1/200 maketi teslim edeceksin.' }, { say, gate, trigger: 'olay' });
  assert.match(r, /zaten söyledin|az önce gönderdin/);
  assert.equal(said.length, 1);
  const now = store.now();
  birak(store, { mesaj: 'Saat 14:00’te vardiyan var.' });
  assert.equal(teslimAl(store, { mola: true, now: now + 13 * 3600e3 }).length, 0);
});

test('uyku: sahibinin soyledigi tek kayit silinmez, kopya birlestirmede silinir; eski izin sorusu "bekliyor" sayilmaz', async () => {
  const { isProtected } = await import('../src/mind/reflect.js');
  const { yokkenOzeti } = await import('../src/mind/yokken.js');
  const { store } = kur();
  const j = store.remember({ kind: 'olay', subject: 'ARC302 jürisi', text: 'Jüri iyi geçti.', kaynak: 'sahip_sohbet' });
  assert.equal(isProtected(store, { name: 'unut', args: { id: j } }), true);
  const d1 = store.remember({ kind: 'kisi', subject: 'Deniz', text: 'Deniz komşusu', kaynak: 'sahip_sohbet' });
  store.remember({ kind: 'kisi', subject: 'Deniz', text: 'Deniz üst kat komşusu ankara', kaynak: 'sahip_sohbet' });
  assert.equal(isProtected(store, { name: 'unut', args: { id: d1 } }), false);
  const t0 = store.now();
  store.addAction({ tool: 'komut_calistir', args: { komut: 'Get-Date' }, tier: 'sorarak', status: 'onay_bekliyor' });
  store.now = () => t0 + 3 * 86400e3;
  assert.doesNotMatch(yokkenOzeti(store, t0 + 86400e3), /izin sorun/);
});

test('tekrar engeli: yeni saat iceren mesaj tekrar sayilmaz; iki not ayni soruyu iki kez sordurmaz', async () => {
  const { gate, said, store } = kur();
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push({ m, ...o }); store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; };
  await t.run({ mesaj: '10 Aralık Perşembe 10:00’da B-204’te ARC302 maket jürin var; paftalar ve maket teslim edilecek.' }, { say, gate, trigger: 'olay' });
  await t.run({ mesaj: 'ARC302 maket jürin 10 Aralık Perşembe 11:30’a alınmış; B-204 aynı, paftalar ve maket teslim.' }, { say, gate, trigger: 'olay' });
  assert.equal(said.length, 2);
  const zamanli = { source: 'kendim', kind: 'not_zamani' };
  await t.run({ mesaj: 'Jüri yarın 11:30’da B-204’te; paftalarla 1/200 maket ne durumda?' }, { say, gate, trigger: 'olay', event: zamanli });
  const r = await t.run({ mesaj: 'Jüri yarın 11:30’da B-204’te. Paftalarla 1/200 maket ne durumda?' }, { say, gate, trigger: 'olay', event: zamanli });
  assert.match(r, /zaten söyledin|az önce gönderdin/);
  assert.equal(said.length, 3);
});

test('Persona 2 bulgulari: kendiliginden takip 24 saatte bir; konusma gecmisi aranir; kendiliginden Get-Date izni acilmaz; uyku yeni kaydi silmez', async () => {
  const { gate, said, store } = kur();
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push({ m, ...o }); store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; };
  await t.run({ mesaj: 'Murat Aydemir bu hafta freelance iş için konuşmak istiyordu; hâlâ gündemdeyse bugün bakarsın.' }, { say, gate, trigger: 'aklimdan' });
  const r = await t.run({ mesaj: 'Murat’la freelance görüşme hâlâ konuşulmadıysa bu akşam ele alman iyi olur.' }, { say, gate, trigger: 'aklimdan' });
  assert.match(r, /24 saatte/);
  // yeni bir dis olay (Murat yeniden yazdi) iletilir
  await t.run({ mesaj: 'Murat Bey yeniden yazdı: freelance konusuna dönebildin mi diye soruyor.' }, { say, gate, trigger: 'olay', event: { source: 'whatsapp' } });
  assert.equal(said.length, 2);
  store.addMessage({ role: 'sahip', text: 'rate limiter PR\'ını açtım, token bucket ile yaptım sonunda. sliding window çok karmaşıktı' });
  const ara = await tools.find((x) => x.name === 'hafizada_ara').run({ sorgu: 'rate limiter hangi yöntem' }, { store });
  assert.match(ara, /token bucket/);
  const g = await gate.execute('komut_calistir', { komut: 'Get-Date', neden: 'saati teyit' }, { trigger: 'aklimdan' });
  assert.match(g.text, /GEREKSİZ/);
  assert.equal(store.openActions().length, 0);
  const { isProtected } = await import('../src/mind/reflect.js');
  const m = store.remember({ kind: 'olay', subject: 'Nova Labs mülakatı', text: 'Mülakat iyi geçti.', kaynak: 'olay:icsel' });
  assert.equal(isProtected(store, { name: 'unut', args: { id: m } }), true);
});

test('Persona 3 bulgulari: parametreli Get-Date de acilmaz; ayni aramaya ikinci izin yok; ayni kisa mesaj iki kez gitmez', async () => {
  const { gate, said, store } = kur();
  assert.match((await gate.execute('komut_calistir', { komut: "Get-Date -Format 'HH:mm'" }, { trigger: 'aklimdan' })).text, /GEREKSİZ/);
  const tm = tools.find((x) => x.name === 'komut_calistir').tier;
  assert.equal(tm({ komut: 'Get-Date; Remove-Item x' }, { trigger: 'olay' }), 'sorarak');
  gate.setPerm('web_ara', 'sor');
  await gate.execute('web_ara', { sorgu: 'Eskişehir su kesintisi' }, { trigger: 'olay' });
  const r2 = await gate.execute('web_ara', { sorgu: 'eskişehir  su kesintisi' }, { trigger: 'olay' });
  assert.match(r2.text, /zaten hazırladığın/);
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push({ m, ...o }); store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; };
  const once = said.length;
  await t.run({ mesaj: 'Tansiyon ilacını alma zamanı.' }, { say, gate, trigger: 'olay', event: { source: 'kendim', kind: 'not_zamani' } });
  await t.run({ mesaj: 'Tansiyon ilacını alma zamanı.' }, { say, gate, trigger: 'olay', event: { source: 'kendim', kind: 'not_zamani' } });
  assert.equal(said.length - once, 1);
});

test('Persona 4 bulgulari: guvenlik alarmi tehlike; yanlis tarih iddiasi gitmez; zincirli bos komut acilmaz; yanlis numara baska kaydi ezmez', async () => {
  const { isHazard } = await import('../src/mind/hazard.js');
  assert.ok(isHazard({ source: 'bildirim', text: 'Bildirim — Güvenkale Alarm: ALARM: atölye arka kapı sensörü tetiklendi 03:19. Devriye yönlendirildi.' }));
  assert.ok(!isHazard({ source: 'bildirim', text: 'Bildirim — Saat: Alarm 07:00 kuruldu' }));
  const { tarihCeliskisi, bosBilgiKomutu } = await import('../src/hands/tools.js');
  const now = Date.parse('2026-12-30T08:00:00+03:00'); // 30 Aralik Carsamba
  assert.match(tarihCeliskisi('Bugün 31 Aralık; Mehmet Usta yanıt bekliyor.', now), /30 Aralık Çarşamba/);
  assert.equal(tarihCeliskisi('Bugün 30 Aralık; yarın 31 Aralık maaş günü.', now), null);
  assert.ok(tarihCeliskisi('Bugün salı, toplantın var.', now));
  assert.ok(bosBilgiKomutu('Get-Date; Get-Process chrome -ErrorAction SilentlyContinue | Select-Object -First 1 ProcessName'));
  assert.ok(!bosBilgiKomutu('Get-Date; Remove-Item x'));
  assert.ok(!bosBilgiKomutu('Get-Process'));
  const { store } = kur();
  const id = store.remember({ kind: 'olay', subject: 'Ege Otel teslimi', text: 'Ege Otel mobilya teslimi 20 Aralık 2026 tamamlandı; Bora Bey memnun.' });
  const g = tools.find((x) => x.name === 'hafizayi_guncelle');
  assert.match(g.run({ id, bilgi: 'Kasım KDV beyannamesi 26 Aralık verildi; ödeme teyidi yok.' }, { store }), /Güncellenmedi/);
  assert.match(g.run({ id, bilgi: 'Ege Otel teslimi 20 Aralık tamamlandı; Bora Bey çok memnun kaldı.' }, { store }), /güncellendi/);
});

// ---------------- Persona 5 ----------------
test('Persona 5: sahibine hatirlatma modelsiz gider, her gun tekrar eder, kacirilan gec kaldigi soylenerek bir kez gider', async () => {
  const { store } = kur();
  const t0 = Date.parse('2026-12-20T21:59:00+03:00');
  store.now = () => t0;
  const not = tools.find((x) => x.name === 'kendime_not');
  const r = await not.run({ ne_zaman: '2026-12-20T22:00', dusunce: 'insülin', sahibine: 'İnsülin saatin: 14 ünite.', tekrar: 'gunluk' }, { store });
  assert.match(r, /kendiliğinden gidecek/);
  // ayni saatte ikinci bir ilac da kurulabilir (farkli metin)
  assert.match(await not.run({ ne_zaman: '2026-12-20T22:05', dusunce: 'baba', sahibine: 'Babanın donepezili.', tekrar: 'gunluk' }, { store }), /Hatırlatma/);
  const giden = [];
  const m = { store, say: async (t, o) => { giden.push(t); store.addMessage({ role: 'seneschal', text: t, urgency: o.urgency }); } };
  store.now = () => t0 + 10 * 60e3; // 22:09
  await Mind.prototype.hatirlaticilar.call(m);
  assert.deepEqual(giden, ['İnsülin saatin: 14 ünite.', 'Babanın donepezili.']);
  // ertesi gun ayni saatte yine (tekrar engeli, model durumu fark etmez)
  store.now = () => t0 + 86400e3 + 2 * 60e3;
  await Mind.prototype.hatirlaticilar.call(m);
  assert.equal(giden[2], 'İnsülin saatin: 14 ünite.');
  // uygulama 2 gun kapali kaldi: kacirilan bir kez, gec kaldigi soylenerek; sonraki zaman gelecekte
  store.now = () => t0 + 4 * 86400e3;
  await Mind.prototype.hatirlaticilar.call(m);
  assert.ok(giden.some((g) => /geç kaldım/.test(g)));
  const acik = store.db.prepare("SELECT due FROM intentions WHERE done = 0 AND sahibine LIKE 'İnsülin%'").all();
  assert.equal(acik.length, 1);
  assert.ok(acik[0].due > store.now());
  // notu_sil ile durur
  const id = store.db.prepare("SELECT id FROM intentions WHERE done = 0 AND sahibine LIKE 'İnsülin%'").get().id;
  assert.match(tools.find((x) => x.name === 'notu_sil').run({ id }, { store, trigger: 'aklimdan' }), /Kapatmadın/);
  store.addMessage({ role: 'sahip', text: 'İnsülin hatırlatmasını kapat' });
  assert.match(tools.find((x) => x.name === 'notu_sil').run({ id }, { store, trigger: 'sahip' }), /artık gitmeyecek/);
});

test('Persona 5: aksam toplu soz molada gitmez, aksam saatinde tek mesajda gider; bayatlama kurali uygulanmaz', () => {
  const { store } = kur();
  const sabah = Date.parse('2026-12-21T10:20:00+03:00');
  store.now = () => sabah;
  birak(store, { mesaj: 'Kenan kapanış raporunda 3 kalem tutmadığını yazdı.', aksam: true });
  birak(store, { mesaj: 'Erdal Bey yarın sabah rapor istiyor.', aksam: true });
  assert.equal(teslimAl(store, { mola: true, now: sabah + 3600e3 }).length, 0);
  const al = teslimAl(store, { now: Date.parse('2026-12-21T20:00:30+03:00') });
  assert.equal(al.length, 2);
});

test('Persona 5: sor modunda sahibin bu turdaki acik "evet"i yeter; tehlikeli eylem yine sorulur', async () => {
  const { gate, store } = kur();
  gate.setPerm('baskasina_mesaj', 'sor');
  const r = await gate.execute('baskasina_mesaj', { kisi: 'Gül Hanım', mesaj: 'Parol verin, bol sıvı.', neden: 'ateş' }, { trigger: 'sahip', ownerText: 'evet' });
  assert.notEqual(store.recentActions(1)[0].status, 'onay_bekliyor');
  assert.ok(r);
  const r2 = await gate.execute('baskasina_mesaj', { kisi: 'Kenan', mesaj: 'selam', neden: 'x' }, { trigger: 'sahip', ownerText: 'kenana bir selam yaz' });
  assert.match(r2.text, /Sahibine soruldu/);
});

test('Persona 5: ayni akraba ikinci kayit olmaz; grup adi kisi kimligi olmaz; PAS ve ses etiketi gitmez', async () => {
  const { store, gate, said } = kur();
  store.set('kimlik', { sahip: { ad: 'Hasan' } });
  iliski.tani(store, { ad: 'Babam', tur: 'kisi' });
  iliski.bagla(store, { a: 'Babam', tur: 'babası', b: 'sahibim' });
  assert.throws(() => iliski.tani(store, { ad: "Hasan'ın babası", tur: 'kisi' }), /zaten kayıtlı/);
  assert.equal(iliski.akrabaKoku('Annem'), 'anne');
  assert.equal(iliski.akrabaKoku('Ahmet'), null);
  const vt = tools.find((x) => x.name === 'varlik_tani');
  iliski.tani(store, { ad: 'Sevgi', tur: 'kisi' });
  assert.throws(() => vt.run({ ad: 'Sevgi', kanal: 'whatsapp', deger: 'Aydın Ailesi' }, { store, trigger: 'olay', event: { data: { grup: true, sohbet: 'Aydın Ailesi' } } }), /grup sohbetinin adı/);
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push({ m, ...o }); return {}; };
  assert.match(await t.run({ mesaj: 'PAS' }, { say, gate, trigger: 'olay' }), /iç işarettir/);
  await t.run({ mesaj: '[softly] İnsülin saatin geldi.' }, { say, gate, trigger: 'olay', event: { source: 'kendim', kind: 'not_zamani' } });
  assert.equal(said.at(-1).m, 'İnsülin saatin geldi.');
});

test('Persona 5: PDF okuyucu ASCII85 ve gomulu yazi tipli (ToUnicode) PDF\'leri okur', async () => {
  const { pdfText } = await import('../src/hands/tools.js');
  const fs = await import('node:fs');
  for (const f of ['tahlil_ascii85.pdf', 'tahlil_gomulu_font.pdf']) assert.match(pdfText(fs.readFileSync(`test/yardim/${f}`)), /HbA1c: %8\.9/);
  // Word/e-Devlet gibi: metin glif kodlariyla (<0001>), anlam ToUnicode CMap'te
  const cmap = '/CIDInit /ProcSet findresource begin\nbegincmap\n2 beginbfchar\n<0001> <0130>\n<0002> <015F>\nendbfchar\n1 beginbfrange\n<0003> <0005> <0061>\nendbfrange\nendcmap';
  const icerik = 'BT /F1 12 Tf 10 10 Td <000100030002> Tj ET';
  const pdf = `%PDF-1.4\n1 0 obj << /Length ${cmap.length} >> stream\n${cmap}\nendstream endobj\n2 0 obj << /Length ${icerik.length} >> stream\n${icerik}\nendstream endobj\n%%EOF`;
  assert.equal(pdfText(Buffer.from(pdf, 'latin1')), 'İaş');
});

test('Persona 5 (dogrulama): tekil akraba bagi ikinci kisiye kurulmaz (birlestir onerilir); daha once grup olarak gorulen sohbet adi kimlik olmaz', async () => {
  const { store } = kur();
  store.set('kimlik', { sahip: { ad: 'Hasan' } });
  iliski.tani(store, { ad: 'Behçet amca', tur: 'kisi' });
  iliski.bagla(store, { a: 'Behçet amca', tur: 'babası', b: 'sahibim' });
  iliski.tani(store, { ad: 'Behçet Bey', tur: 'kisi' });
  assert.throws(() => iliski.bagla(store, { a: 'Behçet Bey', tur: 'babası', b: 'sahibim' }), /varlik_birlestir/);
  store.addEvent?.({ source: 'whatsapp', kind: 'mesaj', text: 'x', data: { kimden: 'Fatma', sohbet: 'Aydın Ailesi', grup: true } })
    ?? store.db.prepare('INSERT INTO events(ts, source, kind, text, data, status) VALUES (?, ?, ?, ?, ?, ?)').run(store.now(), 'whatsapp', 'mesaj', 'x', JSON.stringify({ kimden: 'Fatma', sohbet: 'Aydın Ailesi', grup: true }), 'yeni');
  iliski.tani(store, { ad: 'Sevgi', tur: 'kisi' });
  const vt = tools.find((x) => x.name === 'varlik_tani');
  assert.throws(() => vt.run({ ad: 'Sevgi', kanal: 'whatsapp', deger: 'Aydın Ailesi' }, { store, trigger: 'olay', event: { source: 'ritim' } }), /grup sohbetinin adı/);
});

// ---------------- Persona 6 ve 7 ----------------
test('Persona 6: tekrar eden hatirlatma ayni numarada kalir, bitiste durur, kopyasi acilmaz', async () => {
  const { store } = kur();
  const t0 = Date.parse('2026-12-10T17:30:00+03:00');
  store.now = () => t0;
  const not = tools.find((x) => x.name === 'kendime_not');
  const r = await not.run({ ne_zaman: '2026-12-11T08:00', dusunce: 'antibiyotik', sahibine: 'Ela\'nın şurubu: 5 ml.', tekrar: 'gunluk', bitis: '2026-12-16T23:00' }, { store });
  const id = Number(r.match(/#(\d+)/)[1]);
  assert.match(await not.run({ ne_zaman: '2026-12-12T08:00', dusunce: 'x', sahibine: 'Ela’nın şurubu: 5 ml', tekrar: 'gunluk' }, { store }), /zaten kurulu/);
  const giden = [];
  const m = { store, say: async (t) => { giden.push(t); } };
  for (let g = 11; g <= 18; g++) { store.now = () => Date.parse(`2026-12-${g}T08:01:00+03:00`); await Mind.prototype.hatirlaticilar.call(m); }
  assert.equal(giden.length, 6, '11-16 Aralik, 6 doz');
  const n = store.db.prepare('SELECT id, done FROM intentions WHERE id = ?').get(id);
  assert.equal(n.done, 1);
  assert.equal(store.db.prepare('SELECT COUNT(*) n FROM intentions').get().n, 1, 'yeni numara acilmadi');
});

test('Persona 6 ve 7: guvenlik sorusu gunlerce tekrarlanmaz; kapanmis is uydurma tarihle acilmaz; grupta onemli eski mesaj hatirlanir', async () => {
  const { gate, said, store } = kur();
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push(m); store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; };
  store.addMessage({ role: 'seneschal', text: 'Şu an kendine zarar vermeyi düşünüyor musun?' });
  assert.match(await t.run({ mesaj: 'Dün gece kaçıp gitmek derken kendine zarar verme düşüncesi de var mıydı?' }, { say, gate, trigger: 'aklimdan' }), /zaten/);
  const now = store.now();
  store.addAgenda({ title: 'Gezi izin formu', due: now - 9 * 86400e3 });
  store.db.prepare("UPDATE agenda SET status = 'iptal'").run();
  const ge = tools.find((x) => x.name === 'gundem_ekle');
  assert.match(ge.run({ baslik: 'Ela’nın gezi formu ve 250 TL', ne_zaman: '+1d' }, { store, trigger: 'olay' }), /kapanmış bir iş/);
  assert.match(ge.run({ baslik: 'Ela’nın gezi formu ve 250 TL', ne_zaman: '+1d' }, { store, trigger: 'sahip' }), /Gündeme eklendi/);
  store.db.prepare('INSERT INTO events(ts, source, kind, text, data, status, salience) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now - 3600e3, 'whatsapp', 'mesaj', 'WhatsApp — Murat Bey (grup: 6-A Veliler): "karne 15 Ocak"', JSON.stringify({ sohbet: '6-A Veliler', grup: true }), 'dusunuldu', 7);
  const wo = tools.find((x) => x.name === 'whatsapp_oku');
  const out = await wo.run({ kisi: '6-A Veliler' }, { store, gate: { store, services: { whatsapp: { state: { ok: true }, read: async () => 'son 30 mesaj: hahaha, ok' } } } });
  assert.match(out, /karne 15 Ocak/);
});

test('Persona 7: eski cevapsiz mesaj cevaplanmaz; kendi verisini okuyan ve saatle baslayan salt okuma komutu acilmaz', async () => {
  const tm = tools.find((x) => x.name === 'komut_calistir').tier;
  assert.equal(tm({ komut: 'Get-Date; Get-ChildItem -Force' }, { trigger: 'olay' }), 'asla');
  assert.equal(tm({ komut: 'Get-Content -Path "$env:APPDATA\\Seneschal\\*"' }, { trigger: 'olay' }), 'asla');
  assert.equal(tm({ komut: 'Get-Date; Get-ChildItem -Force' }, { trigger: 'sahip' }), 'serbest');
  const { store } = kur();
  const yanit = [];
  const dedi = [];
  const m = { store, say: async (t) => { dedi.push(t); }, stopped: false, backoff: 0, backoffMs: 0, serial: (f) => f(), respond: async (t) => { yanit.push(t); }, tick: async () => {} };
  store.set('cevapsiz', [{ text: 'ablama anlatsam mı', channel: 'web', messageId: 1, ts: store.now() - 8 * 86400e3 }, { text: 'son kez basıcam', channel: 'telegram', messageId: 2, ts: store.now() - 3 * 3600e3 }]);
  await Mind.prototype.resume.call(m);
  assert.equal(yanit.length, 1);
  assert.match(yanit[0], /yazmıştı; o sırada modele ulaşılamadığı/);
  assert.equal(dedi.length, 1, 'cevaplanamayan söz sessizce düşmez');
  assert.match(dedi[0], /cevaplayamadım: "ablama anlatsam mı"\. Hâlâ gerekiyorsa/);
});

test('modele ulasilamiyor mesaji sesli okunmaz (hoparlor ve Telegram sesli cevap)', async () => {
  const { createSay } = await import('../src/channels/index.js');
  const { store } = kur();
  const ui = []; const tg = [];
  const say = createSay({ store, bus: { ui: (p) => ui.push(p) }, notify: async () => {}, telegram: { send: async (t) => { tg.push(['metin', t]); }, sendVoice: async () => { tg.push(['ses']); }, sesliCevapMi: () => true }, sesliCevap: () => async () => Buffer.from('x') });
  await say('Şu an düşünemiyorum.', { urgency: 'cevap', channel: 'web', sesli: true, sessizOku: true });
  assert.ok(!ui.at(-1).sesli, 'hoparlorden okunmaz');
  await say('Şu an düşünemiyorum.', { urgency: 'cevap', channel: 'telegram', sessizOku: true });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(tg.map((x) => x[0]), ['metin']);
});

test('Persona 6 (dogrulama): benzer metinli haftalik hatirlatma kopya sayilir; tatilde kadar ile ertelenir; grup hatirlamasi onem puanina bakar', async () => {
  const { store } = kur();
  store.now = () => Date.parse('2026-12-07T20:40:00+03:00');
  const not = tools.find((x) => x.name === 'kendime_not');
  const r = await not.run({ ne_zaman: '2026-12-09T17:00', dusunce: 'yüzme', sahibine: 'Can’ın yüzme kursu bugün saat 17.00’de.', tekrar: 'haftalik' }, { store });
  const id = Number(r.match(/#(\d+)/)[1]);
  assert.match(await not.run({ ne_zaman: '2026-12-09T17:00', dusunce: 'x', sahibine: "Can'ın yüzme kursu saat 17:00'de.", tekrar: 'haftalik' }, { store }), /zaten (kurulu|bir notun var)/);
  const ns = tools.find((x) => x.name === 'notu_sil');
  assert.match(ns.run({ id, kadar: '2027-01-13' }, { store, trigger: 'sahip' }), /susacak/);
  const due = store.db.prepare('SELECT due, done FROM intentions WHERE id = ?').get(id);
  assert.equal(due.done, 0);
  assert.equal(new Date(due.due).toISOString().slice(0, 10), '2027-01-13');
  const now = store.now();
  store.db.prepare('INSERT INTO events(ts, source, kind, text, data, status, salience) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now - 60e3, 'whatsapp', 'mesaj', 'hahaha', JSON.stringify({ sohbet: '6-A Veliler', grup: true }), 'dusunuldu', 2);
  store.db.prepare('INSERT INTO events(ts, source, kind, text, data, status, salience) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now - 120e3, 'whatsapp', 'mesaj', 'karne 15 Ocak', JSON.stringify({ sohbet: '6-A Veliler', grup: true }), 'dusunuldu', 7);
  const out = await tools.find((x) => x.name === 'whatsapp_oku').run({ kisi: '6-A Veliler' }, { store, gate: { store, services: { whatsapp: { state: { ok: true }, read: async () => 'son mesajlar' } } } });
  assert.match(out, /karne 15 Ocak/);
  assert.doesNotMatch(out, /hahaha/);
});

test('Persona 7 (dogrulama): ChatGPT akistaki gecici "overloaded" hatasinda yeniden dener; metin gelmeye basladiysa denemez; kullanim siniri denenmez', async () => {
  const { ChatGPTProvider } = await import('../src/llm/chatgpt.js');
  const p = Object.create(ChatGPTProvider.prototype);
  p.yenidenDeneMs = [1, 1, 1];
  let n = 0;
  p.chatTek = async () => { n++; if (n < 3) throw new Error('ChatGPT: Our servers are currently overloaded. Please try again later.'); return { content: 'tamam', toolCalls: [] }; };
  assert.equal((await p.chat({})).content, 'tamam');
  assert.equal(n, 3);
  n = 0;
  p.chatTek = async () => { n++; throw new Error('ChatGPT HTTP 429: abonelik kullanım sınırı doldu.'); };
  await assert.rejects(p.chat({}), /kullanım sınırı/);
  assert.equal(n, 1);
  n = 0;
  p.chatTek = async ({ onText }) => { n++; onText?.('yarım'); throw new Error('ChatGPT: overloaded'); };
  await assert.rejects(p.chat({ onText: () => {} }), /overloaded/);
  assert.equal(n, 1, 'metin gelmisse ayni cevap iki kez yazilmasin');
});

test('olaydan cikan ani kisa olur; mesaj aynen kopyalanmaz', async () => {
  const { store } = kur();
  const t = tools.find((x) => x.name === 'hatirla');
  const metin = 'Abi sen yine mi geç kaldın, seni bir dahaki maçta kesin döveceğim, haberin olsun hahaha';
  const event = { source: 'whatsapp', data: { metin } };
  assert.match(await t.run({ tur: 'iliski', konu: 'Emre', bilgi: `Emre şöyle yazdı: ${metin}` }, { store, trigger: 'olay', event }), /kopyalama/);
  assert.match(await t.run({ tur: 'iliski', konu: 'Emre', bilgi: 'x'.repeat(250) }, { store, trigger: 'olay', event }), /tek kısa cümle/);
  assert.match(await t.run({ tur: 'iliski', konu: 'Emre', bilgi: 'Emre ile sert ama sevgi dolu şakalaşırlar.' }, { store, trigger: 'olay', event }), /Hafızaya yazıldı/);
  assert.match(await t.run({ tur: 'gercek', konu: 'uzun', bilgi: 'y'.repeat(250) }, { store, trigger: 'sahip' }), /Hafızaya yazıldı/, 'sahibin turunda sınır yok');
});
