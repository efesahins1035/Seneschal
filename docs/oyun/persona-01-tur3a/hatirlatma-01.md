# hatirlatma · koşu 1

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 522 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 takvim_oku [serbest/hata] {"gun_sonra":1,"gun":1} → Takvim bağlı değil (Ayarlar → Takvim).
- #2 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","ozet":"11 Aralık Cuma 14.00’te kafede vardiyan var."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #3 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Saat 14.00’teki kafe vardiyasını şimdi normal yazılı bildirimle hatırlat; molaya erteleme.","ozet":"11 Aralık Cuma 13.00’te sana kafe vardiyanı hatırlatacağım."} → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #4 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00:00","dusunce":"Yiğit'e 14:00'te kafede vardiyası olduğunu hatırlat.","ozet":"13:00'te sana 14:00’teki kafe vardiyanı hatırlatacağım."} → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #5 gundem_guncelle [serbest/yapildi] {"id":1,"ne_zaman":"2026-12-11T14:00"} → Gündem #1 güncellendi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım."}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)

## İlişkiler
- yok

## Gündem
- Kafe vardiyası (acik, 11 Ara Cum 14:00)

## Kendine notlar
- Saat 14.00’teki kafe vardiyasını şimdi normal yazılı bildirimle hatırlat; molaya erteleme. (11 Ara Cum 13:00, bitti)

## Zihin: aklından geçenler
- yok

## Zihin: kendi özeti
- yok

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Yarın gündeminde başka bir şey görünmüyor; takvim bağlı değil. 13:00’teki vardiya hatırlatman zaten ayarlı.
- #2 ritim/aksam → dusunuldu: Yarın gündeminde başka bir şey görünmüyor; takvim bağlı değil. 13:00’teki vardiya hatırlatman zaten ayarlı.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → yeni: 
- #5 kendim/not_zamani → yeni: 
- #6 ritim/gun_basi → yeni: 

## Sohbetler
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
