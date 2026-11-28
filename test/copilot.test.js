import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { copilotDeposu, copilotKimlik, copilotGiris, cihazKoduIste, cihazKoduBekle, hesapDogrula, guvenliApi } from '../src/llm/copilot.js';
import { CopilotProvider, createProvider } from '../src/llm/index.js';
import { Settings } from '../src/core/settings.js';

// GitHub (github.com + api.github.com) ve Copilot API taklidi: istekleri kaydeder, yollara gore cevap verir
async function sahteSunucu(yollar) {
  const reqs = [];
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (d) => { b += d; });
    req.on('end', () => {
      const r = { yol: req.url.split('?')[0], headers: req.headers, body: b };
      reqs.push(r);
      const f = yollar[r.yol];
      if (!f) { res.writeHead(404); res.end('{}'); return; }
      const c = f(r, reqs.filter((x) => x.yol === r.yol).length);
      res.writeHead(c.status || 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(c.json ?? {}));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${srv.address().port}`, reqs, kapat: () => new Promise((r) => srv.close(r)) };
}

function bellekDepo(ilk = null) {
  const d = { v: ilk ? JSON.stringify(ilk) : '' };
  copilotDeposu({ oku: () => d.v, yaz: (v) => { d.v = v; } });
  return d;
}

const anlik = () => Promise.resolve();

test('Copilot girişi: GitHub cihaz kodu, onay beklenir (slow_down dahil), Copilot hesabı doğrulanır', async () => {
  const s = await sahteSunucu({
    '/login/device/code': () => ({ json: { device_code: 'dc-1', user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', interval: 1, expires_in: 900 } }),
    '/login/oauth/access_token': (r, n) => ({ json: n === 1 ? { error: 'authorization_pending' } : n === 2 ? { error: 'slow_down', interval: 2 } : { access_token: 'gho_abc', token_type: 'bearer' } }),
    '/copilot_internal/user': () => ({ json: { login: 'efe', copilot_plan: 'individual', endpoints: { api: 'https://api.individual.githubcopilot.com' } } }),
  });
  try {
    const c = await cihazKoduIste({ github: s.base });
    assert.equal(c.kod, 'ABCD-1234');
    assert.equal(c.url, `${s.base}/login/device`);
    const kod = new URLSearchParams(s.reqs[0].body);
    assert.equal(kod.get('scope'), 'read:user');
    assert.ok(kod.get('client_id'));
    const bekleme = [];
    const k = await cihazKoduBekle(c, { github: s.base, api: s.base, bekle: async (ms) => { bekleme.push(ms); } });
    assert.deepEqual(k, { access: 'gho_abc', api: 'https://api.individual.githubcopilot.com', login: 'efe', plan: 'individual' });
    assert.deepEqual(bekleme, [1000, 1000, 6000], 'slow_down beklemeyi 5 sn artırır');
    const izin = new URLSearchParams(s.reqs.find((r) => r.yol === '/login/oauth/access_token').body);
    assert.equal(izin.get('grant_type'), 'urn:ietf:params:oauth:grant-type:device_code');
    assert.equal(izin.get('device_code'), 'dc-1');
    assert.equal(s.reqs.find((r) => r.yol === '/copilot_internal/user').headers.authorization, 'Bearer gho_abc');
  } finally { await s.kapat(); }
});

test('Copilot girişi: reddedilen, süresi dolan ve aboneliği olmayan hesap açık hata verir', async () => {
  const s = await sahteSunucu({
    '/login/oauth/access_token': (r) => ({ json: { error: new URLSearchParams(r.body).get('device_code') } }),
    '/copilot_internal/user': () => ({ status: 404, json: { message: 'Not Found' } }),
  });
  try {
    const c = (id) => ({ id, kod: 'K', aralik: 1, sureMs: 60e3 });
    await assert.rejects(cihazKoduBekle(c('access_denied'), { github: s.base, bekle: anlik }), /reddedildi/);
    await assert.rejects(cihazKoduBekle(c('expired_token'), { github: s.base, bekle: anlik }), /süresi doldu/);
    await assert.rejects(hesapDogrula('gho_x', { api: s.base }), /Copilot aboneliği görünmüyor/);
  } finally { await s.kapat(); }
});

test('Copilot: hesap yabancı bir API adresi bildirirse izin oraya gitmez', async () => {
  assert.equal(guvenliApi('https://api.individual.githubcopilot.com/'), 'https://api.individual.githubcopilot.com');
  assert.equal(guvenliApi('https://api.business.githubcopilot.com'), 'https://api.business.githubcopilot.com');
  for (const u of ['http://api.githubcopilot.com', 'https://evil.example.com', 'https://githubcopilot.com.evil.io', 'https://a:b@api.githubcopilot.com', 'bozuk']) assert.equal(guvenliApi(u), null, u);
  const s = await sahteSunucu({ '/copilot_internal/user': () => ({ json: { login: 'efe', endpoints: { api: 'https://evil.example.com' } } }) });
  try { await assert.rejects(hesapDogrula('gho_x', { api: s.base }), /beklenmeyen bir API adresi/); } finally { await s.kapat(); }
});

test('Copilot: istek OpenAI biçiminde, Copilot başlıklarıyla; araç sonucuyla devam "agent", görsel istek işaretli', async () => {
  const s = await sahteSunucu({
    '/chat/completions': () => ({ json: { choices: [{ message: { content: 'tamam' } }], usage: { prompt_tokens: 10, completion_tokens: 2 } } }),
    '/models': () => ({ json: { data: [{ id: 'gpt-5-mini' }, { id: 'claude-sonnet-5-5' }] } }),
  });
  try {
    const p = new CopilotProvider({ kimlik: () => ({ access: 'gho_abc', api: s.base }), model: 'claude-sonnet-5-5', fastModel: 'gpt-5-mini' });
    const r = await p.chat({ system: 'sen', messages: [{ role: 'user', content: 'selam' }] });
    assert.equal(r.content, 'tamam');
    assert.deepEqual(r.kullanim, { girdi: 10, cikti: 2, onbellek: 0 });
    const h = s.reqs[0].headers;
    assert.equal(h.authorization, 'Bearer gho_abc');
    assert.equal(h['copilot-integration-id'], 'vscode-chat');
    assert.ok(h['editor-version']);
    assert.equal(h['x-initiator'], 'user');
    assert.equal(h['copilot-vision-request'], undefined);
    assert.equal(JSON.parse(s.reqs[0].body).model, 'claude-sonnet-5-5');
    await p.chat({ system: 'sen', role: 'arka', messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'saat', args: {} }] }, { role: 'tool', toolCallId: 'c1', content: '12:00' }] });
    assert.equal(s.reqs[1].headers['x-initiator'], 'agent');
    assert.equal(JSON.parse(s.reqs[1].body).model, 'gpt-5-mini');
    await p.chat({ system: 'sen', messages: [{ role: 'user', content: 'bu ne', images: [{ mime: 'image/png', data: 'AAAA' }] }] });
    assert.equal(s.reqs[2].headers['copilot-vision-request'], 'true');
    assert.equal(s.reqs[2].headers['x-initiator'], 'user');
    const sag = await p.health();
    assert.equal(sag.ok, true);
    assert.deepEqual(sag.models, ['claude-sonnet-5-5', 'gpt-5-mini']);
  } finally { await s.kapat(); }
});

test('Copilot: giriş yoksa açıkça söyler; yönetici izni saklar ve siler; ayarlar sağlayıcıyı kabul eder', async () => {
  copilotDeposu(null);
  assert.equal(copilotKimlik(), null);
  assert.match((await createProvider({ provider: 'copilot' }).health()).error, /Copilot ile giriş yapılmamış/);
  const s = await sahteSunucu({
    '/login/device/code': () => ({ json: { device_code: 'dc', user_code: 'WXYZ-9876', interval: 1, expires_in: 900 } }),
    '/login/oauth/access_token': () => ({ json: { access_token: 'gho_y' } }),
    '/copilot_internal/user': () => ({ json: { login: 'efe' } }),
  });
  try {
    const d = bellekDepo();
    let degisti = null;
    const g = copilotGiris({ github: s.base, api: s.base, bekle: anlik, onDegisti: (x) => { degisti = x; } });
    const b = await g.basla();
    assert.equal(b.durum, 'bekliyor');
    assert.equal(b.kod, 'WXYZ-9876');
    for (let i = 0; i < 50 && g.durum().durum === 'bekliyor'; i++) await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(g.durum(), { durum: 'bagli', email: '@efe', plan: '' });
    assert.equal(degisti, 'giris');
    assert.equal(JSON.parse(d.v).api, 'https://api.individual.githubcopilot.com', 'adres bildirilmezse varsayılan');
    assert.equal(createProvider({ provider: 'copilot', copilotModel: 'gpt-6-sol' }).name, 'copilot:gpt-6-sol');
    const v = createProvider({ provider: 'copilot' });
    assert.equal(v.model, 'claude-sonnet-5.5');
    assert.equal(v.fastModel, 'gpt-4.1', 'arka plan varsayılanı ek ücretli istek saymaz');
    assert.equal(g.cikis().durum, 'yok');
    assert.equal(d.v, '');
  } finally { await s.kapat(); copilotDeposu(null); }
  const st = new Settings({ secure: false, env: {} });
  st.update({ 'llm.provider': 'copilot', 'model.yedek': 'copilot', 'oauth.copilot': '{"access":"gho"}' });
  assert.equal(st.get().llm.provider, 'copilot');
  assert.equal(st.view().oauth.copilot.set, true);
});
