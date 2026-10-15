// Yerel arayuz (sadece 127.0.0.1): konusma, Seneschal'in ne gordugu/ne dusundugu/ne yaptigi, onaylar, "sus".
// POST isteklerinde ozel bir baslik zorunlu: baska bir web sitesi tarayicidan bu adrese istek atamasin.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { identity } from '../core/identity.js';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

export function startWeb({ port = 7900, host = '127.0.0.1', store, bus, mind, gate, telegram, info = {} }) {
  const clients = new Set();
  bus.on('ui', (p) => { const s = `data: ${JSON.stringify(p)}\n\n`; for (const c of clients) c.write(s); });

  const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const readBody = (req) => new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } });
  });

  const state = () => ({
    kimlik: identity(store),
    sus: gate.muted,
    model: info.model,
    dirs: info.dirs,
    messages: store.recentMessages(80),
    actions: store.recentActions(40),
    events: store.recentEvents(60),
    intentions: store.openIntentions(),
    memories: store.allMemories(),
    telegram: { configured: Boolean(telegram), owner: Boolean(store.get('telegram_owner')), claim: store.get('telegram_claim', null) },
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    try {
      if (req.method === 'POST' && req.headers['x-seneschal'] !== '1') return json(res, 403, { error: 'başlık eksik' });

      if (req.method === 'GET' && p === '/api/state') return json(res, 200, state());
      if (req.method === 'GET' && p === '/api/stream') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': merhaba\n\n');
        clients.add(res);
        const ping = setInterval(() => res.write(': .\n\n'), 25000);
        req.on('close', () => { clearInterval(ping); clients.delete(res); });
        return;
      }
      if (req.method === 'POST' && p === '/api/say') {
        const { text } = await readBody(req);
        if (!text || !String(text).trim()) return json(res, 400, { error: 'boş' });
        mind.hear(String(text).slice(0, 8000), 'web');
        return json(res, 202, { ok: true });
      }
      let m;
      if (req.method === 'POST' && (m = p.match(/^\/api\/action\/(\d+)$/))) {
        const { karar } = await readBody(req);
        const out = await gate.decide(Number(m[1]), karar === 'evet' ? 'evet' : 'hayir');
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok: true, text: out });
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/feedback\/(\d+)$/))) {
        // Tepkiyi zihne sahibinin sozu olarak ver: dersi kendisi cikarsin
        const { tepki, not } = await readBody(req);
        const a = store.action(Number(m[1]));
        if (!a) return json(res, 404, { error: 'yok' });
        store.updateAction(a.id, { feedback: tepki === 'olumlu' ? 'olumlu' : 'olumsuz' });
        mind.hear(`[#${a.id} numaralı eylemine (${a.tool}) ${tepki === 'olumlu' ? '👍 iyi yapmışsın' : '👎 bunu yapmamalıydın'}${not ? `: ${not}` : ''}]`, 'web');
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && p === '/api/sus') {
        const { on } = await readBody(req);
        gate.setMuted(Boolean(on));
        bus.ui({ type: 'state', sus: Boolean(on) });
        return json(res, 200, { ok: true, sus: gate.muted });
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/memory\/(\d+)\/forget$/))) {
        return json(res, 200, { ok: store.forget(Number(m[1])) });
      }
      if (req.method === 'POST' && p === '/api/telegram/claim') {
        return json(res, 200, { ok: Boolean(telegram?.approveClaim()) });
      }
      // Genel algi girisi: herhangi bir yerel kaynak (telefondan iletilen bildirimler, betikler) olay atabilir
      if (req.method === 'POST' && p === '/api/event') {
        const { source = 'dis', kind = 'olay', text, data = null } = await readBody(req);
        if (!text) return json(res, 400, { error: 'text gerekli' });
        const ev = bus.publish({ source: String(source).slice(0, 40), kind: String(kind).slice(0, 40), text: String(text).slice(0, 4000), data, urgent: true });
        return json(res, 202, { ok: true, id: ev.id });
      }
      if (req.method === 'POST' && p === '/api/pulse') {
        info.pulse?.();
        return json(res, 200, { ok: true });
      }

      if (req.method === 'GET') {
        const f = path.join(PUBLIC, p === '/' ? 'index.html' : path.normalize(p).replace(/^([/\\])+/, ''));
        if (!f.startsWith(PUBLIC) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return json(res, 404, { error: 'yok' });
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        return fs.createReadStream(f).pipe(res);
      }
      json(res, 404, { error: 'yok' });
    } catch (e) {
      json(res, 500, { error: e.message });
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
