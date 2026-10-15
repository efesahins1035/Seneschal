// Dikkat katmani: insan dikkati gibi. Her seye hizli ve ucuz bir bakis,
// sahibi icin anlamli olanlar derin muhakemeye gider; gerisi sessizce not edilir.
import { extractJson } from '../llm/index.js';
import { memoryContext } from '../memory/index.js';
import { nowText } from './context.js';

const SYSTEM = `Sen bir Seneschal'ın dikkatisin. Sahibinin hayatına akan olaylara hızlıca bakıp hangisinin üzerinde derin düşünmeye değer olduğuna karar verirsin.
Kural listesi yok; ölçütün sahibini tanıman. Kendine sor: "Bu sahibin için bir anlam taşıyor mu? Bir şey yapmak, hatırlamak ya da söylemek gerekebilir mi?"
Çoğu olay önemsizdir (geçici dosyalar, rutin şeyler). Ama gözden kaçan önemli bir şey daha kötüdür; emin değilsen düşünmeye gönder.
Sadece JSON dizisi döndür: [{"id": <olay id>, "onem": 0-10, "dusun": true|false, "neden": "kısa"}]`;

export const THINK_THRESHOLD = 5;

export async function triage({ llm, store, events }) {
  if (!events.length) return [];
  const list = events.map((e) => `#${e.id} [${e.source}/${e.kind}] ${new Date(e.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} — ${e.text}`).join('\n');
  const mem = memoryContext(store, events.map((e) => e.text).join(' '), { limit: 8 });
  const res = await llm.chat({
    system: SYSTEM,
    deep: false,
    messages: [{ role: 'user', content: `${nowText()}\n\n${mem}\n\nOlaylar:\n${list}` }],
  });
  const arr = extractJson(res.content);
  const byId = new Map((Array.isArray(arr) ? arr : []).map((x) => [Number(x.id), x]));
  return events.map((e) => {
    const x = byId.get(e.id);
    // Model bir olayi atladiysa temkinli ol: dusunmeye gonder
    if (!x) return { event: e, salience: 5, think: true, why: 'dikkat katmanı değerlendirmedi' };
    const salience = Math.max(0, Math.min(10, Number(x.onem) || 0));
    return { event: e, salience, think: Boolean(x.dusun) || salience >= THINK_THRESHOLD, why: String(x.neden || '') };
  });
}
