// Baglanti yokken sahibin telefonuna gidemeyen mesajlar: baglanti gelince sirayla bir kez gider (Telegram ve Discord).
// Yalniz sunucuya hic ulasmadigi kesin olanlar girer; zaman asimi ve yarida kopma belirsizdir, iki kez gitmesin diye girmez.
import { D } from '../core/dil.js';
import { TZ } from '../core/zaman.js';

const BAGLANAMADI = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);
export const gitmedi = (e) => BAGLANAMADI.has(e?.cause?.code || e?.code);

const oku = (store, ad) => store.get(ad, []) || [];

export function kuyrugaKoy(store, ad, m) {
  const l = oku(store, ad);
  if (l.some((x) => x.text === m.text)) return; // acil mesajin yinelenen denemeleri tek kayit
  store.set(ad, [...l, { ...m, ts: Date.now() }].slice(-20));
}

// gonder(metin, kayit): baglanti yine yoksa kayit bekler; baska hatada atlanir. 10 dakikadan gec kalan saatiyle gider,
// 12 saatten eskisi atilir (panelde durur).
export async function kuyrukBosalt(store, ad, gonder) {
  for (;;) {
    const m = oku(store, ad)[0];
    if (!m) return;
    const gecti = Date.now() - m.ts;
    if (gecti <= 12 * 3600e3) {
      const saat = new Date(m.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ() });
      const metin = gecti > 10 * 60e3 ? `${D(`(Saat ${saat} mesajı; bağlantı yoktu)`, `(written at ${saat}, I was offline)`)} ${m.text}` : m.text;
      try { await gonder(metin, m); } catch (e) { if (gitmedi(e)) return; }
    }
    store.set(ad, oku(store, ad).slice(1));
  }
}
