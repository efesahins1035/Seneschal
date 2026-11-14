// ESKI (0.3 kukuleta kimligi). 0.4 ikonlari scripts/ikon-raster.mjs ile uretilir; bunu calistirmak yeni ikonlarin ustune yazar.
// Uygulama ikonlarını üretir. Çalıştırma (Electron ile, repo kökünden):
//   pet\node_modules\electron\dist\electron.exe scripts\ikon.js
// Çıktılar: public/icon-192.png, public/icon-512.png, public/apple-touch-icon.png,
//           pet/icon.png (256), pet/icon.ico + public/favicon.ico (16,24,32,48,64,256).
// Her boyut SVG'den hedef boyutta rasterleştirilir (büyükten küçültme yok).
// Kaynağı değiştirmek için yalnız KAYNAK sabitini düzenle.
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIco } from './ico.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const KAYNAK = path.join(ROOT, 'public', 'icon.svg');
const SADE_MAX = 32; // bu boyut ve altında sadeleştirilmiş varyant

// Küçük boyut varyantı: aynı kimlik (koyu zemin, ayaz mavisi kukuleta, bakır kor), kalın ve boşluğu geniş.
const SADE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#060912"/><path fill="#b9caee" fill-rule="evenodd" d="M32 6C19 6 12 17 12 29v29h40V29C52 17 45 6 32 6Zm0 13c-5 0-8.6 4.5-8.6 10.400S27 40 32 40s8.6-4.700 8.6-10.600S37 19 32 19Z"/><circle cx="32" cy="49" r="5.5" fill="#f0a35e"/></svg>';

const PNG_BOYUTLARI = [16, 24, 32, 48, 64, 128, 180, 192, 256, 512];
const ICO_BOYUTLARI = [16, 24, 32, 48, 64, 256];
const CIKTI = {
  'public/icon-192.png': 192, 'public/icon-512.png': 512, 'public/apple-touch-icon.png': 180, 'pet/icon.png': 256,
};

async function main() {
  const tam = fs.readFileSync(KAYNAK, 'utf8');
  const win = new BrowserWindow({ show: false, width: 64, height: 64, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<html></html>');
  const png = {};
  for (const s of PNG_BOYUTLARI) {
    const svg = s <= SADE_MAX ? SADE : tam;
    const url = await win.webContents.executeJavaScript(`new Promise((res, rej) => {
      const img = new Image(); img.width = ${s}; img.height = ${s};
      img.onload = () => { const c = document.createElement('canvas'); c.width = ${s}; c.height = ${s};
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, ${s}, ${s}); res(c.toDataURL('image/png')); };
      img.onerror = () => rej(new Error('svg yuklenemedi'));
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)});
    })`);
    png[s] = Buffer.from(url.split(',')[1], 'base64');
  }
  for (const [f, s] of Object.entries(CIKTI)) fs.writeFileSync(path.join(ROOT, f), png[s]);
  const ico = buildIco(ICO_BOYUTLARI.map((s) => ({ size: s, png: png[s] })));
  fs.writeFileSync(path.join(ROOT, 'pet', 'icon.ico'), ico);
  fs.writeFileSync(path.join(ROOT, 'public', 'favicon.ico'), ico);
  // gozle kontrol icin ara boyutlar
  if (process.env.IKON_DENEME) for (const s of PNG_BOYUTLARI) fs.writeFileSync(path.join(process.env.IKON_DENEME, `i${s}.png`), png[s]);
  win.destroy();
}
app.whenReady().then(main).then(() => app.quit(), (e) => { console.error(e); app.exit(1); });
