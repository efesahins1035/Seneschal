// Duyu: dosya sistemi. Izlenen klasorlere yeni dosya gelince "su geldi" der; ne anlama geldigine zihin karar verir.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fmtSize } from '../hands/system.js';
import { ayar } from '../core/ayar.js';
import { log } from '../core/log.js';

const SEEN_MAX = 5000; // klasor basina bilinen dosya ust siniri
const DEGISIM_MS = 12 * 3600e3; // ayni dosyanin degisikligi bu surede bir kez haber olur
const YENIDEN_MS = 3 * 60e3; // izleyici dusunce yeniden kurma araligi

// Yari inmis ya da gecici dosyalar olay degildir (bunlar algi gurultusu, karar degil)
// Sabit kisim (ayar listesinden bagimsiz) + kullanicinin Ayarlar > Algi > yokSay listesi (ek, sonek eslesmesi)
const NOISE = /(\.(?:cr|op|yandex)?download|\.partial|\.part|\.tmp|\.temp|\.aria2|\.!ut|~\$.*|desktop\.ini|thumbs\.db|\.~lock.*)$/i;

export function defaultDirs(env = process.env) {
  if (env.WATCH_DIRS) return env.WATCH_DIRS.split(';').map((s) => s.trim()).filter(Boolean);
  const h = os.homedir();
  return ['Downloads', 'Desktop', 'Documents'].map((d) => path.join(h, d)).filter((d) => fs.existsSync(d));
}

export function isNoise(name) {
  if (NOISE.test(name) || name.startsWith('.')) return true;
  const n = String(name).toLowerCase();
  return (ayar('algi.yokSay') || []).some((s) => { const e = String(s).trim().toLowerCase(); return e && n.endsWith(e); });
}

// Klasordeki dosyalarin o anki hali (boyut + degisme zamani)
const stamp = (st) => `${st.size}|${st.mtimeMs}`;
// Yalniz kok dosyalar (ozyinelemeli degil) ve en cok `max` tanesi: olay dongusu uzun bloke olmaz
function snapshot(dir, into, max = SEEN_MAX) {
  try {
    let n = 0;
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!d.isFile() || isNoise(d.name)) continue;
      if (n++ >= max) break;
      const full = path.join(dir, d.name);
      try { into.set(full, stamp(fs.statSync(full))); } catch { /* bu arada silindi */ }
    }
  } catch { /* klasor erisilemez */ }
}

// settleMs verilmezse Ayarlar > Algi > dosyaBeklemeSn (her olayda okunur)
// watchImpl/setTimer/clearTimer: test icin enjekte edilebilir
export function watchFiles({ bus, dirs = defaultDirs(), settleMs = null, seenMax = SEEN_MAX, watchImpl = fs.watch, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const timers = new Map();
  // Bilinen dosyalar: acilista klasorlerin fotografi. Explorer klasoru acinca kucuk resim icin dosyalara
  // dokunur ve Windows bunu "degisti" diye bildirir; boyutu ve zamani degismeyen dosya yeni sayilmaz.
  const seen = new Map();
  for (const dir of dirs) snapshot(dir, seen, seenMax);
  const remember = (full, key) => {
    seen.delete(full); // yeniden ekle: Map sirasi "en yeni sonda"
    seen.set(full, key);
    // Sinirsiz buyumesin: en eski kayitlar atilir
    while (seen.size > seenMax * Math.max(1, dirs.length)) seen.delete(seen.keys().next().value);
  };
  const haber = new Map(); // dosya -> son haber verildigi an
  const watchers = new Map(); // dir -> izleyici
  const retry = new Map(); // dir -> yeniden kurma zamanlayicisi
  let closed = false;
  function attach(dir) {
    if (closed) return;
    try {
      const w = watchImpl(dir, { persistent: true }, (type, name) => {
        if (!name || isNoise(String(name))) return;
        const full = path.join(dir, String(name));
        clearTimeout(timers.get(full));
        // Dosya inmeyi bitirsin diye bekle: boyut sabitlenince olay uret
        timers.set(full, setTimeout(() => settle(full, dir), settleMs ?? ayar('algi.dosyaBeklemeSn') * 1000));
      });
      // Klasor silinir ya da surucu cikarilirsa 'error' gelir: dinleyici yoksa surec duser
      w.on?.('error', (e) => {
        try { w.close(); } catch { /* zaten kapali */ }
        watchers.delete(dir);
        log.warn?.(`dosya izleyici durdu (${dir}): ${e?.message || e}; yeniden denenecek`);
        scheduleRetry(dir);
      });
      watchers.set(dir, w);
    } catch { /* klasor erisilemez */ }
  }
  // Klasor geri gelene kadar birkac dakikada bir yeniden dener
  function scheduleRetry(dir) {
    if (closed) return;
    const t = setTimer(() => {
      retry.delete(dir);
      if (closed) return;
      if (fs.existsSync(dir)) { snapshot(dir, seen, seenMax); attach(dir); } else scheduleRetry(dir);
    }, YENIDEN_MS);
    t?.unref?.();
    retry.set(dir, t);
  }
  for (const dir of dirs) attach(dir);

  function settle(full, dir) {
    timers.delete(full);
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) { seen.delete(full); return; } // silindi ya da klasor
      const key = stamp(st);
      if (seen.get(full) === key) return; // zaten biliniyordu, icerigi degismedi
      // Bilinen dosya yeniden kaydedildi: "geldi" degil "guncellendi"; uzerinde calisilan belge her kayitta olay uretmesin
      const biliniyor = seen.has(full);
      remember(full, key);
      const simdi = Date.now();
      for (const [f, t] of haber) if (simdi - t > DEGISIM_MS) haber.delete(f);
      const yeniHaber = !haber.has(full);
      haber.set(full, haber.get(full) ?? simdi);
      if (biliniyor && !yeniHaber) return;
      const where = path.basename(dir);
      bus.publish({
        source: 'dosya', kind: biliniyor ? 'dosya_degisti' : 'yeni_dosya',
        text: `${where} ${biliniyor ? 'klasöründeki dosya güncellendi' : 'klasörüne dosya geldi'}: ${path.basename(full)} (${fmtSize(st.size)})`,
        data: { yol: full, klasor: dir, boyut: st.size, uzanti: path.extname(full).toLowerCase(), zaman: st.mtime.toISOString() },
      });
    });
  }

  return {
    dirs,
    seenSize: () => seen.size,
    close: () => { closed = true; watchers.forEach((w) => w.close()); timers.forEach(clearTimeout); retry.forEach((t) => clearTimer(t)); },
  };
}
