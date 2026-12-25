// "Mart'ı özetle", "bu yıl neler oldu", "what happened last month": sorulan donem ve o donemin kayitlari.
// Ozet yalniz sahibin mesajlarindan bir ornekle yapilinca ameliyat, seyahat gibi onemli seyler atlaniyordu (B50):
// o donemde ogrenilenler, gundem, takvim ve one cikan olaylar da tarih sirasiyla verilir.
import { TZ } from '../core/zaman.js';
import { tzToUtc } from '../senses/ical.js';

const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
// "may" ve "march" gunluk sozcuk de: onlar yalniz "in may", "last march", "may 2027" diye gecerse ay sayilir
const MONTHS = ['january', 'february', '(?:in|last|since|during) march|march(?= 20\\d\\d)', 'april', '(?:in|last|since|during) may|may(?= 20\\d\\d)', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const OZET = /özet|neler|ne oldu|ne yaptı|nasıl geç|değerlendir|summar|recap|review|what happened|what did/u;

export function donemCoz(metin, now) {
  const kucuk = String(metin || '').toLocaleLowerCase('tr');
  const latin = String(metin || '').toLowerCase();
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now)).map((x) => [x.type, Number(x.value)]));
  const gece = (y, mo, d = 1) => tzToUtc({ y, mo, d, h: 0, mi: 0, s: 0 }, TZ());
  const bas = (n) => gece(Math.floor((n - 1) / 12), ((n - 1) % 12) + 1);
  const aralik = (ilk, son) => ({ bas: ilk, son: Math.min(son, now + 1) });
  const gecer = (re) => new RegExp(`(?<!\\p{L})(?:${re})`, 'u').test(kucuk) || new RegExp(`(?<!\\p{L})(?:${re})`, 'u').test(latin);
  const yilYazili = Number((kucuk.match(/\b(20\d\d)\b/) || [])[1]) || null;

  // Ay adlari: en erken ayin basi – en gec ayin sonu. Yil yazmiyorsa gelecekteki ay gecen yil sayilir.
  const aylar = AYLAR.map((a, i) => (gecer(a) || gecer(`(?:${MONTHS[i]})(?!\\p{L})`) ? i + 1 : 0)).filter(Boolean);
  if (aylar.length) {
    const ayYil = (a) => yilYazili || (a > p.month ? p.year - 1 : p.year);
    const s = aylar.map((a) => ayYil(a) * 12 + a);
    return aralik(bas(Math.min(...s)), bas(Math.max(...s) + 1));
  }
  const bu = p.year * 12 + p.month;
  if (gecer('geçen ay(?!\\p{L})|last month')) return aralik(bas(bu - 1), bas(bu));
  if (gecer('bu ay(?!\\p{L})|this month')) return aralik(bas(bu), bas(bu + 1));
  // Hafta pazartesi baslar; gun hesabi takvim gunuyle (yaz saati gecisinde kaymaz)
  const haftaGunu = (new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() + 6) % 7;
  const gun = (fark) => { const d = new Date(Date.UTC(p.year, p.month - 1, p.day + fark)); return gece(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
  if (gecer('geçen hafta(?!\\p{L})|last week')) return aralik(gun(-haftaGunu - 7), gun(-haftaGunu));
  if (gecer('bu hafta(?!\\p{L})|this week')) return aralik(gun(-haftaGunu), gun(7 - haftaGunu));
  if (gecer('geçen (?:yıl|sene)|last year')) return aralik(gece(p.year - 1, 1), gece(p.year, 1));
  if (gecer('bu (?:yıl|sene)|this year')) return aralik(gece(p.year, 1), gece(p.year + 1, 1));
  // Yalniz yil ("2027 özeti", "yılımı özetle"): ozet istendigi belliyse
  if (OZET.test(kucuk) && yilYazili && yilYazili <= p.year) return aralik(gece(yilYazili, 1), gece(yilYazili + 1, 1));
  if (OZET.test(kucuk) && gecer('yıl|sene(?!\\p{L})|year')) return aralik(gece(p.year, 1), gece(p.year + 1, 1));
  return null;
}

const duz = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

// En cok n oge: donem esit parcalara bolunur, her parcadan en degerlisi alinir (bir aya yigilmasin)
function yay(liste, n, { bas, son }, deger) {
  if (liste.length <= n) return liste;
  const kova = new Map();
  for (const x of liste) {
    const k = Math.min(n - 1, Math.floor(((x.ts - bas) / Math.max(1, son - bas)) * n));
    if (!kova.has(k) || deger(x) > deger(kova.get(k))) kova.set(k, x);
  }
  const secili = new Set(kova.values());
  // Bos parcalarin yerine kalanlarin en degerlileri
  for (const x of [...liste].sort((a, b) => deger(b) - deger(a))) { if (secili.size >= n) break; secili.add(x); }
  return liste.filter((x) => secili.has(x));
}

// Donemin metni (satirlar); kayit yoksa []
export function donemBlok(store, donem, { whenText, disIcerik }) {
  const { bas, son } = donem;
  const al = (sql, ...a) => store.db.prepare(sql).all(...a);
  const gunAd = (t) => new Date(t).toLocaleDateString('tr-TR', { timeZone: TZ(), day: 'numeric', month: 'long', year: 'numeric' });
  const out = [];
  const bolum = (baslik, satirlar) => { if (satirlar.length) out.push(baslik, ...satirlar, ''); };

  const hepsi = al("SELECT ts, text FROM messages WHERE role = 'sahip' AND ts >= ? AND ts < ? AND length(text) >= 12 ORDER BY ts", bas, son);
  // Birebir ayni soz bir kez yazilir: yer kaplamasin, tekrarlari sayilmasin
  const gorulen = new Set();
  const farkli = hepsi.filter((m) => { const k = duz(m.text, 200).toLocaleLowerCase('tr'); if (gorulen.has(k)) return false; gorulen.add(k); return true; });
  const sozler = yay(farkli, 60, donem, (m) => Math.min(300, m.text.length));
  bolum(`Bu dönemde sahibinin söyledikleri (${gunAd(bas)} – ${gunAd(Math.min(son - 1, store.now()))}, tarih sırasıyla; özet bunlara dayanır${sozler.length < hepsi.length ? `; ${hepsi.length} mesajdan seçilmiş ${sozler.length} tanesi, buradan "kaç kez" sayılmaz` : ''}):`, sozler.map((m) => `- [${whenText(m.ts)}] ${duz(m.text, 160)}`));
  bolum('Bu dönemde giden:', al("SELECT ts, args FROM actions WHERE status = 'yapildi' AND tool IN ('baskasina_mesaj', 'eposta_gonder') AND ts >= ? AND ts < ? ORDER BY ts LIMIT 30", bas, son)
    .map((a) => { let g = {}; try { g = JSON.parse(a.args || '{}'); } catch { /* bozuk kayit */ } return `- [${whenText(a.ts)}] ${g.kisi || g.kime || ''}: ${duz(g.mesaj || g.konu, 160)}`; }));

  const anilar = yay(al("SELECT COALESCE(ilk_ts, ts) AS ts, subject, text, weight, kind FROM memories WHERE COALESCE(ilk_ts, ts) >= ? AND COALESCE(ilk_ts, ts) < ? AND core = 0 AND kind != 'tepki' ORDER BY 1", bas, son), 40, donem, (m) => (m.kind === 'olay' ? 2 : 0) + Number(m.weight || 1));
  bolum('Bu dönemde öğrendiklerin:', anilar.map((m) => `- [${gunAd(m.ts)}] ${duz(m.text, 200)}`));
  bolum('Bu dönemin gündemi:', al("SELECT title, due, status FROM agenda WHERE status != 'iptal' AND due >= ? AND due < ? ORDER BY due LIMIT 40", bas, son).map((g) => `- [${whenText(g.due)}] ${duz(g.title, 120)}${g.status === 'bitti' ? ' (bitti)' : ''}`));
  bolum('Bu dönemin takvimi:', (store.get('takvim', null)?.items || []).filter((i) => i.start >= bas && i.start < son).sort((a, b) => a.start - b.start).slice(0, 40)
    .map((i) => `- [${whenText(i.start)}] ${duz(i.title, 120)}${i.location ? ` · ${duz(i.location, 60)}` : ''}`));
  // Sahibine haber verilen onemli olaylar: baskasinin sozudur, ozet icin veri
  const olaylar = yay(al("SELECT ts, source, text, salience FROM events WHERE status = 'dusunuldu' AND salience >= 8 AND kind != 'sahip_mesaji' AND source NOT IN ('kendim', 'ritim', 'gorunum', 'beklenti') AND ts >= ? AND ts < ? ORDER BY ts", bas, son), 25, donem, (e) => Number(e.salience));
  bolum('Bu dönemde öne çıkan olaylar:', olaylar.length ? [disIcerik('olaylar', olaylar.map((e) => `- [${gunAd(e.ts)}] ${e.source}: ${duz(e.text.split('sohbetin öncesi:')[0], 180)}`).join('\n'))] : []);
  return out;
}
