// Basit kayit: konsol + data/logs/seneschal.log (2 MB'ta dondurulur, 3 eski dosya tutulur).
import fs from 'node:fs';
import path from 'node:path';

const MAX = 2 * 1024 * 1024;
let file = null;

export function initLog(dir) {
  fs.mkdirSync(dir, { recursive: true });
  file = path.join(dir, 'seneschal.log');
}

function rotate() {
  try {
    if (fs.statSync(file).size < MAX) return;
    for (let i = 2; i >= 1; i--) if (fs.existsSync(`${file}.${i}`)) fs.renameSync(`${file}.${i}`, `${file}.${i + 1}`);
    fs.renameSync(file, `${file}.1`);
  } catch { /* dosya yok */ }
}

function write(level, args) {
  const msg = args.map((a) => (a instanceof Error ? a.stack || a.message : typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  const line = `${new Date().toISOString()} ${level.padEnd(5)} ${msg}`;
  (level === 'HATA' ? console.error : console.log)(line);
  if (!file) return;
  rotate();
  try { fs.appendFileSync(file, `${line}\n`); } catch { /* disk sorunu: konsol yeter */ }
}

export const log = {
  info: (...a) => write('BİLGİ', a),
  warn: (...a) => write('UYARI', a),
  error: (...a) => write('HATA', a),
};
