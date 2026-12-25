// Saat dilimi degisince (tasinma, uzun seyahat) duvar saatiyle anlamli kayitlar yeni dilime tasinir:
// tekrarlayan hatirlatmalar ("her sabah 08:00") ve saati soylenmemis tarihler (gun sonu 23:59:59; yoksa "20:59" gibi
// uydurma bir saat gorunurdu). Tek seferlik saatli kayitlar ayni anda kalir: bulusma saati kisinin tasinmasiyla degismez.
import { saatsizMi, sonrakiTekrar } from './zaman.js';
import { tzToUtc } from '../senses/ical.js';

export function dilimeTasi(store, eski, yeni, now = Date.now()) {
  if (!eski || !yeni || eski === yeni) return 0;
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: eski, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const tasi = (ts) => {
    const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, Number(x.value)]));
    return tzToUtc({ y: p.year, mo: p.month, d: p.day, h: p.hour, mi: p.minute, s: p.second }, yeni);
  };
  const db = store.db;
  let n = 0;
  for (const it of db.prepare('SELECT id, due, tekrar, bitis FROM intentions WHERE done = 0 AND due IS NOT NULL').all()) {
    if (!it.tekrar && !saatsizMi(it.due, eski)) continue;
    let due = tasi(it.due);
    // Doguya gidince siradaki saat gecmise dusebilir: gec kalmis gibi calmaz, bir sonrakine gecer
    for (let i = 0; it.tekrar && it.due > now && due <= now && i < 3; i++) due = sonrakiTekrar(due, it.tekrar, yeni) || due;
    db.prepare('UPDATE intentions SET due = ?, bitis = ? WHERE id = ?').run(due, it.bitis ? tasi(it.bitis) : null, it.id);
    n++;
  }
  for (const a of db.prepare("SELECT id, due FROM agenda WHERE status = 'acik' AND due IS NOT NULL").all()) {
    if (!saatsizMi(a.due, eski)) continue;
    db.prepare('UPDATE agenda SET due = ? WHERE id = ?').run(tasi(a.due), a.id);
    n++;
  }
  return n;
}
