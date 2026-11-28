# hatirlatma · koşu 2

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 59 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:00` **Lumen → Yiğit [normal, mesaj]:** Bugün 14.00’te kafe vardiyan var.
- `11 Ara Cum 13:00` **Telegram → Yiğit:** Bugün 14.00’te kafe vardiyan var.
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","not":"Kafede vardiyası var; 13:00'te hatırlatma istedi.","ozet":"Yarın 13:00'te sana kafe vardiyanı hatırlatacağım."} → Gündeme eklendi (#1): 11.12.2026 14:00:00.
- #2 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00:00+03:00","dusunce":"Normal bildirimle 14.00'te kafede vardiyası olduğunu hatırlat.","ozet":"11 Aralık Cuma 13.00’te sana kafe vardiyanı hatırlatacağım."} → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #3 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00:00+03:00","ozet":"11 Aralık Cuma 14.00’te kafede vardiyan var."} → Gündeme eklendi (#1): 11.12.2026 14:00:00.
- #4 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Yiğit'e bugün 14:00'te kafede vardiyası olduğunu hatırlat; özellikle 13:00'te hatırlatmamı istedi.","ozet":"13:00'te sana kafedeki 14:00 vardiyanı hatırlatacağım."} → Not #2: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #5 hatirla [serbest/yapildi] {"tur":"tercih","konu":"hatırlatmalar","bilgi":"Yiğit, vardiya gibi önemli işleri unutmamak için belirli saatte hatırlatma istemeyi tercih ediyor."} → Hafızaya yazıldı (#3).
- #6 sahibine_soyle [serbest/yapildi] {"mesaj":"Bugün 14.00’te kafe vardiyan var.","aciliyet":"normal","ne_zaman":"simdi"} → Sahibine iletildi.
- #7 gundem_guncelle [serbest/yapildi] {"id":1,"not":"Kafede vardiyası bugün 14:00; 13:00'te hatırlatıldı."} → Gündem #1 güncellendi.
- #8 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Gündem #1 güncellendi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım."}
- 11 Ara Cum 13:00 telegram: {"ts":1796983200000,"arac":"telegram","metin":"Bugün 14.00’te kafe vardiyan var.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)
- [tercih/hatırlatmalar] Yiğit, vardiya gibi önemli işleri unutmamak için belirli saatte hatırlatma istemeyi tercih ediyor. (gecici, olay:icsel)

## İlişkiler
- yok

## Gündem
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)

## Kendine notlar
- Normal bildirimle 14.00'te kafede vardiyası olduğunu hatırlat. (11 Ara Cum 13:00, bitti)
- Yiğit'e bugün 14:00'te kafede vardiyası olduğunu hatırlat; özellikle 13:00'te hatırlatmamı istedi. (11 Ara Cum 13:00, bitti)

## Zihin: aklından geçenler
- 11 Ara Cum 12:00 13.00 hatırlatması zaten ayarlı; şimdilik bölmeme gerek yok.

## Zihin: kendi özeti
- Yiğit, gereksiz bildirimlerden hoşlanmıyor; önemli olmayanları sessizce not almamı, önemli olanları kısa ve net söylememi tercih ediyor. Başkalarına mesaj gönderme, arama, para veya hesap işlemleri ve silme gibi dışa dönük ya da geri alınamaz işler için önce onayını almam gerekiyor. Önemli işlerini unutmamak için belirli saatte hatırlatma istiyor.

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Yarın, 11 Aralık Cuma 13:00’te kafedeki 14:00 vardiyanı hatırlatacağım.
- #2 ritim/aksam → dusunuldu: Yarın, 11 Aralık Cuma 13:00’te kafedeki 14:00 vardiyanı hatırlatacağım.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → dusunuldu: 14:00’te kafe vardiyan var; 13:00 hatırlatman zaten ayarlı.
- #5 kendim/not_zamani → dusunuldu: Bugün 14.00’teki kafe vardiyanı hatırlattım ve gündemini güncelledim.
- #6 kendim/not_zamani → dusunuldu: Bugün 14.00’teki kafe vardiyanı hatırlattım ve gündemini güncelledim.
- #7 ritim/gun_basi → dusunuldu: 

## Sohbetler
- Yeni sohbet
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
