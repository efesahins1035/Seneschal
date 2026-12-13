// Model istek govdesi. Kesilmis metinde yarim kalan emoji (yalniz vekil karakter, "\ud83c") JSON'a kacis olarak
// girer ve saglayici tum istegi 400 ile reddeder (Persona 17: "92 net 🎉" olayi slice(0,160) ile bolundu, arka plan
// zihni iki gun calisamadi). Her metin gonderilmeden once duzgun UTF-16'ya cevrilir.
export const istekGovdesi = (obj) => JSON.stringify(obj, (_, v) => (typeof v === 'string' ? v.toWellFormed() : v));
