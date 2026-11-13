// iCal (.ics) okuyucu: Google Takvim'in gizli adresinden gelen metni etkinliklere cevirir.
// Tekrarlayanlar (ders programi: RRULE), istisnalar (EXDATE), tek seferlik degisiklikler (RECURRENCE-ID),
// tum gun etkinlikleri ve saat dilimleri (TZID) desteklenir. Dis kutuphane yok.
import { TZ } from '../core/zaman.js';
// Saat dilimi belirtilmemis (yuzen) saatler sahibin saat dilimine gore yorumlanir
const defTz = () => TZ();
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Satir katlama: bosluk ya da sekmeyle baslayan satir oncekinin devamidir
export function unfold(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n').filter(Boolean);
}

const unescape = (v) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

// "DTSTART;TZID=Europe/Istanbul:20261020T090000" -> { name, params, value }
function parseLine(line) {
  let i = 0;
  let q = false;
  for (; i < line.length; i++) { const ch = line[i]; if (ch === '"') q = !q; else if (ch === ':' && !q) break; }
  const head = line.slice(0, i).split(';');
  const params = {};
  for (const p of head.slice(1)) { const [k, ...v] = p.split('='); params[k.toUpperCase()] = v.join('=').replace(/^"|"$/g, ''); }
  return { name: head[0].toUpperCase(), params, value: line.slice(i + 1) };
}

const fmtCache = new Map();
function tzFormatter(tz) {
  if (!fmtCache.has(tz)) fmtCache.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  return fmtCache.get(tz);
}
const validTz = (tz) => { try { tzFormatter(tz); return tz; } catch { return defTz(); } };

// Duvar saatinin (o dilimde) UTC karsiligi
export function tzToUtc({ y, mo, d, h = 0, mi = 0, s = 0 }, tz = defTz()) {
  const f = tzFormatter(validTz(tz));
  const offset = (t) => {
    const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - t;
  };
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let t = guess - offset(guess);
  t = guess - offset(t); // yaz saati gecislerinde ikinci tur
  return t;
}

// Tarih degeri -> { wall, tz, allDay, utc }. Z: UTC; TZID: o dilim; hicbiri: yerel (Turkiye)
export function parseDate(value, params = {}) {
  const m = String(value || '').trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const wall = { y: +m[1], mo: +m[2], d: +m[3], h: +(m[4] || 0), mi: +(m[5] || 0), s: +(m[6] || 0) };
  const allDay = params.VALUE === 'DATE' || !m[4];
  if (m[7]) return { wall, tz: 'UTC', allDay: false, utc: Date.UTC(wall.y, wall.mo - 1, wall.d, wall.h, wall.mi, wall.s) };
  const tz = validTz(params.TZID || defTz());
  return { wall, tz, allDay, utc: tzToUtc(wall, allDay ? defTz() : tz) };
}

function parseDuration(v) {
  const m = String(v || '').match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const ms = (((+(m[2] || 0) * 7 + +(m[3] || 0)) * 24 + +(m[4] || 0)) * 60 + +(m[5] || 0)) * 60e3 + +(m[6] || 0) * 1e3;
  return m[1] === '-' ? -ms : ms;
}

export function parseIcs(text) {
  const events = [];
  let cur = null;
  let calName = null;
  let depth = 0; // VEVENT icindeki VALARM gibi alt bilesenler
  for (const line of unfold(text)) {
    const { name, params, value } = parseLine(line);
    if (name === 'BEGIN' && value === 'VEVENT') { cur = { exdates: [] }; depth = 0; continue; }
    if (!cur) { if (name === 'X-WR-CALNAME') calName = unescape(value); continue; }
    if (name === 'BEGIN') { depth++; continue; }
    if (name === 'END' && value !== 'VEVENT') { depth--; continue; }
    if (name === 'END') {
      if (cur.start) events.push(cur);
      cur = null;
      continue;
    }
    if (depth > 0) continue;
    if (name === 'UID') cur.uid = value;
    else if (name === 'SUMMARY') cur.title = unescape(value);
    else if (name === 'LOCATION') cur.location = unescape(value);
    else if (name === 'DESCRIPTION') cur.description = unescape(value).slice(0, 500);
    else if (name === 'STATUS') cur.status = value.toUpperCase();
    else if (name === 'DTSTART') cur.start = parseDate(value, params);
    else if (name === 'DTEND') cur.end = parseDate(value, params);
    else if (name === 'DURATION') cur.duration = parseDuration(value);
    else if (name === 'RRULE') cur.rrule = Object.fromEntries(value.split(';').map((p) => p.split('=')).map(([k, v]) => [k.toUpperCase(), v]));
    else if (name === 'EXDATE') for (const v of value.split(',')) { const d = parseDate(v, params); if (d) cur.exdates.push(d.utc); }
    else if (name === 'RECURRENCE-ID') cur.recurrenceId = parseDate(value, params)?.utc ?? null;
  }
  for (const e of events) {
    e.uid ||= `${e.title || ''}|${e.start.utc}`;
    e.title ||= '(başlıksız)';
    e.length = e.end ? e.end.utc - e.start.utc : e.duration ?? (e.start.allDay ? 86400e3 : 0);
    e.calendar = calName;
  }
  return events;
}

// Duvar saati gun aritmetigi (UTC uzerinden, saat dilimi sonra uygulanir)
const addDays = (w, n) => { const t = new Date(Date.UTC(w.y, w.mo - 1, w.d + n)); return { ...w, y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const weekday = (w) => new Date(Date.UTC(w.y, w.mo - 1, w.d)).getUTCDay();
const daysIn = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();

// Bir tekrarlayan etkinligin [from, to] icindeki baslangiclari (UTC ms)
function occurrences(e, from, to, cap = 3000) {
  const r = e.rrule;
  const { wall, tz, allDay } = e.start;
  const zone = allDay ? defTz() : tz;
  const toUtc = (w) => (tz === 'UTC' ? Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) : tzToUtc(w, zone));
  const interval = Math.max(1, Number(r.INTERVAL) || 1);
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const until = r.UNTIL ? parseDate(r.UNTIL, {})?.utc ?? Infinity : Infinity;
  const byday = (r.BYDAY || '').split(',').filter(Boolean).map((x) => { const m = x.match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/); return m ? { n: m[1] ? Number(m[1]) : null, wd: DAYS.indexOf(m[2]) } : null; }).filter(Boolean);
  const bymonthday = (r.BYMONTHDAY || '').split(',').filter(Boolean).map(Number);
  const lim = Number.isFinite(count) ? Math.min(50000, Math.max(cap, count + 5)) : cap; // COUNT'lu seri cap'e takilip kesilmesin
  const out = [];
  let seen = 0;
  const take = (w) => {
    const t = toUtc(w);
    if (t < e.start.utc) return true;
    if (t > until || seen >= count) return false;
    seen++;
    if (t + e.length >= from && t <= to) out.push(t);
    return t <= to;
  };
  let guard = 0;
  // Pencereden onceki donemleri tek tek gezmeden aritmetikle atla (cap eski etkinlikleri yutmasin).
  // Pay: sure + birkac gun (saat dilimi/yaz saati/hafta basi kaymasi); atlanan ornekler COUNT'a sayilir.
  const payGun = 3 + Math.ceil(Math.max(0, e.length) / 86400e3);
  const gunFark = Math.max(0, Math.floor((from - e.start.utc) / 86400e3) - payGun);
  if (r.FREQ === 'DAILY') {
    const k = Math.floor(gunFark / interval);
    seen += k;
    for (let w = addDays(wall, k * interval); guard++ < lim; w = addDays(w, interval)) if (!take(w)) break;
  } else if (r.FREQ === 'WEEKLY') {
    const days = byday.length ? byday.map((b) => b.wd) : [weekday(wall)];
    const order = (wd) => (wd + 6) % 7; // pazartesi basli hafta
    days.sort((a, b) => order(a) - order(b));
    let monday = addDays(wall, -order(weekday(wall)));
    const kw = Math.floor(gunFark / 7 / interval);
    if (kw > 0) {
      // Ilk hafta baslangictan once kalan gunler sayilmaz; sonraki haftalar tam
      seen += days.filter((wd) => order(wd) >= order(weekday(wall))).length + (kw - 1) * days.length;
      monday = addDays(monday, 7 * interval * kw);
    }
    outer: for (; guard++ < lim; monday = addDays(monday, 7 * interval)) {
      for (const wd of days) if (!take(addDays(monday, order(wd)))) break outer;
    }
  } else if (r.FREQ === 'MONTHLY') {
    // COUNT yoksa baslangictan pencereye kadar olan aylari atla (COUNT'ta ay basi sayisi degisken: bastan say)
    const ayAtla = count === Infinity ? Math.floor(Math.max(0, gunFark / 31 - 1) / interval) * interval : 0;
    for (let k = ayAtla; guard++ < lim; k += interval) {
      const y = wall.y + Math.floor((wall.mo - 1 + k) / 12);
      const mo = ((wall.mo - 1 + k) % 12) + 1;
      const dim = daysIn(y, mo);
      let ds;
      if (byday.length) {
        ds = [];
        for (const b of byday) {
          const all = [];
          for (let d = 1; d <= dim; d++) if (weekday({ y, mo, d }) === b.wd) all.push(d);
          if (b.n == null) ds.push(...all); else { const d = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (d) ds.push(d); }
        }
      } else ds = (bymonthday.length ? bymonthday : [wall.d]).map((d) => (d < 0 ? dim + d + 1 : d));
      let stop = false;
      for (const d of [...new Set(ds)].filter((d) => d >= 1 && d <= dim).sort((a, b) => a - b)) if (!take({ ...wall, y, mo, d })) { stop = true; break; }
      if (stop) break;
    }
  } else if (r.FREQ === 'YEARLY') {
    const yilAtla = count === Infinity ? Math.floor(Math.max(0, gunFark / 366 - 1) / interval) * interval : 0;
    for (let k = yilAtla; guard++ < lim; k += interval) {
      const y = wall.y + k;
      if (wall.d > daysIn(y, wall.mo)) continue; // 29 Subat
      if (!take({ ...wall, y })) break;
    }
  } else if (r.FREQ === 'HOURLY' || r.FREQ === 'MINUTELY') {
    // Mutlak sure adimi (saat dilimi etkisiz); BYxxx filtreleri desteklenmez, cap ile guvenli sinir
    const step = interval * (r.FREQ === 'HOURLY' ? 3600e3 : 60e3);
    const k = Math.max(0, Math.floor((from - e.length - e.start.utc) / step) - 1);
    seen += k;
    for (let t = e.start.utc + k * step; guard++ < lim; t += step) {
      if (t > until || seen >= count) break;
      seen++;
      if (t + e.length >= from && t <= to) out.push(t);
      if (t > to) break;
    }
  } else if (e.start.utc + e.length >= from && e.start.utc <= to) out.push(e.start.utc);
  const ex = new Set(e.exdates);
  return out.filter((t) => !ex.has(t));
}

// Etkinlikleri [from, to] araligindaki tekil orneklere acar
export function expand(events, from, to) {
  const overrides = new Map();
  for (const e of events) if (e.recurrenceId != null) overrides.set(`${e.uid}|${e.recurrenceId}`, e);
  const out = [];
  const push = (e, start) => {
    if (e.status === 'CANCELLED') return;
    out.push({ key: `${e.uid}|${start}`, uid: e.uid, title: e.title, start, end: start + e.length, allDay: e.start.allDay, location: e.location || null, calendar: e.calendar || null, description: e.description || null, recurring: Boolean(e.rrule) });
  };
  for (const e of events) {
    if (e.recurrenceId != null) continue;
    if (!e.rrule) { if (e.start.utc + e.length >= from && e.start.utc <= to) push(e, e.start.utc); continue; }
    for (const t of occurrences(e, from, to)) {
      const o = overrides.get(`${e.uid}|${t}`);
      if (o) { overrides.delete(`${e.uid}|${t}`); if (o.start.utc + o.length >= from && o.start.utc <= to) push(o, o.start.utc); } else push(e, t);
    }
  }
  // Ana etkinligi aralik disinda kalip tasinmis tekil ornekler
  for (const o of overrides.values()) if (o.start.utc + o.length >= from && o.start.utc <= to) push(o, o.start.utc);
  return out.sort((a, b) => a.start - b.start);
}
