// Yaziya cevirmede bilinen adlar (ElevenLabs keyterms): Scribe ozel adlari ("Loris" -> "Louis") en cok burada yanlis duyar.
// Kisiye ozel hicbir ad kodda yok: asistanin ve sahibinin adi kimlikten, tanidiklar iliskilerden gelir.
// Sabit liste yalniz genel uygulama adlari.
const GENEL = ['Seneschal', 'Senecharm', 'Telegram', 'WhatsApp', 'Chrome', 'Opera', 'Spotify', 'Discord', 'Obsidian', 'YouTube', 'GitHub', 'ChatGPT', 'Claude Code', 'Codex'];
const YASAK = /[<>{}[\]\\]/g;

export function sesTerimleri(store, { enCok = 90 } = {}) {
  const terimler = new Map();
  const ekle = (t) => {
    const s = String(t || '').replace(YASAK, '').replace(/\s+/g, ' ').trim();
    if (s.length < 2 || s.length > 50 || s.split(' ').length > 5) return;
    const k = s.toLocaleLowerCase('tr');
    if (!terimler.has(k)) terimler.set(k, s);
  };
  const k = store.get('kimlik', null) || {};
  ekle(k.ad);
  ekle(k.sahip?.ad);
  // Tanidiklar: en son guncellenenler once
  try {
    for (const r of store.db.prepare("SELECT ad FROM varliklar WHERE tur != 'sahip' ORDER BY updated DESC LIMIT 60").all()) ekle(r.ad);
  } catch { /* iliski tablosu henuz yok */ }
  for (const g of GENEL) ekle(g);
  return [...terimler.values()].slice(0, enCok);
}
