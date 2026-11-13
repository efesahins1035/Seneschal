// Tek kopya kilidi: acilis yavas olabilir (port henuz acik degil); o sirada baslatilan ikinci kopya cikmali.
// Kilit: islem numarasi + zaman. Islem yasiyor ve kilit 2 dakikadan yeniyse baska bir kopya aciliyordur.
// Cokmeden kalan eski kilit (islem yok ya da 2 dakikadan eski) yok sayilir.
import fs from 'node:fs';
import path from 'node:path';

export function otherStarting(file, { now = Date.now(), alive = isAlive, self = process.pid } = {}) {
  try {
    const { pid, ts } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!pid || pid === self || now - ts > 2 * 60e3) return false;
    return alive(pid);
  } catch { return false; }
}

// Atomik alma: 'wx' ile dosya yoksa olusturulur (iki kopya ayni anda yazamaz). Var ve canliysa false;
// bayatsa silinip bir kez daha denenir.
export function takeLock(file, { pid = process.pid, now = Date.now(), alive = isAlive, exit = true, dogrulaMs = 100, araya = null } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let deneme = 0; deneme < 2; deneme++) {
    try {
      const fd = fs.openSync(file, 'wx');
      try { fs.writeSync(fd, JSON.stringify({ pid, ts: now })); } finally { fs.closeSync(fd); }
      // Yaris: iki kopya ayni bayat kilidi gorup ikisi de yazmis olabilir. Kisa sure sonra tekrar oku; son yazan kazanir.
      if (dogrulaMs > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, dogrulaMs);
      if (araya) araya();
      let kimde = null;
      try { kimde = JSON.parse(fs.readFileSync(file, 'utf8')).pid; } catch { /* okunamadi: bizim degil */ }
      if (kimde !== pid) return false;
      if (exit) process.on('exit', () => releaseLock(file));
      return true;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (otherStarting(file, { now, alive, self: pid })) return false;
      try { fs.unlinkSync(file); } catch { /* baska kopya sildi */ }
    }
  }
  return false;
}

export function releaseLock(file) {
  try { if (JSON.parse(fs.readFileSync(file, 'utf8')).pid === process.pid) fs.unlinkSync(file); } catch { /* yok */ }
}

function isAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
