// Acilis selami (Efe, 2026-12-11): Seneschal acilinca bos bir sohbet acar ve sahibini yazili ve sesli selamlar.
// Model kisa bir cumle kurar; ulasilamazsa saate gore duz bir selam. Dogmamissa (adi yok) hicbir sey yapmaz.
import { identity } from '../core/identity.js';
import { saatDakika, TZ } from '../core/zaman.js';

const MODEL_MS = 12000;
const saatYazi = (ts) => { const { saat, dakika } = saatDakika(ts); return `${String(saat).padStart(2, '0')}:${String(dakika).padStart(2, '0')}`; };

export function yedekSelam(sahip, ts = Date.now()) {
  const h = saatDakika(ts).saat;
  const s = h >= 5 && h < 11 ? 'Günaydın' : h >= 18 || h < 5 ? 'İyi akşamlar' : 'Merhaba';
  return sahip ? `${s} ${sahip}.` : `${s}.`;
}

export async function acilisSelami({ store, llm, say, log }) {
  const k = identity(store);
  if (!k?.ad) return null;
  const oturum = store.newSession();
  const sahip = k.sahip?.ad || '';
  let metin = '';
  try {
    const gun = new Date(store.now()).toLocaleDateString('tr-TR', { weekday: 'long', timeZone: TZ() });
    const res = await Promise.race([
      llm.chat({ deep: false, system: `Sen ${k.ad}'sın, ${sahip || 'sahibinin'} kişisel asistanısın. Az önce açıldın. Sahibini tek kısa, doğal cümleyle selamla. Soru sorma zorunluluğun yok, rapor verme, kendini tanıtma. Sadece cümleyi yaz.`, messages: [{ role: 'user', content: `Şu an ${gun}, saat ${saatYazi(store.now())}.` }] }),
      new Promise((_, r) => setTimeout(() => r(new Error('zaman aşımı')), MODEL_MS).unref?.()),
    ]);
    metin = String(res?.content || '').trim().split('\n')[0].trim().replace(/^["“]|["”]$/g, '').slice(0, 200);
  } catch (e) { log?.warn?.('Açılış selamı:', e.message); }
  if (!metin) metin = yedekSelam(sahip, store.now());
  await say(metin, { urgency: 'cevap', channel: 'web', sesli: true, oturum: oturum.id });
  return metin;
}
