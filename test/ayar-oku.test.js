import test from 'node:test';
import assert from 'node:assert/strict';
import { Settings, DEFAULTS } from '../src/core/settings.js';
import { ayar, setAyarKaynagi } from '../src/core/ayar.js';

test('ayar: tek anahtar okuma, tam okumayla her anahtarda ayni', () => {
  const s = new Settings({ env: { OLLAMA_MODEL: 'deneme-model', PULSE_MINUTES: '7' }, secure: false });
  s.update({ 'hafiza.odakGun': 5 });
  const tam = s.get();
  const gez = (o, on = '') => { for (const [k, v] of Object.entries(o)) { const a = on ? `${on}.${k}` : k; assert.deepEqual(s.oku(a), a.split('.').reduce((x, p) => x?.[p], tam), a); if (v && typeof v === 'object' && !Array.isArray(v)) gez(v, a); } };
  gez(DEFAULTS);
  assert.equal(s.oku('pulseMinutes'), 7);
  assert.equal(s.oku('yok.boyle'), undefined);
});

test('ayar: okurken butun ayarlar kopyalanmaz, donen nesne kaynagi degistirmez', () => {
  const s = new Settings({ env: {}, secure: false });
  let tam = 0;
  setAyarKaynagi(() => { tam++; return s.get(); }, (k) => s.oku(k));
  try {
    assert.equal(ayar('hafiza.odakGun'), DEFAULTS.hafiza.odakGun);
    assert.equal(tam, 0);
    ayar('hafiza').odakGun = 999;
    assert.equal(ayar('hafiza.odakGun'), DEFAULTS.hafiza.odakGun);
  } finally { setAyarKaynagi(null); }
});

test('liste aramasi: Turkce harfsiz yazim, ayri duran kelimeler ve ozel isaretler', async () => {
  const { openDb } = await import('../src/core/db.js');
  const s = openDb(':memory:');
  for (const text of ['Çağrı ile görüştüm', "Ayşe'nin doğum günü", '100% indirim', 'a_b dosyası']) s.remember({ kind: 'gercek', subject: 'K', text, kaynak: 'sahip_sohbet' });
  const b = (q) => s.search({ tur: 'hafiza', q }).map((x) => x.text);
  assert.deepEqual(b('cagri'), ['Çağrı ile görüştüm']);
  assert.deepEqual(b('ayşe günü'), ["Ayşe'nin doğum günü"]);
  assert.deepEqual(b('ayşenin'), ["Ayşe'nin doğum günü"]);
  assert.deepEqual(b('%'), ['100% indirim']);
  assert.deepEqual(b('_'), ['a_b dosyası']);
  assert.deepEqual(b('ayşe çağrı'), []);
});
