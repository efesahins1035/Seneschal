# Çekirdek denetimi (2026-11-13)

Bu denetim agent orkestrasyonuyla yapıldı. Şef Opus 5.5'ti. Sırasıyla şu dalgalar çalıştı:
1. 4 Sonnet 5.5 tarayıcı, sadece okuma yaptı. 26 bulgu çıkardı.
2. Şef 2 bulguyu eledi.
3. 4 Opus 5.5 reviewer kalan 24 bulguyu çürütmeye çalıştı. 22'si doğrulandı, 2'si çürütüldü.
4. 4 Sonnet 5.5 işçi düzeltmeleri yaptı. Her işçi yalnız kendi dosyalarına dokundu. Her düzeltme önce kırmızı görülen bir testle geldi.
5. Şef her düzeltilmiş dosyayı tek tek eski haline döndürdü ve her seferinde testlerin kırmızıya döndüğünü gördü.
6. Son kapıda bağımsız bir Opus 5.5 reviewer düzeltmeleri inceledi ve REVISE kararı verdi. 6 engelleyici bulgunun 2'si düzeltildi.

Testler 157'den 189'a çıktı. Hepsi yeşil.

## Düzeltilenler
- **Yetki:**
  - Komut sınıflandırıcıya satır sonu, `$()`, betik bloğu ve statik metot ile komut eklenmesi kapatıldı (A1).
  - Olay yüzünden çalışan komut artık sorulur.
  - Gizli dosya komutla okunamaz: joker, birleştirme, kısa ad ve `env:` yolları kapatıldı. Alt sürece gizli ortam değişkenleri geçmez (A2).
  - `dosya_oku` ve `dosyala` alternatif veri akışı, kısa ad, veri klasörünün kendisi ve UNC yolu ile kandırılamaz (A3, A4).
  - Aynı eylemin eşzamanlı iki onayı artık iki kez çalışmaz (A5).
  - `-Rec` gibi kısaltılmış bayraklar ve boru hattıyla özyinelemeli silme `danger` sayılır (A6).
- **Zihin:**
  - Onay komutu `#` ister. "yap 3 tane" gibi sıradan bir cümle artık eylem onayı sayılmaz (B1).
  - Model kendi açtığı eylemi onaylayamaz. Sahibin mesajında bir karar ifadesi yoksa da onaylayamaz (B2).
  - Dış içerik çekirdek hafızaya yazamaz ve korunan kaydı silemez (B3).
  - Sürekli hata veren olay 3 denemeden sonra kapanır. Ağ ya da model kesintisi bu denemelere sayılmaz (B4).
  - Seneschal adını koymadan önce de tehlike olayında acil bildirim gider (B5).
- **Kanallar:**
  - Ward şeması `constructor` ve `__proto__` gibi adlarla atlatılamaz (C1).
  - Kapalı WhatsApp sohbeti numarayla da okunamaz. Kapalı sohbetin adı hata mesajlarına sızmaz (C2, C4).
  - Adında rakam geçen bir grup artık telefon numarası sanılmaz (C3).
- **Duyular ve çekirdek:**
  - Windows açılışında başlatma kısayolu doğru hedefle oluşur (D1). Daha önce bu ayarı açtıysan kısayol bozuk hedefle kalmıştır. Ayarı bir kez kapatıp yeniden açman gerekir.
  - Takvimdeki 400 sınırının ötesindeki etkinlikler her senkronda tekrar bildirilmez (D2).
  - Bir senkronda 10'dan fazla yeni etkinlik gelirse kalanlar tek bir özet olayla bildirilir (D7).
  - Bir dinleyici hata verse de yaklaşan etkinlik iki kez bildirilmez (D6).
  - Claude API isteği takılırsa zaman aşımı devreye girer (D3).
  - Ayarlar dosyası atomik yazılır. Bozuk dosya silinmeden önce kenara kopyalanır (D4).
  - DPAPI çıktısı UTF-8 okunur, Türkçe karakterli gizliler bozulmaz (D5).

## AÇIK: son kapının kalan engelleyicileri
Bunların hepsi eski kodda da vardı, bu denetimin getirdiği bir geriye gidiş değil.
1. **safety.js, sınıflandırıcı:** Blok içinde yolla ya da noktayla yapılan çağrılar `safe` çıkıyor. Örnekler: `Where-Object { .\x.exe }`, `.('sa'+'ps')`, `.'saps'`. Tırnaklı metot adları da yakalanmıyor: `$_.'Delete'()`, `[IO.File]::'WriteAllText'(`.
   - Öneri: ifade başındaki token `$`, tırnak, rakam, `(`, `@`, `[` ya da `-` ile başlamıyorsa SAFE_VERBS olmalı. Metot regex'leri tırnaklı adları da tanımalı.
2. **safety.js, gizlenmiş hassas yol:** Hassas yol backtick (`` .s`sh ``), `[h]` jokeri ya da `-replace` ile gizlenince yakalanmıyor. `Get-ChildItem .s* | Get-Content` gibi, içerik okuyan bir fiile boru ile yol verilmesi de yakalanmıyor.
3. **tools.js, onayla karar kökü:** Kontrol olumsuz Türkçe ekleri olumlu sayıyor. "sakın gönderme", "onaylama #4" ve "ne yapıyorsun?" olumlu eşleşiyor.
   - Öneri: olumsuz eklere ve kelime sınırına bakılmalı. Sahibin mesajında `#N` geçiyorsa eylem_id onunla eşleşmeli.
4. **mind/index.js, B5:** Seneschal doğmamışken sadece en eski 25 olaya bakılıyor. 25'ten fazla olay birikmişse tehlike olayı listeye girmiyor.
   - Öneri: tehlike olaylarını sınırsız ya da en yeniden başlayan bir sorguyla ara.

## Ufak notlar
- A5: Süreç onay sırasında ölürse eylem `yapiliyor` durumunda kalıyor. Açılışta bu kayıtlar "hata (yarıda kaldı)" yapılabilir.
- A1: `[math]::Round` gibi okuma amaçlı statik çağrılar artık soruluyor. `[math]` ve `[datetime]` için beyaz liste düşünülebilir.
- B4: Dikkat katmanındaki (triage) hatalar deneme sayacına girmiyor.
- Çürütülenler:
  - B6: "Acil" bildirimin sınıra takılmaması bilinçli bir tasarım.
  - C6: Büyük web isteğinde işleyici gerçekte asılı kalmıyor.

# İkinci tur: ayarlar, oturumlar, filtreler, ses (2026-11-13 gece)

Orkestrayla yapıldı. Şef Opus 5.5, okuma ve yapım işçileri Sonnet 5.5, son kapı Opus 5.5. Testler 196'dan 243'e çıktı, hepsi yeşil. Geri alma kontrolünde her dosya dalga öncesine döndürülünce testler kırmızıya döndü. Seneschal 127.0.0.1:7900'de gerçekten açılıp denendi.

## Eklenenler
- **Ayarlar (Hermes kalıbı):** gruplu sol menü, arama (yazınca başlar), otomatik kayıt (seçimler hemen, metin alanları alandan çıkınca), gizli alanlarda değiştir/temizle, Veri bölümünde dışa aktar, içe aktar ve varsayılana dön (hesaplar, kanallar, gizliler ve yetkiler etkilenmez).
- **Sohbet oturumları:** kenar çubuğunda Sohbetler (yeni, arama, sabitle, arşivle, yeniden adlandır, Markdown dışa aktar, sil). Hafıza oturumlar arasında ortak. 3 saatten uzun aradan sonra yazınca kendiliğinden yeni sohbet açılır. Cevap, sorunun sorulduğu oturuma yazılır. Boş sohbetler birikmez. Ayarlar → Oturumlar'da otomatik arşiv.
- **Filtreler:** Gördükleri, Yaptıkları, Hafıza, Gündem, Aklından geçenler, Wards, Takvim ve sohbet için arama + çipler + zaman. Eski kayıtlar için sunucu araması (`GET /api/ara`, beyaz liste, parametreli).
- **Ses:** ElevenLabs (varsayılan v4 Turbo), önbellek, dakikada 20 sınırı, aylık karakter sayacı, kod blokları okunmaz, cümle sonunda kesme, sıra ve "sus" ile durdurma. Tonlama: Seneschal sesli cevapta seyrek ses etiketi kullanabilir; etiketler ekrana, Telegram'a ve hafızaya gitmez.
- **Bağlantıları onar:** bir kanal koptuğunda kenar çubuğunda ve ilgili ayar satırında görünür.
- **onayla:** olumsuz ifadeler ("tamam gerek yok", "sakın gönderme", "onaylama #4") onay sayılmaz; doğal onaylar ("tabii", "tamamdır", "evet yapmanı istiyorum") kabul edilir; `#N` eylemle eşleşmeli. (Birinci turun AÇIK #3'ü kapandı.)

## AÇIK
- Birinci turun 1, 2 ve 4 numaralı engelleyicileri hâlâ açık.
- Sahibin turundaki araç mesajları (sahibine_soyle, onay/rapor) hâlâ aktif oturuma yazılıyor; yalnız ana cevap sorulduğu oturuma bağlı.
- Türkçe büyük harf (I/İ) sunucu aramasında kaçabilir (SQLite LIKE yalnız ASCII); yerel süzme tamamlıyor.
