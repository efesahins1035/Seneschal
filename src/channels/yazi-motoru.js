// Konusmadan yaziya: hangi motor? ses.yaziMotoru 'otomatik' iken ElevenLabs anahtari varsa Scribe (olculdu: cok daha
// dogru ve hizli), yoksa yerel Whisper. Ikisi de yoksa null (cagiran "yazıya çevrilemedi" der).
// Olcum (2026-12-21, 25 Turkce cumle): Scribe + adlar %7,7 kelime hatasi, 0,6 sn; Whisper turbo %18,6, ~11 sn.
// Secilen motor basarisiz olursa (ag, gecersiz anahtar) otomatikte oteki denenir.
import { fileURLToPath } from 'node:url';
import * as whisper from './whisper.js';
import { elevenTranscribe } from './eleven.js';
import { sesTerimleri } from './ses-terimleri.js';
import { log } from '../core/log.js';

export const WHISPER_KOK = fileURLToPath(new URL('../../.ses/whisper/', import.meta.url));

export function motor(v, kok = WHISPER_KOK, durumFn = whisper.durum) {
  const tercih = v.ses?.yaziMotoru || 'otomatik';
  const w = durumFn(kok, v.ses?.whisperModel || 'turbo').hazir;
  const e = Boolean(v.voice?.elevenKey);
  if (tercih === 'whisper') return w ? 'whisper' : null;
  if (tercih === 'elevenlabs') return e ? 'elevenlabs' : null;
  return e ? 'elevenlabs' : w ? 'whisper' : null;
}

// data (Buffer) ya da file (yol). Doner: metin ya da null.
export async function yaziyaCevir({ settings, store, data = null, file = null, name = 'ses.ogg', kok = WHISPER_KOK, w = whisper, eleven = elevenTranscribe }) {
  const v = settings.get();
  const m = motor(v, kok, w.durum);
  if (!m) return null;
  const otomatik = (v.ses?.yaziMotoru || 'otomatik') === 'otomatik';
  const terimler = sesTerimleri(store);
  const whisperla = () => w.cevir({ kok, model: v.ses?.whisperModel || 'turbo', data, file, terimler });
  if (m === 'elevenlabs') {
    // Scribe calisip bos donerse konusma yoktur: Whisper'a sorulmaz
    try { return await eleven({ key: v.voice.elevenKey, data, file, name, keyterms: terimler }); } catch (e) {
      if (!otomatik || !w.durum(kok, v.ses?.whisperModel || 'turbo').hazir) throw e;
      log.warn(`Yazıya çevirme: ElevenLabs olmadı (${e.message}); bu bilgisayarda çevriliyor.`);
      return whisperla();
    }
  }
  // Buraya yalniz zorunlu Whisper'da ya da anahtar yokken gelinir: ElevenLabs denenmez
  return whisperla();
}
