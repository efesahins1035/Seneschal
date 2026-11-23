// Ollama hesap kullanimi: belgedeki ornek cevaplarla (docs/cloud/usage.mdx, docs/api/balance.mdx).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hesapBilgisi, hesapSifirla } from '../src/channels/ollama-hesap.js';

const KULLANIM = { range: '24h', totals: { request_count: 15, usage_usd: 0.01718, input_tokens: 106000, cached_input_tokens: 46000, output_tokens: 13600 }, buckets: [] };
const BAKIYE = { included: { balance_usd: 72.5, allowance_usd: 100, period: { from: '2026-09-15T09:30:00Z', until: '2026-10-15T09:30:00Z' } }, purchased: { balance_usd: 25 } };
const cevap = (j, status = 200) => ({ ok: status < 300, status, json: async () => j });

test('Ollama hesabı: son 24 saat ve kalan kredi okunur; anahtar Bearer başlığında gider', async () => {
  hesapSifirla();
  const istek = [];
  const fetchImpl = async (u, o) => { istek.push([u, o.headers.Authorization]); return cevap(u.includes('/api/usage') ? KULLANIM : BAKIYE); };
  const h = await hesapBilgisi('anahtar', { fetchImpl });
  assert.deepEqual(h.gun, { istek: 15, girdi: 106000, onbellek: 46000, cikti: 13600, usd: 0.01718 });
  assert.deepEqual(h.bakiye.dahil, { usd: 72.5, hak: 100, bitis: '2026-10-15T09:30:00Z' });
  assert.equal(h.bakiye.alinan, 25);
  assert.deepEqual(istek.map((x) => x[0]).sort(), ['https://ollama.com/api/balance', 'https://ollama.com/api/usage?range=24h']);
  assert.ok(istek.every((x) => x[1] === 'Bearer anahtar'));
  // 5 dk onbellek: hiz siniri dakikada 10
  await hesapBilgisi('anahtar', { fetchImpl });
  assert.equal(istek.length, 2);
});

test('Ollama hesabı: eski plan yüzdeleri; geçersiz anahtar anlaşılır hata', async () => {
  hesapSifirla();
  const eski = { session: { remaining_percent: 64, resets_at: 'x' }, weekly: { remaining_percent: 80 } };
  const h = await hesapBilgisi('a', { fetchImpl: async (u) => cevap(u.includes('/api/usage') ? KULLANIM : eski) });
  assert.equal(h.bakiye.oturum.kalanYuzde, 64);
  assert.equal(h.bakiye.hafta.kalanYuzde, 80);
  hesapSifirla();
  const k = await hesapBilgisi('yanlis', { fetchImpl: async () => cevap({}, 401) });
  assert.equal(k.hata, 'Ollama anahtarı geçersiz');
  assert.equal(await hesapBilgisi('', {}), null);
});
