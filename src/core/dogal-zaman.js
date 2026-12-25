// "yarın 15:00", "cuma 9'da", "15 Ocak 14:00", "2 saat sonra", "tomorrow 3pm" -> ms. Anlasilmayan ya da belirsiz metin
// null doner: tahmini tarih yazilmaz (Date.parse "yarin 9"u 2001 yili yapiyordu).
// Saat soylenmediyse gunun son saniyesi (zaman.js saatsizMi): uydurma saat gosterilmez.
import { TZ, gunBasi, yerelIleri } from './zaman.js';
import { ingilizce } from './dil.js';

const sade = (s) => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/i̇/g, 'i');
const GUNLER = [['pazar', 'sunday', 'sun'], ['pazartesi', 'monday', 'mon'], ['sali', 'tuesday', 'tue'], ['carsamba', 'wednesday', 'wed'], ['persembe', 'thursday', 'thu'], ['cuma', 'friday', 'fri'], ['cumartesi', 'saturday', 'sat']];
const AYLAR = [['ocak', 'january', 'jan'], ['subat', 'february', 'feb'], ['mart', 'march', 'mar'], ['nisan', 'april', 'apr'], ['mayis', 'may'], ['haziran', 'june', 'jun'], ['temmuz', 'july', 'jul'], ['agustos', 'august', 'aug'], ['eylul', 'september', 'sep'], ['ekim', 'october', 'oct'], ['kasim', 'november', 'nov'], ['aralik', 'december', 'dec']];
const sira = (liste, k) => liste.findIndex((a) => a.includes(k));
const BIRIM = { m: 'dk', min: 'dk', mins: 'dk', minute: 'dk', minutes: 'dk', dk: 'dk', dakika: 'dk', h: 'sa', hour: 'sa', hours: 'sa', sa: 'sa', saat: 'sa', d: 'gun', day: 'gun', days: 'gun', g: 'gun', gun: 'gun', w: 'hafta', week: 'hafta', weeks: 'hafta', hafta: 'hafta', ay: 'ay', month: 'ay', months: 'ay' };

// Konusma dilindeki yazimlar tek bicime: "3te" -> "3'te", "9 bucukta" -> "9:30", "5e ceyrek kala" -> "4:45",
// "24.01.2027" ve "24/1" -> "24 ocak 2027"; gunun hangi yarisi soylenmediyse 1-6 arasi ogleden sonradir (gunduz())
const gunduz = (h, t) => (h >= 1 && h <= 6 && !/\b(sabah|gece|morning|night|am|pm)\b/.test(t) ? h + 12 : h);
const yaz = (h, mi) => { const d = ((h * 60 + mi) % 1440 + 1440) % 1440; return `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`; };
function duzelt(t0) {
  let t = t0;
  t = t.replace(/\b(\d{1,2})[./](\d{1,2})[./]((?:19|20)\d\d)\b|\b(\d{1,2})\/(\d{1,2})\b/g, (tam, a, b, y, c, d) => {
    const g = +(a || c), ay = +(b || d);
    if (tam === '24/7' || ay < 1 || ay > 12 || g < 1 || g > 31 || (ingilizce() && g <= 12 && g !== ay)) return tam; // 3/9: ay mi gun mu belli degil
    return `${g} ${AYLAR[ay - 1][0]}${y ? ` ${y}` : ''}`;
  });
  t = t.replace(/\b(\d{1,2})'?\s?(?:y?[eai]|y?u)\s+(ceyrek|\d{1,2})\s+(kala|var|gece|geciyor)\b/g, (m, h, dk, yon) => yaz(gunduz(+h, t.replace(m, ' ')) + (/\b(aksam)\b/.test(t) && +h > 6 && +h < 12 ? 12 : 0), (dk === 'ceyrek' ? 15 : +dk) * (/kala|var/.test(yon) ? -1 : 1)));
  t = t.replace(/\b(\d{1,2})\s+bucuk\s+(?=(?:saat|dakika|hafta)\b)/g, '$1.5 ');
  t = t.replace(/\b(\d{1,2})\s+bucuk(?:'?(?:ta|da))?\b(?!\s+(?:saat|gun|hafta|ay|dakika|lira|tl))/g, (_, h) => yaz(gunduz(+h, t) + (/\b(aksam)\b/.test(t) && +h > 6 && +h < 12 ? 12 : 0), 30));
  // "3 te 1", "15 de": ayri yazilan ek ancak yaninda gun varsa saattir
  if (!/^\d{1,2}\s(de|da|te|ta)$/.test(t)) t = t.replace(/(?<![\d:.'])\b(\d{1,2})\s?(de|da|te|ta)(?=\s|$)/g, "$1'$2");
  if (!/\d/.test(t) && /\s/.test(t)) t = t.replace(/\b(oglen|ogle vakti|ogleyin|noon|midday)\b/g, '12:00');
  return t;
}

// Metinden saati ayirir: { h, mi, kalan }; saat yoksa h null. Birden cok saat ya da gecersiz saat: undefined
function saatAyir(t) {
  let h = null; let mi = 0; let n = 0;
  let kalan = t.replace(/\b(\d{1,2})[:.](\d{2})(?:\s*(am|pm)\b)?(?:'?\s*(?:de|da|te|ta|e|a|ye|ya))?(?![\w.])/g, (_, a, b, ap) => { h = +a; mi = +b; if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; n++; return ' '; });
  if (!n) kalan = kalan.replace(/\b(\d{1,2})\s*(am|pm)\b/g, (_, a, ap) => { h = +a; if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; n++; return ' '; });
  if (!n) kalan = kalan.replace(/(?:\b(saat|at|sabah|ogleden sonra|aksam|gece|morning|evening|afternoon)\s+)(\d{1,2})(?:'?\s*(?:de|da|te|ta))?(?=\s|$)/g, (_, on, a) => { h = on === 'saat' || on === 'at' ? gunduz(+a, t) : +a; n++; return on === 'saat' || on === 'at' ? ' ' : ` ${on} `; });
  if (!n) kalan = kalan.replace(/\b(\d{1,2})'\s*(?:de|da|te|ta)(?=\s|$)/g, (_, a) => { h = gunduz(+a, t); n++; return ' '; });
  if (!n) { const m = kalan.match(/^\s*([a-z]+)\s+(\d{1,2})\s*$/); if (m && (['bugun', 'yarin', 'today', 'tomorrow'].includes(m[1]) || sira(GUNLER, m[1]) >= 0)) { h = gunduz(+m[2], t); n++; kalan = m[1]; } }
  // "gece 11" -> 23; "gece 2" ve "gece 12" hangi gun belli degil
  if (h != null && /\bgece\b/.test(kalan)) { if (h >= 8 && h < 12) h += 12; else if (h < 20) return undefined; }
  // "aksam 8" -> 20, "ogleden sonra 3" -> 15
  if (h != null && h < 12 && /\b(aksam|ogleden sonra|tonight|evening|afternoon|pm)\b/.test(kalan)) h += 12;
  kalan = kalan.replace(/\b(bu|this)\s+(aksam|sabah|evening|morning|afternoon)\b/g, ' bugun ').replace(/\btonight\b/g, ' bugun ').replace(/\b(sabah|aksam|ogleden sonra|gece|evening|morning|afternoon|saat|at|on|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (n > 1 || (h != null && (h > 23 || mi > 59))) return undefined;
  return { h, mi, kalan };
}

export function dogalZaman(metin, now = Date.now(), tz = TZ()) {
  const t = duzelt(sade(metin).replace(/[’`]/g, "'").replace(/,/g, ' ').replace(/\s+/g, ' ').trim());
  if (!t || t.length > 60 || /\bgece yarisi|\bmidnight\b/.test(t)) return null; // hangi gunun gece yarisi belli degil
  // Goreli: "2 saat sonra", "in 3 days", "1 hafta", "yarim saat sonra"
  const g = t.match(/^(?:in\s+)?(\d+(?:\.\d+)?|bir|an?|yarim|half an)\s*([a-z]+)(?:\s+(?:sonra|later|icinde|from now))?$/);
  if (g && BIRIM[g[2]]) {
    const n = { bir: 1, a: 1, an: 1, yarim: 0.5, 'half an': 0.5 }[g[1]] ?? Number(g[1]);
    const b = BIRIM[g[2]];
    if (b === 'dk' || b === 'sa') return now + n * (b === 'dk' ? 60e3 : 3600e3);
    if (!Number.isInteger(n)) return null;
    return yerelIleri(now, b === 'ay' ? { ay: n } : { gun: b === 'hafta' ? n * 7 : n }, tz);
  }
  const s = saatAyir(t);
  if (!s) return null;
  const { h, mi, kalan } = s;
  const bas = gunBasi(now, tz);
  // Gun basi + duvar saati (yaz saati gecisinde de dogru saat)
  const an = (gun) => {
    const b = yerelIleri(bas, { gun }, tz);
    const hedef = h == null ? 86399 : h * 3600 + mi * 60;
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(b + hedef * 1000)).map((x) => [x.type, Number(x.value)]));
    let fark = hedef - (p.hour * 3600 + p.minute * 60 + p.second);
    if (fark > 43200) fark -= 86400; else if (fark < -43200) fark += 86400; // 23:59 gecis gununde ertesi gune tasmasin
    return b + (hedef + fark) * 1000;
  };
  if (!kalan) { if (h == null) return null; const b = an(0); return b > now ? b : an(1); } // yalniz saat: gectiyse yarin
  const sabit = { bugun: 0, today: 0, yarin: 1, tomorrow: 1, 'obur gun': 2, 'yarindan sonra': 2, 'day after tomorrow': 2 }[kalan];
  if (sabit != null) return an(sabit);
  // Haftanin gunu: siradaki; "haftaya sali" gelecek haftanin salisi
  const haftaGunu = new Date(Date.UTC(...new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now).split('-').map((x, i) => (i === 1 ? x - 1 : +x)))).getUTCDay();
  const hg = kalan.match(/^(?:(haftaya|gelecek hafta|next week|bu|this|next|gelecek|onumuzdeki)\s+)?([a-z]+)(?: gunu)?$/);
  const gi = hg ? sira(GUNLER, hg[2]) : -1;
  if (gi >= 0) {
    if (['haftaya', 'gelecek hafta', 'next week'].includes(hg[1])) return an(7 - ((haftaGunu + 6) % 7) + ((gi + 6) % 7));
    const fark = (gi - haftaGunu + 7) % 7;
    return fark === 0 && (hg[1] === 'next' || hg[1] === 'gelecek' || an(0) <= now) ? an(7) : an(fark);
  }
  // "ayin 5i", "ayin 20'sinde": gectiyse gelecek ay
  const ag = kalan.match(/^(?:bu |her )?ayin\s+(\d{1,2})'?(?:s?[iu]n?(?:de|da)?|n?[iu]n?(?:de|da)?)?$/);
  if (ag && !kalan.startsWith('her')) {
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now).split('-').map(Number);
    const ay = +ag[1] < d || (+ag[1] === d && h != null && an(0) <= now) ? m : m - 1;
    const hedef = new Date(Date.UTC(y, ay, +ag[1]));
    return +ag[1] >= 1 && hedef.getUTCDate() === +ag[1] ? an((hedef - Date.UTC(y, m - 1, d)) / 86400e3) : null;
  }
  // "15 Ocak", "15 Ocak 2027", "January 15", "20.01": yil yoksa siradaki
  const a = kalan.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:'?[a-z]{1,3})?(?:\s+(\d{4}))?$/) || (() => { const m = kalan.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?$/); return m && [m[0], m[2], m[1], m[3]]; })();
  if (a) {
    const ay = sira(AYLAR, a[2]);
    if (ay < 0) return null;
    const [y0, m0, d0] = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now).split('-').map(Number);
    const fark = (y) => (Date.UTC(y, ay, +a[1]) - Date.UTC(y0, m0 - 1, d0)) / 86400e3;
    let y = a[3] ? +a[3] : y0;
    if (!a[3] && fark(y) < 0) y++;
    if (new Date(Date.UTC(y, ay, +a[1])).getUTCDate() !== +a[1]) return null; // 30 Subat
    return an(fark(y));
  }
  return null;
}

// "yarin 15:00 disci" / "disci yarin 15:00" -> { baslik: 'disci', due }. Zaman bulunamazsa due null, baslik aynen.
// Yalniz gun adi ("Cuma namazi", "Pazar alisverisi") basligin parcasi olabilir: gun alinir, baslik kisaltilmaz.
export function zamaniAyir(metin, now = Date.now(), tz = TZ()) {
  const s = String(metin ?? '').replace(/\s+/g, ' ').trim();
  const k = s.split(' ');
  const yok = { baslik: s, due: null };
  if (k.length < 2) return yok;
  for (let n = Math.min(6, k.length - 1); n > 0; n--) {
    for (const [z, b] of [[k.slice(0, n), k.slice(n)], [k.slice(-n), k.slice(0, -n)]]) {
      const zaman = z.join(' ');
      // Sure basliga aittir ("30 dk kosu", "2 saat ders"): yalniz "sonra/later/in" ile zaman olur
      if (/^\d+(?:[.,]\d+)?\s*\p{L}+$/u.test(zaman) && BIRIM[sade(zaman).replace(/^[\d.,\s]+/, '')]) continue;
      if (/\bgece$/.test(sade(zaman)) && /^yarisi/.test(sade(b[0]))) continue; // "yarın gece yarısı": gece yarisi bolunmez
      if (/^(bir|an?)\s/i.test(zaman) && !/(sonra|later|now)$/i.test(zaman)) continue;
      const due = dogalZaman(zaman, now, tz);
      if (due == null) continue;
      const gunAdi = n === 1 && sira(GUNLER, sade(zaman)) >= 0;
      return { baslik: gunAdi ? s : b.join(' ').replace(/^[\s,:–-]+|[\s,:–-]+$/g, '') || s, due };
    }
  }
  return yok;
}
