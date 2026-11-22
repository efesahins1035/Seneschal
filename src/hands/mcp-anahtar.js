// MCP sunucularina verilen anahtarlar (Ayarlar -> Kanallar -> MCP -> Anahtarlar, sifreli saklanir).
// Bicim: "ad.DEGISKEN=deger" ; ile ayrilir (degerde ; gerekirse \; yazilir). Her anahtar yalniz adi gecen sunucunun ortamina girer; modele hic gitmez
// (zihin yalniz hangi degisken adlarinin tanimli oldugunu bilir).
const ADIM = /^([\p{L}\p{N}_-]{1,32})\.([A-Za-z_][A-Za-z0-9_]{0,63})=(.+)$/u;

// kati: bozuk parca varsa hata (kaydederken); degilse bozuk parca atlanir (calisirken)
export function anahtarlariCoz(metin, { kati = false } = {}) {
  const out = {};
  for (const ham of String(metin || '').split(/(?<!\\)[;\n]/)) {
    const p = ham.trim().replace(/\\;/g, ';');
    if (!p) continue;
    const m = ADIM.exec(p);
    if (!m) {
      if (kati) throw new Error('MCP anahtarı biçimi: ad.DEĞİŞKEN=değer (ör. github.GITHUB_PERSONAL_ACCESS_TOKEN=ghp_…); birden çoksa ; ile ayır.');
      continue;
    }
    (out[m[1]] ||= {})[m[2]] = m[3];
  }
  return out;
}
