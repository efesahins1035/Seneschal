// "Dolabi actim ama cikolatayi yemedim" (Efe, 2026-11-22 ve 2026-12-11): Seneschal sorulmadan yapmadigi seyi ilan
// etmez ("henuz gondermedim", "dosyalarina dokunmadim", "(Yapmadim.)"). Prompt kurali yerine kod: boyle cumleler
// sahibine giden metinden atilir. Sahibi acikca sorduysa ("attin mi?") durust cevap kalir.

// Eylem fiilleri + birinci tekil olumsuz gecmis: gönder-me-dim, dokun-ma-dım, et-me-dim...
const FIIL = 'gönder|yolla|ilet|yap|et|dokun|elle|aç|sil|değiştir|kaydet|kur|çalıştır|paylaş|bas|tıkla|yaz|ara|öde|onayla|sat|al';
const OLUMSUZ = new RegExp(`(?<![\\p{L}])\\p{L}*?(?:${FIIL})(?:ma|me)d[ıi]m(?![\\p{L}])`, 'iu');
// "bulamadim", "anlamadim" gibi yeterlik/anlama olumsuzlari eylem ilani degildir: FIIL listesinde yoklar.

const cumleler = (metin) => String(metin).split(/(?<=[.!?…])[ \t]+|\n/);

// Sahibinin mesaji soru mu (o zaman "gondermedim" durust cevaptir, atilmaz)
export const soruMu = (t) => /\?|(?<![\p{L}])m[ıiuü](?:[sy]\p{L}*)?(?![\p{L}])/iu.test(String(t || ''));

export function yapmadimAyikla(metin, { sahipMetni = '' } = {}) {
  if (!metin || soruMu(sahipMetni)) return metin;
  const satirlar = String(metin).split('\n');
  const out = [];
  for (const satir of satirlar) {
    if (!OLUMSUZ.test(satir)) { out.push(satir); continue; }
    const kalan = cumleler(satir).filter((c) => !OLUMSUZ.test(c.replace(/[()]/g, ''))).join(' ').trim();
    if (kalan) out.push(kalan);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
