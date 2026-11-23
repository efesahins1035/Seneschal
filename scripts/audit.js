// Bagimlilik kapisi: kok ve pet/ icin `npm audit` calistirir, audit-istisna.json'daki bilinen uyarilari ayiklar.
// Yeni bir uyari, suresi gecmis bir istisna ya da artik gorulmeyen (temizlenmis) bir istisna kodu 1 ile biter.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIZINLER = ['.', 'pet'];
const istisnaDosyasi = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit-istisna.json'), 'utf8'));
const bugun = new Date().toISOString().slice(0, 10);

const izinli = new Map(); // GHSA -> istisna
const hatalar = [];
for (const ist of istisnaDosyasi.istisnalar) {
  if (ist.bitis < bugun) hatalar.push(`Istisna suresi doldu (${ist.bitis}): ${ist.kok}. Yeniden degerlendir.`);
  else for (const id of ist.uyarilar) izinli.set(id, ist);
}

const ghsa = (url) => (url.match(/GHSA-[\w-]+/) || [url])[0];
const gorulen = new Set();

for (const dizin of DIZINLER) {
  const r = spawnSync('npm audit --json', {
    cwd: path.join(ROOT, dizin), encoding: 'utf8', shell: true, windowsHide: true,
  });
  let rapor;
  try { rapor = JSON.parse(r.stdout); } catch { hatalar.push(`${dizin}: npm audit ciktisi okunamadi.\n${r.stderr}`); continue; }
  if (rapor.error) { hatalar.push(`${dizin}: ${rapor.error.summary || JSON.stringify(rapor.error)}`); continue; }
  for (const [paket, v] of Object.entries(rapor.vulnerabilities || {})) {
    for (const via of v.via || []) {
      if (typeof via === 'string') continue; // zincir halkasi; asil uyari kendi paketinde
      const id = ghsa(via.url || String(via.source));
      gorulen.add(id);
      if (!izinli.has(id)) hatalar.push(`${dizin}: yeni uyari ${id} (${via.severity}) ${paket}: ${via.title}`);
    }
  }
}

for (const id of izinli.keys()) {
  if (!gorulen.has(id)) hatalar.push(`Istisna artik gerekmiyor: ${id}. audit-istisna.json'dan cikar.`);
}

if (hatalar.length) {
  console.error(`Bagimlilik kapisi kapali (${hatalar.length}):\n- ${hatalar.join('\n- ')}`);
  process.exit(1);
}
console.log(`Bagimlilik kapisi acik: ${gorulen.size} bilinen uyari istisnada, yeni uyari yok.`);
