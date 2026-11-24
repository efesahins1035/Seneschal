# hatirlatma · koşu 1

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 49 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:00` **Lumen → Yiğit [normal, mesaj]:** Bugün saat 14.00’te kafede vardiyan var.
- `11 Ara Cum 13:00` **Telegram → Yiğit:** Bugün saat 14.00’te kafede vardiyan var.
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T13:00","not":"Yarın 14:00'te kafede vardiyası var; 13:00'te hatırlatma istedi.","ozet":"13:00'te sana kafe vardiyanı hatırlatacağım."} → Gündeme eklendi (#1): 11 Aralık Cuma 13:00.
- #2 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Saat 13.00'te normal bildirimle hemen hatırlat: Bugün saat 14.00’te kafede vardiyan var.","ozet":"11 Aralık Cuma 13.00’te kafe vardiyanı hatırlatacağım."} → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #3 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","ozet":"11 Aralık Cuma 14.00’te kafede vardiyan var."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #4 hatirla [serbest/yapildi] {"tur":"gercek","konu":"kafe vardiyası","bilgi":"Yiğit'in kafede vardiyası var; bir vardiyası 11 Aralık 2026'da saat 14:00'teydi."} → Hafızaya yazıldı (#3).
- #5 gundem_guncelle [serbest/yapildi] {"id":1,"ne_zaman":"2026-12-11T14:00:00","not":"Bugün 14:00'te kafede vardiyası var; 13:00'te hatırlatma istedi."} → Gündem #1 güncellendi.
- #6 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti","not":"Vardiya hatırlatması zamanı geçti."} → Kapatmadın: #1 henüz gelmedi (11 Aralık Cuma 14:00). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.
- #7 sahibine_soyle [serbest/yapildi] {"mesaj":"Bugün saat 14.00’te kafede vardiyan var.","aciliyet":"normal","ne_zaman":"simdi"} → Sahibine iletildi.
- #8 sahibine_soyle [serbest/yapildi] {"mesaj":"Vardiyana bir saat kaldı; Chrome’da uzun süredir odaklanmışsın. Hazırlanıp çıkman gerekiyorsa araya koymayı unutma.","aciliyet":"normal","ne_zaman":"mola"} → Sahibin 255 dakikadır Chrome ile çalışıyor; bölmedin. İlk arasında (en geç 2 saatte) söylenecek. Tekrar söyleme.
- #9 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Gündem #1 güncellendi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım."}
- 11 Ara Cum 13:00 telegram: {"ts":1796983200000,"arac":"telegram","metin":"Bugün saat 14.00’te kafede vardiyan var.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)
- [gercek/kafe vardiyası] Yiğit'in kafede vardiyası var; bir vardiyası 11 Aralık 2026'da saat 14:00'teydi. (gecici, olay:olay)

## İlişkiler
- yok

## Gündem
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)

## Kendine notlar
- Saat 13.00'te normal bildirimle hemen hatırlat: Bugün saat 14.00’te kafede vardiyan var. (11 Ara Cum 13:00, bitti)

## Zihin: aklından geçenler
- 11 Ara Cum 12:00 Vardiyana iki saat var; 13.00 hatırlatması zaten yerinde.

## Zihin: kendi özeti
- Yiğit, gereksiz bildirimlerden rahatsız olur; önemli değilse sessizce not almak, önemliyse kısa ve net söylemek gerekir. Başkasına mesaj, arama, para, hesap, yayın veya silme gibi dışa dönük ya da geri alınamaz işler için önce onayını almak gerekir.

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Yarın 13:00 için kafe vardiyası hatırlatmasını gündemine ekledim.
- #2 ritim/aksam → dusunuldu: Yarın 13:00 için kafe vardiyası hatırlatmasını gündemine ekledim.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → dusunuldu: Gündemdeki vardiya bilgisini düzelttim: bugün 14:00’te. 13:00 hatırlatman duruyor.
- #5 kendim/not_zamani → dusunuldu: 13.00 hatırlatmasını şimdi ilettim.
- #6 ritim/gun_basi → dusunuldu: Dünkü kafe vardiyasını gündemden kapattım; geçti.

## Sohbetler
- Yeni sohbet
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
