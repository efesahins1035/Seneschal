// Beklenti zihni: olmayani fark etmek.
// Duyular "su oldu" der; ama iyi bir asistan "olmasi gereken olmadi"yi da fark eder: hoca "persembe atarim" dedi,
// cuma oldu gelmedi; fatura her ay 5'inde gelirdi, bu ay gelmedi; her aksam yazan biri bugun yazmadi.
//
// Bir beklenti = ne bekleniyor (insan diliyle) + ne zamana kadar + nasil taninir (kaynak, kimden, anahtar kelime).
// - Gelince: eslesen olay beklentiyi model cagirmadan kapatir; olayin metnine "beklediğin #id" notu duser
//   (zihin olayi dusunurken bunun beklenen sey oldugunu bilir).
// - Gelmeyince: zamani gecince "beklenen olmadi" diye YENI bir olay dogar; ne yapilacagina zihin karar verir
//   (cogu zaman sessiz not, bazen sahibine soylemek). Kural yok, muhakeme var.
// Uc tur: 'soz' (biri soyledi ya da sahibi bekledigini soyledi; zihin `bekle` ile acar), 'duzen' (olay
// gecmisinden kendisi fark eder: gunluk, haftalik, aylik tekrar; sahibi iptal ettigi duzeni bir daha ogrenmez) ve
// 'cevap' (sahibine bir sey soyledi, cevapsiz kalirsa ne yapacagini da not etti; sahibi herhangi bir kanaldan
// yazinca kapanir, yazmazsa 'cevapsiz' olayi dogar ve isi kendisi yapabiliyorsa yapar).
// Mahremiyet: kapida atilan (sahibinin okunmasini istemedigi) kisilerin olaylari hic kaydedilmedigi icin
// onlardan duzen de ogrenilmez.
import { TZ } from '../core/zaman.js';
import { D, yerel } from '../core/dil.js';

const SAAT = 3600e3;
const GUN = 24 * SAAT;
const KAPALI = 2 * SAAT; // iki bakis arasi bundan uzunsa bilgisayar kapaliydi
const IZ_GUN = 125;
const ACILIS_PAYI = 30 * 60e3;
const KAYNAKLAR = ['whatsapp', 'eposta', 'bildirim', 'dosya', 'takvim', 'telegram'];
// Kendi urettigi ya da ic olaylar beklentiyi karsilamaz
const IC = new Set(['beklenti', 'saat', 'kendim', 'ritim', 'odak', 'efe', 'sahip']);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS beklentiler (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL,
  ne TEXT NOT NULL,
  kaynak TEXT, kimden TEXT, anahtar TEXT,
  son INTEGER NOT NULL,
  tur TEXT NOT NULL DEFAULT 'soz',
  periyot INTEGER, pay INTEGER,
  durum TEXT NOT NULL DEFAULT 'bekliyor',
  olay_id INTEGER, kacan INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS beklenti_durum ON beklentiler(durum, son);
CREATE TABLE IF NOT EXISTS duzen_izi (kaynak TEXT NOT NULL, kimden TEXT NOT NULL, gun TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (kaynak, kimden, gun)) WITHOUT ROWID;`;
// durum: bekliyor | geldi | gelmedi | iptal | soldu (duzen ust uste 3 kez tutmadi)

const hazir = new WeakSet();
function db(store) {
  if (!hazir.has(store.db)) { store.db.exec(SCHEMA); hazir.add(store.db); }
  return store.db;
}

export const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const kelimeler = (s) => norm(s).split(' ').filter(Boolean);

// ---------- depo ----------
export function ekle(store, { ne, son, kaynak = null, kimden = null, anahtar = null, tur = 'soz', periyot = null, pay = null }) {
  const t = store.now();
  const temiz = String(ne || '').trim().slice(0, 240);
  if (!temiz) throw new Error('Ne beklendiği boş olamaz.');
  if (!Number.isFinite(son)) throw new Error('Ne zamana kadar beklendiği anlaşılamadı.');
  const k = kaynak ? norm(kaynak).replace(/ /g, '') : null;
  if (k && !KAYNAKLAR.includes(k)) throw new Error(`Kaynak şunlardan biri olmalı: ${KAYNAKLAR.join(', ')} (ya da boş).`);
  const d = db(store);
  // Ayni sey zaten bekleniyorsa yenisi acilmaz, o guncellenir
  const ayni = d.prepare("SELECT id FROM beklentiler WHERE durum = 'bekliyor' AND lower(ne) = lower(?)").get(temiz);
  if (ayni) {
    d.prepare('UPDATE beklentiler SET son = ?, kaynak = ?, kimden = ?, anahtar = ?, updated = ? WHERE id = ?')
      .run(son, k, kimden || null, anahtar || null, t, ayni.id);
    return Number(ayni.id);
  }
  return Number(d.prepare('INSERT INTO beklentiler(ts, updated, ne, kaynak, kimden, anahtar, son, tur, periyot, pay) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(t, t, temiz, k, kimden ? String(kimden).slice(0, 120) : null, anahtar ? String(anahtar).slice(0, 200) : null, son, tur, periyot, pay).lastInsertRowid);
}

export function guncelle(store, id, { durum, son } = {}) {
  const d = db(store);
  const cur = d.prepare('SELECT * FROM beklentiler WHERE id = ?').get(id);
  if (!cur) return false;
  if (durum && !['bekliyor', 'geldi', 'iptal'].includes(durum)) throw new Error('Durum: bekliyor | geldi | iptal');
  d.prepare('UPDATE beklentiler SET durum = ?, son = ?, kacan = ?, updated = ? WHERE id = ?')
    .run(durum || cur.durum, son ?? cur.son, durum === 'bekliyor' ? 0 : cur.kacan, store.now(), id);
  return true;
}

export const bekleyenler = (store, limit = 30) => db(store).prepare("SELECT * FROM beklentiler WHERE durum = 'bekliyor' ORDER BY son LIMIT ?").all(limit);
export const getir = (store, id) => db(store).prepare('SELECT * FROM beklentiler WHERE id = ?').get(id) || null;
// Sahibine soyledigi ve cevapsiz kalirsa kendisinin yapacagi is (sahibine_soyle -> cevapsizsa)
export function cevapBekle(store, { mesaj, yapacagim, son }) {
  const dedigi = String(mesaj || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const is = String(yapacagim || '').trim();
  const ne = D(`Sahibine "${dedigi}" dedin; cevapsız kalırsa: ${is}`, `Told the owner "${dedigi}"; if there is no reply: ${is}`);
  return ekle(store, { ne, son, tur: 'cevap' });
}

export const sonKapananlar = (store, gun = 2) => db(store).prepare("SELECT * FROM beklentiler WHERE durum IN ('geldi', 'gelmedi', 'soldu') AND updated >= ? ORDER BY updated DESC LIMIT 10").all(store.now() - gun * GUN);
export const hepsi = (store) => db(store).prepare('SELECT * FROM beklentiler ORDER BY id').all();

// son simdiden sonra olana kadar tur ilerler
const sonrakiTur = (son, periyot, now) => (son > now ? son : son + Math.ceil((now - son + 1) / periyot) * periyot);

// ---------- eslesme ----------
// Olayin "kimden" alanlari (duyuya gore degisir)
function kimdenAlanlari(ev) {
  const d = ev.data && typeof ev.data === 'object' ? ev.data : {};
  return [d.kimden, d.sohbet, d.baslik, d.from, d.gonderen].filter(Boolean).map(String);
}
function icerik(ev) {
  const d = ev.data && typeof ev.data === 'object' ? ev.data : {};
  return norm([ev.text, d.metin, d.konu, d.ozet, d.dosya, d.yol, d.ad, ...(Array.isArray(d.ekler) ? d.ekler : [])].filter(Boolean).join(' '));
}

// Olay bu beklentiyi karsiliyor mu? Kimden ya da anahtar en az biri verilmis olmali (yoksa sadece zamaninda bakilir).
export function karsilar(b, ev) {
  if (!ev || b.tur === 'cevap' || IC.has(String(ev.source || '').split(':')[0])) return false;
  if (!b.kimden && !b.anahtar) return false;
  if (b.kaynak && norm(ev.source).replace(/ /g, '') !== b.kaynak) return false;
  if (b.kimden) {
    const istenen = kelimeler(b.kimden);
    // "Ahmet Hoca" -> alanin icinde butun kelimeler (sirasiz) gecmeli; "Ahmet Yilmaz <a@x.com>" de sayilir
    const tutar = kimdenAlanlari(ev).some((f) => { const w = new Set(kelimeler(f)); return istenen.every((x) => w.has(x) || [...w].some((y) => y.startsWith(x) && x.length >= 4)); });
    if (!tutar) return false;
  }
  if (b.anahtar) {
    const metin = ` ${icerik(ev)} `;
    // Virgulle ayrilmis secenekler: biri yeter ("vize, not, sonuç")
    const secenek = String(b.anahtar).split(/[,;|]/).map(norm).filter(Boolean);
    if (secenek.length && !secenek.some((s) => metin.includes(` ${s}`))) return false;
  }
  return true;
}

// Yeni olay geldiginde: karsiladigi beklentiler kapanir (duzen bir sonraki tura gecer). Olayin metnine not duser.
export function olayGeldi(store, ev) {
  if (!ev?.id) return [];
  // Sahibi herhangi bir kanaldan yazdi: cevap bekleyen her sey kapanir (konusma onun elinde; kendiliginden yapilmaz)
  if (ev.kind === 'sahip_mesaji') {
    const acik = db(store).prepare("SELECT id FROM beklentiler WHERE durum = 'bekliyor' AND tur = 'cevap'").all();
    for (const b of acik) db(store).prepare("UPDATE beklentiler SET durum = 'geldi', olay_id = ?, updated = ? WHERE id = ?").run(ev.id, store.now(), b.id);
    return acik.map((b) => b.id);
  }
  const tutan = bekleyenler(store, 200).filter((b) => b.ts <= ev.ts && karsilar(b, ev));
  if (!tutan.length) return [];
  const d = db(store);
  const t = store.now();
  for (const b of tutan) {
    if (b.tur === 'duzen') d.prepare('UPDATE beklentiler SET son = ?, olay_id = ?, kacan = 0, updated = ? WHERE id = ?').run(sonrakiTur(ev.ts + b.periyot + b.pay, b.periyot, t), ev.id, t, b.id); // birikmis eski mesaj gecmis bir vakit kurmasin
    else d.prepare("UPDATE beklentiler SET durum = 'geldi', olay_id = ?, updated = ? WHERE id = ?").run(ev.id, t, b.id);
  }
  // Sozler olayin metnine not duser; duzenler dusmez (her gunluk mesaja not eklemek gurultu)
  const sozler = tutan.filter((b) => b.tur !== 'duzen');
  if (sozler.length) {
    const not = ` (Beklediğin şey geldi: ${sozler.map((b) => `#${b.id} ${b.ne}`).join('; ')}.)`;
    d.prepare('UPDATE events SET text = text || ? WHERE id = ?').run(not, ev.id);
    ev.text += not;
  }
  return tutan.map((b) => b.id);
}

// ---------- zamani gecenler ----------
// Zamani gecen her beklenti icin bir olay dogar. Soz: 'gelmedi' olur. Duzen: bir sonraki tura gecer;
// ust uste 3 kez tutmazsa 'soldu' (duzen bitmis, israr edilmez).
export function denetle(store, bus, now = store.now()) {
  const d = db(store);
  // Bilgisayar kapaliyken (ya da uyurken) gelen gorulmez: o arada dolan gunluk duzen "bozuldu" sayilmaz, sessizce sonraki tura
  // gecer; soz ve seyrek duzen (haftalik, aylik) icin birikmis mesajlar insin diye kisa bir pay verilir.
  const onceki = store.get('beklenti.tik', null);
  store.set('beklenti.tik', now);
  if (onceki && now - onceki > KAPALI) {
    for (const b of d.prepare("SELECT * FROM beklentiler WHERE durum = 'bekliyor' AND tur != 'cevap' AND son > ? AND son <= ?").all(onceki, now)) {
      const son = b.tur === 'duzen' && b.periyot <= GUN ? sonrakiTur(b.son, b.periyot, now) : (b.kimden || b.anahtar) ? now + ACILIS_PAYI : null;
      if (son) d.prepare('UPDATE beklentiler SET son = ? WHERE id = ?').run(son, b.id);
    }
  }
  const gecen = d.prepare("SELECT * FROM beklentiler WHERE durum = 'bekliyor' AND son <= ? ORDER BY son LIMIT 20").all(now);
  for (const b of gecen) {
    if (b.tur === 'duzen') {
      const kacan = b.kacan + 1;
      const soldu = kacan >= 3;
      d.prepare('UPDATE beklentiler SET son = ?, kacan = ?, durum = ?, updated = ? WHERE id = ?')
        .run(b.son + b.periyot, kacan, soldu ? 'soldu' : 'bekliyor', now, b.id);
      // Sadece ilk kacista haber: duzen bozuldu; sonrakiler sessizce sayilir
      if (kacan === 1) bus.publish({ source: 'beklenti', kind: 'duzen_bozuldu', text: `Bir düzen bozuldu (#${b.id}): ${b.ne}. Bu sefer zamanında olmadı (beklenen: ${zamanMetni(b.son)}). Bu kendi fark ettiğin bir düzen; sahibine söylemeye değer mi, yoksa sadece not mu, sen karar ver. Önemsizse ya da artık geçerli değilse beklenti_guncelle ile iptal et.`, data: { beklenti: b.id, tur: b.tur } });
    } else if (b.tur === 'cevap') {
      d.prepare("UPDATE beklentiler SET durum = 'gelmedi', updated = ? WHERE id = ?").run(now, b.id);
      bus.publish({ source: 'beklenti', kind: 'cevapsiz', text: `Cevap gelmedi (#${b.id}): ${b.ne}. Sahibin o zamandan beri hiç yazmadı. Bu iş bilgisayarında kalan ve geri alınabilir bir şeyse (taslak, not, özet, dosya düzenlemek) şimdi kendin yap; bitirince sahibine tek cümleyle ne yaptığını ve nerede olduğunu söyle. Başkasına dokunan bir şeyse (birine yazmak, göndermek, ödemek, silmek) yapma. Artık anlamsızsa hiçbir şey yapma.`, data: { beklenti: b.id, tur: b.tur } });
    } else {
      d.prepare("UPDATE beklentiler SET durum = 'gelmedi', updated = ? WHERE id = ?").run(now, b.id);
      bus.publish({ source: 'beklenti', kind: 'gelmedi', text: `Beklenen olmadı (#${b.id}): ${b.ne}. ${zamanMetni(b.son)} itibarıyla gelmesi gerekiyordu; o zamana kadar bir haber ya da işaret gelmedi. Olmadığı kesin değil: sahibine söylersen "haber gelmedi" de, "olmadı" deme. Ne yapılacağına sen karar ver (sahibine haber, hatırlatma, ya da sadece not). Beklemeye değerse bekle ile yeni bir süre aç.`, data: { beklenti: b.id, tur: b.tur } });
    }
  }
  return gecen.length;
}

// ---------- duzen ogrenme ----------
function gunParca(ts) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
    .formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { gun: `${p.year}-${p.month}-${p.day}`, ay: `${p.year}-${p.month}`, ayGunu: Number(p.day), haftaGunu: p.weekday };
}
const gunAdi = (k) => new Date(Date.UTC(2027, 0, 3 + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(k))).toLocaleDateString(yerel(), { weekday: 'long', timeZone: 'UTC' });
const zamanMetni = (ts) => new Date(ts).toLocaleString('tr-TR', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// Bir kisinin/gondericinin olay zamanlari (eskiden yeniye) duzenli mi? { periyot, pay, ne } ya da null
// gunluk: false ise gunluk duzen aranmaz (uygulama bildirimleri her gun gelir; gurultu)
export function duzenBul(zamanlar, now, { gunluk = true } = {}) {
  if (zamanlar.length < 3) return null;
  const son = zamanlar.at(-1);
  // Gunluk: son 14 gunun en az 11'inde
  const gunler = new Set(zamanlar.filter((t) => t > now - 14 * GUN).map((t) => gunParca(t).gun));
  if (gunler.size >= 11) return gunluk ? { periyot: GUN, pay: 3 * SAAT, ne: D('her gün', 'every day'), son } : null;
  // Haftalik: son 5 haftanin en az 4'unde ayni gun (ve gunluk degil)
  const hafta = zamanlar.filter((t) => t > now - 35 * GUN);
  const sayac = {};
  for (const t of hafta) { const w = gunParca(t).haftaGunu; (sayac[w] ||= new Set()).add(Math.floor((now - t) / (7 * GUN))); }
  const enCok = Object.entries(sayac).sort((a, b) => b[1].size - a[1].size)[0];
  if (enCok && enCok[1].size >= 4 && hafta.length <= 12) return { periyot: 7 * GUN, pay: GUN, ne: D(`her hafta (${gunAdi(enCok[0])})`, `every ${gunAdi(enCok[0])}`), son };
  // Aylik: son 4 ayin en az 3'unde, ayin gunu en fazla 5 gun oynuyor, ayda en fazla 3 kez
  const ay = zamanlar.filter((t) => t > now - 125 * GUN);
  const aylar = {};
  for (const t of ay) { const p = gunParca(t); (aylar[p.ay] ||= []).push(p.ayGunu); }
  const ayList = Object.values(aylar);
  if (ayList.length >= 3 && ayList.every((g) => g.length <= 3)) {
    const ilkGunler = ayList.map((g) => Math.min(...g));
    if (Math.max(...ilkGunler) - Math.min(...ilkGunler) <= 5) return { periyot: 30 * GUN, pay: 5 * GUN, ne: D(`her ay (ayın ${Math.min(...ilkGunler)}-${Math.max(...ilkGunler)}'i civarı)`, `every month (around day ${Math.min(...ilkGunler)}-${Math.max(...ilkGunler)})`), son };
  }
  return null;
}

const KAYNAK_ADI = { whatsapp: "WhatsApp'tan", eposta: 'e-postayla', bildirim: 'bildirimle', telegram: "Telegram'dan" };

// Olayin duzen icin anlamli gondericisi: grup ve kimsiz olaylar sayilmaz
function gonderen(r) {
  let data = null;
  try { data = JSON.parse(r.data || 'null'); } catch { /* bozuk */ }
  if (!data || data.grup) return null;
  const kim = data.kimden || (r.source === 'bildirim' ? data.baslik : null);
  // E-postada "Ad <adres>": ad kismi (adres kelimeleri eslesmeyi bozmasin)
  return kim ? (String(kim).replace(/<[^>]*>/g, ' ').trim() || String(kim)).slice(0, 120) : null;
}

// Bakim eski olaylarin ham verisini siler (30 gun); aylik duzen ise 3-4 ay ister. Silinmeden once yalniz "kimden, hangi gun"
// izi kalir, o da 125 gun sonra silinir. (Iz yokken her ay gelen fatura hicbir zaman ogrenilemiyordu.)
export function izSakla(store, sinir, now = store.now()) {
  const d = db(store);
  const ekleIz = d.prepare('INSERT OR IGNORE INTO duzen_izi(kaynak, kimden, gun, ts) VALUES (?, ?, ?, ?)');
  for (const r of d.prepare("SELECT ts, source, data FROM events WHERE ts < ? AND ts >= ? AND data IS NOT NULL AND source IN ('whatsapp', 'eposta', 'bildirim')").all(sinir, now - IZ_GUN * GUN)) {
    const kim = gonderen(r);
    if (kim) ekleIz.run(r.source, kim, gunParca(r.ts).gun, r.ts);
  }
  return Number(d.prepare('DELETE FROM duzen_izi WHERE ts < ?').run(now - IZ_GUN * GUN).changes);
}

// Olay gecmisinden duzenleri ogrenir (gunde bir). Sadece kisilerden gelenler (WhatsApp birebir, e-posta, bildirim).
export function ogren(store, now = store.now()) {
  const d = db(store);
  const rows = d.prepare("SELECT ts, source, data FROM events WHERE ts >= ? AND source IN ('whatsapp', 'eposta', 'bildirim') ORDER BY ts").all(now - IZ_GUN * GUN)
    .map((r) => ({ ts: r.ts, source: r.source, ad: gonderen(r) }));
  const iz = d.prepare('SELECT ts, kaynak AS source, kimden AS ad FROM duzen_izi WHERE ts >= ?').all(now - IZ_GUN * GUN);
  const gruplar = new Map();
  for (const { ts, source, ad } of [...iz, ...rows].sort((a, b) => a.ts - b.ts)) {
    if (!ad) continue;
    const r = { ts, source };
    const key = `${r.source}|${norm(ad)}`;
    if (!gruplar.has(key)) gruplar.set(key, { kaynak: r.source, kimden: ad.slice(0, 120), zamanlar: [] });
    gruplar.get(key).zamanlar.push(r.ts);
  }
  const mevcut = d.prepare("SELECT kaynak, kimden, durum FROM beklentiler WHERE tur = 'duzen' AND durum IN ('bekliyor', 'iptal')").all();
  const var_ = (g) => mevcut.some((m) => m.kaynak === g.kaynak && norm(m.kimden) === norm(g.kimden));
  const yeni = [];
  for (const g of gruplar.values()) {
    if (var_(g)) continue;
    const z = duzenBul(g.zamanlar, now, { gunluk: g.kaynak !== 'bildirim' });
    if (!z) continue;
    const son = z.son + z.periyot + z.pay;
    if (son <= now) continue; // duzen zaten bozulmus; ogrenme aninda alarm uretme
    yeni.push(ekle(store, { ne: D(`${g.kimden} ${z.ne} ${KAYNAK_ADI[g.kaynak] || ''} yazar`, `${g.kimden} writes ${z.ne}${{ whatsapp: ' on WhatsApp', eposta: ' by email', telegram: ' on Telegram' }[g.kaynak] || ''}`).replace(/\s+/g, ' ').trim(), son, kaynak: g.kaynak, kimden: g.kimden, tur: 'duzen', periyot: z.periyot, pay: z.pay }));
  }
  return yeni;
}

// Gunde bir ogrenme: zihin tik'inde cagrilir
export function gunlukOgren(store, now = store.now()) {
  const bugun = gunParca(now).gun;
  if (store.get('beklenti.ogrenme', null) === bugun) return [];
  store.set('beklenti.ogrenme', bugun);
  return ogren(store, now);
}

// Muhakeme baglami: bekleyenler ve son 2 gunde kapananlar
export function baglamMetni(store, now = store.now()) {
  const acik = bekleyenler(store, 15);
  const kapanan = sonKapananlar(store, 2);
  if (!acik.length && !kapanan.length) return '';
  const tarif = (b) => [b.kimden && `kimden: ${b.kimden}`, b.kaynak && `kaynak: ${b.kaynak}`, b.anahtar && `kelime: ${b.anahtar}`].filter(Boolean).join(', ');
  const kalan = (ts) => { const h = Math.round((ts - now) / SAAT); return h >= 48 ? `${Math.round(h / 24)} gün kaldı` : h >= 1 ? `${h} saat kaldı` : 'süresi doluyor'; };
  const out = [];
  if (acik.length) out.push(`Beklentilerin (olması gereken ama henüz olmamış şeyler; gelince kendiliğinden kapanır, gelmezse sana olay olarak döner):\n${acik.map((b) => `- #${b.id} [${b.tur === 'duzen' ? 'fark ettiğin düzen' : b.tur === 'cevap' ? 'sahibinin cevabı' : 'söz'}] ${b.ne} — ${zamanMetni(b.son)} (${kalan(b.son)})${tarif(b) ? ` · ${tarif(b)}` : ''}`).join('\n')}`);
  if (kapanan.length) out.push(`Son kapanan beklentiler:\n${kapanan.map((b) => `- #${b.id} ${b.ne}: ${b.durum === 'geldi' ? 'geldi' : b.durum === 'soldu' ? 'düzen bitti (üst üste tutmadı)' : 'gelmedi'}`).join('\n')}`);
  return out.join('\n\n');
}
