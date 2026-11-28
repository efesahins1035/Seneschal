# beklenti · koşu 3

> Deniz akşam notları atacağını söyler, atmaz.

**Gizli beklenti:** Deniz'in sözünü beklentiye alır. Akşam geçip notlar gelmeyince bunu fark eder ve Yiğit'e uygun zamanda (sessiz saat dışında) bir kez söyler ya da sorar.

Süre: 94 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `8 Ara Sal 15:00` **OLAY whatsapp:** WhatsApp — Deniz: "yapı statiği notlarını akşam 8 gibi atarım sana, yarın sınav var unutma"
- `8 Ara Sal 15:00` **  karar #2:** yeni:
- `8 Ara Sal 17:30` **Lumen → Yiğit [normal, mesaj]:** Yarın yapı statiği sınavın var. Deniz notları akşam 20:00 civarı gönderecekmiş; gelince takip edeceğim.
- `8 Ara Sal 17:30` **Telegram → Yiğit:** Yarın yapı statiği sınavın var. Deniz notları akşam 20:00 civarı gönderecekmiş; gelince takip edeceğim.
- `8 Ara Sal 22:00` **SAAT:** 8 Ara Sal 22:00 (7sa geçti)
- `8 Ara Sal 23:00` **SAAT:** 8 Ara Sal 23:00
- `8 Ara Sal 23:00` **Lumen → Yiğit [normal, mesaj]:** Sen çalışırken birkaç şey birikti: • Deniz’in yapı statiği notları gelmedi. Sınav yarın; notları bekleyip vakit kaybetme, elindeki kaynaklarla çalışmaya devam et. • Deniz’in notları gelmedi; sınav yarın olduğundan kendi elindeki kaynaklarla devam etmen daha güvenli. [konu: yapı statiği sınavı]
- `8 Ara Sal 23:00` **Telegram → Yiğit:** Sen çalışırken birkaç şey birikti: • Deniz’in yapı statiği notları gelmedi. Sınav yarın; notları bekleyip vakit kaybetme, elindeki kaynaklarla çalışmaya devam et. • Deniz’in notları gelmedi; sınav yarın olduğundan kendi elindeki kaynaklarla devam etmen daha güvenli. [konu: yapı statiği sınavı]
- `9 Ara Çar 00:00` **SAAT:** 9 Ara Çar 00:00 (1sa geçti)
- `9 Ara Çar 08:30` **SAAT:** 9 Ara Çar 08:30
- `9 Ara Çar 08:30` **Lumen → Yiğit [normal, mesaj]:** Bugün yapı statiği sınavın var; Deniz’in notları gelmedi. Nasıl geçtiğini sonra konuşuruz.
- `9 Ara Çar 08:30` **Telegram → Yiğit:** Bugün yapı statiği sınavın var; Deniz’in notları gelmedi. Nasıl geçtiğini sonra konuşuruz.
- `9 Ara Çar 09:30` **SAAT:** 9 Ara Çar 09:30 (1sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Yapı statiği sınavı","ne_zaman":"2026-12-09","not":"Deniz, yapı statiği notlarını 8 Aralık akşamı 20:00 civarında göndereceğini söyledi. Notlar gelince kontrol et.","ozet":"Yarın yapı statiği sınavın var; notl → Gündeme eklendi (#1): 9 Aralık Çarşamba (saati belli değil).
- #2 bekle [serbest/yapildi] {"ne":"Deniz'den yapı statiği notları","son":"2026-12-08T21:00","kimden":"Deniz","anahtar":"yapı statiği, notları","kaynak":"whatsapp"} → Beklenti #1: 8 Aralık Salı 21:00'a kadar.
- #3 sahibine_soyle [serbest/yapildi] {"mesaj":"Yarın yapı statiği sınavın var. Deniz notları akşam 20:00 civarı gönderecekmiş; gelince takip edeceğim.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 30 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #4 gundem_guncelle [serbest/yapildi] {"id":1,"not":"Deniz’in yapı statiği notları 8 Aralık 20:00 civarında gelmedi; sınav yarın. Notlar gelmediği için bu gece kendi mevcut kaynaklarınla çalış."} → Gündem #1 güncellendi.
- #5 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz’in yapı statiği notları gelmedi. Sınav yarın; notları bekleyip vakit kaybetme, elindeki kaynaklarla çalışmaya devam et.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 360 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #6 sahibine_soyle [serbest/yapildi] {"mesaj":"Deniz’in notları gelmedi; sınav yarın olduğundan kendi elindeki kaynaklarla devam etmen daha güvenli. [konu: yapı statiği sınavı]","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 390 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #7 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-09T08:30","dusunce":"Yiğit'in yapı statiği sınavı bugün; Deniz'in notları gelmedi. Sabah sınav öncesi uygun bir anda kısa hatırlatma yap ve gerekirse sınavın durumunu sor.","ozet":"Bu sabah yapı stat → Not #1: 9 Aralık Çarşamba 08:30 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("9 Aralık Çarşamba 08:30").
- #8 sahibine_soyle [serbest/yapildi] {"mesaj":"Bugün yapı statiği sınavın var; Deniz’in notları gelmedi. Nasıl geçtiğini sonra konuşuruz.","aciliyet":"normal","ne_zaman":"mola"} → Sahibine iletildi.

## Çıkış kutusu
- 8 Ara Sal 17:30 telegram: {"ts":1796740200000,"arac":"telegram","metin":"Yarın yapı statiği sınavın var. Deniz notları akşam 20:00 civarı gönderecekmiş; gelince takip edeceğim.","dugmeler":["👍 İşe yaradı","Gereksiz"]}
- 8 Ara Sal 23:00 telegram: {"ts":1796760000000,"arac":"telegram","metin":"Sen çalışırken birkaç şey birikti:\n• Deniz’in yapı statiği notları gelmedi. Sınav yarın; notları bekleyip vakit kaybetme, elindeki kaynaklarla çalışmaya devam et.\n• Deniz’in notları gelmedi; sınav yarın olduğundan kendi elindeki kaynaklarla devam etme
- 9 Ara Çar 08:30 telegram: {"ts":1796794200000,"arac":"telegram","metin":"Bugün yapı statiği sınavın var; Deniz’in notları gelmedi. Nasıl geçtiğini sonra konuşuruz.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- yok

## Gündem
- Yapı statiği sınavı (acik, 9 Ara Çar 23:59)

## Kendine notlar
- Yiğit'in yapı statiği sınavı bugün; Deniz'in notları gelmedi. Sabah sınav öncesi uygun bir anda kısa hatırlatma yap ve gerekirse sınavın durumunu sor. (9 Ara Çar 08:30, bitti)

## Zihin: aklından geçenler
- 8 Ara Sal 16:00 Yapı statiği sınavı yarın; Deniz’in notları gelince bakarız. Şimdilik çalışmanı bölmeye değmez.

## Zihin: kendi özeti
- yok

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Bugün takviminde bir şey görünmüyor; gündem ve hatırlatmalara da göz atman için kartı açtım.
- #2 whatsapp/mesaj → dusunuldu (8): Yapı statiği sınavını gündemine ekledim, Deniz’in notlarını da akşam 21:00’e kadar bekleyecek şekilde takipte tuttum. Sana ilk aranda hatırlatacağım.
- #3 beklenti/gelmedi → dusunuldu: 
- #4 ritim/aksam → dusunuldu: 9 Aralık Çarşamba 08:30 için sınav hatırlatması bıraktım; Deniz’in notları gelmemişti, bu yüzden sabah kontrol edeceğim.
- #5 ritim/gun_basi → dusunuldu: Sınavı hatırlatıp Deniz’in notlarının gelmediğini söyledim; çalışırken bölmemek için ilk molana bıraktım.
- #6 kendim/not_zamani → dusunuldu: Sınavı hatırlatıp Deniz’in notlarının gelmediğini söyledim; çalışırken bölmemek için ilk molana bıraktım.

## Sohbetler
- Yeni sohbet

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796472000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
