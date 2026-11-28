// Plan kullanim sinirlari (core/sinirlar.js): saglayicinin bildirdigi yuzde ve sifirlanma, saglayici basina.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/core/sinirlar.js';

test('pencere adi: 300 dk 5 saatlik, 10080 dk haftalik', () => {
  assert.equal(S.pencereAdi(300), '5 saatlik sınır');
  assert.equal(S.pencereAdi(10080), 'Haftalık');
  assert.equal(S.pencereAdi(1440), 'Günlük');
  assert.equal(S.pencereAdi(null, 'X'), 'X');
});

test('codex basliklari: kullanilan yuzde, pencere ve sifirlanma', () => {
  const now = 1_000_000;
  const h = new Headers({
    'x-codex-primary-used-percent': '13.4', 'x-codex-primary-window-minutes': '300', 'x-codex-primary-reset-after-seconds': '600',
    'x-codex-secondary-used-percent': '63', 'x-codex-secondary-window-minutes': '10080', 'x-codex-secondary-reset-at': '2000',
  });
  assert.deepEqual(S.codexBasliklari(h, now), [
    { ad: '5 saatlik sınır', yuzde: 13, sifirlanma: now + 600e3 },
    { ad: 'Haftalık', yuzde: 63, sifirlanma: 2000e3 },
  ]);
  assert.equal(S.codexBasliklari(new Headers({}), now), null);
});

test('codex akis olayi da okunur', () => {
  const r = S.codexOlayi({ type: 'codex.rate_limits', rate_limits: { primary: { used_percent: 120, window_minutes: 300, resets_at: 5 } } });
  assert.deepEqual(r, [{ ad: '5 saatlik sınır', yuzde: 100, sifirlanma: 5000 }]);
  assert.equal(S.codexOlayi({}), null);
});

test('ollama: kalan yuzde kullanilana cevrilir', () => {
  const r = S.ollamaSatirlari({ oturum: { kalanYuzde: 87, sifirlanma: '2026-11-24T19:40:00Z' }, hafta: { kalanYuzde: 37 } });
  assert.deepEqual(r.map((x) => [x.ad, x.yuzde]), [['Oturum sınırı', 13], ['Haftalık', 63]]);
  assert.equal(r[0].sifirlanma, Date.parse('2026-11-24T19:40:00Z'));
  assert.equal(S.ollamaSatirlari({}), null);
});

test('kaydet / hepsi: saglayici basina son gorulen', () => {
  S.sifirla();
  S.kaydet('ChatGPT', [{ ad: 'Haftalık', yuzde: 5, sifirlanma: null }], 1);
  S.kaydet('ChatGPT', null, 2); // bos gelen eskiyi silmez
  S.kaydet('Ollama', [{ ad: 'Oturum sınırı', yuzde: 1, sifirlanma: null }], 3);
  assert.deepEqual(S.hepsi().map((x) => [x.saglayici, x.ts]), [['ChatGPT', 1], ['Ollama', 3]]);
  S.sifirla();
});
