// Ayar okuyucu: modullerin ayarlara erismesi icin tek nokta. Uygulama acilirken kaynak baglanir (src/app.js);
// baglanmamissa (testler) varsayilanlar kullanilir. Ornek: ayar('hafiza.gecmisMesaj')
import { DEFAULTS } from './settings.js';

let source = null;
const getAt = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);

export function setAyarKaynagi(fn) { source = typeof fn === 'function' ? fn : null; }

export function ayar(key) {
  if (source) {
    try { const v = getAt(source(), key); if (v !== undefined) return v; } catch { /* kaynak okunamadi: varsayilan */ }
  }
  return getAt(DEFAULTS, key);
}
