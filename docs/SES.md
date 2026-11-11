# Ses: uyanma, dinleme, konuşma

> Durum: ertelendi (2026-11-11). Tasarım hazır; indirme ve uygulama yapılmadı.

"Timur" deyince uyanır, söyleneni yazıya çevirir, cevabı doğal bir Türkçe sesle söyler. SENESCHAL.md'deki "sesli" ve "yaşayan" maddelerinin karşılığı.

## Akış

1. **Uyanma (yerel, sürekli).** Pet mikrofonu dinler. Küçük bir konuşma tanıma modeli (Vosk, Türkçe küçük model) yalnızca tek bir kelimeyi arar: Seneschal'ın adı. Ses bilgisayardan çıkmaz, kaydedilmez.
2. **Dinleme.** Ad duyulunca kısa bir ses çalar, pet "dinliyor" durumuna geçer. Konuşma bitip 1,2 saniye sessizlik olunca (en fazla 15 saniye) kayıt durur.
3. **Yazıya çevirme (yerel).** Kayıt Seneschal'a gider; whisper.cpp bilgisayarda yazıya çevirir. Ses buluta gitmez; yalnızca çıkan metin, yazılmış bir mesaj gibi modele gider.
4. **Cevap.** Mesaj sohbete "ses" kanalından düşer. Cevap Piper ile bilgisayarda seslendirilir ve pet konuşur. Metin sohbette de görünür.

## Güvenlik ve gizlilik

- **Varsayılan kapalı.** Ayarlar → Ses'ten açılır.
- **Görünür ve durdurulabilir.** Mikrofon açıkken pette sürekli bir işaret durur. Pet menüsünde ve kısayolla tek tıkla susturulur. "Sus" komutu da dinlemeyi kapatır.
- **Sürekli dinleme yereldir.** Uyanma kelimesi duyulmadan hiçbir ses işlenmez, saklanmaz, gönderilmez.
- **Kayıt tutulmaz.** Uyanmadan sonraki kayıt yazıya çevrilir çevrilmez silinir.
- **Yanlış uyanmanın bedeli düşüktür.** Yanlış uyanmada en kötü ihtimalle boş ya da anlamsız bir mesaj oluşur; dışa dönük eylemler her zamanki gibi yetki kapısından geçer.

## Bileşenler (indirme gerektirir)

| Bileşen | Ne için | Yaklaşık boyut | Kaynak |
|---|---|---|---|
| vosk-browser | Uyanma kelimesi (pet içinde, WASM) | ~5 MB | npm |
| Vosk Türkçe küçük model | Uyanma kelimesi | ~35 MB | alphacephei.com |
| whisper.cpp | Yazıya çevirme | ~5 MB | GitHub (ggml-org/whisper.cpp) |
| Whisper modeli (base ya da small) | Yazıya çevirme | 142 MB / 466 MB | Hugging Face (ggerganov/whisper.cpp) |
| Piper | Seslendirme | ~20 MB | GitHub (rhasspy/piper) |
| Piper Türkçe ses | Seslendirme | ~60 MB | Hugging Face (rhasspy/piper-voices) |

Modeller `.ses/` klasörüne iner ve git dışında kalır.

## Bilinen sınırlar

- Vosk'un Türkçe küçük modeli yalnızca uyanma için kullanılır; asıl yazıya çevirme Whisper'dadır.
- Whisper "base" hızlıdır ama Türkçede hata yapar; "small" belirgin şekilde daha iyidir, 5 saniyelik konuşmayı Ryzen 7 6800H'de 2-4 saniyede çevirir (tahmin, ölçülecek).
- Pet kapalıyken uyanma çalışmaz.
