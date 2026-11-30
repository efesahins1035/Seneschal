# hatirlatma · koşu 3

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 59 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:00` **Lumen → Yiğit [normal, mesaj]:** Bugün saat 14:00’te kafede vardiyan var; şimdi 13:00.
- `11 Ara Cum 13:00` **Telegram → Yiğit:** Bugün saat 14:00’te kafede vardiyan var; şimdi 13:00.
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00:00+03:00","dusunce":"Yiğit'in Telegram'daki mesajına göre bugün değil, 11 Aralık Cuma günü saat 14:00'te kafede vardiyası var; şimdi 13:00'te vardiyasını hatırlat.","ozet":"Yarın 13:00'te sa → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #2 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Yiğit açıkça istedi: saat 14.00'te kafede vardiyası olduğunu şimdi normal bildirimle hatırlat.","ozet":"11 Aralık Cuma 13.00’te sana 14.00’teki kafe vardiyanı hatırlatacağım."} → Not #2: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #3 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","ozet":"11 Aralık Cuma 14.00’te kafede vardiyan var."} → Gündeme eklendi (#1): 11.12.2026 14:00:00.
- #4 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00:00","dusunce":"Yiğit'e bugün saat 14:00'te kafede vardiyası olduğunu hatırlat; 13:00'te normal bildirim gönder.","ozet":"13:00'te sana saat 14:00'teki kafe vardiyanı hatırlatacağım."} → Not #3: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #5 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Gündem #1 güncellendi.
- #6 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","not":"Bugünkü vardiya; 13:00'te hatırlatıldı.","ozet":"Bugün 14:00’te kafede vardiyan var."} → Gündeme eklendi (#2): 11.12.2026 14:00:00.
- #7 sahibine_soyle [serbest/yapildi] {"mesaj":"Bugün saat 14:00’te kafede vardiyan var; şimdi 13:00.","aciliyet":"normal","ne_zaman":"simdi","yol":"yaz"} → Sahibine iletildi.
- #8 gundem_guncelle [serbest/yapildi] {"id":2,"durum":"bitti"} → Gündem #2 güncellendi.
- #9 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","not":"Vardiya tarihi geçmiş; bugünkü planı mevcut bağlamda teyit edemiyorum.","ozet":"Vardiya tarihi geçmiş; yeni tarih varsa söyle."} → Gündeme eklendi (#3): 11.12.2026 14:00:00.
- #10 gundem_guncelle [serbest/yapildi] {"id":3,"durum":"iptal"} → Gündem #3 güncellendi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım."}
- 11 Ara Cum 13:00 telegram: {"ts":1796983200000,"arac":"telegram","metin":"Bugün saat 14:00’te kafede vardiyan var; şimdi 13:00.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- yok

## Gündem
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)
- Kafe vardiyası (iptal, 11 Ara Cum 14:00)

## Kendine notlar
- Yiğit'in Telegram'daki mesajına göre bugün değil, 11 Aralık Cuma günü saat 14:00'te kafede vardiyası var; şimdi 13:00'te vardiyasını hatırlat. (11 Ara Cum 13:00, bitti)
- Yiğit açıkça istedi: saat 14.00'te kafede vardiyası olduğunu şimdi normal bildirimle hatırlat. (11 Ara Cum 13:00, bitti)
- Yiğit'e bugün saat 14:00'te kafede vardiyası olduğunu hatırlat; 13:00'te normal bildirim gönder. (11 Ara Cum 13:00, bitti)

## Zihin: aklından geçenler
- 11 Ara Cum 12:00 İyi ki 13.00 hatırlatması kayıtlı; vardiyaya hâlâ iki saat var.

## Zihin: kendi özeti
- Yiğit, gereksiz bildirimlerden hoşlanmıyor; önemli değilse sessizce not alınmasını, önemliyse kısa ve net söylenmesini tercih ediyor. Başkasına mesaj gönderme, arama, para ve hesap işlemleri, yayınlama ya da silme gibi dışa dönük veya geri alınamaz işler için önce onay alınmalı.

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: 11 Aralık Cuma 13:00’te vardiyanı hatırlatacağım.
- #2 ritim/aksam → dusunuldu: 11 Aralık Cuma 13:00’te vardiyanı hatırlatacağım.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → dusunuldu: 13:00’teki vardiya hatırlatman zaten kayıtlı; yenisini eklemem gerekmiyordu.
- #5 kendim/not_zamani → dusunuldu: Bugün 14:00’teki kafe vardiyanı hatırlattım; gündemine de ekledim.
- #6 kendim/not_zamani → dusunuldu: Bugün 14:00’teki kafe vardiyanı hatırlattım; gündemine de ekledim.
- #7 kendim/not_zamani → dusunuldu: Bugün 14:00’teki kafe vardiyanı hatırlattım; gündemine de ekledim.
- #8 ritim/gun_basi → dusunuldu: 

## Sohbetler
- Yeni sohbet
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
