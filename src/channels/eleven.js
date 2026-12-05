// ElevenLabs seslendirme: Seneschal'in sesi. Yalnizca soylenecek metin gider; anahtar hata metinlerine sizmaz.
// Ayar yoksa ya da istek basarisizsa cagiran taraf yerel sese (tarayici / Windows) duser.
import { speakable } from '../hands/system.js';
import { log } from '../core/log.js';
import { ayar } from '../core/ayar.js';
import { VOICE_TAG_RE, stripVoiceTags } from './voice-tags.js';
export { VOICE_TAG_RE, stripVoiceTags };

export const ELEVEN_MODELS = ['eleven_flash_v2_5', 'eleven_v4_turbo', 'eleven_v4', 'eleven_multilingual_v2', 'eleven_v3', 'eleven_v3_conversational'];
// Ses etiketlerini ([laughs], [whispers]...) anlayan modeller; digerlerinde etiketler silinir
export const TAG_MODELS = new Set(['eleven_v4_turbo', 'eleven_v4', 'eleven_v3', 'eleven_v3_conversational']);
const LANG_MODELS = new Set(['eleven_flash_v2_5']); // dil zorlamayi destekleyen modeller
export const MAX_CHARS = 600; // varsayilan; calisan deger ayar('ses.sinirKarakter')

export const elevenReady = (v) => Boolean(v?.elevenKey && v?.elevenVoice);

// Sinira sigmayan metni cumle sonunda keser; cumle sonu yoksa kelimede keser ve ekranda devam ettigini soyler
export function fitSpeech(clean, max = ayar('ses.sinirKarakter')) {
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max);
  let cut = -1;
  for (let i = head.length - 1; i > 0; i--) {
    if (/[.!?…\n]/.test(head[i]) && (i === head.length - 1 ? /\s/.test(clean[max] ?? ' ') : /\s/.test(head[i + 1]))) { cut = i + 1; break; }
  }
  if (cut > 0) return head.slice(0, cut).trim();
  const sp = head.search(/\s\S*$/);
  return `${(sp > 0 ? head.slice(0, sp) : head).trim()} (devamı ekranda)`;
}

// Onbellek (en fazla 20 kayit, 10 dk) + hiz siniri (dakikada 20 uretim): ayni metin tekrar istenince kredi harcanmaz
const CACHE_MAX = 20;
const CACHE_TTL = 10 * 60 * 1000;
const rateMax = () => ayar('ses.dakikadaUretim');
const RATE_WINDOW = 60 * 1000;
const cache = new Map(); // anahtar -> { t, buf }
const inflight = new Map(); // anahtar -> Promise<Buffer>
let stamps = []; // gercek uretim zamanlari
export function resetElevenState() { cache.clear(); inflight.clear(); stamps = []; }

// format: 'mp3_44100_128' (tarayici) ya da 'pcm_24000' (bilgisayardan calma; WAV'a sarilir)
// onUsage(chars): yalniz gercek uretimde cagrilir (onbellekten donen sayilmaz)
export async function elevenSpeech({ key, voiceId, model = 'eleven_flash_v2_5', text, format = 'mp3_44100_128', fetchImpl = fetch, timeoutMs = 20000, onUsage = null, now = Date.now }) {
  if (!key || !voiceId) throw Object.assign(new Error('ElevenLabs ayarlı değil'), { code: 409 });
  const tagged = TAG_MODELS.has(model);
  const clean = fitSpeech(speakable(text, { keepTags: tagged }));
  if (!clean) throw Object.assign(new Error('Okunacak metin yok'), { code: 400 });
  const modelId = ELEVEN_MODELS.includes(model) ? model : ELEVEN_MODELS[0];
  const ck = JSON.stringify([clean, voiceId, modelId, format]);
  const t0 = now();
  const hit = cache.get(ck);
  if (hit && t0 - hit.t <= CACHE_TTL) { cache.delete(ck); cache.set(ck, hit); return Buffer.from(hit.buf); }
  cache.delete(ck);
  if (inflight.has(ck)) return Buffer.from(await inflight.get(ck));
  stamps = stamps.filter((s) => t0 - s < RATE_WINDOW);
  if (stamps.length >= rateMax()) throw Object.assign(new Error(`Çok fazla ses isteği (dakikada en fazla ${rateMax()}); biraz sonra tekrar dene`), { code: 429 });
  stamps.push(t0);
  const p = generate({ key, voiceId, modelId, clean, format, fetchImpl, timeoutMs });
  inflight.set(ck, p);
  try {
    const buf = await p;
    cache.set(ck, { t: t0, buf });
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    try { onUsage?.(clean.length); } catch { /* sayac hatasi sesi bozmasin */ }
    return Buffer.from(buf);
  } finally { inflight.delete(ck); }
}

async function generate({ key, voiceId, modelId, clean, format, fetchImpl, timeoutMs }) {
  const body = { text: clean, model_id: modelId };
  if (LANG_MODELS.has(body.model_id)) body.language_code = 'tr';
  let r;
  try {
    r = await fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${format}`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: format.startsWith('mp3') ? 'audio/mpeg' : 'application/octet-stream' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw Object.assign(new Error(`ElevenLabs'a ulaşılamıyor (${e.name === 'TimeoutError' ? 'zaman aşımı' : 'ağ'})`), { code: 502 });
  }
  if (!r.ok) {
    let detail = '';
    try { const j = await r.json(); detail = String(j?.detail?.message || j?.detail?.status || j?.detail || '').slice(0, 200); } catch { /* govde yok */ }
    const why = { 401: 'anahtar geçersiz ya da yetkisi yok', 402: 'kredi bitti', 404: 'ses kodu bulunamadı', 422: 'istek reddedildi', 429: 'çok fazla istek ya da kota doldu' }[r.status] || `HTTP ${r.status}`;
    throw Object.assign(new Error(`ElevenLabs: ${why}${detail ? ` (${detail.replaceAll(key, '***')})` : ''}`), { code: 502 });
  }
  return Buffer.from(await r.arrayBuffer());
}

// Ham 16 bit mono PCM'i WAV dosyasina sarar (Windows SoundPlayer WAV calar)
export function pcmToWav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// Aylik kullanim sayaci (state 'eleven_kullanim' = {ay:'2026-11', karakter}); Ayarlar'da gosterilir
export function countEleven(store, chars, now = store.now()) {
  const ay = new Date(now).toISOString().slice(0, 7);
  const u = store.get('eleven_kullanim', null);
  store.set('eleven_kullanim', { ay, karakter: (u?.ay === ay ? u.karakter : 0) + chars });
}

// Konusmadan yaziya (ElevenLabs Scribe): sahibinin Telegram sesli mesajlari yaziya cevrilir.
// Ayni anahtar; ses dosyasi ElevenLabs'e gider (yalniz sahibin kendi mesaji). Basarisizsa null: cagiran eski yola duser.
// keyterms: bilinen adlar (asistanin, sahibinin, tanidiklarin, uygulamalarin); Scribe onlara yonelir (%20 ek ucret).
// Yeni model ya da keyterms reddedilirse (400/404/422) bir kez eski yoldan (scribe_v2, keyterms yok) denenir: yaziya cevirme bozulmaz.
export async function elevenTranscribe({ key, file, data = null, name = 'ses.ogg', language = 'tr', model = 'scribe_v3', keyterms = [], fetchImpl = fetch, timeoutMs = 60000 }) {
  if (!key) return null;
  const fs = await import('node:fs/promises');
  const buf = data || await fs.readFile(file);
  if (buf.length > 25 * 1024 * 1024) return null;
  const istek = (m, terimler) => {
    const form = new FormData();
    form.append('file', new Blob([buf]), name);
    form.append('model_id', m);
    if (language) form.append('language_code', language);
    form.append('tag_audio_events', 'false');
    for (const t of terimler) form.append('keyterms', t);
    return fetchImpl('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': key }, body: form, signal: AbortSignal.timeout(timeoutMs) });
  };
  const terimler = (keyterms || []).slice(0, 100);
  let r = await istek(model, terimler);
  if (!r.ok && [400, 404, 422].includes(r.status) && (model !== 'scribe_v2' || terimler.length)) {
    let neden = ''; try { neden = String((await r.text?.()) || '').slice(0, 200); } catch { /* */ }
    log.warn(`Yazıya çevirme: ${model} + ${terimler.length} terim reddedildi (HTTP ${r.status}${neden ? `: ${neden}` : ''}); scribe_v2 ile denendi.`);
    r = await istek('scribe_v2', []);
  }
  if (!r.ok) throw new Error(`ElevenLabs yazıya çevirme: HTTP ${r.status}`);
  const j = await r.json();
  const text = String(j.text ?? j.transcripts?.map((t) => t.text).join(' ') ?? '').trim();
  return text || null;
}
