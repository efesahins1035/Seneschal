// Koddan (modelsiz) giden metinler sahibinin dilinde: izin sorusu, golge rapor, dugmeler, alarm
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { setAyarKaynagi } from '../src/core/ayar.js';
import { hassasIstekMetni } from '../src/channels/telegram.js';

const dil = (d) => setAyarKaynagi(() => ({ genel: { dil: d } }));
afterEach(() => setAyarKaynagi(null));
const TURKCE = /[çğıöşüÇĞİÖŞÜ]|Neden|Konu:/;

async function sor(mod, arac, args) {
  const store = openDb(':memory:');
  const giden = [];
  const gate = new Gate({ store, say: async (m) => { giden.push(m); return {}; } });
  gate.setPerm?.(arac, mod);
  await gate.execute(arac, args, { trigger: 'sahip', event: null, ownerText: 'x' });
  return giden.join('\n');
}

test('Izin sorusu ve golge rapor Ingilizce secilince Ingilizce, secilmezse Turkce', async () => {
  const mesaj = ['baskasina_mesaj', { kisi: 'Mia', kanal: 'whatsapp', mesaj: 'See you at 7', neden: 'You asked me to' }];
  const komut = ['komut_calistir', { komut: 'Remove-Item notes.txt', neden: 'Clean up' }];
  dil('en');
  for (const mod of ['golge', 'sor']) for (const [a, b] of [mesaj, komut]) {
    const m = await sor(mod, a, b);
    assert.ok(m, `${mod} ${a}`);
    assert.doesNotMatch(m, TURKCE, m);
  }
  dil('tr');
  assert.match(await sor('golge', ...mesaj), /Hazır: Mia kişisine/);
});

test('Tehlikeli komutta kalibin duzenli ifadesi sahibine gosterilmez', async () => {
  dil('tr');
  const m = await sor('sor', 'komut_calistir', { komut: 'Remove-Item -Recurse -Force C:/veri', neden: 'Temizlik' });
  assert.match(m, /Neden soruyorum: geri alınamaz/);
  assert.doesNotMatch(m, /riskli kalıp|\\b/);
});

test('Yabancinin sifre istemesi haberi Ingilizce', () => {
  dil('en');
  assert.match(hassasIstekMetni('Telegram', 'Bob', 'send code'), /^Bob asked me for a password.*on Telegram/);
});
