// Gelistirme surecinde hizli sifirlama: veri silinmez, data/yedekler altina tasinir.
// Seneschal aciksa onun uzerinden (canli) sifirlar; kapaliysa dosyalari kendisi tasir.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../src/core/ortam.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
loadEnv();
const DATA = process.env.SENESCHAL_DATA || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT || 7900);

try {
  const r = await fetch(`http://127.0.0.1:${PORT}/api/reset`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' },
    body: JSON.stringify({ onay: 'SIFIRLA' }), signal: AbortSignal.timeout(5000),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  console.log(`Sıfırlandı (açık olan Seneschal). Yedek: ${j.yedek}`);
  process.exit(0);
} catch (e) {
  if (!/fetch failed|ECONNREFUSED|aborted|timeout/i.test(String(e.cause?.code || e.message))) { console.error('Sıfırlanamadı:', e.message); process.exit(1); }
}

const files = ['seneschal.db', 'seneschal.db-wal', 'seneschal.db-shm', 'yetkiler.json'].filter((f) => fs.existsSync(path.join(DATA, f)));
if (!files.length) { console.log('Zaten sıfır: kayıtlı bir Seneschal yok.'); process.exit(0); }
const backup = path.join(DATA, 'yedekler', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(backup, { recursive: true });
for (const f of files) fs.renameSync(path.join(DATA, f), path.join(backup, f));
console.log(`Sıfırlandı. Yedek: ${backup}`);
