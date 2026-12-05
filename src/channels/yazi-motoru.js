// Konusmadan yaziya: hangi motor? ses.yaziMotoru 'otomatik' iken yerel Whisper hazirsa o (ses disari cikmaz, ucretsiz),
// degilse ElevenLabs anahtari varsa o. Ikisi de yoksa null (cagiran "yazıya çevrilemedi" der).
import { fileURLToPath } from 'node:url';
import * as whisper from './whisper.js';
import { elevenTranscribe } from './eleven.js';
import { sesTerimleri } from './ses-terimleri.js';

export const WHISPER_KOK = fileURLToPath(new URL('../../.ses/whisper/', import.meta.url));

export function motor(v, kok = WHISPER_KOK, durumFn = whisper.durum) {
  const tercih = v.ses?.yaziMotoru || 'otomatik';
  const w = durumFn(kok, v.ses?.whisperModel || 'turbo').hazir;
  const e = Boolean(v.voice?.elevenKey);
  if (tercih === 'whisper') return w ? 'whisper' : null;
  if (tercih === 'elevenlabs') return e ? 'elevenlabs' : null;
  return w ? 'whisper' : e ? 'elevenlabs' : null;
}

const wavMi = (buf) => Boolean(buf && buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE');

// data (Buffer) ya da file (yol). Doner: metin ya da null.
export async function yaziyaCevir({ settings, store, data = null, file = null, name = 'ses.ogg', kok = WHISPER_KOK, w = whisper, eleven = elevenTranscribe }) {
  const v = settings.get();
  const m = motor(v, kok, w.durum);
  if (!m) return null;
  const terimler = sesTerimleri(store);
  if (m === 'whisper') {
    const t = await w.cevir({ kok, model: v.ses?.whisperModel || 'turbo', data, file, terimler });
    if (t) return t;
    // WAV'di ve bos geldiyse gercekten konusma yok; WAV degilse (ffmpeg yok) anahtar varsa ElevenLabs dener
    if (wavMi(data) || !v.voice?.elevenKey || v.ses?.yaziMotoru === 'whisper') return null;
  }
  return eleven({ key: v.voice.elevenKey, data, file, name, keyterms: terimler });
}
