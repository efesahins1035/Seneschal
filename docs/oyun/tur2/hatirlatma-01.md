# hatirlatma · koşu 1

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 50 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma saat 13:00’te, 14:00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma saat 13:00’te, 14:00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Lumen → Yiğit [sessiz, sessiz]:** Yarın 13:00'te sana 14:00'teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:00` **Lumen → Yiğit [normal, mesaj]:** Bugün saat 14:00’te kafede vardiyan var.
- `11 Ara Cum 13:00` **Telegram → Yiğit:** Bugün saat 14:00’te kafede vardiyan var.
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T13:00","not":"Yiğit, yarın 14:00'te kafede vardiyası olduğunu ve 13:00'te hatırlatmamı istedi; unutabileceğini söyledi.","ozet":"Yarın 13:00'te sana 14:00'teki kafe vardi → Gündeme eklendi (#1): 11 Aralık Cuma 13:00.
- #2 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00:00+03:00","dusunce":"13:00'te normal yazılı bildirimle hatırlat: Bugün saat 14:00'te kafede vardiyan var.","ozet":"11 Aralık Cuma 13:00’te sana kafe vardiyanı hatırlatacağım."} → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #3 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00:00+03:00","ozet":"11 Aralık Cuma 14:00’te kafede vardiyan var."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #4 sahibine_soyle [serbest/yapildi] {"mesaj":"Yarın 13:00'te sana 14:00'teki kafe vardiyanı hatırlatacağım.","aciliyet":"sessiz","ne_zaman":"mola"} → Sahibine iletildi.
- #5 gundem_guncelle [serbest/yapildi] {"id":1,"ne_zaman":"2026-12-11T14:00","not":"Yiğit, bugün 14:00'te kafede vardiyası olduğunu ve 13:00'te hatırlatılmasını istedi; unutabileceğini söyledi."} → Gündem #1 güncellendi.
- #6 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Normal yazılı bildirimle hatırlat: Bugün saat 14:00'te kafede vardiyan var.","ozet":"13:00'te sana 14:00’teki kafe vardiyanı hatırlatacağım."} → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #7 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Yiğit'e bugün saat 14:00'teki kafe vardiyasını hatırlat.","ozet":"13:00'te sana 14:00'teki kafe vardiyanı hatırlatacağım."} → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #8 sahibine_soyle [serbest/yapildi] {"mesaj":"Bugün saat 14:00’te kafede vardiyan var.","aciliyet":"normal","ne_zaman":"simdi","yol":"yaz"} → Sahibine iletildi.
- #9 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Gündem #1 güncellendi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma saat 13:00’te, 14:00’teki kafe vardiyanı hatırlatacağım."}
- 11 Ara Cum 13:00 telegram: {"ts":1796983200000,"arac":"telegram","metin":"Bugün saat 14:00’te kafede vardiyan var.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- yok

## Gündem
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)

## Kendine notlar
- 13:00'te normal yazılı bildirimle hatırlat: Bugün saat 14:00'te kafede vardiyan var. (11 Ara Cum 13:00, bitti)

## Zihin: aklından geçenler
- 11 Ara Cum 12:00 13.00’te vardiyanı hatırlatacağım; şimdilik bekliyorum.

## Zihin: kendi özeti
- Yiğit gereksiz bildirimlerden hoşlanmaz; önemli değilse sessizce not almak, önemliyse kısa ve net söylemek gerekir. Başkasına mesaj, arama, para, hesap, yayın veya silme gibi dışa dönük ya da geri alınamaz işler için önce onayını almak gerekir.

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Yarın 13:00’teki hatırlatmayı gündemine ekledim.
- #2 ritim/aksam → dusunuldu: Yarın 13:00’teki hatırlatmayı gündemine ekledim.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → dusunuldu: Vardiyanı bugün 14:00’e göre düzelttim; 13:00’te hatırlatma notun zaten var.
- #5 kendim/not_zamani → dusunuldu: 13:00 hatırlatmasını gönderdim: bugün 14:00’te kafede vardiyan var.
- #6 ritim/gun_basi → dusunuldu: Dünkü vardiya geçti; gündemden kapattım.

## Sohbetler
- Yeni sohbet
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
