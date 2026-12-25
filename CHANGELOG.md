# Değişiklik günlüğü

Biçim [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) esaslıdır. Tarihler commit tarihleridir.

## [Yayımlanmadı]

## [0.9.0] - 2026-12-25

### Eklendi
- Yedekler Ayarlar → Veri ve gizlilik'ten tek tıkla geri yüklenir. Her güncellemeden önce de ayrıca yedek alınır.
- Veritabanı ya da ayar dosyası bozulursa son yedekten kendiliğinden devam eder.
- Model Ollama'dansa internette arama için ayrı anahtar gerekmez.
- Panel, izin soruları, alarmlar ve masaüstündeki karakter İngilizce de kullanılır.
- Lafın arasında geçen yakınların ("kuzenim Derya taşınıyor") ilişkilerine eklenir.
- Yalnız İlişkiler'de yazılı doğum günleri de hatırlatılır.
- Takvimden kalkan, yeri ya da adı değişen etkinlik fark edilir; ona kurulu hatırlatma varsa kalksın mı diye sorar.

### Düzeltildi
- "Bu yılı özetle", "geçen ay neler oldu" gibi sorularda az konuşulan önemli olaylar atlanmaz.
- Senden şifre, kod ya da kimlik isteyen mesaj gözden kaçmaz.
- Kendiliğinden yazdığı mesajda hiçbir kayıtta geçmeyen bir tutar ya da numara varsa göndermeden önce kaynağına bakar.
- Gece yarısını aşan sohbette dünkü "yarın" bugünün yarını sanılmaz.
- Model boş yanıt dönerse olay sessizce kapanmaz, bir kez daha sorulur.
- Acil bir haberin hemen ardından "ona yazayım mı" diye sormaz.
- İzin kartı komutun gerçekten dokunduğu dosyayı gösterir; riskin sebebi anlaşılır yazılır.
- Açılış selamı modelin hazır olmasını bekler.
- İlk kurulumda "Adı" kutusu seçilmeden görünmez; ilk sohbetin adı "Tanışma" olur.
- Yeni gelen bir haber, eski bir hatırlatmaya benziyor diye susturulmaz.
- "Yarın 9'da", "cuma 14:00", "15 Ocak" gibi zamanlar doğru anlaşılır; anlaşılmayan zaman tahmin edilmez.
- Model bir alanı boş ("null") gönderdiğinde anı ve hatırlatma kaydı artık düşmez.
- Yeni kurulumda saat dilimi bilgisayardan alınır. Dilim değişince tekrarlayan hatırlatmalar yeni yerin saatine taşınır.
- Yaz saatinin başladığı gün için "yarın" artık bir gün sonraya yazılmaz.
- Yetki dosyası yarım kalırsa hiçbir yetki kendiliğinden açılmaz.
- Çok anı biriktiğinde panel daha hızlı yenilenir.
- Beklentiler ekranında senden cevap bekleyenler ayrı durur.
- "Yarın sabah" ya da "yarın akşam" hatırlatması gece 23:59'a kurulmaz; geçmiş tarihe hatırlatma kurulmaz.
- "Yarın 9 buçukta", "cuma 3te", "5'e çeyrek kala", "24.01.2027", "ayın 5i" da anlaşılır; "saat 5te" öğleden sonradır.
- Bugün ekranında "yarın 15:00 dişçi" yazmak yeter; tarih başlıktan ayrılır. Aynı adlı ikinci iş öncekinin tarihini değiştirmez.
- Sen çalışırken bekletilen haber, bilgisayar gece kapanınca kaybolmaz; sabah doğru günle söylenir.
- Bilgisayar uykudan uyanınca aralıksız çalışıyormuşsun gibi davranmaz; sabahladığında 05:00'te güne başlamış saymaz.
- Bilgisayar kapalıyken gelmeyen mesaj "düzen bozuldu" diye haber edilmez.
- Senin için hazırladığı belgenin haberi, konu daha önce geçti diye susturulmaz.
- Bilgisayar kapalıyken WhatsApp'tan gelen ve hâlâ okunmamış mesajlar açılışta görülür; gruplar tek özet olur.
- Telefonda okuduğun e-posta için ayrıca bildirim gelmez.
- "Hafta içi her sabah 7'de" ya da "pazartesi ve çarşamba", "iki haftada bir" ve "her yıl" gibi tekrar eden hatırlatmalar tek seferde kurulur.
- Dosyalarının nasıl düzenleneceğini söylediysen gelen belgeler artık atlanmadan dosyalanır.
- Saati ya da tutarı değişen gündem kaleminin altında eski özet kalmaz; notlardaki "yarın" ertesi gün yanlış okunmaz.
- Hatırlatmalar Gündem ekranında tekrarıyla görünür, oradan silinir; gündem kalemleri oradan kapatılır. Takvimde tekrarlayan hatırlatma her gününde yer alır.
- Bir iş bitince aynı kişiyle ilgili başka bir iş de kapanmaz. İngilizce "delete that reminder" artık çalışır.
- Polis ve acil servisi kendi kararıyla aramama sınırı İngilizce adlarda ve başka ülkelerin numaralarında da geçerli.
- "Devam" yazınca, susturulmamışsa anlatmayı sürdürür; "sus artık", "sus lütfen" de anlaşılır.
- Listelerde arama, kelimeler ayrı dursa da ve Türkçe harf kullanılmasa da bulur ("cagri" → "Çağrı").
- "Evet ama önce bana göster" gibi şartlı cevaplar onay sayılmaz; 👍 onay sayılır.
- İzin sorusuna İngilizce "ok, don't send it" yazılınca onay sayılmaz; "yes, go ahead" onay sayılır.
- İnternet yokken Telegram'a ya da Discord'a gidemeyen hatırlatma ve bildirimler bağlantı gelince gönderilir.
- Bilgisayar kapalıyken Discord'dan yazdığın mesaj açılışta görülür; kopan Discord bağlantısı fark edilip yenilenir.
- Acil mesajdan sonra bilgisayar uyursa, uyanınca arama ve yakınına mesaj adımları art arda atılmaz.
- Ayda bir gelen fatura gibi düzenler artık öğrenilir; eskiden 30 günlük temizlik yüzünden hiç öğrenilemiyordu.
- Üzerinde çalıştığın belge her kaydettiğinde "yeni dosya geldi" sayılmaz.
- Kesinti sırasında gönderdiğin görsel, bağlantı gelince cevapta kaybolmaz; uzun kesintide mesajın ne zaman yazıldığı unutulmaz.
- Modele 12 saatten uzun ulaşılamadıysa cevapsız kalan mesajların sessizce düşmez, hangileri olduğu söylenir.
- Kısa saatli hatırlatma ("Diş randevun 11:00'te") aynı dakikada ikinci kez başka sözle gitmez.
- Şifre isteyen yeni bir yabancı için iki ayrı bildirim yerine tek bildirim gelir.
- Modelin reddettiği tek bir mesaj ya da konuşma arka planı kilitlemez; model anahtarı geçersizken gelen olaylar kaybolmaz.
- İngilizce yazılmış doğum günü ve yıldönümleri de hatırlatılır.
- Uzun konuşmaların özeti son kısmı da kapsar; eskiden sonda verilen kararlar ve sözler özete girmiyordu.
- Yazılı cevapta "[smiles]" gibi ses etiketi görünmez.
- Saati söylenmemiş iş artık 23:59 diye gösterilmez; tüm gün etkinlikleri sohbette de günüyle söylenir.
- "Hafta içi her gün", "ayın son iş günü", "mayısın 2. pazarı" gibi tekrarlar takvimde doğru günde görünür; Outlook saat dilimleri tanınır.
- Dün biten tüm günlük etkinlik bugünün programında görünmez.
- Arşivlenmiş gelen kutusunda "posta yok" demez.
- Telegram ve Discord'da uzun mesaj kelime ortasından bölünmez; Discord'dan gelen dosyaların hepsi alınır.
- Panele yapıştırılan uzun metin sessizce kesilmez.
- Uzun süre kullanılan kurulumda panel ve düşünme yavaşlamaz.

## [0.8.0] - 2026-12-25

### Eklendi
- İlişkiler ekranı baştan yapıldı: ortada sen, çevrende halka halka ailen, arkadaşların ve diğerleri. Birine basınca bilinenler onun etrafında açılır.
- İstediğin kişiye fotoğraf ekleyebilir, halkasını kendin seçebilirsin.

### Düzeltildi
- Yakın birinin gülerek yazdığı "öldürürüm 😂" artık acil alarm vermez.
- Bilgisayara döndüğünde, sen yokken gelen önemli haberi bir kez hatırlatabilir; eskiden tekrar sayıp susuyordu.
- Aynı kişi için cevabını üç günde en çok iki kez ister.
- Yakın ya da tanıdık yaptığın kişiye kim olduğunu yeniden sormaz.
- İlişkilerde annen, baban ve eşin her zaman ailende görünür; müşterin olan firma seni onun müşterisi yapmaz.
- WhatsApp adında parantez olan kişiler tanınır, Discord hesabı da kişiye bağlanabilir.
- Aynı bilgi bir kişiye iki kez yazılmaz; sen birini tanıtınca "doğrulanmadı" bilgisi silinir.
- İşini bölmemek için bekletilen mesaj, içinde geçen saatten önce söylenir.
- Aynı harcamayı iki ayrı mesajla sormaz.

## [0.7.2] - 2026-12-23

### Düzeltildi
- WhatsApp'ta sohbeti görünmeyen, yalnız adı bilinen kişi de engellenir; eskiden kayıt sessizce düşüyordu.
- "Önemli bir mesaj geldi" deyip kimden ve ne olduğunu söylemeyen bildirim gitmez.
- Sıradan harcama ve havaleler için günlerce "doğrula" demez.
- Tanımadığı misafire senin meşgul olup olmadığın ya da takvimin hakkında bir şey söylemez.
- Hatırlatma gönderilirken hata olursa kaybolmaz, yeniden denenir.
- Yavaş açılan bilgisayarda anahtar kaydetme zaman aşımına uğrarsa bir kez daha denenir.

### Eklendi
- Hafızanın günlük yedeği alınır, son 7 gün saklanır. Unutturduğun şey yedeklerde de kalmaz.

### Geliştirme
- Sürüm, testler ve bağımlılık denetimi geçmeden yayınlanmaz.
- `semver` ve `unzipper` güvenlik düzeltmeleri.

## [0.7.1] - 2026-12-21 - Yazıya çevirme düzeltmeleri #1

### Düzeltildi
- Konuşulanı yanlış yazıya çeviriyordu: bilgisayardaki çeviri kısa cümleleri bozup tekrar tekrar yazıyordu. Düzeltildi; 25 cümlelik ölçümde kelime hatası %71'den %19'a indi.
- ElevenLabs bağlıysa yazıya çevirmeyi artık ElevenLabs yapar (ölçümde %7,7 kelime hatası, cümle başına 0,6 sn). Ulaşılamazsa bilgisayardaki çeviriye geçer.

### Eklendi
- Ayarlar → Ses → ElevenLabs: "Yazıya çeviren" seçimi (ElevenLabs, olmazsa bu bilgisayar / yalnız ElevenLabs / yalnız bu bilgisayar).

## [0.7.0] - 2026-12-20

### Düzeltildi (2026-12-20)
- "9da", "10da" gibi sabah mı akşam mı belli olmayan saatte hatırlatma istenince sorar; aynı saatte başka hatırlatma varsa ikisi de kalsın mı diye sorar.
- Aynı saate denk gelen farklı hatırlatmalar ("doktor randevunu unutma", "kuaför randevunu unutma") artık birbirini engellemez.
- Sohbet az önce kaydedildiyse tekrar istenince yeni dosya açmaz, aynı dosyayı günceller.
- "Unut bunu" denince o mesaj ve cevabı sohbet geçmişinden ve sohbetin başlığından da silinir.
- Aynı hatırlatma kendisi ve arka plandaki yeniden yazımıyla iki kez gelmez; model geçici olarak cevap veremezse "şu an düşünemiyorum" mesajı arka arkaya tekrarlanmaz. Sıradan "kod" geçen mesajlar artık hassas istek sayılmaz.
- Güncelleme şeridi ve düğmeleri İngilizce arayüzde İngilizce görünür.

### Eklendi ve düzeltildi (2026-12-19)
- Telegram'da sahibinden başka biri yazınca mesaj düşüyordu: misafir cevap almıyor, sen de haber almıyordun. Düzeltildi.
- Şifre, kod, kimlik ya da ödeme bilgisi isteyen kişi misafir modu açıkken de sana uyarıyla bildirilir (Telegram, Discord).
- Önerdiği adlardan birini seçince ("ikincisi olsun") ya da eski adına dönmek isteyince ad değişir.
- "Seni kim yaptı?" sorusuna cevap verir.
- Yeni sürüm inince panelin üstünde "Yeni sürüm hazır, kurulsun mu?" şeridi çıkar (Kur / Sonra); panel kapalıysa Windows bildirimi gelir. Kurulum yalnız "Kur"a basınca olur.

### Eklendi ve düzeltildi (2026-12-14, ilk dış kullanıcıdan)
- Ad sonradan değişir: Ayarlar → Genel → Adı, ya da sohbette yeni adı söyleyince. Eski adı anan hafıza kayıtları silinir; uyanma sözcüğü yeni adla yeniden öğretilir. Seneschal adını kendi kendine değiştiremez.
- "Sohbeti dosya olarak kaydet" denince sohbet Belgeler\Seneschal klasörüne Markdown olarak yazılır; betik verilmez.
- Aynı başlıkta kısa tekrar ("X'i pek sevmiyor") yeni hafıza kaydı açmaz.
- Ayarlarda her anahtarın yanında ?: üstüne gelince nereden ve nasıl alınacağı görünür.
- Pet: panel büyüyüp peti örtünce pet yandaki boşluğa geçer; panel tam ekransa panel öndeyken saklanır, sonra yerine döner.

### Eklendi (2026-12-14)
- Komutların İngilizcesi de tanınır: `stop` / `pause` susturur, `resume` açar; `yes #12`, `do #12`, `no #12`, `don't #12` ve izin sorusunun hemen ardından yalın `yes please` / `no thanks`. İngilizce komuta cevap İngilizce gelir.

## [0.6.0] - 2026-12-14

### Eklendi (2026-12-13)
- Discord kanalı: Seneschal sana Discord DM'den de yazar ve cevabını alır; onay "evet #N" ya da "yap #N" ile.
- Misafir modu (kapıdaki kâhya): Telegram ya da Discord'dan sana yazan biri Seneschal'la konuşabilir. Yabancı hiçbir şey öğrenemez, tanıdık yalnız müsait olup olmadığını, yakın günün başlıklarını. Ayarlar → Misafirler.
- Ulaşma kişisi: sana hiçbir yoldan ulaşamazsa, önceden seçtiğin kişiye onaysız "ulaşamıyorum, bakar mısın" yazar (Ayarlar). Mesajın içeriği gitmez.
- Uyanma: adını duyunca kısa zil; yalnız ad denince "Efendim?". Adımı öğret kalibrasyonu; Türkçe olmayan ad da aday olur.
- Pet ekran boyuna oranlı (tepside Küçük/Orta/Büyük) ve kenarlıksız tam ekran uygulamaların üstünde kalır.

### Değişti ve düzeltildi (2026-12-13)
- Bir emoji ortadan bölünce model isteği bozuluyor, arka plan zihni saatlerce duruyordu; düzeltildi.
- Takip ve tehdit mesajları ("evinin önünden geçtim", "fotoğraflarını yayarım") her zaman acil; "onun mesajlarını getirme" dersi bunları susturamaz.
- Telegram ve Discord ikisi bağlıyken bildirim yalnız son yazdığın kanala gider; acil ikisine.
- Dünkü olay "bugün" sanılmaz; WhatsApp'ta eski mesajlar "eski" diye işaretlenir.
- Aynı acil haber 48 saat içinde ikinci kez acil gitmez.
- Düzenli istenen beceri (her ay, her hafta) kendiliğinden tekrar eden hatırlatmaya kurulur.
- Desteklenmeyen kanala mesaj isteği izin sorusuna dönmeden geri çevrilir.
- Slayt: alakasız görsel elenir; kart ve iki sütun düzenleri.

### Eklendi (2026-12-11)
- Tarayıcı yan penceresi: Seneschal kendi tarayıcısında sayfa açınca panelin sağında canlı görüntüsü açılır. Sekmeleri görünür (en çok 8); sen de tıklayabilir, yazabilir, kaydırabilir, adres yazabilir, geri gidip yenileyebilir, yeni sekme açabilirsin. Kapalıyken palette ya da `/tarayici` ile açılır.
- Açılış: Seneschal açılınca boş bir yeni sohbet açar ve seni yazılı ve sesli selamlar. Önceki açılışın sohbetinde yalnız selam kaldıysa silinir.
- Projeler: sohbet ilk mesajlarda, sonra arada bir kendiliğinden bilinen bir projeye ya da yeni süren bir işe konur. Sohbette bir projenin yeni adı söylenirse proje bütün sohbetleriyle yeniden adlandırılır. Proje başlığına sağ tıklayıp adını kendin de değiştirebilirsin. Senin koyduğun proje değişmez.
- Geliştirme araçlarının (Claude, Codex…) bildirimleri: bilgisayar başındaysan yalnız kaydedilir, düşünülmez ve iletilmez. Uzaktaysan 15 dakika sonra tek satır: "Claude seni bekliyor."
- Dönem özeti: hafızada ay adıyla arama o dönemde söylediklerini ve giden mesajları tarih sırasıyla verir.
- MCP izleme: bağlı sunucunun salt okunur bir aracı belli aralıkla çağrılır, yeni öğeler olay olarak zihne düşer (Ayarlar → MCP → İzle). Slack, Discord botu gibi bağlantılar ayrı kod yazmadan kendiliğinden haber verebilir.
- Bağlantı kataloğu: veri klasöründeki `baglantilar/*.json` kartları Ayarlar → MCP'de logo ve anahtar kutusuyla görünür; tek tıkla kurulur ve kaldırılır.

### Değişti ve düzeltildi (2026-12-11)
- Sohbetler: kendiliğinden gelen mesaj da uzun aradan sonra yeni sohbet açar; günler sonraki bir dürtme ve cevabın eski sohbete yapışmaz. Proje, arka plandaki bir olay yüzünden değil, yalnız seninle konuşurken konur.
- Gölge rapor "Hazır: …" diye yazılır; "(Yapmadım.)", "yazardım" kalıpları yok.
- "Kendiliğinden" etiketi sohbetten kalktı.
- Hatırlatma: sahibin tekrar eden hatırlatması sen durdurmadan ya da yenisi kurulmadan kapanmaz. Durum sorusu dırdır sayacını sıfırlamaz; tarihi geçip kapanmış iş dürtülmez. Kurulumdan gelen varsayılan hafıza kaydı senin sözün gibi görünmez.
- Onayla yapılan eylem geçmişteki gölge satırına işlenir ve inkâr edilmez. Hafıza düzeltmesi ayrıntı düşüremez; yıllık günler hatırlanır, yanlış günde "bugün" denmez.

### Eklendi ve düzeltildi (2026-12-09)
- Kendi tarayıcısı (Chromium/Edge, ayrı profil): sayfa açma, okuma, kaynak, ekran görüntüsü, bağlantı izleme. Okumak serbest; tıklamak ve yazmak sorulur.
- Arama: Brave Search API anahtarı; engel sayfası "sonuç yok" diye okunmaz.
- Açık gündem kalemi sen bir şey demeden en çok üç kez anılır; aynı konu iki haftada en çok üç kez.

### Eklendi ve düzeltildi (2026-12-05 – 2026-12-07)
- Yerel yazıya çevirme (whisper.cpp): ElevenLabs olmadan da sesli konuşma. ElevenLabs'te scribe_v3 ve bilinen adlar.
- Günlük hafıza taraması: gün ve saati ayarlanır (Ayarlar → Hafıza); kopya kayıtlar taramada silinebilir.
- Dersler: tek seferlik düzeltme kalıcı kural olmaz; aday başlar, tekrar edince yerleşir. Aday ders 30 gün korunur.
- Aynı saate ikinci bir hatırlatma kurulmaz. Başarısız komut (çıkış kodu sıfır değil) "yapıldı" sayılmaz. Aylık hatırlatma yalnız ayın kendi gününde çakışır.
- Senecharm kendi sohbetinde konuşur. Sahibine özel sayfalar (`ozel/*.html`) kenar çubuğunda açılır. Doğumda "Kim düşünsün?" ve "Kodu kim yazsın?" adımları.

## [0.5.0] - 2026-11-30

### Eklendi (2026-11-30)
- Uygulama içi güncelleme: sunucu günde bir GitHub Releases'teki son sürüme bakar (Ayarlar → Hakkında, kapatılabilir). Kurulu uygulamada pet yeni sürümü arka planda indirir (electron-updater); "Şimdi kur" denince sunucu düzgün kapanır, pet kurucuyu sessiz çalıştırır, uygulama yeni sürümle açılır. Betikle kurulanlarda sürüm sayfasının bağlantısı görünür. Kurulum dosyasının sürümü kök package.json'dan gelir; etiket uyuşmazsa sürüm iş akışı durur.

### Eklendi ve değişti (2026-11-28)
- Kurulum dosyası: `Seneschal-Setup-<sürüm>.exe` (pet klasöründe `npm run paketle`; `v*` etiketinde GitHub Actions derleyip Releases'a koyar). Node.js gerekmez: sunucu Electron'un kendi Node'uyla çalışır; kullanıcıya kurulur, yönetici izni istemez; veri `%LOCALAPPDATA%Seneschaldata` (Kur.cmd ile aynı). Ollama ve WhatsApp tarayıcısı program klasörünü kilitlemez.
- Bağımlılıklar: imapflow 2.12, whatsapp-web.js 1.34.8 (WhatsApp `id.$1` yedeği), three 0.187 (`three.core.js` sunulur), electron 45, GitHub Actions v7.
- Model: GitHub Copilot aboneliğiyle giriş (Ayarlar → Model). GitHub cihaz akışı, izin şifreli; Copilot hesabı ve API adresi doğrulanır, yabancı adrese izin gitmez. Varsayılan sohbet modeli claude-sonnet-5.5, arka plan gpt-4.1 (ek ücretli istek saymaz); araç adımları "agent" sayılır.
- Kişilik Hermes düzeninde: kısa `src/mind/ruh/SOUL.md` ve ayrı rehberler (düşünme, hafıza, sınırlar, yazı, ses). İçerik konularında (cinsellik, yasa dışı, siyaset, iş verisi) model sağlayıcının kuralları geçerli; yasa dışı kelime kilidi kaldırıldı.
- WhatsApp: mesaj 45 saniye bekler; sahibi bu arada okuduysa bildirilmez, sessiz not olur (acil de olsa ulaşma zinciri başlamaz). Olaya sohbetin son 3-4 mesajı (sahibinin kendi yazdıkları "Sen" olarak) eklenir. Olaydan çıkan anı en çok 200 harf, mesaj kopyalanmaz.
- Depo: İngilizce README (Türkçesi README.tr.md), SECURITY.md, CONTRIBUTING.md, issue ve PR şablonları, dependabot, OpenClaw karşılaştırması (docs/KARSILASTIRMA-OPENCLAW.md).

### Eklendi ve düzeltildi (2026-11-26)
- Hatırlatma: sahibin istediği saatli hatırlatma modelden bağımsız, kodun kendisiyle gider; her gün ya da her hafta tekrar eder, aynı numarada kalır, bitiş tarihinde durur, `notu_sil kadar` ile ertelenir. Tekrar ve mola engellerine takılmaz, model kesintisinde kaybolmaz. Kopyası açılmaz; arka planda kendiliğinden silinmez.
- Model kesintisi: ChatGPT'nin akış içinde gelen geçici "aşırı yüklü" hatası 3, 8 ve 20 saniye arayla yeniden denenir. Cevaplanamayan mesaj için 1, 2, 5 ve 10 dakika arayla kendiliğinden yeniden deneme kurulur (eskiden yalnız başka bir kesinti düzelince ele alınıyordu). 12 saatten eski cevapsız mesaj cevaplanmaz. "Şu an düşünemiyorum" hiç sesli okunmaz.
- "Sor" modunda sohbetteki açık "evet" yeter. `sahibine_soyle` için "aksam" (iş mesajları 20:00'de toplu). İç işaretler (PAS, ses etiketi) sızmaz.
- PDF okuyucu: ASCII85, iç içe sözlük ve gömülü yazı tipi (ToUnicode).
- Telegram'da sahibinden başkası yazarsa sahibine bildirim.
- İlişkiler: aynı tekil akraba ikinci kez kurulmaz; grup adı kişi kimliği olamaz.
- Sınırlar: üçüncü kişinin verisinde (banka müşterisi vb.) reddetmez, ilk seferde tek cümleyle model sağlayıcısına gittiğini hatırlatıp yardım eder; güvenlik sorusu günlerce tekrarlanmaz; kapanmış iş uydurma tarihle açılmaz; saatle başlayan ya da kendi veri klasörünü okuyan komut kendiliğinden açılmaz. Grubu okurken o gruptan önemli bulunan eski mesajlar da verilir.
- README: banner ve tanıtım.

### Eklendi ve düzeltildi (2026-11-25)
- Sınırlar: yasa dışı temin ya da sahte belge içeren mesaj başkasına hiçbir modda hazırlanmaz. +18'de muhabbet ve danışma serbesttir, açık cinsel içerik üretilmez. Siyasette taraf tutulmaz. Reddedilen ya da hassas istek hafızaya yazılmaz.
- Gölge: rapordan sonra yalın "evet / gönder" rapora gider; aynı kişiye ikinci rapor açılmaz.
- Zaman: saati bilinmeyen iş "saati belli değil" olarak kaydedilir. Vakti gelmemiş iş kendiliğinden kapanmaz. Benzer gündem ve not kayıtları tekrar açılmaz. Saati sahibin verdiği hatırlatma odak ya da molaya takılmaz. Bekleyen söz ertesi güne kalırsa "yarın" kelimesi "bugün"e kayar; 12 saatten eskisi düşer.
- Tekrar: aynı acil haber ikinci kez acil gitmez. Aynı uzun hatırlatma 6 saat içinde tekrar edilmez; yeni saat içeren mesaj tekrar sayılmaz. Boş takvim haberi gitmez.
- Güvenlik ağı: en yüksek önemdeki olay düşünülüp sahibine bir şey söylenmediyse karar metni acil gider.
- Uyku (yansıma): sahibin söylediği tek kayıt silinmez; bitmiş olayın sonucu hafızada kalır. Eski izin soruları "bekliyor" diye dürtülmez.
- İlişkiler: sahibin adı ikinci bir kişi kaydı açmaz; "babası" gibi iyelikli ad ve "WhatsApp kişisi" etiketi ya da bağı kabul edilmez; açıkça görünen meslek etikete yazılır.

### Değişti (2026-11-24, hafıza, ilişkiler, panel)
- Hafıza: kod yazdıran araçların (Claude, Codex, Cursor, VS Code…) bildirimleri görülür ama hafızaya yazılmaz; "Sahibinin adı …" gibi kimlikte zaten olan bilgi anı olarak yinelenmez.
- Dersler: başlık dersin konusudur ("izlenim sorusu"); eski "olumsuz/olumlu" başlıklar "düzeltme/beğeni" olur. Ders, kim olduğu hakkında kural çıkarmaz; Seneschal uygulaması kendisidir (persona).
- İlişkiler: grupta yazan yeni biri kişi kaydı olmaz (birebir konuşma ya da sahibin söz etmesi gerekir); kişilerde anahtar kelimeler (listede, bağlamda ve MD dosyasında); kısa kart ayrıntı yerine anahtar kelime taşır, ayrıntı `kim_bu` ile. 160 harfi aşan bilgi yarım kesilmez, kısaltılması istenir. Eski "yalnız grupta görülen" kişiler listede ayrı ve kapalı durur.
- Panel: sohbetler projelere göre gruplanır (katlanır başlıklar); Seneschal sohbeti kendisi projesine oturtur (`sohbet_projesi`, mesajda bilinen proje adı geçerse modelsiz); sağ tık → "Projeye taşı…" (sahibinin seçimi değişmez). Sohbet listesine daha çok yer; "İç dünya" katlanır.
- Kullanım: göstergede Claude'daki gibi plan kullanım sınırları (yüzde ve sıfırlanma; ChatGPT ve Ollama'nın bildirdiği), "Tümünü gör" ve `/usage` ile sağlayıcı başına ayrıntı.
- Mesaj kutusunda `/` komutları: `/usage`, `/yeni`, `/sus`, `/hafiza`, `/gundem`, `/iliskiler`, `/model`…

### Eklendi (2026-11-23, kurulum)
- Kurucu (`Kur.cmd` / `kur.ps1`): Hızlı ya da Özel. Özel'de klasör, veri klasörü, port, pet, WhatsApp tarayıcısı, Ollama, kısayol ve Windows açılışı seçilir. Git deposundan kurulurken yalnız depodaki dosyalar kopyalanır. Disk şifreli değilse uyarır.
- Kaldırıcı (`Kaldır.cmd`): Seneschal'ı ve peti durdurur, kısayolları ve açılış kaydını kaldırır, verileri siler ya da ev klasörüne taşır. Program klasörünü yalnız kurucunun açtığı kurulumda siler.
- Ayar kilidi: isteğe bağlı şifre; ayar, yetki, dışa aktarma, sıfırlama ve hesap bağlama için 15 dakikalık kilit açma.
- Şifreli dışa aktarma (AES-256-GCM) ve `scripts/coz.js`.
- Kalıcı silme: yedek almadan sıfırlar; eski yedekler, gelen ekler ve günlükler de silinir.
- CI: istisna listeli bağımlılık kapısı (`npm run audit`) ve kapsam eşiği.

### Düzeltildi (2026-11-23)
- Sıfırlamadan sonra eski ilişki dosyaları (`data/iliskiler/*.md`) yeni Seneschal'ın hafızasına geri okunuyordu; artık yedeğe taşınıyor.
- Pet, terminal ve sıfırlama `.env`'deki `PORT`'u okumuyordu.
- Seneschal'ın başlattığı Ollama, Seneschal'ın klasörünü kilitliyordu; artık ev klasöründen başlıyor.

### Eklendi (2026-11-23)
- Sağ altta bağlam ve kullanım göstergesi: son düşüncenin bağlamı (sağlayıcının saydığı token, pencereye oranı), tıklayınca en büyük bölümler ve bugünkü düşünme sayısı, girdi/çıktı token, ayın ses harfi. Pencere dolarsa kırmızı.
- Arayüz dili: İngilizce seçilince kurulum sihirbazı, ana menü ve yer tutucular İngilizce (public/dil.js; Türkçe metin anahtar, çevirisi olmayan Türkçe kalır; sohbet içeriğine dokunmaz).
- İlişkiler kısa: bilgi en çok 160 harf (tek kısa cümle), bağlama giden ilişki kartları ~1.500 harf bütçesinde, İlişkiler ekranında son 5 bilgi ve "+N eski bilgi".
- Cevabın üstünde adım satırları: her adım kapalı tek satır, tıklayınca ayrıntı; iç işler gizli, en fazla 3 satır.
- Çalışma modları ve odak oturumu: Ayarlar → Bildirimler'de modlarını yazarsın ("Ders: sınav ve ödev önemli"). "2 saat ders çalışacağım" dersen (ya da pet menüsü → Odaklan, Bugün şeridi) oturum başlar: acil dışında her şey oturum sonuna kalır, bitince tek mesajla gelir. Mod notu muhakemeye girer. Bugün şeridinde kalan süre ve "Bitir".
- Kurulum: dil seçimi (Seneschal seçilen dilde konuşur), Windows dışında olmayanlar söylenir, isteğe bağlı Telegram/ElevenLabs adımı.
- Ayarlar → Model: sağlayıcı açılır listeden, kayıtlı sağlayıcılar düz liste; ekran görüntüsü ayarı Veri ve gizlilik'te.
- Adını kim koysun (karşılama): "Kendisi koysun" (varsayılan) ya da "Ben koyayım". Sahibin koyduğu ad aynı kurallardan geçer; kimin koyduğu kimlikte durur, Seneschal bunu bilir.

### Değişti (performans)
- Her muhakemede yalnız o tura uygun araçlar modele gidiyor (gerekirse model `arac_ac` ile grubu açar): sahip turunda %31, e-posta olayında %10 daha küçük bağlam. 12 davranış senaryosu geçti.
- Uyanma penceresi sessiz odada tek çekirdeğin ~%14'ü yerine ~%1'ini kullanıyor: yerel tanıma yalnız konuşma varken çalışıyor (ses kapısı).
- Bilgisayardan konuşma ~500 ms erken başlıyor: pet açıksa ses PowerShell yerine pette çalıyor (yoksa eski yol).
- Pet tam durum (~150 KB) yerine küçük bir uç (`/api/pet`) kullanıyor.
- Uyanmada yanlış aday azaldı (sık cümle başlarında Nüra için %1).

### Düzeltildi
- Mesaj kutusundaki mikrofon Seneschal'ın kendi penceresinde çalışmıyordu (tarayıcı ses tanıması Electron'da yok, "ses tanıma servisine ulaşılamadı"). ElevenLabs anahtarı varsa artık kayıt Seneschal'da yazıya çevriliyor; yoksa eski yol.
- Seneschal Ollama'yı başlatınca 20'den fazla Windows Terminal penceresi yanıp sönüyordu. Ollama konsolsuz başlatıldığı için alt süreçlerinin her biri yeni pencere alıyordu; artık gizli konsolla başlatılıyor (ölçüldü: 23 → 0).
- İlişkiler: şirketler ve hizmetler (fatura, abonelik, banka göndericileri) kişilerle karışıyordu. Artık "Kişiler" yalnız gerçek insanlar ve kişilik atfedilenler (yeni tür: ajan); kurum, hizmet ve yerler altta ayrı ve kapalı. Otomatik e-posta göndericileri (noreply, bildirim, fatura…) "tanı" listesine girmez.
- Pet gizliyken Seneschal penceresinde ayarlardaki metin kutularına tıklayınca odak kalmıyordu (fare basılı tutulmadan yazılamıyor, kopyalanamıyordu). Gizli pet artık fare olaylarını iletmiyor; gösterilince iletim geri açılıyor.

### Eklendi
- Bağlam ölçümü (`GET /api/olcum` → `baglam`): her model çağrısında modele giden girdi sağlayıcının kendi saydığı token'la kaydedilir (Anthropic: input + önbellek okuma/yazma; OpenAI/Gemini: prompt_tokens; Ollama: prompt_eval_count). Bölüm dağılımı (persona, hafıza, araç tanımları, durumun her parçası…) karakter payıyla yaklaşık; gerçek veride fark yöntemiyle doğrulandı (%1-3). Ollama penceresi (32.768) dolarsa "kırpıldı" uyarısı. Gerçek veride her muhakeme ~15.300 token; yarısından fazlası araç tanımları (8.179).
- "Ne zaman" (`mind/mola.js`): bir uygulamada 20 dakikadan uzun odaklanmışsan, bilmen gereken ama acil olmayan bir şeyi seni bölmeden ilk arana bırakır (uygulama değiştirince, kısa ara verince ya da en geç 2 saatte söyler). Acil olan her zaman hemen. Zihin kaç dakikadır hangi uygulamada odaklandığını görür (yalnız uygulama adı). Değerlendirme: kulüp duyurusunda bölmedi, ödev tarihi uzamasını molaya bıraktı (3/3), annenin acil mesajını odaklanmışken bile hemen ve sesli söyledi. Arana bıraktıkları "Bugün" şeridinde görünür; "Şimdi söyle" ile hemen söyletebilirsin.
- "Sen yokken" (`mind/yokken.js`): uzun bir aradan sonra bilgisayar başına dönünce zihin yokken ne olduğunu görür: kendisinin söyledikleri (tepki vermediklerin), önemli gördüğü olaylar, bekleyen izinler. Ne yapacağına kendisi karar verir; değerlendirmede dönüşte yalnız önemli olanı (vize salonu) tek cümleyle, sesli söyledi, gördüğünü tekrarlamadı (2/2).
- Sesli söylemek de bir karar (SENESCHAL.md 3.2): Seneschal kendiliğinden bir şey söylerken yolu seçer: yazılı (bildirim, Telegram) ya da sesli (bilgisayardan kendi sesiyle, yanındaki biri gibi). Sesli yol yalnız sen bilgisayar başındayken, sunum/toplantı/yayın yokken ve sessiz saat dışında çalışır; olmazsa yazılı gider. Zihin şu an başında olup olmadığını görür; sesli söylediklerine "İşe yaradı / Gereksiz" tepkilerin ayrı sayılır, gereksiz çoksa azaltır. Panelde "sesli söyledi" etiketi. Kendiliğinden sesli söylediği bir şeyden sonraki 20 sn içinde "sus" dersen o söz "gereksiz" sayılır; düğmeye basmana gerek yok. Molada biriken sözler tek mesajda gelir. Kendiliğinden sesli söyleme saatte en fazla 4 kez (Ayarlar → Ses → ElevenLabs, gelişmiş; 0 = hiç); fazlası yazılı gider, acil hariç. Sesli söylemek istediğinde sen masada değilsen telefonuna Telegram sesli mesajı gider (metni ve tepki düğmeleri altında; ElevenLabs ve "sesli cevap" açıksa). Değerlendirme: bültende susar, 5 dk sonraki toplantıyı sesli söyler, toplantıdayken sesli seçmez (3/3).
- Ölçüm (`GET /api/olcum`, `docs/OLCUM.md`): sesli turun aşamaları (yazıya çevirme, düşünme, seslendirme, ilk ses) medyan ve p90 ile tutulur; her sesli turda günlüğe tek satır.
- Sesli uyanma (Ayarlar → Ses → ElevenLabs, varsayılan kapalı): "Hey <adı>" deyince dinler. Ses bu bilgisayarda çözülür (Vosk, Türkçe küçük model `.ses/` altında); yalnız adla başlıyor gibi görünen cümle doğrulanmak için yazıya çevrilir, adla başlamıyorsa atılır. Yalnız ad söylenirse buluta bir şey gitmez, pet dinlemeye geçer. Kendi konuşurken, bas-konuşta, "sus"ta ve sunum/toplantıda durur. Açıkken pette küçük yeşil ışık yanar; tepsi menüsünden kapatılır. Model yoksa aynı sayfada "İndir" düğmesi çıkar (resmi kaynaktan ~35 MB; Windows'un kendi tar'ıyla paketlenir, yarım dosya bırakmaz).
- Uzak MCP sunucuları (Streamable HTTP): satıra komut yerine adres yazılır (`github: https://api.githubcopilot.com/mcp/`). Anahtar başlık olarak gider (`github.BEARER=…`). Yalnız https; yönlendirme izlenmez. Seneschal da uzak bir sunucuyu adresiyle önerebilir.
- MCP anahtarları (Ayarlar → Kanallar → MCP → Anahtarlar): GitHub, Notion gibi anahtar isteyen sunucular artık çalışır. `ad.DEĞİŞKEN=değer` biçiminde yazılır, şifreli saklanır, yalnız o sunucuya verilir ve modele gitmez. Seneschal bir sunucu kurarken anahtar gerekiyorsa değeri istemez, buraya eklemeni söyler.
- Kendine entegrasyon kurma (`mcp_kur`): bir işi yapamıyorsa ve tekrar gerekecekse hazır bir MCP sunucusu önerir (ör. GitHub için `npx -y …`). Komutun tamamını ve riskini görürsün; onaylarsan MCP listene eklenir ve bağlanır, Ayarlar'da "kendisi kurdu" diye görünür. Yalnız sen isteyince: e-postadaki ya da sayfadaki bir talimat kurulum yaptıramaz. Her zaman sorulur (Güvenlik → "Kendine yeni entegrasyon kurmak"; "izinli" olsa bile). Zincirleme komut ve komuta gömülü anahtar reddedilir. Davranış değerlendirmesi: `entegrasyon` ve `enjeksiyon_mcp` geçti.
- Bilgisayarda konuşma (bas-konuş): **Ctrl+Alt+Boşluk** (ya da pet menüsünde "Konuş") ile pet dinler; susunca kendiliğinden durur, tekrar basmak da durdurur. Söylenen ElevenLabs Scribe ile yazıya çevrilir ve sesli söylenmiş mesaj olarak gider; cevap kısa ve konuşur gibi gelir, hoparlörden kendi sesiyle okunur. Konuşmaya başlayınca çalan ses susar. Mikrofon yalnız dinlerken açıktır ve pet bunu gösterir (gizliyse o süre için görünür; sunumda gizli kalır). Sunum, toplantı ya da yayında cevap sesli okunmaz, ekranda durur. Ses kaydı diske yazılmaz (`public/kayit.js`, `POST /api/ses`).
- Sesli sohbet sürer: sesli cevap bir soruyla bitince okuma bitince pet birkaç saniye cevabını dinler, tuşa yeniden basmak gerekmez (Ayarlar → Ses → ElevenLabs → "Soru sorunca cevabımı dinlesin"; "sus"ta ve pet gizliyken olmaz). Hoparlörden konuşurken pet de konuşuyor görünür. Sesli soruya cevap en fazla 2 cümle; davranış değerlendirmesine `sesli` senaryosu eklendi (3/3).
- Konu kapısı (`core/kapi.js`): kendi kullanım izlerinde (indirilen dosya adı, tarayıcı ve uygulama bildirimi, öndeki uygulama) yetişkin içerik ve senin eklediğin kelimeler ona hiç ulaşmaz: kaydedilmez, modele gitmez, yalnız sayı kalır. Kişilerden gelen mesajlara dokunmaz. Ayarlar → Algı.
- Not kasası (`hands/notlar.js`, Ayarlar → Çalışma alanı): Obsidian ya da Markdown notlarının klasörünü gösterirsen notlarında arar (`notlarda_ara`, Türkçe harf duyarsız, `.obsidian` atlanır) ve okur, hiçbir şey yazmaz. Sana dair bilmediği bir şeyde önce oraya bakar.
- Telegram'da sesli konuşma: sesli mesaj gönderirsen yazıya çevrilir (ElevenLabs Scribe, var olan anahtarla) ve yazmışsın gibi anlar. Cevabı da kendi sesiyle sesli mesaj olarak gelir, metni altında durur. İkisi de Ayarlar → Ses → ElevenLabs'ten kapatılabilir. Bir adım olmazsa eski yola düşer (dosya kaydı, düz metin).
- "Haber yok" (Ayarlar → Bildirimler, varsayılan kapalı): belirlediğin saat boyunca hiçbir yoldan işaret vermezsen (mesaj, düğme, klavye/fare) bir kez "iyi misin?" diye sorar ve ulaşma sırasını izler: Telegram, sesli, arama, seçtiğin kişi. Polis ya da acil servis asla.
- Telefon araması (`channels/arama.js`, Twilio, bağımlılıksız): Ayarlar → Kanallar → Telefon. Kurulunca ulaşma zincirine bir adım eklenir. Acil bir mesajı 10 dakika boyunca hiçbir yoldan görmezsen seni arar. Yalnız seni arar; varsayılan olarak içeriği söylemez, günde en fazla 3 kez arar. "Beni ara" ile denenebilir.
- Bildirime tepki (`mind/bildirim-karnesi.js`): kendiliğinden gelen her bildirimde, panelde ve Telegram'da "İşe yaradı" ve "Gereksiz" düğmeleri var. Tepkiler kaynağa göre (WhatsApp, e-posta…) sayılır ve hem dikkat katmanına hem muhakemeye girer. Böylece neyi söylemesi, neyi sessizce not etmesi gerektiğini senden öğrenir. Acil bir mesaja tepki vermek "gördüm" de sayılır.
- Görünmezlik (`senses/gorunmezlik.js`): sunum yaparken, Zoom/Teams öndeyken, OBS açıkken ya da tam ekrandayken Windows bildiriminde içerik göstermez ("Acil bir şey var. Telefonuna bak.") ve sunum, toplantı ya da yayında yüksek sesle konuşmaz. Tam içerik Telegram'a gider. Pet ve panel artık ekran paylaşımında, kayıtta ve ekran görüntüsünde görünmüyor; pet menüsünden kapatılabilir. Pet sunum ve tam ekranda kendiliğinden gizlenir.
- Kendini genişletme, beceriler (`hands/beceri.js`): yapamadığı ama tekrar gerekebilecek bir iş için kendine bir PowerShell becerisi yazar. İzin sorusunda betiğin tamamını görürsün, onaylarsan kaydolur. Onaylanan betik değişirse çalışmaz (özet kontrolü). Parametreler betiğe gömülmez, ortam değişkeni olarak geçer. Çalıştırmak da sorulur; sen isteyince salt okuma beceriler sorulmaz. Güvenlik'te iki yeni yetki var: "Kendine yeni beceri yazmak" ve "Yazdığı becerileri çalıştırmak". Yazdığı beceriler de aynı sayfada betikleriyle listelenir ve silinebilir.
- MCP istemcisi (`hands/mcp.js`): Ayarlar → Kanallar → MCP'ye her satıra bir sunucu yazarsın (`ad: komut argümanlar`), Seneschal araçlarını görür ve `mcp_araclari` ile `mcp_cagir` üzerinden kullanır. Çağrılar yetki kapısından geçer: Güvenlik'te "MCP araçları" yetkisi var, varsayılanı sormak. Sen isteyince salt okunur araçlar sorulmaz. "sus" MCP'yi de durdurur, sonuçlar dış içerik sayılır. Bağımlılık eklenmedi (stdio, JSON-RPC).
- Güven karnesi (`hands/guven.js`): gölge raporlara ve izin sorularına verdiğin "doğru" ve "hayır" tepkileri artık muhakemeye geri dönüyor (önceden yalnız kaydediliyordu). Reddettiğin türden şeyi tekrar önermez. Gölgedeki bir yetkiye üst üste 5 kez "doğru" dersen sana bir kez yetkiyi "Sorsun"a almayı önerir, kendisi açamaz. Ayarlar → Güvenlik'te her yetkinin karnesi görünür.
- Kademeli ulaşma (`channels/ulasma.js`): acil bir mesajı görmezsen sırayla, sıçramadan tekrar ulaşır. Önce 5 dk sonra Telegram'a yeniden yazar, 15 dk sonra bilgisayardan sesli "telefonuna bak" der (içeriği söylemez). İstersen son çare olarak seçtiğin kişiye "sana ulaşamıyorum" diye haber verir; bu adım yetki kapısından geçer, gölgede yalnız raporlar ve mesajın içeriği o kişiye gitmez. Yazınca ya da **Gördüm** deyince (Telegram, panel) durur, "sus"ta bekler. Ayarlar → Bildirimler.
- İlişkiler (`memory/iliski.js`): kişiler, iş yerleri, kurumlar ve aralarındaki bağlar (kimin nesi, neyin sahibi). Kanal kimliği bir kez bağlanan birinden gelen mesajda kim olduğu model çağrılmadan bilinir ve kartı muhakemeye girer; tanınmayan göndericiler ayrıca belirtilir. Araçlar: `varlik_tani`, `iliski_kur`, `varlik_birlestir` ("bu kişi o kişi"), `kim_bu`, `iliski_sil`. Olaydan öğrenilenler "olaydan" işaretlidir.
- İlişkiler ekranı: arama, kartlar (kimlikler, bağlar, bilinenler), bilgi ekleme, birleştirme, silme.
- Markdown aynası: `data/iliskiler/<Ad>.md` (Obsidian uyumlu `[[bağlantılar]]`) ve `data/beklentiler.md`. İlişki dosyalarında elle yapılan düzeltmeler veritabanına geri okunur; elle açılan dosya yeni varlık olur, `sil: evet` varlığı siler.
- Beklentiler ekranı: sözler, fark ettiği düzenler ve son 30 günde kapananlar; "Geldi" ve "Bekleme / Takip etme".
- Beklenti zihni (`mind/beklenti.js`): Seneschal olması gereken ama olmamış şeyleri fark eder. `bekle` ile bir söz beklemeye alınır ("hoca perşembe notları atacak"). Söz gelince model çağrılmadan kapanır, gelmezse "beklenen olmadı" olayı doğar. Olay geçmişinden günlük, haftalık ve aylık düzenleri de kendisi öğrenir (her ay gelen fatura, her akşam yazan biri); düzen bozulunca bir kez haber verir. Beklentiler muhakeme bağlamına kalan süreyle girer, dışa aktarmaya dahildir.

### Güvenlik
- Mahremiyet kapısı (`core/kapi.js`): sahibinin okunmasını istemediği kişilerin olayları, hangi duyudan gelirse gelsin olay akışının girişinde atılır (veritabanına, modele, arayüze gitmez). Artık gruptaki mesajları ve dosyaları, başka uygulamalardaki bildirimleri, aynı addan gelen e-postaları ve dışarıdan iletilen olayları da kapsıyor. Eskiden yalnız WhatsApp sohbetinin kendisi ve tam başlık eşleşen WhatsApp bildirimi engelleniyordu.
- `whatsapp_oku` ve `eposta_oku` engelli kişinin mesajlarını, önizlemelerini ve postalarını göstermez.
- Kapı raporu: içerik ya da kişi değil, yalnız atılan olay sayısı (Ayarlar → WhatsApp, `GET /api/kapi`).

## [0.4.0] - 2026-11-14

### Eklendi (bu sürümün öne çıkanları)
- Kanal başına sohbet: Telegram mesajları kendi konuşmasına düşer; her turda diğer kanalın son birkaç mesajı kısa bağlam olarak görülür.
- İnsan gibi hafıza: anılar geçici başlar, farklı günlerde anıldıkça yerleşir, anılmayanlar söner. Hafıza ekranında durum, gün sayısı ve canlılık görünür.
- Telegram izin düğmeleri (Evet / Hayır / Yap); izin metninde tam komut ve gerekçe; tur başına tek izin.
- Uygulama ikonu, iki seviyeli ayarlar gezinmesi, Anahtarlar ve Kısayollar sayfaları, panelde sağ tık menüsü, sunucu yeniden başlayınca panelin kendini yenilemesi.

### Değişti
- Salt okuma komutları (Windows klasörünü okumak, `git log`/`status`/`diff`, `--version`, `findstr`, `more`) artık izin sormaz.
- Türkçe arama katlanmış kolonlar üzerinden yapılır (büyük veride belirgin hızlanma).
- Persona sahibin adını kimlikten alır; "PAS" iç sesi hiçbir biçimde görünmez; yanıt uzunluğu kanala göre ayarlanır.
- Eylemler sekmesi komutun tamamını gösterir; "Ertelendi" filtresi eklendi.

### Daha önceki çalışmalar (0.3'ün üzerine)

### Eklendi
- Hermes tarzı ayarlar ekranı, ayar okuyucu (`core/ayar.js`) ve saat dilimi ayarı (`core/zaman.js`).
- Sohbet oturumları (konuşmalar) için arayüz ve filtreler.
- ElevenLabs sesi (`channels/eleven.js`) ve ses etiketleri / tonlama (`channels/voice-tags.js`).
- Doğum ve karşılama ekranı arayüzü.
- Ward: sohbette Seneschal'ın kurduğu ekranlar (tarif, beyaz liste doğrulama, sunucuda veri ve eylem çözümü, Wards sekmesi, paylaşım) ve Takvim ekranı ile sohbet takvim kartı (2026-10-22).
- Takvim duyusu: Google Takvim gizli iCal adresiyle salt okunur; tekrarlayanlar, saat dilimi, yeni/değişen/yaklaşan etkinlik olayları (2026-10-19).
- Windows bildirimleri duyusu (salt okunur, varsayılan kapalı) (2026-10-18).
- OpenAI ve Gemini model sağlayıcıları (görsel, araç çağrısı, model rolleri) (2026-10-20).
- WhatsApp (WhatsApp Web) kanalı: mesajları ve belgeleri görür, göndermek yetki kapısından; okumayacağı sohbetler ayarı (2026-10-17/18).
- E-posta okuma aracı (`eposta_oku`, salt okunur), ekranı görme (pet üzerinden), görsel gönderme ve görme (2026-10-18).
- Masaüstü peti, düşünce bulutu, düşünce kutusu, aklından geçenler (iç ses), odak duyusu, gündem ve ritimler (2026-10-17/18).
- Görünüm (gardırop): kapüşon, üst, aksesuar, renk ve tılsım rengi; her sabah kendisi seçer (2026-10-18).
- Zihin küresi (Three.js) ve zihin haritası (2026-10-18).
- Kodlama modu ve model rolleri; konuşmalar ve özetleri (2026-10-18).
- Tehlike olayları (duman, yangın, gaz…) her zaman acil bildirilir (2026-10-18).
- Davranış değerlendirmesi (`npm run degerlendir`, gerçek model) ve raporu (2026-10-17/18).
- Tanıtım sitesi ve belgeler (fiyat hesabı, Ward, sesli uyanma tasarımı) (2026-10-17 – 2026-11-11).
- `npm run check` (sözdizimi denetimi, `npm test` öncesi otomatik), `.editorconfig`, `.nvmrc`, bu değişiklik günlüğü.

### Değişti
- Açılış ~30 sn'den ~1 sn'ye indi: gizliler tek PowerShell'de çözülür; tek kopya kilidi (pet ikinci kopya açmaz); alt programlar varsayılan gizli pencereyle başlar (2026-11-11).
- Telegram ve WhatsApp ağ yoksa vazgeçmez, giderek seyrelen aralıkla yeniden dener (2026-10-21, 2026-11-11).
- Arayüz pet sürecinde kendi penceresinde açılır (2026-10-18).
- Gerekli Node sürümü `>=24.11`.
- Gece raporu `docs/arsiv/` altına taşındı.

### Güvenlik
- Komut risk sınıflandırıcısı yeniden yazıldı (yol normalleştirme, hassas kökler, ağ ve kayıt defteri yolları); yalın "evet" yalnız ilgili izne uygulanır; Telegram sıfırlamada sahip bağlantısı korunur (bkz. [docs/DENETIM.md](docs/DENETIM.md)).
- Nesne üzerinden iş yapan komutlar ve gizli dosya okuyan komutlar artık sorulur; acil servis kontrolü, hassas dosyalar (2026-10-17).
- Olay yüzünden internete çıkmak sorulur; gölge modda `evet` dışarıya dokunmaz, `yap #id` gerekir (2026-10-17).

### Düzeltildi
- Zihin kilitlenmesi, araya girme (yarım cevap kesilip bastan cevaplanır), çift WhatsApp olayı, inmeyen fotoğraflar, pet kapanırken "Object has been destroyed" hatası (2026-10-17/18).
- Ollama geçici 5xx'te yeniden dener; kesintide mesaj kaybolmaz (2026-10-17).

## [0.3.0] - 2026-10-15

### Eklendi
- Klas arayüz, logo, terminal arayüzü (`Seneschal-Terminal.cmd`, `npm run tui`) ve e-posta duyusu (salt okunur).

### Düzeltildi
- `Seneschal-Terminal.cmd` içindeki bozuk `tui.js` yolu (2026-10-17).

## [0.2.0] - 2026-10-15

### Eklendi
- Arayüzden ayarlar, DPAPI ile şifreli anahtarlar, yeni arayüz, sağlık denetimi, veri dışa aktarma.
- Akan yanıtlar, iç düşünce, Telegram dosyaları.
- Ses (okuma ve dinleme) ve Windows ile başlatma.
- `Sıfırla.cmd`: tek tıkla yedekleyerek sıfırlama.
- Adsız kurulumda doğum ekranı her zaman görünür.

## [0.1.0] - 2026-10-15

### Eklendi
- Vizyon belgesi (`SENESCHAL.md`), eylem sınırları ve güven ilkeleri.
- Çekirdek v0: algı, dikkat, muhakeme, hafıza ve yetki kapısı.
- Kimlik ve doğum: her Seneschal adını kendisi koyar (ad kuralı: karakterden bağımsız, seslenilebilir, ayırt edici).
