// Ic dusunce: kimse yokken (insanin uykuda hafizasini duzenlemesi gibi) yasadiklarini gozden gecirir.
// Tekrarlari birlestirir, eskiyeni siler, kaliplari fark eder ve sahibiyle iliskisinin kisa ozetini tutar.
import { toolSpecs, tools } from '../hands/tools.js';
import { identity, identityText } from '../core/identity.js';
import { nowText, ekNotText, personaText } from './context.js';
import { ayar } from '../core/ayar.js';
import { TZ } from '../core/zaman.js';
import { fmtMemory, vitality } from '../memory/index.js';
import { karneMetni as bildirimKarneMetni } from './bildirim-karnesi.js';
import { karneMetni as guvenKarneMetni } from '../hands/guven.js';

const ALLOWED = ['hatirla', 'hafizayi_guncelle', 'unut', 'hafizada_ara', 'kendime_not', 'gundem_guncelle', 'beklenti_guncelle', 'kim_bu', 'varlik_tani', 'iliski_kur', 'varlik_birlestir', 'iliski_sil'];
const MAX_STEPS = 12;

const MODE = `Şu an kimse seninle konuşmuyor; kendi kendine düşünüyorsun. İnsanın uykuda yaşadıklarını yerleştirmesi gibi hafızanı düzenle:
- Aynı şeyi söyleyen kayıtları birleştir (birini hafizayi_guncelle ile toparla, diğerlerini unut).
- Yanlış olduğu ya da yenisiyle çeliştiği anlaşılan kayıtları unut. Bitmiş bir şeyin lojistiği (eski saat, salon, "yarın sınav var" gibi) gündemde kapanır; ama nasıl geçtiği, sahibinin söylediği sonuç ve duygusu ("jüri iyi geçti") onun hayatının parçasıdır: silme, olduğu gibi kalsın. Gündemde tarihi geçmiş ve artık anlamı kalmamış kalemleri kapat.
- Son konuşma ve olaylardan, sahibin hakkında yeni ve kalıcı bir şey çıkarıyorsan (alışkanlık, tercih, ilişki) yaz. Tek bir olaydan genelleme yapma; emin değilsen yazma.
- Sahibinin bildirimlerine ve önerilerine tepkilerini (karneler) gözden geçir: aynı kaynaktan ya da aynı türden en az 3 "gereksiz"/"hayır" görüyorsan bunu kalıcı bir tercih olarak hatirla ile yaz (ör. "Sınıf WhatsApp grubundaki genel mesajlar için bildirim istemiyor; sessiz not yeter"). Aynısı "işe yaradı" için de geçerli. Karneler 30 günü görür; tercih sen yazınca kalıcı olur. Zaten yazılıysa tekrar yazma.
- Sahibine bir şey söyleme; bu senin iç dünyan.
Bitirince son mesajın SADECE şu olsun: Sahibinin kim olduğu ve hayatındaki kalıcı şeyler; yalnız YERLEŞİK işaretli kayıtlardan. Bir kez ya da tek günde geçen şey sahibinin odağı değildir; özete koyma. Son günlerde geçen geçici şeyleri en fazla bir cümlede, tarihini söyleyerek yaz. En fazla 6 cümle, kendi notun olarak.
Önceki özetin bir taslaktır; hafızada yerleşik karşılığı olmayan cümleyi at. Özeti büyütme, sadeleştir.
Ne yaptığını, hangi kaydı neden değiştirdiğini anlatma; o özet sonraki konuşmalarda senin bağlamın olacak.`;

// Temel bilgiler ve sahibinin tepkilerinden cikan dersler uykuda silinmez ya da degistirilmez;
// bunlari sadece sahibi (arayuzden) ya da sahibiyle konusurken Seneschal degistirir.
export function isProtected(store, call) {
  if (!['unut', 'hafizayi_guncelle'].includes(call.name)) return false;
  const m = store.db.prepare('SELECT core, kind, durum, son_gorulme FROM memories WHERE id = ?').get(Number(call.args?.id));
  // Sahibinin kendi soyledigi (sohbetten) kayit uykuda silinmez: "juri iyi gecti" bir gece sonra kaybolmasin. Birlestirme hafizayi_guncelle ile yine olur.
  if (call.name === 'unut' && m) {
    const r = store.db.prepare('SELECT kaynak, subject FROM memories WHERE id = ?').get(Number(call.args?.id)) || {};
    // Kopya: ayni basligi ya da (baska baslikta) birebir ayni metni tasiyan baska kayit (Persona 14: ayni cumle uc baslikta duruyordu)
    const kopyasi = store.db.prepare('SELECT COUNT(*) n FROM memories WHERE id != ? AND (lower(subject) = lower(?) OR lower(trim(text)) = (SELECT lower(trim(text)) FROM memories WHERE id = ?))').get(Number(call.args?.id), r.subject || '', Number(call.args?.id)).n > 0;
    // Kopyasi yoksa (birlestirme degil) uyku son 30 gunun kaydini silmez: arka planda yazilmis "mulakat iyi gecti" da korunur.
    // Sahibinin kendi soyledigi her zaman korunur. Yanlis kaydi sahibi ya da sahibiyle konusurken Seneschal duzeltir.
    const yeni = m.kind === 'olay' && store.db.prepare('SELECT ts FROM memories WHERE id = ?').get(Number(call.args?.id))?.ts > store.now() - 30 * 86400e3; // yasanmis olay
    if (!kopyasi && (String(r.kaynak || '').startsWith('sahip') || yeni)) return true;
  }
  // Aday (gecici) tepki dersi 30 gun korunur; tekrar etmeden bayatlarsa uyku temizleyebilir
  // (Persona 14: uyku aday dersleri birkac gunde siliyordu, "gece bildirim atma" kayboldu)
  const tazeDers = m?.kind === 'tepki' && (m.durum !== 'gecici' || (m.son_gorulme ?? 0) > store.now() - 30 * 86400e3);
  return Boolean(m && (m.core || tazeDers));
}

// Gunluk hafiza taramasi (Efe, 2026-12-05): her 'taramaGun' gunde bir, yerel 'taramaSaat'te (varsayilan her gece 04:00).
// Son taramadan beri bir sey olduysa calisir; araliga bakmaz. Doner: true ise yansitma tarama olarak yapilir.
export function taramaZamani(store, now = Date.now()) {
  const gun = ayar('hafiza.taramaGun');
  if (!(gun > 0)) return false;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  if (Number(p.hour) % 24 < ayar('hafiza.taramaSaat')) return false;
  const bugun = `${p.year}-${p.month}-${p.day}`;
  const son = store.get('tarama_gun', '');
  if (son && (Date.parse(bugun) - Date.parse(son)) / 86400e3 < gun) return false;
  const last = store.get('reflect_at', 0);
  // Yeni dogmus ya da az once dusunmus: gece taramasi icin en az 12 saat gecmeli
  if (now - (last || identity(store).dogum || 0) < 12 * 3600e3) return false;
  const yeni = store.db.prepare('SELECT (SELECT COUNT(*) FROM messages WHERE ts >= ?) + (SELECT COUNT(*) FROM memories WHERE updated >= ?) AS n').get(last, last).n;
  if (!yeni) { store.set('tarama_gun', bugun); return false; }
  return true;
}
export function taramaYapildi(store, now = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  store.set('tarama_gun', `${p.year}-${p.month}-${p.day}`);
}

export function shouldReflect(store, now = Date.now()) {
  if (taramaZamani(store, now)) return true;
  const saat = ayar('hafiza.yansitmaSaat');
  if (!(saat > 0)) return false; // 0 = kapali
  const last = store.get('reflect_at', 0);
  if (last && now - last < saat * 3600e3) return false;
  // Hic dusunmediyse baslangic dogum ani: yeni dogmus biri ilk mesajdan hemen sonra "uykuya" dalmasin
  const since = last || identity(store).dogum || 0;
  const fresh = store.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE ts >= ? AND role = 'sahip'").get(since).n;
  return fresh >= 20 || (fresh > 0 && now - since >= 24 * 3600e3);
}

export async function reflect({ llm, store, gate }) {
  const last = store.get('reflect_at', 0);
  const msgs = store.db.prepare('SELECT * FROM messages WHERE ts > ? ORDER BY id DESC LIMIT 80').all(last).reverse();
  const evs = store.db.prepare("SELECT * FROM events WHERE ts > ? AND status = 'dusunuldu' ORDER BY id DESC LIMIT 40").all(last).reverse();
  const now = store.now();
  const all = store.allMemories();
  const yerlesik = all.filter((m) => m.durum !== 'gecici').slice(0, 90);
  const gecici = all.filter((m) => m.durum === 'gecici').map((m) => ({ m, v: vitality(m, now) }))
    .sort((a, b) => b.v - a.v).slice(0, 120 - yerlesik.length).map((x) => x.m);
  const mems = [...yerlesik, ...gecici];
  const prev = store.get('ozet', '');
  const fmtM = (m) => `${m.role === 'sahip' ? 'Sahibin' : 'Sen'}: ${m.text.slice(0, 400)}`;
  const content = [
    prev ? `Önceki özetin (taslak; hafızada yerleşik karşılığı olmayan cümleyi at, büyütme, sadeleştir):\n${prev}` : 'Henüz bir özetin yok.',
    `Hafızan (${mems.length} kayıt):\nYerleşik kayıtlar (kalıcı):\n${yerlesik.map((m) => fmtMemory(m, now) + (m.core ? ' (çekirdek)' : '')).join('\n') || '-'}\n\nGeçici kayıtlar (henüz yerleşmedi; sahibinin odağı sayma):\n${gecici.map((m) => fmtMemory(m, now)).join('\n') || '-'}`,
    msgs.length ? `Son düşünceden beri konuşmalar:\n${msgs.map(fmtM).join('\n')}` : 'Son düşünceden beri konuşma yok.',
    bildirimKarneMetni(store),
    guvenKarneMetni(store),
    evs.length ? `Üzerinde düşündüğün olaylar:\n${evs.map((e) => `- ${e.text.slice(0, 200)} → ${(e.why || '').slice(0, 160)}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');

  const system = [personaText(store), identityText(store), MODE, nowText(), ekNotText()].filter(Boolean).join('\n\n---\n\n');
  const messages = [{ role: 'user', content }];
  const specs = toolSpecs(tools.filter((t) => ALLOWED.includes(t.name)));
  const used = [];
  const ctx = { trigger: 'icsel' }; // tum turda tek baglam: ayni turda tek izin kurali bayraga bakiyor
  // Birlestirme: guncellenen kaydin gecmisine, ayni tur/konudan silinenlerin gecmisi eklenir
  const silinen = []; const guncellenen = new Set();
  const birlestir = () => {
    for (const id of guncellenen) {
      const k = store.db.prepare('SELECT kind, subject FROM memories WHERE id = ?').get(id);
      if (k) store.mergeMemoryStats(id, silinen.filter((x) => x.kind === k.kind && x.subject === k.subject && x.id !== id));
    }
  };
  for (let step = 0; step < MAX_STEPS; step++) {
    const final = step === MAX_STEPS - 1;
    if (final) messages.push({ role: 'user', content: '[Sistem: Yeter; şimdi sadece özeti yaz (ne yaptığını değil, sahibin ve ilişkiniz hakkında bildiklerini).]' });
    const res = await llm.chat({ system, messages, tools: final ? [] : specs, deep: true, role: 'arka' });
    if (!res.toolCalls.length) {
      const ozet = res.content.trim();
      if (ozet) store.set('ozet', ozet.slice(0, 2000));
      birlestir();
      store.set('reflect_at', store.now()); taramaYapildi(store, store.now());
      return { ozet, used };
    }
    messages.push({ role: 'assistant', content: res.content, toolCalls: res.toolCalls });
    for (const call of res.toolCalls) {
      const out = !ALLOWED.includes(call.name) ? { ok: false, text: 'Kendi kendine düşünürken bu yetenek kullanılmaz.' }
        : isProtected(store, call) ? { ok: false, text: 'Bu kayıt korunuyor (temel bilgi ya da sahibinin tepkisinden ders); kendi kendine değiştirilmez.' }
        : await (async () => {
          const onceki = call.name === 'unut' ? store.db.prepare('SELECT * FROM memories WHERE id = ?').get(Number(call.args?.id)) : null;
          const o = await gate.execute(call.name, call.args, ctx);
          if (o?.ok !== false) {
            if (onceki) silinen.push(onceki);
            if (call.name === 'hafizayi_guncelle') guncellenen.add(Number(call.args?.id));
          }
          return o;
        })();
      used.push(call.name);
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: out.text });
    }
  }
  birlestir();
  store.set('reflect_at', store.now()); taramaYapildi(store, store.now());
  return { ozet: '', used };
}
