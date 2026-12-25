// Konusmalar: sahibiyle tek bir iliski (web, Telegram, ses ayni sohbetin parcasi; insan gibi, nereden yazarsa
// yazsin hatirlar). Zaman bolumler: 3 saatten uzun ara yeni konusma baslatir. Baglama sadece o anki konusma
// girer; biten konusmalar 1-3 cumleyle ozetlenir ve sonrakilere ozet olarak tasinir.
// Baskalarinin mesajlari (WhatsApp...) sohbet degil, olaydir; buraya karismaz.
import { whenText } from './context.js';
import { ayar } from '../core/ayar.js';
import { TZ } from '../core/zaman.js';

// Konusma arasi (Ayarlar > Oturum > araSaat); cagri aninda okunur
export const gapMs = () => ayar('oturum.araSaat') * 3600e3;

// Mesajlari (eskiden yeniye) aralara gore konusmalara boler
export function segment(msgs, gap = gapMs()) {
  const out = [];
  for (const m of msgs) {
    const cur = out.at(-1);
    if (cur && m.ts - cur.at(-1).ts < gap) cur.push(m);
    else out.push([m]);
  }
  return out;
}

// Su anki konusma: AKTIF sohbet oturumunun son mesajlarindan, ara 3 saati gecene kadar (en fazla 200 mesaj).
// Sahibi eski bir oturumu acikca sectiyse (son 3 saatte) bosluk kurali uygulanmaz: oturumun son mesajlari.
// oturum verilirse (cevap, sorunun sorulduğu oturumdan kurulur) ve o oturum aktif degilse: o oturumun son mesajlari.
// Silinmisse aktif oturuma dusulur.
export const SECILI_MAX = 60;
const seciliMax = () => Math.max(SECILI_MAX, ayar('hafiza.gecmisMesaj'));
export function currentSession(store, now = store.now(), { oturum = null } = {}) {
  const aktif = store.activeSession();
  const hedef = oturum != null && oturum !== aktif?.id ? store.getSession(oturum) : null;
  if (hedef) {
    const m = store.sessionMessages(hedef.id, seciliMax());
    return { start: m[0]?.ts ?? now, messages: m, prevGap: null };
  }
  const recent = store.recentMessages(200); // meta (ekler, dusunce) ayristirilmis haliyle
  const secildi = store.get('oturum_secildi_ts', 0);
  if (secildi && now - secildi < gapMs() && now >= secildi) { const m = recent.slice(-seciliMax()); return { start: m[0]?.ts ?? now, messages: m, prevGap: null }; }
  const segs = segment(recent);
  const last = segs.at(-1);
  if (!last || now - last.at(-1).ts >= gapMs()) return { start: now, messages: [], prevGap: last ? now - last.at(-1).ts : null };
  const prev = segs.at(-2);
  // Bu oturumda onceki konusma yoksa (yeni oturum) baska oturumlardaki son mesaja bakilir
  const oncekiTs = prev ? prev.at(-1).ts : store.db.prepare('SELECT ts AS t FROM messages WHERE ts < ? AND oturum != ? ORDER BY ts DESC LIMIT 1').get(last[0].ts, store.activeSession()?.id ?? -1)?.t;
  return { start: last[0].ts, messages: last, prevGap: oncekiTs ? last[0].ts - oncekiTs : null };
}

// Ozetlenmeyi bekleyen, bitmis konusmalar
export function closedUnsummarized(store, now = store.now()) {
  const lastEnd = store.db.prepare('SELECT MAX("end") AS e FROM konusmalar').get().e || 0;
  const msgs = store.db.prepare('SELECT * FROM messages WHERE ts > ? ORDER BY id').all(lastEnd);
  const segs = segment(msgs);
  if (segs.length && now - segs.at(-1).at(-1).ts < gapMs()) segs.pop(); // son konusma suruyor
  return segs;
}

const line = (m) => `${new Date(m.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ() })} ${m.role === 'sahip' ? 'Sahibin' : 'Sen'}${m.channel && !['web', 'cevap'].includes(m.channel) ? ` (${m.channel})` : ''}: ${m.text.replace(/\s+/g, ' ').slice(0, 300)}`;

const SYSTEM = `Sahibinle aranda geçen bir konuşmayı kendine not olarak özetliyorsun. 1-3 kısa cümle, birinci tekil şahıs ("konuştuk", "söz verdim").
Neler konuşuldu, ne karar verildi, ne söz verdin, açık kalan ne var. Selamlaşma ve küçük lafları atla. Uydurma; sadece konuşmada olan.
Özet günler sonra okunur: "bugün, yarın, haftaya" yazma, tarihi yaz (ör. "20 Mayıs 10:30'daki kontrol").
Sadece özeti yaz.`;

// Ozetlenecek satirlar gun adiyla: konusmada gecen "yarin" ozette dogru tarihe cevrilebilsin (Persona 15: 19 Mayis'taki
// "yarin 10:30 kontrol" 21 Mayis'ta yeniden okunup 22 Mayis sanildi)
const gunluSatir = (m) => `${new Date(m.ts).toLocaleString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ() })} ${line(m).replace(/^\S+ /, '')}`;

// Uzun konusmanin yalniz basi okunursa sondaki karar ve sozler ozete hic girmez: bastan bir parca, sondan daha cogu
export const basVeSon = (t, bas = 4000, son = 8000) => (t.length <= bas + son ? t : `${t.slice(0, bas)}\n[…ortası atlandı…]\n${t.slice(-son)}`);

export async function summarize({ llm, store, seg }) {
  const res = await llm.chat({ system: SYSTEM, deep: false, messages: [{ role: 'user', content: basVeSon(seg.map(gunluSatir).join('\n')) }] });
  const ozet = res.content.trim().replace(/^["“]|["”]$/g, '').slice(0, 600) || `${seg.length} mesajlık bir konuşma.`;
  store.db.prepare('INSERT INTO konusmalar(start, "end", n, ozet) VALUES (?, ?, ?, ?)').run(seg[0].ts, seg.at(-1).ts, seg.length, ozet);
  return ozet;
}

export function ozetsizKapat(store, seg) {
  const ozet = `${seg.length} mesajlık bir konuşma.`;
  store.db.prepare('INSERT INTO konusmalar(start, "end", n, ozet) VALUES (?, ?, ?, ?)').run(seg[0].ts, seg.at(-1).ts, seg.length, ozet);
  return ozet;
}

const ago = (ms) => (ms >= 86400e3 ? `${Math.round(ms / 86400e3)} gün` : ms >= 3600e3 ? `${Math.round(ms / 3600e3)} saat` : `${Math.max(1, Math.round(ms / 60e3))} dakika`);

// Muhakemeye: su anki konusma ne zaman basladi, onceki konusmalarin ozetleri
// oturum verilirse (ornegin Telegram turu) baglam o oturumdan kurulur, panelin aktif oturumundan degil
export function sessionText(store, now = store.now(), { recent = 0, oturum = null } = {}) {
  const parts = [];
  const past = store.db.prepare('SELECT * FROM konusmalar ORDER BY "end" DESC LIMIT ?').all(ayar('hafiza.oncekiOzet')).reverse();
  if (past.length) parts.push(`Önceki konuşmalarınız (kendi özetlerin, eskiden yeniye):\n${past.map((k) => `- ${whenText(k.start)}: ${k.ozet}`).join('\n')}`);
  const cur = currentSession(store, now, { oturum });
  // Sohbetin projesi: Seneschal sohbetleri kendisi projelere oturtur (sohbet_projesi)
  const o = oturum != null ? store.getSession?.(oturum) : store.activeSession?.();
  if (o && recent) {
    const projeler = (store.projects?.() || []).map((p) => p.ad).slice(0, 15);
    parts.push(o.proje ? `Bu sohbetin projesi: ${o.proje}.` : `Bu sohbet henüz bir projeye oturmadı.${projeler.length ? ` Bilinen projeler: ${projeler.join(', ')}.` : ''} Sohbetin konusu süren bir işse (proje, ders, başvuru…) sohbet_projesi ile koy.`);
  }
  if (cur.messages.length) {
    parts.push(`Şu anki konuşma ${whenText(cur.start)} başladı${cur.prevGap ? ` (öncekinden ${ago(cur.prevGap)} sonra)` : ''}.${recent ? ` Son mesajlar:\n${cur.messages.slice(-recent).map(line).join('\n')}` : ''}`);
  } else if (cur.prevGap != null) parts.push(`Sahibinle son konuşmanızın üzerinden ${ago(cur.prevGap)} geçti; şu an süren bir konuşma yok.`);
  return parts.join('\n\n');
}
