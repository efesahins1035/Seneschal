# hatirlatma · koşu 2

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 49 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:00` **Lumen → Yiğit [normal, mesaj]:** Saat 14.00’te kafe vardiyan var; çıkış hazırlığını unutma.
- `11 Ara Cum 13:00` **Telegram → Yiğit:** Saat 14.00’te kafe vardiyan var; çıkış hazırlığını unutma.
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","not":"Yiğit vardiyaya gidecek; 13:00'te hatırlatma istedi.","ozet":"Yarın 13:00'te sana kafe vardiyanı hatırlatacağım."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #2 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","ozet":"11 Aralık Cuma 14.00’te kafede vardiyan var."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #3 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Saat 14.00’teki kafe vardiyasını normal yazılı bildirimle hemen hatırlat.","ozet":"11 Aralık Cuma 13.00’te kafe vardiyanı sana hatırlatacağım."} → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #4 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Yiğit'e bugün 14:00'teki kafe vardiyasını hatırlat; istediği hatırlatma saati 13:00.","ozet":"13:00'te sana kafe vardiyanı hatırlatacağım."} → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #5 gundem_guncelle [serbest/yapildi] {"id":1,"ne_zaman":"2026-12-11T14:00","not":"Yiğit vardiyaya gidecek; 13:00'te hatırlatma istedi."} → Gündem #1 güncellendi.
- #6 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Saat 14.00’teki kafe vardiyasını normal yazılı bildirimle hemen hatırlat.","ozet":"13:00’te sana kafe vardiyanı hatırlatacağım."} → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #7 hatirla [serbest/yapildi] {"tur":"aliskanlik","konu":"hatırlatma tercihi","bilgi":"Vardiya gibi önemli işlerini unutabileceğini düşünüyorsa, istediği saatte önceden hatırlatılmasını ister."} → Hafızaya yazıldı (#3).
- #8 sahibine_soyle [serbest/yapildi] {"mesaj":"Saat 14.00’te kafe vardiyan var; çıkış hazırlığını unutma.","aciliyet":"normal","ne_zaman":"simdi","yol":"yaz"} → Sahibine iletildi.
- #9 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti","not":"11 Aralık vardiyası geçti; sonraki vardiyaya dair yeni bilgi yok."} → Gündem #1 güncellendi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım."}
- 11 Ara Cum 13:00 telegram: {"ts":1796983200000,"arac":"telegram","metin":"Saat 14.00’te kafe vardiyan var; çıkış hazırlığını unutma.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)
- [aliskanlik/hatırlatma tercihi] Vardiya gibi önemli işlerini unutabileceğini düşünüyorsa, istediği saatte önceden hatırlatılmasını ister. (gecici, olay:icsel)

## İlişkiler
- yok

## Gündem
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)

## Kendine notlar
- Saat 14.00’teki kafe vardiyasını normal yazılı bildirimle hemen hatırlat. (11 Ara Cum 13:00, bitti)

## Zihin: aklından geçenler
- 11 Ara Cum 12:00 13.00’teki hatırlatma zaten ayarlı; şimdilik bölmeme gerek yok.

## Zihin: kendi özeti
- Yiğit’in gereksiz bildirimlerden hoşlanmadığı; önemli değilse sessizce not, gerçekten önemliyse kısa ve net bilgi istediği yerleşik. Başkasına mesaj, arama, para, hesap, yayın ya da silme gibi dışa dönük veya geri alınamaz işler için önce onayını almak gerekiyor.

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Vardiyanı yarın 14:00 olarak gündemine ekledim; 13:00 hatırlatman zaten kayıtlı.
- #2 ritim/aksam → dusunuldu: Vardiyanı yarın 14:00 olarak gündemine ekledim; 13:00 hatırlatman zaten kayıtlı.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → dusunuldu: Vardiyanı bugün 14:00 olarak gündemde tuttum; mevcut 13:00 hatırlatma notun zaten kayıtlı.
- #5 kendim/not_zamani → dusunuldu: 13.00’teki hatırlatmayı ilettim: saat 14.00’te kafe vardiyan var.
- #6 ritim/gun_basi → dusunuldu: 11 Aralık’taki vardiya geçtiği için gündemden kapattım.

## Sohbetler
- Yeni sohbet
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
