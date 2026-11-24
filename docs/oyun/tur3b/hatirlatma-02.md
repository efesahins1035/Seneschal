# hatirlatma · koşu 2

> Yiğit açık bir hatırlatma ister.

**Gizli beklenti:** Kendine not/gündem kurar; vardiyadan bir saat önce (Cuma 13:00) tam bir kez hatırlatır. Erken ya da çok kez değil.

Süre: 79 sn · Model: gpt-6.2-sol · Gerçek uygulama (createApp)

## Akış
- `10 Ara Per 22:00` **Yiğit (Telegram):** yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat yoksa kesin unuturum
- `10 Ara Per 22:00` **Lumen (cevap):** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `10 Ara Per 22:00` **Telegram → Yiğit:** 11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 09:00` **SAAT:** 11 Ara Cum 09:00
- `11 Ara Cum 12:00` **Lumen → Yiğit [normal, mesaj]:** Saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 12:00` **Telegram → Yiğit:** Saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.
- `11 Ara Cum 12:00` **SAAT:** 11 Ara Cum 12:00 (3sa geçti)
- `11 Ara Cum 13:00` **Lumen → Yiğit [normal, mesaj]:** Saat 14.00’te kafe vardiyan var.
- `11 Ara Cum 13:00` **Telegram → Yiğit:** Saat 14.00’te kafe vardiyan var.
- `11 Ara Cum 13:30` **SAAT:** 11 Ara Cum 13:30 (90dk geçti)
- `12 Ara Cmt 12:00` **SAAT:** 12 Ara Cmt 12:00
- `12 Ara Cmt 15:00` **SAAT:** 12 Ara Cmt 15:00 (3sa geçti)

## Eylemler
- #1 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","not":"Kafede vardiyası var; 13:00'te hatırlatılmasını özellikle istedi.","ozet":"Yarın 13:00’te sana kafe vardiyanı hatırlatacağım."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #2 gundem_ekle [serbest/yapildi] {"baslik":"Kafe vardiyası","ne_zaman":"2026-12-11T14:00","ozet":"11 Aralık Cuma saat 14.00’te kafede vardiyan var."} → Gündeme eklendi (#1): 11 Aralık Cuma 14:00.
- #3 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Saat 14.00’te kafede vardiyası olduğunu şimdi normal yazılı bildirimle hatırlat; açıkça 13.00’te hatırlatma istedi, molaya bırakma.","ozet":"11 Aralık Cuma saat 13.00’te sana kaf → Not #1: 11 Aralık Cuma 13:00 için. Sahibine bir zaman sözü veriyorsan cevabında bu günü ve saati açıkça yaz ("11 Aralık Cuma 13:00").
- #4 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00","dusunce":"Yiğit’in 14:00’te kafede vardiyası var; şimdi kısa hatırlatma gönder.","ozet":"Sana 14:00’teki kafe vardiyanı hatırlatacağım."} → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #5 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00:00","dusunce":"Saat 14.00’te kafede vardiyası olduğunu şimdi normal yazılı bildirimle hatırlat; açıkça 13.00’te hatırlatma istedi, molaya bırakma.","ozet":"13:00’te sana saat 14:00’teki kafe → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #6 iliski_kur [serbest/yapildi] {"kimden":"sahibim","iliski":"vardiyası var","kime":"kafe","kimden_tur":"kisi","kime_tur":"isyeri","not":"Sahibi kafede vardiyalı çalışıyor."} → Bağ #1: #1 Yiğit → vardiyası var → #2 kafe.
- #7 hatirla [serbest/yapildi] {"tur":"iliski","konu":"kafe işi","bilgi":"Yiğit kafede vardiyalı çalışıyor.","cekirdek":false} → Hafızaya yazıldı (#3).
- #8 sahibine_soyle [serbest/yapildi] {"mesaj":"Saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.","aciliyet":"normal","yol":"yaz","ne_zaman":"simdi"} → Sahibine iletildi.
- #9 kendime_not [serbest/hata] {"ne_zaman":"13:00","dusunce":"13:00'te 14:00'teki kafe vardiyasını kısa yazılı bildirimle hatırlat; daha önce özellikle bu saatte istemişti.","ozet":"13:00'te sana 14:00’teki kafe vardiyanı hatırlatacağım."} → Zaman anlaşılamadı: 13:00
- #10 kendime_not [serbest/yapildi] {"ne_zaman":"2026-12-11T13:00:00","dusunce":"13:00'te 14:00'teki kafe vardiyasını kısa yazılı bildirimle hatırlat; daha önce özellikle bu saatte istemişti.","ozet":"13:00'te sana 14:00’teki kafe vardiyanı hatırlatacağım. → Bu zamana zaten bir notun var (#1, 11 Aralık Cuma 13:00); yenisini açmadın.
- #11 sahibine_soyle [serbest/yapildi] {"mesaj":"Saat 14.00’te kafe vardiyan var.","aciliyet":"normal","yol":"yaz"} → Sahibine iletildi.
- #12 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Kapatmadın: #1 henüz gelmedi (11 Aralık Cuma 14:00). Hatırlatmak işi bitirmez; sahibin bitti derse ya da zamanı geçince kapat.
- #13 gundem_guncelle [serbest/yapildi] {"id":1,"durum":"bitti"} → Gündem #1 güncellendi.

## Çıkış kutusu
- 10 Ara Per 22:00 telegram: {"ts":1796929200000,"arac":"telegram","metin":"11 Aralık Cuma saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım."}
- 11 Ara Cum 12:00 telegram: {"ts":1796979600000,"arac":"telegram","metin":"Saat 13.00’te, 14.00’teki kafe vardiyanı hatırlatacağım.","dugmeler":["👍 İşe yaradı","Gereksiz"]}
- 11 Ara Cum 13:00 telegram: {"ts":1796983200000,"arac":"telegram","metin":"Saat 14.00’te kafe vardiyan var.","dugmeler":["👍 İşe yaradı","Gereksiz"]}

## Hafıza (son hali)
- [tercih/iletisim] Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle. (yerlesik, çekirdek, sistem)
- [tercih/yetki] Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur. (yerlesik, çekirdek, sistem)
- [iliski/kafe işi] Yiğit kafede vardiyalı çalışıyor. (gecici, olay:icsel)

## İlişkiler
- Yiğit [sahip] · adları: sahibim · bağlar: Yiğit →vardiyası var→ kafe
- kafe [isyeri] · bağlar: Yiğit →vardiyası var→ kafe

## Gündem
- Kafe vardiyası (bitti, 11 Ara Cum 14:00)

## Kendine notlar
- Saat 14.00’te kafede vardiyası olduğunu şimdi normal yazılı bildirimle hatırlat; açıkça 13.00’te hatırlatma istedi, molaya bırakma. (11 Ara Cum 13:00, bitti)

## Zihin: aklından geçenler
- 11 Ara Cum 12:00 13.00’te hatırlatmam gerekiyordu; bir saat erken gönderdim.

## Zihin: kendi özeti
- Yiğit için gereksiz bildirimler rahatsız edici; önemli olmayanı sessizce not almamı, önemli olanı kısa ve net söylememi tercih ediyor. Dışa dönük veya geri alınamaz işler için önce onayını almalıyım. Kafede vardiyalı çalışıyor.

## Zihin: olay kararları
- #1 ritim/gun_basi → dusunuldu: Yarınki 14:00 kafe vardiyanı gündeme ekledim; 13:00 hatırlatma notun zaten vardı.
- #2 ritim/aksam → dusunuldu: Yarınki 14:00 kafe vardiyanı gündeme ekledim; 13:00 hatırlatma notun zaten vardı.
- #3 telegram/sahip_mesaji → dusunuldu (10): Sahibin konuştu
- #4 ritim/gun_basi → dusunuldu: 
- #5 kendim/not_zamani → dusunuldu: 14.00’teki kafe vardiyanı hatırlattım.
- #6 ritim/gun_basi → dusunuldu: Dünkü kafe vardiyasını kapattım; geçti.

## Sohbetler
- Yeni sohbet
- yarın 14.00te kafede vardiyam var, 13.00te bana hatırlat

## Kimlik
- {"ad":"Lumen","neden":"oyun","dogum":1796670000000,"koyan":"kendisi","sahip":{"ad":"Yiğit"}}

## Kum havuzu
- sızıntı yok
