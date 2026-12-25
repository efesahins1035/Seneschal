// Model hatasi iki turludur: herkesi etkileyen (ag, anahtar, kota: model donunce her sey yeniden denenir) ve yalniz o icerige
// ozgu (icerik suzgeci, cok uzun istek: yeniden denemek ise yaramaz, o kayit kuyrugu tikamamali).
const KESINTI = /ulaşılamıyor|fetch failed|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|timeout|zaman aşımı|abort|overloaded|HTTP (40[1-4]|408|429|5\d\d)|api.?key|anahtar|giriş yap|oturumu sona erdi|credit|billing|quota|kota|usage.?limit|rate.?limit|model .{0,60}not found|bulunamadı/i;
export const kesintiMi = (e) => KESINTI.test(String(e?.message || e));
// Taninmayan hata icerige ozgu sayilmaz: supheli durumda kayit bekler, kaybolmaz
const ICERIK = /HTTP (400|413|422)|content.?(filter|policy|management)|safety|too (long|large)|context.?(length|window)/i;
export const icerikHatasi = (e) => !kesintiMi(e) && ICERIK.test(String(e?.message || e));
