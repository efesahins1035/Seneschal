// Uygulama ikonlarini raster kaynaklardan uretir (0.4 kimligi: mor zeminde S-anahtar).
// Kaynaklar: assets/ikon/ikon-1024.png (buyuk boyutlar), assets/ikon/ikon-sade-256.png (<=32 px, kalin varyant).
// Calistirma (repo kokunden): pet\node_modules\electron\dist\electron.exe scripts\ikon-raster.mjs
// Ciktilar: public/icon-192.png, public/icon-512.png, public/apple-touch-icon.png, pet/icon.png (256),
//           pet/icon.ico + public/favicon.ico (16,24,32,48,64,256).
import { app, nativeImage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIco } from './ico.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUYUK = nativeImage.createFromPath(path.join(ROOT, 'assets', 'ikon', 'ikon-1024.png'));
const SADE = nativeImage.createFromPath(path.join(ROOT, 'assets', 'ikon', 'ikon-sade-256.png'));
const png = (n) => (n <= 32 ? SADE : BUYUK).resize({ width: n, height: n, quality: 'best' }).toPNG();

app.whenReady().then(() => {
  const yaz = (rel, buf) => fs.writeFileSync(path.join(ROOT, rel), buf);
  yaz('public/icon-192.png', png(192));
  yaz('public/icon-512.png', png(512));
  yaz('public/apple-touch-icon.png', png(180));
  yaz('pet/icon.png', png(256));
  const ico = buildIco([16, 24, 32, 48, 64, 256].map((size) => ({ size, png: png(size) })));
  yaz('pet/icon.ico', ico);
  yaz('public/favicon.ico', ico);
  console.log('ikonlar uretildi');
  app.quit();
});
