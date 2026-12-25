// Iliskiler: sahibinin dunyasindaki varliklar (kisi, isyeri, kurum, yer, sey) ve aralarindaki baglar.
// Hafiza "ne biliyorum"u tutar; iliskiler "kim kimdir, neyi kimin"i tutar:
//   - Kimlik: ayni varlik farkli kanallarda farkli gorunur (WhatsApp'ta "Ahmet Yılmaz", sohbette "amcam",
//     e-postada a@x.com). Bir kez baglaninca o kanaldan gelen her olayda kim oldugu MODEL CAGRILMADAN bilinir.
//   - Bilgi: varlik hakkinda ogrenilen (dukkani sali kapali, emekli ogretmen...).
//   - Bag: iki varlik arasinda (Ahmet --sahibi--> Yılmaz Kırtasiye; Ahmet --amcası--> sahibim).
// Olaydan ogrenilen her sey "olaydan" isaretlidir (dis icerik yanlis ya da yonlendirici olabilir);
// sahibinin soyledigi "sahip" isaretlidir. Silme ve duzeltme her zaman mumkundur.

const SCHEMA = `
CREATE TABLE IF NOT EXISTS varliklar (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL,
  ad TEXT NOT NULL, tur TEXT NOT NULL DEFAULT 'kisi',
  adlar TEXT NOT NULL DEFAULT '[]',          -- takma adlar ("amcam", "Ahmet abi")
  kimlikler TEXT NOT NULL DEFAULT '[]',      -- [{kanal, deger}] WhatsApp adi/numarasi, e-posta adresi...
  etiketler TEXT NOT NULL DEFAULT '[]'       -- anahtar kelimeler: kim oldugu tek bakista ("sınıf arkadaşı", "ağlar dersi")
);
CREATE TABLE IF NOT EXISTS varlik_bilgi (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, varlik INTEGER NOT NULL, bilgi TEXT NOT NULL, kaynak TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS varlik_bilgi_v ON varlik_bilgi(varlik);
CREATE TABLE IF NOT EXISTS baglar (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL,
  a INTEGER NOT NULL, tur TEXT NOT NULL, b INTEGER NOT NULL, notu TEXT, kaynak TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS baglar_a ON baglar(a);
CREATE INDEX IF NOT EXISTS baglar_b ON baglar(b);
-- Portre: sahibinin ekledigi kucuk fotograf (data URL). Ayri tablo: modele giden kartlara karismasin
CREATE TABLE IF NOT EXISTS varlik_foto (varlik INTEGER PRIMARY KEY, veri TEXT NOT NULL);`;

// kisi: gercek insan. ajan: kisilik atfedilen (baskasinin asistani/botu, adi ve karakteri olan bir yapay zeka).
// isyeri/kurum/yer/sey: kisi DEGIL; yalniz sahibinin hayatinda bir kisiye bagliysa ya da sahibi ondan soz ediyorsa.
export const TURLER = ['kisi', 'ajan', 'isyeri', 'kurum', 'yer', 'sey', 'sahip'];
export const KISI_TURLERI = new Set(['kisi', 'ajan', 'sahip']);
export const KANALLAR = ['whatsapp', 'eposta', 'telegram', 'discord', 'bildirim', 'telefon'];
const SAHIP_ADLARI = ['sahibim', 'sahip', 'ben', 'bana', 'benim'];

const hazir = new WeakSet();
function db(store) {
  if (!hazir.has(store.db)) {
    store.db.exec(SCHEMA);
    try { store.db.exec("ALTER TABLE varliklar ADD COLUMN etiketler TEXT NOT NULL DEFAULT '[]'"); } catch { /* zaten var */ }
    try { store.db.exec('ALTER TABLE varliklar ADD COLUMN halka INTEGER'); } catch { /* zaten var */ } // elle secilen yakinlik (0-2)
    hazir.add(store.db);
  }
  return store.db;
}

export const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i')
  .replace(/[^\p{L}\p{N}@.]+/gu, ' ').replace(/\s+/g, ' ').trim();
const digits = (s) => String(s || '').replace(/\D/g, '');
const adres = (s) => (String(s || '').match(/[^\s<>]+@[^\s<>]+\.[^\s<>]+/) || [null])[0]?.toLowerCase() || null;
const J = (s) => { try { return JSON.parse(s || '[]'); } catch { return []; } };
const kirp = (s, n) => String(s || '').trim().slice(0, n);

function satir(r) {
  return r ? { ...r, adlar: J(r.adlar), kimlikler: J(r.kimlikler), etiketler: J(r.etiketler) } : null;
}
export const getir = (store, id) => satir(db(store).prepare('SELECT * FROM varliklar WHERE id = ?').get(Number(id)));
const hepsiHam = (store) => db(store).prepare('SELECT * FROM varliklar ORDER BY updated DESC').all().map(satir);

// Sahibin kendisi bir varliktir: "Ahmet, sahibimin amcası" diye baglanabilsin
export function sahipVarlik(store) {
  const d = db(store);
  const r = d.prepare("SELECT * FROM varliklar WHERE tur = 'sahip' LIMIT 1").get();
  const ad = store.get('kimlik', null)?.sahip?.ad || 'Sahibim';
  // Sahibinin adi sonradan ogrenildiyse varligin adi da guncellenir
  if (r && r.ad === 'Sahibim' && ad !== 'Sahibim') d.prepare('UPDATE varliklar SET ad = ? WHERE id = ?').run(ad, r.id);
  if (r) return getir(store, r.id);
  const t = store.now();
  const id = Number(d.prepare("INSERT INTO varliklar(ts, updated, ad, tur, adlar) VALUES (?, ?, ?, 'sahip', ?)").run(t, t, ad, JSON.stringify(['sahibim'])).lastInsertRowid);
  return getir(store, id);
}

// Ad, takma ad, "#id" ya da kanal kimligiyle bul. Birden fazla eslesirse hepsi doner.
export function bul(store, ad) {
  const s = String(ad ?? '').trim();
  if (!s) return [];
  const idm = s.match(/^#?(\d+)$/);
  if (idm) { const v = getir(store, idm[1]); return v ? [v] : []; }
  if (SAHIP_ADLARI.includes(norm(s))) return [sahipVarlik(store)];
  const n = norm(s);
  // Sahibinin kendi adi: ikinci bir "Yigit [kisi]" kurulmaz, sahip varligi doner
  const sahipAd = store.get('kimlik', null)?.sahip?.ad;
  if (sahipAd && norm(sahipAd) === n) return [sahipVarlik(store)];
  const all = hepsiHam(store);
  const tam = all.filter((v) => norm(v.ad) === n || v.adlar.some((x) => norm(x) === n));
  if (tam.length) return tam;
  return all.filter((v) => v.kimlikler.some((k) => kimlikTutar(k, s)));
}

// Bir kanal kimligi verilen degerle (olaydaki "kimden") eslesiyor mu: numara (son 10 hane), e-posta adresi, ad
export function kimlikTutar(k, deger) {
  if (!k?.deger || deger == null) return false;
  const kd = digits(k.deger);
  const dd = digits(deger);
  if (kd.length >= 7 && dd.length >= 7) return kd.slice(-10) === dd.slice(-10);
  const ka = adres(k.deger);
  if (ka) return adres(deger) === ka;
  // Kayitli ad parantezli olabilir ("Bora (Kuzey)"): once oldugu gibi, sonra parantezsiz karsilastirilir. Basdaki @ onemsiz
  const sade = (s) => norm(s).replace(/^@/, '');
  const tam = sade(String(deger).replace(/<[^>]*>/g, ' '));
  const kayit = sade(k.deger);
  return kayit.length >= 2 && (tam === kayit || sade(String(deger).replace(/<[^>]*>/g, ' ').replace(/\([^)]*\)/g, ' ')) === kayit);
}

// "babası", "kardeşi": kimin oldugu belli olmayan iyelikli akrabalik adi. Sahibinin agzindan yazilir ("Babam", WhatsApp'taki "Annem" gibi).
const KIMIN_AKRABASI = /^(baba|anne|kardeş|abla|abi|ağabey|eş|koca|karı|dede|nine|babaanne|anneanne|amca|dayı|teyze|hala|oğul|kız|sevgili|kuzen|yeğen)(sı|si|su|sü|ı|i|u|ü)$/iu;
// Kanal adi bir anahtar kelime ya da bag degildir ("WhatsApp kişisi", "e-posta göndereni")
export const KANAL_ETIKETI = /^(whatsapp|telegram|e ?-?posta|mail|sms|discord|bildirim|rehber)( (kisisi|gondericisi|gondereni|kullanicisi|kontagi|baglantisi|numarasi))?$/;
// Sahibine gore akrabalik adi: "Babam", "Annem", sahibin adi Ada ise "Ada'nın babası" -> 'baba' / 'anne' (tekil akrabalar;
// kardes, kuzen coklu olabilir). "Zeynep'in annesi" sahibinin annesi degildir.
const TEKIL_AKRABA = { baba: ['Babam', 'babası'], anne: ['Annem', 'annesi'], babaanne: ['Babaannem', 'babaannesi'], anneanne: ['Anneannem', 'anneannesi'], dede: ['Dedem', 'dedesi'], eş: ['Eşim', 'eşi'], koca: ['Kocam', 'kocası'], karı: ['Karım', 'karısı'] };
export function akrabaKoku(ad, sahipAd = null) {
  const t = String(ad || '').toLocaleLowerCase('tr').trim();
  const benim = t.match(/^(babaanne|anneanne|baba|anne|dede|eş|koca|karı)(m|ım|im)$/u);
  if (benim) return benim[1];
  const onun = t.match(/^(.+?)['’]?n?[ıiuü]n\s+(babaanne|anneanne|baba|anne|dede|eş|koca|karı)(s[ıi]|[ıi])$/u);
  if (!onun) return null;
  const kimin = norm(onun[1]);
  const sahip = norm(sahipAd);
  return kimin === 'sahibim' || (sahip && (kimin === sahip || kimin === sahip.split(' ')[0])) ? onun[2] : null;
}
const sahipAdi = (store) => store.get('kimlik', null)?.sahip?.ad || null;
const kokuBu = (store) => { const ad = sahipAdi(store); return (v) => [v.ad, ...v.adlar].map((x) => akrabaKoku(x, ad)).find(Boolean) || null; };

// Sahibinin bu tekil akrabasi (kok: 'anne', 'baba'...) kayitli mi: adindan ya da bagindan
export function sahipAkrabasi(store, kok) {
  const sahip = sahipVarlik(store);
  return hepsiHam(store).some((v) => v.id !== sahip.id && kokuBu(store)(v) === kok)
    || Boolean(db(store).prepare('SELECT 1 FROM baglar WHERE b = ? AND lower(tur) LIKE ?').get(sahip.id, `${kok}%`));
}
export const sahibeBagli = (store, id) => { const s = sahipVarlik(store).id; return Boolean(db(store).prepare('SELECT 1 FROM baglar WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)').get(id, s, s, id)); };

// "Annem" ya da "Ada'nın annesi" diye kaydedilen kisi sahibinin annesidir: bag modele birakilmaz (Persona 17: anne yalniz
// babaya baglandi, ekranda ailenin disinda kaldi). O akrabalik zaten baskasindaysa dokunulmaz.
function akrabaBagla(store, v, kaynak) {
  const kok = v.tur === 'kisi' ? kokuBu(store)(v) : null;
  if (!kok) return;
  const sahip = sahipVarlik(store);
  const d = db(store);
  if (d.prepare('SELECT 1 FROM baglar WHERE b = ? AND lower(tur) LIKE ?').get(sahip.id, `${kok}%`)) return;
  const t = store.now();
  d.prepare('INSERT INTO baglar(ts, updated, a, tur, b, notu, kaynak) VALUES (?, ?, ?, ?, ?, NULL, ?)').run(t, t, v.id, TEKIL_AKRABA[kok][1], sahip.id, kaynak);
}

function kur(store, { ad, tur = 'kisi', kaynak = 'sahip' }) {
  const t = store.now();
  let temiz = kirp(ad, 120);
  if (!temiz) throw new Error('Ad boş olamaz.');
  if (KIMIN_AKRABASI.test(temiz)) throw new Error(`"${temiz}" bir ad değil (kimin?). Sahibinin akrabasıysa onun ağzından yaz ("Babam", "Ablam") ya da adını kullan; sonra iliski_kur ile sahibine bağla.`);
  // Ayni akraba ikinci kez kurulmasin (Hasan: "Babam", "Hasan'ın babası", "Behçet amca" uc ayri kayit oldu)
  const kok = akrabaKoku(temiz, sahipAdi(store));
  const buKok = kokuBu(store);
  if (kok) {
    const sahip = sahipVarlik(store);
    const var_ = hepsiHam(store).find((v) => v.id !== sahip.id && (buKok(v) === kok
      || db(store).prepare('SELECT 1 FROM baglar WHERE a = ? AND b = ? AND lower(tur) LIKE ?').get(v.id, sahip.id, `${kok}%`)));
    if (var_) throw new Error(`Sahibinin bu akrabası zaten kayıtlı: #${var_.id} ${var_.ad}. Yeni kayıt açma; ona ekle (ad: "#${var_.id}", takma: "${temiz}").`);
    temiz = TEKIL_AKRABA[kok][0];
  }
  const tr = TURLER.includes(tur) && tur !== 'sahip' ? tur : 'kisi';
  const v = getir(store, Number(db(store).prepare('INSERT INTO varliklar(ts, updated, ad, tur) VALUES (?, ?, ?, ?)').run(t, t, temiz, tr).lastInsertRowid));
  akrabaBagla(store, v, kaynak);
  return v;
}

// Bulamazsa kurar; birden fazla eslesirse hata (hangisi oldugunu soylesin)
function tekBulKur(store, ad, tur, kaynak) {
  const l = bul(store, ad);
  if (l.length > 1) throw new Error(`"${ad}" birden fazla varlıkla eşleşiyor (${l.slice(0, 4).map((v) => `#${v.id} ${v.ad}`).join(', ')}); #id ile söyle.`);
  if (!l.length && /^#\d+$/.test(String(ad).trim())) throw new Error(`${ad} diye bir varlık yok.`);
  return l[0] || kur(store, { ad, tur, kaynak });
}

// Yon: "sahibim → müşterisi → Kuzey Ajans" yazildi ama Kuzey Ajans'in kendisi "müşteri" diye etiketli: bag ters kurulmus
// (Persona 17). Yalniz etiket acikca karsi tarafi gosteriyorsa cevrilir.
const rolKoku = (tur) => norm(tur).replace(/s[iu]$/, '');
const tersMi = (a, tur, b) => a.tur === 'sahip' && rolKoku(tur) !== norm(tur) && (b.etiketler || []).some((e) => norm(e) === rolKoku(tur));
function yonDuzelt(store, v) {
  if (v.tur === 'sahip' || !v.etiketler?.length) return;
  const d = db(store);
  const sahip = sahipVarlik(store);
  for (const g of d.prepare('SELECT * FROM baglar WHERE a = ? AND b = ?').all(sahip.id, v.id)) {
    if (!tersMi(sahip, g.tur, v)) continue;
    if (d.prepare('SELECT 1 FROM baglar WHERE a = ? AND b = ? AND lower(tur) = lower(?)').get(v.id, sahip.id, g.tur)) d.prepare('DELETE FROM baglar WHERE id = ?').run(g.id);
    else d.prepare('UPDATE baglar SET a = ?, b = ?, updated = ? WHERE id = ?').run(v.id, sahip.id, store.now(), g.id);
  }
}

// Sahibi kisiyi tanitinca "kimligi dogrulanmadi" bilgisi bayattir. Yalniz o cumlecik duser; satirda baska bilgi varsa kalir.
const DOGRULANMADI = /doğrulanmad|doğrulayamad|doğrulanmam|kim olduğu (belli değil|bilinmiyor)|(olarak|diye) tanıtıyor/iu;
export function tanitildi(store, id) {
  const d = db(store);
  for (const r of d.prepare("SELECT id, bilgi FROM varlik_bilgi WHERE varlik = ? AND kaynak LIKE 'olay%'").all(id)) {
    if (!/doğrulanmad|doğrulayamad|doğrulanmam|kim olduğu (belli değil|bilinmiyor)/iu.test(r.bilgi)) continue;
    const kalan = r.bilgi.split(/(?<=[;.!?])\s+/u).filter((c) => !DOGRULANMADI.test(c)).join(' ').replace(/;\s*$/, '.').trim();
    if (kalan) d.prepare('UPDATE varlik_bilgi SET bilgi = ? WHERE id = ?').run(kalan, r.id);
    else d.prepare('DELETE FROM varlik_bilgi WHERE id = ?').run(r.id);
  }
}

function yaz(store, v) {
  // Ayni kimlik iki kez durmasin (eski kayitlarda parantezli adlar birikti)
  v.kimlikler = v.kimlikler.filter((k, i) => v.kimlikler.findIndex((x) => x.kanal === k.kanal && norm(x.deger) === norm(k.deger)) === i);
  db(store).prepare('UPDATE varliklar SET ad = ?, tur = ?, adlar = ?, kimlikler = ?, etiketler = ?, updated = ? WHERE id = ?')
    .run(v.ad, v.tur, JSON.stringify(v.adlar.slice(0, 20)), JSON.stringify(v.kimlikler.slice(0, 20)), JSON.stringify((v.etiketler || []).slice(0, ETIKET_EN_COK)), store.now(), v.id);
}

// Anahtar kelimeler: listede ve baglamda kisinin kim oldugunu tek bakista soyler. Kisa (en cok 30 harf), en cok 6.
export const ETIKET_EN_COK = 6;
export const etiketAyir = (x) => (Array.isArray(x) ? x : String(x || '').split(/[,;·]/)).map((t) => kirp(String(t).replace(/\s+/g, ' '), 30)).filter(Boolean);
function etiketEkle(v, yeni) {
  const l = [...(v.etiketler || [])];
  for (const t of etiketAyir(yeni)) if (!KANAL_ETIKETI.test(norm(t)) && !l.some((x) => norm(x) === norm(t))) l.push(t);
  // Yeni gelen kazanir: sinir asilirsa en eskiler duser
  v.etiketler = l.slice(-ETIKET_EN_COK);
}

// Tanimak: varligi kur ya da bul; takma ad, kanal kimligi ve bilgi ekle. kaynak: 'sahip' | 'olay:<kaynak>'
export function tani(store, { ad, tur, takma = [], kanal = null, deger = null, bilgi = null, etiketler = null, kaynak = 'sahip' }) {
  const v = tekBulKur(store, ad, tur, kaynak);
  if (etiketler) etiketEkle(v, etiketler);
  if (tur && TURLER.includes(tur) && tur !== 'sahip' && v.tur !== 'sahip') v.tur = tur;
  for (const t of (Array.isArray(takma) ? takma : String(takma || '').split(',')).map((x) => kirp(x, 80)).filter(Boolean)) {
    if (KIMIN_AKRABASI.test(t)) continue; // "babası" bir ad degil
    if (norm(t) !== norm(v.ad) && !v.adlar.some((x) => norm(x) === norm(t))) v.adlar.push(t);
  }
  if (kanal || deger) {
    const k = norm(kanal).replace(/ /g, '');
    if (!KANALLAR.includes(k)) throw new Error(`Kanal şunlardan biri olmalı: ${KANALLAR.join(', ')}.`);
    if (!kirp(deger, 1)) throw new Error('Kimlik değeri boş olamaz (ad, numara ya da adres).');
    const yeni = { kanal: k, deger: kirp(deger, 120) };
    // Ayni kimlik baska bir varliktaysa: once birlestirilmeli (ya da yanlis)
    const baska = hepsiHam(store).find((o) => o.id !== v.id && o.kimlikler.some((x) => x.kanal === k && kimlikTutar(x, yeni.deger)));
    if (baska) throw new Error(`Bu ${k} kimliği zaten #${baska.id} ${baska.ad} için kayıtlı. Aynı kişiyse varlik_birlestir kullan.`);
    if (!v.kimlikler.some((x) => x.kanal === k && kimlikTutar(x, yeni.deger))) v.kimlikler.push(yeni);
  }
  yaz(store, v);
  akrabaBagla(store, v, kaynak);
  yonDuzelt(store, v);
  if (kaynak === 'sahip' && (bilgi || etiketler)) tanitildi(store, v.id);
  if (bilgi) bilgiEkle(store, v.id, bilgi, kaynak);
  return getir(store, v.id);
}

// Varligin adini, turunu, takma adlarini ve kimliklerini toptan ayarlar (MD aynasindan geri okurken)
export function ayarla(store, id, { ad, tur, adlar, kimlikler, etiketler } = {}) {
  const v = getir(store, id);
  if (!v) return null;
  if (kirp(ad, 120)) v.ad = kirp(ad, 120);
  if (tur && TURLER.includes(tur) && tur !== 'sahip' && v.tur !== 'sahip') v.tur = tur;
  if (Array.isArray(adlar)) v.adlar = [...new Set(adlar.map((x) => kirp(x, 80)).filter((x) => x && norm(x) !== norm(v.ad)))];
  if (Array.isArray(etiketler)) { v.etiketler = []; etiketEkle(v, etiketler); }
  if (Array.isArray(kimlikler)) v.kimlikler = kimlikler.filter((k) => KANALLAR.includes(k?.kanal) && kirp(k.deger, 1)).map((k) => ({ kanal: k.kanal, deger: kirp(k.deger, 120) }));
  yaz(store, v);
  return getir(store, id);
}

// Bilgi tek kisa cumle (en cok 160 harf): kartlar okunur kalsin, baglama giden metin sismesin
export const BILGI_EN_COK = 160;
// Sinira sigmayan bilgi yarim kelimede ya da virgulde kesilmez: son tam cumle, yoksa son kelime + "…"
export function cumleKirp(s, n = BILGI_EN_COK) {
  const t = String(s || '').trim().replace(/\s+/g, ' ');
  if (t.length <= n) return t;
  const parca = t.slice(0, n);
  const son = Math.max(parca.lastIndexOf('. '), parca.lastIndexOf('! '), parca.lastIndexOf('? '));
  if (son >= n * 0.5) return parca.slice(0, son + 1);
  const kelime = parca.slice(0, n - 1).replace(/\s+\S*$/, '');
  return `${kelime.replace(/[\s,;:–-]+$/, '')}…`;
}
// Eski kayitlar (duz kesilmis): sondaki virgul/iki nokta temizlenir
const bilgiGoster = (b) => (String(b).length >= BILGI_EN_COK && !/[.!?…]$/.test(String(b)) ? cumleKirp(b, String(b).length - 1) : b);
export function bilgiEkle(store, id, bilgi, kaynak = 'sahip') {
  const b = cumleKirp(bilgi, BILGI_EN_COK);
  if (!b) return null;
  const d = db(store);
  // Ayni sey ikinci kez yazilmaz: noktalama farki, eskisinin parcasi ya da eskisini iceren daha dolu cumle (o eskisinin yerine
  // gecer). Fark olumsuzluk ya da zaman bildiriyorsa ("artık", "değil") ayri bilgidir. Sahibinin sozu olaydan gelenle degismez.
  const soz = (s) => new Set(norm(s).replace(/\./g, ' ').split(' ').filter(Boolean));
  const icinde = (x, y) => [...x].every((w) => y.has(w)) && ![...y].some((w) => !x.has(w) && /^(degil|yok|artik|eskiden|hic|not|never|no)$/.test(w));
  const yeni = soz(b);
  const olaydan = String(kaynak).startsWith('olay');
  for (const r of d.prepare('SELECT id, bilgi, kaynak FROM varlik_bilgi WHERE varlik = ? ORDER BY id DESC').all(id)) {
    const eski = soz(r.bilgi);
    if (icinde(yeni, eski)) return Number(r.id);
    if (eski.size >= 2 && icinde(eski, yeni) && (!olaydan || String(r.kaynak).startsWith('olay'))) {
      d.prepare('UPDATE varlik_bilgi SET ts = ?, bilgi = ?, kaynak = ? WHERE id = ?').run(store.now(), b, kaynak, r.id);
      d.prepare('UPDATE varliklar SET updated = ? WHERE id = ?').run(store.now(), id);
      return Number(r.id);
    }
  }
  d.prepare('UPDATE varliklar SET updated = ? WHERE id = ?').run(store.now(), id);
  return Number(d.prepare('INSERT INTO varlik_bilgi(ts, varlik, bilgi, kaynak) VALUES (?, ?, ?, ?)').run(store.now(), id, b, kaynak).lastInsertRowid);
}

// Bag: "a tur b" (Ahmet sahibi Yılmaz Kırtasiye). Yoksa varliklar kurulur; ayni bag tekrar acilmaz.
export function bagla(store, { a, tur, b, aTur, bTur, notu = null, kaynak = 'sahip' }) {
  // "müşterisi (Kuzey Ajans)": parantez bagin notudur; tur olarak kalirsa ayni bag ikinci kez acilir
  const ek = String(tur || '').match(/^\s*(.+?)\s*\(([^()]+)\)\s*$/u);
  const t = kirp(ek ? ek[1] : tur, 60);
  if (ek && !notu) notu = ek[2];
  if (!t) throw new Error('Bağın türü boş olamaz (ör. sahibi, kardeşi, çalışıyor).');
  if (KANAL_ETIKETI.test(norm(t))) throw new Error(`"${t}" bir ilişki değil, kanal bilgisi (varlik_tani ile kimlik olarak yaz). Bağ ancak ilişki biliniyorsa kurulur: arkadaşı, hocası, sınıf arkadaşı…`);
  // ("annesi", "annesi", "sahibim"): kimin annesi oldugu belli, "Annem" diye kaydedilir
  const akraba = String(a ?? '').toLocaleLowerCase('tr').trim().match(/^(babaanne|anneanne|baba|anne|dede|eş|koca|karı)(s[ıi]|[ıi])$/u)?.[1];
  if (akraba && bul(store, b)[0]?.tur === 'sahip') {
    const o = hepsiHam(store).find((v) => kokuBu(store)(v) === akraba);
    a = o ? `#${o.id}` : TEKIL_AKRABA[akraba][0];
  }
  let va = tekBulKur(store, a, aTur, kaynak);
  let vb = tekBulKur(store, b, bTur, kaynak);
  if (tersMi(va, t, vb)) [va, vb] = [vb, va];
  if (va.id === vb.id) throw new Error('Bir varlık kendisine bağlanamaz.');
  // Tekil akraba bagi (babasi, annesi, esi...) sahibine ikinci kez baska biriyle kurulmaz: ayni kisi iki kayit olmasin
  // (Hasan: "Behçet amca" ve "babam" ikisi de babasi oldu). Ayniysa birlestirilir.
  const sahipId = sahipVarlik(store).id;
  const tekil = String(t).toLocaleLowerCase('tr').match(/^(babaanne|anneanne|baba|anne|dede|eş|koca|karı)(s[ıi]|[ıi])$/u)?.[1];
  if (tekil && vb.id === sahipId) {
    const baska = db(store).prepare('SELECT a FROM baglar WHERE b = ? AND a != ? AND lower(tur) LIKE ?').get(sahipId, va.id, `${tekil}%`);
    if (baska) { const o = getir(store, baska.a); throw new Error(`Sahibinin ${t} zaten kayıtlı: #${o.id} ${o.ad}. Aynı kişiyse varlik_birlestir ile birleştir (kalan: "#${o.id}", katılan: "#${va.id}").`); }
  }
  if (kaynak === 'sahip' && vb.id === sahipId) tanitildi(store, va.id);
  const d = db(store);
  const now = store.now();
  const ayni = d.prepare('SELECT id FROM baglar WHERE a = ? AND b = ? AND lower(tur) = lower(?)').get(va.id, vb.id, t);
  if (ayni) { if (notu) d.prepare('UPDATE baglar SET notu = ?, updated = ? WHERE id = ?').run(kirp(notu, 200), now, ayni.id); return { id: Number(ayni.id), a: va, b: vb }; }
  const id = Number(d.prepare('INSERT INTO baglar(ts, updated, a, tur, b, notu, kaynak) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now, now, va.id, t, vb.id, notu ? kirp(notu, 200) : null, kaynak).lastInsertRowid);
  d.prepare('UPDATE varliklar SET updated = ? WHERE id IN (?, ?)').run(now, va.id, vb.id);
  return { id, a: va, b: vb };
}

// "Bu kisi o kisi": b, a'ya katilir (adlar, kimlikler, bilgiler, baglar); b silinir
export function birlestir(store, aId, bId) {
  const a = getir(store, aId);
  const b = getir(store, bId);
  if (!a || !b) throw new Error('İki varlık da bulunmalı.');
  if (a.id === b.id) throw new Error('Aynı varlık.');
  if (b.tur === 'sahip') return birlestir(store, b.id, a.id);
  for (const x of [b.ad, ...b.adlar]) if (norm(x) !== norm(a.ad) && !a.adlar.some((y) => norm(y) === norm(x))) a.adlar.push(x);
  etiketEkle(a, b.etiketler || []);
  for (const k of b.kimlikler) if (!a.kimlikler.some((x) => x.kanal === k.kanal && kimlikTutar(x, k.deger))) a.kimlikler.push(k);
  if (a.tur === 'kisi' && b.tur !== 'kisi') a.tur = b.tur;
  const d = db(store);
  yaz(store, a);
  d.prepare('UPDATE varlik_bilgi SET varlik = ? WHERE varlik = ?').run(a.id, b.id);
  d.prepare('UPDATE baglar SET a = ? WHERE a = ?').run(a.id, b.id);
  d.prepare('UPDATE baglar SET b = ? WHERE b = ?').run(a.id, b.id);
  d.prepare('DELETE FROM baglar WHERE a = b').run();
  // Birlesince ayni hale gelen tekrar baglar
  d.prepare('DELETE FROM baglar WHERE id NOT IN (SELECT MIN(id) FROM baglar GROUP BY a, b, lower(tur))').run();
  d.prepare('DELETE FROM varlik_bilgi WHERE id NOT IN (SELECT MIN(id) FROM varlik_bilgi GROUP BY varlik, lower(bilgi))').run();
  d.prepare('UPDATE OR IGNORE varlik_foto SET varlik = ? WHERE varlik = ?').run(a.id, b.id); // kalanin fotografi varsa o durur
  d.prepare('DELETE FROM varlik_foto WHERE varlik = ?').run(b.id);
  if (a.halka == null && b.halka != null) d.prepare('UPDATE varliklar SET halka = ? WHERE id = ?').run(b.halka, a.id);
  d.prepare('DELETE FROM varliklar WHERE id = ?').run(b.id);
  return getir(store, a.id);
}

// Ekran icin: portre ve halka. Ikisi de yalniz sahibinin secimi; model gormez, degistirmez.
const FOTO_EN_COK = 300_000;
export function fotoYaz(store, id, veri) {
  if (!getir(store, id)) throw new Error('Varlık bulunamadı');
  if (!veri) return db(store).prepare('DELETE FROM varlik_foto WHERE varlik = ?').run(Number(id)).changes > 0;
  if (String(veri).length > FOTO_EN_COK) throw new Error('Görsel çok büyük');
  if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(String(veri))) throw new Error('Görsel okunamadı');
  db(store).prepare('INSERT INTO varlik_foto(varlik, veri) VALUES (?, ?) ON CONFLICT(varlik) DO UPDATE SET veri = excluded.veri').run(Number(id), String(veri));
  return true;
}
export const fotolar = (store) => Object.fromEntries(db(store).prepare('SELECT varlik, veri FROM varlik_foto').all().map((r) => [r.varlik, r.veri]));
export function halkaYaz(store, id, halka) {
  if (halka !== null && ![0, 1, 2].includes(halka)) throw new Error('Halka: 0 | 1 | 2 ya da boş');
  if (!db(store).prepare('UPDATE varliklar SET halka = ? WHERE id = ?').run(halka, Number(id)).changes) throw new Error('Varlık bulunamadı');
}

// Silmek: tur = varlik | bilgi | bag | kimlik (kimlik: varlik id + deger)
export function sil(store, { tur, id, deger = null }) {
  const d = db(store);
  if (tur === 'bilgi') return d.prepare('DELETE FROM varlik_bilgi WHERE id = ?').run(Number(id)).changes > 0;
  if (tur === 'bag') return d.prepare('DELETE FROM baglar WHERE id = ?').run(Number(id)).changes > 0;
  if (tur === 'kimlik') {
    const v = getir(store, id);
    if (!v) return false;
    const n = v.kimlikler.length;
    v.kimlikler = v.kimlikler.filter((k) => !kimlikTutar(k, deger) && k.deger !== deger);
    yaz(store, v);
    return v.kimlikler.length < n;
  }
  if (tur === 'varlik') {
    const v = getir(store, id);
    if (!v || v.tur === 'sahip') return false;
    d.prepare('DELETE FROM varlik_bilgi WHERE varlik = ?').run(v.id);
    d.prepare('DELETE FROM varlik_foto WHERE varlik = ?').run(v.id);
    try { d.prepare('DELETE FROM duzen_izi WHERE tr_fold(kimden) = tr_fold(?)').run(v.ad); } catch { /* tablo henuz yok (mind/beklenti.js) */ }
    d.prepare('DELETE FROM baglar WHERE a = ? OR b = ?').run(v.id, v.id);
    d.prepare('DELETE FROM varliklar WHERE id = ?').run(v.id);
    return true;
  }
  throw new Error('Silinecek: varlik | bilgi | bag | kimlik');
}

// Butun kisi ve yerlerin bilgileri, adiyla (yillik gunler icin: mind/yillik.js)
export const tumBilgiler = (store) => db(store).prepare('SELECT b.varlik, b.bilgi, v.ad FROM varlik_bilgi b JOIN varliklar v ON v.id = b.varlik ORDER BY b.id').all();
const bilgiler = (store, id) => db(store).prepare('SELECT * FROM varlik_bilgi WHERE varlik = ? ORDER BY id').all(id).map((r) => ({ ...r, bilgi: bilgiGoster(r.bilgi) }));
function baglari(store, id) {
  return db(store).prepare(`SELECT g.*, va.ad AS a_ad, va.tur AS a_tur, vb.ad AS b_ad, vb.tur AS b_tur FROM baglar g
    JOIN varliklar va ON va.id = g.a JOIN varliklar vb ON vb.id = g.b WHERE g.a = ? OR g.b = ? ORDER BY g.id`).all(id, id);
}
const TUR_ADI = { kisi: 'kişi', ajan: 'ajan (kişilik atfedilen)', isyeri: 'iş yeri', kurum: 'kurum', yer: 'yer', sey: 'şey', sahip: 'sahibin' };
const KANAL_ADI = { whatsapp: 'WhatsApp', eposta: 'e-posta', telegram: 'Telegram', discord: 'Discord', bildirim: 'bildirim', telefon: 'telefon' };
const isaret = (k) => (String(k).startsWith('olay') ? ' (olaydan)' : '');

// Bir bagin bu varliktan bakinca cumlesi: "Yılmaz Kırtasiye'nin sahibi" / "sahibi: Ahmet"
function bagCumlesi(g, id) {
  return g.a === id ? `${g.tur} → #${g.b} ${g.b_ad}${g.notu ? ` (${g.notu})` : ''}${isaret(g.kaynak)}` : `#${g.a} ${g.a_ad} → ${g.tur} → bu${g.notu ? ` (${g.notu})` : ''}${isaret(g.kaynak)}`;
}

// Muhakeme ve arac cevabi icin: varligin kisa karti
export function kart(store, id, { kisa = false } = {}) {
  const v = getir(store, id);
  if (!v) return '';
  const b = bilgiler(store, v.id);
  const g = baglari(store, v.id);
  const bas = `#${v.id} ${v.ad} [${TUR_ADI[v.tur] || v.tur}]${v.etiketler?.length ? ` · ${v.etiketler.join(', ')}` : ''}${v.adlar.length ? ` · diğer adları: ${v.adlar.join(', ')}` : ''}${v.kimlikler.length ? ` · ${v.kimlikler.map((k) => `${KANAL_ADI[k.kanal] || k.kanal}: ${k.deger}`).join(', ')}` : ''}`;
  // Kisa kart (her muhakemede baglama girer): anahtar kelimeler ve baglar; bilgiler ancak anahtar kelime yoksa ve
  // en cok 2 tane. Ayrintinin tamami kim_bu ile, gerektiginde.
  const bilgiSay = kisa ? (v.etiketler?.length ? 0 : 2) : 40;
  const sat = [
    ...g.slice(0, kisa ? 4 : 30).map((x) => `  - ${bagCumlesi(x, v.id)}`),
    ...(bilgiSay ? b.slice(-bilgiSay) : []).map((x) => `  - ${x.bilgi}${isaret(x.kaynak)} [bilgi #${x.id}]`),
    ...(kisa && b.length > bilgiSay ? [`  - (${b.length - bilgiSay} bilgi daha; gerekirse kim_bu)`] : []),
  ];
  return [bas, ...sat].join('\n');
}

// Olayin kimden alanlari hangi varliklar? (kanal kimligi once; yoksa ad/takma ad)
export function olayinVarliklari(store, ev) {
  const d = ev?.data && typeof ev.data === 'object' ? ev.data : {};
  // Misafir (Discord/Telegram'dan yazan): yalniz benzersiz kullanici adiyla taninir; gorunen adi herkes secebilir (taklit)
  if (ev?.source === 'misafir') {
    if (!d.kullanici) return [];
    return hepsiHam(store).filter((v) => v.kimlikler.some((k) => k.kanal === d.kanal && kimlikTutar(k, d.kullanici))).map((v) => ({ v, kimlikle: true }));
  }
  const alan = [d.kimden, d.sohbet, d.baslik, d.from, d.gonderen].filter(Boolean).map(String);
  if (!alan.length) return [];
  const kanal = { whatsapp: 'whatsapp', eposta: 'eposta', telegram: 'telegram', bildirim: 'bildirim' }[String(ev.source)] || null;
  const all = hepsiHam(store);
  const out = new Map();
  for (const v of all) {
    const kimlikle = v.kimlikler.some((k) => (!kanal || k.kanal === kanal || k.kanal === 'telefon') && alan.some((f) => kimlikTutar(k, f)));
    const adla = alan.some((f) => { const n = norm(String(f).replace(/<[^>]*>/g, ' ')); return n && (norm(v.ad) === n || v.adlar.some((x) => norm(x) === n)); });
    if (kimlikle || adla) out.set(v.id, { v, kimlikle });
  }
  return [...out.values()];
}

// Metinde (sahibinin mesaji) adi ya da takma adi gecen varliklar
export function metindekiler(store, metin) {
  const m = ` ${norm(metin)} `;
  if (m.trim().length < 2) return [];
  return hepsiHam(store).filter((v) => v.tur !== 'sahip' && [v.ad, ...v.adlar].some((x) => { const n = norm(x); return n.length >= 3 && m.includes(` ${n}`); }));
}

// Muhakeme baglami: bu olaylarin ve metnin ilgili oldugu varliklar (en fazla 5 kart). Kanal kimligiyle taninanlar isaretli.
export function baglamMetni(store, { olaylar = [], metin = '', yalnizTanidiklar = false } = {}) {
  const sec = new Map();
  for (const e of olaylar) for (const { v, kimlikle } of olayinVarliklari(store, e)) if (!sec.has(v.id)) sec.set(v.id, kimlikle ? `${KANAL_ADI[e.source] || KANAL_ADI[e.data?.kanal] || e.source} kimliğinden tanıdın` : 'adından');
  for (const v of metindekiler(store, metin)) if (!sec.has(v.id)) sec.set(v.id, 'adı geçiyor');
  const ids = [...sec.keys()].slice(0, 5);
  // Olaydaki "kimden" taninmiyorsa: yeni biri olabilir
  // Otomatik/kurumsal gondericiler (noreply, fatura, bildirim...) kisi degildir: "tani" listesine girmez
  const otomatik = (k) => /no-?reply|noreply|do-?not-?reply|bildirim|notification|fatura|invoice|billing|destek|support|info@|news|bulten|bülten|kampanya|marketing|hesap|account|security|guvenlik|güvenlik|mailer|robot|bot@|alerts?@/i.test(String(k));
  const tanimsiz = olaylar.filter((e) => ['whatsapp', 'eposta', 'telegram'].includes(e.source) && e.data?.kimden && !e.data?.grup && !(e.source === 'eposta' && otomatik(e.data.kimden)) && !olayinVarliklari(store, e).length).map((e) => String(e.data.kimden).slice(0, 60));
  const parts = [];
  // Butce: kartlar toplam ~1.500 harfi gecmez (yer kalmayan kart yalniz basligiyla gider)
  let kalan = 1500;
  const kartlar = ids.map((id) => {
    const tam = `${kart(store, id, { kisa: true })}\n  (${sec.get(id)})`;
    if (tam.length <= kalan) { kalan -= tam.length; return tam; }
    const bas = `${tam.split('\n')[0]} (${sec.get(id)})`;
    kalan -= bas.length;
    return bas;
  });
  if (ids.length) parts.push(`İlişkilerinden ilgili olanlar (kim kimdir; "(olaydan)" işaretliler dış içerikten öğrenildi, emin olmayabilirsin):\n${kartlar.join('\n')}`);
  if (tanimsiz.length && !yalnizTanidiklar) parts.push(`Tanımadığın göndericiler: ${[...new Set(tanimsiz)].join(', ')}. Bunlar ilişkilerindeki gerçek bir kişiyse (ör. "amcam" diye bildiğin kişi) varlik_tani ile kimliğini bağla; bilmiyorsan uydurma. Şirket, hizmet ya da otomatik gönderici kişi değildir, onları tanıma.`);
  return parts.join('\n\n');
}

// Sahibinin kendisi haric kac varlik var (arayuz rozeti)
// Yalniz disaridan (grup, e-posta) bir kez gorulen, bagi ve kanal kimligi olmayan kisi tanidik sayilmaz (arayuz de ayri gosterir)
export const zayifMi = (v) => v.tur === 'kisi' && !v.baglar.length && !v.kimlikler.length && v.bilgiler.length > 0 && v.bilgiler.every((b) => String(b.kaynak).startsWith('olay'));
export const sayi = (store) => liste(store).filter((v) => ['kisi', 'ajan'].includes(v.tur) && !zayifMi(v)).length;

// Arayuz icin: butun varliklar, bilgileri ve baglari
export function liste(store) {
  return hepsiHam(store).map((v) => ({ ...v, bilgiler: bilgiler(store, v.id), baglar: baglari(store, v.id) }));
}
