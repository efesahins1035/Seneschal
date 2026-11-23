import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ChatGPTProvider, chatgptDeposu, chatgptKimlik, chatgptGiris, cihazKoduIste, cihazKoduBekle, kullanimResponses } from '../src/llm/chatgpt.js';
import { createProvider } from '../src/llm/index.js';
import { Settings } from '../src/core/settings.js';

const jwt = (p) => `x.${Buffer.from(JSON.stringify(p)).toString('base64url')}.y`;
const erisim = (exp = Math.floor(Date.now() / 1000) + 3600, hesap = 'acc-1') => jwt({ exp, 'https://api.openai.com/auth': { chatgpt_account_id: hesap, chatgpt_plan_type: 'plus' } });

// ChatGPT (auth.openai.com + chatgpt.com/backend-api/codex) taklidi: istekleri kaydeder, yollara gore cevap verir
async function sahteSunucu(yollar) {
  const reqs = [];
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (d) => { b += d; });
    req.on('end', () => {
      const r = { yol: req.url.split('?')[0], url: req.url, headers: req.headers, body: b };
      reqs.push(r);
      const f = yollar[r.yol];
      if (!f) { res.writeHead(404); res.end('{}'); return; }
      const c = f(r, reqs.filter((x) => x.yol === r.yol).length);
      res.writeHead(c.status || 200, { 'content-type': c.sse ? 'text/event-stream' : 'application/json' });
      res.end(c.sse ? c.sse.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('') : JSON.stringify(c.json ?? {}));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  return { base, reqs, kapat: () => new Promise((r) => srv.close(r)) };
}

function bellekDepo(ilk = null) {
  const d = { v: ilk ? JSON.stringify(ilk) : '' };
  chatgptDeposu({ oku: () => d.v, yaz: (v) => { d.v = v; } });
  return d;
}

test('ChatGPT girişi: cihaz kodu, onay beklenir, PKCE ile izin alınır; hesap kimliği izinden çıkar', async () => {
  const s = await sahteSunucu({
    '/api/accounts/deviceauth/usercode': () => ({ json: { device_auth_id: 'dev-1', user_code: 'ABCD-1234', interval: '1' } }),
    '/api/accounts/deviceauth/token': (r, n) => (n < 2 ? { status: 403, json: { error: { code: 'deviceauth_authorization_pending' } } } : { json: { authorization_code: 'kod-1', code_challenge: 'ch', code_verifier: 'ver-1' } }),
    '/oauth/token': () => ({ json: { access_token: erisim(), refresh_token: 'rt-1', id_token: jwt({ email: 'efe@ornek.com' }) } }),
  });
  try {
    const c = await cihazKoduIste({ auth: s.base });
    assert.equal(c.url, `${s.base}/codex/device`);
    assert.equal(c.kod, 'ABCD-1234');
    assert.deepEqual(JSON.parse(s.reqs[0].body), { client_id: 'app_EMoamEEZ73f0CkXaXp7hrann' });
    const k = await cihazKoduBekle(c, { auth: s.base, bekle: async () => {} });
    assert.equal(k.refresh, 'rt-1');
    assert.equal(k.accountId, 'acc-1');
    assert.equal(k.email, 'efe@ornek.com');
    assert.equal(k.plan, 'plus');
    const poll = s.reqs.filter((r) => r.yol === '/api/accounts/deviceauth/token');
    assert.equal(poll.length, 2);
    assert.deepEqual(JSON.parse(poll[0].body), { device_auth_id: 'dev-1', user_code: 'ABCD-1234' });
    const tok = s.reqs.find((r) => r.yol === '/oauth/token');
    assert.match(tok.headers['content-type'], /x-www-form-urlencoded/);
    const f = new URLSearchParams(tok.body);
    assert.equal(f.get('grant_type'), 'authorization_code');
    assert.equal(f.get('code'), 'kod-1');
    assert.equal(f.get('code_verifier'), 'ver-1');
    assert.equal(f.get('redirect_uri'), `${s.base}/deviceauth/callback`);
  } finally { await s.kapat(); }
});

test('ChatGPT girişi: yönetici bekler, onaylanınca izni saklar; çıkış izni siler', async () => {
  const s = await sahteSunucu({
    '/api/accounts/deviceauth/usercode': () => ({ json: { device_auth_id: 'd', user_code: 'K-1', interval: '1' } }),
    '/api/accounts/deviceauth/token': () => ({ json: { authorization_code: 'c', code_verifier: 'v' } }),
    '/oauth/token': () => ({ json: { access_token: erisim(), refresh_token: 'rt' } }),
  });
  const d = bellekDepo();
  const olaylar = [];
  try {
    const g = chatgptGiris({ auth: s.base, onDegisti: (x) => olaylar.push(x), bekle: async () => {} });
    assert.equal(g.durum().durum, 'yok');
    const b = await g.basla();
    assert.equal(b.durum, 'bekliyor');
    assert.equal(b.kod, 'K-1');
    for (let i = 0; i < 50 && g.durum().durum === 'bekliyor'; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(g.durum().durum, 'bagli');
    assert.deepEqual(olaylar, ['giris']);
    assert.equal(JSON.parse(d.v).refresh, 'rt');
    g.cikis();
    assert.equal(d.v, '');
    assert.equal(g.durum().durum, 'yok');
  } finally { await s.kapat(); chatgptDeposu(null); }
});

test('ChatGPT: mesajlar Responses biçimine çevrilir; akış, araç çağrısı ve kullanım ortak biçime döner', async () => {
  const s = await sahteSunucu({
    '/responses': () => ({ sse: [
      { type: 'response.created', response: {} },
      { type: 'response.reasoning_summary_text.delta', delta: 'düşün' },
      { type: 'response.output_text.delta', delta: 'Mer' },
      { type: 'response.output_text.delta', delta: 'haba' },
      { type: 'response.output_item.done', item: { type: 'function_call', call_id: 'call_9', name: 'hatirla', arguments: '{"bilgi":"x"}' } },
      { type: 'response.completed', response: { usage: { input_tokens: 1200, output_tokens: 40, input_tokens_details: { cached_tokens: 1000 } } } },
    ] }),
  });
  bellekDepo({ access: erisim(), refresh: 'rt', expires: Date.now() + 3600e3, accountId: 'acc-1' });
  try {
    const p = new ChatGPTProvider({ api: s.base, auth: s.base, fastModel: 'gpt-6-luna' });
    const parca = [];
    const r = await p.chat({
      system: 'sistem', role: 'sohbet', onText: (t) => parca.push(t),
      tools: [{ name: 'hatirla', description: 'd', parameters: { type: 'object', properties: {} } }],
      messages: [
        { role: 'user', content: 'bak', images: [{ mime: 'image/png', data: 'QUJD' }] },
        { role: 'assistant', content: 'bakıyorum', toolCalls: [{ id: 'call_0', name: 'saat', args: {} }] },
        { role: 'tool', toolCallId: 'call_0', name: 'saat', content: '12:00' },
      ],
    });
    assert.equal(r.content, 'Merhaba');
    assert.deepEqual(parca, ['Mer', 'haba']);
    assert.equal(r.thinking, 'düşün');
    assert.deepEqual(r.toolCalls, [{ id: 'call_9', name: 'hatirla', args: { bilgi: 'x' } }]);
    assert.deepEqual(r.kullanim, { girdi: 1200, cikti: 40, onbellek: 1000 });
    const q = s.reqs[0];
    assert.equal(q.headers.authorization.startsWith('Bearer x.'), true);
    assert.equal(q.headers['chatgpt-account-id'], 'acc-1');
    assert.equal(q.headers['openai-beta'], 'responses=experimental');
    const b = JSON.parse(q.body);
    assert.equal(b.model, 'gpt-6.2-sol');
    assert.equal(b.stream, true);
    assert.equal(b.store, false);
    assert.deepEqual(b.input[0], { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'sistem' }] });
    assert.deepEqual(b.input[1].content[1], { type: 'input_image', image_url: 'data:image/png;base64,QUJD' });
    assert.deepEqual(b.input[2], { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'bakıyorum' }] });
    assert.deepEqual(b.input[3], { type: 'function_call', call_id: 'call_0', name: 'saat', arguments: '{}' });
    assert.deepEqual(b.input[4], { type: 'function_call_output', call_id: 'call_0', output: '12:00' });
    assert.deepEqual(b.tools[0], { type: 'function', name: 'hatirla', description: 'd', parameters: { type: 'object', properties: {} }, strict: false });
    assert.equal(p.modelFor('arka'), 'gpt-6-luna');
    assert.equal(p.modelFor('kod'), 'gpt-6.2-sol');
  } finally { await s.kapat(); chatgptDeposu(null); }
});

test('ChatGPT: süresi dolmak üzere olan izin yenilenir ve yenisi saklanır; 401 gelirse bir kez yenileyip tekrar dener', async () => {
  const s = await sahteSunucu({
    '/oauth/token': (r, n) => ({ json: { access_token: erisim(undefined, 'acc-1'), refresh_token: `rt-${n + 1}`, expires_in: 3600 } }),
    '/responses': (r, n) => (n === 1 ? { status: 401, json: { error: 'expired' } } : { sse: [{ type: 'response.output_text.delta', delta: 'tamam' }, { type: 'response.completed', response: { usage: { input_tokens: 5, output_tokens: 1 } } }] }),
  });
  const d = bellekDepo({ access: erisim(Math.floor(Date.now() / 1000) + 60), refresh: 'rt-1', expires: Date.now() + 60e3, accountId: 'acc-1' });
  try {
    const p = new ChatGPTProvider({ api: s.base, auth: s.base });
    const r = await p.chat({ system: 's', messages: [{ role: 'user', content: 'selam' }] });
    assert.equal(r.content, 'tamam');
    const yen = s.reqs.filter((x) => x.yol === '/oauth/token');
    assert.equal(yen.length, 2, 'önce süre yüzünden, sonra 401 yüzünden');
    assert.deepEqual(JSON.parse(yen[0].body), { grant_type: 'refresh_token', client_id: 'app_EMoamEEZ73f0CkXaXp7hrann', refresh_token: 'rt-1' });
    assert.equal(JSON.parse(yen[1].body).refresh_token, 'rt-2', 'yenileme izni tek kullanımlık: yenisi kullanılır');
    assert.equal(JSON.parse(d.v).refresh, 'rt-3');
  } finally { await s.kapat(); chatgptDeposu(null); }
});

test('ChatGPT: oturum bitti, kullanım sınırı ve sağlık kontrolü açık hata verir', async () => {
  const s = await sahteSunucu({
    '/oauth/token': () => ({ status: 400, json: { error: 'invalid_grant' } }),
    '/responses': () => ({ status: 429, json: { error: { code: 'usage_limit_reached' } } }),
    '/models': () => ({ json: { models: [{ slug: 'gpt-6.2-sol' }, { slug: 'gpt-6-luna' }] } }),
  });
  try {
    bellekDepo({ access: erisim(), refresh: 'rt', expires: Date.now() - 1000, accountId: 'a' });
    const p = new ChatGPTProvider({ api: s.base, auth: s.base });
    await assert.rejects(p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] }), /oturumu sona erdi/);
    bellekDepo({ access: erisim(), refresh: 'rt', expires: Date.now() + 3600e3, accountId: 'a' });
    await assert.rejects(p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] }), /HTTP 429.*kullanım sınırı/);
    assert.deepEqual(await p.health(), { ok: true, models: ['gpt-6-luna', 'gpt-6.2-sol'] });
    const yok = new ChatGPTProvider({ api: s.base, auth: s.base, model: 'gpt-9' });
    assert.match((await yok.health()).error, /"gpt-9" modeli yok/);
  } finally { await s.kapat(); chatgptDeposu(null); }
});

test('ChatGPT: giriş yoksa sağlayıcı açıkça söyler; ayarlar sağlayıcıyı kabul eder, izni şifreli/maskeli tutar', async () => {
  chatgptDeposu(null);
  assert.equal(chatgptKimlik(), null);
  const m = createProvider({ provider: 'chatgpt' });
  assert.match((await m.health()).error, /ChatGPT ile giriş yapılmamış/);
  bellekDepo({ access: erisim(), refresh: 'rt', expires: Date.now() + 3600e3, accountId: 'a' });
  assert.equal(createProvider({ provider: 'chatgpt', chatgptModel: 'gpt-6-sol' }).name, 'chatgpt:gpt-6-sol');
  chatgptDeposu(null);
  const st = new Settings({ secure: false, env: {} });
  st.update({ 'llm.provider': 'chatgpt', 'model.yedek': 'chatgpt', 'oauth.chatgpt': '{"access":"a"}' });
  assert.equal(st.get().llm.provider, 'chatgpt');
  assert.equal(st.get().oauth.chatgpt, '{"access":"a"}');
  assert.equal(st.view().oauth.chatgpt.set, true);
  assert.equal(typeof st.view().oauth.chatgpt.hint, 'string');
  assert.equal(kullanimResponses(null), null);
});

test('ChatGPT: yarım kalan cevap (response.incomplete) işaretlenir, tamamlanan işaretlenmez', async () => {
  const s = await sahteSunucu({
    '/responses': (r, n) => ({ sse: n === 1
      ? [{ type: 'response.output_text.delta', delta: 'Yarım kal' }, { type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' }, usage: { input_tokens: 10, output_tokens: 3 } } }]
      : [{ type: 'response.output_text.delta', delta: 'Tamam.' }, { type: 'response.completed', response: { usage: { input_tokens: 10, output_tokens: 2 } } }] }),
  });
  bellekDepo({ access: erisim(), refresh: 'rt', expires: Date.now() + 3600e3, accountId: 'acc-1' });
  try {
    const p = new ChatGPTProvider({ api: s.base, auth: s.base });
    const a = await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] });
    assert.equal(a.yarim, 'max_output_tokens');
    assert.equal(a.kullanim.cikti, 3);
    const b = await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] });
    assert.equal(b.yarim, undefined);
  } finally { await s.kapat(); chatgptDeposu(null); }
});
