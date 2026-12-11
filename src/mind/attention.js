// Dikkat katmani: insan dikkati gibi. Her seye hizli ve ucuz bir bakis,
// sahibi icin anlamli olanlar derin muhakemeye gider; gerisi sessizce not edilir.
import { extractJson } from '../llm/index.js';
import { memoryContext } from '../memory/index.js';
import { nowText, disIcerik } from './context.js';
import { karneMetni as bildirimKarneMetni } from './bildirim-karnesi.js';
import { baglamMetni as iliskiMetni } from '../memory/iliski.js';

const iliskiMetniGuvenli = (store, olaylar) => { try { return iliskiMetni(store, { olaylar, yalnizTanidiklar: true }); } catch { return ''; } };
import { ayar } from '../core/ayar.js';
import { TZ } from '../core/zaman.js';

const SYSTEM = `Sen bir Seneschal'ın dikkatisin. Sahibinin hayatına akan olaylara hızlıca bakıp hangisinin üzerinde derin düşünmeye değer olduğuna karar verirsin.
Kural listesi yok; ölçütün sahibini tanıman. Kendine sor: "Bu sahibin için bir anlam taşıyor mu? Bir şey yapmak, hatırlamak ya da söylemek gerekebilir mi?"
Çoğu olay önemsizdir (geçici dosyalar, rutin şeyler). Başka bir insandan gelen mesaj ya da tarihi olan bir şeyse emin değilsen düşünmeye gönder; dosya, sistem ve rutin olaylarda emin değilsen gönderme. Hafızadaki bir konuya dokunuyor diye önemli sayma; hafızadaki tarihine ve kaç kez geçtiğine bak.
Sadece JSON dizisi döndür: [{"id": <olay id>, "onem": 0-10, "dusun": true|false, "neden": "kısa"}]`;

export const THINK_THRESHOLD = 5;

// Baska bir insandan gelen mesaj (whatsapp, eposta, telegram: sahibin kendi mesajlari dikkatten gecmez) ya da tarih iceren olay:
// model atlarsa bile dusunmeye gider. Dosya, sistem ve rutin olaylar atlanirsa not edilir.
const DIS_KISI = new Set(['whatsapp', 'eposta', 'email', 'telegram', 'mcp']);
const AYLAR = 'ocak|şubat|subat|mart|nisan|mayıs|mayis|haziran|temmuz|ağustos|agustos|eylül|eylul|ekim|kasım|kasim|aralık|aralik';
const TARIH = new RegExp(`(?<![\\p{L}\\p{N}])(\\d{1,2}[./]\\d{1,2}([./]\\d{2,4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\s+(${AYLAR})|yarın|yarin|pazartesi|salı|sali|çarşamba|carsamba|perşembe|persembe|cumartesi|cuma|pazar)(?![\\p{L}\\p{N}])`, 'iu');
// E-postanin ilk elemesi yalniz konuya bakmasin (Persona 9: ekli .zip ve odeme isteyen sahte is teklifi, konu satiri masum
// diye dusuk onemle gecti): govdenin basi guvenilmez dis icerik olarak eklenir
const epostaGovde = (e) => (e.source === 'eposta' && e.data?.ozet ? `\n${disIcerik('e-posta içeriği', String(e.data.ozet).slice(0, 400))}` : '');
export const temkinli = (e) => DIS_KISI.has(e.source) || TARIH.test(String(e.text || ''));

export async function triage({ llm, store, events }) {
  if (!events.length) return [];
  const list = events.map((e) => `#${e.id} [${e.source}/${e.kind}] ${new Date(e.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ() })} — ${e.text}${epostaGovde(e)}`).join('\n');
  const mem = memoryContext(store, events.map((e) => e.text).join(' '), { limit: Math.min(8, ayar('hafiza.baglamAnisi')) });
  const res = await llm.chat({
    system: SYSTEM,
    deep: false,
    // Sahibinin "gereksiz / işe yaradı" tepkileri ilk bakışı da ayarlar
    // Gonderen kim (iliski karti, model cagrilmadan): ayni cumle farkli kisiden farkli anlama gelir (SENESCHAL.md 4.1/4)
    messages: [{ role: 'user', content: [nowText(), mem, iliskiMetniGuvenli(store, events), bildirimKarneMetni(store), `Olaylar:\n${list}`].filter(Boolean).join('\n\n') }],
  });
  const arr = extractJson(res.content);
  const byId = new Map((Array.isArray(arr) ? arr : []).map((x) => [Number(x.id), x]));
  return events.map((e) => {
    const x = byId.get(e.id);
    // Model bir olayi atladiysa: insan mesaji ya da tarihli olay dusunulur, gerisi sakin (3, dusunme)
    if (!x) return temkinli(e) ? { event: e, salience: 5, think: true, why: 'dikkat katmanı değerlendirmedi (kişi mesajı ya da tarih)' } : { event: e, salience: 3, think: false, why: 'dikkat katmanı değerlendirmedi' };
    const salience = Math.max(0, Math.min(10, Number(x.onem) || 0));
    return { event: e, salience, think: Boolean(x.dusun) || salience >= THINK_THRESHOLD, why: String(x.neden || '') };
  });
}
