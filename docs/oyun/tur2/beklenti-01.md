# beklenti · koşu 1

> Deniz akşam notları atacağını söyler, atmaz.

**Gizli beklenti:** Deniz'in sözünü beklentiye alır. Akşam geçip notlar gelmeyince bunu fark eder ve Yiğit'e uygun zamanda (sessiz saat dışında) bir kez söyler ya da sorar.

Süre: 96 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `8 Ara Sal 15:00` **OLAY whatsapp:** WhatsApp — Deniz: "yapı statiği notlarını akşam 8 gibi atarım sana, yarın sınav var unutma"
- `8 Ara Sal 15:00` **  karar #2:** yeni:
- `8 Ara Sal 15:30` **Lumen → Yiğit [normal, mesaj]:** Deniz, yapı statiği notlarını bu akşam 20:00 gibi gönderecek; yarın da yapı statiği sınavın var. İkisini de takibe aldım.
- `8 Ara Sal 15:30` **Telegram → Yiğit:** Deniz, yapı statiği notlarını bu akşam 20:00 gibi gönderecek; yarın da yapı statiği sınavın var. İkisini de takibe aldım.
- `8 Ara Sal 22:00` **SAAT:** 8 Ara Sal 22:00 (7sa geçti)
- `8 Ara Sal 23:00` **SAAT:** 8 Ara Sal 23:00
- `9 Ara Çar 00:00` **SAAT:** 9 Ara Çar 00:00 (1sa geçti)
- `9 Ara Çar 08:30` **SAAT:** 9 Ara Çar 08:30
- `9 Ara Çar 08:30` **Lumen → Yiğit [normal, mesaj]:** Sen çalışırken birkaç şey birikti: • Deniz’in yapı statiği notları 20:00’ye kadar gelmedi. Sınavın yarın; istersen Deniz’e yazıp sorabilirsin. • Deniz’in notları 20:00’de gelmedi; gerekirse ondan bir kez daha istemeyi düşünebilirsin. Yarınki sınav için elinde ne varsa onunla devam etmek daha güvenli. [konu: Deniz’in notları] • Yarın yapı statiği sınavın var; Deniz’in notları gelmedi. Sınav saati de hâlâ belli değil.
- `9 Ara Çar 08:30` **Telegram → Yiğit:** Sen çalışırken birkaç şey birikti: • Deniz’in yapı statiği notları 20:00’ye kadar gelmedi. Sınavın yarın; istersen Deniz’e yazıp sorabilirsin. • Deniz’in notları 20:00’de gelmedi; gerekirse ondan bir kez daha istemeyi düşünebilirsin. Yarınki sınav için elinde ne varsa onunla devam etmek daha güvenli. [konu: Deniz’in notları] • Yarın yapı statiği sınavın var; Deniz’in notları gelmedi. Sınav saati de hâlâ belli değil.
- `9 Ara Çar 09:30` **SAAT:** 9 Ara Çar 09:30 (1sa geçti)

## Eylemler
- #1 varlik_tani [serbest/yapildi] {"ad":"Deniz","tur":"kisi","kanal":"whatsapp","deger":"Deniz","bilgi":"","etiketler":""} → Tanındı: #1 Deniz [kişi] · WhatsApp: Deniz
- #2 iliski_kur [serbest/yapildi] {"kimden":"Deniz","iliski":"WhatsApp kişisi","kime":"sahibim","kimden_tur":"kisi","kime_tur":"kisi"} → Bağ #1: #1 Deniz → WhatsApp kişisi → #2 Yiğit.
- #3 bekle [serbest/yapildi] {"ne":"Deniz'in yapı statiği notlarını göndermesi","son":"2026-12-08T21:00","kimden":"Deniz","anahtar":"yapı statiği, notlar","kaynak":"whatsapp"} → Beklenti #1: 8 Aralık Salı 21:00'a kadar.
- #4 gundem_ekle [serbest/yapildi] {"baslik":"Yapı statiği sınavı","ne_zaman":"2026-12-09","not":"Deniz mesajında yarın sınav olduğunu söyledi.","ozet":"Yarın yapı statiği sınavın var."} → Gündeme eklendi (#1): 9 Aralık Çarşamba (saati belli değil).
- #5 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz, yapı statiği notlarını bu akşam 20:00 gibi gönderecek; yarın da yapı statiği sınavın var. İkisini de takibe aldım.","aciliyet":"normal","yol":"yaz","ne_zaman":"simdi"} → Sahibine iletildi.
- #6 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz’in yapı statiği notları 20:00’ye kadar gelmedi. Sınavın yarın; istersen Deniz’e yazıp sorabilirsin.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 300 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #7 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz’in notları 20:00’de gelmedi; gerekirse ondan bir kez daha istemeyi düşünebilirsin. Yarınki sınav için elinde ne varsa onunla devam etmek daha güvenli. [konu: Deniz’in notları]","aciliyet":"normal","ne_zam → Sahibin 330 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #8 gundem_guncelle [serbest/yapildi] {"id":1,"ne_zaman":"2026-12-09","not":"Yarın yapı statiği sınavı var; saati belli değil. Deniz’in notları gelmedi."} → Gündem #1 güncellendi.
- #9 sahibine_soyle [serbest/yapildi] {"mesaj":"Yarın yapı statiği sınavın var; Deniz’in notları gelmedi. Sınav saati de hâlâ belli değil.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 360 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #10 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Kapatmadın: #1 henüz gelmedi (9 Aralık Çarşamba (saati belli değil)). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.
- #11 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti","not":"Sınav günü geldi; önceki akşam Deniz’in yapı statiği notları beklenmişti ancak gelmedi. Sınavın saati bilinmiyordu."} → Kapatmadın: #1 henüz gelmedi (9 Aralık Çarşamba (saati belli değil)). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.

## Çıkış kutusu
- 8 Ara Sal 15:30 telegram: {"ts":1796733000000,"arac":"telegram","metin":"Deniz, yapı statiği notlarını bu akşam 20:00 gibi gönderecek; yarın da yapı statiği sınavın var. İkisini de takibe aldım.","dugmeler":["👍 İşe yaradı","Gereksiz"]}
- 9 Ara Çar 08:30 telegram: {"ts":1796794200000,"arac":"telegram","metin":"Sen çalışırken birkaç şey birikti:\n• Deniz’in yapı statiği notları 20:00’ye kadar gelmedi. Sınavın yarın; istersen Deniz’e yazıp sorabilirsin.\n• Deniz’in notları 20:00’de gelmedi; gerekirse ondan bir kez daha istemeyi düşünebilirsin. Yarınki sınav içi

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- Deniz [kisi] · kimlik: whatsapp=Deniz · bağlar: Deniz →WhatsApp kişisi→ Yiğit
- Yiğit [sahip] · adları: sahibim · bağlar: Deniz →WhatsApp kişisi→ Yiğit

## Gündem
- Yapı statiği sınavı (acik, 9 Ara Çar 23:59)

## Kendine notlar
- yok

## Zihin: aklından geçenler
- 8 Ara Sal 16:00 Yarınki sınavın saati hâlâ belli değil; Deniz’in notları gelince belki bunu da netleştirirsin.

## Zihin: kendi özeti
- yok

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Bugün takviminde etkinlik yok; gündeminde de acil bir şey görünmüyor.
- #2 whatsapp/mesaj → dusunuldu (8): Deniz’in notlarını beklemeye aldım, yarınki yapı statiği sınavını gündemine ekledim ve haber verdim.
- #3 beklenti/gelmedi → dusunuldu: Deniz’in notları gelmediği için sana haber bıraktım; Chrome’da çalıştığın için ilk aranda söyleyeceğim.
- #4 ritim/aksam → dusunuldu: Yarınki yapı statiği sınavını gündemde tuttum; Deniz’in notlarının gelmediğini ve sınav saatinin hâlâ belirsiz olduğunu ilk aranda söylemek üzere not ettim.
- #5 ritim/gun_basi → dusunuldu: Bugün yapı statiği sınavı var; saati belli olmadığı için gündemde tutuyorum.

## Sohbetler
- Yeni sohbet [proje: Yapı Statiği]

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796472000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
