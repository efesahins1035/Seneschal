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
import { loadEnv } from './core/ortam.js';
import { bannerYaz } from './core/banner.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
loadEnv(path.join(ROOT, '.env'));
const DATA = process.env.SENESCHAL_DATA || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT || 7900);
const URL_ = `http://127.0.0.1:${PORT}`;
const OPEN = process.argv.includes('--ac');
initLog(path.join(DATA, 'logs'));
if (process.stdout.isTTY) bannerYaz();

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
  app = await createApp({ dataDir: DATA, port: PORT, selam: true, sistemDilimi: Intl.DateTimeFormat().resolvedOptions().timeZone });
  await app.start();
} catch (e) {
  log.error(e.code === 'EADDRINUSE' ? `${PORT} portu başka bir program tarafından kullanılıyor.` : 'Başlatılamadı:', e);
  process.exit(1);
}
if (OPEN) openBrowser(URL_);

let closing = false;
async function kapan(neden = '') {
  if (closing) return;
  closing = true;
  log.info(`Kapanıyor…${neden ? ` (${neden})` : ''}`);
  app.guncelleme?.dur();
  // Kapanis asilirsa 10 sn sonra zorla cik (SSE/kanal takilmasi kapanmayi engellemesin)
  let zaman;
  const sinir = new Promise((r) => { zaman = setTimeout(() => r('sure'), 10e3); });
  const r = await Promise.race([app.stop().then(() => 'tamam', (e) => { log.warn('Kapanış hatası:', e?.message); return 'hata'; }), sinir]);
  clearTimeout(zaman);
  if (r === 'sure') log.warn('Kapanış 10 sn içinde bitmedi; zorla çıkılıyor.');
  process.exit(0);
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => kapan());
// Uygulama ici guncelleme: sunucu duzgun kapanir, pet kurucuyu calistirir (core/guncelleme.js)
app.kapan = kapan;
app.guncelleme?.baslat();

// Arayuz: pet kuruluysa kendi penceresinde (adresle ugrasmadan; pet zaten aciksa onun paneli one gelir),
// degilse varsayilan tarayicida
function openBrowser(u) {
  // Kurulu uygulama (Seneschal-Setup.exe): sunucuyu pet baslatir ve kendi exe'sini SENESCHAL_PAKET_EXE ile bildirir
  const paket = process.env.SENESCHAL_PAKET_EXE;
  if (paket && fs.existsSync(paket)) {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE; // yoksa exe pet olarak degil duz Node olarak acilir
    try { const child = spawn(paket, ['--panel'], { detached: true, stdio: 'ignore', windowsHide: false, env }); child.on('error', () => openInBrowser(u)); child.unref(); return; } catch { /* tarayiciya dus */ }
  }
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

