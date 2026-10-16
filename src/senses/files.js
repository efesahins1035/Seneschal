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

export function watchFiles({ bus, dirs = defaultDirs(), settleMs = 4000 }) {
  const timers = new Map();
  const seen = new Map(); // ayni dosya icin tekrar tekrar olay uretme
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
      if (err || !st.isFile()) return; // silindi ya da klasor
      const key = `${full}|${st.size}|${st.mtimeMs}`;
      if (seen.get(full) === key) return;
      seen.set(full, key);
      // Aylarca acik kalan bir sistemde sinirsiz buyumesin: en eskileri birak
      if (seen.size > 2000) for (const k of [...seen.keys()].slice(0, 500)) seen.delete(k);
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
