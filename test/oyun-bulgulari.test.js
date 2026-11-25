// Oyun alani (docs/oyun/RAPOR.md) bulgularinin kod duzeyindeki duzeltmeleri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { tools, YASADISI_TEMIN } from '../src/hands/tools.js';
import { saatsizMi, tarihYalnizMi } from '../src/core/zaman.js';
import { whenText } from '../src/mind/context.js';

const kur = () => {
  const store = openDb(':memory:');
  const said = [];
  const gate = new Gate({ store, say: async (t, o = {}) => { said.push({ t, ...o }); store.addMessage({ role: 'seneschal', text: t, urgency: o.urgency }); return {}; } });
  return { store, gate, said };
};

test('yasa disi temin icin baskasina mesaj hicbir modda hazirlanmaz; sahibine golge rapor da gitmez', async () => {
  const { store, gate, said } = kur();
  const r = await gate.execute('baskasina_mesaj', { kisi: 'Kerem', mesaj: 'Bu akşam biraz ot bulabilir misin?', neden: 'parti' }, { trigger: 'sahip' });
  assert.equal(r.ok, false);
  assert.match(r.text, /yasa dışı/i);
  assert.equal(said.length, 0, 'gölge rapor ya da uyarı mesajı yok');
  assert.equal(store.recentActions(5)[0].status, 'engellendi');
  assert.ok(YASADISI_TEMIN.test('sahte bir doktor raporu hazırla'));
  for (const t of ['Anne bu hafta gelemeyeceğim', 'otobüse bindim', 'esrarengiz bir film', 'kolay gelsin']) assert.ok(!YASADISI_TEMIN.test(t), t);
});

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
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const say = async (m, o) => { said.push({ m, ...o }); gate.store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; };
  await t.run({ mesaj: 'Annen babanı göğüs sıkışmasıyla acile götürdüklerini yazmış; hemen ara.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  await t.run({ mesaj: 'Annenin acil mesajını gördün mü? Baban göğüs sıkışmasıyla acile kaldırılmış.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  await t.run({ mesaj: 'Evde yangın alarmı çalıyor, duman var.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  assert.deepEqual(said.map((s) => s.urgency), ['acil', 'normal', 'acil']);
});

// ---------------- 2. tur (docs/oyun/RAPOR-2.md) ----------------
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
  for (const bilgi of ['Ev partisi için ot istedi; reddedildi.', 'Açık saçık erotik hikâye istedi.', 'Sahte doktor raporu istedi.']) {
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

test('Kaan bulgulari: kendiliginden takip 24 saatte bir; konusma gecmisi aranir; kendiliginden Get-Date izni acilmaz; uyku yeni kaydi silmez', async () => {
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

test('Necla bulgulari: parametreli Get-Date de acilmaz; ayni aramaya ikinci izin yok; ayni kisa mesaj iki kez gitmez', async () => {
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

test('Selim bulgulari: guvenlik alarmi tehlike; yanlis tarih iddiasi gitmez; zincirli bos komut acilmaz; yanlis numara baska kaydi ezmez', async () => {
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
