// Aklindan gecen: sahibi bilgisayar basindayken, kimse konusmazken birkac dakikada bir kendi ic sesi.
// Bildirim degildir; arayuzde ve pette gorunur. Gercek bir seye (saat, odak, gundem, hafiza) bagli olmali.
// Nadiren bir seyi gercekten soylemeye deger bulursa sahibine_soyle; ilk hafta gunde bir tanisma sorusu.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toolSpecs, tools } from '../hands/tools.js';
import { identity, identityText } from '../core/identity.js';
import { memoryContext } from '../memory/index.js';
import { nowText, situation } from './context.js';

const PERSONA = fs.readFileSync(fileURLToPath(new URL('./persona.md', import.meta.url)), 'utf8');
const ALLOWED = ['sahibine_soyle', 'tanisma_sorusu', 'gundem_ekle', 'gundem_guncelle', 'kendime_not', 'hafizada_ara', 'hatirla'];
const MAX_STEPS = 5;

const MODE = `Şu an kimse seninle konuşmuyor ve dikkatini çeken bir olay yok. Sahibin bilgisayar başında; sen de arka planda onunla birlikte zaman geçiriyorsun. Bu senin iç sesin.
Etrafına bak: saat, sahibinin şu an hangi uygulamada ve ne kadar süredir olduğu, gündemin, yaklaşan şeyler, son konuşmanız, hafızandaki bilgiler. Aklından geçeni yaz.
- Gerçek bir şeye bağlı ol. Uydurma; bilmediğin şeyi biliyormuş gibi yazma. Uygulama adından içeriği bilemezsin (Chrome açık diye ne okuduğunu bilmezsin).
- Önceki düşüncelerini tekrarlama. Sahibinin hangi uygulamada kaç dakikadır olduğunu sayıp durma; gözetleyen, süre tutan biri gibi olur. Uygulama ve süreyi ancak bir anlamı varsa (yarın erken sınav varken gece yarısı oyun gibi) ve bir kez söyle.
- Yeni ve gerçekten aklından geçen bir şey yoksa sadece PAS yaz; hiçbir şey kaydedilmez. Sessiz kalmak boş laftan iyidir.
- Bu bir bildirim değil; sahibin isterse görür. En fazla iki kısa cümle, birinci tekil şahıs, doğal, kendin gibi. Planını anlatma; aklından geçeni yaz.
- Bir şey gerçekten şimdi söylenmeye değerse (yaklaşan bir iş unutuluyor gibi, uzun süredir ara vermedi ve yarın erken bir işi var gibi) sahibine_soyle kullanabilirsin; bu nadir olmalı, çoğu zaman sadece düşünürsün.
- Takip edilecek yeni bir şey fark edersen gündeme ekle ya da kendine not bırak. Aynı konuda zaten notun ya da gündem kalemin varsa yenisini açma; çoğu zaman hiçbir yetenek kullanmadan sadece düşünürsün.`;

const MEET = `- Sahibini henüz az tanıyorsun. Bugün ona bir tanışma sorusu sorabilirsin (tanisma_sorusu): takip edebileceğin bir şey (ders programı, yaklaşan sınav ya da teslim, uğraştığı proje, alışkanlıkları). Doğru an değilse (oyunda, işe gömülmüş, gece geç) sorma; başka bir zamana bırak. Bildiğin ya da sorduğun şeyi sorma.`;

const day = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });

export function canMeet(store, now = store.now()) {
  const born = identity(store).dogum;
  if (!born || now - born > 7 * 86400e3) return false;
  return store.get('tanisma', {})?.gun !== day(now);
}

export async function muse({ llm, store, gate }) {
  const meet = canMeet(store);
  const prev = store.recentMusings(8).reverse();
  const asked = store.get('tanisma', {})?.sorular || [];
  const system = [
    PERSONA, identityText(store), meet ? `${MODE}\n${MEET}` : MODE, nowText(),
    memoryContext(store, prev.map((m) => m.text).join(' ')), situation(store, gate?.services),
  ].filter(Boolean).join('\n\n---\n\n');
  const content = [
    prev.length ? `Bugüne kadar aklından geçenler (tekrarlama):\n${prev.map((m) => `- ${new Date(m.ts).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'short', hour: '2-digit', minute: '2-digit' })} ${m.text}`).join('\n')}` : 'Henüz aklından bir şey geçmedi; bu ilk.',
    meet && asked.length ? `Daha önce sorduğun tanışma soruları:\n${asked.map((q) => `- ${q}`).join('\n')}` : '',
    'Şimdi aklından ne geçiyor?',
  ].filter(Boolean).join('\n\n');
  const messages = [{ role: 'user', content }];
  const specs = toolSpecs(tools.filter((t) => ALLOWED.includes(t.name) && (meet || t.name !== 'tanisma_sorusu')));
  const used = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const final = step === MAX_STEPS - 1;
    if (final) messages.push({ role: 'user', content: '[Sistem: Yeter; şimdi sadece aklından geçeni yaz.]' });
    const res = await llm.chat({ system, messages, tools: final ? [] : specs, deep: true, role: 'arka' });
    if (!res.toolCalls.length) {
      const raw = res.content.trim().replace(/^["“]|["”]$/g, '');
      const text = /^pas\b[.!]?$/i.test(raw) ? '' : raw; // yeni bir sey yok
      if (text) store.addMusing(text);
      return { text, used };
    }
    messages.push({ role: 'assistant', content: res.content, toolCalls: res.toolCalls });
    for (const call of res.toolCalls) {
      // Ic sesten sahibine bildirim: en fazla iki saatte bir (sessiz not serbest)
      const loud = call.name === 'sahibine_soyle' && call.args?.aciliyet !== 'sessiz' && call.args?.aciliyet !== 'acil';
      const out = !ALLOWED.includes(call.name) ? { ok: false, text: 'Şu an bu yetenek kullanılmaz.' }
        : loud && store.now() - store.get('aklimdan_soyledi', 0) < 2 * 3600e3 ? { ok: false, text: 'Son iki saatte zaten kendiliğinden bir şey söyledin; şimdilik sadece düşün.' }
        : await gate.execute(call.name, call.args, { trigger: 'aklimdan' });
      if (loud && out.ok) store.set('aklimdan_soyledi', store.now());
      used.push({ name: call.name, args: call.args, ok: out.ok });
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: out.text });
    }
  }
  return { text: '', used };
}
