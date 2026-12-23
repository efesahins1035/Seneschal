// Gurultu denetimleri: kendiliginden soylenen ya da takibe alinan ama sahibine bir sey katmayan metinler.

// Siradan harcama/havale icin "dogrula, kontrol et" (Persona 17, B58: ayni market harcamasi iki haftada alti kez).
// Supheli ya da itiraz edilen islem ve beklenen para bu sayilmaz.
const ISLEM = /harcama|havale|\beft\b|kart işlem|(?:TL|₺|lira)[^.]{0,60}işlem|banka kontrol/iu;
const KONTROL = /doğrula|kontrol|teyit/iu;
const CIDDI = /şüpheli|yetkisiz|itiraz|dolandır|oltalama|çalın|sahte|beklenen|bekleniyor|gelmedi/iu;
export const bankaKontrolu = (t) => { const s = String(t || ''); return ISLEM.test(s) && KONTROL.test(s) && !CIDDI.test(s); };

// "Onemli bir mesaj geldi" deyip kimden ve ne oldugunu soylemeyen kisa haber (B56)
export function iceriksizHaber(t) {
  const s = String(t || '').trim();
  if (s.length > 160 || !/önemli (bir )?(WhatsApp |Telegram |Discord )?(mesaj|bildirim|e-?posta|şey)[\p{L}]* (geldi|gelmiş|var)/iu.test(s)) return false;
  if (/ayrıntı|içeri[kğ]|görünmüyor/iu.test(s)) return true;
  // Kisi ya da konu yok: cumle basi ve kanal adlari disinda ozel ad, iki nokta ya da alinti gecmiyor
  const kalan = s.replace(/WhatsApp|Telegram|Discord|Windows/g, '').replace(/(^|[.!?;]\s*)\p{Lu}/gu, '$1');
  return !/\p{Lu}|[:"“”]|\d/u.test(kalan);
}
