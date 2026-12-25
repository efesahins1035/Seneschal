import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

const env = { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0' };
const ac = async (dataDir, sistemDilimi) => {
  const app = await createApp({ dataDir, env, web: false, notify: async () => {}, sistemDilimi });
  const d = app.settings.get().genel.saatDilimi;
  await app.stop();
  return d;
};

test('saat dilimi: ilk acilista bilgisayardan alinir, sonra degismez; gecersizse varsayilan', async () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-dilim-'));
  try {
    assert.equal(await ac(path.join(kok, 'a'), 'Europe/London'), 'Europe/London');
    assert.equal(await ac(path.join(kok, 'a'), 'America/New_York'), 'Europe/London'); // seyahat: sahibin secimi durur
    assert.equal(await ac(path.join(kok, 'b'), 'Yok/Boyle'), 'Europe/Istanbul');
    fs.mkdirSync(path.join(kok, 'c')); fs.writeFileSync(path.join(kok, 'c', 'ayarlar.json'), '{}'); // eski kurulum
    assert.equal(await ac(path.join(kok, 'c'), 'Europe/London'), 'Europe/Istanbul');
  } finally { fs.rmSync(kok, { recursive: true, force: true, maxRetries: 5 }); }
});

test('saat dilimi ayardan degisince kayitlar tasinir', async () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-dilim-'));
  try {
    const app = await createApp({ dataDir: kok, env, web: false, notify: async () => {} });
    const gun = new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10);
    app.store.addAgenda({ title: 'Kira', due: Date.parse(`${gun}T23:59:59+03:00`) });
    app.store.addIntention({ due: Date.parse(`${gun}T08:00:00+03:00`), text: 'a', sahibine: 'Uyan', tekrar: 'gunluk' });
    app.settings.update({ 'genel.saatDilimi': 'Asia/Tokyo' });
    app.settings.update({ 'genel.saatDilimi': 'Asia/Tokyo' });
    assert.equal(app.store.db.prepare('SELECT due FROM agenda').get().due, Date.parse(`${gun}T23:59:59+09:00`));
    assert.equal(app.store.db.prepare('SELECT due FROM intentions').get().due, Date.parse(`${gun}T08:00:00+09:00`));
    await app.stop();
  } finally { fs.rmSync(kok, { recursive: true, force: true, maxRetries: 5 }); }
});
