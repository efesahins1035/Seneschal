// Kod isi: izinli klasor, arac secimi, Claude Code akisi, ayri dalda calisma ve fark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { alanIcinde, secili, claudeSatiri, isBaslat, ARACLAR } from '../src/hands/kod.js';
import { tools } from '../src/hands/tools.js';

test('alanIcinde: alanin kendisi ve alti evet; benzer adli kardes klasor hayir', () => {
  const a = path.resolve('C:/Projeler/site');
  assert.ok(alanIcinde(a, [a]));
  assert.ok(alanIcinde(path.join(a, 'src'), [a]));
  assert.ok(!alanIcinde(`${a}-eski`, [a]));
  assert.ok(!alanIcinde(path.resolve('C:/Projeler'), [a]));
  assert.ok(!alanIcinde('', [a]));
});

test('secili: ayar oncelikli, bos ise kurulu ilki, kendi ise devretmez', () => {
  assert.equal(secili({ arac: 'codex' }, ['claude']), 'codex');
  assert.equal(secili({ arac: '' }, ['claude', 'codex']), 'claude');
  assert.equal(secili({ arac: '' }, []), null);
  assert.equal(secili({ arac: 'kendi' }, ['claude']), null);
});

test('gorev komut satirina girmez (kabuk enjeksiyonu yok)', () => {
  for (const a of Object.values(ARACLAR)) assert.ok(Array.isArray(a.args) && a.args.every((x) => typeof x === 'string'));
});

test('claudeSatiri: araç adimi, Write kod penceresi, Edit fark penceresi, sonuc', () => {
  const w = claudeSatiri(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write', input: { file_path: 'C:/p/a.js', content: 'const a = 1;' } }] } }));
  assert.equal(w.adimlar[0].pencere.tur, 'kod');
  assert.equal(w.adimlar[0].pencere.dil, 'js');
  const e = claudeSatiri(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: 'a.js', old_string: 'x', new_string: 'y' } }] } }));
  assert.match(e.adimlar[0].pencere.icerik, /^-x$/m);
  assert.match(e.adimlar[0].pencere.icerik, /^\+y$/m);
  assert.equal(claudeSatiri(JSON.stringify({ type: 'result', result: 'Tamam' })).sonuc, 'Tamam');
  assert.equal(claudeSatiri('bozuk'), null);
});

test('isBaslat: git deposunda ayri dal ve calisma kopyasi; ana dal degismez; fark ve bitti gelir; gorev stdin ile', async () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-kod-'));
  const repo = path.join(kok, 'repo');
  fs.mkdirSync(repo);
  const g = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
  g('init', '-q', '-b', 'ana'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'bir\n');
  g('add', '.'); g('commit', '-q', '-m', 'ilk');
  let stdin = '';
  const sahte = (komut, args, { cwd }) => {
    const p = new EventEmitter();
    p.stdout = new EventEmitter(); p.stderr = new EventEmitter();
    p.stdin = { on() {}, end(t) { stdin = t; } };
    p.kill = () => {};
    setTimeout(() => {
      fs.writeFileSync(path.join(cwd, 'a.txt'), 'iki\n');
      p.stdout.emit('data', `${JSON.stringify({ type: 'result', result: 'a.txt güncellendi' })}\n`);
      p.emit('close', 0);
    }, 10);
    return p;
  };
  const ui = [];
  const sonuc = await new Promise((ok) => {
    const r = isBaslat({ arac: 'claude', klasor: repo, gorev: 'a.txt içeriğini "iki" yap', dataDir: path.join(kok, 'veri'), ui: (p) => ui.push(p), bitti: ok, spawnFn: sahte });
    assert.match(r.dal, /^seneschal\/kod-/);
  });
  try {
    assert.equal(stdin, 'a.txt içeriğini "iki" yap');
    assert.equal(sonuc.durum, 'bitti');
    assert.deepEqual(sonuc.dosyalar, ['a.txt']);
    assert.equal(fs.readFileSync(path.join(repo, 'a.txt'), 'utf8'), 'bir\n', 'ana calisma kopyasi degismedi');
    assert.equal(g('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim(), 'ana');
    const fark = ui.find((p) => p.durum === 'fark');
    assert.match(fark.pencere.icerik, /^-bir$/m);
    assert.match(fark.pencere.icerik, /^\+iki$/m);
    assert.match(g('log', '--oneline', sonuc.dal).stdout, /Seneschal kod işi/);
  } finally { g('worktree', 'remove', '--force', sonuc.calismaKopyasi); fs.rmSync(kok, { recursive: true, force: true }); }
});

test('kod_yaz kademesi: sahibinin istegi ve izinli klasor serbest; digerleri sorulur', () => {
  const t = tools.find((x) => x.name === 'kod_yaz');
  const a = path.resolve('C:/Projeler/site');
  const gate = { services: { kod: { ayar: () => ({ alanlar: [a] }) } } };
  assert.equal(t.tier({ klasor: path.join(a, 'src') }, { trigger: 'sahip', gate }), 'serbest');
  assert.equal(t.tier({ klasor: 'C:/Baska' }, { trigger: 'sahip', gate }), 'sorarak');
  assert.equal(t.tier({ klasor: a }, { trigger: 'olay', gate }), 'sorarak');
});
