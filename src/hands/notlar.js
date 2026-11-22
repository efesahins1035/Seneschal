// Not kasasi (Obsidian ya da duz Markdown klasoru): sahibinin kendi tuttugu notlar. Salt okunur arama.
// Sahibi Ayarlar -> Calisma alani'nda klasoru gosterir; kodda kimseye ozel yol yoktur.
// Notlar sahibinin ama icine yapistirilmis dis icerik olabilir: sonuc guvenilmez cerceveyle modele gider (tools.js dis).
import fs from 'node:fs/promises';
import path from 'node:path';
import { trFold } from '../core/db.js';

const ATLA = new Set(['.obsidian', '.trash', '.git', 'node_modules', '.stfolder']);
const EN_FAZLA_DOSYA = 5000;
const EN_BUYUK = 1024 * 1024;

async function* mdDosyalari(kok) {
  const yigin = [kok];
  let n = 0;
  while (yigin.length) {
    const d = yigin.pop();
    let girisler = [];
    try { girisler = await fs.readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const g of girisler) {
      if (ATLA.has(g.name) || g.name.startsWith('.')) continue;
      const p = path.join(d, g.name);
      if (g.isDirectory()) yigin.push(p);
      else if (g.isFile() && /\.(md|markdown|txt)$/i.test(g.name)) { yield p; if (++n >= EN_FAZLA_DOSYA) return; }
    }
  }
}

// Butun kelimeler (Turkce katlanmis) dosya adinda ya da icerikte gecmeli. Sonuc: { dosya, satir, skor }[]
export async function ara(kok, sorgu, { max = 15, isSensitive = () => false } = {}) {
  const kelimeler = trFold(sorgu).split(/\s+/).filter((k) => k.length >= 2).slice(0, 8);
  if (!kelimeler.length) throw new Error('Aranacak bir kelime yaz.');
  const sonuc = [];
  for await (const f of mdDosyalari(kok)) {
    if (isSensitive(f)) continue;
    let st;
    try { st = await fs.stat(f); } catch { continue; }
    if (st.size > EN_BUYUK) continue;
    let metin;
    try { metin = await fs.readFile(f, 'utf8'); } catch { continue; }
    const rel = path.relative(kok, f);
    const ad = trFold(rel);
    const govde = trFold(metin);
    if (!kelimeler.every((k) => ad.includes(k) || govde.includes(k))) continue;
    // En iyi satir: en cok kelime gecen
    const satirlar = metin.split(/\r?\n/);
    let iyi = '';
    let iyiN = -1;
    for (const s of satirlar) {
      const fs2 = trFold(s);
      const c = kelimeler.filter((k) => fs2.includes(k)).length;
      if (c > iyiN) { iyiN = c; iyi = s; }
      if (c === kelimeler.length) break;
    }
    const skor = kelimeler.filter((k) => ad.includes(k)).length * 3 + iyiN + Math.min(5, st.mtimeMs / 1e12); // ad eslesmesi ve yenilik one
    sonuc.push({ dosya: rel, satir: iyi.trim().slice(0, 200), skor, degisti: st.mtimeMs });
  }
  return sonuc.sort((a, b) => b.skor - a.skor || b.degisti - a.degisti).slice(0, max);
}
