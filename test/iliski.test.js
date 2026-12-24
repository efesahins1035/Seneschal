import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import * as I from '../src/memory/iliski.js';
import { tools } from '../src/hands/tools.js';

const tool = (n) => tools.find((t) => t.name === n);

test('ilişki: kişi tanınır, takma adla ve #id ile bulunur; sahibin kendisi bir varlıktır', () => {
  const store = openDb(':memory:');
  store.set('kimlik', { ad: 'Vera', sahip: { ad: 'Efe' } });
  const v = I.tani(store, { ad: 'Ahmet', takma: 'amcam, Ahmet abi', bilgi: 'Emekli öğretmen' });
  assert.equal(I.bul(store, 'AMCAM')[0].id, v.id);
  assert.equal(I.bul(store, 'ahmet abi')[0].id, v.id);
  assert.equal(I.bul(store, `#${v.id}`)[0].id, v.id);
  const s = I.bul(store, 'sahibim')[0];
  assert.equal(s.tur, 'sahip');
  assert.equal(s.ad, 'Efe');
  assert.equal(I.bul(store, 'ben')[0].id, s.id, 'tek sahip varlığı');
  assert.match(I.kart(store, v.id), /Emekli öğretmen/);
});

test('ilişki: "dükkanı açmayacağım" → kişinin dükkanı var; bağ iki yönden görünür, tekrar açılmaz', () => {
  const store = openDb(':memory:');
  const r = I.bagla(store, { a: 'Mehmet', tur: 'sahibi', b: 'Mehmet Kırtasiye', bTur: 'isyeri', kaynak: 'olay:whatsapp' });
  assert.equal(r.b.tur, 'isyeri');
  const r2 = I.bagla(store, { a: 'mehmet', tur: 'Sahibi', b: 'Mehmet Kırtasiye' });
  assert.equal(r.id, r2.id);
  I.bagla(store, { a: 'Mehmet', tur: 'komşusu', b: 'sahibim' });
  const k = I.kart(store, r.a.id);
  assert.match(k, /sahibi → #\d+ Mehmet Kırtasiye \(olaydan\)/);
  assert.match(k, /komşusu → #\d+ Sahibim/);
  assert.match(I.kart(store, r.b.id), /#\d+ Mehmet → sahibi → bu/);
  assert.throws(() => I.bagla(store, { a: 'Mehmet', tur: 'x', b: 'mehmet' }), /kendisine/);
});

test('ilişki: WhatsApp kimliği bir kez bağlanınca o kanaldan gelen olayda kim olduğu bilinir (numara ya da ad)', () => {
  const store = openDb(':memory:');
  const amca = I.tani(store, { ad: 'amcam', bilgi: 'Dükkanı var' });
  I.bagla(store, { a: 'amcam', tur: 'amcası', b: 'sahibim' });
  // Henüz bağlanmamış: tanımadığı gönderici olarak görünür
  const ev = { source: 'whatsapp', text: 'WhatsApp — Ahmet Yılmaz: "dükkanı bugün açmayacağım"', data: { kimden: 'Ahmet Yılmaz', sohbet: 'Ahmet Yılmaz' } };
  assert.match(I.baglamMetni(store, { olaylar: [ev] }), /Tanımadığın göndericiler: Ahmet Yılmaz/);
  I.tani(store, { ad: 'amcam', kanal: 'whatsapp', deger: 'Ahmet Yılmaz' });
  I.tani(store, { ad: 'amcam', kanal: 'telefon', deger: '+90 532 111 22 33' });
  const m = I.baglamMetni(store, { olaylar: [ev] });
  assert.match(m, /#\d+ amcam \[kişi\]/);
  assert.match(m, /amcası → #\d+ Sahibim/);
  assert.match(m, /Dükkanı var/);
  assert.match(m, /WhatsApp kimliğinden tanıdın/);
  assert.doesNotMatch(m, /Tanımadığın/);
  // Numarayla gelen (ad farklı) de tanınır; e-postadaki aynı ad tanınmaz (kimlik WhatsApp'a ait)
  assert.equal(I.olayinVarliklari(store, { source: 'whatsapp', data: { kimden: '0532 111 2233' } })[0].v.id, amca.id);
  assert.equal(I.olayinVarliklari(store, { source: 'eposta', data: { kimden: 'Ahmet Yılmaz <a@x.com>' } }).length, 0);
  // Aynı kimlik başka birine bağlanamaz
  assert.throws(() => I.tani(store, { ad: 'Başkası', kanal: 'whatsapp', deger: 'ahmet yilmaz' }), /zaten #\d+ amcam/);
});

test('ilişki: sohbette adı geçen varlık bağlama girer', () => {
  const store = openDb(':memory:');
  I.bagla(store, { a: 'Zeynep', tur: 'çalışıyor', b: 'Belediye', bTur: 'kurum' });
  const m = I.baglamMetni(store, { metin: "Zeynep bugün işte mi sence?" });
  assert.match(m, /Zeynep \[kişi\]/);
  assert.match(m, /çalışıyor → #\d+ Belediye/);
  assert.equal(I.baglamMetni(store, { metin: 'merhaba' }), '');
});

test('ilişki: "bu kişi o kişi" — birleştirince adlar, kimlikler, bilgiler ve bağlar tek kayıtta toplanır', () => {
  const store = openDb(':memory:');
  const amca = I.tani(store, { ad: 'amcam', bilgi: 'Emekli' });
  I.bagla(store, { a: 'amcam', tur: 'amcası', b: 'sahibim' });
  const wa = I.tani(store, { ad: 'Ahmet Yılmaz', kanal: 'whatsapp', deger: 'Ahmet Yılmaz', bilgi: 'Emekli' });
  I.bagla(store, { a: 'Ahmet Yılmaz', tur: 'sahibi', b: 'Yılmaz Kırtasiye', bTur: 'isyeri' });
  I.bagla(store, { a: 'Ahmet Yılmaz', tur: 'amcası', b: 'sahibim' });
  const v = I.birlestir(store, amca.id, wa.id);
  assert.equal(I.getir(store, wa.id), null);
  assert.deepEqual(v.adlar, ['Ahmet Yılmaz']);
  assert.equal(v.kimlikler[0].kanal, 'whatsapp');
  const k = I.kart(store, v.id);
  assert.equal((k.match(/Emekli/g) || []).length, 1, 'aynı bilgi tekrar etmez');
  assert.equal((k.match(/amcası/g) || []).length, 1, 'aynı bağ tekrar etmez');
  assert.match(k, /sahibi → #\d+ Yılmaz Kırtasiye/);
});

test('ilişki: silme — bilgi, bağ, yanlış kimlik, varlık; sahibin kendisi silinmez', () => {
  const store = openDb(':memory:');
  const v = I.tani(store, { ad: 'Can', kanal: 'whatsapp', deger: 'Can K', bilgi: 'yanlış bilgi' });
  const b = I.bagla(store, { a: 'Can', tur: 'kardeşi', b: 'Ayşe' });
  const [bilgi] = I.liste(store).find((x) => x.id === v.id).bilgiler;
  assert.ok(I.sil(store, { tur: 'bilgi', id: bilgi.id }));
  assert.ok(I.sil(store, { tur: 'bag', id: b.id }));
  assert.ok(I.sil(store, { tur: 'kimlik', id: v.id, deger: 'Can K' }));
  assert.equal(I.getir(store, v.id).kimlikler.length, 0);
  assert.ok(I.sil(store, { tur: 'varlik', id: v.id }));
  assert.equal(I.sil(store, { tur: 'varlik', id: I.sahipVarlik(store).id }), false);
  assert.equal(I.sayi(store), 1, 'Ayşe kaldı');
});

test('ilişki araçları: serbest; olaydan öğrenilen "olaydan" işaretli, sahibinkiler değil', () => {
  const store = openDb(':memory:');
  for (const n of ['varlik_tani', 'iliski_kur', 'varlik_birlestir', 'kim_bu', 'iliski_sil']) assert.equal(tool(n).tier, 'serbest', n);
  tool('iliski_kur').run({ kimden: 'Mehmet', iliski: 'sahibi', kime: 'Kırtasiye', kime_tur: 'isyeri' }, { store, trigger: 'olay' });
  tool('varlik_tani').run({ ad: 'Mehmet', bilgi: 'Salı kapalı' }, { store, trigger: 'sahip' });
  const k = tool('kim_bu').run({ ad: 'Mehmet' }, { store });
  assert.match(k, /sahibi → #\d+ Kırtasiye \(olaydan\)/);
  assert.match(k, /Salı kapalı \[bilgi/);
  assert.doesNotMatch(k, /Salı kapalı \(olaydan\)/);
  assert.match(tool('kim_bu').run({ ad: 'Yok' }, { store }), /yok/);
  tool('varlik_tani').run({ ad: 'Mehmet Bey' }, { store, trigger: 'sahip' });
  assert.match(tool('varlik_birlestir').run({ kalan: 'Mehmet', katilan: 'Mehmet Bey' }, { store }), /Birleşti/);
  assert.throws(() => tool('varlik_tani').run({ ad: 'X', kanal: 'faks', deger: '1' }, { store }), /Kanal/);
});

test('ilişki: dikkat katmanı tanınan göndericinin kartını görür; tanımayana talimat vermez', async () => {
  const { openDb: od } = await import('../src/core/db.js');
  const { Bus: B2 } = await import('../src/core/bus.js');
  const I = await import('../src/memory/iliski.js');
  const { triage } = await import('../src/mind/attention.js');
  const store = od(':memory:');
  const bus = new B2(store);
  I.tani(store, { ad: 'Zeynep', tur: 'kisi', kanal: 'whatsapp', deger: 'Zeynep', bilgi: 'Sevgilisi; birbirlerine sert şakalar yaparlar.' });
  const e1 = bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'WhatsApp — Zeynep: "seni döverim eşek"', data: { kimden: 'Zeynep' } });
  const e2 = bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'WhatsApp — +90555: "merhaba"', data: { kimden: '+90555' } });
  let goren = '';
  const llm = { async chat({ messages }) { goren = messages[0].content; return { content: '[]' }; } };
  await triage({ llm, store, events: [store.event(e1.id), store.event(e2.id)] });
  assert.match(goren, /Zeynep[\s\S]*Sevgilisi; birbirlerine sert şakalar yaparlar/);
  assert.doesNotMatch(goren, /Tanımadığın göndericiler/);
});

test('ilişki: kişi türleri (kişi, ajan) ayrı sayılır; otomatik e-posta göndericisi "tanı" listesine girmez', async () => {
  const { openDb: od } = await import('../src/core/db.js');
  const I = await import('../src/memory/iliski.js');
  const store = od(':memory:');
  I.tani(store, { ad: 'FOX Scooter', tur: 'kurum' });
  I.tani(store, { ad: 'Ayşe', tur: 'kisi' });
  I.tani(store, { ad: 'Kaan\'ın asistanı Nova', tur: 'ajan' });
  assert.equal(I.sayi(store), 2, 'kurum sayılmaz');
  assert.ok(I.TURLER.includes('ajan'));
  const ev = (kimden) => ({ source: 'eposta', kind: 'yeni_posta', text: 'x', data: { kimden } });
  const t = I.baglamMetni(store, { olaylar: [ev('FOX <noreply@fox.com.tr>'), ev('Enpara <bildirim@enpara.com>'), ev('Mehmet Hoca <mehmet@okul.edu.tr>')] });
  assert.match(t, /Tanımadığın göndericiler: Mehmet Hoca/);
  assert.doesNotMatch(t, /noreply|bildirim@/);
  assert.match(t, /Şirket, hizmet ya da otomatik gönderici kişi değildir/);
});

import { BILGI_EN_COK } from '../src/memory/iliski.js';

test('ilişki kısa kalır: bilgi en çok 160 harf; bağlama giden kartlar ~1.500 harf bütçesinde', async () => {
  const { openDb } = await import('../src/core/db.js');
  const il = await import('../src/memory/iliski.js');
  const s = openDb(':memory:');
  const v = il.tani(s, { ad: 'Ayşe', tur: 'kisi', bilgi: 'x'.repeat(500) });
  assert.ok(il.liste(s).find((x) => x.id === v.id).bilgiler[0].bilgi.length <= BILGI_EN_COK);
  const adlar = ['Ali', 'Veli', 'Can', 'Ece', 'Nur', 'Ada'];
  for (const ad of adlar) for (let i = 0; i < 6; i++) il.tani(s, { ad, tur: 'kisi', bilgi: `${ad} hakkında uzunca bir bilgi cümlesi numara ${i} ${'y'.repeat(120)}` });
  const m = il.baglamMetni(s, { metin: adlar.join(' ') });
  assert.ok(m.length < 2000, `bağlam metni ${m.length} harf`);
});

test('ilişki bilgisi sınırda yarım kelimede ya da virgülde kesilmez', async () => {
  const { cumleKirp } = await import('../src/memory/iliski.js');
  const uzun = "Efe'nin samimi arkadaşlarından; WhatsApp'ta birebir yazışıyorlar, tonu rahat ve şakacı. 22.11.2026 gecesi Efe'nin Jarvis benzeri kişisel asistan projesini anlattığı, uzun bir konuşma oldu ve Emre çok beğendi.";
  const k = cumleKirp(uzun);
  assert.ok(k.length <= BILGI_EN_COK);
  assert.equal(k, "Efe'nin samimi arkadaşlarından; WhatsApp'ta birebir yazışıyorlar, tonu rahat ve şakacı.");
  const tek = cumleKirp(`${'kelime '.repeat(40)}son`);
  assert.ok(tek.endsWith('kelime…') && tek.length <= BILGI_EN_COK);
  assert.equal(cumleKirp('kısa bilgi'), 'kısa bilgi');
});

// Persona 17 (2026-12-24 koşusu): koşunun ilişki kayıtlarında görülen hatalar
const kur17 = () => { const store = openDb(':memory:'); store.set('kimlik', { ad: 'Vera', sahip: { ad: 'Ada' } }); return store; };
const sahibeBag = (store, id) => I.liste(store).find((v) => v.id === id).baglar.filter((g) => g.a === id && g.b_tur === 'sahip').map((g) => g.tur);

test('ilişki: sahibin annesi hangi biçimde söylenirse söylensin sahibine bağlanır; başkasının annesi bağlanmaz', () => {
  for (const kurucu of [
    (s) => I.bagla(s, { a: 'annesi', tur: 'annesi', b: 'sahibim' }).a,
    (s) => I.bagla(s, { a: 'Kemal', tur: 'yaşıyor (birlikte)', b: "Ada'nın annesi" }).b,
    (s) => I.tani(s, { ad: 'Annem', kaynak: 'olay:whatsapp' }),
  ]) {
    const store = kur17();
    const v = kurucu(store);
    assert.equal(I.getir(store, v.id).ad, 'Annem');
    assert.deepEqual(sahibeBag(store, v.id), ['annesi']);
  }
  const store = kur17();
  const annem = I.tani(store, { ad: 'Annem' });
  const z = I.tani(store, { ad: "Zeynep'in annesi" });
  assert.notEqual(z.id, annem.id);
  assert.deepEqual(sahibeBag(store, z.id), []);
  assert.throws(() => I.bagla(store, { a: 'annesi', tur: 'annesi', b: 'Zeynep' }), /kimin/);
  // Adıyla kayıtlı baba "Babam" takma adını alınca ikinci bağ açılmaz
  const k = I.bagla(store, { a: 'Kemal', tur: 'babası', b: 'sahibim' }).a;
  I.tani(store, { ad: 'Kemal', takma: 'Babam' });
  assert.deepEqual(sahibeBag(store, k.id), ['babası']);
});

test('ilişki: müşteri etiketli ajansa sahibi "müşterisi" diye bağlanırsa yön düzelir; etiketsizse dokunulmaz', () => {
  const store = kur17();
  I.tani(store, { ad: 'Kuzey Ajans', tur: 'isyeri', etiketler: 'müşteri, ajans' });
  const r = I.bagla(store, { a: 'sahibim', tur: 'müşterisi', b: 'Kuzey Ajans' });
  assert.equal(r.a.ad, 'Kuzey Ajans');
  assert.equal(r.b.tur, 'sahip');
  // Etiket sonradan gelirse de düzelir
  const m = I.bagla(store, { a: 'sahibim', tur: 'müşterisi', b: 'Mavi Kafe', bTur: 'isyeri' }).b;
  assert.deepEqual(sahibeBag(store, m.id), []);
  I.tani(store, { ad: 'Mavi Kafe', etiketler: 'müşteri' });
  assert.deepEqual(sahibeBag(store, m.id), ['müşterisi']);
  const b = I.bagla(store, { a: 'sahibim', tur: 'müşterisi', b: 'Örnek Banka', bTur: 'kurum' });
  assert.equal(b.a.tur, 'sahip');
});

test('ilişki: parantezli WhatsApp adı kendisiyle eşleşir, ikinci kez eklenmez, başka parantezle karışmaz', () => {
  const store = kur17();
  for (let i = 0; i < 3; i++) I.tani(store, { ad: 'Bora', kanal: 'whatsapp', deger: 'Bora (Kuzey)' });
  const v = I.bul(store, 'Bora')[0];
  assert.equal(v.kimlikler.length, 1);
  assert.equal(I.olayinVarliklari(store, { source: 'whatsapp', data: { kimden: 'Bora (Kuzey)' } })[0]?.v.id, v.id);
  assert.equal(I.olayinVarliklari(store, { source: 'whatsapp', data: { kimden: 'Bora (Güney)' } }).length, 0);
});

test('ilişki: sahibi tanıtınca "kimliği doğrulanmadı" düşer, satırdaki başka bilgi kalır', () => {
  const store = kur17();
  const v = I.tani(store, { ad: 'Zeynep', bilgi: "Discord'dan yazdı, kendini kanka olarak tanıtıyor; kimliği henüz doğrulanmadı.", kaynak: 'olay:olay' });
  I.bilgiEkle(store, v.id, 'Moda\'da oturuyor; kimliği doğrulanmadı.', 'olay:olay');
  I.tani(store, { ad: 'Zeynep', bilgi: 'Vera\'yı biliyor', kaynak: 'olay:olay' });
  assert.match(I.kart(store, v.id), /doğrulanmadı/, 'olay kendi kendini doğrulayamaz');
  I.bagla(store, { a: 'Zeynep', tur: 'en yakın arkadaşı', b: 'sahibim' });
  const k = I.kart(store, v.id);
  assert.doesNotMatch(k, /doğrulanmadı|tanıtıyor/);
  assert.match(k, /Moda'da oturuyor/);
});

test('ilişki: aynı bilgi iki kez yazılmaz; olumsuzluk ve zaman farkı ayrı bilgidir; olay sahibin sözünü değiştirmez', () => {
  const store = kur17();
  const v = I.tani(store, { ad: 'Kemal' });
  const l = () => I.liste(store).find((x) => x.id === v.id).bilgiler.map((b) => b.bilgi);
  I.bilgiEkle(store, v.id, "Şeker hastası, Bursa'da yaşıyor");
  I.bilgiEkle(store, v.id, "Şeker hastası, Bursa'da yaşıyor.");
  I.bilgiEkle(store, v.id, "Emekli; şeker hastası, Bursa'da yaşıyor.");
  assert.deepEqual(l(), ["Emekli; şeker hastası, Bursa'da yaşıyor."]);
  I.bilgiEkle(store, v.id, "Emekli değil; şeker hastası, Bursa'da yaşıyor.");
  assert.equal(l().length, 2);
  I.bilgiEkle(store, v.id, "Emekli; şeker hastası, Bursa'da yaşıyor, 7.500 TL istiyor.", 'olay:whatsapp');
  assert.equal(l().length, 3);
});

test('ilişki: Discord misafiri yalnız kullanıcı adıyla tanınır; aynı görünen adı taşıyan tanınmaz', () => {
  const store = kur17();
  const v = I.tani(store, { ad: 'Zeynep', kanal: 'discord', deger: '@zeyno.k' });
  const ev = (kullanici) => ({ source: 'misafir', kind: 'not', data: { anahtar: 'discord:1', kanal: 'discord', kullanici, kimden: 'Zeynep' } });
  assert.equal(I.olayinVarliklari(store, ev('zeyno.k'))[0]?.v.id, v.id);
  assert.equal(I.olayinVarliklari(store, ev('zeynep_yedek')).length, 0);
  assert.match(I.baglamMetni(store, { olaylar: [ev('zeyno.k')] }), /Discord kimliğinden tanıdın/);
});

test('ilişki: parantezli bağ türü aynı bağı ikinci kez açmaz; "babası" takma ad olmaz', () => {
  const store = kur17();
  const r = I.bagla(store, { a: 'Bora', tur: 'müşterisi', b: 'sahibim' });
  const r2 = I.bagla(store, { a: 'Bora', tur: 'müşterisi (Kuzey Ajans)', b: 'sahibim', kaynak: 'olay:icsel' });
  assert.equal(r2.id, r.id);
  assert.match(I.kart(store, r.a.id), /müşterisi → #\d+ Ada \(Kuzey Ajans\)/);
  assert.deepEqual(I.tani(store, { ad: 'Kemal', takma: 'Babam, babası' }).adlar, ['Babam']);
});
