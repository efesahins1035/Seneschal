// Oturum/mesaj aramasi: katlanmis sutunlar (text_fold, baslik_fold) uzerinde LIKE; eski veritabani goc eder
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb, trFold } from '../src/core/db.js';

function buyuk(n = 20000) {
  const store = openDb(':memory:');
  const kelimeler = ['İstanbul', 'ılık', 'hava', 'sınav', 'ISPARTA', 'toplantı', 'çay', 'Işık', 'kahve', 'proje'];
  const o = store.db.prepare('INSERT INTO oturumlar(ts, updated, baslik, baslik_fold) VALUES (?, ?, ?, ?)');
  const m = store.db.prepare('INSERT INTO messages(ts, role, text, text_fold, channel, oturum) VALUES (?, ?, ?, ?, ?, ?)');
  store.db.exec('BEGIN');
  const ids = [];
  for (let s = 1; s <= 200; s++) { const b = `Sohbet ${s} ${kelimeler[s % 10]}`; ids.push(Number(o.run(s, s, b, trFold(b)).lastInsertRowid)); }
  for (let i = 0; i < n; i++) {
    const t = `${kelimeler[i % 10]} ${kelimeler[(i * 7) % 10]} mesaj numarasi ${i} ${'lorem ipsum '.repeat(5)}`;
    m.run(i, 'sahip', t, trFold(t), 'web', ids[i % 200]);
  }
  store.db.exec('COMMIT');
  return store;
}

// Eski yontem: her satirda JS tr_fold
function eskiSayim(store, q) {
  const like = `%${trFold(q).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return store.db.prepare("SELECT COUNT(*) AS n FROM oturumlar o WHERE tr_fold(o.baslik) LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM messages m WHERE m.oturum = o.id AND tr_fold(m.text) LIKE ? ESCAPE '\\')").get(like, like).n;
}

test('20k mesajda listSessions aramasi eskisiyle ayni sonuc, belirgin hizli', () => {
  const store = buyuk();
  const sorgular = ['istanbul', 'ISTANBUL', 'İSTANBUL', 'ILIK', 'ılık', 'isik', 'sinav', 'numarasi 19999'];
  // Paralel testlerin yuku tek olcumu sasirtir: her yontemin en iyi turu karsilastirilir
  let eski = 0, yeni = 0, eskiMs = Infinity, yeniMs = Infinity;
  for (let tur = 0; tur < 3; tur++) {
    const t0 = performance.now();
    eski = sorgular.reduce((n, q) => n + eskiSayim(store, q), 0);
    const t1 = performance.now();
    yeni = sorgular.reduce((n, q) => n + store.listSessions({ q, limit: 500 }).length, 0);
    eskiMs = Math.min(eskiMs, t1 - t0);
    yeniMs = Math.min(yeniMs, performance.now() - t1);
  }
  assert.equal(yeni, eski);
  assert.ok(yeniMs < eskiMs / 2, `yeni ${yeniMs.toFixed(0)}ms, eski ${eskiMs.toFixed(0)}ms`);
});

test('Turkce katlama: İstanbul/istanbul/ISTANBUL ve ılık/ILIK birbirini bulur', () => {
  const store = openDb(':memory:');
  const s = store.addMessage({ role: 'sahip', text: 'Bugün İstanbul çok ılık' }).oturum;
  for (const q of ['istanbul', 'ISTANBUL', 'İstanbul', 'İSTANBUL', 'ılık', 'ILIK', 'ilik', 'İLİK']) {
    const r = store.listSessions({ q });
    assert.equal(r.length, 1, q);
    assert.equal(r[0].id, s);
    assert.ok(r[0].snippet, q);
  }
  assert.equal(store.listSessions({ q: 'yok boyle' }).length, 0);
});

test('baslik degisince arama yeni basligi bulur, eskisini bulmaz', () => {
  const store = openDb(':memory:');
  const { oturum } = store.addMessage({ role: 'sahip', text: 'merhaba' });
  store.renameSession(oturum, 'Irmak Plan');
  assert.equal(store.listSessions({ q: 'IRMAK' }).length, 1);
  assert.equal(store.listSessions({ q: 'ırmak' }).length, 1);
  store.renameSession(oturum, 'Baska');
  assert.equal(store.listSessions({ q: 'ırmak' }).length, 0);
});

test('eski veritabani (kolonsuz) acilinca goc eder; ikinci acilis bozmaz', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-hiz-'));
  const f = path.join(dir, 'eski.db');
  try {
    const s0 = openDb(f);
    const { oturum } = s0.addMessage({ role: 'sahip', text: 'Eski İstanbul kaydı' });
    s0.renameSession(oturum, 'ILIK Başlık');
    s0.db.close();
    // eski surum: katlanmis kolonlar yok
    const raw = new DatabaseSync(f);
    raw.exec('ALTER TABLE messages DROP COLUMN text_fold; ALTER TABLE oturumlar DROP COLUMN baslik_fold;');
    raw.close();
    const s1 = openDb(f);
    assert.equal(s1.listSessions({ q: 'istanbul' }).length, 1);
    assert.equal(s1.listSessions({ q: 'ilik' }).length, 1);
    s1.db.close();
    const s2 = openDb(f);
    assert.equal(s2.listSessions({ q: 'ISTANBUL' }).length, 1);
    s2.db.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
