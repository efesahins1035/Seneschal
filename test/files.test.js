import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { watchFiles } from '../src/senses/files.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('dosya duyusu: klasörü açmak (dokunup değiştirmemek) yeni dosya sayılmaz; yeni ve değişen dosya sayılır', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-izle-'));
  const eski = path.join(dir, 'eski foto.png');
  fs.writeFileSync(eski, 'x'.repeat(100));
  const old = new Date('2026-06-07T23:37:28');
  fs.utimesSync(eski, old, old);
  const events = [];
  const w = watchFiles({ bus: { publish: (e) => events.push(e) }, dirs: [dir], settleMs: 50 });
  try {
    // Explorer'in kucuk resim icin yaptigi gibi: erisim zamani degisir, icerik ve degisme zamani ayni
    fs.utimesSync(eski, new Date(), old);
    fs.readFileSync(eski);
    await wait(300);
    assert.equal(events.length, 0, 'var olan dosya yeni sayılmadı');
    fs.writeFileSync(path.join(dir, 'ödev.pdf'), '%PDF');
    await wait(300);
    assert.equal(events.length, 1);
    assert.match(events[0].text, /ödev\.pdf/);
    fs.writeFileSync(eski, 'y'.repeat(200)); // icerigi gercekten degisti
    await wait(300);
    assert.equal(events.length, 2);
    assert.match(events[1].text, /eski foto\.png/);
  } finally { w.close(); }
});
