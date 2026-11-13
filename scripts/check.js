// Sozdizimi denetimi (bagimliliksiz): src/, public/, pet/, scripts/ altindaki .js/.mjs dosyalarina `node --check` uygular.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIRS = ['src', 'public', 'pet', 'scripts'];
const SKIP = new Set(['node_modules', 'dist', 'out']);

function* walk(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/\.(js|mjs)$/.test(e.name)) yield p;
  }
}

const files = DIRS.flatMap((d) => [...walk(path.join(ROOT, d))]);
const failed = [];
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) failed.push({ f: path.relative(ROOT, f), err: (r.stderr || r.error?.message || '').trim() });
}
if (failed.length) {
  console.error(`Sözdizimi hatası (${failed.length}/${files.length} dosya):`);
  for (const x of failed) console.error(`\n- ${x.f}\n${x.err}`);
  process.exit(1);
}
console.log(`Sözdizimi temiz: ${files.length} dosya.`);
