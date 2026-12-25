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

// Onceki acilisin sohbetinde yalniz selam kaldiysa (sahibi hic yazmadi, adlandirmadi, sabitlemedi) silinir (Efe, 2026-12-11)
export function onceykiSelamiSil(store) {
  const id = store.get('acilis_oturum', null);
  if (id == null) return false;
  store.set('acilis_oturum', null);
  const o = store.getSession(id);
  if (!o || o.sabit || (o.baslik && o.baslik_kaynak === 'sahip')) return false;
  const { n, sahip } = store.db.prepare("SELECT COUNT(*) n, SUM(role <> 'seneschal') sahip FROM messages WHERE oturum = ?").get(o.id);
  if (n > 1 || sahip) return false;
  return store.deleteSession(o.id);
}

// hazir: acilistaki model denetimi (kapali Ollama bu sirada baslatilir); beklenmezse selam hep modelsiz gidiyordu
const HAZIR_MS = 25000;
export async function acilisSelami({ store, llm, say, log, hazir = null }) {
  const k = identity(store);
  if (!k?.ad) return null;
  onceykiSelamiSil(store);
  const oturum = store.newSession();
  store.set('acilis_oturum', oturum.id);
  const sahip = k.sahip?.ad || '';
  let metin = '';
  if (hazir) {
    await Promise.race([Promise.resolve(hazir).catch(() => {}), new Promise((r) => { setTimeout(r, HAZIR_MS).unref?.(); })]);
    // Beklerken sahibi yazdiysa ya da sohbeti sildiyse selam gec kalmistir
    if (!store.getSession(oturum.id) || store.db.prepare("SELECT 1 FROM messages WHERE oturum = ? AND role = 'sahip'").get(oturum.id)) return null;
  }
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
