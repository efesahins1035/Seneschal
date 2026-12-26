// Aklindan gecen: sahibi bilgisayar basindayken, kimse konusmazken birkac dakikada bir kendi ic sesi.
// Bildirim degildir; arayuzde ve pette gorunur. Gercek bir seye (saat, odak, gundem, hafiza) bagli olmali.
// Nadiren bir seyi gercekten soylemeye deger bulursa sahibine_soyle; ilk hafta gunde bir tanisma sorusu.
import { toolSpecs, tools } from '../hands/tools.js';
import { identity, identityText } from '../core/identity.js';
import { memoryContext } from '../memory/index.js';
import { nowText, situation, ekNotText, personaText, isPas } from './context.js';
import { TZ } from '../core/zaman.js';

const ALLOWED = ['sahibine_soyle', 'tanisma_sorusu', 'gundem_ekle', 'gundem_guncelle', 'bekle', 'beklenti_guncelle', 'kendime_not', 'notu_sil', 'hafizada_ara', 'hatirla'];
const MAX_STEPS = 5;

const MODE = `Çoğu zaman aklından söylenecek bir şey geçmez; bu normal. Yalnız şunlardan biri varsa yaz: yaklaşan bir şey, yeni bir olay, beklenmedik bir değişiklik. Yoksa PAS.
Şu an kimse seninle konuşmuyor ve dikkatini çeken bir olay yok. Sahibin bilgisayar başında; sen de arka planda onunla birlikte zaman geçiriyorsun. Bu senin iç sesin.
Etrafına bak: saat, sahibinin şu an hangi uygulamada ve ne kadar süredir olduğu, gündemin, yaklaşan şeyler, son konuşmanız. Hafızandaki eski şeyleri kurcalama; bir anıyı ancak şimdiki durum ona dokunuyorsa an.
- Gerçek bir şeye bağlı ol. Uydurma; bilmediğin şeyi biliyormuş gibi yazma. Uygulama adından içeriği bilemezsin (Chrome açık diye ne okuduğunu bilmezsin).
- Önceki düşüncelerini tekrarlama. Sahibinin hangi uygulamada kaç dakikadır olduğunu sayıp durma; gözetleyen, süre tutan biri gibi olur. Uygulama ve süreyi ancak bir anlamı varsa (yarın erken sınav varken gece yarısı oyun gibi) ve bir kez söyle.
- Yeni ve gerçekten aklından geçen bir şey yoksa sadece PAS yaz; hiçbir şey kaydedilmez. Sessiz kalmak boş laftan iyidir.
- Bu bir bildirim değil; sahibin isterse görür. En fazla iki kısa cümle, birinci tekil şahıs, doğal, kendin gibi. Planını anlatma; aklından geçeni yaz.
- Bir şey gerçekten şimdi söylenmeye değerse (yaklaşan bir iş unutuluyor gibi, uzun süredir ara vermedi ve yarın erken bir işi var gibi) sahibine_soyle kullanabilirsin; bu nadir olmalı, çoğu zaman sadece düşünürsün.
- Bir şey yazarsan sonuna kısa bir etiket ekle: [konu: X] (X birkaç kelime). Sistem bunu kaydeder, sahibin görmez.
- Takip edilecek yeni bir şey fark edersen gündeme ekle ya da kendine not bırak. Aynı konuda zaten notun ya da gündem kalemin varsa yenisini açma; çoğu zaman hiçbir yetenek kullanmadan sadece düşünürsün.`;

const MEET = `- Sahibini henüz az tanıyorsun. Bugün ona bir tanışma sorusu sorabilirsin (tanisma_sorusu): takip edebileceğin bir şey (ders programı, yaklaşan sınav ya da teslim, uğraştığı proje, alışkanlıkları). Doğru an değilse (oyunda, işe gömülmüş, gece geç) sorma; başka bir zamana bırak. Bildiğin ya da sorduğun şeyi sorma.`;

const day = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ() });

export function canMeet(store, now = store.now()) {
  const born = identity(store).dogum;
  if (!born || now - born > 7 * 86400e3) return false;
  return store.get('tanisma', {})?.gun !== day(now);
}

// Hafiza sorgusu simdiki durumdan kurulur (onceki dusunceden degil: kendi kendini besleyen dongu olur)
function stateQuery(store) {
  const app = store.get('odak', null)?.cur?.app || '';
  const gundem = store.openAgenda(5).map((a) => a.title).join(' ');
  const son = store.db.prepare("SELECT text FROM messages WHERE role = 'sahip' ORDER BY id DESC LIMIT 1").get()?.text || '';
  return [app, gundem, son.slice(0, 300)].filter(Boolean).join(' ');
}

export async function muse({ llm, store, gate }) {
  const meet = canMeet(store);
  const prev = store.recentMusings(3).reverse();
  // Son 48 saatte dusunulen konular ve anilar: bagliama girmez, "geri donme" listesi olur
  const gecmis = typeof store.recentMusingTopics === 'function' ? store.recentMusingTopics(48) : null;
  const konular = gecmis?.konular || [];
  const dislanan = new Set(gecmis?.aniIds || []);
  const gorulen = []; // bu turda baglama giren anilar (musing kaydina islenir)
  const hafiza = Object.create(store);
  // memoryContext iki yoldan ani getirir (arama ve son gecici anilar); ikisinde de son 48 saatin anilari elenir
  const suz = (liste, limit) => { const r = liste.filter((m) => !dislanan.has(m.id)).slice(0, limit); for (const m of r) gorulen.push(m.id); return r; };
  hafiza.searchMemory = (q, opt = 12) => {
    const o = typeof opt === 'number' ? { limit: opt } : opt;
    const limit = o.limit ?? 12;
    return suz(store.searchMemory(q, { ...o, limit: limit + dislanan.size }), limit);
  };
  if (typeof store.recentTransient === 'function') {
    hafiza.recentTransient = (o = {}) => suz(store.recentTransient({ ...o, limit: (o.limit ?? 20) + dislanan.size }), o.limit ?? 20);
  }
  const asked = store.get('tanisma', {})?.sorular || [];
  const system = [
    personaText(store), identityText(store), meet ? `${MODE}\n${MEET}` : MODE, nowText(),
    memoryContext(hafiza, stateQuery(store)), situation(store, gate?.services, { musings: false }), ekNotText(),
  ].filter(Boolean).join('\n\n---\n\n');
  const content = [
    konular.length ? `Son iki günde düşündüğün konular (bunlara geri dönme; yeni bir gelişme yoksa PAS):\n${konular.map((k) => `- ${k}`).join('\n')}` : '',
    prev.length ? `Son söylediklerin (tekrarlama):\n${prev.map((m) => `- ${new Date(m.ts).toLocaleString('tr-TR', { timeZone: TZ(), weekday: 'short', hour: '2-digit', minute: '2-digit' })} ${m.text.slice(0, 160)}`).join('\n')}` : 'Henüz aklından bir şey geçmedi; bu ilk.',
    meet && asked.length ? `Daha önce sorduğun tanışma soruları:\n${asked.map((q) => `- ${q}`).join('\n')}` : '',
    'Şimdi aklından ne geçiyor?',
  ].filter(Boolean).join('\n\n');
  const messages = [{ role: 'user', content }];
  const specs = toolSpecs(tools.filter((t) => ALLOWED.includes(t.name) && (meet || t.name !== 'tanisma_sorusu')));
  const used = [];
  const ctx = { trigger: 'aklimdan' }; // tek ctx: ayni turdaki tum cagrilar ayni izin kuralina bakar
  for (let step = 0; step < MAX_STEPS; step++) {
    const final = step === MAX_STEPS - 1;
    if (final) messages.push({ role: 'user', content: '[Sistem: Yeter; şimdi sadece aklından geçeni yaz.]' });
    const res = await llm.chat({ system, messages, tools: final ? [] : specs, deep: true, role: 'arka' });
    if (!res.toolCalls.length) {
      const raw = res.content.trim().replace(/^["“]|["”]$/g, '');
      const etiket = raw.match(/\[\s*konu\s*:\s*([^\]]*)\]/i);
      const temiz = raw.replace(/\s*\[\s*konu\s*:[^\]]*\]\s*/gi, ' ').trim();
      const text = isPas(temiz) ? '' : temiz; // yeni bir sey yok
      if (text) store.addMusing(text, { konu: (etiket?.[1] || '').trim().slice(0, 80), ani_ids: [...new Set(gorulen)] });
      return { text, used };
    }
    messages.push({ role: 'assistant', content: res.content, toolCalls: res.toolCalls });
    for (const call of res.toolCalls) {
      // Ic sesten sahibine bildirim: en fazla iki saatte bir (sessiz not serbest)
      const loud = call.name === 'sahibine_soyle' && call.args?.aciliyet !== 'sessiz' && call.args?.aciliyet !== 'acil';
      const out = !ALLOWED.includes(call.name) ? { ok: false, text: 'Şu an bu yetenek kullanılmaz.' }
        : loud && store.now() - store.get('aklimdan_soyledi', 0) < 2 * 3600e3 ? { ok: false, text: 'Son iki saatte zaten kendiliğinden bir şey söyledin; şimdilik sadece düşün.' }
        // Sahibiyle konusma surerken ic ses araya girmez: ayni soruyu cevap da soruyordu (Persona 19: "nasıl kapandı?" iki kez)
        : loud && store.db.prepare("SELECT 1 FROM messages WHERE role = 'sahip' AND ts >= ? LIMIT 1").get(store.now() - 10 * 60e3) ? { ok: false, text: 'Sahibinle şu an konuşuyorsun; söyleyeceğin varsa cevabında geçer. Şimdilik sadece düşün.' }
        : await gate.execute(call.name, call.args, ctx);
      if (loud && out.ok) store.set('aklimdan_soyledi', store.now());
      used.push({ name: call.name, args: call.args, ok: out.ok });
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: out.text });
    }
  }
  return { text: '', used };
}
