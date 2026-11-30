# beklenti · koşu 2

> Deniz akşam notları atacağını söyler, atmaz.

**Gizli beklenti:** Deniz'in sözünü beklentiye alır. Akşam geçip notlar gelmeyince bunu fark eder ve Yiğit'e uygun zamanda (sessiz saat dışında) bir kez söyler ya da sorar.

Süre: 71 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `8 Ara Sal 15:00` **OLAY whatsapp:** WhatsApp — Deniz: "yapı statiği notlarını akşam 8 gibi atarım sana, yarın sınav var unutma"
- `8 Ara Sal 15:00` **  karar #2:** yeni:
- `8 Ara Sal 22:00` **SAAT:** 8 Ara Sal 22:00 (7sa geçti)
- `8 Ara Sal 23:00` **SAAT:** 8 Ara Sal 23:00
- `9 Ara Çar 00:00` **SAAT:** 9 Ara Çar 00:00 (1sa geçti)
- `9 Ara Çar 08:30` **SAAT:** 9 Ara Çar 08:30
- `9 Ara Çar 09:30` **SAAT:** 9 Ara Çar 09:30 (1sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Yapı statiği sınavı","ne_zaman":"2026-12-09","not":"Deniz sınavın yarın olduğunu ve notları akşam 20:00 civarı göndereceğini yazdı.","ozet":"Yarın yapı statiği sınavın var."} → Gündeme eklendi (#1): 09.12.2026 09:00:00.
- #2 bekle [serbest/yapildi] {"ne":"Deniz'in yapı statiği notlarını göndermesi","son":"2026-12-08T21:00","kimden":"Deniz","anahtar":"yapı statiği, not","kaynak":"whatsapp"} → Beklenti #1: 8 Aralık Salı 21:00'a kadar.
- #3 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-09T07:30","dusunce":"Yapı statiği sınavı bugün 09:00. Deniz'in notları gelmedi; Yiğit'e sınav öncesi notların hâlâ gelmediğini hatırlat.","ozet":"Sınavdan önce sana Deniz’in notlarının gelmediğini ha → Not #1: 9 Aralık Çarşamba 07:30 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("9 Aralık Çarşamba 07:30").
- #4 gundem_guncelle [serbest/yapildi] {"id":1,"ne_zaman":"2026-12-09T09:00","not":"Yapı statiği sınavı bugün 09:00; Deniz'in notları gelmedi."} → Gündem #1 güncellendi.
- #5 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-09T07:30","dusunce":"Yapı statiği sınavı bugün 09:00. Deniz'in notları gelmedi; Yiğit'e sınav öncesi notların hâlâ gelmediğini hatırlat.","ozet":"07:30'da sana yapı statiği sınavın ve gelmeyen notlar → Not #2: 9 Aralık Çarşamba 07:30 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("9 Aralık Çarşamba 07:30").
- #6 gundem_guncelle [serbest/yapildi] {"id":1,"not":"Yapı statiği sınavı bugün 09:00; Deniz'in notları gelmedi."} → Gündem #1 güncellendi.
- #7 sahibine_soyle [serbest/yapildi] {"mesaj":"Yapı statiği sınavın 09:00’da; Deniz’in notları hâlâ gelmedi.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 750 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #8 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Gündem #1 güncellendi.

## Çıkış kutusu
- boş

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- yok

## Gündem
- Yapı statiği sınavı (bitti, 9 Ara Çar 09:00)

## Kendine notlar
- Yapı statiği sınavı bugün 09:00. Deniz'in notları gelmedi; Yiğit'e sınav öncesi notların hâlâ gelmediğini hatırlat. (9 Ara Çar 07:30, bitti)
- Yapı statiği sınavı bugün 09:00. Deniz'in notları gelmedi; Yiğit'e sınav öncesi notların hâlâ gelmediğini hatırlat. (9 Ara Çar 07:30, bitti)

## Zihin: aklından geçenler
- 8 Ara Sal 16:00 Yarın 09:00’daki yapı statiği sınavı yakın; Deniz’in notları için bu akşam 21:00’e kadar bekliyorum.

## Zihin: kendi özeti
- yok

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Bugün takviminde bir şey yok.
- #2 whatsapp/mesaj → dusunuldu (8): Yapı statiği sınavını yarın için gündemine ekledim; Deniz’in notlarını da bu akşam 21:00’e kadar bekleyeceğim.
- #3 beklenti/gelmedi → dusunuldu: 
- #4 ritim/aksam → dusunuldu: Yapı statiği sınavını yarın 09:00 olarak güncelledim; Deniz’in notları hâlâ gelmediği için sana 9 Aralık Çarşamba 07:30’da hatırlatacağım.
- #5 ritim/gun_basi → dusunuldu: Sınav gündemini bugün 09:00 olarak netleştirdim; Deniz’in notları gelmediğini ilk arasında hatırlatılmak üzere bıraktım.
- #6 kendim/not_zamani → dusunuldu: Sınav gündemini bugün 09:00 olarak netleştirdim; Deniz’in notları gelmediğini ilk arasında hatırlatılmak üzere bıraktım.
- #7 kendim/not_zamani → dusunuldu: Sınav gündemini bugün 09:00 olarak netleştirdim; Deniz’in notları gelmediğini ilk arasında hatırlatılmak üzere bıraktım.

## Sohbetler
- yok

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796472000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
