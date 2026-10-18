// Duyu: dosya sistemi. Izlenen klasorlere yeni dosya gelince "su geldi" der; ne anlama geldigine zihin karar verir.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fmtSize } from '../hands/system.js';

// Yari inmis ya da gecici dosyalar olay degildir (bunlar algi gurultusu, karar degil)
const NOISE = /(\.crdownload|\.part|\.tmp|\.download|\.partial|~\$.*|\.lnk|desktop\.ini|thumbs\.db|\.~lock.*)$/i;

export function defaultDirs(env = process.env) {
  if (env.WATCH_DIRS) return env.WATCH_DIRS.split(';').map((s) => s.trim()).filter(Boolean);
  const h = os.homedir();
  return ['Downloads', 'Desktop', 'Documents'].map((d) => path.join(h, d)).filter((d) => fs.existsSync(d));
}

export function isNoise(name) { return NOISE.test(name) || name.startsWith('.'); }

// Klasordeki dosyalarin o anki hali (boyut + degisme zamani)
const stamp = (st) => `${st.size}|${st.mtimeMs}`;
function snapshot(dir, into) {
  try {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!d.isFile() || isNoise(d.name)) continue;
      const full = path.join(dir, d.name);
      try { into.set(full, stamp(fs.statSync(full))); } catch { /* bu arada silindi */ }
    }
  } catch { /* klasor erisilemez */ }
}

export function watchFiles({ bus, dirs = defaultDirs(), settleMs = 4000 }) {
  const timers = new Map();
  // Bilinen dosyalar: acilista klasorlerin fotografi. Explorer klasoru acinca kucuk resim icin dosyalara
  // dokunur ve Windows bunu "degisti" diye bildirir; boyutu ve zamani degismeyen dosya yeni sayilmaz.
  const seen = new Map();
  for (const dir of dirs) snapshot(dir, seen);
  const watchers = [];
  for (const dir of dirs) {
    try {
      const w = fs.watch(dir, { persistent: true }, (type, name) => {
        if (!name || isNoise(String(name))) return;
        const full = path.join(dir, String(name));
        clearTimeout(timers.get(full));
        // Dosya inmeyi bitirsin diye bekle: boyut sabitlenince olay uret
        timers.set(full, setTimeout(() => settle(full, dir), settleMs));
      });
      watchers.push(w);
    } catch { /* klasor erisilemez */ }
  }

  function settle(full, dir) {
    timers.delete(full);
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) { seen.delete(full); return; } // silindi ya da klasor
      const key = stamp(st);
      if (seen.get(full) === key) return; // zaten biliniyordu, icerigi degismedi
      seen.set(full, key);
      const where = path.basename(dir);
      bus.publish({
        source: 'dosya', kind: 'yeni_dosya',
        text: `${where} klasörüne dosya geldi: ${path.basename(full)} (${fmtSize(st.size)})`,
        data: { yol: full, klasor: dir, boyut: st.size, uzanti: path.extname(full).toLowerCase(), zaman: st.mtime.toISOString() },
      });
    });
  }

  return { dirs, close: () => { watchers.forEach((w) => w.close()); timers.forEach(clearTimeout); } };
}
