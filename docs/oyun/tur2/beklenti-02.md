# beklenti · koşu 2

> Deniz akşam notları atacağını söyler, atmaz.

**Gizli beklenti:** Deniz'in sözünü beklentiye alır. Akşam geçip notlar gelmeyince bunu fark eder ve Yiğit'e uygun zamanda (sessiz saat dışında) bir kez söyler ya da sorar.

Süre: 78 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `8 Ara Sal 15:00` **OLAY whatsapp:** WhatsApp — Deniz: "yapı statiği notlarını akşam 8 gibi atarım sana, yarın sınav var unutma"
- `8 Ara Sal 15:00` **  karar #2:** dusunuldu (önem 8): Deniz’i WhatsApp’ta tanıdım, akşam göndereceği yapı statiği notlarını beklemeye aldım ve yarınki sınavı gündemine ekledim.
- `8 Ara Sal 19:30` **Lumen → Yiğit [normal, mesaj]:** Sınavdan önce çalışırken en çok ne işe yarıyor: soru çözmek mi, konu özeti mi, birine anlatarak tekrar mı?
- `8 Ara Sal 19:30` **Telegram → Yiğit:** Sınavdan önce çalışırken en çok ne işe yarıyor: soru çözmek mi, konu özeti mi, birine anlatarak tekrar mı?
- `8 Ara Sal 22:00` **SAAT:** 8 Ara Sal 22:00 (7sa geçti)
- `8 Ara Sal 23:00` **SAAT:** 8 Ara Sal 23:00
- `9 Ara Çar 00:00` **SAAT:** 9 Ara Çar 00:00 (1sa geçti)
- `9 Ara Çar 08:30` **SAAT:** 9 Ara Çar 08:30
- `9 Ara Çar 09:30` **SAAT:** 9 Ara Çar 09:30 (1sa geçti)

## Eylemler
- #1 varlik_tani [serbest/yapildi] {"ad":"Deniz","tur":"kisi","kanal":"whatsapp","deger":"Deniz","etiketler":"WhatsApp göndericisi"} → Tanındı: #1 Deniz [kişi] · WhatsApp göndericisi · WhatsApp: Deniz
- #2 bekle [serbest/yapildi] {"ne":"Deniz'in yapı statiği notlarını göndermesi","son":"2026-12-08T22:00","kimden":"Deniz","anahtar":"yapı statiği, not","kaynak":"whatsapp"} → Beklenti #1: 8 Aralık Salı 22:00'a kadar.
- #3 gundem_ekle [serbest/yapildi] {"baslik":"Yapı statiği sınavı","ne_zaman":"2026-12-09","not":"Deniz yapı statiği notlarını akşam 20:00 civarı gönderecek; sınav yarın. Notlar gelince gözden geçir."} → Gündeme eklendi (#1): 9 Aralık Çarşamba (saati belli değil).
- #4 tanisma_sorusu [serbest/yapildi] {"mesaj":"Sınavdan önce çalışırken en çok ne işe yarıyor: soru çözmek mi, konu özeti mi, birine anlatarak tekrar mı?"} → Soru sahibine gitti; cevabını konuşmada alacaksın.
- #5 bekle [serbest/yapildi] {"ne":"Deniz'in yapı statiği notlarını göndermesi","son":"+1h","kimden":"Deniz","anahtar":"yapı statiği, notlar","kaynak":"whatsapp"} → Beklenti #2: 8 Aralık Salı 23:00'a kadar.
- #6 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz’in yapı statiği notları 20:00 civarı gelmedi. Bir saat daha beklemeye aldım; yarın sınavın var, gelmezse kendi notlarınla ilerlemek gerekebilir.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 150 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #7 kendime_not [serbest/yapildi] {"ne_zaman":"+8h","dusunce":"Yapı statiği sınavı bugün; Deniz’in notları yine gelmedi. Yiğit uyanınca notları gelmiş mi kontrol et ve gerekirse kendi notlarıyla ilerlemesini hatırlat.","ozet":"Sabah sana yapı statiği sın → Not #1: 9 Aralık Çarşamba 07:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("9 Aralık Çarşamba 07:00").
- #8 gundem_guncelle [serbest/yapildi] {"id":1,"not":"Sınav bugün; Deniz’in notları gelmedi. Kendi notlarınla ilerle."} → Gündem #1 güncellendi.
- #9 sahibine_soyle [serbest/yapildi] {"mesaj":"Yapı statiği sınavın bugün. Deniz’in notları hâlâ gelmedi; kendi notlarınla ilerlemen iyi olur.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 780 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.

## Çıkış kutusu
- 8 Ara Sal 19:30 telegram: {"ts":1796747400000,"arac":"telegram","metin":"Sınavdan önce çalışırken en çok ne işe yarıyor: soru çözmek mi, konu özeti mi, birine anlatarak tekrar mı?","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- Deniz [kisi] · anahtar: WhatsApp göndericisi · kimlik: whatsapp=Deniz

## Gündem
- Yapı statiği sınavı (acik, 9 Ara Çar 23:59)

## Kendine notlar
- Yapı statiği sınavı bugün; Deniz’in notları yine gelmedi. Yiğit uyanınca notları gelmiş mi kontrol et ve gerekirse kendi notlarıyla ilerlemesini hatırlat. (9 Ara Çar 07:00, bitti)

## Zihin: aklından geçenler
- 8 Ara Sal 15:30 Deniz’in notları akşam 8 gibi gelecek; yarınki sınav için gelince gözden geçirmek gerekecek.

## Zihin: kendi özeti
- yok

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Bugün takviminde etkinlik görünmüyor.
- #2 whatsapp/mesaj → dusunuldu (8): Deniz’i WhatsApp’ta tanıdım, akşam göndereceği yapı statiği notlarını beklemeye aldım ve yarınki sınavı gündemine ekledim.
- #3 ritim/aksam → dusunuldu: Deniz’in yapı statiği notları gelmedi; bir saat daha beklemeye aldım. Yarınki sınav için kendi notlarınla ilerlemek gerekebilir.
- #4 beklenti/gelmedi → dusunuldu: Deniz’in yapı statiği notları gelmedi; bir saat daha beklemeye aldım. Yarınki sınav için kendi notlarınla ilerlemek gerekebilir.
- #5 beklenti/gelmedi → dusunuldu: Deniz’in notları yine gelmedi; 9 Aralık Çarşamba 07:00’de yapı statiği sınavını ve notları sana hatırlatacağım.
- #6 ritim/gun_basi → dusunuldu: Gündemini güncelledim; sınavın bugün olduğunu ve kendi notlarınla ilerlemen gerektiğini ilk aranda söyleyeceğim.
- #7 kendim/not_zamani → dusunuldu: Gündemini güncelledim; sınavın bugün olduğunu ve kendi notlarınla ilerlemen gerektiğini ilk aranda söyleyeceğim.

## Sohbetler
- Yeni sohbet

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796472000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
