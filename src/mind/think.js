// Derin muhakeme: hafiza + kisilik + durum + yeteneklerle "ne yapmali?" sorusuna karar.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { memoryContext } from '../memory/index.js';
import { toolSpecs, tools } from '../hands/tools.js';
import { nowText, situation } from './context.js';

const PERSONA = fs.readFileSync(fileURLToPath(new URL('./persona.md', import.meta.url)), 'utf8');
const MAX_STEPS = 8;

const MODE_EFE = `Şu an Efe seninle doğrudan konuşuyor. Cevabını doğrudan yaz (kısa, doğal, Türkçe). Gerekirse önce yeteneklerini kullan.
Önce cevap ver: Efe beklemesin. Birkaç adımda bulamayacağın bir araştırma gerekiyorsa şimdi kısaca cevapla, gerisini kendime_not ile sonra yap.
Efe sana kendisi, insanları ya da tercihleri hakkında kalıcı bir şey söylerse hatırla. Bekleyen bir eylem için onay ya da tepki veriyorsa onayla / tepki_kaydet kullan.`;

const MODE_EVENT = `Şu an kimse seninle konuşmuyor; dikkatini çeken olay(lar) var. Kendi kararınla hareket ediyorsun.
Ne yapacağına sen karar ver: hiçbir şey, hatırlamak, dosyalamak, sonra tekrar düşünmek (kendime_not), Efe'ye söylemek (hangi aciliyetle?) ya da başka bir şey.
Efe'ye ancak gerçekten değer katacaksa söyle. Bitirince tek cümlelik bir iç not yaz: ne yaptın ve neden (Efe bunu sadece kayıtlarda görür).`;

export async function think({ llm, store, gate, events, trigger, userText, channel = 'web' }) {
  const query = [userText, ...events.map((e) => e.text)].filter(Boolean).join(' ');
  const system = [
    PERSONA,
    trigger === 'efe' ? MODE_EFE : MODE_EVENT,
    nowText(),
    memoryContext(store, query),
    situation(store),
  ].filter(Boolean).join('\n\n---\n\n');

  const messages = [];
  if (trigger === 'efe') {
    for (const m of store.recentMessages(14).slice(0, -1)) {
      messages.push({ role: m.role === 'efe' ? 'user' : 'assistant', content: m.role === 'efe' ? m.text : `${m.channel === 'web' || m.channel === 'telegram' ? '' : `[${m.channel}] `}${m.text}` });
    }
    messages.push({ role: 'user', content: userText });
  } else {
    const list = events.map((e) => `#${e.id} [${e.source}/${e.kind}] ${e.text}${e.data ? `\nveri: ${JSON.stringify(e.data).slice(0, 800)}` : ''}`).join('\n\n');
    messages.push({ role: 'user', content: `Dikkatini çeken olay(lar):\n${list}` });
  }

  const specs = toolSpecs(trigger === 'efe' ? tools : tools.filter((t) => !t.efeOnly));
  const ctx = { trigger, event: events[0], channel };
  const used = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const last = step === MAX_STEPS - 1;
    if (last) messages.push({ role: 'user', content: '[Sistem: Adım sınırı. Yetenek kullanmadan şimdi bitir: ' + (trigger === 'efe' ? "Efe'ye o ana kadar bulduklarınla kısa cevap ver; eksik kalanı söyle." : 'ne yaptığını tek cümleyle yaz.') + ']' });
    const res = await llm.chat({ system, messages, tools: last ? [] : specs, deep: true });
    if (!res.toolCalls.length) return { text: res.content.trim(), used };
    messages.push({ role: 'assistant', content: res.content, toolCalls: res.toolCalls });
    for (const call of res.toolCalls) {
      const out = await gate.execute(call.name, call.args, ctx);
      used.push({ name: call.name, args: call.args, ok: out.ok });
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: out.text });
    }
  }
  return { text: trigger === 'efe' ? 'Toparlayamadım, biraz daha açar mısın?' : 'adım sınırı doldu', used };
}
