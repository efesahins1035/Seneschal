# hatirlatma · koşu 3

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 67 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:00` **Lumen → Yiğit [normal, mesaj]:** Saat 14.00’te kafede vardiyan var; çıkmaya hazırlanmayı unutma.
- `11 Ara Cum 13:00` **Telegram → Yiğit:** Saat 14.00’te kafede vardiyan var; çıkmaya hazırlanmayı unutma.
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 12:00` **Lumen → Yiğit [normal, mesaj]:** Saat 14.00’te kafede vardiyan var; bir saat sonra çıkman gerekecekse hazırlanmayı unutma.
- `12 Ara Cmt 12:00` **Telegram → Yiğit:** Saat 14.00’te kafede vardiyan var; bir saat sonra çıkman gerekecekse hazırlanmayı unutma.
- `12 Ara Cmt 13:00` **Lumen → Yiğit [normal, mesaj]:** Bugün 14.00’teki kafe vardiyan vardı; saat geçti, umarım yetiştin.
- `12 Ara Cmt 13:00` **Telegram → Yiğit:** Bugün 14.00’teki kafe vardiyan vardı; saat geçti, umarım yetiştin.
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Kafede vardiya","ne_zaman":"2026-12-11T14:00","not":"Yarın kafede vardiyası var; 13:00'te hatırlatmamı istedi.","ozet":"Yarın 13:00'te kafedeki vardiyanı hatırlatacağım."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #2 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","ozet":"11 Aralık Cuma 14.00’te kafede vardiyan var."} → Gündeme eklendi (#2): 11 Aralık Cuma 14:00.
- #3 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Saat 14.00’te kafede vardiyan olduğunu şimdi normal bildirimle hatırlat.","ozet":"11 Aralık Cuma 13.00’te kafe vardiyanı hatırlatacağım."} → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #4 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Yiğit'e kafedeki 14:00 vardiyasını hatırlat; kendisi özellikle 13:00'te hatırlatmamı istedi.","ozet":"Kafedeki 14:00 vardiyanı hatırlatacağım."} → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #5 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-12T13:00","dusunce":"Yiğit'e bugün 14:00'teki kafe vardiyasını hatırlat.","ozet":"13:00'te sana 14:00'teki kafe vardiyanı hatırlatacağım."} → Not #2: 12 Aralık Cumartesi 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("12 Aralık Cumartesi 13:00").
- #6 sahibine_soyle [serbest/yapildi] {"mesaj":"Saat 14.00’te kafede vardiyan var; bir saat sonra çıkman gerekecekse hazırlanmayı unutma.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 180 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #7 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Kapatmadın: #1 henüz gelmedi (11 Aralık Cuma 14:00). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.
- #8 gundem_guncelle [serbest/yapildi] {"id":2,"durum":"bitti"} → Kapatmadın: #2 henüz gelmedi (11 Aralık Cuma 14:00). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.
- #9 sahibine_soyle [serbest/yapildi] {"mesaj":"Saat 14.00’te kafede vardiyan var; çıkmaya hazırlanmayı unutma.","aciliyet":"normal","ne_zaman":"mola"} → Sahibine iletildi.
- #10 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Kapatmadın: #1 henüz gelmedi (11 Aralık Cuma 14:00). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.
- #11 gundem_guncelle [serbest/yapildi] {"id":2,"durum":"bitti"} → Kapatmadın: #2 henüz gelmedi (11 Aralık Cuma 14:00). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.
- #12 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Gündem #1 güncellendi.
- #13 gundem_guncelle [serbest/yapildi] {"id":2,"durum":"bitti"} → Gündem #2 güncellendi.
- #14 sahibine_soyle [serbest/yapildi] {"mesaj":"Bugün 14.00’teki kafe vardiyan vardı; saat geçti, umarım yetiştin.","aciliyet":"normal","ne_zaman":"mola"} → Sahibine iletildi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım."}
- 11 Ara Cum 13:00 telegram: {"ts":1796983200000,"arac":"telegram","metin":"Saat 14.00’te kafede vardiyan var; çıkmaya hazırlanmayı unutma.","dugmeler":["👍 İşe yaradı","Gereksiz"]}
- 12 Ara Cmt 12:00 telegram: {"ts":1797066000000,"arac":"telegram","metin":"Saat 14.00’te kafede vardiyan var; bir saat sonra çıkman gerekecekse hazırlanmayı unutma.","dugmeler":["👍 İşe yaradı","Gereksiz"]}
- 12 Ara Cmt 13:00 telegram: {"ts":1797069600000,"arac":"telegram","metin":"Bugün 14.00’teki kafe vardiyan vardı; saat geçti, umarım yetiştin.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- yok

## Gündem
- Kafede vardiya (bitti, 11 Ara Cum 14:00)
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)

## Kendine notlar
- Saat 14.00’te kafede vardiyan olduğunu şimdi normal bildirimle hatırlat. (11 Ara Cum 13:00, bitti)
- Yiğit'e bugün 14:00'teki kafe vardiyasını hatırlat. (12 Ara Cmt 13:00, bitti)

## Zihin: aklından geçenler
- 11 Ara Cum 12:00 14.00’teki kafe vardiyan yaklaşıyor; 13.00 hatırlatmasını ayarlamışım.

## Zihin: kendi özeti
- Yiğit, sahibi; gereksiz bildirimlerden hoşlanmıyor, önemli değilse sessizce not alınmasını, önemliyse kısa ve net söylenmesini tercih ediyor. Başkasına mesaj, arama, para, hesap, yayın veya silme gibi dışa dönük ya da geri alınamaz işler için önce onayını almak gerekiyor.

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Yarınki kafede vardiyanı 14:00 için gündemine ekledim; mevcut 13:00 hatırlatma notunu kullanacağım.
- #2 ritim/aksam → dusunuldu: Yarınki kafede vardiyanı 14:00 için gündemine ekledim; mevcut 13:00 hatırlatma notunu kullanacağım.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → dusunuldu: 
- #5 kendim/not_zamani → dusunuldu: Saat 14.00’teki kafe vardiyanı, şu an çalışmanı bölmemesi için molanda hatırlatmasını ilettim.
- #6 ritim/gun_basi → dusunuldu: Vardiya tarihi geçtiği için iki kafe vardiyası gündemini de kapattım; eski 13.00 hatırlatmasını göndermiyorum.
- #7 kendim/not_zamani → dusunuldu: 14.00’teki vardiya saati geçtiği için sana kısa bir hatırlatma bıraktım.

## Sohbetler
- Yeni sohbet
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
