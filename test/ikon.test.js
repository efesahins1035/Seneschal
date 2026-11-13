import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildIco } from '../scripts/ico.js';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const R = (p) => new URL('../' + p, import.meta.url);
const fakePng = (w, h, extra = 3) => Buffer.concat([SIG, Buffer.alloc(extra, 7)]);

function parseIco(buf) {
  assert.equal(buf.readUInt16LE(0), 0);
  assert.equal(buf.readUInt16LE(2), 1);
  const n = buf.readUInt16LE(4);
  const entries = [];
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 16;
    entries.push({ w: buf[o] || 256, h: buf[o + 1] || 256, planes: buf.readUInt16LE(o + 4), bpp: buf.readUInt16LE(o + 6), size: buf.readUInt32LE(o + 8), offset: buf.readUInt32LE(o + 12) });
  }
  return entries;
}

test('ico yazıcı: sahte PNG baytlarıyla geçerli başlık ve girişler', () => {
  const ico = buildIco([{ size: 16, png: fakePng(16, 16, 5) }, { size: 256, png: fakePng(256, 256, 9) }]);
  const e = parseIco(ico);
  assert.equal(e.length, 2);
  assert.equal(ico[6], 16);
  assert.equal(ico[6 + 16], 0, '256 için genişlik 0 yazılır');
  assert.equal(e[0].offset, 6 + 32);
  assert.equal(e[1].offset, e[0].offset + e[0].size);
  assert.equal(e[1].offset + e[1].size, ico.length);
  assert.equal(e[0].bpp, 32); assert.equal(e[0].planes, 1);
  for (const x of e) assert.ok(ico.subarray(x.offset, x.offset + 8).equals(SIG));
});

for (const f of ['pet/icon.ico', 'public/favicon.ico']) {
  test(`üretilen ${f} geçerli`, () => {
    const buf = fs.readFileSync(R(f));
    const e = parseIco(buf);
    assert.ok(e.length >= 4);
    assert.deepEqual(e.map((x) => x.w), [16, 24, 32, 48, 64, 256]);
    for (const x of e) {
      assert.ok(x.offset + x.size <= buf.length);
      assert.ok(buf.subarray(x.offset, x.offset + 8).equals(SIG));
      assert.equal(buf.readUInt32BE(x.offset + 16), x.w, 'PNG genişliği girişle uyumlu');
      assert.equal(buf.readUInt32BE(x.offset + 20), x.h);
    }
  });
}

for (const [f, s] of [['public/icon-192.png', 192], ['public/icon-512.png', 512], ['public/apple-touch-icon.png', 180], ['pet/icon.png', 256]]) {
  test(`${f} ${s}x${s} PNG`, () => {
    const b = fs.readFileSync(R(f));
    assert.ok(b.subarray(0, 8).equals(SIG));
    assert.equal(b.readUInt32BE(16), s);
    assert.equal(b.readUInt32BE(20), s);
  });
}

test('manifest 192/512 PNG içerir', () => {
  const m = JSON.parse(fs.readFileSync(R('public/manifest.webmanifest'), 'utf8'));
  const src = m.icons.map((i) => i.src);
  assert.ok(src.includes('icon-192.png') && src.includes('icon-512.png'));
});
