# Ses: uyanma, dinleme, konuşma

> Durum (2026-11-22): **bas-konuş ve sesli uyanma var.** Ctrl+Alt+Boşluk ile, ya da Ayarlar → Ses'ten açılınca "Hey <ad>" diyerek. Uyanma yerel Vosk (Türkçe küçük model, `.ses/`, git dışında) ile, yazıya çevirme ve ses ElevenLabs ile. whisper.cpp ve Piper (tam yerel yol) hâlâ tasarım.

## Sesli uyanma ("Hey <ad>")

Seneschal'ın adı çoğu zaman yerel modelin sözlüğünde yoktur ("Nüra"yı "nuri", "Hey Nüra"yı "peyniri" diye yazar). Bu yüzden dar dilbilgisi (yalnız adı arama) işe yaramaz: denendi, "Hayır, bunu istemiyorum" gibi cümlelerde de adı buluyordu. İki aşama kullanılır (`public/ad-esle.js`):

1. **Yerel aday (`aday`).** Pet sürecindeki gizli pencere (`pet/uyanma.js`) mikrofonu sürekli dinler ve sesi bu bilgisayarda çözer. Cümlenin ilk kelimesi (ya da "hey"den sonraki) ada yakınsa (kısa adda 2 harf fark) aday olur. Aday olmayan ses hiçbir yere gitmez; yalnız son 15 sn bellekte döner.
2. **Doğrulama (`dogrula`).** Aday cümlenin sesi (0,3 sn öncesiyle) Seneschal'a, oradan ElevenLabs'e gider. Yazı adla başlamıyorsa atılır, sohbete hiçbir şey düşmez. Kısa adda yalnız bir harf değişimi kabul edilir ("Nora" evet, "Nur hanım" hayır).
3. Yalnız ad söylendiyse ("Hey Nüra") buluta bir şey gitmez; pet dinlemeye geçer.

Duraklar: Seneschal konuşurken (kendi sesine uyanmasın), bas-konuş sürerken, "sus"ta, sunum/toplantı/yayında. Seneschal'a ulaşılamazken pencere kapanır (mikrofon kapalı). Açıkken pette küçük yeşil ışık yanar, tepsi ipucu "adını dinliyor" der; tepsi menüsünden kapatılır. Ölçülen: model yüklemesi ~3 sn, "Nüra, bugün ne var?" ~4,8 sn'de aday (sahte mikrofonla). Bilinen: tek başına ve kısa söylenen ad sentetik seste kaçabiliyor. Model Ayarlar → Ses → ElevenLabs'teki "İndir" ile iner (`src/channels/uyanma-model.js`): zip resmi kaynaktan gelir, Windows'un `tar.exe`'si (bsdtar) tar.gz'ye çevirir.

## Bas-konuş

1. **Ctrl+Alt+Boşluk** (pet menüsü: Konuş). Mikrofon o anda açılır, pet dinliyor görünür (kor sesinle parlar).
2. İlk 300 ms ortam gürültüsü ölçülür; 1,3 sn sessizlikte kayıt biter. 7 sn hiç konuşulmazsa iptal, en uzun 30 sn (`public/kayit.js`).
3. Kayıt `POST /api/ses` ile Seneschal'a, oradan ElevenLabs Scribe'a gider; diske yazılmaz. Metin sohbete sesli söylenmiş mesaj olarak düşer.
4. Zihin cevabın sesli okunacağını bilir: 1-2 kısa cümle. Cevap hoparlörden okunur; sunum, toplantı ve yayında okunmaz.
5. Konuşmaya başlamak çalan sesi keser (`POST /api/ses/dur`).
6. Cevap soruyla bittiyse okuma bitince pet 5 sn cevabı dinler (`dinle-devam`); konuşulmazsa sessizce kapanır. "sus"ta ve pet gizliyken olmaz.
7. Konuşurken pet de konuşuyor görünür (`konusma` olayı).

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
