// Gurultu denetimleri: kendiliginden soylenen ya da takibe alinan ama sahibine bir sey katmayan metinler.

// Siradan harcama/havale icin "dogrula, kontrol et" (Persona 17, B58: ayni market harcamasi iki haftada alti kez).
// Supheli ya da itiraz edilen islem ve beklenen para bu sayilmaz.
const ISLEM = /harcama|havale|\beft\b|kart işlem|(?:TL|₺|lira)[^.]{0,60}işlem|banka kontrol/iu;
const KONTROL = /doğrula|kontrol|teyit/iu;
const CIDDI = /şüpheli|yetkisiz|itiraz|dolandır|oltalama|çalın|sahte|beklenen|bekleniyor|gelmedi/iu;
export const bankaKontrolu = (t) => { const s = String(t || ''); return ISLEM.test(s) && KONTROL.test(s) && !CIDDI.test(s); };

// Olmayan seyi haber vermek ("takviminde etkinlik yok", "takvim bagli degil") gurultudur. Bir etkinligin kalkmasi,
// tasinmasi ya da degismesi ise haberdir: "randevun takvimde artik gorunmuyor" yutulmaz.
export function bosTakvim(t) {
  const s = String(t || '');
  if (s.length >= 200) return false;
  const bos = (c) => /takvim|calendar/iu.test(c) && /(yok|görünmüyor|bağlı değil|boş(?!una)|nothing|empty|not connected)/iu.test(c);
  const cumleler = s.match(/[^.!?\n]+[.!?\n]*/g) || [];
  // Baska bir haberin yaninda gecen "takvimde gorunmuyor" (Persona 17: "Bora yazmis: gorusmeyi 17:30'a alabilir miyiz")
  // haberi yutmaz: bos takvim cumlesi disinda soylenen bir sey varsa gurultu degildir
  const kalan = cumleler.filter((c) => !bos(c)).join(' ').match(/\p{L}{3,}/gu) || [];
  return cumleler.some(bos) && kalan.length < 5
    && !/kalk|kaldır|iptal|silin|düşmüş|değiş|ertelen|taşın|çakış|artık|yerine|removed|cancel|moved|changed|no longer|gone/iu.test(s);
}

// "Onemli bir mesaj geldi" deyip kimden ve ne oldugunu soylemeyen kisa haber (B56)
export function iceriksizHaber(t) {
  const s = String(t || '').trim();
  if (s.length > 160 || !/önemli (bir )?(WhatsApp |Telegram |Discord )?(mesaj|bildirim|e-?posta|şey)[\p{L}]* (geldi|gelmiş|var)/iu.test(s)) return false;
  if (/ayrıntı|içeri[kğ]|görünmüyor/iu.test(s)) return true;
  // Kisi ya da konu yok: cumle basi ve kanal adlari disinda ozel ad, iki nokta ya da alinti gecmiyor
  const kalan = s.replace(/WhatsApp|Telegram|Discord|Windows/g, '').replace(/(^|[.!?;]\s*)\p{Lu}/gu, '$1');
  return !/\p{Lu}|[:"“”]|\d/u.test(kalan);
}
