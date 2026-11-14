// Panel: hafiza gorunurlugu (canlilik, durum, kaynak, sonuyor) ve eylem metni kisaltma. Saf mantik vm icinde, DOM yok.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const SRC = fs.readFileSync(new URL('../public/filters.js', import.meta.url), 'utf8');
const ctx = { console, document: { addEventListener() {}, getElementById() { return null; } }, localStorage: { getItem: () => null, setItem() {} }, statusName: (s) => ({ ertelendi: 'Ertelendi' }[s] || s), esc: (s) => s };
vm.createContext(ctx);
vm.runInContext(SRC, ctx);
const H = vm.runInContext('HafizaGor', ctx);
const Flt = vm.runInContext('Flt', ctx);
const GUN = 86400e3;

test('durumEtiketi: temel > yerlesik > gecici', () => {
  assert.equal(H.durumEtiketi({ core: 1, durum: 'yerlesik' }), 'Temel');
  assert.equal(H.durumEtiketi({ core: 0, durum: 'yerlesik' }), 'Yerleşik');
  assert.equal(H.durumEtiketi({ core: 0, durum: 'gecici' }), 'Geçici');
  assert.equal(H.durumEtiketi({}), 'Geçici');
});

test('kaynakEtiketi: bilinen kaynaklar Turkce, bilinmeyen bos', () => {
  assert.equal(H.kaynakEtiketi('sahip_acik'), 'Sen söyledin');
  assert.equal(H.kaynakEtiketi('sahip_sohbet'), 'Sohbetten');
  assert.equal(H.kaynakEtiketi('olay:dosya'), 'Olaydan');
  assert.equal(H.kaynakEtiketi('cikarim'), 'Çıkarım');
  assert.equal(H.kaynakEtiketi('sistem'), 'Sistem');
  assert.equal(H.kaynakEtiketi(null), '');
});

test('gunMetni ve sonGorulme: goreli Turkce', () => {
  assert.equal(H.gunMetni(3), '3 günde anıldı');
  assert.equal(H.gunMetni(1), '1 günde anıldı');
  assert.equal(H.gunMetni(0), '');
  const now = Date.parse('2026-05-10T12:00:00');
  assert.equal(H.sonGorulme(now - 10 * 1000, now), 'az önce');
  assert.equal(H.sonGorulme(now - 5 * 3600e3, now), 'bugün');
  assert.equal(H.sonGorulme(now - 2 * GUN, now), '2 gün önce');
  assert.equal(H.sonGorulme(now - 40 * GUN, now), '1 ay önce');
  assert.equal(H.sonGorulme(null, now), '');
});

test('yuzde ve filtre: canlilik yuzdeye, sonuyor/yerlesik/gecici suzulur', () => {
  assert.equal(H.yuzde(0.456), 46);
  assert.equal(H.yuzde(2), 100);
  assert.equal(H.yuzde(undefined), 0);
  const l = [{ id: 1, durum: 'yerlesik', sonuyor: false }, { id: 2, durum: 'gecici', sonuyor: false }, { id: 3, durum: 'gecici', sonuyor: true }];
  assert.equal(H.suz(l, 'tumu').map((m) => m.id).join(), '1,2,3');
  assert.equal(H.suz(l, 'yerlesik').map((m) => m.id).join(), '1');
  assert.equal(H.suz(l, 'gecici').map((m) => m.id).join(), '2,3');
  assert.equal(H.suz(l, 'sonuyor').map((m) => m.id).join(), '3');
});

test('kisalt: uzun metin ~4 satira, kisa metin oldugu gibi', () => {
  assert.equal(H.kisalt('ls -la').kisa, 'ls -la');
  assert.equal(H.kisalt('ls -la').uzun, false);
  const cok = Array.from({ length: 10 }, (_, i) => `satir ${i}`).join('\n');
  const k = H.kisalt(cok);
  assert.equal(k.uzun, true);
  assert.equal(k.kisa.split('\n').length, 4);
  const tek = H.kisalt('x'.repeat(900));
  assert.equal(tek.uzun, true);
  assert.ok(tek.kisa.length <= 300);
  assert.equal(H.kisalt('').uzun, false);
});

test('argsMetni: tam metin, kesilmez; nesne guzel bicimli', () => {
  const uzun = 'a'.repeat(1000);
  assert.ok(H.argsMetni({ komut: uzun }).includes(uzun));
  assert.equal(H.argsMetni(undefined), '');
  assert.equal(H.argsMetni('duz'), 'duz');
});

test('filtreler: eylem durumunda Ertelendi var, hafiza durum grubu var', () => {
  const g = Flt.SPEC.eylem.groups.find((x) => x.key === 'durum');
  assert.ok(g.opts().some(([k, l]) => k === 'ertelendi' && l === 'Ertelendi'));
  const h = Flt.SPEC.hafiza.groups.find((x) => x.key === 'durum');
  assert.equal(h.opts().map(([k]) => k).join(','), 'yerlesik,gecici,sonuyor');
});

test('/api/state: anilarda canlilik (0..1), durum ve sonuyor alanlari', async () => {
  const { createApp } = await import('../src/app.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-hafiza-'));
  const port = 8100 + (process.pid % 50);
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  try {
    const taze = app.store.remember({ kind: 'gercek', subject: 'taze', text: 'bugun anildi', kaynak: 'cikarim' });
    const eski = app.store.remember({ kind: 'olay', subject: 'eski', text: 'cok eskiden', kaynak: 'olay:dosya' });
    app.store.db.prepare('UPDATE memories SET son_gorulme = ?, updated = ? WHERE id = ?').run(Date.now() - 120 * GUN, Date.now() - 120 * GUN, eski);
    const st = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json();
    const a = st.memories.find((m) => m.id === taze), b = st.memories.find((m) => m.id === eski);
    assert.equal(a.durum, 'gecici');
    assert.ok(a.canlilik > 0.9 && a.canlilik <= 1, `taze ${a.canlilik}`);
    assert.equal(a.sonuyor, false);
    assert.ok(b.canlilik >= 0 && b.canlilik < 0.15, `eski ${b.canlilik}`);
    assert.equal(b.sonuyor, true);
    for (const m of st.memories) assert.ok(m.canlilik >= 0 && m.canlilik <= 1);
  } finally { await app.stop?.(); }
});

test('argsMetni: komut basta ham haliyle, diger alanlar satir satir (JSON degil)', () => {
  const m = H.argsMetni({ komut: 'Get-ChildItem C:\\x | Remove-Item', neden: 'temizlik' });
  assert.equal(m, 'Get-ChildItem C:\\x | Remove-Item\nneden: temizlik');
  assert.equal(H.argsMetni({ kisi: 'Can', mesaj: 'selam' }), 'kisi: Can\nmesaj: selam');
});
