// Duyu: zaman (nabiz). Anlamli anlari ritim duyusu yakalar; nabiz arada bir, sahibi bilgisayar basindayken
// gundemde yaklasan bir sey varsa "su an ne durumda?" diye bakar. Bakacak bir sey yoksa olay uretmez,
// yani modeli hic cagirmaz. Elle tetiklenen nabiz (arayuz, /nabiz) her zaman atilir.
import { relText } from '../mind/context.js';

const AWAY = 30 * 60;         // bu kadar suredir bostaysa basinda degil
const HORIZON = 72 * 3600e3;  // bu kadar yakin gundem kalemi varsa bakmaya deger

export function startClock({ bus, store, minutes = 120, idle = () => null, now = Date.now }) {
  const beat = (force = false) => {
    const t = now();
    const idleSec = idle();
    const soon = store.openAgenda(10).filter((a) => a.due && a.due - t < HORIZON);
    if (!force && ((idleSec != null && idleSec >= AWAY) || !soon.length)) return false;
    const since = store.get('last_pulse', 0);
    const msgs = store.recentMessagesAll(50).filter((m) => m.ts > since && m.role === 'sahip').length;
    const evs = store.recentEvents(100).filter((e) => e.ts > since && e.source !== 'saat').length;
    store.set('last_pulse', t);
    const ag = soon.length ? ` Yaklaşan gündem: ${soon.map((a) => `${a.title} (${relText(a.due, t)})`).join(', ')}.` : '';
    bus.publish({ source: 'saat', kind: 'nabiz', text: `Nabız. Son nabızdan beri sahibin ${msgs} mesaj yazdı, ${evs} olay oldu.${ag}` });
    return true;
  };
  if (!minutes || minutes <= 0) return { stop() {}, beat: () => beat(true) };
  const timer = setInterval(() => beat(false), minutes * 60e3);
  timer.unref?.();
  return { stop: () => clearInterval(timer), beat: () => beat(true), auto: () => beat(false) };
}
