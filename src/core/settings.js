// Ayarlar: varsayilan < data/ayarlar.json < ortam degiskenleri (.env). Ortamdan gelenler arayuzde kilitli gorunur.
// Gizli degerler dosyada sifreli durur, arayuze asla tam hali gonderilmez.
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { protect, unprotectMany, mask } from './secret.js';
import { anahtarlariCoz } from '../hands/mcp-anahtar.js';
import { norm } from './kapi.js';

export const DEFAULTS = {
  llm: { provider: 'ollama', ollamaUrl: 'http://127.0.0.1:11434', ollamaModel: 'glm-5.3:cloud', ollamaFastModel: '', ollamaCodeModel: '', ollamaVisionModel: 'glm-5.3-flash:cloud', ollamaKey: '', anthropicKey: '', fastModel: 'claude-haiku-5-5', deepModel: 'claude-sonnet-5-5', openaiKey: '', openaiModel: '', openaiFastModel: '', openaiCodeModel: '', geminiKey: '', geminiModel: '', geminiFastModel: '', geminiCodeModel: '', chatgptModel: '', chatgptFastModel: '', chatgptCodeModel: '', copilotModel: '', copilotFastModel: '', copilotCodeModel: '' },
  // Abonelik girisleri (OAuth izinleri, JSON; sifreli). Ayarlar > Model'deki giris dugmesi yazar, sahibi elle girmez.
  oauth: { chatgpt: '', copilot: '' },
  telegram: { token: '' },
  discord: { token: '' },
  // Sahibinden baskasi Discord/Telegram'dan yazinca kahya gibi konusur (mind/misafir.js); kapaliyken cevap yok
  misafir: { acik: true },
  whatsapp: { enabled: false, blocked: [] },
  notifications: { enabled: false, skipApps: [] },
  calendar: { icalUrl: '', checkMinutes: 15 },
  watchDirs: [],
  pulseMinutes: 120,
  museMinutes: 15,
  voice: { speakUrgent: false, elevenKey: '', elevenVoice: '', elevenModel: 'eleven_v4_turbo' },
  email: { enabled: false, user: '', password: '', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 465, checkMinutes: 5 },
  oturum: { otoArsivGun: 0, araSaat: 3 }, // otoArsivGun 0 = kapali; araSaat: bu kadar sessizlikten sonra yeni konusma
  // Asagidakiler 2026-11-13'te ayar oldu (once kodda sabitti). Okuma: src/core/ayar.js ayar('bolum.alan')
  genel: { saatDilimi: 'Europe/Istanbul', ekNot: '', dil: 'tr' },
  bildirim: { sessizBas: '00:00', sessizBit: '07:00', acilSessizde: true, saatteEnFazla: 4, telegram: 'normal', discord: 'normal', windows: true },
  hafiza: { gecmisMesaj: 20, baglamAnisi: 12, oncekiOzet: 5, yansitmaSaat: 6, taramaGun: 1, taramaSaat: 4, olaySaklamaGun: 30, yariOmurGun: 7, esikCanlilik: 0.15, odakGun: 3 },
  model: { dusunme: 'normal', kodaGec: true, yedek: '', zamanAsimiSn: 180, adimSiniri: 8 },
  algi: { basindaSn: 600, dosyaBeklemeSn: 4, yokSay: ['.crdownload', '.tmp', '.part', '.lnk'] },
  takvim: { hatirlatDakika: 60 },
  // Gorunmezlik: pet ve panel ekran goruntusu, kayit ve paylasimda gorunmez (pet uygular; pet menusu de bunu degistirir)
  gizlilik: { paylasimGizli: true },
  // Gunde bir GitHub'daki son surume bakar (Ayarlar > Hakkinda)
  guncelleme: { denetle: true },
  // Calisma modlari: her satir "Ad: bu modda ne onemli" (mind/odak.js)
  odak: { modlar: [] },
  ses: { sinirKarakter: 600, dakikadaUretim: 20, yaziyaCevir: true, sesliCevap: true, sohbetDevam: true, uyanma: false, uyanmaBicim: [], uyanmaYazi: [], uyanmaAd: '', saatteSesli: 4, yaziMotoru: 'otomatik', whisperModel: 'turbo' },
  kanal: { dosyaSinirMb: 25, epostaKb: 300 },
  yetki: { mesajGunluk: 3, epostaGunluk: 5 },
  // Kademeli ulasma (SENESCHAL.md 4.1/3): acil mesaj gorulmezse sirayla; 0 dk = o adim kapali; kisi bos = son adim yok
  ulasma: { acik: true, telegramDk: 5, sesDk: 15, aramaDk: 10, kisi: '', kisiKanal: '', kisiDk: 45, habersizSaat: 0 },
  // Telefon aramasi (Twilio; channels/arama.js): yalniz sahibini arar, yalniz ulasma zincirinden
  arama: { sid: '', token: '', from: '', to: '', icerik: false, gunluk: 3 },
  // MCP sunuculari: her satir "ad: komut arg1 arg2" (hands/mcp.js). Sahibi ekler ya da zihin mcp_kur ile onerir.
  // anahtarlar (gizli): "ad.DEGISKEN=deger;ad2.D2=..." -> yalniz o sunucunun ortamina
  // izle: "sunucu.arac" ya da "sunucu.arac {json}" satirlari; salt okunur arac izleme araliginda cagrilir, yeni ogeler olay olur (senses/mcp-izle.js)
  mcp: { sunucular: [], anahtarlar: '', izle: [], izleDakika: 5 },
  // Sahibinin not kasasi (Obsidian/Markdown klasoru): salt okunur aranir (hands/notlar.js)
  notlar: { klasor: '' },
  // Internet aramasi: Brave Search API anahtari varsa o kullanilir (arama sayfalari otomatik istegi engelliyor)
  web: { braveKey: '' },
  // Kod isi (hands/kod.js): hangi kodlama araci ('' = kurulu olan ilki; 'kendi' = devretmez) ve izinli klasorler
  kod: { arac: '', alanlar: [] },
  // Konu kapisi (core/kapi.js): kendi kullanim izlerinde bu konular hic girmez
  mahremiyet: { yetiskin: true, konular: [] },
};

// Yeni ayarlarin dogrulamasi (tek tablo): int [min,max] | enum | time (SS:DD) | bool | text (en fazla) | list | tz
export const RULES = {
  'oturum.araSaat': { int: [1, 48] },
  'genel.saatDilimi': { tz: true }, 'genel.dil': { enum: ['tr', 'en'] },
  'genel.ekNot': { text: 800 },
  'bildirim.sessizBas': { time: true }, 'bildirim.sessizBit': { time: true },
  'bildirim.acilSessizde': { bool: true }, 'bildirim.windows': { bool: true },
  'bildirim.saatteEnFazla': { int: [1, 20] },
  'bildirim.telegram': { enum: ['normal', 'acil', 'hic'] },
  'bildirim.discord': { enum: ['normal', 'acil', 'hic'] },
  'misafir.acik': { bool: true },
  'hafiza.gecmisMesaj': { int: [4, 100] }, 'hafiza.baglamAnisi': { int: [0, 40] },
  'hafiza.oncekiOzet': { int: [0, 20] },
  'hafiza.yansitmaSaat': { int: [0, 72] }, 'hafiza.taramaGun': { int: [0, 30] }, 'hafiza.taramaSaat': { int: [0, 23] }, 'hafiza.olaySaklamaGun': { int: [7, 365] },
  'hafiza.yariOmurGun': { int: [1, 365] }, 'hafiza.esikCanlilik': { num: [0, 1] }, 'hafiza.odakGun': { int: [1, 30] },
  'model.dusunme': { enum: ['hizli', 'normal', 'derin'] }, 'model.kodaGec': { bool: true },
  'model.yedek': { enum: ['', 'ollama', 'anthropic', 'openai', 'gemini', 'chatgpt', 'copilot'] },
  'model.zamanAsimiSn': { int: [30, 600] }, 'model.adimSiniri': { int: [2, 24] },
  'algi.basindaSn': { int: [60, 3600] }, 'algi.dosyaBeklemeSn': { int: [1, 30] }, 'algi.yokSay': { list: 30 }, 'odak.modlar': { list: 10 },
  'takvim.hatirlatDakika': { int: [5, 1440] },
  'ses.sinirKarakter': { int: [100, 2000] }, 'ses.yaziyaCevir': { bool: true }, 'ses.yaziMotoru': { enum: ['otomatik', 'whisper', 'elevenlabs'] }, 'ses.whisperModel': { enum: ['turbo', 'small'] }, 'ses.sesliCevap': { bool: true }, 'ses.sohbetDevam': { bool: true }, 'ses.uyanma': { bool: true }, 'ses.uyanmaBicim': { list: 12 }, 'ses.uyanmaYazi': { list: 12 }, 'ses.uyanmaAd': { text: 12 }, 'gizlilik.paylasimGizli': { bool: true }, 'guncelleme.denetle': { bool: true }, 'ses.saatteSesli': { int: [0, 20] }, 'ses.dakikadaUretim': { int: [1, 60] },
  'kanal.dosyaSinirMb': { int: [1, 200] }, 'kanal.epostaKb': { int: [50, 5000] },
  'yetki.mesajGunluk': { int: [0, 20] }, 'yetki.epostaGunluk': { int: [0, 20] },
  'ulasma.acik': { bool: true }, 'ulasma.telegramDk': { int: [0, 120] }, 'ulasma.sesDk': { int: [0, 240] },
  'ulasma.aramaDk': { int: [0, 240] }, 'ulasma.habersizSaat': { int: [0, 168] },
  'arama.icerik': { bool: true }, 'arama.gunluk': { int: [0, 10] },
  'ulasma.kisi': { text: 80 }, 'notlar.klasor': { text: 400 }, 'kod.arac': { enum: ['', 'claude', 'codex', 'kendi'] }, 'kod.alanlar': { list: 20 }, 'mahremiyet.yetiskin': { bool: true }, 'mahremiyet.konular': { list: 100 }, 'ulasma.kisiKanal': { enum: ['', 'whatsapp'] }, 'ulasma.kisiDk': { int: [10, 720] },
};

export function checkRule(k, v) {
  const r = RULES[k];
  if (!r) return v;
  if (r.int) {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < r.int[0] || n > r.int[1]) throw new Error(`${r.int[0]}-${r.int[1]} arası tam sayı olmalı`);
    return n;
  }
  if (r.num) {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < r.num[0] || n > r.num[1]) throw new Error(`${r.num[0]}-${r.num[1]} arası sayı olmalı`);
    return n;
  }
  if (r.enum) { if (!r.enum.includes(v)) throw new Error('Geçersiz seçim'); return v; }
  if (r.bool) {
    if (v === true || v === 'true') return true;
    if (v === false || v === 'false') return false;
    throw new Error('Açık ya da kapalı olmalı');
  }
  if (r.time) { const s = String(v || '').trim(); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new Error('Saat SS:DD biçiminde olmalı'); return s; }
  if (r.text) return String(v ?? '').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').slice(0, r.text);
  if (r.list) return (Array.isArray(v) ? v : String(v).split(/[,;\n]/)).map((s) => String(s).trim()).filter(Boolean).slice(0, r.list);
  if (r.tz) { const s = String(v || '').trim(); try { new Intl.DateTimeFormat('tr-TR', { timeZone: s }); } catch { throw new Error('Bilinmeyen saat dilimi'); } return s; }
  return v;
}

const SECRETS = ['llm.anthropicKey', 'llm.openaiKey', 'llm.geminiKey', 'telegram.token', 'discord.token', 'email.password', 'calendar.icalUrl', 'voice.elevenKey', 'arama.token', 'web.braveKey', 'mcp.anahtarlar', 'llm.ollamaKey', 'oauth.chatgpt', 'oauth.copilot'];
const ENV = {
  'llm.provider': 'LLM_PROVIDER', 'llm.ollamaUrl': 'OLLAMA_URL', 'llm.ollamaModel': 'OLLAMA_MODEL',
  'llm.anthropicKey': 'ANTHROPIC_API_KEY', 'llm.openaiKey': 'OPENAI_API_KEY', 'llm.geminiKey': 'GEMINI_API_KEY', 'llm.fastModel': 'ANTHROPIC_FAST_MODEL', 'llm.deepModel': 'ANTHROPIC_DEEP_MODEL',
  'telegram.token': 'TELEGRAM_BOT_TOKEN', 'discord.token': 'DISCORD_BOT_TOKEN', 'voice.elevenKey': 'ELEVENLABS_API_KEY', 'web.braveKey': 'BRAVE_API_KEY', watchDirs: 'WATCH_DIRS', pulseMinutes: 'PULSE_MINUTES', museMinutes: 'MUSE_MINUTES',
};

// Arayuzun "varsayilana don" icin bildigi varsayilanlar: gizli alanlar yok (anahtarlar ve sifreler hic sifirlanmaz)
export function publicDefaults() {
  const out = JSON.parse(JSON.stringify(DEFAULTS));
  for (const k of SECRETS) {
    const ps = k.split('.'); const last = ps.pop();
    const o = ps.reduce((a, p) => a?.[p], out);
    if (o) delete o[last];
  }
  if (out.whatsapp) delete out.whatsapp.blocked; // engelli kisi listesi gizlilik tercihi: "varsayilana don" ile sifirlanmaz
  return out;
}

const getAt = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const setAt = (o, k, v) => { const ps = k.split('.'); const last = ps.pop(); ps.reduce((a, p) => (a[p] ??= {}), o)[last] = v; };
const clone = (o) => JSON.parse(JSON.stringify(o));

const OZEL = new Map(); // anahtar listeleri sabit: sonuc bir kez hesaplanir
function ozelMi(key) {
  if (!OZEL.has(key)) OZEL.set(key, [...SECRETS, ...Object.keys(ENV)].some((k) => k === key || k.startsWith(`${key}.`) || key.startsWith(`${k}.`)));
  return OZEL.get(key);
}

export class Settings extends EventEmitter {
  constructor({ file = null, env = process.env, secure = true } = {}) {
    super();
    this.file = file;
    this.secure = secure;
    this.env = env;
    this.stored = clone(DEFAULTS);
    if (file && fs.existsSync(file)) {
      try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        this.merge(this.stored, raw);
        // Goc: kanal.telegramGonder kalkti; kapaliysa bildirim.telegram='hic' ayni isi yapar
        if (raw?.kanal?.telegramGonder === false) this.stored.bildirim.telegram = 'hic';
        // Elle bozulmus degerler varsayilana doner
        for (const k of Object.keys(RULES)) {
          try { setAt(this.stored, k, checkRule(k, getAt(this.stored, k))); } catch { setAt(this.stored, k, getAt(DEFAULTS, k)); }
        }
      } catch {
        // Bozuk dosya: varsayilanla devam; ama sonraki kayit uzerine yazmadan once yedegini al (gizliler kaybolmasin)
        try {
          let bak = `${file}.bozuk`;
          if (fs.existsSync(bak)) bak = `${file}.bozuk-${Date.now()}`;
          fs.copyFileSync(file, bak);
        } catch { /* yedek alinamadi */ }
      }
    }
    this.cache = new Map(); // cozulmus gizli degerler
  }

  merge(dst, src) {
    for (const [k, v] of Object.entries(src || {})) {
      if (v && typeof v === 'object' && !Array.isArray(v) && dst[k] && typeof dst[k] === 'object') this.merge(dst[k], v);
      else if (k in dst) dst[k] = v;
    }
  }

  envValue(key) {
    const name = ENV[key];
    const v = name ? this.env[name] : undefined;
    if (v == null || v === '') return undefined;
    if (key === 'watchDirs') return v.split(';').map((s) => s.trim()).filter(Boolean);
    if (key === 'pulseMinutes' || key === 'museMinutes') return Number(v);
    return v;
  }

  // Calisan sistemin kullandigi tam ayarlar (gizliler cozulmus)
  get() {
    const out = clone(this.stored);
    // Cozulmemis gizliler tek seferde (tek PowerShell) cozulur
    const raws = SECRETS.map((k) => getAt(this.stored, k));
    const missing = [...new Set(raws.filter((r) => !this.cache.has(r)))];
    if (missing.length) unprotectMany(missing).forEach((plain, i) => this.cache.set(missing[i], plain));
    SECRETS.forEach((k, i) => setAt(out, k, this.cache.get(raws[i])));
    for (const k of Object.keys(ENV)) { const v = this.envValue(k); if (v !== undefined) setAt(out, k, v); }
    return out;
  }

  // Tek ayar: get() butun nesneyi kopyalar, binlerce ani icin tek tek sorulunca paneli yavaslatiyordu.
  // Gizli ya da ortamdan gelebilen bir deger iceriyorsa (kendisi, ustu, alti) get() yolundan okunur
  oku(key) {
    if (ozelMi(key)) return getAt(this.get(), key);
    const v = getAt(this.stored, key);
    return v && typeof v === 'object' ? clone(v) : v;
  }

  // Arayuze gonderilen hali: gizliler maskeli, ortamdan gelenler kilitli
  view() {
    const full = this.get();
    for (const k of SECRETS) {
      const v = getAt(full, k);
      setAt(full, k, { set: Boolean(v), hint: mask(v) });
    }
    full.locked = Object.keys(ENV).filter((k) => this.envValue(k) !== undefined);
    return full;
  }

  // patch: { 'llm.provider': 'anthropic', 'telegram.token': '...' } ya da ic ice nesne
  update(patch) {
    const flat = {};
    const walk = (o, pre = '') => {
      for (const [k, v] of Object.entries(o)) {
        const key = pre ? `${pre}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, key); else flat[key] = v;
      }
    };
    walk(patch);
    // Once hepsi dogrulanir/donusturulur (hata olursa hicbiri uygulanmaz), sonra uygulanir
    const next = [];
    for (const [k, v] of Object.entries(flat)) {
      if (getAt(DEFAULTS, k) === undefined) continue; // bilinmeyen alan
      let val = v;
      if (k === 'arama.from' || k === 'arama.to') {
        val = String(v ?? '').replace(/[\s()-]/g, '');
        if (val && !/^\+[1-9]\d{6,14}$/.test(val)) throw new Error('Numara ülke koduyla, + ile başlamalı (ör. +905551112233)');
      }
      if (k === 'arama.sid') { val = String(v ?? '').trim(); if (val && !/^AC[0-9a-f]{32}$/i.test(val)) throw new Error('Account SID "AC" ile başlar ve 34 karakterdir'); }
      if (k === 'mcp.izle') val = (Array.isArray(v) ? v : String(v).split(/\r?\n/)).map((x) => String(x).trim().slice(0, 300)).filter(Boolean).slice(0, 10);
      if (k === 'mcp.izleDakika') val = Math.max(1, Math.min(120, Number(v) || 5));
      if (k === 'mcp.sunucular') val = (Array.isArray(v) ? v : String(v).split(/\r?\n/)).map((x) => String(x).trim().slice(0, 300)).filter(Boolean).slice(0, 10);
      if (k === 'watchDirs') val = (Array.isArray(v) ? v : String(v).split(/[;\n]/)).map((s) => String(s).trim()).filter(Boolean);
      if (k === 'pulseMinutes') val = Math.max(0, Math.min(24 * 60, Number(v) || 0));
      if (k === 'museMinutes') val = Math.max(0, Math.min(240, Number(v) || 0));
      if (k === 'calendar.checkMinutes') val = Math.max(5, Math.min(240, Number(v) || 15));
      if (k === 'email.checkMinutes') val = Math.max(1, Math.min(120, Number(v) || 5));
      if (k === 'email.imapPort' || k === 'email.smtpPort') val = Number(v) || getAt(DEFAULTS, k);
      if (k === 'email.enabled' || k === 'whatsapp.enabled' || k === 'notifications.enabled') val = Boolean(v);
      if (k === 'whatsapp.blocked') {
        // Kimliksiz (yalniz adli) kisi de gecerli: kapi adla eslestirir. Eslesemeyecek girdi sessizce atilmaz, hata olur (B44)
        val = (Array.isArray(v) ? v : []).filter(Boolean).map((c) => ({ id: String(c.id || '').slice(0, 120), name: String(c.name || '').slice(0, 120) })).slice(0, 500);
        if (val.some((c) => !c.id && norm(c.name).length < 2)) throw new Error('Engellenecek kişinin adı en az 2 harf olmalı');
      }
      if (k === 'notifications.skipApps') val = (Array.isArray(v) ? v : String(v).split(/[,;\n]/)).map((s) => String(s).trim()).filter(Boolean).slice(0, 50);
      if (k === 'oturum.otoArsivGun') {
        const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
        if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 365) throw new Error('Otomatik arşiv günü 0-365 arası tam sayı olmalı');
        val = n;
      }
      if (RULES[k]) val = checkRule(k, v);
      if (k === 'llm.provider' && !['ollama', 'anthropic', 'openai', 'gemini', 'chatgpt', 'copilot'].includes(val)) throw new Error('Bilinmeyen model sağlayıcısı');
      if (k === 'voice.elevenVoice') { val = String(v || '').trim(); if (val && !/^[A-Za-z0-9]{10,40}$/.test(val)) throw new Error('Ses kodu harf ve rakamlardan oluşmalı'); }
      if (k === 'voice.elevenModel' && !['eleven_flash_v2_5', 'eleven_v4_turbo', 'eleven_v4', 'eleven_multilingual_v2', 'eleven_v3', 'eleven_v3_conversational'].includes(val)) throw new Error('Bilinmeyen ses modeli');
      if (SECRETS.includes(k)) {
        // MCP anahtarlari bosluk tasiyabilir ("Bearer x" gibi baslik degerleri): yalniz gorunmez karakterler atilir
        val = k === 'mcp.anahtarlar' ? String(val || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim() : String(val || '').replace(/[\s​-‍﻿]/g, '');
        if (k === 'mcp.anahtarlar' && val) anahtarlariCoz(val, { kati: true });
        if (k === 'voice.elevenKey' && val && !val.startsWith('sk_')) throw new Error("Bu anahtarın kimliği (key ID). ElevenLabs'ta anahtarı oluştururken bir kez gösterilen, sk_ ile başlayan anahtarın kendisini gir.");
        if (this.secure) val = protect(val);
      }
      next.push([k, val]);
    }
    const changed = [];
    for (const [k, val] of next) {
      if (SECRETS.includes(k)) this.cache.delete(getAt(this.stored, k));
      setAt(this.stored, k, val);
      changed.push(k);
    }
    if (this.file) {
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.stored, null, 2));
      fs.renameSync(tmp, this.file);
    }
    if (changed.length) this.emit('change', changed);
    return changed;
  }
}
