// Yerel arayuz ve API (sadece 127.0.0.1).
// Guvenlik: Host basligi yalnizca yerel adres olabilir (DNS yeniden baglama saldirisina karsi);
// POST isteklerinde ozel baslik zorunlu (baska bir site tarayicidan istek atamasin).
import http from 'node:http';
import { pipeline } from 'node:stream';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { identity, isBorn, nameByOwner, renameByOwner } from '../core/identity.js';
import { log } from '../core/log.js';
import { focusText } from '../senses/rhythm.js';
import { mindGraph } from '../mind/graph.js';
import { saveImages, resolveImage, MIME } from './attachments.js';
import { lookView, lookState, setPrefs, wear, dislike, currentOutfit, outfitText } from '../look/index.js';
import { calendarItems, dayRange } from '../senses/calendar.js';
import { validateWard, permissions } from '../ward/schema.js';
import { resolveWard, runWardAction } from '../ward/index.js';
import * as autostart from '../core/autostart.js';
import { publicDefaults } from '../core/settings.js';
import { sifrele } from '../core/sifreli.js';
import { vitality } from '../memory/index.js';
import { ayar } from '../core/ayar.js';
import { politika } from '../senses/gorunmezlik.js';
import * as beklenti from '../mind/beklenti.js';
import * as iliski from '../memory/iliski.js';
import * as beceri from '../hands/beceri.js';
import * as bildirimKarnesi from '../mind/bildirim-karnesi.js';
import { elevenReady, elevenSpeech, countEleven } from './eleven.js';
import { insanCumlesi, icIs, kararBilgisi, kisaOzet } from '../hands/tools.js';
import { tekrarAdi } from '../core/zaman.js';
import { stopSpeaking, caliciAyarla } from '../hands/system.js';
import '../../public/ad-esle.js';
import { modelIndir } from './uyanma-model.js';
import * as mola from '../mind/mola.js';
import * as odak from '../mind/odak.js';
import { olc, ozet as olcumOzet, baglamOzet, gosterge } from '../core/olcum.js';
import { hesapBilgisi } from './ollama-hesap.js';
import * as sinirlar from '../core/sinirlar.js';
import { zamaniAyir } from '../core/dogal-zaman.js';
const sinirla = (v, alt, ust, yoksa) => { const n = Number(v); return v == null || v === '' || !Number.isFinite(n) ? yoksa : Math.min(ust, Math.max(alt, n)); };
import { kurulular as kodKurulular } from '../hands/kod.js';
import { yaziyaCevir, motor as yaziMotoru, WHISPER_KOK } from './yazi-motoru.js';
import * as whisper from './whisper.js';
import { katalogOku, kuruluMu, kurulumYamasi, kaldirmaYamasi, logoYolu } from '../hands/mcp-katalog.js';
import * as misafir from '../mind/misafir.js';

const SAGLAYICI_ADI = { ollama: 'Ollama', chatgpt: 'ChatGPT', copilot: 'Copilot', anthropic: 'Claude', openai: 'OpenAI', gemini: 'Gemini' };

// context.js ICERIDEN ile ayni: guvenilir ic kaynaklar
const IC_KAYNAK = new Set(['saat', 'ritim', 'kendim', 'gorunum', 'efe', 'sahip_mesaji']);
const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));
// Sahibine ozel arayuz dosyalari: git disi (ozel/). Varsa public'ten once bakilir; '/ad' -> ozel/ad.html
const OZEL = fileURLToPath(new URL('../../ozel/', import.meta.url));
const WARDROBE = fileURLToPath(new URL('../look/wardrobe.js', import.meta.url));
// Sesli uyanma modeli (Vosk Turkce kucuk, ~35 MB; git disinda): pet'in uyanma penceresi buradan yukler
const TARAYICI_TUS = new Set(['Enter', 'Backspace', 'Tab', 'Escape', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
const UYANMA_MODEL =fileURLToPath(new URL('../../.ses/vosk-tr.tar.gz', import.meta.url));
const THREE_JS = fileURLToPath(new URL('../../node_modules/three/build/three.module.js', import.meta.url));
// three r171+: three.module.js cekirdegi ayri dosyadan yukler (import ... from './three.core.js')
const THREE_CORE = fileURLToPath(new URL('../../node_modules/three/build/three.core.js', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };

// Govde okuma: Buffer'lar toplanir, sonda bir kez UTF-8 cozulur (cok baytli karakter parca sinirinda bozulmaz).
// Gecersiz JSON 400, sinir asimi 413 ile reddedilir.
export function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let n = 0;
    let bitti = false;
    req.on('data', (c) => {
      if (bitti) return;
      n += c.length;
      if (n > limit) { bitti = true; parts.length = 0; reject(Object.assign(new Error('İstek çok büyük'), { code: 413 })); return; }
      parts.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    });
    req.on('end', () => {
      if (bitti) return;
      const s = Buffer.concat(parts).toString('utf8');
      if (!s.trim()) return resolve({});
      try { resolve(JSON.parse(s) ?? {}); } catch { reject(Object.assign(new Error('Geçersiz JSON'), { code: 400 })); }
    });
    req.on('error', (e) => { if (!bitti) { bitti = true; reject(e); } });
  });
}

// Dosya sunumu: acilamazsa (yok/izin) baslik gitmeden 404/500; akis ortasinda hata olursa baglanti kesilir.
export function sendFile(res, file, headers) {
  const rs = fs.createReadStream(file);
  rs.once('open', () => {
    // Istemci dosya acilmadan baglantiyi kapattiysa (sayfa degisti) borulama ESZAMANLI hata atip surecin tamamini dusuruyordu
    if (res.destroyed || res.writableEnded) { rs.destroy(); return; }
    res.writeHead(200, headers);
    try { pipeline(rs, res, (err) => { if (err) res.destroy(); }); } catch { rs.destroy(); res.destroy(); }
  });
  rs.once('error', (e) => {
    if (res.destroyed || res.writableEnded) return;
    if (res.headersSent) return res.destroy();
    const code = e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 500;
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: code === 404 ? 'yok' : 'okunamadı' }));
  });
}

// Anilar arayuze canlilik (0..1) ve sonuyor (canlilik esigin altinda) ile gider; formul memory/index.js'teki vitality
export function anilarGorunum(rows, now = Date.now()) {
  const esik = ayar('hafiza.esikCanlilik');
  return rows.map((m) => { const v = vitality(m, now); return { ...m, canlilik: Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000, sonuyor: v < esik }; });
}

// Bilgisayarin anlik yuku (Senecharm sistem paneli): iki cagri arasindaki CPU farki, bellek, acik kalma suresi
let cpuOnce = null;
export function sistemDurumu() {
  const c = os.cpus().reduce((t, x) => { const top = Object.values(x.times).reduce((a, b) => a + b, 0); return { bos: t.bos + x.times.idle, top: t.top + top }; }, { bos: 0, top: 0 });
  const fark = cpuOnce ? { bos: c.bos - cpuOnce.bos, top: c.top - cpuOnce.top } : null;
  cpuOnce = c;
  const cpu = fark && fark.top > 0 ? Math.round((1 - fark.bos / fark.top) * 100) : null;
  const toplam = os.totalmem();
  return { cpu, bellek: Math.round(((toplam - os.freemem()) / toplam) * 100), bellekGb: Math.round(toplam / 1073741824), cekirdek: os.cpus().length, acik: Math.round(os.uptime()) };
}

export function startWeb({ port = 7900, host = '127.0.0.1', app, ozelDir = OZEL }) {
  const OZEL_KOK = path.resolve(ozelDir) + path.sep;
  const { bus, gate, mind, settings, status } = app;
  const clients = new Set();
  bus.on('ui', (p) => { const s = `data: ${JSON.stringify(p)}\n\n`; for (const c of clients) c.write(s); });
  // Calicilar: /api/stream?calici=1 ile baglanan pet. Hazir ses (WAV) yalniz onlara gider; pet "basladi"/"bitti"/"hata"
  // der (POST /api/ses/calici). 2 sn'de baslamazsa hata: cagiran PowerShell ile calar (hands/system.js).
  const calicilar = new Set();
  const calBekleyen = new Map();
  let calNo = 0;
  const caliciyaYaz = (p) => { const s = `data: ${JSON.stringify(p)}\n\n`; for (const c of calicilar) c.write(s); };
  const calici = {
    hazir: () => calicilar.size > 0,
    cal: (wav, { onBasla = null } = {}) => new Promise((resolve, reject) => {
      const id = ++calNo;
      const sureMs = Math.max(0, (wav.length - 44) / 48); // 24 kHz 16 bit mono: 48 bayt/ms
      const b = { resolve, reject, t: setTimeout(() => { calBekleyen.delete(id); reject(new Error('Çalıcı başlamadı')); }, 2000) };
      b.basladi = () => { try { onBasla?.(); } catch { /* */ } clearTimeout(b.t); b.t = setTimeout(() => { calBekleyen.delete(id); resolve(true); }, sureMs + 5000); };
      calBekleyen.set(id, b);
      caliciyaYaz({ type: 'ses-cal', id, wav: wav.toString('base64') });
    }),
    dur: () => {
      caliciyaYaz({ type: 'ses-dur' });
      for (const [id, b] of calBekleyen) { clearTimeout(b.t); calBekleyen.delete(id); b.resolve(false); }
    },
  };
  const oncekiCalici = caliciAyarla(calici);
  // Ayar kilidi kuruluysa bu uclar acik kilit anahtari (X-Seneschal-Kilit) ister
  const KILITLI = new Set(['POST /api/settings', 'POST /api/perms', 'POST /api/export', 'POST /api/reset', 'POST /api/yedekler/geri', 'POST /api/autostart',
    'POST /api/oauth/basla', 'POST /api/oauth/cikis', 'POST /api/guncelleme/kur', 'POST /api/whatsapp/logout', 'POST /api/telegram/claim', 'POST /api/misafir', 'POST /api/kimlik/ad']);
  const kilitAnahtari = (req) => String(req.headers['x-seneschal-kilit'] || '');
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);

  const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  // Gorsel tasiyan /api/say icin 40 MB (4 gorsel x 8 MB, base64 ile buyur); digerleri 1 MB. Sadece yerel adresten.
  // /api/ekran: pet 1600 px JPEG'i base64 gonderir (1 MB'i asar) -> 10 MB. /api/ses: en cok ~30 sn konusma -> 10 MB.
  const body = (req, p) => readBody(req, p === '/api/say' ? 40e6 : ['/api/ekran', '/api/ses'].includes(p) ? 10e6 : 1e6);

  // Eylem satirina insan cumlesi, ic is bayragi ve (onay bekleyense) yapisal karar bilgisi eklenir
  const eylemGorunum = (a) => ({
    ...a,
    insan: insanCumlesi(a.tool, a.args),
    ic: icIs(a.tool),
    ...(a.status === 'onay_bekliyor' ? { karar: kararBilgisi(a.tool, a.args) } : {}),
  });

  // "Bugun" seridi: bekleyen kararlar, son 24 saatin onemli gordukleri, yaklasan niyetler ve sus durumu
  const bugun = (store) => {
    const now = store.now();
    const kanalOf = (a) => (a.event_id ? store.event(a.event_id)?.source : null) || 'web';
    const kararlar = store.openActions().filter((a) => a.status === 'onay_bekliyor')
      .map((a) => ({ id: a.id, ...kararBilgisi(a.tool, a.args), kanal: kanalOf(a), ts: a.ts }));
    const gordukleri = store.recentEvents(80)
      .filter((e) => e.kind !== 'sahip_mesaji' && Number(e.salience) >= 6 && e.ts >= now - 86400e3 && e.ts <= now)
      .slice(0, 3).map((e) => ({ metin: kisaOzet(e.text, 90), ts: e.ts }));
    const niyetler = [
      ...store.openIntentions().map((i) => ({ ozet: i.ozet || kisaOzet(i.text), due: i.due })),
      ...store.openAgenda(15).filter((g) => g.due).map((g) => ({ ozet: g.ozet || kisaOzet(g.title), due: g.due })),
    ].sort((a, b) => a.due - b.due).slice(0, 3);
    // Arana biraktiklari (ne_zaman: 'mola'): gorunurluk; sahibi isterse hemen soyletir
    const arada = mola.bekleyenler(store).map((b) => ({ metin: kisaOzet(b.mesaj) || b.mesaj.slice(0, 120), son: b.son }));
    const o = odak.aktif(store);
    return { kararlar, gordukleri, niyetler, arada, odak: o ? { mod: o.mod, kalan: odak.kalanMetni(o, store.now()) } : null, sus: { acik: gate.muted, bitis: gate.susBitis?.() ?? null } };
  };

  // Sure dolunca arayuze haber ver (gate.muted zaten sure dolunca kendiliginden kalkar)
  let susZamanlayici = null;
  const susKur = (bitis) => {
    clearTimeout(susZamanlayici);
    susZamanlayici = null;
    if (!bitis) return;
    susZamanlayici = setTimeout(() => { if (!gate.muted) bus.ui({ type: 'state', sus: false }); }, Math.min(2 ** 31 - 1, Math.max(0, bitis - Date.now()) + 100));
    susZamanlayici.unref?.();
  };

  let whisperIndirme = null; // { suruyor, model, alinan, toplam, hata }
  const whisperDurum = () => ({ ...whisper.durum(WHISPER_KOK, app.settings.get().ses?.whisperModel || 'turbo'), indirme: whisperIndirme, modeller: Object.fromEntries(Object.entries(whisper.MODELLER).map(([k, m]) => [k, { ad: m.ad, mb: Math.round(m.boyut / 1e6) }])) });
  let indirme = null; // uyanma modeli indiriliyor mu: { suruyor, alinan, toplam, hata }
  // Kalibrasyon ("Adımı öğret"): sahibi adini birkac kez, sonra adsiz cumleler soyler; pet duyduklarini gonderir.
  // Yalniz bellekte; bitince ogrenilen bicimler ayara yazilir (ses.uyanmaBicim, ses.uyanmaYazi), ornekler atilir.
  let kal = null; // { asama: 'ad' | 'cumle', adlar: [{ vosk, yazi }], cumleler: [vosk], t }
  const KAL_SURE = 10 * 60 * 1000;
  const kalDurum = () => { if (kal && Date.now() - kal.t > KAL_SURE) kal = null; return kal ? { asama: kal.asama, adlar: kal.adlar, cumleler: kal.cumleler } : null; };
  // Kalibrasyon hangi adla ogrenildiyse yalniz o adda gecerli (ad sonradan degisebilir); eski kurulumlarda ad yazili degil
  const kalibreGecerli = (v) => !v.uyanmaAd || v.uyanmaAd === identity(app.store).ad;
  const uyanmaBicim = (v) => (kalibreGecerli(v) ? v.uyanmaBicim || [] : []);
  const uyanmaYazi = (v) => (kalibreGecerli(v) ? v.uyanmaYazi || [] : []);
  const uyanmaDurum = () => { const v = app.settings.get().ses || {}; return { acik: Boolean(v.uyanma), hazir: fs.existsSync(UYANMA_MODEL), ad: identity(app.store).ad || null, model: '/ses/vosk-tr.tar.gz', indirme, kalibre: kalDurum()?.asama || null, bicim: uyanmaBicim(v), ogrenilen: uyanmaBicim(v).length + uyanmaYazi(v).length }; };
  const sesYaziVar = () => (({ ses } = {}) => Boolean(ses?.yaziyaCevir && yaziMotoru(app.settings.get())))(app.settings.get());
  // Pet'in ihtiyaci olan kucuk durum (tam /api/state gercek veride ~150 KB; olculdu)
  const odakDurum = () => { const o = odak.aktif(app.store); return { aktif: o ? { mod: o.mod, bitis: o.bitis } : null, modlar: odak.modlar().map((m) => m.ad) }; };
  // Sahibine ozel sayfalar (ozel/*.html): pet menusunde tam ekran acilir. Ad = dosya adi, baslik = <title>
  const ozelSayfalar = () => {
    try {
      return fs.readdirSync(OZEL_KOK).filter((f) => f.endsWith('.html')).slice(0, 10).map((f) => {
        const t = fs.readFileSync(path.join(OZEL_KOK, f), 'utf8').match(/<title>([^<]{1,60})<\/title>/i)?.[1];
        return { ad: f.slice(0, -5), baslik: (t || f.slice(0, -5)).trim() };
      });
    } catch { return []; }
  };
  const petDurum = () => ({ dil: app.settings.get().genel?.dil === 'en' ? 'en' : 'tr', ozel: ozelSayfalar(), guncelleme: app.guncelleme?.durum().acik !== false, odak: odakDurum(), paylasimGizli: app.settings.get().gizlilik?.paylasimGizli !== false, sus: gate.muted, gorunmez: (() => { const o = app.ortam?.() || 'normal'; return { ortam: o, ...politika(o) }; })(), sesYazi: sesYaziVar(), uyanma: uyanmaDurum() });
  // Kendi sohbeti olan sahip arayuzleri (Senecharm): mesajlari panelin acik sohbetine degil kendi sohbetine gider
  const AYRI_SOHBET = new Set(['senecharm']);
  const ayriSohbet = (kanal) => (AYRI_SOHBET.has(kanal) ? app.store.channelSession(kanal).id : null);
  const state = (kanal) => {
    const store = app.store;
    return {
      version: app.version,
      kimlik: identity(store),
      sus: gate.muted,
      status,
      model: app.llm.name,
      dirs: app.watchedDirs(),
      oturum: (({ id, baslik, kanal } = {}) => ({ id: id ?? null, baslik: baslik || null, kanal: kanal || null }))(store.activeSession() || {}),
      messages: AYRI_SOHBET.has(kanal) ? ((o) => (o ? store.sessionMessages(o.id, 100) : []))(store.channelSession(kanal, { olustur: false })) : store.recentMessages(100),
      actions: store.recentActions(60).map(eylemGorunum),
      events: store.recentEvents(80),
      intentions: store.openIntentions().map((i) => ({ ...i, ozet: i.ozet || kisaOzet(i.text), tekrarAdi: tekrarAdi(i.tekrar) })),
      agenda: store.recentAgenda().map((g) => ({ ...g, ozet: g.ozet || kisaOzet(g.title) })),
      bugun: bugun(store),
      musings: store.recentMusings(40),
      odak: focusText(store.get('odak', null), store.now()),
      museMinutes: app.settings.get().museMinutes,
      tilsim: lookState(store).tilsim,
      ozet: store.get('ozet', ''),
      reflectAt: store.get('reflect_at', 0),
      memories: anilarGorunum(store.allMemories()),
      // Seneschal'in kendi kurdugu MCP sunuculari (mcp_kur): arayuzde isaretlenir
      mcpKendi: Object.keys(store.get('mcp_kendi', {}) || {}),
      // Baglanti katalogu (veri klasorundeki baglantilar/*.json): kart, kurulu mu, istenen anahtar adlari
      baglantilar: (() => { const { kartlar, hatalar } = katalogOku(app.dataDir); const m = app.settings.get().mcp; return { kartlar: kartlar.map((k) => ({ ...k, kurulu: kuruluMu(k, m) })), hatalar }; })(),
      sayilar: { beklenti: beklenti.bekleyenler(store, 500).length, iliski: iliski.sayi(store) },
      gorunmez: (() => { const o = app.ortam?.() || 'normal'; return { ortam: o, ...politika(o) }; })(),
      ulasma: (app.ulasma?.acik() || []).map((z) => ({ id: z.id, mesajId: z.mesajId, adim: z.adim, gecmis: z.gecmis })),
      // Konusma sunucuda yaziya cevrilebilir mi (panel mikrofonu buna gore kayit yapar)
      sesYazi: sesYaziVar(),
      // Kurulum ve arayuz: bu platformda olmayan ozellikleri gizlemek icin
      platform: { ad: process.platform, windows: process.platform === 'win32' },
      dil: app.settings.get().genel?.dil || 'tr',
      // Sesli uyanma: acik mi, model bu bilgisayarda mi, hangi ada uyanir (pet buna gore dinler)
      uyanma: uyanmaDurum(),
      senecharm: { acik: Boolean(mind.senecharmAcik?.()), bekleyen: store.db.prepare("SELECT COUNT(*) AS n FROM events WHERE status = 'yeni'").get().n },
      telegram: { configured: Boolean(app.telegram), owner: Boolean(app.telegram && store.get('telegram_owner')), claim: store.get('telegram_claim', null) },
      discord: { configured: Boolean(app.discord), owner: Boolean(store.get('discord_owner')) },
    };
  };

  // Dogum: karsilama ekrani Seneschal'in ilk konusmasini bu uc ile baslatir. Dogma mantigi aynidir
  // (MODE_BIRTH: ad = adimi_koy); ayri bir yol yok. Surerken ikinci cagri yeni tur acmaz.
  // Dogumu baslatan sahip mesaji sahibinin dilinde gider (yoksa model o dile cekilir); yarida kalani her iki dilde de tanir
  const DOGUM_METINLERI = { tr: 'Adın ne olmalı? Adını koyup kendini kısaca tanıttıktan sonra bana ilk sorunu sor.', en: 'What should your name be? Pick your name, introduce yourself briefly, then ask me your first question.' };
  // Cok uzun yapistirma kesilirse hem sahibi hem model bilir (eskiden 8000 karakterden sonrasi sessizce atiliyordu)
  const EN_UZUN_MESAJ = 24000;
  const uzunKes = (t) => (t.length <= EN_UZUN_MESAJ ? t : `${t.slice(0, EN_UZUN_MESAJ)}\n\n[${settings.get().genel?.dil === 'en' ? `Message too long: the last ${t.length - EN_UZUN_MESAJ} characters were cut` : `Mesaj çok uzun: son ${t.length - EN_UZUN_MESAJ} karakter kesildi`}]`);
  const dogumMetni = () => DOGUM_METINLERI[settings.get().genel?.dil] || DOGUM_METINLERI.tr;
  const dogumMu = (t) => Object.values(DOGUM_METINLERI).includes(t);
  let dogumTuru = null; // { store, p }
  // ad: sahibi adi kendisi koymak isterse (Efe'nin karari, 2026-11-23); verilmezse Seneschal kendi koyar
  const dogum = async ({ ad = null } = {}) => {
    const store = app.store;
    let k = identity(store);
    if (isBorn(store)) return { ok: true, dogdu: true, ad: k.ad, neden: k.neden || '' };
    if (ad != null && String(ad).trim()) {
      try { nameByOwner(store, ad); } catch (e) { throw Object.assign(new Error(e.message), { code: 400 }); }
      k = identity(store);
      const p = mind.hear(settings.get().genel?.dil === 'en' ? `I named you: ${k.ad}. Introduce yourself briefly, then ask me your first question.` : `Adını ben koydum: ${k.ad}. Kendini kısaca tanıttıktan sonra bana ilk sorunu sor.`, 'web').catch((e) => log.warn('Doğum:', e.message)).finally(() => { if (dogumTuru?.p === p) dogumTuru = null; });
      dogumTuru = { store, p };
      return { ok: true, dogdu: true, ad: k.ad, neden: '', koyan: 'sahibi' };
    }
    if (dogumTuru && dogumTuru.store === store) return { ok: true, dogdu: false, surer: true };
    // Model kesintisinde cevapsiz kalan dogum mesaji varsa yenisini yazma; modeli yoklayip eskisini surdur
    if (store.get('cevapsiz', []).some((m) => dogumMu(m.text))) { await app.checkModel(); return { ok: true, dogdu: false, surer: true }; }
    const p = mind.hear(dogumMetni(), 'web').catch((e) => log.warn('Doğum:', e.message)).finally(() => { if (dogumTuru?.p === p) dogumTuru = null; });
    dogumTuru = { store, p };
    return { ok: true, dogdu: false, surer: true };
  };

  const tarayici = () => { const t = app.gate.services.tarayici; if (!t) throw new Error('Tarayıcı bu kurulumda yok.'); return t; };
  const routes = {
    'POST /api/dogum': (b = {}) => dogum({ ad: b.ad ?? null }),
    // Sahibi adi sonradan degistirir (Ayarlar → Genel)
    'POST /api/kimlik/ad': ({ ad } = {}) => {
      if (!isBorn(app.store)) throw Object.assign(new Error('Henüz doğmadı.'), { code: 409 });
      let r;
      try { r = renameByOwner(app.store, ad); } catch (e) { throw Object.assign(new Error(e.message), { code: 400 }); }
      bus.ui({ type: 'refresh' });
      return { ok: true, ...r };
    },
    // Doğum durumu (karsilama ekrani bunu yoklar; yoklama yeni tur baslatmaz). hata: model cevap veremedi, mesaj bekliyor
    'GET /api/dogum': () => {
      const store = app.store;
      const k = identity(store);
      return { ok: true, dogdu: isBorn(store), ad: k.ad, neden: k.neden || '', surer: Boolean(dogumTuru && dogumTuru.store === store), hata: store.get('cevapsiz', []).some((m) => dogumMu(m.text)) };
    },
    'GET /api/state': ({ kanal } = {}) => state(kanal),
    'GET /api/pet': () => petDurum(),
    'GET /api/sistem': () => sistemDurumu(),
    'GET /api/health': () => ({ ok: true, version: app.version, uptime: Math.round((Date.now() - status.startedAt) / 1000), model: status.model, telegram: status.telegram }),
    'GET /api/settings': () => ({ settings: settings.view(), perms: gate.permList(), bildirimKarnesi: (({ iyi, gereksiz, kaynak }) => ({ iyi, gereksiz, kaynak }))(bildirimKarnesi.karne(app.store)), beceriler: Object.values(beceri.hepsi(app.store)).map(({ ad, aciklama, parametreler, betik, surum, kullanim, sonKullanim, ts }) => ({ ad, aciklama, parametreler, betik, surum, kullanim, sonKullanim, ts })), autostart: { supported: autostart.supported(), on: autostart.isEnabled() }, kilit: { var: app.kilit.var() }, guncelleme: app.guncelleme?.durum() || null, oauth: Object.fromEntries(Object.entries(app.oauth || {}).map(([p, g]) => [p, g.durum()])), defaults: publicDefaults() }),
    // Seneschal'in kendine yazdigi beceriyi sahibi siler (gorunurluk: Ayarlar > Guvenlik)
    'POST /api/beceri/sil': ({ ad } = {}) => ({ ok: beceri.sil(app.store, String(ad || '')) }),
    'POST /api/autostart': async ({ on }) => ({ ok: true, on: await autostart.setEnabled(Boolean(on)) }),
    'POST /api/settings': async (b) => { settings.update(b || {}); return { ok: true, settings: settings.view() }; },
    'POST /api/settings/test-model': async () => app.checkModel(),
    // Dogum ekrani: bu bilgisayarda kurulu kodlama araclari ve secili olan
    'GET /api/kod/araclar': () => ({ kurulu: (app.kodKurulular || kodKurulular)(), secili: settings.get().kod?.arac || '' }),
    // Abonelikle giris: cihaz kodu; sahibi tarayicida kendisi onaylar, sifre buraya hic gelmez
    'GET /api/oauth': () => Object.fromEntries(Object.entries(app.oauth || {}).map(([p, g]) => [p, g.durum()])),
    'POST /api/oauth/basla': async ({ p } = {}) => { const g = app.oauth?.[p]; if (!g) throw new Error('Bilinmeyen sağlayıcı'); return g.basla(); },
    'POST /api/oauth/vazgec': ({ p } = {}) => { const g = app.oauth?.[p]; if (!g) throw new Error('Bilinmeyen sağlayıcı'); return g.vazgec(); },
    'POST /api/oauth/cikis': ({ p } = {}) => { const g = app.oauth?.[p]; if (!g) throw new Error('Bilinmeyen sağlayıcı'); return g.cikis(); },
    // Guncelleme (core/guncelleme.js): durum, elle denetim, petin indirme bildirimi ve kurma
    'GET /api/guncelleme': () => app.guncelleme?.durum() || { durum: 'bilinmiyor' },
    'POST /api/guncelleme/denetle': () => app.guncelleme?.kontrol(),
    'POST /api/guncelleme/pet': (b = {}) => app.guncelleme?.petBildir(b),
    'POST /api/guncelleme/kur': () => {
      if (!app.guncelleme?.kurulabilir()) throw new Error('Kurulacak bir güncelleme hazır değil.');
      if (!calici.hazir()) throw new Error('Pet kapalı; güncellemeyi pet kurar. Peti açıp yeniden dene.');
      // Pet sunucunun kapanmasini bekler, sonra kurucuyu calistirir; kurulum bitince uygulama yeniden acilir
      bus.ui({ type: 'guncelleme-kur' });
      const z = setTimeout(() => app.kapan?.('güncelleme'), 1500);
      z.unref?.();
      return { ok: true };
    },
    'POST /api/channels/restart': async () => app.restartChannels(),
    // Liste filtreleri: eski kayitlari da bulmak icin sunucu aramasi (beyaz listeli, parametreli)
    'GET /api/ara': ({ tur, q, durum, kaynak, gun, limit } = {}) => ({ sonuc: app.store.search({ tur, q, durum, kaynak, gun, limit }) }),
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
    // Sohbet oturumlari (arayuz listesi); kalici hafiza oturumlara bolunmez
    'GET /api/oturumlar': ({ q, arsiv } = {}) => ({ aktif: app.store.activeSession()?.id ?? null, oturumlar: app.store.listSessions({ q: String(q || ''), arsiv: arsiv === '1' || arsiv === 1 || arsiv === true }) }),
    'POST /api/oturum/yeni': () => { const o = app.store.newSession(); bus.ui({ type: 'refresh' }); return { ok: true, id: o.id }; },
    'POST /api/oturum/sec': ({ id } = {}) => {
      const o = app.store.selectSession(id);
      if (!o) throw Object.assign(new Error('Oturum bulunamadı'), { code: 404 });
      bus.ui({ type: 'refresh' });
      return { ok: true, id: o.id };
    },
    'POST /api/oturum/ad': ({ id, baslik } = {}) => { const ok = app.store.renameSession(id, baslik); bus.ui({ type: 'refresh' }); return { ok }; },
    'POST /api/oturum/arsiv': ({ id, on } = {}) => { const ok = app.store.archiveSession(id, on !== false); bus.ui({ type: 'refresh' }); return { ok }; },
    'POST /api/oturum/proje': ({ id, proje } = {}) => { const ok = app.store.setSessionProject(id, proje, { kaynak: 'sahip' }); bus.ui({ type: 'refresh' }); return { ok, projeler: app.store.projects() }; },
    'POST /api/proje/ad': ({ eski, yeni } = {}) => { const n = app.store.renameProject(eski, yeni); bus.ui({ type: 'refresh' }); return { ok: n > 0, n }; },
    'POST /api/oturum/sabit': ({ id, on } = {}) => { const ok = app.store.pinSession(id, on !== false); bus.ui({ type: 'refresh' }); return { ok }; },
    'POST /api/oturum/sil': ({ id, onay } = {}) => {
      if (onay !== true) throw Object.assign(new Error('Silmek için onay gerekli'), { code: 400 });
      const ok = app.store.deleteSession(id);
      bus.ui({ type: 'refresh' });
      return { ok };
    },
    'POST /api/say': async ({ text, gorseller, kanal }) => {
      if (text && typeof text === 'object') throw Object.assign(new Error('metin bekleniyor'), { code: 400 });
      const ekler = saveImages(app.dataDir, gorseller);
      if ((!text || !String(text).trim()) && !ekler.length) throw Object.assign(new Error('boş'), { code: 400 });
      mind.hear(uzunKes(String(text || '').trim()) || '(görsel)', 'web', { ekler, oturum: ayriSohbet(kanal) });
      return { ok: true, ekler };
    },
    'POST /api/ekran': async (b) => ({ ok: gate.services.screen?.deliver(b) || false }),
    // Konusma (pet ya da panel mikrofonu): kayit ElevenLabs Scribe ile yaziya cevrilir. gonder: sahibin bilgisayarda
    // sesli soyledigi mesaj olur, cevabi hoparlorden gelir. Kayit diske yazilmaz; cevirmeden sonra atilir.
    // uyanma: kayit petin yerel "adini duydum" adayindan geldi. Yazi adla baslamiyorsa hicbir sey yapilmaz (atilir);
    // basliyorsa ad atilip kalan sesli mesaj olur. Yalniz ad soylendiyse { uyandi: true, text: '' }: pet dinlemeye gecer.
    'POST /api/ses': async ({ data, mime, gonder, uyanma, kanal } = {}) => {
      const v = settings.get();
      if (!yaziMotoru(v)) throw Object.assign(new Error('Sesi yazıya çevirmek için yerel çeviri (Ayarlar → Ses) ya da ElevenLabs anahtarı gerekli'), { code: 409 });
      if (!v.ses.yaziyaCevir) throw Object.assign(new Error('Yazıya çevirme kapalı (Ayarlar → Ses → Konuştuklarımı yazıya çevirsin)'), { code: 409 });
      const buf = Buffer.from(String(data || ''), 'base64');
      if (buf.length < 200) return { ok: true, text: '' };
      const ext = /ogg/.test(mime) ? 'ogg' : /mp4|m4a/.test(mime) ? 'm4a' : /wav/.test(mime) ? 'wav' : 'webm';
      const t0 = Date.now();
      const text = String((await yaziyaCevir({ settings, store: app.store, data: buf, name: `ses.${ext}` })) || '').trim().slice(0, 4000);
      olc('ses.yazi', Date.now() - t0);
      const olcum = { t0, yaziBitti: Date.now() };
      if (uyanma) {
        const ad = identity(app.store).ad;
        const d = ad && text ? globalThis.AdEsle.dogrula(text, ad, uyanmaYazi(v.ses)) : { ok: false, komut: '' };
        if (!d.ok) return { ok: true, uyandi: false, text: '' };
        // Petin "adini duydum"u Senecharm acikken onun sohbetine gider
        if (d.komut && gonder) mind.hear(d.komut, 'web', { sesli: true, olcum, oturum: ayriSohbet(kanal || (mind.senecharmAcik?.() ? 'senecharm' : null)) });
        return { ok: true, uyandi: true, text: d.komut };
      }
      if (text && gonder) mind.hear(text, 'web', { sesli: true, olcum, oturum: ayriSohbet(kanal) });
      return { ok: true, text };
    },
    // Sahibi konusmaya baslayinca calan ses susar (soz kesme)
    'POST /api/ses/dur': async () => { stopSpeaking(); return { ok: true }; },
    // Odak oturumu (pet menusu, Bugun seridi): { mod, dakika } baslatir, { bitir: true } bitirir
    'POST /api/odak': async ({ mod, dakika, bitir } = {}) => {
      if (bitir) odak.bitir(app.store); else odak.baslat(app.store, { mod, dakika });
      bus.ui({ type: 'refresh' });
      return { ok: true, ...odakDurum() };
    },
    // Arana biraktiklarini simdi soyle (Bugun seridi)
    'POST /api/mola/simdi': async () => {
      const al = mola.teslimAl(app.store, { mola: true });
      const b = mola.birlestir(al);
      if (b) await mind.say(b.mesaj, { urgency: 'normal', ...(b.olay ? { olay: b.olay } : {}) });
      bus.ui({ type: 'refresh' });
      return { ok: true, n: al.length };
    },
    // Olcumler (ms): asama basina medyan, p90, son (core/olcum.js)
    'GET /api/olcum': () => ({ ...olcumOzet(), baglam: baglamOzet() }),
    // Sag alt gosterge: baglam ve bugunku kullanim (ses karakteri ayda)
    // Son olcum saklanir: yeniden baslayinca ilk dusunceye kadar gosterge bos kalmasin
    'GET /api/gosterge': async () => {
      const g = gosterge();
      if (g.son) app.store.set('son_baglam', g.son); else g.son = app.store.get('son_baglam', null);
      // Ollama hesabi (anahtar varsa; 5 dk onbellek): son 24 saat ve kalan kredi
      const llm = app.settings.get().llm || {};
      const hesap = llm.provider === 'ollama' && llm.ollamaKey ? await hesapBilgisi(llm.ollamaKey).catch((e) => ({ hata: e.message })) : null;
      // Plan sinirlari (5 saatlik / haftalik): saglayicinin bildirdigi; yeniden baslayinca son bilinen gosterilir
      if (hesap?.bakiye) sinirlar.kaydet('Ollama', sinirlar.ollamaSatirlari(hesap.bakiye));
      let plan = sinirlar.hepsi();
      if (plan.length) app.store.set('plan_sinirlari', plan); else plan = app.store.get('plan_sinirlari', []) || [];
      const saglayici = SAGLAYICI_ADI[llm.provider] || llm.provider || null;
      return { ...g, ses: app.store.get('eleven_kullanim', null), hesap, saglayici, sinirlar: plan };
    },
    'POST /api/ses/calici': async ({ id, durum } = {}) => {
      const b = calBekleyen.get(Number(id));
      if (!b) return { ok: false };
      if (durum === 'basladi') b.basladi();
      else { clearTimeout(b.t); calBekleyen.delete(Number(id)); if (durum === 'bitti') b.resolve(true); else b.reject(new Error('Çalıcı çalamadı')); }
      return { ok: true };
    },
    // Yerel yaziya cevirme (whisper.cpp): durum ve indirme (sahibinin istegi; resmi kaynak, SHA-256 dogrulamali)
    'GET /api/whisper': () => whisperDurum(),
    'GET /api/tarayici': async () => (await app.gate.services.tarayici?.durum?.()) || { acik: false, url: '', baslik: '', aktif: null, sekmeler: [] },
    // Sahibi yan pencereden bir sekmeyi kapatir
    // Sahibin yan penceredeki dokunuslari (tiklama, yazma, tus, kaydirma, adres, geri, yenile)
    'POST /api/tarayici/tikla': async ({ sekme, x, y } = {}) => { await tarayici().sahipTikla(sekme, x, y); return { ok: true }; },
    'POST /api/tarayici/yaz': async ({ sekme, metin } = {}) => { await tarayici().sahipYaz(sekme, metin); return { ok: true }; },
    'POST /api/tarayici/tus': async ({ sekme, tus } = {}) => { if (!TARAYICI_TUS.has(tus)) throw new Error('Bu tuş gönderilmez.'); await tarayici().sahipTus(sekme, tus); return { ok: true }; },
    'POST /api/tarayici/kaydir': async ({ sekme, dy } = {}) => { await tarayici().sahipKaydir(sekme, dy); return { ok: true }; },
    'POST /api/tarayici/git': async ({ sekme, url, yeni } = {}) => { await tarayici().sahipGit(sekme, url, { yeni: yeni === true }); return { ok: true }; },
    'POST /api/tarayici/geri': async ({ sekme } = {}) => { await tarayici().sahipGeri(sekme); return { ok: true }; },
    'POST /api/tarayici/yenile': async ({ sekme } = {}) => { await tarayici().sahipYenile(sekme); return { ok: true }; },
    'POST /api/tarayici/sekme-kapat': async ({ sekme } = {}) => ({ ok: Boolean(await app.gate.services.tarayici?.sekmeKapat?.(sekme)) }),
    'POST /api/whisper/indir': async ({ model } = {}) => {
      if (!whisper.MODELLER[model]) throw Object.assign(new Error('Bilinmeyen model'), { code: 400 });
      if (whisperIndirme?.suruyor) return { ok: true, suruyor: true };
      whisperIndirme = { suruyor: true, model, alinan: 0, toplam: 0, hata: null };
      let son = 0;
      whisper.indir({ kok: WHISPER_KOK, model, ilerleme: (alinan, toplam) => { whisperIndirme = { ...whisperIndirme, alinan, toplam }; if (Date.now() - son > 1500) { son = Date.now(); bus.ui({ type: 'refresh' }); } } })
        .then(() => { whisperIndirme = null; settings.update({ ses: { whisperModel: model } }); log.info(`Yerel yazıya çevirme hazır (${model})`); })
        .catch((e) => { whisperIndirme = { suruyor: false, model, alinan: 0, toplam: 0, hata: e.message }; log.warn('Yerel yazıya çevirme:', e.message); })
        .finally(() => bus.ui({ type: 'refresh' }));
      return { ok: true, suruyor: true };
    },
    // Uyanma modelini indir (sahibinin tiklamasi; ~35 MB, resmi kaynak). Arka planda; ilerleme state.uyanma.indirme
    'POST /api/uyanma/indir': async () => {
      if (indirme?.suruyor) return { ok: true, suruyor: true };
      indirme = { suruyor: true, alinan: 0, toplam: 0, hata: null };
      let son = 0;
      modelIndir({ hedef: UYANMA_MODEL, ilerleme: (alinan, toplam) => { indirme = { ...indirme, alinan, toplam }; if (Date.now() - son > 1500) { son = Date.now(); bus.ui({ type: 'refresh' }); } } })
        .then(() => { indirme = null; log.info('Uyanma modeli indi'); })
        .catch((e) => { indirme = { suruyor: false, alinan: 0, toplam: 0, hata: e.message }; log.warn('Uyanma modeli:', e.message); })
        .finally(() => bus.ui({ type: 'refresh' }));
      return { ok: true, suruyor: true };
    },
    // Adımı öğret: { islem: 'basla' | 'cumle' | 'bitir' | 'vazgec' }. Durum GET ile izlenir (panel kisa aralikla sorar)
    'GET /api/uyanma/kalibre': () => ({ ok: true, durum: kalDurum(), ogrenilen: uyanmaDurum().ogrenilen }),
    'POST /api/uyanma/kalibre': async ({ islem } = {}) => {
      if (islem === 'basla') {
        kal = { asama: 'ad', adlar: [], cumleler: [], t: Date.now() };
      } else if (islem === 'cumle' && kal) { kal.asama = 'cumle'; kal.t = Date.now(); }
      else if (islem === 'bitir' && kal) {
        const ad = identity(app.store).ad || '';
        const { bicim, yazi } = globalThis.AdEsle.kalibreSonuc(kal, ad);
        settings.update({ ses: { uyanmaBicim: bicim, uyanmaYazi: yazi, uyanmaAd: ad } });
        log.info(`Uyanma kalibrasyonu: ${kal.adlar.length} ad, ${kal.cumleler.length} cümle; ${bicim.length + yazi.length} biçim`);
        kal = null;
        bus.ui({ type: 'refresh' });
        return { ok: true, bicim, yazi };
      } else if (islem === 'vazgec') kal = null;
      else throw Object.assign(new Error('Geçersiz işlem'), { code: 400 });
      bus.ui({ type: 'refresh' });
      return { ok: true, durum: kalDurum() };
    },
    // Petin uyanma penceresi kalibrasyonda duydugunu gonderir: { vosk, data? } (ad asamasinda ses de: yaziya cevrilir)
    'POST /api/uyanma/kalibre/ornek': async ({ vosk, data } = {}) => {
      const k = kalDurum() && kal;
      if (!k) return { ok: false };
      const metin = String(vosk || '').slice(0, 200);
      if (!metin.trim()) return { ok: true };
      k.t = Date.now();
      if (k.asama === 'cumle') { if (k.cumleler.length < 20) k.cumleler.push(metin); return { ok: true }; }
      if (k.adlar.length >= 20) return { ok: true };
      const ornek = { vosk: metin, yazi: '' };
      k.adlar.push(ornek);
      const buf = Buffer.from(String(data || ''), 'base64');
      if (buf.length >= 200 && yaziMotoru(settings.get())) {
        try { ornek.yazi = String((await yaziyaCevir({ settings, store: app.store, data: buf, name: 'ses.wav' })) || '').trim().slice(0, 200); } catch (e) { log.warn('Kalibrasyon yazısı:', e.message); }
      }
      return { ok: true };
    },
    'POST /api/muse': async () => { const r = await app.mind.museNow(); return { ok: true, text: r?.text || '' }; },
    // Sus: on (eski) ya da dakika. dakika:null ya da on:false kapatir; dakika yok/0 suresiz; dakika>0 o kadar susar ve kendiliginden acilir
    'POST /api/sus': async ({ on, dakika } = {}) => {
      let bitis = null;
      if (dakika === null || on === false) {
        gate.setMuted(false);
      } else {
        const d = dakika === undefined ? 0 : Number(dakika);
        if (!Number.isFinite(d) || d < 0 || d > 60 * 24 * 30) throw Object.assign(new Error('Dakika geçersiz'), { code: 400 });
        gate.setMuted(true);
        if (d > 0) { bitis = app.store.now() + Math.round(d * 60e3); gate.setSusBitis(bitis); }
      }
      susKur(bitis);
      bus.ui({ type: 'state', sus: gate.muted });
      return { ok: true, sus: gate.muted, bitis };
    },
    // Sohbet mesajini sahibinin acik istegiyle kalici hafizaya yazar
    'POST /api/hatirla': async ({ mesajId } = {}) => {
      const m = app.store.db.prepare("SELECT id, role, text FROM messages WHERE id = ? AND role IN ('sahip', 'seneschal')").get(Number(mesajId));
      if (!m) throw Object.assign(new Error('Mesaj bulunamadı'), { code: 404 });
      const text = String(m.text || '').trim().slice(0, 1000);
      if (!text) throw Object.assign(new Error('Mesaj boş'), { code: 400 });
      const r = app.store.rememberDetay({ kind: 'gercek', subject: 'sohbet', text, core: true, kaynak: 'sahip_acik' });
      bus.ui({ type: 'refresh' });
      return { ok: true, id: r.id };
    },
    // Calisan sahip turunu durdurur (mind.durdur); durdurulacak bir sey yoksa durdu:false
    // Senecharm modu: acik (kalp atisi) / kapali. Acikken arka plan bekler (mind.senecharm)
    'POST /api/senecharm': async ({ acik } = {}) => {
      const a = typeof mind.senecharm === 'function' ? mind.senecharm(acik === true) : false;
      return { ok: true, acik: a, bekleyen: app.store.db.prepare("SELECT COUNT(*) AS n FROM events WHERE status = 'yeni'").get().n };
    },
    'POST /api/durdur': async () => {
      if (typeof mind.durdur !== 'function') return { ok: false, neden: 'desteklenmiyor' };
      return { ok: true, durdu: Boolean(mind.durdur()) };
    },
    'POST /api/telegram/claim': async ({ id }) => {
      if (id == null) throw Object.assign(new Error('Onaylanan sohbet belirtilmedi'), { code: 400 });
      return { ok: Boolean(app.telegram?.approveClaim(id)) };
    },
    'POST /api/email/check': async () => app.email.check(),
    'POST /api/calendar/sync': async () => app.calendar.sync(),
    // Takvim: verilen aralik (ms) ya da gun_sonra/gun; karti ve Takvim ekranini besler
    'GET /api/takvim': ({ from, to, gun_sonra, gun } = {}) => {
      const r = from && to ? { from: Number(from), to: Number(to) } : dayRange(app.store.now(), Math.trunc(sinirla(gun_sonra, -36500, 36500, 0)), Math.trunc(sinirla(gun, 1, 62, 1)));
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
    // Beklentiler: bekleyenler ve son 30 gunde kapananlar (sahibi gorur, iptal eder, "geldi" der)
    'GET /api/beklentiler': () => {
      const st = app.store;
      const kapanan = beklenti.hepsi(st).filter((b) => b.durum !== 'bekliyor' && b.updated >= st.now() - 30 * 864e5).sort((a, b) => b.updated - a.updated).slice(0, 60);
      return { bekleyen: beklenti.bekleyenler(st, 100), kapanan, now: st.now() };
    },
    'POST /api/beklenti/durum': async ({ id, durum } = {}) => {
      if (!['bekliyor', 'geldi', 'iptal'].includes(durum)) throw new Error('Durum: bekliyor | geldi | iptal');
      if (!beklenti.guncelle(app.store, Number(id), { durum })) throw new Error('Beklenti bulunamadı');
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    // Iliskiler: kim kimdir. Sahibi bakar, duzeltir, siler, birlestirir, bilgi ekler.
    'GET /api/iliskiler': () => ({ varliklar: iliski.liste(app.store), foto: iliski.fotolar(app.store), now: app.store.now() }),
    'POST /api/iliski/foto': async ({ id, veri } = {}) => {
      iliski.fotoYaz(app.store, Number(id), veri || null);
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/iliski/halka': async ({ id, halka } = {}) => {
      iliski.halkaYaz(app.store, Number(id), halka ?? null);
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/iliski/sil': async ({ tur, id, deger } = {}) => {
      if (!iliski.sil(app.store, { tur: String(tur || ''), id: Number(id), deger: deger == null ? null : String(deger) })) throw new Error('Bulunamadı');
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/iliski/birlestir': async ({ kalan, katilan } = {}) => {
      const v = iliski.birlestir(app.store, Number(kalan), Number(katilan));
      bus.ui({ type: 'refresh' });
      return { ok: true, id: v.id };
    },
    'POST /api/iliski/bilgi': async ({ id, bilgi } = {}) => {
      if (!iliski.getir(app.store, Number(id))) throw new Error('Varlık bulunamadı');
      const b = iliski.bilgiEkle(app.store, Number(id), String(bilgi || ''), 'sahip');
      if (!b) throw new Error('Bilgi boş');
      bus.ui({ type: 'refresh' });
      return { ok: true, id: b };
    },
    'POST /api/gundem/durum': async ({ id, durum } = {}) => {
      if (!['acik', 'bitti', 'iptal'].includes(durum)) throw new Error('Durum: acik | bitti | iptal');
      if (!app.store.updateAgenda(Number(id), { status: durum })) throw new Error('Gündem kalemi bulunamadı');
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/hatirlatma/sil': ({ id } = {}) => {
      if (!app.store.db.prepare('SELECT id FROM intentions WHERE id = ? AND done = 0').get(Number(id))) throw new Error('Hatırlatma bulunamadı');
      app.store.finishIntention(Number(id));
      bus.ui({ type: 'refresh' });
      return { ok: true };
    },
    'POST /api/gundem': async ({ baslik, zaman, not } = {}) => {
      let due = zaman ? Number(new Date(zaman)) : null;
      if (zaman && !Number.isFinite(due)) throw new Error('Zaman anlaşılamadı');
      let title = String(baslik || '');
      if (due == null) ({ baslik: title, due } = zamaniAyir(title, app.store.now())); // "yarın 15:00 dişçi"
      if (title.trim() && due == null) throw Object.assign(new Error('Ne zaman? Tarihi seç ya da başlığa yaz: yarın 15:00 dişçi'), { code: 400 });
      const id = app.store.addAgenda({ title, due, note: not ? String(not).slice(0, 500) : null, ayri: true });
      bus.ui({ type: 'refresh' });
      return { ok: true, id, baslik: title, due };
    },
    'GET /api/whatsapp/chats': () => app.whatsappChats(),
    'POST /api/arama/dene': async () => app.aramaDene(),
    // Katalogdan baglanti kur/kaldir: yalniz sahibinin eli (zihin katalogdan kendi kurmaz)
    'POST /api/baglanti/kur': ({ id, degerler } = {}) => {
      const kart = katalogOku(app.dataDir).kartlar.find((k) => k.id === String(id || ''));
      if (!kart) throw new Error('Böyle bir bağlantı kartı yok');
      app.settings.update(kurulumYamasi(kart, degerler && typeof degerler === 'object' ? degerler : {}, app.settings.get().mcp));
      return { ok: true };
    },
    'POST /api/baglanti/kaldir': ({ id } = {}) => {
      const kart = katalogOku(app.dataDir).kartlar.find((k) => k.id === String(id || ''));
      if (!kart) throw new Error('Böyle bir bağlantı kartı yok');
      app.settings.update(kaldirmaYamasi(kart, app.settings.get().mcp));
      return { ok: true };
    },
    'POST /api/mesaj/tepki': ({ id, tepki } = {}) => { const r = app.mesajTepki(Number(id), String(tepki || '')); return { ok: true, tepki: r.tepki }; },
    'POST /api/ulasma/gordum': ({ id } = {}) => { const n = app.ulasma?.gordum(id ?? null, 'panel') || 0; bus.ui({ type: 'refresh' }); return { ok: true, kapanan: n }; },
    'GET /api/ulasma': () => ({ zincirler: app.ulasma?.hepsi() || [] }),
    'GET /api/kapi': () => app.kapiRapor?.() || { kisi: 0, bugun: 0, hafta: 0, ay: 0, kaynaklar: {} },
    'POST /api/whatsapp/block': (b) => app.whatsappBlock({ id: String(b?.id || ''), name: String(b?.name || ''), on: Boolean(b?.on) }),
    // Misafirler (mind/misafir.js): liste, sohbet, seviye/engel (seviyeyi yalniz sahibi verir; kilitliyse kilit ister)
    'GET /api/misafirler': () => ({ acik: Boolean(settings.get().misafir?.acik), misafirler: Object.entries(misafir.liste(app.store)).map(([anahtar, m]) => ({ anahtar, ad: m.ad, kullanici: m.kullanici, kanal: m.kanal, seviye: m.seviye, engel: m.engel, son: m.son, sohbet: misafir.sohbet(app.store, anahtar).slice(-20) })).sort((a, b) => b.son - a.son) }),
    'POST /api/misafir': ({ anahtar, seviye, engel } = {}) => {
      const k = String(anahtar || '');
      if (!misafir.liste(app.store)[k]) throw Object.assign(new Error('Böyle bir misafir yok'), { code: 404 });
      if (seviye != null) misafir.seviyeVer(app.store, k, String(seviye));
      if (engel != null) misafir.engelle(app.store, k, Boolean(engel));
      return { ok: true };
    },
    'POST /api/whatsapp/logout': async () => { await app.whatsappLogout(); return { ok: true }; },
    'POST /api/pulse': async () => { app.pulse(); return { ok: true }; },
    'POST /api/reflect': async () => { const r = await mind.reflectNow(); return { ok: true, ozet: r.ozet, used: r.used }; },
    'POST /api/event': async ({ source = 'dis', kind = 'olay', text, data = null }) => {
      // Genel algi girisi: herhangi bir yerel kaynak (telefondan iletilen bildirimler, betikler) olay atabilir
      if (!text || typeof text === 'object' || !String(text).trim()) throw Object.assign(new Error('text gerekli'), { code: 400 });
      // Ic kaynak adlari (saat, kendim, efe...) ve sahip_mesaji disaridan taklit edilemez: 'dis:' oneki ile dis kaynak olur
      let kaynak = String(source).trim().slice(0, 40) || 'dis';
      if (IC_KAYNAK.has(kaynak.toLowerCase())) kaynak = `dis:${kaynak}`.slice(0, 40);
      let tur = String(kind).slice(0, 40);
      if (tur.trim().toLowerCase() === 'sahip_mesaji') tur = 'olay';
      const ev = bus.publish({ source: kaynak, kind: tur, text: String(text).slice(0, 4000), data, urgent: true });
      // Kapida atildiysa (sahibinin okunmasini istemedigi biri) olay yok; gonderen bunu ayirt edemez
      return { ok: true, id: ev?.id ?? null };
    },
    'GET /api/kilit': async (_q, req) => app.kilit.durum(kilitAnahtari(req)),
    'POST /api/kilit/ac': async ({ sifre }) => app.kilit.ac(sifre),
    // Ilk kurulumda serbest; kilit varken degistirmek eski sifreyi ister (kur icinde denetlenir)
    'POST /api/kilit/kur': async ({ sifre, eski }) => app.kilit.kur(sifre, eski),
    'POST /api/kilit/kaldir': async ({ sifre }) => { app.kilit.kaldir(sifre); return { ok: true }; },
    'POST /api/kilit/kilitle': async (_b, req) => { app.kilit.kilitle(kilitAnahtari(req)); return { ok: true }; },
    // kalici: yedek alinmaz, eski yedekler de silinir; ayri onay metni ister (SIL)
    'GET /api/yedekler': async () => ({ yedekler: app.yedekler() }),
    'POST /api/yedekler/geri': async ({ id }) => ({ ok: true, onceki: Boolean(app.geriYukle(String(id || ''))) }),
    'POST /api/reset': async ({ onay, kalici = false }) => {
      if (onay !== (kalici ? 'SIL' : 'SIFIRLA')) throw Object.assign(new Error('Onay metni eksik'), { code: 400 });
      return { ok: true, yedek: app.reset({ kalici: Boolean(kalici) }) };
    },
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    try {
      if (!allowedHosts.has(String(req.headers.host || '').toLowerCase())) return json(res, 403, { error: 'yerel olmayan adres' });
      if (req.method === 'POST' && req.headers['x-seneschal'] !== '1') return json(res, 403, { error: 'başlık eksik' });
      if (KILITLI.has(`${req.method} ${p}`) && !app.kilit.gecerli(kilitAnahtari(req))) return json(res, 423, { error: 'Ayar kilidi kapalı', kilit: true });

      if (req.method === 'GET' && p === '/api/stream') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': merhaba\n\n');
        clients.add(res);
        if (url.searchParams.get('calici') === '1') { calicilar.add(res); req.on('close', () => calicilar.delete(res)); }
        const ping = setInterval(() => res.write(': .\n\n'), 25000);
        req.on('close', () => { clearInterval(ping); clients.delete(res); });
        return;
      }
      // Butun veri disari: POST + ozel baslik + sahibinin yazdigi onay metni (GET baglantisi yok: tek tikla ya da baska sayfadan inmez)
      if (req.method === 'POST' && p === '/api/export') {
        const { onay, sifre } = await body(req, p);
        // Sifre verilirse dosya sifreli paket olarak iner (scripts/coz.js ile acilir)
        const veri = sifre ? sifrele(app.exportData({ onay }), sifre) : app.exportData({ onay });
        const ad = identity(app.store).ad || 'seneschal';
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${encodeURIComponent(ad)}-${new Date().toISOString().slice(0, 10)}.json"`, 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify(veri, null, 2));
      }
      // Yan pencere: kendi tarayicisinin anlik goruntusu (tarayici kapaliysa 204; tarayiciyi acmaz)
      if (req.method === 'GET' && p === '/api/tarayici/goruntu') {
        const img = await app.gate.services.tarayici?.anlik?.(url.searchParams.get('sekme') || null);
        if (!img) { res.writeHead(204, { 'Cache-Control': 'no-store' }); return res.end(); }
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(Buffer.from(img));
      }
      if (req.method === 'GET' && p === '/api/oturum/disa') {
        const id = Number(url.searchParams.get('id'));
        const md = app.store.exportSession(id);
        if (md == null) return json(res, 404, { error: 'Oturum bulunamadı' });
        res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Content-Disposition': `attachment; filename="sohbet-${id}.md"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(md);
      }
      // Seslendirme: ElevenLabs'tan mp3. POST + ozel baslik sart (baska site krediyi harcatamasin)
      if (req.method === 'POST' && p === '/api/tts') {
        const v = settings.get().voice;
        if (!elevenReady(v)) return json(res, 409, { error: 'ElevenLabs ayarlı değil' });
        const { text } = await body(req, p);
        const audio = await elevenSpeech({ key: v.elevenKey, voiceId: v.elevenVoice, model: v.elevenModel, text: String(text || ''), onUsage: (n) => countEleven(app.store, n) });
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(audio);
      }
      const route = routes[`${req.method} ${p}`];
      if (route) return json(res, 200, await route(req.method === 'POST' ? await body(req, p) : Object.fromEntries(url.searchParams), req));

      let m;
      if (req.method === 'POST' && (m = p.match(/^\/api\/action\/(\d+)$/))) {
        const { karar } = await body(req, p);
        // Sure, "sus" ve yetki kapida (gate.karar -> onayDenetle) denetlenir
        const r = await gate.karar(Number(m[1]), ['evet', 'yap'].includes(karar) ? karar : 'hayir');
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok: r.ok, durum: r.durum, text: r.metin });
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/memory\/(\d+)\/duzelt$/))) {
        const { metin } = await body(req, p);
        const t = String(metin ?? '').trim().slice(0, 2000);
        if (!t) throw Object.assign(new Error('Metin boş'), { code: 400 });
        if (!app.store.db.prepare('SELECT 1 FROM memories WHERE id = ?').get(Number(m[1]))) throw Object.assign(new Error('Anı bulunamadı'), { code: 404 });
        app.store.updateMemory(Number(m[1]), t);
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/memory\/(\d+)\/forget$/))) {
        const ok = app.store.forget(Number(m[1]));
        if (ok) app.gate?.services?.unutuldu?.();
        bus.ui({ type: 'refresh' });
        return json(res, 200, { ok });
      }

      // Gardirop cizimi sunucu, pet ve arayuz icin ortak: tek kaynak src/look/wardrobe.js
      // Zihin kuresi icin Three.js: projenin bagimliligindan (cevrimdisi da calisir)
      // Uyanma modeli: petin uyanma penceresindeki worker cekiyor (kokeni yok: "null"); dosya gizli degil
      if (req.method === 'GET' && p === '/ses/vosk-tr.tar.gz') {
        if (!fs.existsSync(UYANMA_MODEL)) return json(res, 404, { error: 'Uyanma modeli yok' });
        return sendFile(res, UYANMA_MODEL, { 'Content-Type': 'application/gzip', 'Cache-Control': 'max-age=86400', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' });
      }
      if (req.method === 'GET' && (p === '/vendor/three.module.js' || p === '/vendor/three.core.js')) {
        const dosya = p.endsWith('core.js') ? THREE_CORE : THREE_JS;
        if (!fs.existsSync(dosya)) return json(res, 404, { error: 'yok' });
        return sendFile(res, dosya, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      }
      // Baglanti kartinin logosu: yalniz baglantilar/ klasorunden; SVG betik calistiramasin diye kati CSP
      if (req.method === 'GET' && p === '/api/baglanti/logo') {
        const kart = katalogOku(app.dataDir).kartlar.find((k) => k.id === url.searchParams.get('id'));
        const f = logoYolu(app.dataDir, kart);
        if (!f) return json(res, 404, { error: 'yok' });
        const tur = { '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(f).toLowerCase()];
        return sendFile(res, f, { 'Content-Type': tur, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
      }
      // Sohbete eklenen gorseller: sadece data/gelen/sohbet altindan
      if (req.method === 'GET' && p === '/api/ek') {
        const f = resolveImage(app.dataDir, url.searchParams.get('yol'));
        if (!f) return json(res, 404, { error: 'yok' });
        return sendFile(res, f, { 'Content-Type': MIME[path.extname(f).toLowerCase()], 'Cache-Control': 'max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      }
      if (req.method === 'GET' && p === '/wardrobe.js') {
        return sendFile(res, WARDROBE, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      }

      if (req.method === 'GET' && !p.startsWith('/api/')) {
        const goreli = path.normalize(p).replace(/^([/\\])+/, '');
        if (p !== '/') {
          const o = path.join(OZEL_KOK, path.extname(goreli) ? goreli : `${goreli}.html`);
          if (o.startsWith(OZEL_KOK) && fs.existsSync(o) && fs.statSync(o).isFile()) return sendFile(res, o, { 'Content-Type': TYPES[path.extname(o)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        }
        const f = path.join(PUBLIC, p === '/' ? 'index.html' : goreli);
        if (!f.startsWith(PUBLIC) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return json(res, 404, { error: 'yok' });
        return sendFile(res, f, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      }
      json(res, 404, { error: 'yok' });
    } catch (e) {
      if (typeof e.code !== 'number') log.warn('API', req.method, p, e.message);
      json(res, typeof e.code === 'number' ? e.code : 400, { error: e.message });
    }
  });
  // Kapanista acik SSE akislarini bitir (yoksa server.close() hic donmez)
  server.on('close', () => { clearTimeout(susZamanlayici); const simdiki = caliciAyarla(oncekiCalici); if (simdiki !== calici) caliciAyarla(simdiki); calici.dur(); });
  server.endStreams = () => { for (const c of clients) { try { c.end(); } catch { /* kopmus */ } } clients.clear(); };
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
