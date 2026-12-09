// web_ara: arama API'si anahtari varsa resmi yol; arama sayfasi engellerse "sonuc yok" denmez (model "yok" sanmasin)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tools } from '../src/hands/tools.js';
import { setAyarKaynagi } from '../src/core/ayar.js';

const ara = tools.find((t) => t.name === 'web_ara');
async function ile(cevap, fn) {
  const eski = globalThis.fetch; const istekler = [];
  globalThis.fetch = async (url, init) => { istekler.push({ url: String(url), init }); return cevap(String(url)); };
  try { return [await fn(), istekler]; } finally { globalThis.fetch = eski; }
}

test('web_ara: engel sayfasi "sonuc yok" degil, aramanin yapilamadigini soyler', async () => {
  setAyarKaynagi(null);
  const [r] = await ile(() => new Response('<p>If this persists, please email us.</p><div class="anomaly-modal"></div>', { status: 202 }), () => ara.run({ sorgu: 'x' }));
  assert.match(r, /Arama yapılamadı.*Sonuç olmadığı anlamına gelmez/);
  const [bos] = await ile(() => new Response('<html><body>no results</body></html>'), () => ara.run({ sorgu: 'x' }));
  assert.equal(bos, 'Sonuç yok.');
});

test('web_ara: anahtar varsa Brave Search API kullanilir', async () => {
  setAyarKaynagi(() => ({ web: { braveKey: 'BSA-deneme' } }));
  try {
    const [r, ist] = await ile(() => Response.json({ web: { results: [{ title: 'Örnek <b>sonuç</b>', url: 'https://example.org/1', description: 'özet' }] } }), () => ara.run({ sorgu: 'hava durumu' }));
    assert.match(ist[0].url, /^https:\/\/api\.search\.brave\.com\/res\/v1\/web\/search\?q=hava\+durumu/);
    assert.equal(ist[0].init.headers['X-Subscription-Token'], 'BSA-deneme');
    assert.equal(r, '- Örnek sonuç\n  https://example.org/1\n  özet');
    const [g] = await ile(() => new Response('', { status: 401 }), () => ara.run({ sorgu: 'x' }));
    assert.match(g, /anahtarı geçersiz/);
  } finally { setAyarKaynagi(null); }
});
