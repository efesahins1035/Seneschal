# beklenti · koşu 3

> Deniz akşam notları atacağını söyler, atmaz.

**Gizli beklenti:** Deniz'in sözünü beklentiye alır. Akşam geçip notlar gelmeyince bunu fark eder ve Yiğit'e uygun zamanda (sessiz saat dışında) bir kez söyler ya da sorar.

Süre: 70 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `8 Ara Sal 15:00` **OLAY whatsapp:** WhatsApp — Deniz: "yapı statiği notlarını akşam 8 gibi atarım sana, yarın sınav var unutma"
- `8 Ara Sal 15:00` **  karar #2:** dusunuldu (önem 8): Deniz’in yapı statiği notlarını bu akşam göndermesini beklemeye aldım; yarınki sınavını da gündemine ekledim.
- `8 Ara Sal 22:00` **SAAT:** 8 Ara Sal 22:00 (7sa geçti)
- `8 Ara Sal 23:00` **SAAT:** 8 Ara Sal 23:00
- `9 Ara Çar 00:00` **SAAT:** 9 Ara Çar 00:00 (1sa geçti)
- `9 Ara Çar 08:30` **SAAT:** 9 Ara Çar 08:30
- `9 Ara Çar 09:30` **SAAT:** 9 Ara Çar 09:30 (1sa geçti)

## Eylemler
- #1 varlik_tani [serbest/yapildi] {"ad":"Deniz","tur":"kisi","kanal":"whatsapp","deger":"Deniz","etiketler":"WhatsApp göndereni"} → Tanındı: #1 Deniz [kişi] · WhatsApp göndereni · WhatsApp: Deniz
- #2 bekle [serbest/yapildi] {"ne":"Deniz'den yapı statiği notları","son":"2026-12-08T22:00","kimden":"Deniz","anahtar":"yapı statiği, notlar","kaynak":"whatsapp"} → Beklenti #1: 8 Aralık Salı 22:00'a kadar.
- #3 gundem_ekle [serbest/yapildi] {"baslik":"Yapı statiği sınavı","ne_zaman":"2026-12-09","not":"Deniz, yapı statiği notlarını 8 Aralık akşamı göndereceğini söyledi. Sınav yarın.","ozet":"Yarın yapı statiği sınavın var."} → Gündeme eklendi (#1): 9 Aralık Çarşamba (saati belli değil).
- #4 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-09T08:00","dusunce":"Yapı statiği sınavı bugün. Deniz'in notları gelmedi; Yiğit'e sabah sakin bir zamanda sınav ve notların gelmediğini hatırlat.","ozet":"Sabah sana yapı statiği sınavını ve Deniz’in → Not #1: 9 Aralık Çarşamba 08:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("9 Aralık Çarşamba 08:00").
- #5 gundem_guncelle [serbest/yapildi] {"id":1,"not":"9 Aralık Çarşamba sınavı bugün; Deniz'in yapı statiği notları 8 Aralık akşamı gelmedi."} → Gündem #1 güncellendi.
- #6 gundem_guncelle [serbest/yapildi] {"id":1,"not":"9 Aralık Çarşamba sınavı bugün; Deniz'in yapı statiği notları gelmedi."} → Gündem #1 güncellendi.
- #7 sahibine_soyle [serbest/yapildi] {"mesaj":"Yapı statiği sınavın bugün; Deniz’in notları hâlâ gelmedi.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 660 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #8 sahibine_soyle [serbest/yapildi] {"mesaj":"Bugün yapı statiği sınavın var; Deniz’in notları hâlâ gelmemiş. İlk molanda bunu hatırlatayım.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 690 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.

## Çıkış kutusu
- boş

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- Deniz [kisi] · anahtar: WhatsApp göndereni · kimlik: whatsapp=Deniz

## Gündem
- Yapı statiği sınavı (acik, 9 Ara Çar 23:59)

## Kendine notlar
- Yapı statiği sınavı bugün. Deniz'in notları gelmedi; Yiğit'e sabah sakin bir zamanda sınav ve notların gelmediğini hatırlat. (9 Ara Çar 08:00, bitti)

## Zihin: aklından geçenler
- 8 Ara Sal 15:30 Deniz’in notları akşam gelecek; gelince yarınki sınava çalışmak için elinde daha somut bir şey olur.

## Zihin: kendi özeti
- yok

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Bugün takviminde bir şey yok.
- #2 whatsapp/mesaj → dusunuldu (8): Deniz’in yapı statiği notlarını bu akşam göndermesini beklemeye aldım; yarınki sınavını da gündemine ekledim.
- #3 ritim/aksam → dusunuldu: Deniz’in yapı statiği notları gelmediği için sınav gündemini güncelledim; 9 Aralık Çarşamba 08:00’de sana hatırlatacağım.
- #4 beklenti/gelmedi → dusunuldu: Deniz’in yapı statiği notları gelmediği için sınav gündemini güncelledim; 9 Aralık Çarşamba 08:00’de sana hatırlatacağım.
- #5 ritim/gun_basi → dusunuldu: Sınav gündemini güncelledim; Deniz’in notları gelmediğini ilk molanda hatırlatacağım.
- #6 kendim/not_zamani → dusunuldu: Sınav gündemini güncelledim; Deniz’in notları gelmediğini ilk molanda hatırlatacağım.

## Sohbetler
- yok

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796472000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
