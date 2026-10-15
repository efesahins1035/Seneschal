// Seneschal'i ayaga kaldirir: depo, olay akisi, zihin, yetki kapisi, duyular, kanallar.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './core/db.js';
import { Bus } from './core/bus.js';
import { createProvider } from './llm/index.js';
import { seedMemory } from './memory/index.js';
import { identity } from './core/identity.js';
import { Gate } from './hands/gate.js';
import { Mind } from './mind/index.js';
import { createSay } from './channels/index.js';
import { Telegram } from './channels/telegram.js';
import { startWeb } from './channels/web.js';
import { watchFiles, defaultDirs } from './senses/files.js';
import { startClock } from './senses/clock.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
loadEnv(path.join(ROOT, '.env'));
const DATA = process.env.SENESCHAL_DATA || path.join(ROOT, 'data');

const store = openDb(path.join(DATA, 'seneschal.db'));
seedMemory(store);
const bus = new Bus(store);
const llm = createProvider();

let telegram = null;
const say = createSay({ store, bus, telegram: { send: (t) => telegram?.owner ? telegram.send(t) : Promise.resolve() } });
const gate = new Gate({ store, say, permsFile: path.join(DATA, 'yetkiler.json') });
gate.perms(); // dosya yoksa varsayilanla olustur
const mind = new Mind({ store, bus, llm, gate, say });

if (process.env.TELEGRAM_BOT_TOKEN) {
  telegram = new Telegram({ token: process.env.TELEGRAM_BOT_TOKEN, store, bus, onMessage: (t) => mind.hear(t, 'telegram') });
  telegram.start();
}

const dirs = defaultDirs();
watchFiles({ bus, dirs });
const clock = startClock({ bus, store, minutes: Number(process.env.PULSE_MINUTES ?? 120) });
mind.start();

const port = Number(process.env.PORT || 7900);
await startWeb({ port, store, bus, mind, gate, telegram, info: { model: llm.name, dirs, pulse: clock.beat } });
console.log(`${identity(store).ad || 'Yeni bir Seneschal (henüz adı yok)'} uyandı → http://127.0.0.1:${port}  (model: ${llm.name}; izlenen: ${dirs.map((d) => path.basename(d)).join(', ')}${telegram ? '; Telegram açık' : ''})`);

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
