// Bilesim koku: depo, ayarlar, model, zihin, yetki kapisi, duyular ve kanallar burada birlesir.
// Ayarlar degisince ilgili parca yeniden kurulur; uygulamayi yeniden baslatmak gerekmez.
import { D } from './core/dil.js';
import { secili as kodSecili, isBaslat as kodBaslat } from './hands/kod.js';
import fs from 'node:fs';
import { kilitKur } from './core/kilit.js';
import path from 'node:path';
import { openDb } from './core/db.js';
import { Bus } from './core/bus.js';
import { Kapi, YETISKIN, norm } from './core/kapi.js';
import { Settings } from './core/settings.js';
import { setAyarKaynagi } from './core/ayar.js';
import { dilimeTasi } from './core/dilim.js';
import { log } from './core/log.js';
import { createProvider, SwitchableLLM } from './llm/index.js';
import { chatgptDeposu, chatgptGiris } from './llm/chatgpt.js';
import { copilotDeposu, copilotGiris } from './llm/copilot.js';
import { guncellemeKur } from './core/guncelleme.js';
import { findOllama, startOllama, isLocalUrl } from './llm/ollama-start.js';
import { seedMemory, tohumDili } from './memory/index.js';
import { identity } from './core/identity.js';
import { acilisSelami } from './mind/selam.js';
import { gelistirmeBildirimi, gelistirmeHatirlat, basindaMi } from './mind/gelistirme.js';
import { Gate } from './hands/gate.js';
import { Mind } from './mind/index.js';
import { createSay } from './channels/index.js';
import { elevenReady, elevenSpeech, pcmToWav, countEleven } from './channels/eleven.js';
import { yaziyaCevir } from './channels/yazi-motoru.js';
import { speakAloud, stopSpeaking } from './hands/system.js';
import { Telegram, YABANCI_ISTEK } from './channels/telegram.js';
import { misafirTuru } from './mind/misafir.js';
import { Discord } from './channels/discord.js';
import { WhatsApp, findBrowser } from './channels/whatsapp.js';
import { Tarayici, profilYolu } from './hands/tarayici.js';
import { startWeb } from './channels/web.js';
import { watchFiles, defaultDirs } from './senses/files.js';
import { startClock } from './senses/clock.js';
import { startRhythm } from './senses/rhythm.js';
import { Email } from './senses/email.js';
import { WindowsNotifications } from './senses/notifications.js';
import { Calendar } from './senses/calendar.js';
import { lookView } from './look/index.js';
import { tidyIfDue } from './core/maintenance.js';
import { gunlukYedek, yedekleriYenile, surumYedegi, yedekListesi, yedekYolu, saglamMi, bozuksaKurtar, ayarlariKurtar } from './core/yedek.js';
import { gunBasi, sonrakiTekrar, yerelIleri } from './core/zaman.js';
import { ScreenBridge } from './hands/screen.js';

// Disa aktarim onay metni: arayuzde sahibi yazar (sifirlamadaki "SIFIRLA" deseni)
export const EXPORT_ONAY = 'AKTAR';
import { hepsi as tumBeklentiler } from './mind/beklenti.js';
import { liste as iliskiListesi } from './memory/iliski.js';
import * as ayna from './memory/ayna.js';
import { Ulasma } from './channels/ulasma.js';
import { Arama } from './channels/arama.js';
import { Mcp, satirlariCoz } from './hands/mcp.js';
import { McpIzleme } from './senses/mcp-izle.js';
import { anahtarlariCoz } from './hands/mcp-anahtar.js';
import { olc } from './core/olcum.js';
import { yokkenOzeti } from './mind/yokken.js';
import * as mola from './mind/mola.js';
import * as odak from './mind/odak.js';
import * as bildirimKarnesi from './mind/bildirim-karnesi.js';

export const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

// WhatsApp yeniden deneme beklemesi: takilmada once kisa, sonra giderek uzar (en fazla 5 dk)
export function waBackoff(fails, stuck = false) {
  const steps = stuck ? [2e3, 10e3, 30e3, 60e3, 120e3] : [30e3, 60e3, 120e3];
  return fails < steps.length ? steps[fails] : 5 * 60e3;
}

export async function createApp({ dataDir, env = process.env, port = 7900, host = '127.0.0.1', web = true, notify, kapanisButcesi = 8000, selam = false, sistemDilimi = null } = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const ilkAcilis = !['ayarlar.json', 'seneschal.db'].some((f) => fs.existsSync(path.join(dataDir, f)));
  try { const y = ayarlariKurtar(dataDir); if (y) log.warn('Ayarlar okunamadı; yedekten alındı:', y); } catch (e) { log.warn('Ayar yedeği:', e.message); }
  const settings = new Settings({ file: path.join(dataDir, 'ayarlar.json'), env });
  setAyarKaynagi(() => settings.get(), (k) => settings.oku(k));
  // Ilk acilis: saatler bilgisayarin dilimiyle baslar (varsayilan Istanbul'du; baska ulkede hatirlatmalar saatlerce kayardi)
  if (ilkAcilis && sistemDilimi && sistemDilimi !== settings.oku('genel.saatDilimi')) {
    try { settings.update({ 'genel.saatDilimi': sistemDilimi }); } catch (e) { log.warn('Saat dilimi alınamadı:', e.message); }
  }
  // Yeni surum veriye dokunmadan once eski hali saklanir
  try { const y = surumYedegi(dataDir, VERSION); if (y) log.info('Güncelleme öncesi yedek:', path.basename(y)); } catch (e) { log.warn('Güncelleme öncesi yedek alınamadı:', e.message); }
  let kurtarilan = null;
  let store;
  try { store = openDb(path.join(dataDir, 'seneschal.db')); } catch (e) {
    kurtarilan = bozuksaKurtar(dataDir, e);
    if (!kurtarilan) throw e;
    log.error('Veritabanı bozuktu; yedekten açıldı:', kurtarilan.id);
    store = openDb(path.join(dataDir, 'seneschal.db'));
    gecmisiKapat(store);
  }
  seedMemory(store); tohumDili(store, settings.get().genel?.dil);
  // Mahremiyet kapisi: sahibinin okunmasini istemedigi kisiler (Ayarlar → WhatsApp → Okumayacağı sohbetler)
  // hangi duyudan gelirse gelsin olay akisina girmez (bkz. core/kapi.js). Depo sifirlanabilir: hep guncelini kullanir.
  const kapi = new Kapi({ blocked: () => settings.get().whatsapp.blocked,
    // Konu kapisi: yetiskin listesi (varsayilan acik) + sahibinin ekledikleri (Ayarlar > Algi)
    konular: () => { const m = settings.get().mahremiyet || {}; return [...(m.yetiskin !== false ? YETISKIN : []), ...(m.konular || [])]; },
    store: { get: (k, d) => store.get(k, d), set: (k, v) => store.set(k, v) } });
  const bus = new Bus(store, { kapi });
  // ChatGPT aboneligi: izinler ayarlarda sifreli (yenilenince yenisi yazilir)
  chatgptDeposu({ oku: () => settings.get().oauth?.chatgpt || '', yaz: (v) => settings.update({ 'oauth.chatgpt': v }) });
  copilotDeposu({ oku: () => settings.get().oauth?.copilot || '', yaz: (v) => settings.update({ 'oauth.copilot': v }) });
  const llm = new SwitchableLLM(createProvider(settings.get().llm));

  const status = { mcp: [], mcpIzle: [], model: { ok: null, error: null }, telegram: { ok: null, error: null, bot: null }, discord: { ok: null, error: null, bot: null }, whatsapp: { ok: null, error: null }, email: { ok: null, error: null, last: null }, notifications: { ok: null, error: null }, calendar: { ok: null, error: null }, startedAt: Date.now(), version: VERSION };
  let telegram = null;
  let discord = null;
  let whatsapp = null;
  let waRetry = null;
  let waFails = 0; // ust uste basarisiz WhatsApp denemesi
  const app = {};
  // Bilgisayardan sesli soyleme: ElevenLabs ayarliysa Seneschal'in kendi sesi, olmazsa Windows sesi
  // Konusurken pet de konusuyor gorunur: ses calmaya hazir olunca 'konusma' acik, bitince kapali (ust uste binen sesler sayilir)
  let konusan = 0;
  const konusma = (d) => { const once = konusan > 0; konusan = Math.max(0, konusan + d); if (once !== konusan > 0) bus.ui({ type: 'konusma', on: konusan > 0 }); };
  // olcum (sesli tur): seslendirme suresi ve ilk sesin duyulmasina kadar toplam (core/olcum.js)
  const speak = async (text, { olcum = null } = {}) => {
    const v = settings.get().voice;
    let wav = null;
    const ts = Date.now();
    const onBasla = olcum?.t0 ? () => {
      const ilk = Date.now() - olcum.t0;
      olc('ses.ilk', ilk);
      log.info(`Sesli tur: ilk ses ${(ilk / 1000).toFixed(1)} sn (yazıya çevirme ${((olcum.yaziBitti - olcum.t0) / 1000).toFixed(1)} sn)`);
    } : null;
    if (elevenReady(v)) {
      try { wav = pcmToWav(await elevenSpeech({ key: v.elevenKey, voiceId: v.elevenVoice, model: v.elevenModel, text, format: 'pcm_24000', onUsage: (n) => countEleven(app.store, n) })); } catch (e) { log.warn('ElevenLabs sesi olmadı, Windows sesine düşüldü:', e.message); }
    }
    konusma(1);
    try {
      // çalma hatasında aynı metin Windows sesiyle tekrar okunmaz
      if (olcum && wav) olc('ses.seslendirme', Date.now() - ts);
      if (wav) { try { return await speakAloud(text, { wav, onBasla }); } catch (e) { log.warn('Ses çalınamadı:', e.message); return false; } }
      return await speakAloud(text, { onBasla });
    } finally { konusma(-1); }
  };
  let ulasma = null; // gate'ten sonra kurulur (son adim yetki kapisindan gecer)
  const say = createSay({ ref: app, bus, notify, speak, speakUrgent: () => settings.get().voice.speakUrgent, telegram: { send: (t, o) => (telegram?.owner ? telegram.send(t, o) : Promise.resolve()), sendVoice: (b, o) => telegram?.sendVoice(b, o), sesliCevapMi: () => Boolean(telegram?.sesliCevapMi?.()), bagli: () => Boolean(telegram?.owner) }, discord: { send: (t) => (discord?.owner ? discord.send(t) : Promise.resolve()), bagli: () => Boolean(discord?.owner) }, ulasma: () => ulasma, ortam: () => rhythm?.ortam || 'normal',
    // Sesli cevap (Telegram): ElevenLabs sesi kuruluysa ve sahibi kapatmadiysa; MP3
    // Kendiliginden sesli soylemek: sahibi son 2 dk icinde klavye/fareye dokunduysa (basinda) ve sessiz saat degilse
    sesliUygun: () => {
      const idle = rhythm?.idle;
      if (idle == null) return { ok: false, neden: 'bilgisayar başında olup olmadığını bilmiyorum' };
      if (idle >= 120) return { ok: false, neden: `${Math.round(idle / 60)} dakikadır bilgisayar başında değil` };
      if (gate?.inQuietHours?.()) return { ok: false, neden: 'sessiz saat' };
      return { ok: true };
    },
    sesliCevap: () => { const v = settings.get(); return elevenReady(v.voice) && v.ses.sesliCevap ? (t) => elevenSpeech({ key: v.voice.elevenKey, voiceId: v.voice.elevenVoice, model: v.voice.elevenModel, text: t, format: 'mp3_44100_64', onUsage: (n) => countEleven(app.store, n) }) : null; } });
  const gate = new Gate({ store, say, permsFile: path.join(dataDir, 'yetkiler.json') });
  const arama = new Arama({ ref: app });
  ulasma = new Ulasma({ ref: app, gate, speak, telegram: () => (telegram?.owner ? telegram : null), ortam: () => rhythm?.ortam || 'normal', arama });
  // Ayarlar'daki "Beni ara (deneme)": sahibin kendi istegi; gunluk sinira sayilir
  app.aramaDene = () => arama.ara('Bu bir deneme araması. Acil bir durumda seni böyle arayacağım.', { deneme: true });
  gate.perms();
  // "sus" (sohbetten, arayuzden, TUI'den; hepsi gate.setMuted'tan gecer) calan sesi de keser
  const setMuted = gate.setMuted.bind(gate);
  // Sesli soyledigi seyin hemen ardindan "sus": o soz gereksiz sayilir (dogal tepkiden ogrenme)
  gate.setMuted = (v) => { setMuted(v); if (v) { stopSpeaking(); try { bildirimKarnesi.susTepkisi(app.store); } catch { /* */ } } };
  const mind = new Mind({ store, bus, llm, gate, say, projeSecici: env.SENESCHAL_PROJE !== '0' });
  const email = new Email({ settings, bus, store, kapi, onStatus: (s) => { status.email = s; bus.ui({ type: 'status', status }); } });
  const calendar = new Calendar({ settings, bus, store, onStatus: (s) => { status.calendar = s; bus.ui({ type: 'status', status }); } });
  // Coken sunucu kendiliginden yeniden baglanir; durum arayuze gider
  const mcp = new Mcp({ surum: VERSION, onDegisti: (d) => { status.mcp = d; bus.ui({ type: 'status', status }); } });
  gate.services = { email, calendar, kapi, mcp, settings };
  // Sahibinin unutturdugu sey gunluk yedeklerde de kalmaz
  gate.services.unutuldu = () => { try { yedekleriYenile(app.store, dataDir); } catch (e) { log.warn('Yedek:', e.message); } };
  // Bagli MCP sunucularinin salt okunur araclarini izler: yeni ogeler olay olur (sus acikken durur)
  const mcpIzle = new McpIzleme({ bus, store: { get: (k, d) => store.get(k, d), set: (k, v) => store.set(k, v) }, mcp, liste: () => settings.get().mcp.izle, dakika: () => settings.get().mcp.izleDakika, susuk: () => gate.muted, onStatus: (d) => { status.mcpIzle = d; bus.ui({ type: 'status', status }); } });
  // Sahibinin su anki hali (zihin kanal secerken bakar): basinda mi, ortam (sunum/toplanti)
  // odak: ayni uygulamada en az 20 dk (mind/mola.js); "molada soyle" sozleri bunu bekler
  let odakDurum = null;
  const odakNe = () => (mola.odaktaMi(odakDurum, Date.now()) ? { app: odakDurum.app, dk: Math.round((Date.now() - odakDurum.since) / 60e3) } : null);
  gate.services.yer = { idle: () => rhythm?.idle ?? null, ortam: () => rhythm?.ortam || 'normal', odak: odakNe, birak: (b) => mola.birak(app.store, b), oturum: () => odak.oturumMetni(app.store) };
  // Yarim dakikada bir: odak izlenir; mola gelince (uygulama degisti, ara verdi, kalkti) ya da suresi dolunca bekleyen sozler soylenir
  const molaTik = ({ uyku = true } = {}) => {
    const p = rhythm?.presence;
    if (!p) return;
    const now = Date.now();
    const r = mola.odakAdim(odakDurum, { now, idle: p.idle, app: p.app, uyku });
    odakDurum = r.odak;
    // Yetki kapisindaki gibi: "sus"ta ve sessiz saatte bekleyen soz soylenmez (kaybolmaz, uygun ana kadar bekler)
    if (mola.tutulsunMu(gate)) return;
    // Odak oturumu surerken hicbir bekleyen soylenmez; bitince biriken tek mesajla (basinda oturumun adi)
    if (odak.aktif(app.store)) return;
    const biten = odak.bitmis(app.store) || null;
    if (biten) {
      odak.bitir(app.store);
      const al = mola.teslimAl(app.store, { mola: true, now });
      if (al.length) {
        const bb = mola.birlestir(al, D(`"${biten.mod}" bitti; bu sürede:`, `"${biten.mod}" is over; meanwhile:`));
        const mesaj = al.length === 1 ? `${D(`"${biten.mod}" bitti.`, `"${biten.mod}" is over.`)} ${bb.mesaj}` : bb.mesaj;
        say(mesaj, { urgency: 'normal', ...(bb.olay ? { olay: bb.olay } : {}) }).catch(() => {});
      }
      bus.ui({ type: 'refresh' });
      return;
    }
    const b = mola.birlestir(mola.teslimAl(app.store, { mola: r.mola || !mola.odaktaMi(odakDurum, now), now }));
    if (b) {
      say(b.mesaj, { urgency: 'normal', ...(b.yol === 'sesli' ? { yol: 'sesli' } : {}), ...(b.olay ? { olay: b.olay } : {}) }).catch(() => {});
    }
  };
  const molaZaman = setInterval(() => molaTik(), 30e3);
  molaZaman.unref?.();
  app.molaTik = molaTik; // simulasyon: bekleyen sozler sahte saatle elle teslim edilir
  // Aklindan gecen icin: sahibi basinda mi, kac dakikada bir
  mind.presence = () => rhythm?.presence ?? null;
  mind.museMinutes = () => settings.get().museMinutes;
  mind.dataDir = dataDir; // sohbete eklenen gorseller
  // Gorunum degisince arayuz ve pet yeni cizimi alir
  // Ekrani gormek: pet araciligiyla (bkz. hands/screen.js)
  // Kod isi: kodlama aracina devredilir, arka planda calisir; bitince olay olur (hands/kod.js)
  gate.services.kod = {
    ayar: () => settings.get().kod || {},
    baslat: ({ klasor, gorev }) => {
      const arac = kodSecili(settings.get().kod || {});
      if (!arac) return null;
      return kodBaslat({
        arac, klasor, gorev, dataDir, ui: (p) => bus.ui(p),
        bitti: (r) => bus.publish({ source: 'kod', kind: r.durum, data: { id: r.id, dal: r.dal, dosyalar: r.dosyalar.slice(0, 50) },
          text: `Kod işi #${r.id} ${r.durum === 'bitti' ? 'bitti' : 'başarısız'}: ${r.klasor}${r.dal ? ` (dal ${r.dal}, çalışma kopyası ${r.calismaKopyasi})` : ''}; ${r.dosyalar.length} dosya değişti.${r.hata ? ` Hata: ${r.hata}` : ''}${r.ozet ? ` Aracın özeti: ${r.ozet}` : ''}` }),
      });
    },
  };
  gate.services.screen = new ScreenBridge(bus);
  // Kendi tarayicisi: ilk kullanimda acilir, 10 dk bos kalinca kapanir
  gate.services.tarayici = new Tarayici({ profil: profilYolu(dataDir), exe: () => findBrowser(env), bildir: (d) => bus.ui({ type: 'tarayici', ...d }) });
  gate.services.look = { changed: () => bus.ui({ type: 'look', ...lookView(app.store) }) };

  let watcher = null;
  let clock = null;
  let rhythm = null;
  let notes = null;
  // Windows bildirimleri (sahibi acar). WhatsApp bagliyken onun bildirimleri zaten kendi yolundan gelir.
  function startNotifications() {
    notes?.stop();
    notes = null;
    status.notifications = { ok: null, error: null };
    const cfg = settings.get().notifications;
    if (!cfg.enabled || process.platform !== 'win32' || env.SENESCHAL_BILDIRIM === '0') { bus.ui({ type: 'status', status }); return; }
    notes = new WindowsNotifications({
      bus, store: app.store,
      skip: () => [...settings.get().notifications.skipApps, ...(settings.get().whatsapp.enabled ? ['WhatsApp'] : [])],
      onStatus: (s) => { status.notifications = s; bus.ui({ type: 'status', status }); },
      gelistirme: (ev) => gelistirmeBildirimi(app.store, ev, { basinda: basindaMi(rhythm?.idle) }),
    });
    notes.start();
  }
  Object.assign(app, { settings, store, bus, kapi, llm, gate, mind, email, calendar, status, dataDir, ulasma, version: VERSION, kilit: kilitKur(dataDir) });
  Object.defineProperty(app, 'telegram', { get: () => telegram });
  Object.defineProperty(app, 'discord', { get: () => discord });

  // Yerel Ollama kapaliysa baslatmayi dene (en fazla 10 dakikada bir)
  let ollamaTriedAt = 0;
  async function wakeOllama(h) {
    const cfg = settings.get().llm;
    if (h.ok || cfg.provider !== 'ollama' || !/ulaşılamıyor/.test(h.error || '')) return h;
    if (!isLocalUrl(cfg.ollamaUrl || 'http://127.0.0.1:11434') || Date.now() - ollamaTriedAt < 10 * 60e3) return h;
    ollamaTriedAt = Date.now();
    // Sadece uygulamaya verilen ortam: testler kendi ortamlarini verir, gercek Ollama'yi baslatmazlar
    if (!startOllama({ exe: findOllama(env) })) return h;
    log.info('Ollama kapalıydı; başlatıldı, bekleniyor…');
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const again = await llm.health();
      if (again.ok || !/ulaşılamıyor/.test(again.error || '')) return again;
    }
    return { ...h, error: `${h.error} (Başlatmayı denedim ama açılmadı.)` };
  }

  async function checkModel() {
    const h = await wakeOllama(await llm.health());
    status.model = { ok: h.ok, error: h.error || null, models: h.models || null, name: llm.name, at: Date.now() };
    bus.ui({ type: 'status', status });
    if (!h.ok) log.warn('Model:', h.error);
    // Model ulasilabilir: kesintide birikenleri beklemeden ele al
    else if (mind.backoff || store.get('cevapsiz', []).length) mind.resume().catch((e) => log.warn('Devam:', e.message));
    return status.model;
  }

  // Kendiliginden bildirime sahibinin tepkisi (panel ya da Telegram). Acil mesaja tepki "gordum" da sayilir.
  app.mesajTepki = (id, tepki) => {
    const r = bildirimKarnesi.kaydet(app.store, id, tepki);
    ulasma.isaret();
    if (r.ulasma != null) ulasma.gordum(r.ulasma, 'tepki');
    bus.ui({ type: 'refresh' });
    return r;
  };

  // Telegram izin dugmesi: sure, "sus" ve yetki kapida (gate.karar -> onayDenetle) denetlenir
  async function telegramKarar({ karar, id }) {
    const r = await gate.karar(id, karar);
    bus.ui({ type: 'refresh' });
    return { ok: r.ok, durum: r.durum, text: r.metin };
  }

  function startTelegram() {
    telegram?.stop();
    telegram = null;
    gate.services.telegram = null;
    const token = settings.get().telegram.token;
    status.telegram = { ok: null, error: null, bot: null };
    if (!token) return;
    telegram = new Telegram({ token, store: app.store, bus, inbox: path.join(dataDir, 'gelen'), onMessage: (t) => mind.hear(t, 'telegram'), onGuest: misafir('telegram'), onCallback: telegramKarar, onGordum: (id) => { ulasma.gordum(id, 'telegram'); bus.ui({ type: 'refresh' }); }, onTepki: (id, tepki) => app.mesajTepki(id, tepki),
      // Sesli mesaj yaziya (ElevenLabs anahtari varsa; Ayarlar > Ses > Okuma)
      transcribe: (file) => (settings.get().ses.yaziyaCevir ? yaziyaCevir({ settings, store: app.store, file }) : null) });
    telegram.onStatus = (s) => { status.telegram = s; bus.ui({ type: 'status', status }); };
    telegram.start();
    gate.services.telegram = telegram;
  }

  // Misafir sohbeti (mind/misafir.js): ayar kapaliysa kanal eski davranisa doner (cevap yok, sahibine haber)
  // Yeni misafir: sahibi bilir (say: sohbet gecmisine girer, sahibi "onu yakin yap" diyebilir)
  function misafir(kanal) {
    return async (m) => {
      if (!settings.get().misafir?.acik) return { kapali: true };
      const r = await misafirTuru({ llm, store: app.store, bus, gate, kanal, ...m, durum: misafirDurum });
      if (r.yeni) {
        const kim = `${r.misafir.ad}${r.misafir.kullanici && r.misafir.kullanici !== r.misafir.ad ? ` (@${r.misafir.kullanici})` : ''}`;
        const hassas = YABANCI_ISTEK.test(m.metin) ? D(' Şifre, kimlik ya da ödeme bilgisi istiyor: dolandırıcılık olabilir.', ' They are asking for a password, ID or payment details: this may be a scam.') : '';
        await say(D(`${kanal === 'discord' ? 'Discord' : 'Telegram'}'da ${kim} bana yazdı: "${m.metin.replace(/\s+/g, ' ').slice(0, 140)}". Yabancı olarak konuşuyorum, senin hakkında bir şey bilmiyor.`, `${kim} wrote to me on ${kanal === 'discord' ? 'Discord' : 'Telegram'}: "${m.metin.replace(/\s+/g, ' ').slice(0, 140)}". I'm treating them as a stranger; they know nothing about you.`) + hassas, { urgency: 'normal', kind: 'mesaj' })
          .then(() => { if (hassas) r.hassasBildirildi = true; }, () => {}); // kanal ayni istegi ikinci bildirimle soylemez
      }
      return r;
    };
  }
  // Seviyenin izin verdigi kadar: musaitlik (bilgisayar basinda mi, odakta mi, su an takvimde bir sey var mi) ve bugunku program
  function misafirDurum() {
    const now = Date.now();
    const yer = gate.services.yer;
    let idle = null;
    let odakVar = false;
    try { idle = yer?.idle?.() ?? null; odakVar = Boolean(yer?.odak?.()); } catch {}
    const gunBas = gunBasi(now);
    const bugun = (calendar.range(gunBas, yerelIleri(gunBas, { gun: 1 }) - 1) || []).map((e) => ({ baslik: e.title || e.summary || 'Etkinlik', start: e.start, end: e.end }));
    return { basinda: idle != null && idle < 120, odak: odakVar, simdi: bugun.filter((e) => e.start <= now && e.end >= now), bugun };
  }

  // Discord: yalniz DM, sahibi botun uygulamasinin sahibi (channels/discord.js)
  function startDiscord() {
    discord?.stop();
    discord = null;
    gate.services.discord = null;
    const token = settings.get().discord.token;
    status.discord = { ok: null, error: null, bot: null };
    if (!token) return;
    discord = new Discord({ token, store: app.store, bus, inbox: path.join(dataDir, 'gelen'), onMessage: (t) => mind.hear(t, 'discord'), onGuest: misafir('discord'),
      transcribe: (file) => (settings.get().ses.yaziyaCevir ? yaziyaCevir({ settings, store: app.store, file }) : null) });
    discord.onStatus = (s) => { status.discord = s; bus.ui({ type: 'status', status }); };
    discord.start();
    gate.services.discord = discord;
  }

  // WhatsApp (resmi degil; sahibi Ayarlar'dan acar). QR arayuze resim olarak gider.
  async function startWhatsApp() {
    clearTimeout(waRetry);
    waRetry = null;
    const old = whatsapp;
    whatsapp = null;
    gate.services.whatsapp = null;
    await old?.stop();
    status.whatsapp = { ok: null, error: null };
    bus.ui({ type: 'status', status });
    if (!settings.get().whatsapp.enabled) return;
    const wa = new WhatsApp({
      dataDir, bus, store: app.store, inbox: path.join(dataDir, 'gelen'), env, kapi,
      blocked: () => settings.get().whatsapp.blocked,
      onStatus: async (s) => {
        if (whatsapp !== wa) return;
        let qrImg = null;
        if (s.qr) { try { qrImg = await (await import('qrcode')).default.toDataURL(s.qr, { margin: 1, width: 240 }); } catch { /* QR cizilemedi */ } }
        status.whatsapp = { ok: s.ok, error: s.error, me: s.me, syncing: s.syncing, qrImg };
        bus.ui({ type: 'status', status });
        if (s.ok === true) waFails = 0;
        // Eslesene ya da sahibi vazgecene kadar yeniden dener; her basarisizlikta bekleme uzar
        // (eskiden 2 sn'de bir yeniden baslatiyordu: her seferinde yeni bir tarayici, takilinca yuzlerce)
        if (s.ok === false && !waRetry) {
          const stuck = /hazır olmadı/.test(s.error || '');
          const wait = waBackoff(waFails++, stuck);
          if (waFails > 1) log.warn(`WhatsApp: ${waFails}. deneme başarısız; ${Math.round(wait / 1000)} sn sonra yeniden.`);
          waRetry = setTimeout(() => { waRetry = null; if (whatsapp === wa && settings.get().whatsapp.enabled) startWhatsApp(); }, wait);
          waRetry.unref?.();
        }
      },
    });
    whatsapp = wa;
    gate.services.whatsapp = wa;
    wa.start().catch((e) => log.warn('WhatsApp:', e.message));
  }
  // Ayarlar'daki sohbet listesi (engellemek icin): ad, grup mu, engelli mi
  app.whatsappChats = async () => {
    const blocked = settings.get().whatsapp.blocked;
    if (!whatsapp?.state?.ok) return { ok: false, chats: [], blocked };
    const chats = (await whatsapp.listChats()).filter((c) => !c.id.endsWith('@newsletter') && !c.id.endsWith('@broadcast'))
      .map((c) => ({ id: c.id, name: c.name, isGroup: c.isGroup, t: c.t, blocked: whatsapp.isBlocked(c.id, c.name) }));
    return { ok: true, chats, blocked };
  };
  app.whatsappBlock = ({ id, name, on }) => {
    // Ayni kimlik ya da ayni adli kimliksiz kayit yenilenir/kalkar; baska kisilerin kayitlarina dokunulmaz
    const n = norm(name);
    const list = settings.get().whatsapp.blocked.filter((c) => (c.id ? c.id !== id : !n || norm(c.name) !== n));
    if (on) list.push({ id, name });
    settings.update({ 'whatsapp.blocked': list });
    return { ok: true, blocked: settings.get().whatsapp.blocked };
  };
  // Kapinin raporu: kac kisi kapali, kac olay atildi (sadece sayilar)
  app.kapiRapor = () => kapi.rapor();
  app.whatsappLogout = async () => { try { await whatsapp?.client?.logout(); } catch { /* zaten cikmis */ } settings.update({ whatsapp: { enabled: false } }); };

  // MCP sunuculari (sahibinin ekledikleri): ayar degisince bastan kurulur
  async function startMcp() {
    if (env.SENESCHAL_MCP === '0') return;
    const { sunucular, anahtarlar } = settings.get().mcp;
    const anahtarEnv = anahtarlariCoz(anahtarlar); // 'env' adi fonksiyonun ortam parametresini golgeliyordu (MCP hic baslamiyordu)
    const tanim = satirlariCoz(sunucular).map((t) => ({ ...t, env: anahtarEnv[t.ad] || {} }));
    status.mcp = tanim.map((t) => ({ ad: t.ad, ok: null, hata: null, arac: 0 }));
    bus.ui({ type: 'status', status });
    status.mcp = await mcp.kur(tanim);
    bus.ui({ type: 'status', status });
    mcpIzle.start();
  }
  app.restartMcp = startMcp;

  function startSenses() {
    watcher?.close();
    clock?.stop();
    rhythm?.stop();
    const cfg = settings.get();
    const dirs = cfg.watchDirs.length ? cfg.watchDirs.filter((d) => fs.existsSync(d)) : defaultDirs({});
    watcher = watchFiles({ bus, dirs });
    // Ritim: gune baslama, uzun aradan donus, aksam (Windows; testlerde kapali)
    rhythm = env.SENESCHAL_RITIM === '0' ? null : startRhythm({ bus, store, gizle: (a) => kapi.konu(a), yokken: (since) => yokkenOzeti(app.store, since) });
    clock = startClock({ bus, store, minutes: cfg.pulseMinutes, idle: () => rhythm?.idle ?? null });
  }

  let dilim = settings.oku('genel.saatDilimi');
  settings.on('change', (keys) => {
    log.info('Ayar değişti:', keys.join(', '));
    if (keys.includes('genel.saatDilimi')) {
      const yeni = settings.oku('genel.saatDilimi');
      try { dilimeTasi(store, dilim, yeni); } catch (e) { log.warn('Saat dilimi taşınamadı:', e.message); }
      dilim = yeni;
    }
    if (keys.some((k) => k.startsWith('llm.'))) { llm.set(createProvider(settings.get().llm)); checkModel(); }
    if (keys.includes('genel.dil')) tohumDili(store, settings.get().genel?.dil);
    if (keys.includes('telegram.token')) startTelegram();
    if (keys.includes('discord.token')) startDiscord();
    if (keys.includes('whatsapp.enabled')) startWhatsApp();
    if (keys.includes('watchDirs') || keys.includes('pulseMinutes')) startSenses();
    if (keys.some((k) => k.startsWith('email.'))) email.start();
    if (keys.some((k) => k.startsWith('notifications.'))) startNotifications();
    if (keys.some((k) => k.startsWith('calendar.'))) calendar.start();
    if (keys.some((k) => k.startsWith('mcp.'))) startMcp().catch((e) => log.warn('MCP:', e.message));
    bus.ui({ type: 'refresh' });
  });

  // Kanallari yeniden baslat (Hermes'teki "Restart Gateway"): uygulamayi kapatmadan baglantilari bastan kurar
  app.restartChannels = async () => {
    log.info('Kanallar yeniden başlatılıyor');
    startMcp().catch((e) => log.warn('MCP:', e.message));
    startTelegram();
    startDiscord();
    waFails = 0;
    await startWhatsApp();
    email.start();
    startNotifications();
    calendar.start();
    checkModel();
    bus.ui({ type: 'status', status });
    return { ok: true };
  };

  app.watchedDirs = () => watcher?.dirs || [];
  app.ortam = () => rhythm?.ortam || 'normal';
  app.ritim = () => rhythm; // simulasyon: ritmin tikini sahte saatle elle calistirir
  app.pulse = () => clock?.beat?.();
  app.checkModel = checkModel;
  // Abonelikle giris (Ayarlar > Model): giris ya da cikis olunca saglayici yeniden kurulur
  // Uygulama ici guncelleme (core/guncelleme.js): denetimi main.js baslatir (testlerde ag istegi olmasin)
  app.guncelleme = guncellemeKur({ surum: VERSION, paket: Boolean(process.env.SENESCHAL_PAKET_EXE), acik: () => settings.get().guncelleme?.denetle !== false, onDegisti: (s) => bus.ui({ type: 'guncelleme', durum: s }) });
  app.oauth = {
    chatgpt: chatgptGiris({ onDegisti: () => { llm.set(createProvider(settings.get().llm)); checkModel(); bus.ui({ type: 'refresh' }); } }),
    copilot: copilotGiris({ onDegisti: () => { llm.set(createProvider(settings.get().llm)); checkModel(); bus.ui({ type: 'refresh' }); } }),
  };

  // Disa aktarma: sahibinin butun verisi, okunabilir JSON. Yalniz sahibinin acik onayiyla ("AKTAR"; sifirlamadaki desen)
  app.exportData = ({ onay } = {}) => {
    if (onay !== EXPORT_ONAY) throw Object.assign(new Error('Onay metni eksik'), { code: 400 });
    return exportAll();
  };
  const exportAll = () => ({
    seneschal: VERSION,
    alindi: new Date().toISOString(),
    kimlik: identity(store),
    hafiza: store.allMemories(),
    konusma: store.db.prepare('SELECT * FROM messages ORDER BY id').all(),
    olaylar: store.db.prepare('SELECT * FROM events ORDER BY id').all(),
    eylemler: store.db.prepare('SELECT * FROM actions ORDER BY id').all(),
    notlar: store.db.prepare('SELECT * FROM intentions ORDER BY id').all(),
    beklentiler: tumBeklentiler(store),
    iliskiler: iliskiListesi(store),
    beceriler: store.get('beceriler', {}),
    gundem: store.db.prepare('SELECT * FROM agenda ORDER BY id').all(),
    konusmalar: store.db.prepare('SELECT * FROM konusmalar ORDER BY id').all(),
    oturumlar: store.db.prepare('SELECT * FROM oturumlar ORDER BY id').all(),
  });

  // Sifirlama: varsayilan olarak veri silinmez, yedege tasinir; yeni ve adsiz bir Seneschal dogar.
  // kalici: kisilik verisi, ayna dosyalari, gelen ekler ve eski yedekler geri donussuz silinir (ayarlar ve kanal baglantilari kalir).
  app.reset = ({ kalici = false } = {}) => veriDegistir({ kalici });
  // yedek: yerine konacak veritabani dosyasi (geri yukleme). Su anki veri yine kenara alinir, geri donulebilir.
  function veriDegistir({ kalici = false, yedek = null }) {
    const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}${yedek ? '-geri' : ''}`;
    const backup = kalici ? null : path.join(dataDir, 'yedekler', stamp);
    if (backup) fs.mkdirSync(backup, { recursive: true });
    // Yeniden dogan kisiliktir, sahip degil: sahibin kanal baglantilari ve okunmus e-posta isareti korunur
    const korunan = store.db.prepare("SELECT key, value FROM state WHERE key IN ('telegram_owner', 'discord_owner') OR key LIKE 'email_last_uid:%'").all();
    store.db.close();
    app.ayna?.stop?.();
    // Ayna dosyalari da gider: kalsalar yeni veritabanina "sahibinin duzenlemesi" diye geri okunurlardi
    // Geri yuklemede yetkiler degismez: eski yedek bugunku izinleri acamaz
    const ogeler = ['seneschal.db', 'seneschal.db-wal', 'seneschal.db-shm', ...(yedek ? [] : ['yetkiler.json']), 'iliskiler', 'beklentiler.md', ...(kalici ? ['gelen', 'yedekler'] : [])];
    for (const f of ogeler) {
      const src = path.join(dataDir, f);
      if (!fs.existsSync(src)) continue;
      if (kalici) fs.rmSync(src, { recursive: true, force: true, maxRetries: 3 });
      else fs.renameSync(src, path.join(backup, f));
    }
    // Gunlukler de kisisel metin tasir: kalici silmede dosyalar bosaltilir (klasor kalir, kayit yazmaya devam eder)
    const logs = path.join(dataDir, 'logs');
    if (kalici && fs.existsSync(logs)) for (const f of fs.readdirSync(logs).filter((x) => x.includes('.log'))) fs.rmSync(path.join(logs, f), { force: true });
    if (yedek) fs.copyFileSync(yedek, path.join(dataDir, 'seneschal.db'));
    store = openDb(path.join(dataDir, 'seneschal.db'));
    if (yedek) gecmisiKapat(store);
    for (const { key, value } of korunan) store.db.prepare('INSERT OR REPLACE INTO state (key, value) VALUES (?, ?)').run(key, value);
    seedMemory(store); tohumDili(store, settings.get().genel?.dil);
    for (const o of [bus, gate, mind, app, email, calendar]) o.store = store;
    gate.perms();
    startSenses();
    startTelegram();
    startDiscord();
    startNotifications();
    if (app.ayna && env.SENESCHAL_AYNA !== '0') app.ayna = ayna.baslat({ app, dataDir, bus });
    log.info(yedek ? `Yedekten geri yüklendi; önceki veri: ${backup}` : kalici ? 'Kalıcı olarak sıfırlandı.' : `Sıfırlandı; yedek: ${backup}`);
    bus.ui({ type: 'refresh' });
    return backup;
  }
  // Yedek alindiktan sonra zamani gelmis isler geri yuklenince topluca calismasin: hatirlatmalar o gun zaten gitti
  function gecmisiKapat(s) {
    const now = s.now();
    for (const it of s.dueIntentions(now)) {
      let sonraki = it.tekrar ? sonrakiTekrar(it.due, it.tekrar) : null;
      while (sonraki && sonraki <= now) sonraki = sonrakiTekrar(sonraki, it.tekrar);
      if (sonraki && !(it.bitis && sonraki > it.bitis)) s.db.prepare('UPDATE intentions SET due = ? WHERE id = ?').run(sonraki, it.id);
      else s.finishIntention(it.id);
    }
    s.db.prepare("UPDATE events SET status = 'not_edildi' WHERE status IN ('yeni', 'sus_bekliyor')").run();
    s.db.prepare("UPDATE actions SET status = 'reddedildi', result = 'Yedekten geri yüklendi; onay geçersiz.' WHERE status = 'onay_bekliyor'").run();
    s.set('cevapsiz', []);
  }
  app.yedekler = () => yedekListesi(dataDir);
  app.geriYukle = (id) => {
    const dosya = yedekYolu(dataDir, id);
    if (!saglamMi(dosya)) throw Object.assign(new Error('Yedek dosyası bozuk'), { code: 400 });
    // Kaynak once kopyalanir: ayni anda gunluk temizlik onu silse de geri yukleme yarim kalmaz
    const gecici = path.join(dataDir, 'yedekler', 'geri.tmp');
    fs.copyFileSync(dosya, gecici);
    try { return veriDegistir({ yedek: gecici }); } finally { fs.rmSync(gecici, { force: true }); }
  };

  app.start = async () => {
    // Once HTTP portu: ikinci kopya EADDRINUSE ile burada duser; calisan kopyanin eylemlerine dokunmaz, kanal/Chromium acmaz
    if (web) app.server = await startWeb({ port, host, app, ...(env.SENESCHAL_OZEL ? { ozelDir: env.SENESCHAL_OZEL } : {}) });
    try { const n = store.yaridaKalanlariKapat(); if (n) log.warn(`${n} yarıda kalan eylem hataya çevrildi.`); } catch (e) { log.warn('Yarıda kalan eylemler:', e.message); }
    startSenses();
    startTelegram();
    startDiscord();
    startWhatsApp();
    email.start();
    startNotifications();
    calendar.start();
    startMcp().catch((e) => log.warn('MCP:', e.message));
    mind.start();
    // Markdown aynasi: data/iliskiler/*.md ve data/beklentiler.md (sahibi okur, iliskileri elle duzeltebilir)
    if (env.SENESCHAL_AYNA !== '0') app.ayna = ayna.baslat({ app, dataDir, bus });
    const ilkDenetim = checkModel().catch(() => {});
    app.healthTimer = setInterval(checkModel, 5 * 60e3);
    // Kademeli ulasma: 30 sn'de bir (acik zincir yoksa hicbir sey yapmaz)
    const baslangic = Date.now();
    app.ulasmaTimer = setInterval(() => {
      // "Haber yok": sahibin kurduysa (varsayilan kapali) uzun sessizlikte bir kez acil "iyi misin?"
      // "sus" acikken (or. tatil) sorulmaz; sessizlik sus kalkinca yeniden sayilir
      ulasma.canli();
      if (gate.muted) ulasma.isaret();
      else try { const m = ulasma.habersiz({ baslangic }); if (m) say(m, { urgency: 'acil' }).catch((e) => log.warn('Haber yok:', e.message)); } catch (e) { log.warn('Haber yok:', e.message); }
      ulasma.tick().then((r) => { if (r.length) bus.ui({ type: 'refresh' }); }).catch((e) => log.warn('Ulaşma:', e.message));
      if (!gate.muted) gelistirmeHatirlat(app.store, { basinda: basindaMi(rhythm?.idle), say }).catch((e) => log.warn('Geliştirme hatırlatması:', e.message));
    }, 30e3);
    app.ulasmaTimer.unref?.();
    // Bakim: gunde bir (acilista ve 6 saatte bir kontrol)
    const bakim = () => {
      try { const y = gunlukYedek(app.store, dataDir); if (y) log.info('Yedek:', path.basename(y)); } catch (e) { log.warn('Yedek:', e.message); }
      try { const r = tidyIfDue(app.store); if (r) log.info('Bakım:', JSON.stringify(r)); const g = settings.get().oturum?.otoArsivGun || 0; if (g) { const n = app.store.archiveIdle(g); if (n) log.info('Oturum arşivi:', n); } } catch (e) { log.warn('Bakım:', e.message); }
    };
    bakim();
    app.tidyTimer = setInterval(bakim, 6 * 3600e3);
    app.tidyTimer.unref?.();
    app.healthTimer.unref?.();
    // Acilis: bos sohbet ve sesli/yazili selam (yalniz gercek calismada; testler ve oyun alani istemez)
    if (selam && env.SENESCHAL_SELAM !== '0') acilisSelami({ store: app.store, llm, say, log, hazir: ilkDenetim }).catch((e) => log.warn('Açılış selamı:', e.message));
    if (kurtarilan) say(D(`Veritabanım bozulmuştu; ${new Date(kurtarilan.ts).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} yedeğinden devam ediyorum. Sonrasında konuştuklarımız eksik olabilir.`, `My database was damaged; I'm continuing from the backup of ${new Date(kurtarilan.ts).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Anything we discussed after that may be missing.`), { urgency: 'normal' }).catch((e) => log.warn('Kurtarma haberi:', e.message));
    log.info(`${identity(store).ad || 'Yeni bir Seneschal (henüz adı yok)'} uyandı → http://${host}:${port} (model: ${llm.name})`);
    return app;
  };

  // Kapanis: her parca ayri ve zaman sinirli; biri takilsa ya da hata verse digerleri ve DB kapanisi calisir
  app.stop = async () => {
    // Toplam butce (varsayilan 8 sn): adim sureleri kalan butceyle sinirlanir; DB kapanisi her durumda butce icinde calisir
    const bitis = Date.now() + kapanisButcesi;
    const adim = async (ad, fn, ms = 1000) => {
      ms = Math.max(0, Math.min(ms, bitis - Date.now() - 200));
      let t;
      try { await Promise.race([Promise.resolve().then(fn), new Promise((r) => { t = setTimeout(() => { log.warn(`Kapanış: ${ad} ${ms / 1000} sn içinde bitmedi.`); r(); }, ms); })]); }
      catch (e) { log.warn(`Kapanış: ${ad}:`, e?.message); }
      finally { clearTimeout(t); }
    };
    try {
      await adim('web', () => new Promise((r) => {
        if (!app.server) return r();
        app.server.close(() => r());
        app.server.endStreams?.();
        app.server.closeAllConnections?.();
      }), 2000);
      await adim('zihin', () => mind.stop(), 2000);
      await adim('md aynası', () => { app.ayna?.simdi(); app.ayna?.stop(); });
      clearInterval(app.healthTimer);
      clearInterval(app.tidyTimer);
      clearInterval(app.ulasmaTimer);
      clearInterval(molaZaman);
      clearTimeout(waRetry);
      await adim('dosya izleme', () => watcher?.close());
      await adim('saat', () => clock?.stop());
      await adim('ritim', () => rhythm?.stop());
      await adim('telegram', () => telegram?.stop());
      await adim('discord', () => discord?.stop());
      await adim('whatsapp', () => whatsapp?.stop());
      await adim('tarayıcı', () => gate.services.tarayici?.kapat(), 3000);
      await adim('e-posta', () => email.stop());
      await adim('bildirimler', () => notes?.stop());
      await adim('takvim', () => calendar.stop());
      await adim('mcp izleme', () => mcpIzle.stop());
      await adim('mcp', () => mcp.durdur());
    } finally {
      try { store.db.close(); } catch { /* zaten kapali */ }
    }
  };

  return app;
}
