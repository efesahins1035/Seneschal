// scripts/kaldir.js: gecici bir "kurulum" klasorunde calisir (SENESCHAL_KOK); gercek kurulum ve ev klasoru etkilenmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/kaldir.js', import.meta.url));

function sahne({ kurulum }) {
  const ust = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-kaldir-'));
  const kok = path.join(ust, 'Seneschal');
  const ev = path.join(ust, 'ev');
  fs.mkdirSync(path.join(kok, 'data'), { recursive: true });
  fs.mkdirSync(ev);
  fs.writeFileSync(path.join(kok, 'data', 'seneschal.db'), 'veri');
  const kisayol = path.join(ust, 'Seneschal.lnk');
  const acilis = path.join(ust, 'acilis.lnk');
  fs.writeFileSync(kisayol, 'lnk');
  fs.writeFileSync(acilis, 'lnk');
  if (kurulum) fs.writeFileSync(path.join(kok, '.kurulum'), JSON.stringify({ kisayollar: [kisayol] }));
  const calistir = (...a) => spawnSync(process.execPath, [SCRIPT, '--evet', ...a], {
    encoding: 'utf8', windowsHide: true, timeout: 20000,
    env: { ...process.env, SENESCHAL_KOK: kok, SENESCHAL_DATA: '', SENESCHAL_STARTUP_LINK: acilis, USERPROFILE: ev, HOME: ev, PORT: '' },
  });
  return { ust, kok, ev, kisayol, acilis, calistir };
}

test('kaldir: kurulum + veri sil -> program, veri ve kisayollar gider', () => {
  const s = sahne({ kurulum: true });
  try {
    const r = s.calistir('--veri-sil');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!fs.existsSync(s.kok));
    assert.ok(!fs.existsSync(s.kisayol));
    assert.ok(!fs.existsSync(s.acilis));
    assert.deepEqual(fs.readdirSync(s.ev), [], 'veri kopyalanmaz');
  } finally { fs.rmSync(s.ust, { recursive: true, force: true }); }
});

test('kaldir: kurulum + veri koru -> veri ev klasorune tasinir, program silinir', () => {
  const s = sahne({ kurulum: true });
  try {
    const r = s.calistir('--veri-koru');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!fs.existsSync(s.kok));
    const [kopya] = fs.readdirSync(s.ev);
    assert.match(kopya, /^Seneschal-veri-/);
    assert.equal(fs.readFileSync(path.join(s.ev, kopya, 'seneschal.db'), 'utf8'), 'veri');
  } finally { fs.rmSync(s.ust, { recursive: true, force: true }); }
});

test('kaldir: gelistirme klasoru (.kurulum yok) -> program dosyalarina dokunmaz', () => {
  const s = sahne({ kurulum: false });
  try {
    const r = s.calistir('--veri-sil');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(s.kok), 'klasor yerinde');
    assert.ok(!fs.existsSync(path.join(s.kok, 'data')), 'istenen veri silindi');
    assert.ok(fs.existsSync(s.kisayol), 'kurucunun kaydinda olmayan kisayola dokunmaz');
    assert.ok(!fs.existsSync(s.acilis), 'acilis kaydi kalkar');
    assert.match(r.stdout, /geliştirme klasörü/);
  } finally { fs.rmSync(s.ust, { recursive: true, force: true }); }
});
