// Tek kopya kilidi: acilis yavas olabilir (port henuz acik degil); o sirada baslatilan ikinci kopya cikmali.
// Kilit: islem numarasi + zaman. Islem yasiyor ve kilit 2 dakikadan yeniyse baska bir kopya aciliyordur.
// Cokmeden kalan eski kilit (islem yok ya da 2 dakikadan eski) yok sayilir.
import fs from 'node:fs';
import path from 'node:path';

export function otherStarting(file, { now = Date.now(), alive = isAlive } = {}) {
  try {
    const { pid, ts } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!pid || pid === process.pid || now - ts > 2 * 60e3) return false;
    return alive(pid);
  } catch { return false; }
}

export function takeLock(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ pid: process.pid, ts: Date.now() }));
  process.on('exit', () => releaseLock(file));
}

export function releaseLock(file) {
  try { if (JSON.parse(fs.readFileSync(file, 'utf8')).pid === process.pid) fs.unlinkSync(file); } catch { /* yok */ }
}

function isAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
