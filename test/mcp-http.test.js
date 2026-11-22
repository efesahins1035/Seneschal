// MCP uzak sunucu (Streamable HTTP): JSON ve SSE cevaplari, oturum kimligi, baslik olarak anahtar, adres kurali.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { McpHttpSunucu, Mcp, basliklar, uzakAdresUygun, kurulumSatiri } from '../src/hands/mcp.js';

const gelen = [];
const server = http.createServer((req, res) => {
  let b = '';
  req.on('data', (d) => { b += d; });
  req.on('end', () => {
    if (req.method === 'DELETE') { gelen.push({ method: 'DELETE', sid: req.headers['mcp-session-id'] }); res.writeHead(200); return res.end(); }
    const m = JSON.parse(b);
    gelen.push({ method: m.method, auth: req.headers.authorization, sid: req.headers['mcp-session-id'], surum: req.headers['mcp-protocol-version'], accept: req.headers.accept });
    if (req.url === '/yetkisiz') { res.writeHead(401); return res.end(); }
    if (m.method === 'initialize') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Mcp-Session-Id': 'oturum-1' });
      return res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'uzak' }, capabilities: { tools: {} } } }));
    }
    if (!m.id) { res.writeHead(202); return res.end(); }
    if (m.method === 'tools/list') {
      // SSE: once alakasiz bir bildirim, sonra cevap
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/message', params: { level: 'info' } })}\n\n`);
      res.write(`data: ${JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'issue_list', annotations: { readOnlyHint: true } }] } })}\n\n`);
      return res.end();
    }
    if (m.method === 'tools/call') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: `açık issue: 3 (${m.params.arguments.depo})` }] } }));
    }
    res.writeHead(400); res.end();
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${server.address().port}/mcp`;
after(() => server.close());

test('uzak MCP: bağlanır (JSON + SSE), oturum ve sürüm başlığı sonraki isteklere gider, anahtar Bearer olur', async () => {
  gelen.length = 0;
  const s = new McpHttpSunucu({ ad: 'gh', komut: URL_, env: { BEARER: 'ghp_x' } });
  assert.deepEqual(await s.baslat(), { ok: true, hata: null });
  assert.equal(s.bilgi.name, 'uzak');
  assert.equal(s.saltOkunur('issue_list'), true);
  assert.equal(await s.cagir('issue_list', { depo: 'seneschal' }), 'açık issue: 3 (seneschal)');
  assert.deepEqual(gelen.map((g) => g.method), ['initialize', 'notifications/initialized', 'tools/list', 'tools/call']);
  assert.ok(gelen.every((g) => g.auth === 'Bearer ghp_x'));
  assert.equal(gelen[0].sid, undefined);
  assert.ok(gelen.slice(1).every((g) => g.sid === 'oturum-1' && g.surum === '2025-06-18'));
  assert.match(gelen[0].accept, /text\/event-stream/);
  s.durdur();
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(gelen.at(-1), { method: 'DELETE', sid: 'oturum-1' });
});

test('uzak MCP: yetkisizse anlaşılır hata; yönetici adrese göre doğru aktarımı seçer', async () => {
  const y = new McpHttpSunucu({ ad: 'gh', komut: URL_.replace('/mcp', '/yetkisiz') });
  const d = await y.baslat();
  assert.equal(d.ok, false);
  assert.match(d.hata, /yetki yok \(HTTP 401\).*Anahtarlar/);
  const mcp = new Mcp({ surum: 't' });
  const durum = await mcp.kur([{ ad: 'uzak', komut: URL_, argumanlar: [], env: {} }]);
  assert.deepEqual(durum, [{ ad: 'uzak', ok: true, hata: null, arac: 1 }]);
  mcp.durdur();
});

test('uzak MCP: adres kuralı (https ya da yerel http) ve başlık çevirisi', () => {
  assert.equal(uzakAdresUygun('https://api.githubcopilot.com/mcp/'), true);
  assert.equal(uzakAdresUygun('http://127.0.0.1:3000/mcp'), true);
  assert.equal(uzakAdresUygun('http://ornek.com/mcp'), false);
  assert.deepEqual(basliklar({ BEARER: 'a', X_Api_Key: 'b' }), { Authorization: 'Bearer a', 'X-Api-Key': 'b' });
  assert.equal(kurulumSatiri({ ad: 'github', komut: 'https://api.githubcopilot.com/mcp/' }).satir, 'github: https://api.githubcopilot.com/mcp/');
  assert.throws(() => kurulumSatiri({ ad: 'x', komut: 'http://kotu.com/mcp' }), /https/);
});

test('MCP yöneticisi: yeni sunucu eklenince değişmeyen çalışan sunucu yeniden başlamaz', async () => {
  const mcp = new Mcp({ surum: 't' });
  await mcp.kur([{ ad: 'a', komut: URL_, argumanlar: [], env: {} }]);
  const ilk = mcp.sunucu('a');
  await mcp.kur([{ ad: 'a', komut: URL_, argumanlar: [], env: {} }, { ad: 'b', komut: URL_, argumanlar: [], env: {} }]);
  assert.equal(mcp.sunucu('a'), ilk, 'aynı nesne');
  assert.equal(mcp.sunucu('b').durum.ok, true);
  await mcp.kur([{ ad: 'a', komut: URL_, argumanlar: [], env: { BEARER: 'yeni' } }]);
  assert.notEqual(mcp.sunucu('a'), ilk, 'anahtar değişince yeniden bağlanır');
  assert.equal(mcp.sunucu('b'), null, 'silinen durur');
  mcp.durdur();
});
