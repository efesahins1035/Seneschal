// Kaldirici: Seneschal'i durdurur, kisayollarini ve Windows acilis kaydini kaldirir; istenirse butun veriyi siler.
// Veri korunursa ve program klasorunun icindeyse once kullanici klasorune tasinir (program silinince kaybolmasin).
// Program klasoru yalniz kurucunun actigi kurulumda (.kurulum dosyasi varsa) silinir; gelistirme klasorune dokunulmaz.
// Kullanim: node scripts/kaldir.js [--evet] [--veri-sil | --veri-koru] [--prova]
// --prova: sorular sorulur, adimlar gosterilir; hicbir surec durdurulmaz, hicbir dosya silinmez
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../src/core/ortam.js';
import { bannerYaz } from '../src/core/banner.js';

const BETIK_KOKU = fileURLToPath(new URL('..', import.meta.url));
const ROOT = path.resolve(process.env.SENESCHAL_KOK || BETIK_KOKU);
loadEnv(path.join(ROOT, '.env'));
const DATA = path.resolve(process.env.SENESCHAL_DATA || path.join(ROOT, 'data'));
const STARTUP = process.env.SENESCHAL_STARTUP_LINK || path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Seneschal.lnk');
const arg = new Set(process.argv.slice(2));

let kurulum = null;
try { kurulum = JSON.parse(fs.readFileSync(path.join(ROOT, '.kurulum'), 'utf8')); } catch { kurulum = null; }
const icinde = (alt, ust) => { const r = path.relative(ust, alt); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

const prova = arg.has('--prova');
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));

async function sor(rl, soru) { return rl ? (await rl.question(soru)).trim() : ''; }

let gecikmeliSil = false;
const rl = arg.has('--evet') ? null : readline.createInterface({ input: process.stdin, output: process.stdout });
try {
  if (rl) bannerYaz();
  const gorunenKok = prova ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'Seneschal') : ROOT;
  if (prova) console.log('(prova: hiçbir şey değişmeyecek)');
  console.log(`Seneschal kaldırılacak: ${gorunenKok}`);
  if (rl && (await sor(rl, 'Devam etmek için KALDIR yaz: ')).toLocaleUpperCase('tr-TR') !== 'KALDIR') {
    console.log('Vazgeçildi, hiçbir şey değişmedi.');
    await rl.question('Kapatmak için Enter… ');
    process.exit(0);
  }
  let veriSil = arg.has('--veri-sil');
  if (!veriSil && !arg.has('--veri-koru') && rl) {
    console.log('Veri: hafıza, konuşmalar, ayarlar, anahtarlar ve WhatsApp oturumu.');
    veriSil = /^e/i.test(await sor(rl, 'Veriler de silinsin mi? Geri alınamaz. (e/H): '));
  }

  if (prova) {
    const menu = path.join(process.env.APPDATA || os.homedir(), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
    const adimlar = [
      'Seneschal durduruldu.',
      'Pet kapatıldı.',
      'Windows açılış kaydı kaldırıldı.',
      `Kısayol kaldırıldı: ${path.join(menu, 'Seneschal.lnk')}`,
      `Kısayol kaldırıldı: ${path.join(menu, "Seneschal'ı kaldır.lnk")}`,
      `Kısayol kaldırıldı: ${path.join(os.homedir(), 'Desktop', 'Seneschal.lnk')}`,
      veriSil ? 'Veriler silindi.' : `Veriler korundu: ${path.join(os.homedir(), `Seneschal-veri-${new Date().toISOString().slice(0, 10)}`)}`,
      'Program dosyaları pencere kapanınca silinecek.',
      'Seneschal kaldırıldı.',
    ];
    for (const a of adimlar) { await uyu(450); console.log(a); }
    console.log('\nProva bitti; hiçbir şey değişmedi.');
    if (rl) await rl.question('Kapatmak için Enter… ');
    process.exit(0);
  }

  // 1. Calisiyorsa durdur: once yerel uctan (kilit acik olsa da kapanis ucu yok; tek kopya kilidindeki surec sonlandirilir)
  try {
    const { pid } = JSON.parse(fs.readFileSync(path.join(DATA, 'calisiyor.kilit'), 'utf8'));
    if (pid && pid !== process.pid) { process.kill(pid); console.log('Seneschal durduruldu.'); }
  } catch { /* calismiyor */ }
  if (process.platform === 'win32' && !process.env.SENESCHAL_KOK) {
    // Pet (Electron) bu klasorden calisiyorsa kapat
    spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -like ($env:KOK + '*') } | Stop-Process -Force"],
    { env: { ...process.env, KOK: ROOT }, windowsHide: true });
  }
  await new Promise((r) => setTimeout(r, 1500)); // dosya kilitleri birakilsin

  // 2. Windows acilis kaydi ve kurucunun actigi kisayollar
  for (const lnk of [STARTUP, ...(kurulum?.kisayollar || [])]) {
    try { if (fs.existsSync(lnk)) { fs.unlinkSync(lnk); console.log(`Kısayol kaldırıldı: ${lnk}`); } } catch (e) { console.warn(`Kısayol kaldırılamadı (${lnk}): ${e.message}`); }
  }

  // 3. Veri
  if (veriSil) {
    fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    console.log('Veriler silindi.');
  } else if (kurulum && !kurulum.yerinde && icinde(DATA, ROOT) && fs.existsSync(DATA)) {
    const hedef = path.join(os.homedir(), `Seneschal-veri-${new Date().toISOString().slice(0, 10)}`);
    fs.cpSync(DATA, hedef, { recursive: true });
    console.log(`Veriler korundu: ${hedef}`);
  } else if (fs.existsSync(DATA)) {
    console.log(`Veriler yerinde kaldı: ${DATA}`);
  }

  // 4. Program dosyalari: yalniz kurucunun actigi klasor
  if (!kurulum) {
    console.log('Bu bir geliştirme klasörü; program dosyalarına dokunulmadı.');
  } else if (kurulum.yerinde) {
    console.log('Yerinde kurulum; program dosyalarına dokunulmadı.');
  } else if (path.resolve(ROOT) === path.resolve(BETIK_KOKU) && process.platform === 'win32') {
    gecikmeliSil = true;
    console.log('Program dosyaları pencere kapanınca silinecek.');
  } else {
    fs.rmSync(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    console.log('Program dosyaları silindi.');
  }
  if (kurulum?.ollama) console.log('Ollama ayrı bir program olarak kuruldu; istersen Windows Ayarlar > Uygulamalar\'dan kaldır.');
  console.log('Seneschal kaldırıldı.');
  if (rl) await rl.question('Kapatmak için Enter… ');
} catch (e) {
  console.error(`Kaldırılamadı: ${e.message}`);
  gecikmeliSil = false;
  if (rl) await rl.question('Kapatmak için Enter… ');
  process.exitCode = 1;
} finally {
  rl?.close();
}

// Kendi klasorunu calisirken silemez: bu surec ve onu acan pencere kapandiktan sonra silen ayri bir islem birakir.
// timeout konsolsuz calismaz (hemen cikar); ping ile beklenir. Kilitli kalan dosya icin 20 kez denenir.
if (gecikmeliSil) {
  const bekle = (sn) => `ping -n ${sn + 1} 127.0.0.1 >nul`;
  const komut = `${bekle(2)} & for /l %i in (1,1,20) do @if exist "${ROOT}" (rmdir /s /q "${ROOT}" 2>nul & ${bekle(1)})`;
  spawn('cmd.exe', ['/d', '/s', '/c', `"${komut}"`], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true, cwd: os.tmpdir() }).unref();
}
