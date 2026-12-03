// Bir adimin arayuzde pencere olarak gosterilecek icerigi: okunan dosya, acilan sayfa, komut ciktisi, yazilan kod.
// Yalniz yerel arayuze (bus.ui) gider; modele ya da disariya gitmez. Uzun icerik kirpilir.
const SINIR = 20000;
const kes = (t) => String(t ?? '').slice(0, SINIR);
const uzanti = (yol) => (String(yol || '').match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();

export function pencereOf(ad, args = {}, sonuc = '') {
  const a = args || {};
  switch (ad) {
    case 'dosya_oku': return { tur: 'dosya', baslik: String(a.yol || ''), dil: uzanti(a.yol), icerik: kes(sonuc) };
    case 'klasor_listele': return { tur: 'klasor', baslik: String(a.yol || ''), dil: '', icerik: kes(sonuc) };
    case 'sayfa_oku': return { tur: 'sayfa', baslik: String(a.url || ''), dil: '', icerik: kes(sonuc) };
    case 'web_ara': return { tur: 'arama', baslik: String(a.sorgu || ''), dil: '', icerik: kes(sonuc) };
    case 'komut_calistir': return { tur: 'komut', baslik: String(a.komut || ''), dil: 'konsol', icerik: kes(`> ${a.komut || ''}\n${sonuc || ''}`) };
    case 'beceri_yaz': return { tur: 'kod', baslik: String(a.ad || 'beceri'), dil: 'kod', icerik: kes(a.betik) };
    default: return null;
  }
}
