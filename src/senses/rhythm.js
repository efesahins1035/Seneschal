// Duyu: gunun ritmi. Sabit araliklarla degil, anlamli anlarda "simdi dusunme zamani" der:
//   gun_basi - gunun ilk etkinligi (05:00'ten sonra)
//   donus    - uzun bir aradan (>= 90 dk) sonra bilgisayar basina donus
//   aksam    - 22:00'den sonra hala bilgisayar basinda
// Bilinen: kac saniyedir bosta ve ondeki uygulamanin adi (odak). Pencere basligi, icerik gorulmez.
// Ne yapilacagina (sabah ozeti, hatirlatma, hicbir sey) zihin karar verir.
import { presence } from '../hands/system.js';
import { politika } from './gorunmezlik.js';

import { TZ as tz } from '../core/zaman.js';
const ACTIVE = 120;          // son 2 dakikada dokunduysa basinda
const LONG_BREAK = 90 * 60;  // bu kadar bosluk "ara" sayilir
const DAY_START_HOUR = 5;
const EVENING_HOUR = 22;
const SABAH_SONU = 9;
const KOPUK = 5 * 60e3;      // iki olcum arasi bundan uzunsa bilgisayar uyuyordu

const local = (t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), hm: `${p.hour}:${p.minute}` };
};
export const durText = (sec) => (sec >= 3600 * 20 ? `${Math.round(sec / 3600)} saatlik` : sec >= 3600 ? `${Math.floor(sec / 3600)} saat ${Math.round((sec % 3600) / 60)} dakikalık` : `${Math.round(sec / 60)} dakikalık`);

// Saf adim: onceki durum + simdiki olcum -> yeni durum + uretilecek olaylar
export function rhythmStep(state = {}, { now, idle }) {
  const s = { lastDay: null, lastEvening: null, prevIdle: 0, ...state };
  const events = [];
  if (idle == null) return { state: s, events };
  const { day, hour, hm } = local(now);
  const active = idle < ACTIVE;
  // Bir onceki olcumden bu yana gecen bosluk: o andaki bosta kalma + aradaki sure
  const gap = s.prevIdle + (s.at ? Math.max(0, (now - s.at) / 1000 - idle) : 0);
  // Geceyi hic ara vermeden sabaha baglayan (sabahlayan) biri 05:00'te "gune baslamis" olmaz: ara verince ya da 09:00'da
  const sabahliyor = Boolean(s.at) && gap < LONG_BREAK && hour < SABAH_SONU;
  if (active) {
    if (s.lastDay !== day && hour >= DAY_START_HOUR && !sabahliyor) {
      s.lastDay = day;
      events.push({ kind: 'gun_basi', text: `Sahibin güne başladı: saat ${hm}, bilgisayar başında${gap >= LONG_BREAK ? ` (${durText(gap)} aradan sonra)` : ''}. Gündemine ve bugüne bakma zamanı.`, ...(gap >= LONG_BREAK ? { since: now - gap * 1000 } : {}) });
    } else if (gap >= LONG_BREAK && hour >= 8) {
      events.push({ kind: 'donus', text: `Sahibin ${durText(gap)} bir aradan sonra bilgisayar başına döndü (saat ${hm}).`, since: now - gap * 1000 });
    }
    if (hour >= EVENING_HOUR && s.lastEvening !== day) {
      s.lastEvening = day;
      events.push({ kind: 'aksam', text: `Akşam oldu, sahibin hâlâ bilgisayar başında (saat ${hm}). Günü kapatma ve yarına bakma zamanı.` });
    }
  }
  s.prevIdle = idle;
  s.at = now;
  return { state: s, events };
}

// Odak: bugun hangi uygulamada ne kadar (dakikada bir olcum), su an ondeki ne zamandir onde.
// Sadece sahibi basindayken sayilir; gun degisince dunku ozet saklanir.
export function focusStep(state = {}, { now, idle, app }) {
  const { day } = local(now);
  let s = { day, apps: {}, cur: null, at: null, ...state };
  // Uykudan uyaninca ondeki uygulama "uc saattir onde" sayilmaz; gece yarisi ise suren odagi bolmez
  if (s.cur && s.at && now - s.at > KOPUK) s = { ...s, cur: null };
  if (s.day !== day) s = { day, apps: {}, cur: s.cur, at: s.at, dun: { day: s.day, apps: s.apps } };
  const active = idle != null && idle < ACTIVE;
  if (active && app) {
    const step = s.at ? Math.min(180, Math.max(0, (now - s.at) / 1000)) : 60;
    if (s.cur?.app === app) s.apps[app] = (s.apps[app] || 0) + step;
    else { s.cur = { app, since: now }; s.apps[app] = (s.apps[app] || 0) + Math.min(step, 60); }
  } else if (!active) s.cur = null;
  s.at = now;
  return s;
}

const mins = (sec) => (sec >= 3600 ? `${Math.floor(sec / 3600)} sa ${Math.round((sec % 3600) / 60)} dk` : `${Math.max(1, Math.round(sec / 60))} dk`);
// Muhakemeye: "Su an onde: X (1 sa 20 dk'dir). Bugun: X 2 sa, Y 40 dk."
export function focusText(s, now = Date.now()) {
  if (!s || s.day !== local(now).day) return '';
  const top = Object.entries(s.apps || {}).filter(([, v]) => v >= 120).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const cur = s.cur && now - (s.at || 0) < 5 * 60e3 ? `Şu an önde: ${s.cur.app} (${mins((now - s.cur.since) / 1000)}'dır).` : 'Şu an bilgisayar başında değil gibi.';
  return `${cur}${top.length ? ` Bugün bilgisayarda: ${top.map(([a, v]) => `${a} ${mins(v)}`).join(', ')}.` : ''}`;
}

// yokken(since): donuste olaya eklenecek "sen yokken" ozeti (mind/yokken.js)
export function startRhythm({ bus, store, everyMs = 60e3, measure = presence, gizle = () => false, yokken = null }) {
  let last = { idle: null, app: null, ortam: 'normal' };
  let prevOrtam = 'normal';
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const m = await measure();
      last = typeof m === 'number' || m == null ? { idle: m ?? null, app: null, ortam: 'normal' } : m;
      // Konu kapisi: hassas bir uygulama adi odak kaydina hic girmez
      if (last.app && gizle(last.app)) last = { ...last, app: null };
      const now = Date.now();
      // Son canlilik isareti (klavye/fare): "haber yok" kontrolu icin (channels/ulasma.js)
      if (last.idle != null) store.set('son_etkinlik', Math.max(store.get('son_etkinlik', 0), now - last.idle * 1000));
      const { state, events } = rhythmStep(store.get('ritim', {}), { now, idle: last.idle });
      store.set('ritim', state);
      store.set('odak', focusStep(store.get('odak', {}), { now, ...last }));
      // Gorunmezlik: ortam degisince arayuz ve pet haber alir (pet sunum/tam ekranda gizlenir)
      const ortam = last.ortam || 'normal';
      if (ortam !== prevOrtam) { prevOrtam = ortam; bus.ui?.({ type: 'gorunmez', ortam, ...politika(ortam) }); }
      for (const e of events) {
        let ek = '';
        try { ek = e.since && yokken ? yokken(e.since) : ''; } catch { /* ozet olmadi */ }
        bus.publish({ source: 'ritim', kind: e.kind, text: ek ? `${e.text} ${ek}` : e.text, ...(e.since ? { data: { since: e.since } } : {}) });
      }
    } catch { /* olculemedi: bir sonraki dakika */ } finally { busy = false; }
  };
  const t = setInterval(tick, everyMs);
  t.unref?.();
  tick();
  return { stop: () => clearInterval(t), get idle() { return last.idle; }, get presence() { return last; }, get ortam() { return last.ortam || 'normal'; }, tick };
}
