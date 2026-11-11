// Yerel arayuz ve API (sadece 127.0.0.1).
// Guvenlik: Host basligi yalnizca yerel adres olabilir (DNS yeniden baglama saldirisina karsi);
// POST isteklerinde ozel baslik zorunlu (baska bir site tarayicidan istek atamasin).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { identity } from '../core/identity.js';
import { log } from '../core/log.js';
import { focusText } from '../senses/rhythm.js';
import { mindGraph } from '../mind/graph.js';
import { saveImages, resolveImage, MIME } from './attachments.js';
import { lookView, lookState, setPrefs, wear, dislike, currentOutfit, outfitText } from '../look/index.js';
import { calendarItems, dayRange } from '../senses/calendar.js';
import { validateWard, permissions } from '../ward/schema.js';
import { resolveWard, runWardAction } from '../ward/index.js';
import * as autostart from '../core/autostart.js';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));
const WARDROBE = fileURLToPath(new URL('../look/wardrobe.js', import.meta.url));
const THREE_JS = fileURLToPath(new URL('../../node_modules/three/build/three.module.js', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };

export function startWeb({ port = 7900, host = '127.0.0.1', app }) {
  const { bus, gate, mind, settings, status } = app;
  const clients = new Set();
  bus.on('ui', (p) => { const s = `data: ${JSON.stringify(p)}\n\n`; for (const c of clients) c.write(s); });
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);

  const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const readBody = (req) => new Promise((resolve) => {
    let b = '';
    // Gorsel eklenebildigi icin 40 MB (4 gorsel x 8 MB, base64 ile buyur); sadece yerel adresten
    req.on('data', (c) => { b += c; if (b.length > 40e6) req.destroy(); });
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
      agenda: store.recentAgenda(),
      musings: store.recentMusings(40),
      odak: focusText(store.get('odak', null), store.now()),
      museMinutes: app.settings.get().museMinutes,
      tilsim: lookState(store).tilsim,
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
    'GET /api/gorunum': () => lookView(app.store),
    'GET /api/zihin': () => mindGraph(app.store),
    // Sahibi: cinsiyet, her sabah kendisi secsin mi, elle giydir
    'POST /api/gorunum': async ({ cinsiyet, otomatik, tilsim, giy, begenmedim } = {}) => {
      const oncekiTilsim = lookState(app.store).tilsim;
      setPrefs(app.store, { cinsiyet, otomatik, tilsim });
      if (Array.isArray(begenmedim)) dislike(app.store, begenmedim);
      // Kendi zevki var: sahibi giydirince ya da tilsimini degistirince ne dusundugunu kendisi soyler
      const degisen = [];
      if (giy) {
        const once = outfitText(currentOutfit(app.store));
        const yeni = outfitText(wear(app.store, giy, { kim: 'sahip', neden: 'Sahibin seçti.' }));
        if (yeni !== once) degisen.push(`kıyafetin: önceki ${once}; şimdi ${yeni}`);
      }
      const yeniTilsim = lookState(app.store).tilsim;
      if (tilsim && yeniTilsim !== oncekiTilsim) degisen.push(`tılsımının (göğsündeki ışığın) rengi: önceki ${oncekiTilsim}; şimdi ${yeniTilsim}`);
      if (degisen.length) {
        bus.publish({ source: 'gorunum', kind: 'sahip_giydirdi', text: `Sahibin görünümünü değiştirdi — ${degisen.join(' | ')}. Kendi zevkine göre ne düşünüyorsun? Kısa ve dürüstçe söyle (sahibine_soyle): beğendiysen beğendiğini, beğenmediysen "bunu beğenmedim" gibi nedenini de söyleyerek; istersen bir şeyi değiştirmeyi önerebilirsin. Sahibinin seçimini kendi başına geri alma. Zevkinle ilgili kalıcı bir şey fark ettiysen hatirla ile konu "görünüm" olarak kaydet.` });
      }
      gate.services.look?.changed();
      return lookView(app.store);
    },
    'POST /api/perms': async ({ tool, mode }) => ({ ok: true, perms: (gate.setPerm(tool, mode), gate.permList()) }),
    'POST /api/say': async ({ text, gorseller }) => {
      const ekler = saveImages(app.dataDir, gorseller);
      if ((!text || !String(text).trim()) && !ekler.length) throw Object.assign(new Error('boş'), { code: 400 });
      mind.hear(String(text || '').trim().slice(0, 8000) || '(görsel)', 'web', { ekler });
      return { ok: true, ekler };
    },
    'POST /api/ekran': async (b) => ({ ok: gate.services.screen?.deliver(b) || false }),
    'POST /api/muse': async () => { const r = await app.mind.museNow(); return { ok: true, text: r?.text || '' }; },
    'POST /api/sus': async ({ on }) => { gate.setMuted(Boolean(on)); bus.ui({ type: 'state', sus: Boolean(on) }); return { ok: true, sus: gate.muted }; },
    'POST /api/telegram/claim': async ({ id }) => {
      if (id == null) throw Object.assign(new Error('Onaylanan sohbet belirtilmedi'), { code: 400 });
      return { ok: Boolean(app.telegram?.approveClaim(id)) };
    },
    'POST /api/email/check': async () => app.email.check(),
    'POST /api/calendar/sync': async () => app.calendar.sync(),
    // Takvim: verilen aralik (ms) ya da gun_sonra/gun; karti ve Takvim ekranini besler
    'GET /api/takvim': ({ from, to, gun_sonra, gun } = {}) => {
      const r = from && to ? { from: Number(from), to: Number(to) } : dayRange(app.store.now(), Number(gun_sonra) || 0, Number(gun) || 1);
      if (!Number.isFinite(r.from) || !Number.isFinite(r.to) || r.to <= r.from || r.to - r.from > 62 * 86400e3) throw new Error('Geçersiz aralık');
      const cal = app.store.get('takvim', null);
      return { ...r, items: calendarItems(app.store, r.from, r.to), google: Boolean(app.calendar?.ready), esitleme: cal?.at || null };
    },
    // ---------- wards (bkz. docs/WARD.md): tarif dogrulanir, veri ve eylem sunucuda cozulur ----------
    'GET /api/wards': () => ({
      // Kaydedilmemis (gecici) ward'lar da listelenir: sohbette kurulup kaydedilmeyenler kaybolmasin
      wards: app.store.listWards({ kayitli: false }).map((w) => {
        let izin = null;
        try { izin = permissions(validateWard(w.tarif)).metin; } catch { izin = 'tarif geçersiz'; }
        return { id: w.id, ad: w.ad, aciklama: w.tarif?.aciklama || null, kaynak: w.kaynak, kayitli: w.kayitli, updated: w.updated, izin };
      }),
    }),
    'GET /api/ward': ({ id } = {}) => {
      const w = app.store.getWard(id);
      if (!w) throw new Error('Ward bulunamadı');
      const spec = validateWard(w.tarif); // kayitli tarif de her acilista yeniden dogrulanir
      return { id: w.id, ad: w.ad, kayitli: w.kayitli, kaynak: w.kaynak, tarif: spec, izin: permissions(spec), veri: resolveWard(app.store, spec) };
    },
    'POST /api/ward/kaydet': ({ id, kayitli = true } = {}) => {
      if (!app.store.updateWard(id, { kayitli: Boolean(kayitli) })) throw new Error('Ward bulunamadı');
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/ward/adlandir': ({ id, ad } = {}) => {
      const w = app.store.getWard(id);
      if (!w) throw new Error('Ward bulunamadı');
      const spec = validateWard({ ...w.tarif, ad: String(ad || '').trim() });
      app.store.updateWard(w.id, { ad: spec.ad, tarif: spec });
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/ward/sil': ({ id } = {}) => {
      if (!app.store.deleteWard(id)) throw new Error('Ward bulunamadı');
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/ward/eylem': async ({ id, blok, eylem, oge, form } = {}) => {
      const w = app.store.getWard(id);
      if (!w) throw new Error('Ward bulunamadı');
      const out = await runWardAction({ store: app.store, gate, ward: w, istek: { blok, eylem, oge, form } });
      bus.ui({ type: 'refresh' });
      return { ok: out.ok, text: out.text };
    },
    // Paylasim: yalnizca tarif gider, veri gitmez
    'GET /api/ward/disa': ({ id } = {}) => {
      const w = app.store.getWard(id);
      if (!w) throw new Error('Ward bulunamadı');
      return { tarif: validateWard(w.tarif) };
    },
    'POST /api/ward/onizle': ({ tarif } = {}) => {
      const spec = validateWard(tarif);
      return { tarif: spec, izin: permissions(spec) };
    },
    'POST /api/ward/ice': ({ tarif } = {}) => {
      const spec = validateWard(tarif);
      const id = app.store.addWard({ ad: spec.ad, tarif: spec, kaynak: 'paylasilan', kayitli: true });
      bus.ui({ type: 'refresh' });
      return { ok: true, id };
    },
    'POST /api/gundem/durum': async ({ id, durum } = {}) => {
      if (!['acik', 'bitti', 'iptal'].includes(durum)) throw new Error('Durum: acik | bitti | iptal');
      if (!app.store.updateAgenda(Number(id), { status: durum })) throw new Error('Gündem kalemi bulunamadı');
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/gundem': async ({ baslik, zaman, not } = {}) => {
      const due = zaman ? Number(new Date(zaman)) : null;
      if (zaman && !Number.isFinite(due)) throw new Error('Zaman anlaşılamadı');
      const id = app.store.addAgenda({ title: String(baslik || ''), due, note: not ? String(not).slice(0, 500) : null });
      bus.ui({ type: 'refresh' });
      return { ok: true, id };
    },
    'GET /api/whatsapp/chats': () => app.whatsappChats(),
    'POST /api/whatsapp/block': (b) => app.whatsappBlock({ id: String(b?.id || ''), name: String(b?.name || ''), on: Boolean(b?.on) }),
    'POST /api/whatsapp/logout': async () => { await app.whatsappLogout(); return { ok: true }; },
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
      if (route) return json(res, 200, await route(req.method === 'POST' ? await readBody(req) : Object.fromEntries(url.searchParams)));

      let m;
      if (req.method === 'POST' && (m = p.match(/^\/api\/action\/(\d+)$/))) {
        const { karar } = await readBody(req);
        const out = await gate.decide(Number(m[1]), ['evet', 'yap'].includes(karar) ? karar : 'hayir');
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok: true, text: out });
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/memory\/(\d+)\/forget$/))) {
        const ok = app.store.forget(Number(m[1]));
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok });
      }

      // Gardirop cizimi sunucu, pet ve arayuz icin ortak: tek kaynak src/look/wardrobe.js
      // Zihin kuresi icin Three.js: projenin bagimliligindan (cevrimdisi da calisir)
      if (req.method === 'GET' && p === '/vendor/three.module.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'max-age=86400', 'X-Content-Type-Options': 'nosniff' });
        return fs.createReadStream(THREE_JS).pipe(res);
      }
      // Sohbete eklenen gorseller: sadece data/gelen/sohbet altindan
      if (req.method === 'GET' && p === '/api/ek') {
        const f = resolveImage(app.dataDir, url.searchParams.get('yol'));
        if (!f) return json(res, 404, { error: 'yok' });
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()], 'Cache-Control': 'max-age=86400', 'X-Content-Type-Options': 'nosniff' });
        return fs.createReadStream(f).pipe(res);
      }
      if (req.method === 'GET' && p === '/wardrobe.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        return fs.createReadStream(WARDROBE).pipe(res);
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
