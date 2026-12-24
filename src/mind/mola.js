// "Ne zaman" (SENESCHAL.md 3.2): acil olmayan bir seyi odaklanmis sahibine hemen soylemek onu boler.
// Zihin sahibine_soyle'da ne_zaman: 'mola' secerse soz burada bekler; sahibi ilk arasini verince (uygulama degistirir,
// kisa ara verir, bilgisayardan kalkar) ya da en gec suresi dolunca soylenir. Odaklanmamissa hemen soylenir.
// Odak: ayni uygulama en az ODAK_DK dakikadir onde ve sahibi basinda. Pencere basligi, icerik bilinmez.
export const ODAK_DK = 20;
export const EN_GEC_DK = 120;
const ANAHTAR = 'mola_bekleyen';
export const ESKI_MS = 12 * 3600e3;
import { TZ } from '../core/zaman.js';

// Bekleyen soz yazildigi gunden sonra soylenirse goreli zaman bayatlar ("yarin juri var" ertesi sabah: juri bugun).
// Bir gun kaydiysa goreli kelimeler kaydirilir; daha fazlaysa basina ne zaman yazildigi eklenir.
const gun = (ts) => new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ() });
const KAYDIR = [['yarınki', 'bugünkü'], ['yarın', 'bugün'], ['bugünkü', 'dünkü'], ['bugün', 'dün'], ['bu akşam', 'dün akşam'], ['bu gece', 'dün gece'], ['bu sabah', 'dün sabah']];
export function zamanKaydir(metin, yazildi, now) {
  const fark = Math.round((Date.parse(gun(now)) - Date.parse(gun(yazildi))) / 86400e3);
  if (!(fark >= 1)) return metin;
  if (fark > 1) return `(${fark} gün önce yazılmıştı) ${metin}`;
  // Tek geciste: "yarin"->"bugun" olduktan sonra "bugun"->"dun" olmasin
  const re = new RegExp(`(?<!\\p{L})(${KAYDIR.map(([a]) => a).join('|')})(?!\\p{L})`, 'giu');
  return String(metin).replace(re, (m) => {
    const y = KAYDIR.find(([a]) => a === m.toLocaleLowerCase('tr'))?.[1] ?? m;
    return m[0] === m[0].toLocaleUpperCase('tr') && m[0] !== m[0].toLocaleLowerCase('tr') ? y[0].toLocaleUpperCase('tr') + y.slice(1) : y;
  });
}

// Saf: onceki odak + simdiki olcum -> yeni odak ve "mola mi" (odaktan cikis)
export function odakAdim(onceki = null, { now, idle, app }) {
  const basinda = idle != null && idle < 120;
  if (!basinda || !app) return { odak: null, mola: Boolean(onceki && onceki.app && now - onceki.since >= ODAK_DK * 60e3) };
  if (onceki?.app === app) return { odak: onceki, mola: false };
  return { odak: { app, since: now }, mola: Boolean(onceki?.app && now - onceki.since >= ODAK_DK * 60e3) };
}

export const odaktaMi = (odak, now) => Boolean(odak?.app && now - odak.since >= ODAK_DK * 60e3);

export function bekleyenler(store) { return store.get(ANAHTAR, []) || []; }

// Bugunun (gectiyse yarinin) aksam saati, sahibinin saat diliminde
export function aksamZamani(now, saat = 20) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ(), hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const yerelSimdi = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  const fark = yerelSimdi - Math.floor(now / 60e3) * 60e3; // saat dilimi farki
  let hedef = Date.UTC(+p.year, +p.month - 1, +p.day, saat, 0) - fark;
  if (hedef <= now) hedef += 86400e3;
  return hedef;
}

// Metinde bugun icin gecen, henuz gelmemis ilk saat (ms). Oncesinde yarin, gun ya da ay adi olan saat bugunun degildir.
const BASKA_GUN = /(yarın|ertesi|dün|haftaya|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|tomorrow|yesterday)/iu;
export function bugunkuSaat(metin, now) {
  let en = null;
  for (const cumle of String(metin).split(/(?<=[.!?;])\s+|\n/u)) {
    for (const m of cumle.matchAll(/(?<![\d.,:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/gu)) {
      if (BASKA_GUN.test(cumle.slice(0, m.index))) continue;
      const gece = aksamZamani(now, 0) - 86400e3; // bugunun basi, sahibin saat diliminde
      const t = gece + (Number(m[1]) * 60 + Number(m[2])) * 60e3;
      if (t > now && (en === null || t < en)) en = t;
    }
  }
  return en;
}

// Kalan sure soylendigi ana gore: "50 dakika kaldı" 20 dakika bekleyince "30 dakika kaldı"; suresi gectiyse yazildigi saat eklenir
export function kalanDuzelt(metin, yazildi, now) {
  const gecen = Math.round((now - yazildi) / 60e3);
  if (gecen < 5) return metin;
  let bayat = false;
  const yeni = String(metin).replace(/(?<![\d.,:])(\d{1,3}) (dakika|dk|saat)(?= (?:kaldı|sonra|var)(?!\p{L}))/giu, (hepsi, n, birim) => {
    const kalan = Number(n) * (/saat/i.test(birim) ? 60 : 1) - gecen;
    if (kalan <= 0) { bayat = true; return hepsi; }
    return kalan >= 60 && kalan % 60 === 0 ? `${kalan / 60} saat` : kalan > 90 ? `${Math.floor(kalan / 60)} saat ${kalan % 60} dakika` : `${kalan} dakika`;
  });
  if (!bayat) return yeni;
  const saat = new Date(yazildi).toLocaleTimeString('tr-TR', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' });
  return `(${saat} için yazılmıştı) ${metin}`;
}

// Dogrudan soylenen mesaj bekleyenlerden birini de anlatmissa bekleyen duser. Yalniz ayni tutar geciyorsa (Persona 17: ayni
// harcama ayni dakikada iki mesajla soruldu): benzer cumle baska bir haber olabilir, tutar ise olayin kendisidir.
const tutarlar = (t) => (String(t).match(/\d[\d.]*(?:,\d{2})?(?=\s*(?:TL|₺|lira))/giu) || []).map((x) => x.replace(/\./g, ''));
const kokler = (t) => new Set((String(t).toLocaleLowerCase('tr').match(/\p{L}{4,}/gu) || []).map((w) => w.slice(0, 5)));
export function ayniTutar(yeni, eski) {
  const t = tutarlar(eski), y = new Set(tutarlar(yeni));
  if (!t.length || !t.every((x) => y.has(x))) return false;
  const e = [...kokler(eski)], k = kokler(yeni);
  const ortak = e.filter((w) => k.has(w)).length;
  return ortak >= 3 && ortak / e.length >= 0.25;
}
export function soylendi(store, mesaj) {
  const l = bekleyenler(store);
  if (!l.length) return 0;
  const kalan = l.filter((b) => !ayniTutar(mesaj, b.mesaj));
  if (kalan.length !== l.length) store.set(ANAHTAR, kalan);
  return l.length - kalan.length;
}

// aksam: sahibin "aksam toplu soyle" dedigi turden soz; molayi beklemez, aksam saatinde toplu gider (12 saat bayatlama kurali yok)
export function birak(store, { mesaj, yol = 'yaz', olay = null, enGecDk = null, aksam = false }) {
  const now = store.now();
  const dk = Math.max(10, Math.min(8 * 60, Number(enGecDk) || EN_GEC_DK));
  let son = aksam ? aksamZamani(now) : now + dk * 60e3;
  // Mesajda bugun icin bir saat geciyorsa o saatten once soylenir (Persona 17: "17:00'ye 50 dakika kaldı" 19:00'da gitti).
  // Sahibin actigi odak oturumu (enGecDk verilir) bundan etkilenmez.
  const anilan = aksam || enGecDk ? null : bugunkuSaat(mesaj, now);
  if (anilan) son = Math.min(son, Math.max(now, anilan - 15 * 60e3));
  const liste = [...bekleyenler(store), { mesaj: String(mesaj).slice(0, 2000), yol, olay, ts: now, son, ...(aksam ? { aksam: true } : {}) }].slice(-30);
  store.set(ANAHTAR, liste);
  return liste.length;
}

// Teslim edilecekler: mola geldiyse hepsi, gelmediyse yalniz suresi dolanlar. Kalanlar saklanir.
export function teslimAl(store, { mola = false, now = store.now() } = {}) {
  const liste = bekleyenler(store);
  if (!liste.length) return [];
  const al = liste.filter((b) => b.son <= now || (mola && !b.aksam));
  if (!al.length) return [];
  store.set(ANAHTAR, liste.filter((b) => !al.includes(b)));
  // 12 saatten eski soz bayattir ("14:00'te vardiyan var" ertesi gun): soylenmez
  return al.filter((b) => b.aksam || now - b.ts <= ESKI_MS).map((b) => ({ ...b, mesaj: zamanKaydir(kalanDuzelt(b.mesaj, b.ts, now), b.ts, now) }));
}

// Molada birden cok soz birikmisse tek mesaj (art arda bildirim yagmasin). Hepsi sesliyse sesli; tek kaynak varsa o.
export function birlestir(al = []) {
  if (al.length <= 1) return al[0] || null;
  const kaynaklar = new Set(al.map((b) => b.olay?.source || null));
  return {
    mesaj: [al.every((b) => b.aksam) ? 'Gün içinde biriktirdiklerim:' : 'Sen çalışırken birkaç şey birikti:', ...al.map((b) => `• ${b.mesaj}`)].join('\n'),
    yol: al.every((b) => b.yol === 'sesli') ? 'sesli' : 'yaz',
    olay: kaynaklar.size === 1 ? al[0].olay : null,
  };
}

// Bekleyen soz yetki kapisini atlamaz: "sus"ta ve sessiz saatte soylenmez, bekler (suresi dolsa da)
export const tutulsunMu = (gate) => Boolean(gate?.muted || gate?.inQuietHours?.());
