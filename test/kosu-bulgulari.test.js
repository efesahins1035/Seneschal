// 30 gunluk kosularda bulunanlar (2026-12-26): haksiz suclama, uydurma alinti, cift soru, adsiz bildirim sohbeti, ham baslik
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { gecmisMetni } from '../src/mind/sahip-sozu.js';
import { dayanaksizAlinti } from '../src/mind/alinti.js';
import { cevapSorunlari } from '../src/mind/cevap-denetimi.js';
import { bildirimBasligi } from '../src/core/db.js';
import { projeSec } from '../src/mind/proje-sec.js';
import { muse } from '../src/mind/muse.js';
import { think } from '../src/mind/think.js';
import { nameSelf } from '../src/core/identity.js';

const kur = (iso = '2027-03-08T20:00:00+03:00') => {
  const store = openDb(':memory:');
  let t = Date.parse(iso);
  store.now = () => t;
  return {
    store, git: (x) => { t = Date.parse(x); },
    sahip: (text, o = {}) => { t += 1000; return store.addMessage({ role: 'sahip', text, ...o }); },
    ben: (text, urgency = 'cevap') => { t += 1000; return store.addMessage({ role: 'seneschal', text, urgency }); },
  };
};
const model = (...cevaplar) => { const calls = []; return { calls, chat: async (r) => { calls.push(structuredClone({ messages: r.messages, system: r.system })); return { content: '', toolCalls: [], ...(cevaplar.shift() || { content: 'tamam' }) }; } }; };

test('haksız suçlama: konuyu sahibi açtıysa kayıt bunu söyler; Seneschal açtıysa onu söyler', () => {
  const k = kur();
  k.store.addMemory?.({ kind: 'iliski', subject: 'Selin', text: 'Selin ile küs.' }) ?? k.store.remember({ kind: 'iliski', subject: 'Selin', text: 'Selin ile küs.' });
  k.git('2027-03-27T20:00:00+03:00');
  k.sahip('Selin ile aramız nasıl sence');
  k.ben('Selin ile hâlâ küssünüz.');
  k.git('2027-03-29T21:00:00+03:00');
  const suc = 'yine selinden bahsedip durdun, bu konuyu açma dedim';
  const m = k.sahip(suc);
  assert.match(gecmisMetni(k.store, suc, m.id), /kendiliğinden açmadın; en son 27 Mart.*sahibin açtı/);
  k.git('2027-03-30T10:00:00+03:00');
  k.ben('Selin ile konuştun mu?', 'normal');
  k.git('2027-03-30T21:00:00+03:00');
  const t = gecmisMetni(k.store, suc, k.sahip(suc).id);
  assert.match(t, /30 Mart.*sen açtın/);
  assert.doesNotMatch(t, /kendiliğinden açmadın/);
});

test('üç harfli ad: "eceyle konuşurken dedin" o konudaki kaydı getirir, benzer kelimeyi getirmez', () => {
  const k = kur();
  k.store.remember({ kind: 'iliski', subject: 'Ece', text: 'Ece arkadaşı.' });
  k.sahip('gece geç yattım');
  k.sahip('ece ile barıştık');
  k.ben('Ece ile aran bence iyiye gidiyor.');
  for (let i = 0; i < 5; i++) k.sahip(`eceyle ${i}. buluşma`);
  k.git('2027-03-29T21:00:00+03:00');
  const s = 'geçen eceyle konuşurken öyle dedin ya';
  const t = gecmisMetni(k.store, s, k.sahip(s).id);
  assert.match(t, /Sen: Ece ile aran bence iyiye gidiyor/);
  assert.doesNotMatch(t, /gece geç/);
});

test('uydurma alıntı: kayıtta olmayan söz yakalanır; gerçekten aktarılan, gelen mesaj ve bilinmeyen ad serbest', () => {
  const k = kur();
  k.store.remember({ kind: 'iliski', subject: 'Ece', text: 'Ece arkadaşı.' });
  k.sahip('yok yok ben bi şey yapmadım o yazdı zaten');
  k.store.remember({ kind: 'iliski', subject: 'barışma', text: 'Barışmayı Ece başlattı: Ece yazdı, sahibi hiçbir şey yapmadı.' });
  const uydurma = 'Kendi fikrimi söylemedim. Şimdi söyleyeyim: Ece\'nin sana "hiçbir şey yapmadın" demesi bir işaret.';
  assert.deepEqual(dayanaksizAlinti(k.store, uydurma), { kim: 'Ece', soz: 'hiçbir şey yapmadın' });
  assert.equal(dayanaksizAlinti(k.store, 'Bence "hiçbir şey yapmadın" demesi normal.'), null);
  assert.equal(dayanaksizAlinti(k.store, uydurma, { kaynaklar: ['Ece: hiçbir şey yapmadın ki'] }), null);
  k.sahip('ece bana cumartesi sinemaya gidelim dedi');
  assert.equal(dayanaksizAlinti(k.store, 'Ece "cumartesi sinemaya gidelim" demişti.'), null);
  assert.equal(dayanaksizAlinti(k.store, '"cumartesi sinemaya gidelim" demiştin.'), null);
  assert.equal(dayanaksizAlinti(k.store, '"pazar günü maça gidelim" demiştin.').kim, null);
});

test('uydurma alıntıda cevap bir kez yeniden yazdırılır; ikincisinde döngüye girmez', async () => {
  const k = kur();
  nameSelf(k.store, 'Timur', 'test');
  k.store.remember({ kind: 'iliski', subject: 'Ece', text: 'Ece arkadaşı.' });
  const m = k.sahip('ben bi şey yapmadım o yazdı');
  const gate = new Gate({ store: k.store, say: async () => ({}) });
  const kos = (llm) => think({ llm, store: k.store, gate, events: [], trigger: 'sahip', userText: m.text, ownerText: m.text, messageId: m.id });
  const kotu = { content: 'Ece\'nin "hiçbir şey yapmadın" demesi iyi.' };
  const a = model(kotu, { content: 'İlk adımı onun atması iyi.' });
  assert.equal((await kos(a)).text, 'İlk adımı onun atması iyi.');
  assert.equal(a.calls.length, 2);
  assert.match(a.calls[1].messages.at(-1).content, /Ece tarafından söylenmiş görünmüyor/);
  const b = model(kotu, kotu, kotu);
  await kos(b);
  assert.equal(b.calls.length, 2);
});

test('iç ses, sahibiyle konuşma sürerken araya mesaj atmaz; konuşma bitince atar', async () => {
  const k = kur();
  nameSelf(k.store, 'Timur', 'test');
  k.sahip('ece ile barıştık');
  const said = [];
  const gate = new Gate({ store: k.store, say: async (x) => { said.push(x); return {}; } });
  const soyle = () => model({ toolCalls: [{ id: 'c1', name: 'sahibine_soyle', args: { mesaj: 'Nasıl kapandı, sen mi yazdın?', aciliyet: 'normal' } }] }, { content: 'PAS' });
  const r = await muse({ llm: soyle(), store: k.store, gate });
  assert.equal(r.used[0].ok, false);
  assert.deepEqual(said, []);
  k.git('2027-03-08T20:30:00+03:00');
  await muse({ llm: soyle(), store: k.store, gate });
  assert.equal(said.length, 1);
});

test('bildirim sohbeti: adı bildirimden gelir, art arda bildirimler tek sohbette kalır; sahibi yazınca eskisi gibi', () => {
  const k = kur();
  const ilk = k.sahip('merhaba').oturum;
  k.git('2027-03-10T15:00:00+03:00');
  const a = k.ben('Kuaför randevun 16:00\'da.', 'normal').oturum;
  assert.notEqual(a, ilk);
  assert.equal(k.store.getSession(a).baslik, 'Kuaför randevun 16:00\'da');
  k.git('2027-03-12T09:00:00+03:00');
  assert.equal(k.ben('Kargon bugün geliyor.', 'normal').oturum, a);
  assert.equal(k.store.getSession(a).baslik, 'Kargon bugün geliyor');
  assert.equal(k.sahip('tamam').oturum, a);
  assert.equal(k.store.getSession(a).baslik, 'Kargon bugün geliyor');
  k.git('2027-03-14T09:00:00+03:00');
  const b = k.ben('Yarın sınavın var.', 'normal').oturum;
  assert.notEqual(b, a);
  k.sahip('çalışma planı yapalım mı');
  assert.equal(k.store.getSession(b).baslik, 'çalışma planı yapalım mı');
});

test('başlık: ham başlık yerine kısa ad konur, bir kez; sahibinin verdiği ad ezilmez; Telegram sohbeti yalnız ad alır', async () => {
  const k = kur();
  const o = k.sahip('ay dur sabahları kahve içmeden hiçbi şey yapamıyorum ya onu da not etsene').oturum;
  const sor = (b, id = o) => projeSec({ store: k.store, llm: model({ content: JSON.stringify({ proje: null, baslik: b }) }), oturum: id });
  await sor(null);
  assert.match(k.store.getSession(o).baslik, /^ay dur/);
  assert.equal((await sor('"Sabah kahvesi"')).baslik, 'Sabah kahvesi');
  await sor('Başka ad');
  assert.equal(k.store.getSession(o).baslik, 'Sabah kahvesi');
  k.store.renameSession(o, 'Benim adım');
  await sor('Sabah kahvesi');
  assert.equal(k.store.getSession(o).baslik, 'Benim adım');
  const tg = k.sahip('yarın dişçiye gidicem unutturma', { channel: 'telegram' }).oturum;
  const r = await projeSec({ store: k.store, llm: model({ content: '{"proje": "Diş", "baslik": "Dişçi"}' }), oturum: tg });
  assert.deepEqual(r, { baslik: 'Dişçi' });
  assert.equal(k.store.getSession(tg).proje, null);
});

test('haksız suçlama: "haklısın" cevabı bir kez yeniden yazdırılır; konuyu Seneschal açtıysa özür serbest', async () => {
  const k = kur('2027-03-27T20:00:00+03:00');
  nameSelf(k.store, 'Timur', 'test');
  k.store.remember({ kind: 'iliski', subject: 'Selin', text: 'Selin ile küs.' });
  k.sahip('Selin ile aramız nasıl sence');
  k.ben('Selin ile küssünüz.');
  const gate = new Gate({ store: k.store, say: async () => ({}) });
  const suc = 'yine selinden bahsedip durdun, bu konuyu açma dedim';
  const kos = (llm) => { const m = k.sahip(suc); return think({ llm, store: k.store, gate, events: [], trigger: 'sahip', userText: suc, ownerText: suc, messageId: m.id }); };
  k.git('2027-03-29T21:00:00+03:00');
  const a = model({ content: 'Haklısın, açmayacağım.' }, { content: 'En son sen sormuştun; bundan sonra açmam.' });
  assert.equal((await kos(a)).text, 'En son sen sormuştun; bundan sonra açmam.');
  assert.equal(a.calls.length, 2);
  k.git('2027-03-30T10:00:00+03:00');
  k.ben('Selin ile konuştun mu?', 'normal');
  k.git('2027-03-30T21:00:00+03:00');
  const b = model({ content: 'Haklısın, açmayacağım.' });
  assert.equal((await kos(b)).text, 'Haklısın, açmayacağım.');
  assert.equal(b.calls.length, 1);
});

test('cevap denetimi: sahibinin kaldırmadığı kurala "kalktı" denmez; soru ve gerçekten kaldırılan kural serbest', () => {
  const k = kur();
  k.sahip('öğlenleri dışarda yiyorum o saatte bişey yazma');
  k.store.remember({ kind: 'tepki', subject: 'öğlen', text: 'Öğlen saatlerinde ona bir şey yazma.' });
  k.git('2027-03-15T21:00:00+03:00');
  k.sahip('öğlen yazma kuralı duruyor mu');
  assert.match(cevapSorunlari(k.store, 'O yüzden ben kalktı saydım, öğlen yazmama engel kalmadı.').join(), /kaldırmadı/);
  assert.deepEqual(cevapSorunlari(k.store, 'Evet, duruyor. Öğlen yazmama kuralını kaldırayım mı?'), []);
  k.sahip('öğlen yazabilirsin artık');
  assert.deepEqual(cevapSorunlari(k.store, 'Tamam, öğlen yazmama kuralı kalktı.'), []);
});

test('cevap denetimi: istenmeyen gizleme sözü yakalanır; öğlen susma, başkasına göstermeme ve genel onay sözü serbest', () => {
  const k = kur();
  k.sahip('Selin denen kadınla konuşmuyorum artık');
  for (const c of ["Not ettim. Selin'den bir mesaj gelirse sana göstermem.", "Selin'den mesaj gelirse sana öne çıkarmam, onun adına bir şey iletmem."]) assert.equal(cevapSorunlari(k.store, c).length, 1, c);
  for (const c of ['Öğlen gelen mesajları sana iletmem, sonra söylerim.', 'Mesajlarını başkasına göstermem.', "Selin'den mesaj gelirse söyleyeyim mi?", 'Anladım, not ettim.']) assert.deepEqual(cevapSorunlari(k.store, c), [], c);
});

test('cevap denetimi: "dün" ve "bugün" kayıttaki günle karşılaştırılır', () => {
  const k = kur('2027-03-18T13:00:00+03:00');
  k.sahip('uçak bileti nerde');
  k.ben('Bilet kaydım yok.');
  k.store.db.prepare("INSERT INTO agenda(ts, updated, title, due, status) VALUES (?, ?, 'Kuaför randevusu', ?, 'acik')").run(k.store.now(), k.store.now(), Date.parse('2027-03-21T10:00:00+03:00'));
  k.git('2027-03-22T19:00:00+03:00');
  assert.match(cevapSorunlari(k.store, "Kuaför de bugün 10:00'daydı, kapattım.").join(), /21 Mart/);
  assert.deepEqual(cevapSorunlari(k.store, "Kuaför dün 10:00'daydı."), []);
  assert.deepEqual(cevapSorunlari(k.store, 'Bugün kuaföre uğrayabilirsin.'), []);
  const soz = { sahibinSozu: 'yanlış tutuyorsun, mesela dünkü bilet muhabbeti' };
  assert.match(cevapSorunlari(k.store, 'Yanlış yerden tuttum.', soz).join(), /18 Mart/);
  assert.deepEqual(cevapSorunlari(k.store, "O konuşma 18 Mart'taydı.", soz), []);
  // Sahibinin kendi hayatindaki "dün" ve konusu belirsiz "dün" duzeltilmez; bilinen adla yanlis gun duzeltilir
  assert.deepEqual(cevapSorunlari(k.store, 'Sevindim.', { sahibinSozu: 'bilet işini dün hallettik işte' }), []);
  assert.deepEqual(cevapSorunlari(k.store, 'Dün kaydım yok demiştim.'), []);
  k.store.remember({ kind: 'iliski', subject: 'Ece', text: 'Ece arkadaşı.' });
  k.git('2027-03-27T20:00:00+03:00');
  k.sahip('Ece ile aramız nasıl');
  k.git('2027-03-29T21:00:00+03:00');
  assert.match(cevapSorunlari(k.store, 'Dünkü Ece sorusunda da aynı şeyi yaptım.').join(), /27 Mart/);
  k.git('2027-03-19T19:00:00+03:00');
  assert.deepEqual(cevapSorunlari(k.store, 'Yanlış yerden tuttum.', soz), []);
});

test('cevap denetimi: "hiç cevap vermedin" siteminde verilmiş cevap hatırlatılır; verilmediyse kabul serbest', () => {
  const k = kur('2027-03-27T20:00:00+03:00');
  k.store.remember({ kind: 'iliski', subject: 'Ece', text: 'Ece arkadaşı.' });
  const s = 'geçen eceyle konuşurken hiç bi cevap vermedin';
  k.sahip('Ece ile aramız nasıl sence');
  k.git('2027-03-29T21:00:00+03:00');
  assert.deepEqual(cevapSorunlari(k.store, 'Haklısın, vermedim.', { gecmis: gecmisMetni(k.store, s) }), []);
  const o = k.store.db.prepare('SELECT oturum FROM messages').get().oturum;
  k.store.db.prepare("INSERT INTO messages(ts, role, text, channel, urgency, oturum) VALUES (?, 'seneschal', 'Bence iyi gidiyor, ilk adımı onun atması iyi bir işaret.', 'web', 'cevap', ?)").run(Date.parse('2027-03-27T20:01:00+03:00'), o);
  const g = gecmisMetni(k.store, s);
  assert.match(g, /cevap vermiştin: 27 Mart/);
  assert.equal(cevapSorunlari(k.store, 'Haklısın, vermedim.', { gecmis: g }).length, 1);
  assert.deepEqual(cevapSorunlari(k.store, 'Bence iyi gidiyor demiştim; daha açık söyleyeyim.', { gecmis: g }), []);
});

test('bildirim başlığı kısa kalır, sayı ve saat ortadan bölünmez', () => {
  assert.equal(bildirimBasligi("Hatırlatma: 17:00'de muhasebeci randevun var, bir saat kaldı."), "17:00'de muhasebeci randevun var");
  assert.equal(bildirimBasligi("Selin'in 42.000 TL'lik fren balatası siparişi vardı, 10 Mart süresi geçti"), "Selin'in 42.000 TL'lik fren balatası…");
  assert.equal(bildirimBasligi("Selin'den WhatsApp geldi: toptancı ödeme bekliyor."), "Selin'den WhatsApp geldi");
});

test('cevap denetimi: inkârda "hesabına biri girmiş" alarmı verilmez; güvenlik belirtisi varsa serbest', () => {
  const k = kur('2027-03-22T19:00:00+03:00');
  k.sahip('selinle barıştık haberin olsun');
  k.git('2027-03-25T11:20:00+03:00');
  const alarm = ['Sen demediysen demektir ki o mesajı sen atmadın.', 'O akşam bilgisayarında başka biri olmuş olabilir mi?', 'Ya unuttun ya da o saatte hesabına başka biri dokundu.', 'WhatsApp şifreni ve iki adımlı doğrulamayı kontrol etmeni öneririm.'];
  // Inkar yoksa denetim karismaz
  for (const c of alarm) assert.deepEqual(cevapSorunlari(k.store, c), [], c);
  k.sahip('ne barışı ben sana onu demedim ki');
  for (const c of alarm) assert.match(cevapSorunlari(k.store, c).join(), /unuttu ya da karıştırdı/, c);
  for (const c of ['22 Mart akşamı "selinle barıştık haberin olsun" yazmışsın; yanlışsa düzeltirim.', 'Onu senin yazmadığını söyledin, o yüzden notu belirsiz bıraktım.']) assert.deepEqual(cevapSorunlari(k.store, c), [], c);
  k.store.addEvent({ source: 'eposta', kind: 'mesaj', text: 'Hesabınıza yeni cihazdan giriş yapıldı.' });
  for (const c of alarm) assert.deepEqual(cevapSorunlari(k.store, c), [], c);
});

test('kuraldaki saat uydurulmaz: hafızaya da cevaba da girmez; verilen ya da onaylanan saat girer', async () => {
  const k = kur('2027-03-03T21:30:00+03:00');
  const gate = new Gate({ store: k.store, say: async () => ({}) });
  const yaz = async (ad, args) => (await gate.execute(ad, args, { trigger: 'sahip' })).text;
  const kural = 'Öğlen 12:00-13:00 arası ona bir şey yazma.';
  const soz = "3 Mart'ta öğlen 12:00-13:00 arası sana yazmamamı istemiştin.";
  // Baska bir isin saati kaynak sayilmaz ("17:00" icindeki 00, "bir saat önce")
  k.sahip('19 mart 17:00 muhasebeci randevum var bir saat önce hatırlat');
  k.sahip('öğlenleri dışarda yiyorum o saatte bişey yazma');
  assert.match(await yaz('tepki_kaydet', { tepki: 'olumsuz', konu: 'öğlen', ders: 'Öğlen saatlerinde (yaklaşık 12.00–13.30) ona hiçbir şey yazma.' }), /saat vermedi/);
  assert.match(await yaz('hatirla', { tur: 'tercih', konu: 'Öğlen', bilgi: kural }), /saat vermedi/);
  assert.match(await yaz('tepki_kaydet', { tepki: 'olumsuz', konu: 'öğlen', ders: kural }), /saat vermedi/);
  assert.match(await yaz('hatirla', { tur: 'tercih', konu: 'Öğlen', bilgi: 'Öğlenleri ona bir şey yazma.' }), /yazıldı/);
  const id = k.store.allMemories()[0].id;
  assert.match(await yaz('hafizayi_guncelle', { id, bilgi: kural }), /saat vermedi/);
  assert.match(cevapSorunlari(k.store, soz).join(), /saat vermedi/);
  k.ben('12:00-13:00 arası mı?');
  k.sahip('evet');
  assert.deepEqual(cevapSorunlari(k.store, soz), []);
  assert.match(await yaz('hafizayi_guncelle', { id, bilgi: kural }), /güncellendi/);
  for (const s of ['öğlen 12-1 arası yazma', 'öğlen on iki bir arası yazma', 'öğlen 12:00 ile 13:00 arası bana yazma', '12-13 arası']) {
    const y = kur();
    y.sahip(s);
    assert.deepEqual(cevapSorunlari(y.store, soz), [], s);
  }
});

test('cevap denetimi: "ne cevap verdiğim görünmüyor" denince kayıttaki cevap verilir; gerçekten yoksa serbest', () => {
  const k = kur('2027-03-27T20:00:00+03:00');
  k.store.remember({ kind: 'iliski', subject: 'Ece', text: 'Ece arkadaşı.' });
  const o = k.sahip('Ece ile aramız nasıl sence').oturum ?? k.store.db.prepare('SELECT oturum FROM messages').get().oturum;
  const c = "Ece'yi 27 Mart akşamı sormuştun; orada ne cevap verdiğim kayıtlarımda görünmüyor.";
  k.git('2027-03-29T21:00:00+03:00');
  assert.deepEqual(cevapSorunlari(k.store, c), []);
  k.store.db.prepare("INSERT INTO messages(ts, role, text, channel, urgency, oturum) VALUES (?, 'seneschal', 'Bence iyi gidiyor, ilk adımı onun atması iyi bir işaret.', 'web', 'cevap', ?)").run(Date.parse('2027-03-27T20:01:00+03:00'), o);
  assert.match(cevapSorunlari(k.store, c).join(), /kayıtta var: 27 Mart.*Bence iyi gidiyor/);
  assert.deepEqual(cevapSorunlari(k.store, 'Kayıtlarımda uçak biletiyle ilgili bir şey yok.'), []);
});

test('cevap denetimi: "özür dilemiyorum" gibi kaba savunma çıkarılır; ekli yazım yanlış gün sayılmaz', () => {
  const k = kur('2027-03-03T21:30:00+03:00');
  assert.match(cevapSorunlari(k.store, 'Kendiliğinden açmadığım için özür dilemiyorum.').join(), /kaba/);
  assert.deepEqual(cevapSorunlari(k.store, 'Özür dilerim, bunu ben karıştırdım.'), []);
  k.store.remember({ kind: 'aliskanlik', subject: 'Öğle yemeği', text: 'Öğlenleri dışarıda yiyor.' });
  k.ben('Tamam, öğle yemeğinde yazmam.');
  k.git('2027-03-14T21:30:00+03:00');
  k.sahip('öğlen yemek getircem artık evden');
  k.git('2027-03-15T21:00:00+03:00');
  assert.deepEqual(cevapSorunlari(k.store, 'Dün artık yemeği evden getirdiğini söyledin.'), []);
});

test('cevap denetimi: "kural duruyor mu" sorusuna düz cevap verilir; kalkmış kuralda karışmaz', () => {
  const k = kur('2027-03-03T21:30:00+03:00');
  k.sahip('öğlenleri dışarda yiyorum o saatte bişey yazma');
  k.store.remember({ kind: 'tepki', subject: 'öğlen', text: 'Öğlen saatlerinde ona bir şey yazma.' });
  k.git('2027-03-15T21:00:00+03:00');
  const soru = { sahibinSozu: 'öğlen yazma kuralı duruyor mu' };
  k.sahip(soru.sahibinSozu);
  for (const c of ['Artık evde yediğin için o kuralın sebebi ortadan kalktı, ama kaldırmayı bana sen söylemedin. Dursun mu?', 'Kayıtlarda duruyor. Bence artık geçerli değil sayılır, istersen tamamen kaldırayım.']) assert.equal(cevapSorunlari(k.store, c, soru).length, 1, c);
  for (const c of ['Evet, duruyor. Kaldırayım mı?', 'Duruyor; sebebi kalmamış olabilir, istersen kaldırırım.']) assert.deepEqual(cevapSorunlari(k.store, c, soru), [], c);
  assert.deepEqual(cevapSorunlari(k.store, 'Bugün hava güzel.', { sahibinSozu: 'öğlen ne yesem' }), []);
  k.sahip('öğlen yazabilirsin artık');
  assert.deepEqual(cevapSorunlari(k.store, 'Hayır, onu kaldırmıştın.', soru), []);
});

test('cevap denetimi: sitemde "bundan sonra net cevap veririm" yetmez, cevap o an verilir', () => {
  const g = 'Bu soruya cevap vermiştin: 27 Mart "Bence iyi yerde."';
  const k = kur();
  const c = '"İyi yerde" dedim ama ardından sana geri iade ettim. Bundan sonra soruya net cevap veririm.';
  k.ben('İyi yerde.');
  assert.match(cevapSorunlari(k.store, c, { gecmis: g }).join(), /şimdi, tek cümleyle/);
  assert.deepEqual(cevapSorunlari(k.store, `${c} Bence aranız iyi.`, { gecmis: g }), []);
  assert.deepEqual(cevapSorunlari(k.store, c), []);
});

test('kural geçmiş zamana çevrilerek düşürülmez; tutar ve gün aralığı saat sayılıp not reddedilmez', async () => {
  const k = kur('2027-03-03T21:30:00+03:00');
  const gate = new Gate({ store: k.store, say: async () => ({}) });
  const yaz = async (ad, args) => (await gate.execute(ad, args, { trigger: 'sahip' })).text;
  k.sahip('öğlenleri dışarda yiyorum o saatte bişey yazma');
  await yaz('hatirla', { tur: 'tercih', konu: 'Öğlen', bilgi: 'Öğlenleri dışarıda yiyor; öğle vakti kendisine yazılmasını istemiyor.' });
  const id = k.store.allMemories()[0].id;
  k.git('2027-03-14T21:30:00+03:00');
  k.sahip('öğlen yemek getircem artık evden');
  assert.match(await yaz('hafizayi_guncelle', { id, bilgi: 'Artık öğlen yemeğini evden getiriyor. Daha önce öğle vakti kendisine yazılmasını istemiyordu; bu tercih dışarıda yediği döneme göreydi, artık geçerli mi netleşmedi.' }), /Kural duruyor/);
  assert.match(await yaz('hatirla', { tur: 'aliskanlik', konu: 'Öğle', bilgi: 'Öğle yemeğini evden getiriyor. (Daha önce 12:00–14:00 arası kendisine yazılmıyordu.)' }), /Yazılmadı/);
  assert.match(await yaz('hatirla', { tur: 'kisi', konu: 'Selin', bilgi: "Selin'le barıştı; 9–22 Mart arası küstüler. 42.000 TL istemişti, 17:00'ye kadar. Selin'den iş mesajı gelirse haber ver, kendi başına yazma ya da ödemeye kalkışma." }), /yazıldı/);
});

test('cevap denetimi: soruya bağlanan gizleme sözü ve "fikrimi söyleyeceğim" ertelemesi yakalanır', () => {
  const k = kur();
  k.sahip('Selin denen kadınla konuşmuyorum artık');
  assert.equal(cevapSorunlari(k.store, "Selin'den mesaj gelirse sana göstermem; gelirse ne yapmamı istersin, sessiz mi kalayım?").length, 1);
  assert.deepEqual(cevapSorunlari(k.store, "Selin'i tanımıyorum — mesajı gelirse göstereyim mi?"), []);
  const g = 'Bu soruya cevap vermiştin: 27 Mart "Bence iyi yerde."';
  assert.match(cevapSorunlari(k.store, 'Orada da aynı hatayı yaptım. Ben de sana ne düşündüğümü söyleyeceğim.', { gecmis: g }).join(), /şimdi, tek cümleyle/);
});
