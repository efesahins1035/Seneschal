// Duyu: gunun ritmi. Sabit araliklarla degil, anlamli anlarda "simdi dusunme zamani" der:
//   gun_basi - gunun ilk etkinligi (05:00'ten sonra)
//   donus    - uzun bir aradan (>= 90 dk) sonra bilgisayar basina donus
//   aksam    - 22:00'den sonra hala bilgisayar basinda
// Sadece "kac saniyedir bosta" bilinir; ne yapildigi, hangi pencere oldugu gorulmez.
// Ne yapilacagina (sabah ozeti, hatirlatma, hicbir sey) zihin karar verir.
import { idleSeconds } from '../hands/system.js';

const TZ = 'Europe/Istanbul';
const ACTIVE = 120;          // son 2 dakikada dokunduysa basinda
const LONG_BREAK = 90 * 60;  // bu kadar bosluk "ara" sayilir
const DAY_START_HOUR = 5;
const EVENING_HOUR = 22;

const local = (t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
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
  if (active) {
    if (s.lastDay !== day && hour >= DAY_START_HOUR) {
      s.lastDay = day;
      events.push({ kind: 'gun_basi', text: `Sahibin güne başladı: saat ${hm}, bilgisayar başında${gap >= LONG_BREAK ? ` (${durText(gap)} aradan sonra)` : ''}. Gündemine ve bugüne bakma zamanı.` });
    } else if (gap >= LONG_BREAK && hour >= 8) {
      events.push({ kind: 'donus', text: `Sahibin ${durText(gap)} bir aradan sonra bilgisayar başına döndü (saat ${hm}).` });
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

export function startRhythm({ bus, store, everyMs = 60e3, measure = idleSeconds }) {
  let idle = null;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      idle = await measure();
      const { state, events } = rhythmStep(store.get('ritim', {}), { now: Date.now(), idle });
      store.set('ritim', state);
      for (const e of events) bus.publish({ source: 'ritim', kind: e.kind, text: e.text });
    } catch { /* olculemedi: bir sonraki dakika */ } finally { busy = false; }
  };
  const t = setInterval(tick, everyMs);
  t.unref?.();
  tick();
  return { stop: () => clearInterval(t), get idle() { return idle; }, tick };
}
