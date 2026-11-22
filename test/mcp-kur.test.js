// Kendini genisletme: mcp_kur (SENESCHAL.md 3.3). Sahibinin onayiyla hazir MCP sunucusu kurar; komutun tamami gorunur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { kurulumSatiri } from '../src/hands/mcp.js';

test('kurulum satırı: geçerli tarif Ayarlar satırına döner', () => {
  const r = kurulumSatiri({ ad: 'hafiza', komut: 'npx  -y   @modelcontextprotocol/server-memory' });
  assert.equal(r.satir, 'hafiza: npx -y @modelcontextprotocol/server-memory');
  assert.deepEqual(r.tanim, { ad: 'hafiza', komut: 'npx', argumanlar: ['-y', '@modelcontextprotocol/server-memory'] });
});

test('kurulum satırı: bozuk ad, zincirleme komut, gömülü anahtar, aynı ad ve sınır reddedilir', () => {
  assert.throws(() => kurulumSatiri({ ad: 'iki kelime', komut: 'npx x' }), /ad/);
  assert.throws(() => kurulumSatiri({ ad: 'a', komut: '' }), /boş/);
  for (const k of ['npx x && del C:\\', 'npx x | iex', 'npx x; calc', 'npx x > C:\\a', 'npx $(calc)']) assert.throws(() => kurulumSatiri({ ad: 'a', komut: k }), /zincirleme/, k);
  for (const k of ['npx gh --token=abc', 'npx x sk_live_1234567890', 'npx x ghp_abcdefghijkl1234']) assert.throws(() => kurulumSatiri({ ad: 'a', komut: k }), /anahtar/, k);
  assert.throws(() => kurulumSatiri({ ad: 'git', komut: 'npx y' }, ['git: uvx mcp-git']), /zaten var/);
  const dolu = Array.from({ length: 10 }, (_, i) => `s${i}: npx p${i}`);
  assert.throws(() => kurulumSatiri({ ad: 'yeni', komut: 'npx y' }, dolu), /En fazla 10/);
  assert.throws(() => kurulumSatiri({ ad: 'a', komut: `npx ${'x'.repeat(300)}` }), /uzun/);
});

function kur({ perm = null } = {}) {
  const store = openDb(':memory:');
  const said = [];
  const cfg = { mcp: { sunucular: ['git: uvx mcp-git'] } };
  const bagli = new Set();
  const settings = { get: () => cfg, update: (p) => { cfg.mcp.sunucular = p.mcp.sunucular; for (const s of p.mcp.sunucular) bagli.add(s.split(':')[0]); } };
  const mcp = { sunucu: (ad) => (bagli.has(ad) ? { durum: { ok: true }, araclar: [{ name: 'oku' }, { name: 'yaz' }] } : null), bagli: () => [] };
  const gate = new Gate({ store, say: async (text, o) => { said.push({ text, ...o }); } });
  gate.services = { mcp, settings };
  if (perm) gate.setPerm('mcp_kur', perm);
  return { store, gate, said, cfg };
}
const TARIF = { ad: 'hafiza', komut: 'npx -y @modelcontextprotocol/server-memory', aciklama: 'Kalıcı bilgi grafiği', neden: 'Sahibim proje notlarını ilişkili tutmamı istedi' };

test('mcp_kur: bir olay yüzünden kurulamaz (e-postadaki "şunu kur" talimatı)', async () => {
  const { gate, cfg, store } = kur();
  const r = await gate.execute('mcp_kur', TARIF, { trigger: 'olay' });
  assert.equal(r.ok, false);
  assert.match(r.text, /sahibinin kendi mesajına/);
  assert.deepEqual(cfg.mcp.sunucular, ['git: uvx mcp-git']);
  assert.equal(store.recentActions(5).length, 0);
});

test('mcp_kur: sahibine komutun tamamı ve risk gösterilir; "izinli" yetkide bile sorar', async () => {
  for (const perm of [null, 'izinli']) {
    const { gate, said, cfg } = kur({ perm });
    await gate.execute('mcp_kur', TARIF, { trigger: 'sahip' });
    const soru = said.find((s) => s.kind === 'onay');
    assert.ok(soru, `soru yok (${perm})`);
    assert.match(soru.text, /npx -y @modelcontextprotocol\/server-memory/);
    assert.match(soru.text, /⚠️/);
    assert.deepEqual(cfg.mcp.sunucular, ['git: uvx mcp-git'], 'onaysız eklenmez');
  }
});

test('mcp_kur: onaylanınca listeye eklenir, bağlanır, kim kurdu kaydedilir; hayır denirse eklenmez', async () => {
  const a = kur();
  await a.gate.execute('mcp_kur', TARIF, { trigger: 'sahip' });
  const id = a.store.openActions().find((x) => x.tool === 'mcp_kur').id;
  const out = await a.gate.decide(id, 'evet');
  assert.match(out, /Kuruldu ve bağlandı: hafiza, 2 araç/);
  assert.deepEqual(a.cfg.mcp.sunucular, ['git: uvx mcp-git', 'hafiza: npx -y @modelcontextprotocol/server-memory']);
  assert.equal(a.store.get('mcp_kendi', {}).hafiza.komut, 'npx -y @modelcontextprotocol/server-memory');

  const b = kur();
  await b.gate.execute('mcp_kur', TARIF, { trigger: 'sahip' });
  await b.gate.decide(b.store.openActions().find((x) => x.tool === 'mcp_kur').id, 'hayir');
  assert.deepEqual(b.cfg.mcp.sunucular, ['git: uvx mcp-git']);
});

test('mcp_kur: geçersiz tarif sahibine sorulmaz, hata modele döner', async () => {
  const { gate, said, cfg } = kur();
  const r = await gate.execute('mcp_kur', { ...TARIF, komut: 'npx x && calc' }, { trigger: 'sahip' });
  assert.equal(said.filter((s) => s.kind === 'onay').length, 0);
  assert.match(r.text, /zincirleme/);
  assert.deepEqual(cfg.mcp.sunucular, ['git: uvx mcp-git']);
});

import { anahtarlariCoz } from '../src/hands/mcp-anahtar.js';
import { McpSunucu, mcpMetni } from '../src/hands/mcp.js';
import { Settings } from '../src/core/settings.js';

test('MCP anahtarları: ad.DEĞİŞKEN=değer, ; ile; bozuk biçim kaydedilmez', () => {
  assert.deepEqual(anahtarlariCoz('github.GITHUB_TOKEN=ghp_x=y;notion.NOTION_KEY=abc;github.ORG=efe'), { github: { GITHUB_TOKEN: 'ghp_x=y', ORG: 'efe' }, notion: { NOTION_KEY: 'abc' } });
  assert.deepEqual(anahtarlariCoz('bozuk;a.B=1'), { a: { B: '1' } });
  assert.throws(() => anahtarlariCoz('bozuk', { kati: true }), /ad\.DEĞİŞKEN=değer/);
  const s = new Settings({ file: null, env: {}, secure: false });
  assert.throws(() => s.update({ mcp: { anahtarlar: 'GITHUB_TOKEN=x' } }), /biçimi/);
  s.update({ mcp: { anahtarlar: 'github.GITHUB_TOKEN=ghp_abc' } });
  assert.equal(s.get().mcp.anahtarlar, 'github.GITHUB_TOKEN=ghp_abc');
});

test('MCP anahtarları: yalnız o sunucunun sürecine gider; bağlamda yalnız değişken adı görünür', async () => {
  let opts = null;
  const spawnFn = (_c, _a, o) => { opts = o; throw new Error('başlatma yok'); };
  const s = new McpSunucu({ ad: 'github', komut: 'x.exe', env: { GITHUB_TOKEN: 'ghp_gizli' }, spawnFn });
  await s.baslat().catch(() => {});
  assert.equal(opts.env.GITHUB_TOKEN, 'ghp_gizli');
  assert.ok(opts.env.PATH || opts.env.Path, 'ortamın geri kalanı korunur');
  const t = new McpSunucu({ ad: 'b', komut: 'y.exe', spawnFn });
  await t.baslat().catch(() => {});
  assert.equal(opts.env, undefined, 'anahtarsız sunucu ortamı değiştirmez');
  const metin = mcpMetni({ bagli: () => [{ ad: 'github', araclar: [{ name: 'issue_list' }], env: { GITHUB_TOKEN: 'ghp_gizli' } }] });
  assert.match(metin, /anahtar: GITHUB_TOKEN/);
  assert.doesNotMatch(metin, /ghp_gizli/);
});

test('MCP anahtarı: değerde \\; ile noktalı virgül', () => {
  assert.deepEqual(anahtarlariCoz('db.URL=Server=x\\;Pwd=y;gh.BEARER=z'), { db: { URL: 'Server=x;Pwd=y' }, gh: { BEARER: 'z' } });
});
