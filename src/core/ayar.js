// Ayar okuyucu: modullerin ayarlara erismesi icin tek nokta. Uygulama acilirken kaynak baglanir (src/app.js);
// baglanmamissa (testler) varsayilanlar kullanilir. Ornek: ayar('hafiza.gecmisMesaj')
import { DEFAULTS } from './settings.js';

let source = null;
let tek = null; // (anahtar) => deger: butun ayarlari kopyalamadan okur
const getAt = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);

export function setAyarKaynagi(fn, oku = null) { source = typeof fn === 'function' ? fn : null; tek = source && typeof oku === 'function' ? oku : null; }

export function ayar(key) {
  if (source) {
    try { const v = tek ? tek(key) : getAt(source(), key); if (v !== undefined) return v; } catch { /* kaynak okunamadi: varsayilan */ }
  }
  return getAt(DEFAULTS, key);
}
