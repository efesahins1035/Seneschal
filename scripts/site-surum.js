// Sitedeki surum numarasini kok package.json'dan yazar (tek kaynak).
// Isaretli yerler: HTML'de <span data-surum>..</span>, llms.txt'de "(version X.Y)" (eski Turkce "(sürüm X.Y)" de).
// site.yml yayinlamadan once calistirir; yerelde de: node scripts/site-surum.js
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = fileURLToPath(new URL('..', import.meta.url));
const surum = JSON.parse(readFileSync(join(kok, 'package.json'), 'utf8')).version;
const kisa = surum.split('.').slice(0, 2).join('.');
const dosyalar = ['site/index.html', 'site/tr/index.html', 'site/belgeler.html', 'site/docs.html', 'site/llms.txt'];

for (const d of dosyalar) {
  const yol = join(kok, d);
  const eski = readFileSync(yol, 'utf8');
  const yeni = eski
    .replace(/<span data-surum>[^<]*<\/span>/g, `<span data-surum>${kisa}</span>`)
    .replace(/\(sürüm [0-9.]+\)/g, `(sürüm ${kisa})`)
    .replace(/\(version [0-9.]+\)/g, `(version ${kisa})`);
  if (yeni !== eski) { writeFileSync(yol, yeni); console.log(`${d}: ${kisa}`); }
}
