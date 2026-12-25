import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { watchFiles } from '../src/senses/files.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Yuklu makinede olay gecikebilir: gelmesi beklenen olay icin sabit sure degil, en cok 5 sn
const bekle = async (olduMu) => { for (const t0 = Date.now(); !olduMu() && Date.now() - t0 < 5000;) await wait(25); };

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
    await bekle(() => events.length >= 1);
    await wait(150); // fazladan olay da yakalansin
    assert.equal(events.length, 1);
    assert.match(events[0].text, /ödev\.pdf/);
    fs.writeFileSync(eski, 'y'.repeat(200)); // icerigi gercekten degisti
    await bekle(() => events.length >= 2);
    await wait(150); // fazladan olay da yakalansin
    assert.equal(events.length, 2);
    assert.match(events[1].text, /dosya güncellendi: eski foto\.png/);
    assert.equal(events[1].kind, 'dosya_degisti');
    // Uzerinde calisilan belge her kayitta yeniden haber olmaz
    fs.writeFileSync(eski, 'z'.repeat(300));
    await wait(400);
    assert.equal(events.length, 2);
  } finally { w.close(); }
});

// Sahte izleyici: 'error' yayabilir; kurulus sayisi izlenir
import { EventEmitter } from 'node:events';
function sahteWatch() {
  const kurulan = [];
  const fn = (dir) => { const w = new EventEmitter(); w.closed = false; w.close = () => { w.closed = true; }; kurulan.push({ dir, w }); return w; };
  return { fn, kurulan };
}

test('dosya duyusu: izleyici error verirse süreç düşmez, kapatılır ve yeniden kurma planlanır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-izle-err-'));
  const { fn, kurulan } = sahteWatch();
  const planlar = [];
  const w = watchFiles({ bus: { publish() {} }, dirs: [dir], settleMs: 10, watchImpl: fn, setTimer: (f, ms) => { planlar.push({ f, ms }); return { unref() {} }; } });
  try {
    assert.equal(kurulan.length, 1);
    assert.doesNotThrow(() => kurulan[0].w.emit('error', new Error('EPERM: klasör silindi')));
    assert.equal(kurulan[0].w.closed, true, 'bozuk izleyici kapatıldı');
    assert.equal(planlar.length, 1, 'yeniden kurma planlandı');
    assert.ok(planlar[0].ms >= 30e3, 'birkaç saniye değil, makul bekleme');
    planlar[0].f(); // zamanlayici tetiklenir: klasor var, yeniden kurulur
    assert.equal(kurulan.length, 2);
    // Klasor hala yoksa yeniden planlanir
    fs.rmSync(dir, { recursive: true });
    kurulan[1].w.emit('error', new Error('yok'));
    planlar[1].f();
    assert.equal(kurulan.length, 2, 'klasör yokken kurulmaz');
    assert.equal(planlar.length, 3, 'tekrar planlandı');
  } finally { w.close(); }
});

test('dosya duyusu: close() bekleyen yeniden kurma zamanlayıcısını da iptal eder', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-izle-err2-'));
  const { fn, kurulan } = sahteWatch();
  const iptal = [];
  const w = watchFiles({ bus: { publish() {} }, dirs: [dir], watchImpl: fn, setTimer: () => 't1', clearTimer: (t) => iptal.push(t) });
  kurulan[0].w.emit('error', new Error('x'));
  w.close();
  assert.deepEqual(iptal.includes('t1'), true);
});

test('dosya duyusu: açılış fotoğrafı klasör başına en çok 5000 dosyayı alır (sınırsız büyümez)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-izle-cok-'));
  for (let i = 0; i < 60; i++) fs.writeFileSync(path.join(dir, `d${i}.txt`), 'x');
  const w = watchFiles({ bus: { publish() {} }, dirs: [dir], seenMax: 10 });
  try { assert.ok(w.seenSize() <= 10, `seen ${w.seenSize()}`); } finally { w.close(); }
});
