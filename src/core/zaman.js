// Saat dilimi: tek kaynak (Ayarlar > Genel > Saat dilimi). 'Europe/Istanbul' sabitleri bunu kullanmali.
import { ayar } from './ayar.js';

export const TZ = () => ayar('genel.saatDilimi') || 'Europe/Istanbul';

// Verilen anin secili saat dilimindeki saat ve dakikasi
export function saatDakika(ts = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { saat: Number(p.hour), dakika: Number(p.minute) };
}

// Saati bilinmeyen tarih: gunun son saniyesi (23:59:59) olarak saklanir; boylece gun bitmeden "gecmis" sayilmaz
// ve hicbir yerde uydurma bir saat (eskiden 09:00) gosterilmez.
export const tarihYalnizMi = (s) => /^\s*(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./]\d{1,2}[./]\d{4})\s*$/.test(String(s || ''));
export const saatsizYap = (s) => (/^\s*\d{4}/.test(String(s)) ? `${String(s).trim()}T23:59:59` : `${String(s).trim()} 23:59:59`);
export function saatsizMi(ts, tz = TZ()) {
  if (ts == null) return false;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return p.hour === '23' && p.minute === '59' && p.second === '59';
}

// O anin gununun yerel gece yarisi (bilgisayarin degil, secili saat diliminin gunu; yaz saati gecisinde de dogru)
export function gunBasi(ts = Date.now(), tz = TZ()) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const duvar = (t) => { const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)])); return { gun: Date.UTC(p.year, p.month - 1, p.day), an: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) }; };
  const { gun } = duvar(ts);
  let t = gun;
  for (let i = 0; i < 2; i++) t += gun - duvar(t).an;
  return t;
}

// 'SS:DD' -> gun icindeki dakika
export const dk = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };

// Su an [bas, bit) araliginda mi? Gece yarisini asan araliklari da destekler (23:00-07:00). bas==bit ise kapali.
export function aralikta(bas, bit, ts = Date.now()) {
  const { saat, dakika } = saatDakika(ts);
  const n = saat * 60 + dakika; const a = dk(bas); const b = dk(bit);
  if (a === b) return false;
  return a < b ? n >= a && n < b : n >= a || n < b;
}

// Sahibin saatiyle gece mi (00:00-07:30): acil olmayan kendiliginden bildirim bu aralikta uyandirmaz
export function geceMi(ts = Date.now(), tz = TZ()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  const dk = Number(p.hour) * 60 + Number(p.minute);
  return dk < 7 * 60 + 30;
}

// Duvar saatiyle ileri tasima: ayni yerel saat, n gun / n ay sonra (yaz saati gecisinde kaymaz).
// Ayin gunu o ayda yoksa (31 Subat) ayin son gunu.
export function yerelIleri(ts, { gun = 0, ay = 0 } = {}, tz = TZ()) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, Number(x.value)]));
  let y = p.year; let m = p.month - 1 + ay; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  const sonGun = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = Math.min(p.day, sonGun) + gun;
  // Hedef yerel zamanin UTC karsiligi: once UTC sanip ofseti duzelt (iki tur: gecis aninda da dogru)
  let tahmin = Date.UTC(y, m, d, p.hour, p.minute, p.second);
  for (let i = 0; i < 2; i++) {
    const q = Object.fromEntries(f.formatToParts(new Date(tahmin)).map((x) => [x.type, Number(x.value)]));
    const gorulen = Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute, q.second);
    tahmin += Date.UTC(y, m, d, p.hour, p.minute, p.second) - gorulen;
  }
  return tahmin;
}

// Tekrar eden hatirlatmanin sonraki zamani (duvar saatiyle): 'gunluk', 'haftalik', 'aylik' ya da 'aylik:<gun>'
// (ayin gunu ilk kurulustaki gun; 31'i olmayan ayda son gun, sonraki ay yine 31)
// Kayda gecen kisa metindeki "yarın / bugün" ertesi gun yanlis olur: yazildigi gune gore tarihe cevrilir
export function mutlakGun(metin, now, tz = TZ()) {
  if (!metin) return metin;
  const gun = (n, dil) => new Date(yerelIleri(now, { gun: n }, tz)).toLocaleDateString(dil, { timeZone: tz, day: 'numeric', month: 'long' });
  const EK = { '': '', ki: ' günkü', 'kü': ' günkü', a: ' gününe', e: ' gününe', dan: ' gününden', den: ' gününden' };
  return String(metin)
    // "Yarın 26 Aralık": tarih zaten yaninda, iki kez yazilmaz
    .replace(/(?<![\p{L}\p{N}])(bugün|yarın)(ki|kü|a|e|dan|den)?(?![\p{L}\p{N}'’])(?!,?\s+\d{1,2}\s+(?:ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık))/giu, (_, k, ek = '') => gun(/^y/i.test(k) ? 1 : 0, 'tr-TR') + EK[ek.toLocaleLowerCase('tr')])
    .replace(/\b(today|tomorrow)\b/gi, (m) => gun(/^tom/i.test(m) ? 1 : 0, 'en-GB'));
}

// Haftanin belli gunleri: "gunler:1,3" (0 pazar ... 6 cumartesi). "haftaici" = gunler:1,2,3,4,5
const GUN_KISA = ['paz', 'pzt', 'sal', 'çar', 'per', 'cum', 'cmt'];
const GUN_EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const HAFTAICI = 'gunler:1,2,3,4,5';
export const haftaGunu = (t, tz = TZ()) => GUN_EN.indexOf(new Date(t).toLocaleDateString('en-US', { timeZone: tz, weekday: 'short' }).toLowerCase());
export const tekrarGunleri = (tekrar) => { const m = /^gunler:([0-6](?:,[0-6])*)$/.exec(String(tekrar || '')); return m ? m[1].split(',').map(Number) : null; };
// "pzt, çarşamba" / "mon,wed" -> "gunler:1,3"; taninmayan bir gun varsa null
export function gunlerCoz(metin) {
  const l = (Array.isArray(metin) ? metin : String(metin || '').split(/[\s,;/]+|ve(?=\s)/)).map((x) => String(x).trim().toLocaleLowerCase('tr')).filter(Boolean);
  const no = l.map((x) => (/^cumartesi/.test(x) ? 6 : /^(pazartesi|pzt)/.test(x) ? 1 : /^(car|çar)/.test(x) ? 3 : Math.max(GUN_KISA.findIndex((k) => x.startsWith(k)), GUN_EN.findIndex((k) => x.startsWith(k)))));
  return no.length && no.every((n) => n >= 0) ? `gunler:${[...new Set(no)].sort().join(',')}` : null;
}
// Ilk an listedeki bir gune denk gelmiyorsa ayni saatle sonraki uygun gune kayar
export function ilkGune(due, tekrar, tz = TZ()) {
  const g = tekrarGunleri(tekrar);
  let t = due;
  for (let i = 0; g && i < 7 && !g.includes(haftaGunu(t, tz)); i++) t = yerelIleri(t, { gun: 1 }, tz);
  return t;
}

export function sonrakiTekrar(due, tekrar, tz = TZ()) {
  if (tekrar === 'gunluk') return yerelIleri(due, { gun: 1 }, tz);
  if (tekrar === 'haftalik') return yerelIleri(due, { gun: 7 }, tz);
  if (tekrar === 'iki_haftalik') return yerelIleri(due, { gun: 14 }, tz);
  if (tekrar === 'yillik') return yerelIleri(due, { ay: 12 }, tz);
  if (tekrarGunleri(tekrar)) return ilkGune(yerelIleri(due, { gun: 1 }, tz), tekrar, tz);
  const m = /^aylik(?::(\d{1,2}))?$/.exec(String(tekrar || ''));
  if (!m) return null;
  const sonraki = yerelIleri(due, { ay: 1 }, tz);
  const capa = Number(m[1]) || 0;
  if (!capa) return sonraki;
  // Capa gunune geri cek (subatta 28'e inmis olabilir)
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(sonraki)).map((x) => [x.type, Number(x.value)]));
  const sonGun = new Date(Date.UTC(p.year, p.month, 0)).getUTCDate();
  const hedefGun = Math.min(capa, sonGun);
  return hedefGun === p.day ? sonraki : yerelIleri(sonraki, { gun: hedefGun - p.day }, tz);
}
export const tekrarAdi = (t) => (t === 'gunluk' ? 'her gün' : t === 'haftalik' ? 'her hafta' : t === 'iki_haftalik' ? 'iki haftada bir' : t === 'yillik' ? 'her yıl' : /^aylik/.test(String(t || '')) ? 'her ay' : t === HAFTAICI ? 'hafta içi her gün' : tekrarGunleri(t) ? `her ${tekrarGunleri(t).map((g) => GUN_KISA[g]).join(', ')}` : '');
