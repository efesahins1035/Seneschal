// Muhakemeye verilen "su anki dunya" metni.
export function nowText(d = new Date()) {
  return `Şu an: ${d.toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })} (Türkiye saati).`;
}

export function situation(store) {
  const parts = [];
  const ozet = store.get('ozet', '');
  if (ozet) parts.push(`Sahibinle ilişkinizin ve son konuşmalarınızın özeti (kendi notun):
${ozet}`);
  const intents = store.openIntentions();
  if (intents.length) parts.push(`Kendine bıraktığın notlar:\n${intents.map((i) => `- #${i.id} ${new Date(i.due).toLocaleString('tr-TR')}: ${i.text}`).join('\n')}`);
  const open = store.openActions();
  if (open.length) {
    parts.push(`Bekleyen eylemlerin (sahibi isterse "yap" der; ısrar etme):\n${open.map((a) => `- #${a.id} [${a.status}] ${a.tool} ${JSON.stringify(a.args).slice(0, 200)}`).join('\n')}`);
  }
  const ev = store.recentEvents(12).filter((e) => e.status !== 'yeni').reverse();
  if (ev.length) parts.push(`Son olaylar:\n${ev.map((e) => `- ${new Date(e.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} [${e.source}] ${e.text.slice(0, 160)}${e.why ? ` → ${e.why.slice(0, 120)}` : ''}`).join('\n')}`);
  if (store.get('sus', false)) parts.push("DİKKAT: Sahibin 'sus' dedi. Proaktif bildirim ve dışa dönük eylem yok; sadece sessiz not.");
  return parts.join('\n\n');
}
