// Yerel arayuz ve API (sadece 127.0.0.1).
// Guvenlik: Host basligi yalnizca yerel adres olabilir (DNS yeniden baglama saldirisina karsi);
// POST isteklerinde ozel baslik zorunlu (baska bir site tarayicidan istek atamasin).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { identity } from '../core/identity.js';
import { log } from '../core/log.js';
import * as autostart from '../core/autostart.js';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };

export function startWeb({ port = 7900, host = '127.0.0.1', app }) {
  const { bus, gate, mind, settings, status } = app;
  const clients = new Set();
  bus.on('ui', (p) => { const s = `data: ${JSON.stringify(p)}\n\n`; for (const c of clients) c.write(s); });
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);

  const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const readBody = (req) => new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } });
  });

  const state = () => {
    const store = app.store;
    return {
      version: app.version,
      kimlik: identity(store),
      sus: gate.muted,
      status,
      model: app.llm.name,
      dirs: app.watchedDirs(),
      messages: store.recentMessages(100),
      actions: store.recentActions(60),
      events: store.recentEvents(80),
      intentions: store.openIntentions(),
      ozet: store.get('ozet', ''),
      reflectAt: store.get('reflect_at', 0),
      memories: store.allMemories(),
      telegram: { configured: Boolean(app.telegram), owner: Boolean(store.get('telegram_owner')), claim: store.get('telegram_claim', null) },
    };
  };

  const routes = {
    'GET /api/state': () => state(),
    'GET /api/health': () => ({ ok: true, version: app.version, uptime: Math.round((Date.now() - status.startedAt) / 1000), model: status.model, telegram: status.telegram }),
    'GET /api/settings': () => ({ settings: settings.view(), perms: gate.permList(), autostart: { supported: autostart.supported(), on: autostart.isEnabled() } }),
    'POST /api/autostart': async ({ on }) => ({ ok: true, on: await autostart.setEnabled(Boolean(on)) }),
    'POST /api/settings': async (b) => { settings.update(b || {}); return { ok: true, settings: settings.view() }; },
    'POST /api/settings/test-model': async () => app.checkModel(),
    'POST /api/perms': async ({ tool, mode }) => ({ ok: true, perms: (gate.setPerm(tool, mode), gate.permList()) }),
    'POST /api/say': async ({ text }) => {
      if (!text || !String(text).trim()) throw Object.assign(new Error('boş'), { code: 400 });
      mind.hear(String(text).slice(0, 8000), 'web');
      return { ok: true };
    },
    'POST /api/sus': async ({ on }) => { gate.setMuted(Boolean(on)); bus.ui({ type: 'state', sus: Boolean(on) }); return { ok: true, sus: gate.muted }; },
    'POST /api/telegram/claim': async ({ id }) => {
      if (id == null) throw Object.assign(new Error('Onaylanan sohbet belirtilmedi'), { code: 400 });
      return { ok: Boolean(app.telegram?.approveClaim(id)) };
    },
    'POST /api/email/check': async () => app.email.check(),
    'POST /api/pulse': async () => { app.pulse(); return { ok: true }; },
    'POST /api/reflect': async () => { const r = await mind.reflectNow(); return { ok: true, ozet: r.ozet, used: r.used }; },
    'POST /api/event': async ({ source = 'dis', kind = 'olay', text, data = null }) => {
      // Genel algi girisi: herhangi bir yerel kaynak (telefondan iletilen bildirimler, betikler) olay atabilir
      if (!text) throw Object.assign(new Error('text gerekli'), { code: 400 });
      const ev = bus.publish({ source: String(source).slice(0, 40), kind: String(kind).slice(0, 40), text: String(text).slice(0, 4000), data, urgent: true });
      return { ok: true, id: ev.id };
    },
    'POST /api/reset': async ({ onay }) => {
      if (onay !== 'SIFIRLA') throw Object.assign(new Error('Onay metni eksik'), { code: 400 });
      return { ok: true, yedek: app.reset() };
    },
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    try {
      if (!allowedHosts.has(String(req.headers.host || '').toLowerCase())) return json(res, 403, { error: 'yerel olmayan adres' });
      if (req.method === 'POST' && req.headers['x-seneschal'] !== '1') return json(res, 403, { error: 'başlık eksik' });

      if (req.method === 'GET' && p === '/api/stream') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': merhaba\n\n');
        clients.add(res);
        const ping = setInterval(() => res.write(': .\n\n'), 25000);
        req.on('close', () => { clearInterval(ping); clients.delete(res); });
        return;
      }
      if (req.method === 'GET' && p === '/api/export') {
        const ad = identity(app.store).ad || 'seneschal';
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${encodeURIComponent(ad)}-${new Date().toISOString().slice(0, 10)}.json"`, 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify(app.exportData(), null, 2));
      }
      const route = routes[`${req.method} ${p}`];
      if (route) return json(res, 200, await route(req.method === 'POST' ? await readBody(req) : {}));

      let m;
      if (req.method === 'POST' && (m = p.match(/^\/api\/action\/(\d+)$/))) {
        const { karar } = await readBody(req);
        const out = await gate.decide(Number(m[1]), ['evet', 'yap', 'dogru'].includes(karar) ? karar : 'hayir');
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok: true, text: out });
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/feedback\/(\d+)$/))) {
        // Tepkiyi zihne sahibinin sozu olarak ver: dersi kendisi cikarsin
        const { tepki, not } = await readBody(req);
        const a = app.store.action(Number(m[1]));
        if (!a) return json(res, 404, { error: 'yok' });
        app.store.updateAction(a.id, { feedback: tepki === 'olumlu' ? 'olumlu' : 'olumsuz' });
        mind.hear(`[#${a.id} numaralı eylemine (${a.tool}) ${tepki === 'olumlu' ? '👍 iyi yapmışsın' : '👎 bunu yapmamalıydın'}${not ? `: ${not}` : ''}]`, 'web');
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/memory\/(\d+)\/forget$/))) {
        const ok = app.store.forget(Number(m[1]));
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok });
      }

      if (req.method === 'GET' && !p.startsWith('/api/')) {
        const f = path.join(PUBLIC, p === '/' ? 'index.html' : path.normalize(p).replace(/^([/\\])+/, ''));
        if (!f.startsWith(PUBLIC) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return json(res, 404, { error: 'yok' });
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        return fs.createReadStream(f).pipe(res);
      }
      json(res, 404, { error: 'yok' });
    } catch (e) {
      if (typeof e.code !== 'number') log.warn('API', req.method, p, e.message);
      json(res, typeof e.code === 'number' ? e.code : 400, { error: e.message });
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
