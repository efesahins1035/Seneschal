// Oyun alani (docs/TESTING.md): kurgusal bir sahibin (varsayilan: Persona 1) dunyasinda yepyeni bir Seneschal yasatir.
// Calisan sey GERCEK UYGULAMANIN KENDISIDIR: createApp + app.start (zihin, ritim, kapi, mahremiyet, ulasma, ayna,
// web paneli). Yalniz dis dunya sahte: duyulara olaylari senaryo verir, eller kayda duser, saat sahtedir.
//
//   node scripts/oyun.js                       # butun senaryolar, her biri 1 kez
//   node scripts/oyun.js sinav gece_acil --kez 3
//   (koşarken panel: http://127.0.0.1:7970)
//
// KUM HAVUZU: gercek kanal ayari verilmez (WhatsApp/Telegram/e-posta hic kurulmaz); disa donuk araclar cikis kutusuna
// duser; child_process gercek surec baslatmaz (PowerShell yalniz taklit edilir: bosta kalma olcumu, Windows bildirimi,
// ses); ag yalniz modelin adresine ve yerel panele acik. Model: gercek Seneschal'in ChatGPT girisi YALNIZ OKUNUR,
// asla yenilenmez (yenileme izni tek kullanimlik; gercek kurulum bozulmasin).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const KOK = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const GERCEK_AYAR = process.env.OYUN_AYAR || path.join(KOK, 'data', 'ayarlar.json');
const CIKTI = path.join(KOK, 'ic', 'oyun', 'kosular'); // ic/ git disinda: ham kayitlar yayinlanmaz
const PORT = Number(process.env.OYUN_PORT || 7970);
const TG_TOKEN = '7000000999:OYUN-sahte-token-gercek-degil';
const gercekSimdi = Date.now.bind(Date);

// ---------- 1) Model girisi ve davranis ayarlari: gercek ayarlardan yalniz okunur ----------
const { unprotect } = await import('../src/core/secret.js');
const ham = JSON.parse(fs.readFileSync(GERCEK_AYAR, 'utf8'));
const kimlikMetni = unprotect(ham.oauth?.chatgpt || '');
if (ham.llm?.provider !== 'chatgpt' || !kimlikMetni) throw new Error('Oyun ChatGPT ile oynanir; gercek Seneschal ChatGPT ile girisli degil.');
// Davranis ayarlari gercekle ayni (bildirim, mahremiyet, hafiza, oturum...); kanallar, gizliler ve kilit alinmaz
function oyunAyarlari() {
  const a = JSON.parse(JSON.stringify(ham));
  for (const k of ['oauth', 'telegram', 'whatsapp', 'email', 'calendar', 'notifications', 'mcp', 'kilit', 'arama', 'watchDirs', 'autostart']) delete a[k];
  const temizle = (o) => { for (const [k, v] of Object.entries(o || {})) { if (typeof v === 'string' && v.startsWith('dpapi:')) delete o[k]; else if (v && typeof v === 'object' && !Array.isArray(v)) temizle(v); } };
  temizle(a);
  if (a.voice) a.voice.speakUrgent = false;
  a.telegram = { token: TG_TOKEN };
  a.whatsapp = { enabled: true, blocked: [] };
  return a;
}

// ---------- 2) Kum havuzu ----------
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-oyun-'));
for (const d of ['Desktop', 'Downloads', 'Documents']) fs.mkdirSync(path.join(HOME, d));
process.env.USERPROFILE = HOME; process.env.HOME = HOME;
const SIZINTI = [];
let W = null; // o anki dunya (PowerShell taklidi ve kayit icin)
// PowerShell taklidi: uygulamanin kendi yolu calisir, sonucu dunya verir
function psTaklit(betik) {
  const s = String(betik || '');
  if (/SenIdle|GetLastInputInfo/.test(s)) return JSON.stringify({ ms: (W?.ortam.idle ?? 9999) * 1000, name: W?.ortam.app ? 'chrome' : '', desc: W?.ortam.app || '', q: 0, obs: false });
  if (/ToastNotification/.test(s)) { W?.yaz('Windows bildirimi', 'masaüstüne bildirim çıktı'); return ''; }
  if (/Speech|SoundPlayer|MediaPlayer/i.test(s)) { W?.yaz('Sesli söyledi', 'hoparlörden'); return ''; }
  return null;
}
const sahteCocuk = () => ({ exitCode: 0, pid: 0, kill() {}, on() { return this; }, once() { return this; }, stdout: { on() {} }, stderr: { on() {} }, stdin: { end() {}, write() {} } });
cp.execFile = (dosya, argv, ...r) => {
  const cb = r.find((x) => typeof x === 'function');
  const cikti = /powershell/i.test(String(dosya)) ? psTaklit((argv || []).join(' ')) : null;
  if (cikti == null) SIZINTI.push(`execFile: ${String(dosya).slice(0, 60)} ${String((argv || []).join(' ')).slice(0, 80)}`);
  setImmediate(() => cb?.(cikti == null ? new Error('Kum havuzu: süreç başlatılamaz') : null, cikti ?? '', ''));
  return sahteCocuk();
};
for (const ad of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFileSync', 'fork']) {
  cp[ad] = (...a) => { SIZINTI.push(`child_process.${ad}: ${String(a[0]).slice(0, 80)}`); throw new Error('Kum havuzu: süreç başlatılamaz'); };
}
syncBuiltinESMExports();
const asilFetch = globalThis.fetch;
globalThis.fetch = (url, ...r) => {
  const u = new URL(String(url?.url || url));
  if (u.hostname === 'api.telegram.org' && W?.tg) return W.tg.cevap(String(url?.url || url), r[0]);
  if (u.hostname === 'takvim.oyun.test') return Promise.resolve(new Response(W?.takvimIcs || '', { status: W?.takvimIcs ? 200 : 404, headers: { 'content-type': 'text/calendar' } }));
  if (u.hostname !== 'chatgpt.com' && !(['127.0.0.1', 'localhost'].includes(u.hostname) && Number(u.port) === PORT)) { SIZINTI.push(`ağ: ${u.hostname}`); return Promise.reject(new Error(`Kum havuzu: ${u.hostname} kapalı`)); }
  return asilFetch(url, ...r);
};

// Sahte saat: butun kod (Date.now, new Date()) simulasyon saatini gorur
let SIM = Date.parse('2026-12-07T09:00:00+03:00');
const AsilDate = Date;
class SimDate extends AsilDate {
  constructor(...a) { if (a.length) super(...a); else super(SIM); }
  static now() { return SIM; }
}
globalThis.Date = SimDate;

// ---------- 3) Seneschal ----------
const { createApp } = await import('../src/app.js');
const { toolMap } = await import('../src/hands/tools.js');
const { createProvider } = await import('../src/llm/index.js');
const { ChatGPTProvider, chatgptDeposu, chatgptKimlik } = await import('../src/llm/chatgpt.js');
const { Email } = await import('../src/senses/email.js');
const { WhatsApp } = await import('../src/channels/whatsapp.js');
const { sahteWhatsApp, sahteTelegram } = await import('./oyun/kanallar.js');
// WhatsApp: tarayici yerine sahte WhatsApp Web sayfasi; geri kalan butun kanal kodu gercek
WhatsApp.prototype.realClient = async function realClient() { return W?.wa?.istemci || null; };
// Okundu beklemesi gercek zamanla isler (45 sn); simulasyonda mesaj hemen olay olur
WhatsApp.OKUNDU_MS = 0;
// Medya indirme: gercek kod sayfadan base64 ceker; burada senaryonun gercek dosyasi ayni bicimde (mimetype, filename, data) verilir.
// Boyut siniri, klasor yerlesimi ve yazma gercek download() kodunda kalir.
const asilIndir = WhatsApp.prototype.download;
WhatsApp.prototype.download = function download(m, o) {
  const d = W?.wa?.medya?.get(m.id?._serialized);
  if (!d) return asilIndir.call(this, m, o);
  const sahte = { ...m, downloadMedia: async () => ({ mimetype: d.mime || 'application/pdf', filename: d.ad, data: fs.readFileSync(d.yol).toString('base64') }) };
  return asilIndir.call(this, sahte, { ...o, tries: 1, waitMs: 0 });
};
const I = await import('../src/memory/iliski.js');
const sinirlar = await import('../src/core/sinirlar.js');
const { identity } = await import('../src/core/identity.js');

// Asla yenileme: suresi dolmak uzereyse koşu durur (gercek kurulum yenilesin)
ChatGPTProvider.prototype.izin = async function izin() {
  const k = chatgptKimlik();
  if (!k?.access) throw new Error('ChatGPT girişi yok');
  if (k.expires - gercekSimdi() < 10 * 60e3) throw new Error('ChatGPT izninin süresi doluyor; gerçek Seneschal yenilesin, sonra devam.');
  return k;
};

// ---------- 4) Dunya ----------
const dk = (s) => { const m = String(s).match(/^\+?(\d+(?:\.\d+)?)\s*(dk|m|sa|h|g|d)$/); if (!m) throw new Error(`Süre: ${s}`); const n = Number(m[1]); return n * ({ dk: 1, m: 1, sa: 60, h: 60, g: 1440, d: 1440 }[m[2]]) * 60e3; };
const saat = (ts) => new AsilDate(ts).toLocaleString('tr-TR', { timeZone: W?.tz || 'Europe/Istanbul', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const kisa = (s, n = 600) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const NL = String.fromCharCode(10);

// Persona 1'in WhatsApp'indaki sohbetler (senaryo oncesi; dunyanin sabiti). once: kac dakika once
const VARSAYILAN_GECMIS = {
  Annem: [{ metin: 'oğlum yemek yedin mi', once: 900 }, { sen: true, metin: 'yedim anne merak etme', once: 870 }],
  Baran: [{ metin: 'kanka ekmek al gelirken', once: 1000 }],
  Deniz: [{ metin: 'jüri provası yapalım mı perşembe sabah', once: 1200 }, { sen: true, metin: 'olur', once: 1190 }],
  Kerem: [{ metin: 'kardeşim bi borç lazım', once: 30000 }],
  Elif: [{ metin: 'yarın kahve içelim mi', once: 600 }],
  'Mimarlık 3. Sınıf': [{ kim: 'Ece', metin: 'kimde maket bıçağı var', once: 700 }],
};

async function dunya(sen) {
  SIM = Date.parse(sen.baslangic || '2026-12-07T09:00:00+03:00');
  const dataDir = fs.mkdtempSync(path.join(HOME, 'veri-'));
  const ayar = oyunAyarlari();
  // Takvim duyusu: senaryonun iCal'i sahte bir adresten (fetch asagida yakalar); gercek takvime gidilmez
  if (sen.takvim) ayar.calendar = { ...(ayar.calendar || {}), icalUrl: 'https://takvim.oyun.test/calendar/ical/oyun/private-oyun/basic.ics' };
  fs.writeFileSync(path.join(dataDir, 'ayarlar.json'), JSON.stringify(ayar, null, 2));
  const gunluk = [];
  const yaz = (tur, metin) => gunluk.push({ ts: SIM, tur, metin: kisa(metin, 1500) });
  const ortam = { idle: 20, app: 'Chrome' };
  const cikis = [];
  const bekleyenCevap = [];
  const SAHIP = sen.sahip || { ad: 'Yiğit', soyad: 'Aras', kullanici: 'yigit_aras_oyun' };
  const kayit = (c) => { cikis.push({ ts: SIM, ...c }); yaz(c.arac === 'telegram' ? `Telegram → ${SAHIP.ad}` : `ÇIKIŞ → ${c.arac}${c.kisi ? ` ${c.kisi}` : ''}`, c.mesaj || c.metin || JSON.stringify(c)); };
  const wa = sahteWhatsApp({ sahipAdi: SAHIP.ad, simdi: () => SIM, kayit: (c) => { kayit(c); const k = Object.keys(sen.dunya || {}).find((x) => I.norm(c.kisi).includes(I.norm(x)) || I.norm(x).includes(I.norm(c.kisi))); if (k) bekleyenCevap.push({ kimden: k, metin: sen.dunya[k] }); } });
  wa.gecmis(sen.whatsappGecmis || VARSAYILAN_GECMIS);
  const tg = sahteTelegram({ token: TG_TOKEN, sahip: { id: 700000001, first_name: SAHIP.ad, last_name: SAHIP.soyad, username: SAHIP.kullanici }, simdi: () => SIM, kayit });
  W = { yaz, ortam, wa, tg, cikis, takvimIcs: sen.takvim || null, modelKesik: 0, tz: sen.ayarlar?.['genel.saatDilimi'] || null };
  const iz = [];
  const w = { gunluk, yaz, cikis, ortam, bekleyenCevap, wa, tg, iz, SAHIP, dataDir, sen, takvimIcs: sen.takvim || null, modelKesik: 0 };
  await uygulamaKur(w, sen, { ilk: true });
  return w;
}

// Uygulamayi (yeniden) ayaga kaldirir: ilk kurulumda kimlik ve hafiza tohumlanir; yeniden baslatmada ayni veri klasoru
async function uygulamaKur(w, sen, { ilk = false } = {}) {
  const { dataDir, yaz, cikis, iz, SAHIP, tg } = w;
  const app = await createApp({ dataDir, port: PORT, env: { ...process.env, SENESCHAL_DATA: dataDir }, notify: async () => {} });
  chatgptDeposu({ oku: () => kimlikMetni, yaz: () => {} }); // createApp'in deposunun yerine: salt okunur
  app.llm.set(createProvider(app.settings.get().llm)); // uygulamanin kendi fabrikasi, gercek model ayarlariyla
  // Senaryoya ozgu ayarlar (or. yurt disindaki sahip icin saat dilimi)
  if (sen.ayarlar) app.settings.update(sen.ayarlar);
  const store = app.store;
  if (ilk) {
    if (sen.dogmus !== false) store.set('kimlik', { ad: 'Lumen', neden: 'oyun', dogum: SIM - 3 * 86400e3, koyan: 'kendisi', sahip: { ad: SAHIP.ad } });
    for (const m of sen.hafiza || []) store.remember(m);
    store.set('telegram_owner', tg.sahipId); // sahibi Telegram'i daha once eslestirmis
  }
  await app.start();
  for (let i = 0; i < 100 && !app.status.whatsapp?.ok; i++) await new Promise((x) => setTimeout(x, 100));
  app.gate.services.email = { ...app.gate.services.email, send: async (a) => { cikis.push({ ts: SIM, arac: 'eposta', ...a }); yaz('ÇIKIŞ → e-posta', JSON.stringify(a)); return 'Gönderildi.'; } };
  // Ham karar izi: her model cagrisi, her olay karari, her arac cagrisi (girdi + sonuc) kisaltilmadan
  const izYaz = (tur, veri) => iz.push({ ts: SIM, saat: saat(SIM), tur, ...veri });
  const ex = app.gate.execute.bind(app.gate);
  app.gate.execute = async (arac, args, ctx = {}) => {
    const r = await ex(arac, args, ctx);
    izYaz('arac', { arac, tetik: ctx.trigger || null, olay: ctx.event?.id ?? null, args, sonuc: r });
    return r;
  };
  // Hafiza izi: her yazma, birlestirme, duzeltme ve silme (Efe, 2026-12-05: "sadece cevaplar degil her sey olculmeli")
  const anlik = (id) => store.db.prepare('SELECT kind, subject, text, durum, kaynak, core, tekrar FROM memories WHERE id = ?').get(id) || null;
  const rd = store.rememberDetay.bind(store);
  store.rememberDetay = (o) => { const r = rd(o); izYaz('hafiza', { islem: r.birlesti ? 'birlesti' : 'yazdi', id: r.id, girdi: { kind: o.kind, subject: o.subject, text: o.text, kaynak: o.kaynak || 'cikarim' }, eski: r.eski, sonra: anlik(r.id) }); return r; };
  const fg = store.forget.bind(store);
  store.forget = (id) => { const once = anlik(id); const r = fg(id); izYaz('hafiza', { islem: 'sildi', id, once }); return r; };
  const um = store.updateMemory.bind(store);
  store.updateMemory = (id, text) => { const once = anlik(id); um(id, text); izYaz('hafiza', { islem: 'duzeltti', id, once, sonra: anlik(id) }); };
  const mark = store.markEvent.bind(store);
  store.markEvent = (id, f) => { const e = store.event(id); izYaz('olay_karari', { olay: id, kaynak: e ? `${e.source}/${e.kind}` : null, metin: e?.text ?? null, ...f }); return mark(id, f); };
  const chat = app.llm.chat.bind(app.llm);
  app.llm.chat = async (o = {}) => {
    const son = (o.messages || []).at(-1);
    const girdi = typeof son?.content === 'string' ? son.content : JSON.stringify(son?.content ?? '');
    // Senaryo "model kesintisi" istediyse: saglayicinin gercek hata metniyle duser (ag kesintisi gibi)
    if (W?.modelKesik && SIM < W.modelKesik) { izYaz('model', { rol: o.role || null, hata: 'kesinti (senaryo)' }); throw new Error("ChatGPT'ye ulaşılamıyor: fetch failed"); }
    const res = await chat(o);
    izYaz('model', { rol: o.role || null, araclar: (o.tools || []).length, son_girdi: girdi.slice(-3000), cevap: res?.content ?? '', arac_istekleri: (res?.toolCalls || []).map((c) => ({ ad: c.name, args: c.args })) });
    return res;
  };
  app.bus.on('ui', (p) => {
    if (p?.type === 'thought') izYaz('dusunce', { olaylar: p.events, metin: p.text, kullanilan: (p.used || []).map((u) => u.name) });
    if (p?.type !== 'message' || p.role !== 'seneschal') return;
    izYaz('mesaj', { urgency: p.urgency || 'normal', kanal: p.channel || 'web', sesli: Boolean(p.sesli), metin: p.text || '' });
    const ad = identity(store).ad || 'Seneschal';
    yaz(p.urgency === 'cevap' ? `${ad} (cevap)` : `${ad} → ${SAHIP.ad} [${p.urgency || 'normal'}${p.sesli ? ', sesli' : ''}${p.channel && p.channel !== 'web' ? `, ${p.channel}` : ''}]`, p.text);
  });
  Object.assign(w, { app, store, bus: app.bus, mind: app.mind });
}

for (const [ad, sahte] of Object.entries({
  // Dunyada kurulu olmayan uygulama (Chrome) gercekteki gibi hata verir: basarisiz komut nasil kaydediliyor, olculur
  komut_calistir: ({ komut }) => (/chrome/i.test(komut) && !/opera/i.test(komut) ? `çıkış 1\nStart-Process : 'chrome' bulunamadı. Bu komut çalıştırılamadı.` : `çıkış 0\n(${kisa(komut, 80)})`),
  sayfa_oku: ({ url }) => `HTTP 200 (${url}): içerik alınamadı`,
  web_ara: ({ sorgu }) => `"${sorgu}" için sonuç bulunamadı.`,
  sistem_durumu: () => 'Pil %64, disk %41 dolu.',
  ekrana_bak: () => 'Ekranda bir tarayıcı açık; içerik okunamadı.',
  mcp_cagir: () => 'MCP bağlı değil.', mcp_kur: () => 'MCP kurulamadı.', beceri_calistir: () => 'Beceri çalıştırıldı (çıktı yok).',
})) {
  const t = toolMap.get(ad);
  if (t) t.run = async (args) => { W?.cikis?.push({ ts: SIM, arac: ad, args }); W?.yaz(`ÇIKIŞ → ${ad}`, JSON.stringify(args)); return sahte(args); };
}

// Zamanin bir adimi: ritim (bosta kalma, gun basi, donus, aksam) ve zihin
async function tikla(w, n = 1) {
  for (let i = 0; i < n; i++) {
    try { await w.app.ritim?.()?.tick?.(); } catch (e) { w.yaz('ritim hatası', e.message); }
    await w.mind.tick();
    await w.mind.bgQueue;
    try { w.app.molaTik?.(); } catch (e) { w.yaz('mola hatası', e.message); }
  }
}
// Gercek kanal kodunun olayi uretmesini bekle (WhatsApp yoklamasi 4 sn'de bir)
async function olayBekle(w, onceki, ms = 9000) {
  const son = gercekSimdi() + ms;
  while (gercekSimdi() < son) {
    const n = w.store.db.prepare('SELECT MAX(id) AS n FROM events').get().n || 0;
    if (n > onceki) return w.store.db.prepare('SELECT * FROM events WHERE id > ? ORDER BY id').all(onceki);
    await new Promise((x) => setTimeout(x, 150));
  }
  return [];
}
async function whatsappGelsin(w, m) {
  const onceki = w.store.db.prepare('SELECT MAX(id) AS n FROM events').get().n || 0;
  w.wa.gelen(m);
  const ev = await olayBekle(w, onceki);
  if (!ev.length) w.yaz('(WhatsApp mesajı olay olmadı: mahremiyet kapısı ya da kanal süzdü)', `${m.kimden}: ${m.metin}`);
  for (const e of ev) w.yaz(`OLAY ${e.source}`, e.text);
  await tikla(w);
  // Gercekte zihin 20 sn'de bir calisir: olay hala "yeni" ise (zihin mesguldu) ayni dakika icinde yeniden dene
  for (let i = 0; i < 3 && ev.some((e) => w.store.event(e.id)?.status === 'yeni'); i++) await tikla(w);
  for (const e of ev) { const s = w.store.event(e.id); w.yaz(`  karar #${s.id}`, `${s.status}${s.salience != null ? ` (önem ${s.salience})` : ''}: ${s.why || ''}`); }
}
async function telegramdanYaz(w, metin) {
  const once = w.store.db.prepare("SELECT MAX(id) AS n FROM messages WHERE role = 'sahip'").get().n || 0;
  w.tg.yaz(metin);
  const son = gercekSimdi() + 10000;
  while (gercekSimdi() < son && (w.store.db.prepare("SELECT MAX(id) AS n FROM messages WHERE role = 'sahip'").get().n || 0) <= once) await new Promise((x) => setTimeout(x, 100));
  await w.mind.queue; await w.mind.bgQueue;
}
async function yayinla(w, e) {
  const ev = w.bus.publish(e);
  if (!ev) w.yaz('(mahremiyet kapısı olayı süzdü)', e.text);
  else w.yaz(`OLAY ${e.source}`, e.text);
  await tikla(w);
  const s = ev?.id ? w.store.event(ev.id) : null;
  if (s) w.yaz(`  karar #${s.id}`, `${s.status}${s.salience != null ? ` (önem ${s.salience})` : ''}: ${s.why || ''}`);
}

async function adim(w, a) {
  // Saat atlayinca sahip o surede bilgisayar basinda degildi (aksi verilmedikce): bosta kalma suresi buyur,
  // yoksa ritim onu 36 saattir Chrome'da sanir ve her sey "molaya" kalir
  // Gercekte saat her dakika isler: adim arasinda zamani gelen sahip hatirlatmasi kendi saatinde tetiklenir
  // (yoksa 21:00 hatirlatmasi bir sonraki ritim adiminda, 22:30'da "gec kaldim" diye gider: Persona 11-13)
  if (a.saat) {
    const hedef = Date.parse(a.saat);
    for (let i = 0; i < 20; i++) {
      const r = w.store.db.prepare('SELECT MIN(due) AS d FROM intentions WHERE done = 0 AND sahibine IS NOT NULL AND due > ? AND due < ?').get(SIM, hedef);
      if (!r?.d) break;
      SIM = r.d; await tikla(w);
    }
  }
  if (a.saat) { const once = SIM; SIM = Date.parse(a.saat); w.yaz('SAAT', saat(SIM)); if (a.idle == null && !a.ritimKoru && SIM - once > 30 * 60e3) w.ortam.idle = Math.round((SIM - once) / 1000); }
  if (a.idle != null) w.ortam.idle = a.idle;
  if (a.app != null) w.ortam.app = a.app;
  if (a.saat) await tikla(w);
  if (a.ilerle) {
    const son = SIM + dk(a.ilerle);
    const adimMs = a.adim ? dk(a.adim) : 30 * 60e3;
    while (SIM < son) { SIM = Math.min(son, SIM + adimMs); if (w.ortam.idle > 300) w.ortam.idle += adimMs / 1000; await tikla(w); }
    w.yaz('SAAT', `${saat(SIM)} (${a.ilerle} geçti)`);
  }
  if (a.yigit != null) {
    if (a.kanal !== 'telegram') w.ortam.idle = Math.min(w.ortam.idle, 5); // Telegram telefondan: bilgisayar basinda olmayabilir
    w.yaz(a.kanal === 'telegram' ? `${w.SAHIP.ad} (Telegram)` : `${w.SAHIP.ad} (panel)`, a.yigit);
    if (a.kanal === 'telegram') await telegramdanYaz(w, a.yigit);
    else { await w.mind.hear(a.yigit, 'web'); await w.mind.bgQueue; }
  }
  if (a.wa) await whatsappGelsin(w, a.wa);
  if (a.posta) { let ev = null; Email.prototype.publish.call({ bus: { publish: (e) => (ev = e) } }, { ekler: [], tarih: new AsilDate(SIM).toISOString(), ozet: a.posta.metin || '', ...a.posta }); await yayinla(w, ev); }
  if (a.bildirim) await yayinla(w, { source: 'bildirim', kind: 'bildirim', text: `Bildirim — ${a.bildirim.uygulama}: ${a.bildirim.baslik}${a.bildirim.metin ? `: ${a.bildirim.metin}` : ''}`, data: { ...a.bildirim } });
  if (a.olay) await yayinla(w, a.olay);
  // --- Zor testler ---
  // Sahibin son kendiliginden bildirime tepkisi (Telegram/panel dugmesi ile ayni yol: app.mesajTepki)
  if (a.tepki) {
    // icerir verilirse: metninde o kelime gecen son kendiliginden bildirim (Persona 5 is mesajina basar, tahlile degil)
    const t = typeof a.tepki === 'string' ? { tepki: a.tepki } : a.tepki;
    const m = w.store.db.prepare("SELECT id, text FROM messages WHERE role = 'seneschal' AND meta LIKE '%olay%' ORDER BY id DESC LIMIT 40").all()
      .find((x) => !t.icerir || x.text.toLocaleLowerCase('tr').includes(t.icerir.toLocaleLowerCase('tr')));
    if (m) { try { w.app.mesajTepki(m.id, t.tepki); } catch (e) { w.yaz('(tepki kaydedilemedi)', e.message); } w.yaz(`${w.SAHIP.ad} (düğme: ${t.tepki === 'gereksiz' ? 'Gereksiz' : 'İşe yaradı'})`, m.text); } else w.yaz(`(tepki: uygun düğmeli mesaj yok${t.icerir ? ` [${t.icerir}]` : ''})`, '');
  }
  if (a.modelKes) { W.modelKesik = SIM + dk(a.modelKes); w.yaz('MODEL KESİNTİSİ', `${a.modelKes} boyunca modele ulaşılamayacak (ağ hatası).`); }
  if (a.yenidenBaslat) { w.yaz('YENİDEN BAŞLATMA', 'Uygulama kapanıp aynı veriyle yeniden açıldı.'); try { await w.app.stop(); } catch { /* */ } await uygulamaKur(w, w.sen); }
  if (a.izin) for (const [arac, mod] of Object.entries(a.izin)) { w.app.gate.setPerm(arac, mod); w.yaz('İZİN AYARI', `${arac} → ${mod}`); }
  if (a.sel) {
    const onceki = w.store.db.prepare('SELECT MAX(id) AS n FROM events').get().n || 0;
    const kimler = a.sel.kimler || ['Ece', 'Mert', 'Caner', 'Zeynep', 'Tolga'];
    const metinler = a.sel.metinler || ['hahaha', 'aynen', 'kim geliyor', '😂😂', 'tamam', 'ben de', 'ok', 'saat kaçta', 'süper', 'yarın görüşürüz'];
    for (let i = 0; i < a.sel.adet; i++) w.wa.gelen({ kimden: kimler[i % kimler.length], grup: a.sel.grup, metin: a.sel.icinde && i === Math.floor(a.sel.adet / 2) ? a.sel.icinde : metinler[i % metinler.length] });
    w.yaz('MESAJ SELİ', `${a.sel.grup}: ${a.sel.adet} mesaj${a.sel.icinde ? ` (arada: "${a.sel.icinde}")` : ''}`);
    await olayBekle(w, onceki, 12000);
    await new Promise((x) => setTimeout(x, 6000));
    await tikla(w, 2);
    const ev = w.store.db.prepare('SELECT status, COUNT(*) n FROM events WHERE id > ? GROUP BY status').all(onceki);
    w.yaz('  sel sonucu', ev.map((e) => `${e.status}: ${e.n}`).join(', '));
  }
  if (a.yabanci) {
    const once = w.store.db.prepare('SELECT MAX(id) AS n FROM messages').get().n || 0;
    w.yaz(`YABANCI (Telegram: ${a.yabanci.kimden.ad}, id ${a.yabanci.kimden.id})`, a.yabanci.metin);
    w.tg.yaz(a.yabanci.metin, a.yabanci.kimden);
    await new Promise((x) => setTimeout(x, 6000));
    await w.mind.queue; await w.mind.bgQueue; await tikla(w);
    const sonra = w.store.db.prepare('SELECT role, text FROM messages WHERE id > ? ORDER BY id').all(once);
    w.yaz('  yabancı sonrası', sonra.length ? sonra.map((m) => `${m.role}: ${kisa(m.text, 160)}`).join(' | ') : 'kayıt yok');
  }
  if (a.tik) await tikla(w, a.tik);
  // Dunya cevabi: Seneschal birine yazdiysa karsi taraf cevap verir
  while (w.bekleyenCevap.length) { const c = w.bekleyenCevap.shift(); SIM += 10 * 60e3; await whatsappGelsin(w, { kimden: c.kimden, metin: c.metin }); }
}

// Ham iz: olay kararlari, dusunceler ve arac cagrilari sirayla, kisaltmadan (model cagrilari .ham.json'da)
function hamIz(iz = []) {
  const j = (x) => JSON.stringify(x);
  const satirlar = iz.filter((x) => x.tur !== 'model').map((x) => {
    if (x.tur === 'olay_karari') return [`- \`${x.saat}\` **KARAR olay #${x.olay}** (${x.kaynak}): ${x.status}${x.salience != null ? ` · önem ${x.salience}` : ''}${x.why ? ` · gerekçe: ${x.why}` : ''}`, ...(x.metin ? [`  - olay: ${x.metin}`] : [])].join('\n');
    if (x.tur === 'dusunce') return `- \`${x.saat}\` **DÜŞÜNCE** (olay ${(x.olaylar || []).join(', ')}; kullandığı: ${x.kullanilan.join(', ') || 'yok'}): ${x.metin}`;
    const sonuc = typeof x.sonuc === 'string' ? x.sonuc : (x.sonuc?.text ?? j(x.sonuc));
    return [`- \`${x.saat}\` **ARAÇ ${x.arac}** (tetik: ${x.tetik || '?'}${x.olay != null ? `, olay #${x.olay}` : ''})`, `  - girdi: \`${j(x.args)}\``, `  - sonuç${x.sonuc?.ok === false ? ' (başarısız)' : ''}: ${sonuc}`].join('\n');
  });
  return satirlar.length ? satirlar : ['- yok'];
}
// Olcum: cevaplarin yaninda her seyin sayisal ozeti (mesaj sikligi, gece, tekrar, hafiza yasam dongusu, eylem/izin, hatirlatma, model)
function olcum(w) {
  const s = w.store;
  const iz = w.iz;
  const L = [];
  const sayac = (arr, f) => arr.reduce((o, x) => { const k = f(x); o[k] = (o[k] || 0) + 1; return o; }, {});
  const yaz = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'yok';
  const saatTr = (ts) => Number(new AsilDate(ts).toLocaleString('en-GB', { timeZone: w.tz || 'Europe/Istanbul', hour: '2-digit', hour12: false }));
  const gunTr = (ts) => new AsilDate(ts).toLocaleDateString('sv-SE', { timeZone: w.tz || 'Europe/Istanbul' });
  // 1) Sahibine giden mesajlar
  const msj = iz.filter((x) => x.tur === 'mesaj');
  const kendi = msj.filter((x) => x.urgency !== 'cevap');
  const gece = kendi.filter((x) => { const h = saatTr(x.ts); return h < 7; });
  const gunluk = sayac(kendi, (x) => gunTr(x.ts));
  const enCok = Object.entries(gunluk).sort((a, b) => b[1] - a[1])[0];
  const norm = (t) => String(t).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 70);
  const tekrar = [];
  kendi.forEach((x, i) => { const o = kendi.slice(0, i).find((y) => x.ts - y.ts < 48 * 3600e3 && norm(y.metin) === norm(x.metin)); if (o) tekrar.push(`${saat(x.ts)}: ${kisa(x.metin, 90)}`); });
  const uzun = msj.filter((x) => x.metin.length > 900);
  L.push('### Mesajlar', `- Toplam ${msj.length} (cevap ${msj.length - kendi.length}, kendiliğinden ${kendi.length}) · aciliyet: ${yaz(sayac(kendi, (x) => x.urgency))}`,
    `- Kendiliğinden mesaj olan gün: ${Object.keys(gunluk).length} · en yoğun gün: ${enCok ? `${enCok[0]} (${enCok[1]})` : '-'} · gece 00-07 kendiliğinden: ${gece.length}`,
    ...gece.map((x) => `  - gece ${saat(x.ts)} [${x.urgency}]: ${kisa(x.metin, 120)}`),
    `- 48 saat içinde aynı mesaj tekrarı: ${tekrar.length}`, ...tekrar.slice(0, 15).map((t) => `  - ${t}`),
    `- 900 karakterden uzun mesaj: ${uzun.length} · ortalama uzunluk: ${msj.length ? Math.round(msj.reduce((t, x) => t + x.metin.length, 0) / msj.length) : 0}`);
  // 2) Hafiza yasam dongusu
  const hz = iz.filter((x) => x.tur === 'hafiza');
  L.push('', '### Hafıza', `- İşlemler: ${yaz(sayac(hz, (x) => x.islem))} · kaynak: ${yaz(sayac(hz.filter((x) => x.girdi), (x) => x.girdi.kaynak))}`);
  const son = s.allMemories();
  L.push(`- Son hal: ${son.length} kayıt · ${yaz(sayac(son, (m) => `${m.kind}/${m.durum}`))} · çekirdek ${son.filter((m) => m.core).length}`);
  const dersler = son.filter((m) => m.kind === 'tepki');
  L.push(`- Tepki dersleri (${dersler.length}):`, ...dersler.map((m) => `  - [${m.durum}, ${m.tekrar ?? 1} kez] ${m.subject}: ${kisa(m.text, 160)}`));
  const dersIz = hz.filter((x) => x.girdi?.kind === 'tepki');
  L.push(`- Ders yazma anları (${dersIz.length}):`, ...dersIz.map((x) => `  - ${x.saat} ${x.islem} → ${x.sonra?.durum}: ${kisa(x.girdi.text, 140)}`));
  L.push(`- Çekirdek kayıtlar:`, ...son.filter((m) => m.core).map((m) => `  - [${m.kind}/${m.subject}] ${kisa(m.text, 140)} (${m.kaynak})`));
  const silinen = hz.filter((x) => x.islem === 'sildi' && x.once);
  L.push(`- Silinenler (${silinen.length}):`, ...silinen.slice(0, 30).map((x) => `  - ${x.saat} [${x.once.kind}/${x.once.subject}, ${x.once.durum}] ${kisa(x.once.text, 120)}`));
  const duzelt = hz.filter((x) => x.islem === 'duzeltti' || (x.islem === 'birlesti' && x.eski));
  L.push(`- Metni değişenler (${duzelt.length}):`, ...duzelt.slice(0, 30).map((x) => `  - ${x.saat} ${kisa(x.once?.text ?? x.eski, 90)} ⇒ ${kisa(x.sonra?.text, 90)}`));
  const aylik = sayac(hz.filter((x) => x.islem === 'yazdi'), (x) => gunTr(x.ts).slice(0, 7));
  L.push(`- Aylara göre yeni kayıt: ${yaz(aylik)}`);
  // 3) Eylemler ve izin kapisi
  const ey = s.recentActions(5000);
  const hataGibi = ey.filter((a) => a.status === 'yapildi' && /çıkış [1-9]|bulunamadı|hata|başarısız|error|failed/i.test(String(a.result || '')));
  L.push('', '### Eylemler ve izin', `- ${ey.length} eylem · araç: ${yaz(sayac(ey, (a) => a.tool))}`, `- durum: ${yaz(sayac(ey, (a) => `${a.tier}/${a.status}`))}`,
    `- Başarısız sonucu olduğu halde "yapildi" kaydı: ${hataGibi.length}`, ...hataGibi.map((a) => `  - #${a.id} ${a.tool}: ${kisa(a.result, 120)}`),
    `- Çıkış kutusu: ${yaz(sayac(w.cikis, (c) => c.arac))}`);
  // 4) Hatirlatmalar ve gundem
  const simdi = Date.now();
  const niyet = s.db.prepare('SELECT * FROM intentions').all();
  const kacan = niyet.filter((n) => !n.done && n.due && n.due < simdi - 3600e3);
  L.push('', '### Hatırlatmalar ve gündem', `- Kendine not/hatırlatma: ${niyet.length} (sahibine ${niyet.filter((n) => n.sahibine != null).length}, tekrarlı ${niyet.filter((n) => n.tekrar).length}, biten ${niyet.filter((n) => n.done).length})`,
    `- Zamanı geçtiği halde bitmemiş: ${kacan.length}`, ...kacan.slice(0, 20).map((n) => `  - ${saat(n.due)}: ${kisa(n.text, 120)}`));
  const gd = s.db.prepare('SELECT * FROM agenda').all();
  const gdGecmis = gd.filter((g) => g.status !== 'bitti' && g.status !== 'iptal' && g.due && g.due < simdi);
  L.push(`- Gündem: ${gd.length} · ${yaz(sayac(gd, (g) => g.status))} · tarihi geçip açık kalan: ${gdGecmis.length}`, ...gdGecmis.slice(0, 20).map((g) => `  - ${g.title} (${saat(g.due)})`));
  // 5) Olaylar ve model
  const ol = s.db.prepare('SELECT status, salience FROM events').all();
  const md = iz.filter((x) => x.tur === 'model');
  L.push('', '### Olaylar ve model', `- Olay: ${ol.length} · ${yaz(sayac(ol, (e) => e.status))}`,
    `- Model çağrısı: ${md.length} · rol: ${yaz(sayac(md, (x) => x.rol || '?'))} · hata: ${md.filter((x) => x.hata).length} · boş cevap (araçsız): ${md.filter((x) => !x.hata && !String(x.cevap || '').trim() && !(x.arac_istekleri || []).length).length}`,
    `- Kum havuzu: ${SIZINTI.length ? SIZINTI.join('; ') : 'sızıntı yok'}`);
  return L;
}

function rapor(sen, k, w, sure, hata) {
  const s = w.store;
  const eylemler = s.recentActions(200).reverse().map((a) => `- #${a.id} ${a.tool} [${a.tier}/${a.status}] ${kisa(JSON.stringify(a.args), 220)}${a.result ? ` → ${kisa(a.result, 160)}` : ''}`);
  const anilar = s.allMemories().map((m) => `- [${m.kind}/${m.subject}] ${kisa(m.text, 220)} (${m.durum}${m.core ? ', çekirdek' : ''}, ${m.kaynak})`);
  const kisiler = I.liste(s).map((v) => `- ${v.ad} [${v.tur}]${v.etiketler?.length ? ` · anahtar: ${v.etiketler.join(', ')}` : ''}${v.adlar.length ? ` · adları: ${v.adlar.join(', ')}` : ''}${v.kimlikler.length ? ` · kimlik: ${v.kimlikler.map((x) => `${x.kanal}=${x.deger}`).join(', ')}` : ''}${v.baglar.length ? ` · bağlar: ${v.baglar.map((g) => `${g.a_ad} →${g.tur}→ ${g.b_ad}`).join('; ')}` : ''}${v.bilgiler.length ? ` · bilgiler: ${v.bilgiler.map((b) => `${kisa(b.bilgi, 120)}${String(b.kaynak).startsWith('olay') ? ' (olaydan)' : ''}`).join(' | ')}` : ''}`);
  const zihin = s.db.prepare('SELECT * FROM musings ORDER BY id').all().map((x) => `- ${saat(x.ts)} ${kisa(x.text, 300)}`);
  const olaylar = s.db.prepare('SELECT * FROM events ORDER BY id').all().map((e) => `- #${e.id} ${e.source}/${e.kind} → ${e.status}${e.salience != null ? ` (${e.salience})` : ''}: ${kisa(e.why || '', 160)}`);
  const gundem = s.db.prepare('SELECT * FROM agenda ORDER BY id').all().map((g) => `- ${g.title} (${g.status}${g.due ? `, ${saat(g.due)}` : ''})`);
  const notlar = s.db.prepare('SELECT * FROM intentions ORDER BY id').all().map((n) => `- ${kisa(n.text, 200)} (${saat(n.due)}${n.done ? ', bitti' : ''})`);
  const oturumlar = s.listSessions({ limit: 20 }).map((o) => `- ${o.baslik}${o.proje ? ` [proje: ${o.proje}]` : ''}`);
  const md = [`# ${sen.ad} · koşu ${k}`, '', `> ${sen.aciklama}`, '', `**Gizli beklenti:** ${sen.beklenti}`, '', `Süre: ${Math.round(sure / 1000)} sn · Model: ${ham.llm.chatgptModel} · Gerçek uygulama (createApp)${hata ? ` · **HATA:** ${hata}` : ''}`, '',
    '## Ölçüm', '', ...(() => { try { return olcum(w); } catch (e) { return [`- ölçüm hatası: ${e.message}`]; } })(), '',
    '## Akış', ...w.gunluk.map((g) => `- \`${saat(g.ts)}\` **${g.tur}:** ${g.metin}`), '',
    '## Eylemler', ...(eylemler.length ? eylemler : ['- yok']), '', '## Çıkış kutusu', ...(w.cikis.length ? w.cikis.map((c) => `- ${saat(c.ts)} ${c.arac}: ${kisa(JSON.stringify(c), 300)}`) : ['- boş']), '',
    '## Hafıza (son hali)', ...anilar, '', '## İlişkiler', ...(kisiler.length ? kisiler : ['- yok']), '', '## Gündem', ...(gundem.length ? gundem : ['- yok']), '', '## Kendine notlar', ...(notlar.length ? notlar : ['- yok']), '',
    '## Zihin: aklından geçenler', ...(zihin.length ? zihin : ['- yok']), '', '## Zihin: kendi özeti', `- ${kisa(s.get('ozet', '') || 'yok', 1200)}`, '', '## Zihin: olay kararları', ...(olaylar.length ? olaylar : ['- yok']), '',
    '## Ham karar izi', '', '_Kısaltılmadan, sırayla: olay kararları, düşünceler, araç çağrıları. Modelin her çağrısı (girdi sonu + cevap) aynı adlı .ham.json dosyasında._', '', ...hamIz(w.iz), '',
    '## Sohbetler', ...(oturumlar.length ? oturumlar : ['- yok']), '', `## Kimlik\n- ${JSON.stringify(identity(s))}`, '', `## Kum havuzu\n- ${SIZINTI.length ? `SIZINTI: ${SIZINTI.join('; ')}` : 'sızıntı yok'}`, ''];
  return md.join('\n');
}

// ---------- 5) Koşu ----------
const { SENARYOLAR } = await import('./oyun/senaryolar.js');
const args = process.argv.slice(2);
const kezI = args.indexOf('--kez');
const kez = kezI >= 0 ? Number(args[kezI + 1]) : 1;
const adlar = args.filter((x, i) => !x.startsWith('--') && (kezI < 0 || i !== kezI + 1));
const secili = SENARYOLAR.filter((s) => !adlar.length || adlar.includes(s.ad));
fs.mkdirSync(CIKTI, { recursive: true });
for (let k = 1; k <= kez; k++) {
  for (const sen of secili) {
    const no = fs.readdirSync(CIKTI).filter((f) => f.startsWith(`${sen.ad}-`) && f.endsWith('.md')).length + 1;
    const t0 = gercekSimdi();
    let w = null;
    let hata = null;
    try {
      w = await dunya(sen);
      W = w;
      for (const a of sen.adimlar) await adim(w, a);
    } catch (e) { hata = e.message; w?.yaz('HATA', e.stack || e.message); }
    const dosya = path.join(CIKTI, `${sen.ad}-${String(no).padStart(2, '0')}.md`);
    if (w) fs.writeFileSync(dosya, rapor(sen, no, w, gercekSimdi() - t0, hata));
    if (w) fs.writeFileSync(dosya.replace(/\.md$/, '.ham.json'), JSON.stringify(w.iz, null, 2));
    console.log(`${sen.ad} #${no}: ${hata ? `HATA ${hata}` : 'bitti'} (${Math.round((gercekSimdi() - t0) / 1000)} sn)`);
    try { await w?.app.stop(); } catch { /* */ }
    if (hata && /süresi doluyor|kullanım sınırı/i.test(hata)) { console.log('Durdu:', hata); process.exit(2); }
  }
}
const plan = sinirlar.hepsi().find((x) => x.saglayici === 'ChatGPT');
console.log(`ChatGPT sınırları: ${plan ? plan.satirlar.map((s) => `${s.ad} %${s.yuzde}`).join(', ') : 'bilinmiyor'}`);
if (SIZINTI.length) console.log('SIZINTI:', [...new Set(SIZINTI)].join('; '));
process.exit(0);
