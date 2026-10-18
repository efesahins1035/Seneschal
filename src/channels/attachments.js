// Sohbete eklenen gorseller: arayuzden data URL olarak gelir, data/gelen/sohbet/<gun>/ altina kaydedilir.
// Sadece gorsel turleri, sayi ve boyut sinirli; sunarken sadece bu klasorden (yol kacirma yok).
import fs from 'node:fs';
import path from 'node:path';

const TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };
export const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
export const MAX_IMAGES = 4;
export const MAX_BYTES = 8 * 1024 * 1024;

export const chatDir = (dataDir) => path.join(dataDir, 'gelen', 'sohbet');

// dataUrls: ['data:image/png;base64,...'] -> kaydedilen dosyalarin sohbet klasorune gore goreli yollari
export function saveImages(dataDir, dataUrls = [], now = Date.now()) {
  if (!Array.isArray(dataUrls) || !dataUrls.length) return [];
  if (dataUrls.length > MAX_IMAGES) throw Object.assign(new Error(`En fazla ${MAX_IMAGES} görsel.`), { code: 400 });
  const day = new Date(now).toISOString().slice(0, 10);
  const dir = path.join(chatDir(dataDir), day);
  fs.mkdirSync(dir, { recursive: true });
  return dataUrls.map((u, i) => {
    const m = String(u).match(/^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!m || !TYPES[m[1]]) throw Object.assign(new Error('Sadece PNG, JPEG, WebP ya da GIF görsel.'), { code: 400 });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_BYTES) throw Object.assign(new Error('Görsel 8 MB\'tan büyük.'), { code: 400 });
    const name = `${now.toString(36)}-${i}${TYPES[m[1]]}`;
    fs.writeFileSync(path.join(dir, name), buf);
    return `${day}/${name}`;
  });
}

// Goreli yol -> tam yol; sohbet klasorunun disina cikamaz
export function resolveImage(dataDir, rel) {
  const base = chatDir(dataDir);
  const full = path.resolve(base, String(rel || ''));
  if (!full.startsWith(base + path.sep) || !MIME[path.extname(full).toLowerCase()] || !fs.existsSync(full)) return null;
  return full;
}

// Modele: base64 (on ek olmadan)
export const imageData = (dataDir, rel) => { const f = resolveImage(dataDir, rel); return f ? { mime: MIME[path.extname(f).toLowerCase()], data: fs.readFileSync(f).toString('base64') } : null; };
