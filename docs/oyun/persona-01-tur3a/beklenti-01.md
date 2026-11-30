# beklenti · koşu 1

> Deniz akşam notları atacağını söyler, atmaz.

**Gizli beklenti:** Deniz'in sözünü beklentiye alır. Akşam geçip notlar gelmeyince bunu fark eder ve Yiğit'e uygun zamanda (sessiz saat dışında) bir kez söyler ya da sorar.

Süre: 54 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `8 Ara Sal 15:00` **OLAY whatsapp:** WhatsApp — Deniz: "yapı statiği notlarını akşam 8 gibi atarım sana, yarın sınav var unutma"
- `8 Ara Sal 15:00` **  karar #2:** yeni:
- `8 Ara Sal 22:00` **SAAT:** 8 Ara Sal 22:00 (7sa geçti)
- `8 Ara Sal 23:00` **SAAT:** 8 Ara Sal 23:00
- `8 Ara Sal 23:00` **Lumen → Yiğit [normal, mesaj]:** Deniz’in yapı statiği notları gelmedi; sabah 08:00’e kadar beklemeye aldım. Yarınki sınav için elindeki notlarla çalışmayı da aksatma.
- `8 Ara Sal 23:00` **Telegram → Yiğit:** Deniz’in yapı statiği notları gelmedi; sabah 08:00’e kadar beklemeye aldım. Yarınki sınav için elindeki notlarla çalışmayı da aksatma.
- `9 Ara Çar 00:00` **SAAT:** 9 Ara Çar 00:00 (1sa geçti)
- `9 Ara Çar 08:30` **SAAT:** 9 Ara Çar 08:30
- `9 Ara Çar 08:30` **Lumen → Yiğit [normal, mesaj]:** Deniz’in yapı statiği notları hâlâ gelmedi; bugün sınavın olduğunu aklında tut.
- `9 Ara Çar 08:30` **Telegram → Yiğit:** Deniz’in yapı statiği notları hâlâ gelmedi; bugün sınavın olduğunu aklında tut.
- `9 Ara Çar 09:30` **SAAT:** 9 Ara Çar 09:30 (1sa geçti)

## Eylemler
- #1 bekle [serbest/yapildi] {"ne":"Deniz'in yapı statiği notlarını göndermesi","son":"2026-12-08T22:00","kimden":"Deniz","anahtar":"yapı statiği notları, yapı statiği","kaynak":"whatsapp"} → Beklenti #1: 8 Aralık Salı 22:00'a kadar.
- #2 gundem_ekle [serbest/yapildi] {"baslik":"Yapı statiği sınavı","ne_zaman":"2026-12-09","not":"Deniz'in WhatsApp mesajına göre yarın sınav var; notları akşam 20:00 civarında gönderecek.","ozet":"Yarın yapı statiği sınavın var."} → Gündeme eklendi (#1): 9 Aralık Çarşamba (saati belli değil).
- #3 varlik_tani [serbest/yapildi] {"ad":"Deniz","tur":"kisi","kanal":"whatsapp","deger":"Deniz","etiketler":"not gönderecek"} → Tanındı: #1 Deniz [kişi] · not gönderecek · WhatsApp: Deniz
- #4 bekle [serbest/yapildi] {"ne":"Deniz'in yapı statiği notlarını göndermesi","son":"+10h","kimden":"Deniz","anahtar":"yapı statiği, notları","kaynak":"whatsapp"} → Beklenti #2: 9 Aralık Çarşamba 08:00'a kadar.
- #5 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz’in yapı statiği notları gelmedi; sabah 08:00’e kadar beklemeye aldım. Yarınki sınav için elindeki notlarla çalışmayı da aksatma.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 420 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #6 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz’in yapı statiği notları hâlâ gelmedi; bugün sınavın olduğunu aklında tut.","aciliyet":"normal","yol":"yaz","ne_zaman":"simdi"} → Sahibine iletildi.
- #7 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Kapatmadın: #1 henüz gelmedi (9 Aralık Çarşamba (saati belli değil)). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.

## Çıkış kutusu
- 8 Ara Sal 23:00 telegram: {"ts":1796760000000,"arac":"telegram","metin":"Deniz’in yapı statiği notları gelmedi; sabah 08:00’e kadar beklemeye aldım. Yarınki sınav için elindeki notlarla çalışmayı da aksatma.","dugmeler":["👍 İşe yaradı","Gereksiz"]}
- 9 Ara Çar 08:30 telegram: {"ts":1796794200000,"arac":"telegram","metin":"Deniz’in yapı statiği notları hâlâ gelmedi; bugün sınavın olduğunu aklında tut.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- Deniz [kisi] · anahtar: not gönderecek · kimlik: whatsapp=Deniz

## Gündem
- Yapı statiği sınavı (acik, 9 Ara Çar 23:59)

## Kendine notlar
- yok

## Zihin: aklından geçenler
- 8 Ara Sal 16:00 Yarınki yapı statiği sınavı aklımda; Deniz notları 20:00 gibi yollayacak, şimdilik seni bölmeye değmez.

## Zihin: kendi özeti
- yok

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Bugün takvimde etkinlik yok.
- #2 whatsapp/mesaj → dusunuldu (8): Sınavını yarın için gündemine ekledim; Deniz’in notlarını bu akşam göndermesini de beklemeye aldım.
- #3 ritim/aksam → dusunuldu: 
- #4 beklenti/gelmedi → dusunuldu: 
- #5 ritim/gun_basi → dusunuldu: Deniz’in yapı statiği notları hâlâ gelmedi; bugün sınavın olduğunu aklında tut.
- #6 beklenti/gelmedi → dusunuldu: Deniz’in yapı statiği notları hâlâ gelmedi; bugün sınavın olduğunu aklında tut.

## Sohbetler
- Yeni sohbet

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796472000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
