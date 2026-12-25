// Duyu: takvim (Google Takvim'in "iCal bicimindeki gizli adresi"; salt okunur, OAuth yok).
// Belli araliklarla adres(ler)i ceker, onumuzdeki 60 gunun etkinliklerini depoya yazar (baglam ve takvim_oku
// buradan okur). Ilk esitlemede eskileri sel gibi akitmaz; sonra yeni eklenen ya da saati degisen etkinlikler
// ve bir saat icinde baslayacak olanlar olay olur. Ne yapacagina zihin karar verir.
import { parseIcs, expand, tzToUtc } from './ical.js';
import { ayar } from '../core/ayar.js';
import { TZ, saatsizMi, sonrakiTekrar, tekrarAdi } from '../core/zaman.js';
import { trFold } from '../core/db.js';
import { calTimeText as timeText, calItemText as itemText } from '../mind/context.js';

const DAY = 86400e3;
const WINDOW_DAYS = 60;
const soonMs = () => ayar('takvim.hatirlatDakika') * 60e3; // Ayarlar > Takvim

// Adres gizlidir: hata metinlerinde ve kayitlarda asla tam hali gecmez
export const maskUrl = (u) => String(u).replace(/(\/ical\/)[^/]+/, '$1…').replace(/private-[^/]+/, 'private-…');

export function parseUrls(raw) {
  return String(raw || '').split(/[,\s]+/).map((u) => u.trim().replace(/^webcal:\/\//i, 'https://')).filter((u) => /^https:\/\//i.test(u));
}

export { itemText };

// Turkiye saatine gore gun araligi: bugunden gunSonra gun sonra baslayan, gun gunluk [from, to)
export function dayRange(now, gunSonra = 0, gun = 1) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const base = { y: +p.year, mo: +p.month, d: +p.day + Math.trunc(gunSonra) };
  return { from: tzToUtc(base), to: tzToUtc({ ...base, d: base.d + Math.max(1, Math.trunc(gun)) }) };
}

// Seneschal'in kendi takvimi: Google etkinlikleri, gundem kalemleri ve kendine biraktigi hatirlatmalar tek listede.
// Sohbetteki takvim karti ve Takvim ekrani buradan cizilir; model bu listeyi yazmaz.
export function calendarItems(store, from, to, now = store.now()) {
  const out = [];
  for (const i of store.get('takvim', null)?.items || []) {
    if (i.end > from && i.start < to) out.push({ tur: 'etkinlik', baslik: i.title, bas: i.start, bit: i.end, tumGun: Boolean(i.allDay), yer: i.location || null, takvim: i.calendar || null, aciklama: i.description || null, tekrar: Boolean(i.recurring) });
  }
  const today = from <= now && now < to;
  for (const a of store.openAgenda(200)) {
    if (!a.due) continue;
    if (a.due >= from && a.due < to) out.push({ tur: 'gundem', id: a.id, baslik: a.title, bas: a.due, not: a.note || null, ...(saatsizMi(a.due) ? { tumGun: true, saatsiz: true } : {}) }); // uydurma 23:59 gosterilmez
    else if (today && a.due < from) out.push({ tur: 'gecikmis', id: a.id, baslik: a.title, bas: a.due, not: a.note || null });
  }
  // Sahibine giden hatirlatma giden metniyle, ic not ozetiyle gorunur; tekrarlayan her gununde yer alir
  for (const n of store.openIntentions()) {
    const bitis = n.tekrar && n.bitis ? n.bitis : Infinity;
    for (let t = n.due; t && t < to && t <= bitis; t = n.tekrar ? sonrakiTekrar(t, n.tekrar) : null) {
      if (t >= from) out.push({ tur: 'hatirlatma', id: n.id, baslik: n.sahibine || n.ozet || n.text, bas: t, ...(n.tekrar ? { tekrar: tekrarAdi(n.tekrar) } : {}) });
    }
  }
  const rank = (x) => (x.tur === 'gecikmis' ? 0 : x.tumGun ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b) || a.bas - b.bas);
}

// Model icin kisa metin (karti olmayan kanallarda liste olarak da kullanilir)
export function calendarText(items) {
  if (!items.length) return 'Bu aralıkta takvimde bir şey yok.';
  const t = (ms) => new Date(ms).toLocaleString('tr-TR', { timeZone: TZ(), weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const g = (ms) => new Date(ms).toLocaleDateString('tr-TR', { timeZone: TZ(), weekday: 'short', day: 'numeric', month: 'short' });
  const label = { etkinlik: '', gundem: ' [gündem]', gecikmis: ' [gecikmiş]', hatirlatma: ' [hatırlatma]' };
  return items.map((i) => `- ${i.saatsiz || (i.tur === 'gecikmis' && saatsizMi(i.bas)) ? `${g(i.bas)} (saati belli değil)` : i.tumGun ? `${g(i.bas)}${i.bit - i.bas > 36 * 3600e3 ? ` – ${g(i.bit - 1)}` : ''} tüm gün` : t(i.bas)} · ${i.baslik}${label[i.tur]}${i.yer ? ` · ${i.yer}` : ''}`).join('\n');
}

// Sik yapilan yanlis: tarayici adres cubugundaki ya da gomme adresi yapistirmak. Cekmeden once soyle.
const WRONG = "Bu adres takvimin tarayıcıdaki adresi, iCal adresi değil. Google Takvim → takviminin yanındaki ⋮ → Ayarlar ve paylaşım → en altta \"Takvimi entegre et\" → \"iCal biçiminde gizli adres\"i kopyala (…/calendar/ical/…/private-…/basic.ics).";
export function urlProblem(u) {
  let x;
  try { x = new URL(u); } catch { return 'Bu bir adres değil.'; }
  if (/(^|\.)calendar\.google\.com$/i.test(x.hostname) && !/\/calendar\/ical\//i.test(x.pathname)) return WRONG;
  return null;
}

// Kaldirilan ya da tasinan etkinlik icin kurulmus acik hatirlatmalar: olayla birlikte gosterilir, yoksa iptal olan
// randevu icin de calar. Eslesme: etkinlikten en cok iki gun once - bitisi arasi ve basliktan ortak bir kelime.
export function bagliHatirlatmalar(store, it) {
  const kok = (s) => new Set((trFold(s).match(/[\p{L}\p{N}]{3,}/gu) || []).map((k) => k.slice(0, 5)));
  const baslik = kok(it.title);
  const acik = (store?.openIntentions?.() || []).filter((n) => n.due >= it.start - 2 * DAY && n.due <= Math.max(it.end, it.start) && [...kok(`${n.sahibine || ''} ${n.text || ''}`)].some((k) => baslik.has(k)));
  if (!acik.length) return '';
  return ` Eski hâline göre kurduğun hatırlatma hâlâ açık ve çalacak: ${acik.slice(0, 3).map((n) => `#${n.id} (${timeText({ start: n.due, end: n.due })}) "${String(n.sahibine || n.text).slice(0, 80)}"`).join('; ')}. Onu kapatmak sahibinin kararı: değişikliği haber ver, hatırlatma kalksın mı diye sor.`;
}

export class Calendar {
  constructor({ settings, bus, store, fetchFn = (...a) => fetch(...a), now = () => Date.now(), onStatus = () => {} }) {
    Object.assign(this, { settings, bus, store, fetchFn, now, onStatus });
    this.timer = null;
    this.soonTimer = null;
    this.busy = false;
    this.state = { ok: null, error: null, last: null };
  }

  status(s) { this.state = s; this.onStatus(s); }

  get cfg() { return this.settings.get().calendar; }
  get urls() { return parseUrls(this.cfg.icalUrl); }
  get ready() { return this.urls.length > 0; }

  start() {
    this.stop();
    if (!this.ready) { this.status({ ok: null, error: null, last: null }); return; }
    const every = Math.max(5, this.cfg.checkMinutes) * 60e3;
    this.timer = setInterval(() => this.sync().catch(() => {}), every);
    this.soonTimer = setInterval(() => { try { this.checkSoon(); } catch { /* sonraki dakika */ } }, 60e3);
    this.timer.unref?.();
    this.soonTimer.unref?.();
    this.sync().catch(() => {});
  }

  stop() { clearInterval(this.timer); clearInterval(this.soonTimer); this.timer = this.soonTimer = null; }

  async fetchOne(url) {
    let res;
    try { res = await this.fetchFn(url, { signal: AbortSignal.timeout(20000), headers: { Accept: 'text/calendar' } }); } catch (e) { throw new Error(`${maskUrl(url)} alınamadı (${e.name === 'TimeoutError' ? 'zaman aşımı' : e.message})`); }
    if (res.status === 404 || res.status === 401 || res.status === 403) throw new Error('Takvim adresi geçersiz (adres sıfırlanmış olabilir; yenisini Ayarlar → Takvim\'e yapıştır).');
    if (!res.ok) throw new Error(`Takvim alınamadı (HTTP ${res.status}).`);
    const text = await res.text();
    // Google giris sayfasina yonlendirdiyse adres gizli iCal adresi degildir
    if (/accounts\.google\.com/i.test(res.url || '')) throw new Error(WRONG);
    if (!/BEGIN:VCALENDAR/.test(text)) throw new Error('Bu adres bir takvim döndürmedi (iCal biçiminde gizli adres olmalı).');
    return parseIcs(text);
  }

  async sync() {
    if (!this.ready) throw new Error('Takvim bağlı değil (Ayarlar → Takvim).');
    if (this.busy) return { ok: true, yeni: 0 };
    this.busy = true;
    try {
      const now = this.now();
      const from = now - DAY;
      const until = now + WINDOW_DAYS * DAY;
      const items = [];
      const names = [];
      for (const url of this.urls) {
        const bad = urlProblem(url);
        if (bad) throw new Error(bad);
        const events = await this.fetchOne(url);
        names.push(events[0]?.calendar || 'Takvim');
        items.push(...expand(events, from, until));
      }
      items.sort((a, b) => a.start - b.start);
      const prev = this.store.get('takvim', null);
      // Adres eklenip cikarildiysa kaybolanlar iptal degildir
      const ayniAdres = prev?.takvimler?.length === names.length;
      const yeni = prev ? this.diff(prev, items, now, ayniAdres ? until : -Infinity) : 0;
      // Depoya en fazla 400 yazilir; kesildiyse pencere sonu son saklanan etkinlikte biter (otesi diff'te "yeni" sayilmaz)
      const kept = items.slice(0, 400);
      const storedUntil = items.length > kept.length ? kept.at(-1).start - 1 : until;
      this.store.set('takvim', { at: now, until: storedUntil, takvimler: names, items: kept });
      this.status({ ok: true, error: null, last: now, count: items.filter((i) => i.end >= now).length, takvimler: names });
      return { ok: true, yeni, count: items.length };
    } catch (e) {
      this.status({ ok: false, error: e.message, last: this.now() });
      throw e;
    } finally { this.busy = false; }
  }

  // Gelecekteki etkinliklerde ne degisti: yeni, tasinan, adi ya da yeri degisen, kaldirilan (iptal). Onceki pencerenin
  // disinda kalan "yeni" sayilmaz. Tekrarlayan bir dizinin ayni degisikligi tek olaydir.
  diff(prev, items, now, until = Infinity) {
    const before = new Map(prev.items.map((i) => [i.key, i]));
    const after = new Set(items.map((i) => i.key));
    // Kaybolanlar (uid -> liste): ayni uid'li yeni ornek varsa tasinmistir, kalani kaldirilmistir
    const kayip = new Map();
    for (const i of prev.items) if (!after.has(i.key) && i.start >= now && i.start <= until) kayip.set(i.uid, [...(kayip.get(i.uid) || []), i]);
    const tekil = new Map(prev.items.filter((i) => !i.recurring).map((i) => [i.uid, i]));
    const olaylar = [];
    const soylenen = new Set();
    const yer = (i) => (i.location ? ` · ${i.location}` : '');
    for (const it of items) {
      if (it.start < now || it.start > prev.until) continue;
      const ayni = before.get(it.key);
      if (ayni) {
        const ad = ayni.title !== it.title;
        const konum = (ayni.location || '') !== (it.location || '');
        const imza = `${it.uid}|${it.title}|${it.location || ''}`;
        if ((!ad && !konum) || soylenen.has(imza)) continue;
        soylenen.add(imza);
        const ne = [ad ? `adı "${ayni.title}" idi` : '', konum ? `yeri ${ayni.location ? `"${ayni.location}" yerine ` : ''}${it.location ? `"${it.location}"` : 'artık yazmıyor'}` : ''].filter(Boolean).join('; ');
        olaylar.push({ kind: 'etkinlik_degisti', text: `Takvimde değişiklik: "${it.title}" (${timeText(it)}): ${ne}`, data: it });
        continue;
      }
      const adaylar = kayip.get(it.uid) || [];
      const yakin = adaylar.reduce((e, i) => (!e || Math.abs(i.start - it.start) < Math.abs(e.start - it.start) ? i : e), null);
      const old = (!it.recurring && tekil.get(it.uid)) || yakin;
      if (yakin) kayip.set(it.uid, adaylar.filter((i) => i !== yakin));
      olaylar.push(old
        ? { kind: 'etkinlik_degisti', text: `Takvimde değişiklik: "${it.title}" ${timeText(old)} yerine ${timeText(it)}${yer(it)}${old.start === it.start ? '' : bagliHatirlatmalar(this.store, old)}`, data: it }
        : { kind: 'yeni_etkinlik', text: `Takvime yeni etkinlik eklendi: ${itemText(it)}`, data: it });
    }
    // Hic ortak etkinlik yoksa baska bir takvim baglanmistir: eskilerin hepsi "iptal" sayilmaz
    const ayniTakvim = prev.items.some((i) => after.has(i.key));
    const uidler = new Set(items.filter((i) => i.start >= now).map((i) => i.uid));
    if (ayniTakvim) for (const [uid, liste] of kayip) {
      if (!liste.length || (!liste[0].recurring && uidler.has(uid))) continue;
      const [ilk] = liste;
      olaylar.push({ kind: 'etkinlik_kaldirildi', text: `Takvimden kaldırıldı (iptal olmuş olabilir): ${itemText(ilk)}${liste.length > 1 ? ` ve sonraki ${liste.length - 1} tekrarı` : ''}${bagliHatirlatmalar(this.store, ilk)}`, data: ilk });
    }
    for (const o of olaylar.slice(0, 10)) this.bus.publish({ source: 'takvim', ...o });
    const m = olaylar.length - 10;
    if (m > 0) this.bus.publish({ source: 'takvim', kind: 'yeni_etkinlik', text: `Takvimde ${m} etkinlik daha eklendi ya da değişti`, data: { kalan: m } });
    return Math.min(10, olaylar.length) + (m > 0 ? 1 : 0);
  }

  // Saatli bir etkinlik bir saat icinde basliyorsa bir kez olay olur (hatirlatip hatirlatmamaya zihin karar verir)
  checkSoon() {
    const cal = this.store.get('takvim', null);
    if (!cal) return 0;
    const now = this.now();
    const done = new Set(this.store.get('takvim_yaklasan', []));
    let n = 0;
    // Bir publish firlatsa bile onceki bildirimler kaydedilir (tekrar bildirilmesin)
    try {
      for (const it of cal.items) {
        if (it.allDay || it.start <= now || it.start > now + soonMs() || done.has(it.key)) continue;
        const dk = Math.round((it.start - now) / 60e3);
        this.bus.publish({
          source: 'takvim', kind: 'yaklasan',
          text: `Takvim: "${it.title}" ${dk} dakika sonra başlıyor (${itemText(it)}). Google Takvim telefonuna kendi hatırlatmasını zaten gönderiyor olabilir; ayrıca söylemek gerekiyorsa söyle.`,
          data: it,
        });
        done.add(it.key);
        n++;
      }
    } finally {
      if (n) this.store.set('takvim_yaklasan', [...done].slice(-200));
    }
    return n;
  }

  // takvim_oku: depodaki pencereden (ag gerekmez)
  range(fromMs, toMs) {
    const cal = this.store.get('takvim', null);
    if (!cal) return null;
    // Bitis ani dahil degil: dun tum gun suren etkinlik (bitisi bu gece yarisi) bugunun programinda gorunmesin
    return cal.items.filter((i) => (i.end > fromMs || i.start >= fromMs) && i.start <= toMs);
  }
}
