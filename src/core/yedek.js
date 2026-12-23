// Gunluk yedek: data/yedekler/gunluk/seneschal-YYYY-AA-GG.db, son 7 gun. Dosya butun ve tutarlidir (VACUUM INTO);
// geri yuklemek icin Seneschal kapaliyken data/seneschal.db yerine konur (varsa -wal ve -shm silinir).
import fs from 'node:fs';
import path from 'node:path';
import { TZ } from './zaman.js';

const SAKLA = 7;
const AD = /^seneschal-\d{4}-\d{2}-\d{2}\.db$/;
const klasor = (dataDir) => path.join(dataDir, 'yedekler', 'gunluk');

// Bugunun yedegi yoksa alir; dosya yolunu, gerek yoksa null doner
export function gunlukYedek(store, dataDir, now = store.now()) {
  const dir = klasor(dataDir);
  const hedef = path.join(dir, `seneschal-${new Date(now).toLocaleDateString('en-CA', { timeZone: TZ() })}.db`);
  if (fs.existsSync(hedef)) return null;
  fs.mkdirSync(dir, { recursive: true });
  // Once gecici ad: yarim kalan yedek tamam sanilmasin ve eskileri silmesin
  const gecici = path.join(dir, 'yarim.tmp');
  fs.rmSync(gecici, { force: true });
  store.db.prepare('VACUUM INTO ?').run(gecici);
  fs.renameSync(gecici, hedef);
  for (const f of fs.readdirSync(dir).filter((x) => AD.test(x)).sort().slice(0, -SAKLA)) fs.rmSync(path.join(dir, f), { force: true });
  return hedef;
}

// Sahibi bir seyi unutturunca eski yedeklerde de kalmaz: gunluk yedekler silinir, guncel halden yenisi alinir
export function yedekleriYenile(store, dataDir) {
  const dir = klasor(dataDir);
  if (!fs.existsSync(dir)) return null;
  for (const f of fs.readdirSync(dir).filter((x) => AD.test(x))) fs.rmSync(path.join(dir, f), { force: true });
  return gunlukYedek(store, dataDir);
}
