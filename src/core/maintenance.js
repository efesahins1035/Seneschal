// Bakim: veritabani zamanla sismesin. Gunde bir calisir. Sahibiyle konusmalar, eylem kayitlari
// (ne yapti, kim onayladi) ve hafiza SILINMEZ; hafizayi duzenlemek yansitmanin (reflect) isidir.
// Silinenler sadece degeri gecmis olanlar:
//   - onemsiz bulunup not edilen olaylar (30 gun) ve 30 gunden eski olaylarin ham verisi (metin kalir)
//   - ic ses: son 300 kayit
//   - bitmis kendine notlar (30 gun), kapanmis gundem (60 gun)
//   - duzen izi (kimden, hangi gun): 125 gun (mind/beklenti.js)
import { ayar } from './ayar.js';
import { izSakla } from '../mind/beklenti.js';
const DAY = 86400e3;

export function tidy(store, now = store.now()) {
  const db = store.db;
  const run = (sql, ...a) => Number(db.prepare(sql).run(...a).changes);
  const saklama = ayar('hafiza.olaySaklamaGun') * DAY; // Ayarlar > Hafiza
  izSakla(store, now - saklama, now); // ham veri silinmeden once
  const out = {
    olay: run("DELETE FROM events WHERE status = 'not_edildi' AND ts < ?", now - saklama),
    olayVerisi: run('UPDATE events SET data = NULL WHERE data IS NOT NULL AND ts < ?', now - saklama),
    icSes: run('DELETE FROM musings WHERE id NOT IN (SELECT id FROM musings ORDER BY id DESC LIMIT 300)'),
    not: run('DELETE FROM intentions WHERE done = 1 AND due < ?', now - 30 * DAY),
    gundem: run("DELETE FROM agenda WHERE status != 'acik' AND updated < ?", now - 60 * DAY),
  };
  try { db.exec('PRAGMA optimize'); } catch { /* onemsiz */ }
  store.set('bakim_at', now);
  return out;
}

// Gunde bir kez (son bakimdan 24 saat gectiyse); uygulama acilisinda ve 6 saatte bir kontrol edilir
export function tidyIfDue(store, now = store.now()) {
  return now - store.get('bakim_at', 0) >= DAY ? tidy(store, now) : null;
}
