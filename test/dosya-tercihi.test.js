// Sahibinin dosya duzeni tercihi varken gelen belge ilk bakista elenmez
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { triage } from '../src/mind/attention.js';

const llm = { chat: async (r) => ({ content: JSON.stringify([...r.messages[0].content.matchAll(/^#(\d+) \[/gm)].map((m) => ({ id: Number(m[1]), onem: 3, dusun: false, neden: 'rutin' }))) }) };
const olay = (store, ad, kind = 'yeni_dosya') => { store.addEvent({ source: 'dosya', kind, text: `Dosya geldi: ${ad}`, data: { yol: `C:\\x\\${ad}` } }); return store.pendingEvents(50); };
const kur = (text, kind = 'tercih') => { const s = openDb(':memory:'); if (text) s.db.prepare("INSERT INTO memories(ts, updated, kind, subject, text) VALUES (1, 1, ?, 'dosya', ?)").run(kind, text); return s; };
const dusunur = async (s, ad, kind) => (await triage({ llm, store: s, events: olay(s, ad, kind) })).at(-1).think;

test('dosya tercihi varsa belge dusunulur; belge olmayan ve tercihsiz durum elenir', async () => {
  const t = 'Ders dosyaları Belgeler\\Dersler altında klasörlerde düzenli dursun.';
  assert.equal(await dusunur(kur(t), 'vize.pdf'), true);
  assert.equal(await dusunur(kur('Keep my invoices sorted, save them in a folder.'), 'inv.pdf'), true);
  assert.equal(await dusunur(kur(t), 'kurulum.exe'), false);
  assert.equal(await dusunur(kur(t), 'vize.pdf', 'dosya_degisti'), false);
  assert.equal(await dusunur(kur(null), 'vize.pdf'), false);
  assert.equal(await dusunur(kur('Sabahları kahve sever.'), 'vize.pdf'), false);
  assert.equal(await dusunur(kur(t, 'gercek'), 'vize.pdf'), false);
});
