// Yillik gunler: hafizadaki dogum gunu, yildonumu gibi her yil tekrar eden tarihler.
// Persona 15 #4: uc ozel gun yalniz hafizaya yazildi, gundeme eklenmedi; hicbiri hatirlatilmadi.
// Kod yalniz fark eder (iki gun kala ve gunu gelince bir olay); soyleyip soylememeye zihin karar verir.
import { TZ } from '../core/zaman.js';
import { tumBilgiler } from '../memory/iliski.js';

const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ayNo = (ad) => (AYLAR.includes(ad) ? AYLAR.indexOf(ad) : MONTHS.indexOf(ad)) + 1;
const AY_RE = new RegExp(`\\b(\\d{1,2})\\s+(${[...AYLAR, ...MONTHS].join('|')})`, 'iu');
// "March 9th, 1990" / "9th of March" -> "9 March 1990"
const EN_TARIH = new RegExp(`\\b(${MONTHS.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)(?:,?\\s+(?=(?:19|20)\\d\\d\\b))?`, 'giu');
const enDuzelt = (s) => s.replace(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:of\s+)?(?=[a-z])/giu, '$1 ').replace(EN_TARIH, (m, ay, gun) => `${gun} ${ay}${/\s$/.test(m) ? ' ' : ''}`);
const YILLIK_RE = /doğum gün|yıldönüm|yıl dönüm|anma gün|ölüm yıldönüm|evlilik|birthday|anniversary/iu;
// "9 Mart 1970 doğumlu", "doğum tarihi 09.03.1970", "3 Mart'ta doğdu": yilli de olsa her yil tekrar eder
const DOGUM_RE = /doğum (?:gün|tarih)|doğumlu|doğmuş|doğdu|\bborn\b|date of birth|\bdob\b/iu;
const SAYI_RE = /(?<!\d)(\d{1,2})[./](\d{1,2})(?:[./](?:19|20)?\d\d)?(?!\d)/g;
const ONCE = 2;          // kac gun kala haber
const SAAT = 8;          // sabah bu saatten once olay uretilmez

const yerel = (t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { yil: Number(p.year), ay: Number(p.month), gun: Number(p.day), saat: Number(p.hour) };
};
const gunNo = (y, a, g) => Math.round(Date.UTC(y, a - 1, g) / 86400e3);

// Hafiza metinlerinden yillik tarihler: her cumle parcasi ayri (bir kayitta birden cok gun olabilir)
export function yillikGunler(metinler) {
  const out = [];
  for (const m of metinler) {
    for (const parcaCumle of enDuzelt(String(m.text || '')).split(/[;\n]|\.(?=\s|$)/)) {
      const cumle = m.kim && parcaCumle.trim() ? `${m.kim}: ${parcaCumle.trim()}` : parcaCumle;
      // Cumlede birden cok tarih olabilir: her tarih, onceki tarihten sonra baslayan parcasiyla birlikte
      const kucuk = cumle.toLocaleLowerCase('tr');
      const re = new RegExp(AY_RE.source, 'giu');
      let bas = 0;
      const once = out.length;
      let tur = null; // cumlede once gecen ozel gun turu ("doğum gün"): liste devami ("Ozan'ın 2 Ağustos") ona sayilir
      for (const t of kucuk.matchAll(re)) {
        const son = t.index + t[0].length;
        let parca = cumle.slice(bas, son).replace(/^[\s,]+|^(ve|ile)\s+/giu, '').trim();
        bas = son;
        if (/\b(19|20)\d\d\b/.test(cumle.slice(son, son + 6))) continue; // yilli tarih tek seferlik
        const ozel = YILLIK_RE.exec(parca);
        if (ozel) tur = ozel[0].toLocaleLowerCase('tr');
        // Persona 16: "Kaan'ın doğum günü 9 Mart, Nurten'in 27 Kasım, Ozan'ın 2 Ağustos" -> yalniz ilki taniniyordu
        // Liste ogesi: kisa ve tarihten sonra cumle ya da liste biter ("15 Şubat’ta ameliyat oldu" liste degil)
        else if (tur && parca.split(/\s+/).length <= 4 && /^\s*(,|;|$|ve\s|\.)/u.test(cumle.slice(son))) parca = `${parca} (${/(gün|dönüm)$/u.test(tur) ? `${tur}ü` : tur})`;
        else continue;
        const gun = Number(t[1]);
        const ay = ayNo(t[2]);
        if (gun < 1 || gun > 31 || ay < 1) continue;
        out.push({ id: m.id, yer: m.yer, metin: parca, ay, gun });
      }
      // Kalipa uymadi ama tek tarihli bir dogum cumlesi
      if (out.length === once && DOGUM_RE.test(cumle)) {
        const adli = [...kucuk.matchAll(re)].map((t) => [Number(t[1]), ayNo(t[2])]);
        const tarihler = adli.length ? adli : /\b(born|birth|dob)\b/i.test(cumle) ? [] : [...cumle.matchAll(SAYI_RE)].map((t) => [Number(t[1]), Number(t[2])]);
        const [gun, ay] = tarihler[0] || [];
        if (tarihler.length === 1 && gun >= 1 && gun <= 31 && ay >= 1 && ay <= 12) out.push({ id: m.id, yer: m.yer, metin: `${cumle.trim().slice(0, 100)} (doğum günü ${gun} ${AYLAR[ay - 1]})`, ay, gun });
      }
    }
  }
  return out;
}

// Tarihler hafizada ya da yalniz Iliskiler'de (kisinin bilgisi) yazili olabilir
const kayitlar = (store) => [...store.db.prepare('SELECT id, text FROM memories ORDER BY id').all(), ...tumBilgiler(store).map((b) => ({ id: b.varlik, kim: b.ad, text: b.bilgi, yer: 'ilişkiler' }))];

// Iki gun kala ve gunu gelince birer kez olay; ayni gun hem hafizada iki kez yaziliysa bir kez
export function yillikDenetle(store, bus, now = store.now()) {
  const s = yerel(now);
  if (s.saat < SAAT) return 0;
  const bugun = gunNo(s.yil, s.ay, s.gun);
  const metinler = kayitlar(store);
  const gonderilen = store.get('yillik_gonderilen', {}) || {};
  // Ayni gune dusenler tek olayda (ayni dogum gunu iki kayitta yazili olabilir)
  const gruplar = new Map();
  for (const y of yillikGunler(metinler)) {
    let hedef = gunNo(s.yil, y.ay, y.gun);
    if (hedef < bugun) hedef = gunNo(s.yil + 1, y.ay, y.gun);
    const kalan = hedef - bugun;
    if (kalan > ONCE) continue;
    const anahtar = `${hedef}-${kalan === 0 ? 'bugun' : 'yakin'}`;
    if (gonderilen[anahtar]) continue;
    const g = gruplar.get(anahtar) || { kalan, y, satirlar: new Map() };
    const k = y.metin.toLocaleLowerCase('tr').replace(/[’'`]/g, '').replace(/\s+/g, ' ');
    if (![...g.satirlar.keys()].some((x) => x.includes(k) || k.includes(x))) g.satirlar.set(k, `"${y.metin}" (${y.yer || 'hafıza'} #${y.id})`);
    gruplar.set(anahtar, g);
  }
  let n = 0;
  for (const [anahtar, { kalan, y, satirlar }] of gruplar) {
    gonderilen[anahtar] = now;
    n++;
    const ne = kalan === 0 ? 'bugün' : kalan === 1 ? 'yarın' : `${kalan} gün sonra`;
    bus.publish({ source: 'yillik', kind: kalan === 0 ? 'bugun' : 'yaklasiyor', text: `Yıllık gün ${ne}: ${[...satirlar.values()].join('; ')}. Sahibine söylemeye değer mi, nasıl söyleneceğine sen karar ver.`, data: { ay: y.ay, gun: y.gun, kalan } });
  }
  if (n) {
    const yil = 400 * 86400e3;
    store.set('yillik_gonderilen', Object.fromEntries(Object.entries(gonderilen).filter(([, t]) => t > now - yil)));
  }
  return n;
}

// "X'in dogum gunu bugun" diyen mesaj, hafizadaki gunu o gun degilse yanlistir (Persona 15 #6: 3 Ekim'deki dogum gunu
// 13-19 Ekim arasi her gun "bugun" diye hatirlatildi). Hafizada ilgili yillik gun yoksa karismaz.
const AYIRT_ETMEZ = new Set(['dogu', 'dögu', 'gunu', 'günü', 'yild', 'yıld', 'bugü', 'bugu', 'birt', 'anni', 'toda', ...[...AYLAR, ...MONTHS].map((a) => a.slice(0, 4))]);
const ayirt = (t) => new Set((String(t || '').toLocaleLowerCase('tr').match(/\p{L}{4,}/gu) || []).map((w) => w.slice(0, 4)).filter((w) => !AYIRT_ETMEZ.has(w)));
export function yanlisYillikGun(store, mesaj, t = store.now()) {
  if (!YILLIK_RE.test(mesaj) || !/bugün|\btoday\b/iu.test(mesaj)) return null;
  const m = ayirt(mesaj);
  const ilgili = yillikGunler(kayitlar(store))
    .filter((y) => [...ayirt(y.metin)].some((w) => m.has(w)));
  if (!ilgili.length) return null;
  const s = yerel(t);
  if (ilgili.some((y) => y.ay === s.ay && y.gun === s.gun)) return null;
  return ilgili[0];
}
