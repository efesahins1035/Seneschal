// scripts/sifirla.js duman testi: gecici veri klasorunde calisir, veriyi silmez, yedege tasir.
// Kullanilmayan bir PORT verilir ki gercek (acik) bir Seneschal'a ulasilmasin; betik dosya yoluna duser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/sifirla.js', import.meta.url));
const freePort = () => new Promise((res, rej) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); });
  s.on('error', rej);
});
const run = (dir, port) => spawnSync(process.execPath, [SCRIPT], {
  encoding: 'utf8', timeout: 20000, windowsHide: true,
  env: { ...process.env, SENESCHAL_DATA: dir, PORT: String(port) },
});

test('sifirla: veriyi silmez, yedeklere tasir; ikinci calistirma zaten sifir der', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-sifirla-'));
  try {
    fs.writeFileSync(path.join(dir, 'seneschal.db'), 'veri');
    fs.writeFileSync(path.join(dir, 'yetkiler.json'), '{}');
    fs.writeFileSync(path.join(dir, 'ayarlar.json'), '{"dokunma":1}');
    const port = await freePort();

    const r = run(dir, port);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Yedek/);
    assert.ok(!fs.existsSync(path.join(dir, 'seneschal.db')));
    assert.ok(!fs.existsSync(path.join(dir, 'yetkiler.json')));
    assert.ok(fs.existsSync(path.join(dir, 'ayarlar.json')), 'ayarlar yerinde kalir');

    const yedekler = fs.readdirSync(path.join(dir, 'yedekler'));
    assert.equal(yedekler.length, 1);
    const yedek = path.join(dir, 'yedekler', yedekler[0]);
    assert.equal(fs.readFileSync(path.join(yedek, 'seneschal.db'), 'utf8'), 'veri');
    assert.ok(fs.existsSync(path.join(yedek, 'yetkiler.json')));

    const r2 = run(dir, port);
    assert.equal(r2.status, 0);
    assert.match(r2.stdout, /Zaten s/);
    assert.equal(fs.readdirSync(path.join(dir, 'yedekler')).length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
