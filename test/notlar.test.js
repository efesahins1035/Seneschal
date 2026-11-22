import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ara } from '../src/hands/notlar.js';
import { toolMap } from '../src/hands/tools.js';
import { channelsText } from '../src/mind/context.js';
import { setAyarKaynagi } from '../src/core/ayar.js';
import { DEFAULTS } from '../src/core/settings.js';

const KOK = fs.mkdtempSync(path.join(os.tmpdir(), 'kasa-'));
const yaz = (rel, metin) => { const f = path.join(KOK, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, metin); };
yaz('Ben/Şu An.md', '# Şu an\nTeknofest ön tasarım raporu cuma teslim.\nİHA ekibi toplantısı salı.');
yaz('Dersler/Lojik.md', 'Karnaugh haritası çalış.\nVize 3 Aralık.');
yaz('.obsidian/workspace.json.md', 'Teknofest gizli ayar');
yaz('Kişiler/Ayşe.md', 'Ayşe: takım arkadaşı, ön tasarımda yazılım kısmı.');
after(() => fs.rmSync(KOK, { recursive: true, force: true }));
afterEach(() => setAyarKaynagi(null));

test('notlar: Türkçe katlamalı, tüm kelimeler; .obsidian atlanır; ad eşleşmesi öne', async () => {
  const r = await ara(KOK, 'teknofest RAPORU');
  assert.deepEqual(r.map((x) => x.dosya), [path.join('Ben', 'Şu An.md')]);
  assert.match(r[0].satir, /ön tasarım raporu cuma/);
  const r2 = await ara(KOK, 'ön tasarım');
  assert.equal(r2.length, 2);
  const r3 = await ara(KOK, 'ayşe');
  assert.equal(r3[0].dosya, path.join('Kişiler', 'Ayşe.md'), 'dosya adında geçen önce');
  await assert.rejects(ara(KOK, ' '), /kelime/);
});

test('notlar: araç kasa yokken açıkça söyler; varken yolu ve satırı döner; bağlamda görünür', async () => {
  const s = JSON.parse(JSON.stringify(DEFAULTS));
  setAyarKaynagi(() => s);
  const t = toolMap.get('notlarda_ara');
  assert.match(await t.run({ sorgu: 'x' }), /tanımlı değil/);
  assert.doesNotMatch(channelsText({}), /Not kasası/);
  s.notlar.klasor = KOK;
  const out = await t.run({ sorgu: 'vize' });
  assert.equal(out, `- ${path.join(KOK, 'Dersler', 'Lojik.md')}: Vize 3 Aralık.`);
  assert.match(await t.run({ sorgu: 'olmayanşey' }), /bulamadım/);
  assert.match(channelsText({}), /Not kasası: sahibinin kendi notları/);
  assert.equal(t.dis, 'not', 'sonuç dış içerik çerçevesiyle gider');
});
