// Konusmalar: sahibiyle tek bir iliski (web, Telegram, ses ayni sohbetin parcasi; insan gibi, nereden yazarsa
// yazsin hatirlar). Zaman bolumler: 3 saatten uzun ara yeni konusma baslatir. Baglama sadece o anki konusma
// girer; biten konusmalar 1-3 cumleyle ozetlenir ve sonrakilere ozet olarak tasinir.
// Baskalarinin mesajlari (WhatsApp...) sohbet degil, olaydir; buraya karismaz.
import { whenText } from './context.js';

export const GAP = 3 * 3600e3;

// Mesajlari (eskiden yeniye) aralara gore konusmalara boler
export function segment(msgs, gap = GAP) {
  const out = [];
  for (const m of msgs) {
    const cur = out.at(-1);
    if (cur && m.ts - cur.at(-1).ts < gap) cur.push(m);
    else out.push([m]);
  }
  return out;
}

// Su anki konusma: son mesajdan geriye, ara 3 saati gecene kadar (en fazla 200 mesaj)
export function currentSession(store, now = store.now()) {
  const recent = store.db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 200').all().reverse();
  const segs = segment(recent);
  const last = segs.at(-1);
  if (!last || now - last.at(-1).ts >= GAP) return { start: now, messages: [], prevGap: last ? now - last.at(-1).ts : null };
  const prev = segs.at(-2);
  return { start: last[0].ts, messages: last, prevGap: prev ? last[0].ts - prev.at(-1).ts : null };
}

// Ozetlenmeyi bekleyen, bitmis konusmalar
export function closedUnsummarized(store, now = store.now()) {
  const lastEnd = store.db.prepare('SELECT MAX("end") AS e FROM konusmalar').get().e || 0;
  const msgs = store.db.prepare('SELECT * FROM messages WHERE ts > ? ORDER BY id').all(lastEnd);
  const segs = segment(msgs);
  if (segs.length && now - segs.at(-1).at(-1).ts < GAP) segs.pop(); // son konusma suruyor
  return segs;
}

const line = (m) => `${new Date(m.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })} ${m.role === 'sahip' ? 'Sahibin' : 'Sen'}${m.channel && !['web', 'cevap'].includes(m.channel) ? ` (${m.channel})` : ''}: ${m.text.replace(/\s+/g, ' ').slice(0, 300)}`;

const SYSTEM = `Sahibinle aranda geçen bir konuşmayı kendine not olarak özetliyorsun. 1-3 kısa cümle, birinci tekil şahıs ("konuştuk", "söz verdim").
Neler konuşuldu, ne karar verildi, ne söz verdin, açık kalan ne var. Selamlaşma ve küçük lafları atla. Uydurma; sadece konuşmada olan.
Sadece özeti yaz.`;

export async function summarize({ llm, store, seg }) {
  const res = await llm.chat({ system: SYSTEM, deep: false, messages: [{ role: 'user', content: seg.map(line).join('\n').slice(0, 12000) }] });
  const ozet = res.content.trim().replace(/^["“]|["”]$/g, '').slice(0, 600) || `${seg.length} mesajlık bir konuşma.`;
  store.db.prepare('INSERT INTO konusmalar(start, "end", n, ozet) VALUES (?, ?, ?, ?)').run(seg[0].ts, seg.at(-1).ts, seg.length, ozet);
  return ozet;
}

const ago = (ms) => (ms >= 86400e3 ? `${Math.round(ms / 86400e3)} gün` : ms >= 3600e3 ? `${Math.round(ms / 3600e3)} saat` : `${Math.max(1, Math.round(ms / 60e3))} dakika`);

// Muhakemeye: su anki konusma ne zaman basladi, onceki konusmalarin ozetleri
export function sessionText(store, now = store.now(), { recent = 0 } = {}) {
  const parts = [];
  const past = store.db.prepare('SELECT * FROM konusmalar ORDER BY "end" DESC LIMIT 5').all().reverse();
  if (past.length) parts.push(`Önceki konuşmalarınız (kendi özetlerin, eskiden yeniye):\n${past.map((k) => `- ${whenText(k.start)}: ${k.ozet}`).join('\n')}`);
  const cur = currentSession(store, now);
  if (cur.messages.length) {
    parts.push(`Şu anki konuşma ${whenText(cur.start)} başladı${cur.prevGap ? ` (öncekinden ${ago(cur.prevGap)} sonra)` : ''}.${recent ? ` Son mesajlar:\n${cur.messages.slice(-recent).map(line).join('\n')}` : ''}`);
  } else if (cur.prevGap != null) parts.push(`Sahibinle son konuşmanızın üzerinden ${ago(cur.prevGap)} geçti; şu an süren bir konuşma yok.`);
  return parts.join('\n\n');
}
