// Zihin haritasi: arayuzdeki "Zihin" kuresi icin dugumler ve GERCEK baglar (suslu cizgi yok).
// Katmanlar (merkezden disa): temel anilar, anilar, konusma ozetleri, gundem, olaylar, ic ses.
// Baglar:
//   olay -> ani / gundem : o olay dusunulurken hatirla / gundem_ekle ile dogdu (eylem kaydindan)
//   ani  -> ani          : ayni konu (kisi, sey)
//   konusma -> ani       : ani o konusmanin suresi icinde yazildi
const clip = (s, n) => (String(s || '').length > n ? `${String(s).slice(0, n - 1)}…` : String(s || ''));

export function mindGraph(store, { events = 250, musings = 60 } = {}) {
  const db = store.db;
  const nodes = [];
  const links = [];
  const add = (n) => { nodes.push(n); return n.id; };

  const mems = db.prepare('SELECT * FROM memories ORDER BY id').all();
  for (const m of mems) add({ id: `m${m.id}`, tur: m.core ? 'temel' : 'ani', baslik: m.subject || m.kind, metin: m.text, ts: m.updated || m.ts, agirlik: m.weight, alt: m.kind, ref: m.id });

  const kons = db.prepare('SELECT * FROM konusmalar ORDER BY "end" DESC LIMIT 60').all();
  for (const k of kons) add({ id: `k${k.id}`, tur: 'konusma', baslik: `${k.n} mesajlık konuşma`, metin: k.ozet, ts: k.end, start: k.start, agirlik: Math.min(3, 1 + k.n / 20) });

  const ag = db.prepare("SELECT * FROM agenda WHERE status = 'acik' OR updated >= ? ORDER BY id DESC LIMIT 60").all(store.now() - 30 * 86400e3);
  for (const a of ag) add({ id: `g${a.id}`, tur: 'gundem', baslik: a.title, metin: [a.note, a.status !== 'acik' ? `(${a.status})` : ''].filter(Boolean).join(' '), ts: a.updated, due: a.due, durum: a.status, agirlik: a.status === 'acik' ? 2 : 1 });

  const evs = db.prepare('SELECT id, ts, source, kind, text, status, salience FROM events ORDER BY id DESC LIMIT ?').all(events);
  for (const e of evs) add({ id: `e${e.id}`, tur: 'olay', baslik: `${e.source}/${e.kind}`, metin: clip(e.text, 400), ts: e.ts, durum: e.status, agirlik: e.status === 'dusunuldu' ? 1.6 : 0.6 + (e.salience || 0) / 10 });

  for (const m of db.prepare('SELECT * FROM musings ORDER BY id DESC LIMIT ?').all(musings)) add({ id: `i${m.id}`, tur: 'icses', baslik: 'Aklından geçen', metin: m.text, ts: m.ts, agirlik: 0.8 });

  const has = new Set(nodes.map((n) => n.id));
  const link = (a, b, tur) => { if (a !== b && has.has(a) && has.has(b)) links.push({ a, b, tur }); };

  // Olaydan doganlar: eylem kaydinin sonucundaki kimlik
  for (const r of db.prepare("SELECT event_id, tool, result FROM actions WHERE event_id IS NOT NULL AND tool IN ('hatirla', 'gundem_ekle') AND status = 'yapildi'").all()) {
    const id = String(r.result || '').match(/#(\d+)/)?.[1];
    if (id) link(`e${r.event_id}`, `${r.tool === 'hatirla' ? 'm' : 'g'}${id}`, 'dogurdu');
  }
  // Ayni konudaki anilar (zincir: her biri bir oncekine)
  const bySubject = new Map();
  for (const m of mems) {
    const k = String(m.subject || '').toLocaleLowerCase('tr').trim();
    if (!k) continue;
    if (bySubject.has(k)) link(`m${bySubject.get(k)}`, `m${m.id}`, 'konu');
    bySubject.set(k, m.id);
  }
  // Konusma suresince yazilan anilar
  for (const k of kons) for (const m of mems) if (m.ts >= k.start && m.ts <= k.end + 60e3) link(`k${k.id}`, `m${m.id}`, 'konusma');

  return { nodes, links, now: store.now() };
}
