import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNoise } from '../src/senses/files.js';

test('yarim inmis dosya olay degildir (butun yaygin tarayicilar); gercek dosya olaydir', () => {
  for (const f of ['film.mp4.opdownload', 'a.pdf.crdownload', 'a.zip.part', 'x.yandexdownload', 'x.partial', 'y.download', 'z.tmp', 'k.iso.aria2', '~$rapor.docx']) assert.ok(isNoise(f), f);
  for (const f of ['film.mp4', 'odev-part.pdf', 'download.pdf', 'template.docx', 'temp.xlsx']) assert.ok(!isNoise(f), f);
});
