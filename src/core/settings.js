// Ayarlar: varsayilan < data/ayarlar.json < ortam degiskenleri (.env). Ortamdan gelenler arayuzde kilitli gorunur.
// Gizli degerler dosyada sifreli durur, arayuze asla tam hali gonderilmez.
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { protect, unprotectMany, mask } from './secret.js';

export const DEFAULTS = {
  llm: { provider: 'ollama', ollamaUrl: 'http://127.0.0.1:11434', ollamaModel: 'glm-5.3:cloud', ollamaFastModel: '', ollamaCodeModel: '', ollamaVisionModel: 'glm-5.3-flash:cloud', anthropicKey: '', fastModel: 'claude-haiku-5-5', deepModel: 'claude-sonnet-5-5', openaiKey: '', openaiModel: '', openaiFastModel: '', openaiCodeModel: '', geminiKey: '', geminiModel: '', geminiFastModel: '', geminiCodeModel: '' },
  telegram: { token: '' },
  whatsapp: { enabled: false, blocked: [] },
  notifications: { enabled: false, skipApps: [] },
  calendar: { icalUrl: '', checkMinutes: 15 },
  watchDirs: [],
  pulseMinutes: 120,
  museMinutes: 15,
  voice: { speakUrgent: false },
  email: { enabled: false, user: '', password: '', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 465, checkMinutes: 5 },
};

const SECRETS = ['llm.anthropicKey', 'llm.openaiKey', 'llm.geminiKey', 'telegram.token', 'email.password', 'calendar.icalUrl'];
const ENV = {
  'llm.provider': 'LLM_PROVIDER', 'llm.ollamaUrl': 'OLLAMA_URL', 'llm.ollamaModel': 'OLLAMA_MODEL',
  'llm.anthropicKey': 'ANTHROPIC_API_KEY', 'llm.openaiKey': 'OPENAI_API_KEY', 'llm.geminiKey': 'GEMINI_API_KEY', 'llm.fastModel': 'ANTHROPIC_FAST_MODEL', 'llm.deepModel': 'ANTHROPIC_DEEP_MODEL',
  'telegram.token': 'TELEGRAM_BOT_TOKEN', watchDirs: 'WATCH_DIRS', pulseMinutes: 'PULSE_MINUTES', museMinutes: 'MUSE_MINUTES',
};

const getAt = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const setAt = (o, k, v) => { const ps = k.split('.'); const last = ps.pop(); ps.reduce((a, p) => (a[p] ??= {}), o)[last] = v; };
const clone = (o) => JSON.parse(JSON.stringify(o));

export class Settings extends EventEmitter {
  constructor({ file = null, env = process.env, secure = true } = {}) {
    super();
    this.file = file;
    this.secure = secure;
    this.env = env;
    this.stored = clone(DEFAULTS);
    if (file && fs.existsSync(file)) {
      try { this.merge(this.stored, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { /* bozuk dosya: varsayilanla devam */ }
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
    const changed = [];
    for (const [k, v] of Object.entries(flat)) {
      if (getAt(DEFAULTS, k) === undefined) continue; // bilinmeyen alan
      let val = v;
      if (k === 'watchDirs') val = (Array.isArray(v) ? v : String(v).split(/[;\n]/)).map((s) => String(s).trim()).filter(Boolean);
      if (k === 'pulseMinutes') val = Math.max(0, Math.min(24 * 60, Number(v) || 0));
      if (k === 'museMinutes') val = Math.max(0, Math.min(240, Number(v) || 0));
      if (k === 'calendar.checkMinutes') val = Math.max(5, Math.min(240, Number(v) || 15));
      if (k === 'email.checkMinutes') val = Math.max(1, Math.min(120, Number(v) || 5));
      if (k === 'email.imapPort' || k === 'email.smtpPort') val = Number(v) || getAt(DEFAULTS, k);
      if (k === 'email.enabled' || k === 'whatsapp.enabled' || k === 'notifications.enabled') val = Boolean(v);
      if (k === 'whatsapp.blocked') val = (Array.isArray(v) ? v : []).filter((c) => c && c.id).map((c) => ({ id: String(c.id).slice(0, 120), name: String(c.name || '').slice(0, 120) })).slice(0, 500);
      if (k === 'notifications.skipApps') val = (Array.isArray(v) ? v : String(v).split(/[,;\n]/)).map((s) => String(s).trim()).filter(Boolean).slice(0, 50);
      if (k === 'llm.provider' && !['ollama', 'anthropic', 'openai', 'gemini'].includes(val)) throw new Error('Bilinmeyen model sağlayıcısı');
      if (SECRETS.includes(k)) {
        val = String(val || '').replace(/[\s​-‍﻿]/g, '');
        this.cache.delete(getAt(this.stored, k));
        if (this.secure) val = protect(val);
      }
      setAt(this.stored, k, val);
      changed.push(k);
    }
    if (this.file) fs.writeFileSync(this.file, JSON.stringify(this.stored, null, 2));
    if (changed.length) this.emit('change', changed);
    return changed;
  }
}
