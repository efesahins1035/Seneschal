// Duyu: zaman. Belli araliklarla "nabiz" olayi uretir; Seneschal boylece kimse bir sey demeden de
// "su an ne durumda, aklimda bekleyen bir sey var mi?" diye bakar. Ne yapacagina dikkat/zihin karar verir.
export function startClock({ bus, store, minutes = 120 }) {
  if (!minutes || minutes <= 0) return { stop() {} };
  const beat = () => {
    const since = store.get('last_pulse', 0);
    const msgs = store.recentMessages(50).filter((m) => m.ts > since && m.role === 'sahip').length;
    const evs = store.recentEvents(100).filter((e) => e.ts > since && e.source !== 'saat').length;
    store.set('last_pulse', Date.now());
    bus.publish({ source: 'saat', kind: 'nabiz', text: `Nabız. Son nabızdan beri sahibin ${msgs} mesaj yazdı, ${evs} olay oldu.` });
  };
  const t = setInterval(beat, minutes * 60e3);
  t.unref?.();
  return { stop: () => clearInterval(t), beat };
}
