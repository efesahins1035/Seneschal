// Giris noktasi: ortami yukler, tek kopya calistigindan emin olur, uygulamayi baslatir ve duzgun kapatir.
// Ilk import: arka planda baslatilan programlar cmd penceresi acmasin (bkz. core/hide-windows.js)
import './core/hide-windows.js';
import fs from 'node:fs';
import path from 'node:path';
import { exec, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { initLog, log } from './core/log.js';
import { otherStarting, takeLock } from './core/lock.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
loadEnv(path.join(ROOT, '.env'));
const DATA = process.env.SENESCHAL_DATA || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT || 7900);
const URL_ = `http://127.0.0.1:${PORT}`;
const OPEN = process.argv.includes('--ac');
initLog(path.join(DATA, 'logs'));

process.on('unhandledRejection', (e) => log.error('Yakalanmamış hata:', e));
process.on('uncaughtException', (e) => log.error('Beklenmeyen hata:', e));

// Zaten calisiyorsa ikinci kopyayi acma; var olani goster
try {
  const r = await fetch(`${URL_}/api/health`, { signal: AbortSignal.timeout(1500) });
  if (r.ok) {
    log.info('Zaten çalışıyor:', URL_);
    if (OPEN) openBrowser(URL_);
    process.exit(0);
  }
} catch { /* calismiyor, devam */ }

// Acilis yavas olabilir: o sirada baslatilan ikinci kopya (or. pet) cikmali (bkz. core/lock.js)
const LOCK = path.join(DATA, 'calisiyor.kilit');
if (otherStarting(LOCK)) {
  log.info('Başka bir kopya zaten açılıyor; bu kopya kapanıyor.');
  process.exit(0);
}
if (!takeLock(LOCK)) {
  log.info('Başka bir kopya zaten açılıyor; bu kopya kapanıyor.');
  process.exit(0);
}

let app;
try {
  app = await createApp({ dataDir: DATA, port: PORT });
  await app.start();
} catch (e) {
  log.error(e.code === 'EADDRINUSE' ? `${PORT} portu başka bir program tarafından kullanılıyor.` : 'Başlatılamadı:', e);
  process.exit(1);
}
if (OPEN) openBrowser(URL_);

let closing = false;
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
  process.on(sig, async () => {
    if (closing) return;
    closing = true;
    log.info('Kapanıyor…');
    // Kapanis asilirsa 10 sn sonra zorla cik (SSE/kanal takilmasi kapanmayi engellemesin)
    let zaman;
    const sinir = new Promise((r) => { zaman = setTimeout(() => r('sure'), 10e3); });
    const r = await Promise.race([app.stop().then(() => 'tamam', (e) => { log.warn('Kapanış hatası:', e?.message); return 'hata'; }), sinir]);
    clearTimeout(zaman);
    if (r === 'sure') log.warn('Kapanış 10 sn içinde bitmedi; zorla çıkılıyor.');
    process.exit(0);
  });
}

// Arayuz: pet kuruluysa kendi penceresinde (adresle ugrasmadan; pet zaten aciksa onun paneli one gelir),
// degilse varsayilan tarayicida
function openBrowser(u) {
  const pet = path.join(ROOT, 'pet');
  const electron = path.join(pet, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
  if (fs.existsSync(electron)) {
    try {
      const child = spawn(electron, [pet, '--panel'], { cwd: pet, detached: true, stdio: 'ignore', windowsHide: false });
      child.on('error', () => openInBrowser(u));
      child.unref();
      return;
    } catch { /* tarayiciya dus */ }
  }
  openInBrowser(u);
}
function openInBrowser(u) {
  const cmd = process.platform === 'win32' ? `start "" "${u}"` : process.platform === 'darwin' ? `open "${u}"` : `xdg-open "${u}"`;
  exec(cmd);
}

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
