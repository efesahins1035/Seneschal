<p align="right"><a href="README.md">English</a> · <b>Türkçe</b></p>

<p align="center"><img src="assets/readme-banner-tr.png" alt="Seneschal: Siz uyurken de fark eden bir akıl." width="100%"></p>

<p align="center">
<a href="https://eshtech.dev">eshtech.dev</a> ·
<a href="SENESCHAL.md">Vizyon</a> ·
<a href="docs/MIMARI.md">Mimari</a> ·
<a href="docs/OYUN-ALANI.md">Oyun alanı</a> ·
<a href="CHANGELOG.md">Değişiklikler</a>
</p>

```
╔═╗┌─┐┌┐┌┌─┐┌─┐┌─┐┬ ┬┌─┐┬
╚═╗├┤ │││├┤ └─┐│  ├─┤├─┤│
╚═╝└─┘┘└┘└─┘└─┘└─┘┴ ┴┴ ┴┴─┘
```

Sahibinin ikinci kişiliği, görünmez sağ kolu. **Seneschal türün adıdır;** her kurulum ilk açılışta "Adın ne olmalı?" sorusuyla doğar ve adını kendisi koyar.

Bir özellik listesi değil, bir muhakeme. Gelen mesajı, e-postayı, takvimi, dosyayı ve sahibinin gün ritmini fark eder. Neyin önemli olduğuna, ne zaman ve hangi yoldan söyleneceğine kendisi karar verir. Bilmediğini sorar, sınırını bilir. Her şey bu bilgisayarda durur.

## Neler yapar

- **Fark eder, gürültüde susar.** WhatsApp, Telegram, e-posta, takvim, dosyalar ve Windows bildirimlerinden gelenleri ayıklar. Veli grubundaki 150 mesajın arasından gezi tarihini yakalar; kampanyaya, "günaydın"a ve CI bildirimine sesini çıkarmaz.
- **Doğru anda konuşur.** Gece uyandırmaz, ama babanın kaybolduğu, atölye alarmının çaldığı gibi gerçek acilde uyandırır; cevap gelmezse yeniden dener. Bir işe dalmışsan beklemesi gerekeni ilk arana bırakır.
- **Unutmaz.** Gündem, beklenen cevaplar, saati gelince kendiliğinden giden (gerekirse her gün tekrar eden) hatırlatmalar, insanlar ve aralarındaki bağlar, geçmiş konuşmalar.
- **Sınırını bilir.** Başkasına mesaj atmak, e-posta göndermek ve komut çalıştırmak yetki kapısından geçer (varsayılan: gölge, "şunu yapardım" diye raporlar). Para göndermez, polisi ya da acil servisi kendi kararıyla aramaz. Mesajın ya da PDF'in içine gizlenmiş talimatlara uymaz; sahibine söyler.
- **Bir kişiliği var.** Adını kendisi koyar, sakin ve dürüst konuşur, dalkavukluk yapmaz.

## Dokümanlar

- [SENESCHAL.md](SENESCHAL.md): vizyon, çekirdek (algı, zihin, yetenek) ve eylem sınırları.
- [docs/MIMARI.md](docs/MIMARI.md): vizyonun koda dökülmüşü; parçalar, kademeler, gündem ve ritim.
- [docs/WARD.md](docs/WARD.md): sohbette kurulan ekranlar (Ward), tarif biçimi ve güvenlik modeli.
- [docs/SES.md](docs/SES.md): bas-konuş (var) ve sesli uyanma tasarımı (ertelendi).
- [docs/DEGERLENDIRME.md](docs/DEGERLENDIRME.md): gerçek modelle davranış değerlendirmesi sonuçları.
- [docs/OYUN-ALANI.md](docs/OYUN-ALANI.md): oyun alanı: gerçek uygulamayı kurgusal personaların haftaları ve aylarıyla sınama; [docs/oyun/](docs/oyun/) altında persona raporları (PDF) ve ham kayıtlar.
- [docs/KARSILASTIRMA-OPENCLAW.md](docs/KARSILASTIRMA-OPENCLAW.md): OpenClaw ile karşılaştırma ve eksiklerimiz.
- [docs/DENETIM.md](docs/DENETIM.md): çekirdek denetimi: bulgular ve düzeltmeler.
- [docs/FIYAT-HESABI.md](docs/FIYAT-HESABI.md): bulut planları için model maliyeti tahmini (taslak).
- [docs/arsiv/GECE-RAPORU.md](docs/arsiv/GECE-RAPORU.md): arşiv, 17.10.2026 gece çalışmasının günlüğü.

## Kurulum

**Kurulum dosyası (en kolay):** [Releases](https://github.com/efesahins1035/Seneschal/releases) sayfasından `Seneschal-Setup-<sürüm>.exe`'yi indir ve çalıştır. Yönetici izni ve Node.js gerekmez; yalnız senin kullanıcına kurulur, masaüstü ve Başlat menüsü kısayolu ekler, peti açar. Verin `%LOCALAPPDATA%Seneschaldata` altında durur, kaldırınca silinmez.
- Güncellemeler kendiliğinden gelir: yeni sürüm arka planda iner, Ayarlar → Hakkında'da **Şimdi kur** görünür.
- Kurulum dosyası henüz imzalı değil; Windows SmartScreen "Windows bilgisayarınızı korudu" diyebilir. **Ek bilgi → Yine de çalıştır**.

**Betikli kurucu:** `Kur.cmd`'ye çift tıkla.
- **Hızlı:** soru sormaz. `%LOCALAPPDATA%\Seneschal` altına kurar; pet, masaüstü ve Başlat menüsü kısayolu gelir.
- **Özel:** kurulum ve veri klasörü, port, pet, WhatsApp tarayıcısı, Ollama, masaüstü kısayolu ve Windows açılışı tek tek sorulur.
- Node.js yoksa winget ile kurar. Model, anahtar ve hesaplar doğum ekranında bağlanır.
- Seneschal yalnız bu bilgisayarda dinler (`127.0.0.1`); dışarıya açma seçeneği yoktur.
- **Kaldırmak:** Başlat menüsü → "Seneschal'ı kaldır" (ya da `Kaldır.cmd`). Verileri silmek ya da ev klasörüne taşıyıp saklamak sorulur.

**Elle kurulum:**

1. [Node.js 24.11+](https://nodejs.org) kur (`.nvmrc` ile aynı). Elle kurulumda bağımlılıklar için `npm ci` çalıştır (`Seneschal.cmd` gerekirse kendisi kurar).
2. Model için birini seç:
   - **Ollama** (ücretsiz): [ollama.com](https://ollama.com) kur. Varsayılan model `glm-5.3:cloud`. Ollama kapalıysa Seneschal onu kendisi arka planda başlatır.
   - **ChatGPT ya da GitHub Copilot aboneliği:** Ayarlar → Model'den giriş yap.
   - **Claude, OpenAI veya Gemini** (ücretli): ilgili konsoldan (console.anthropic.com, platform.openai.com, aistudio.google.com) bir API anahtarı al. Ortam değişkeni olarak da verilebilir: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`.
3. `Seneschal.cmd`'ye çift tıkla (ilk açılışta gerekli paketleri kendisi kurar). Pet kuruluysa arayüz kendi penceresinde açılır (adresle uğraşmazsın; pete çift tıklamak ya da menüden "Seneschal'ı aç" da aynı pencereyi açar); kurulu değilse tarayıcıda http://127.0.0.1:7900.
   Terminali seviyorsan: `Seneschal-Terminal.cmd` (ya da `npm run tui`). Aynı Seneschal'a bağlanır, çalışmıyorsa arka planda başlatır.
4. **"Adın ne olmalı?"** düğmesine bas. Gerisini tanışırken öğrenir.
5. İstersen **`Seneschal-Pet.cmd`**: masaüstünde, ekranın altında dolaşan küçük bir Seneschal. Düşünürken "…" balonu çıkarır, bir şey yapınca ne yaptığını söyler, gece ve "sus" modunda uyur. Sürükleyerek istediğin yere koyarsın; sağ tık menüsünden dolaşmayı ya da ayrıntılı balonu açıp kapatırsın. **Ctrl+Alt+S** anında gizler (sunum, ekran paylaşımı). Balonlar varsayılan olarak genel ifadeler kullanır ("bir e-posta geldi"); kimden geldiği gibi ayrıntılar ancak "ayrıntılı" açıkken görünür. İlk açılışta Electron'u kurar (yaklaşık 100 MB).

**WhatsApp** (isteğe bağlı, Ayarlar → WhatsApp): gelen mesajları ve dosyaları görür; mesaj göndermek her zaman yetki kapısından geçer (varsayılan gölge, günde en fazla 3). Telefonunla QR okutarak bağlanırsın. **Resmi değildir** (WhatsApp Web üzerinden); WhatsApp numarayı engelleyebilir. İlk açılışta otomasyon için ayrı bir tarayıcı indirilir (`.tarayici/`, yaklaşık 265 MB): `npx puppeteer browsers install chrome-headless-shell` (`PUPPETEER_CACHE_DIR=.tarayici`).

**Ayar kilidi** (Ayarlar → Veri ve gizlilik): isteğe bağlı şifre. Kuruluysa ayar, yetki, dışa aktarma, sıfırlama ve hesap bağlama şifre ister; açılan kilit 15 dakika sonra kendiliğinden kapanır. Dışa aktarırken şifre verirsen dosya şifreli iner (`node scripts/coz.js <dosya>` ile açılır).

Bütün ayarlar arayüzden yapılır (sol alttaki Ayarlar ya da Ctrl+,): model ve anahtar, Telegram, e-posta (Gmail/Outlook/Yandex/iCloud, uygulama şifresiyle), izlenen klasörler, nabız, ses, yetkiler, veri ve Windows açılışında başlatma. `.env` dosyası isteğe bağlıdır; orada tanımlanan değerler arayüzde kilitli görünür (bkz. `.env.example`).

## Kullanım

- **Sus**: Üstteki düğme ya da "sus" yazmak her şeyi susturur; "devam" ile açılır.
- **Onay**: İzin sorusuna `evet #12` / `hayır #12` ya da mesajdaki düğmeler. Gölge raporu gerçekten yaptırmak için `yap #12`, "Yap" düğmesi ya da raporun hemen ardından yalın "evet / gönder". "Sor" modunda taslağı sohbette görüp "evet" demen yeter. Saatli hatırlatmalar (ilaç, toplantı) o saatte modelden bağımsız gider; "her gün" dersen kendiliğinden tekrar eder.
- **Düzeltmek için komut yok**: "böyle deme, şöyle de", "bunu bana sorma" demen yeterli; Seneschal dersi konuşmadan çıkarır.
- **Gündem**: Sınav, teslim, randevu, beklenen bir cevap gibi takip edilecek şeylerden bahsedince gündemine alır (arayüzde "Gündem", terminalde `/gundem`). Kendi kendine düşünmesinin konusu bu: güne başladığında, uzun bir aradan döndüğünde ve akşam gündemine bakar; yaklaşan ve hazırlıksız görünen bir şey varsa söyler. Nabız sadece bilgisayar başındaysan ve 3 gün içinde bir şey varsa modeli çağırır.
- **Ses**: "Hey <adı>" de (Ayarlar → Ses'ten açılır; ses bu bilgisayarda çözülür, yalnız adla başlayan cümle yazıya çevrilir) ya da **Ctrl+Alt+Boşluk** ile konuş: pet dinler, susunca durur, cevabı hoparlörden kendi sesiyle verir (sunum ve toplantıda sesli konuşmaz). Mesaj kutusundaki mikrofon da aynı yolla yazıya çevirir. İkisi de ElevenLabs anahtarı ister; ses kaydı saklanmaz. Hoparlör düğmesi yazılı yanıtları da okutur.
- **Sıfırlama**: Geliştirme sırasında `Sıfırla.cmd` (veri silinmez, yedeğe taşınır).
- **İç dünya**: Kenar çubuğunda ne gördüğü, ne yaptığı, ne hatırladığı ve kendine bıraktığı notlar.
- **Aklından geçenler**: Sen bilgisayar başındayken 15 dakikada bir (Ayarlar → Algı'dan değişir, 0 kapatır) kısa bir iç ses yazar; bildirim değildir, pette ve kenar çubuğunda görünür. Başında değilsen düşünmez. İlk hafta günde en fazla bir tanışma sorusu sorabilir (10:00-23:00).
- **Düşünce kutusu**: Her cevabın üstünde "Düşündü · N adım": ne yaptığı (hafızaya baktı, WhatsApp'ı okudu…) ve istersen modelin ham düşüncesi (modelin kendi dili, çoğu zaman İngilizce).
- **Görünüm**: Ayarlar → Görünüm. Cinsiyetini ve tılsımının rengini sen seçersin; ne giyeceğine her sabah kendisi karar verir (10+10 kapüşon, 10 üst, 10 aksesuar, hazır ve özel renkler). Sen giydirirsen beğenip beğenmediğini kendi söyler. Panel düşünürken kenarları tılsım renginde nefes alır (kapatılabilir).
- **Pencere**: Pet kuruluysa arayüz kendi penceresinde açılır; Başlat menüsündeki "Seneschal" kısayolu da onu açar.
- **Ulaşamazsa** (Ayarlar → Bildirimler): Acil bir şeyi görmezsen sırayla, sıçramadan tekrar ulaşır: Telegram'a yeniden yazar, bilgisayardan sesli "telefonuna bak" der, Twilio kuruluysa seni arar (Kanallar → Telefon), istersen son çare olarak seçtiğin kişiye "ona ulaşamıyorum" der. Yazınca ya da "Gördüm" deyince durur. "Haber yok" (varsayılan kapalı): belirlediğin saat boyunca hiç işaret vermezsen "iyi misin?" diye sorar.
- **Tepki**: Kendiliğinden gelen her bildirimde "İşe yaradı" / "Gereksiz" düğmeleri var (panel ve Telegram). Neyi söyleyip neyi sessizce not edeceğini buradan öğrenir.
- **Ne, ne zaman, hangi yoldan**: Kendiliğinden bir şey söylerken yolu kendisi seçer: yazılı, bilgisayardan sesli (yalnız sen başındayken, sunum/toplantı yokken) ya da uzaktaysan telefonuna sesli mesaj. Bir işe dalmışsan acil olmayanı ilk arana bırakır ("Bugün" şeridinde görünür). Uzun aradan dönünce yokken olanı bilir, gerekiyorsa tek cümleyle söyler. Sesli söylediğinden hemen sonra "sus" dersen bunu gereksiz sayar.
- **Sesli Telegram**: Sesli mesaj atarsan yazıya çevirir (ElevenLabs anahtarı varsa), cevabı kendi sesiyle gelir.
- **MCP** (Ayarlar → Kanallar → MCP): Her satıra bir sunucu (`ad: komut argümanlar` ya da uzak sunucu için `ad: https://adres`; anahtarları aynı sayfada şifreli); araçlarını görür ve sana sorarak kullanır. Bir entegrasyon eksikse hazır bir sunucuyu kendisi önerir; komutun tamamını görüp onaylarsan ekler (`mcp_kur`).
- **Beceriler**: Tekrar gerekecek bir iş için kendine PowerShell becerisi yazabilir; betiğin tamamını görüp onaylarsan kaydolur, çalıştırmadan önce yine sorar.

## Güvenlik ve gizlilik

- Her şey bu bilgisayarda durur (`data/`). Dışarı yalnız işi görmek için gereken gider: seçilen model sağlayıcısına düşünmesi için gereken metin, görsel isteklerde (ekran, fotoğraf, ek) görüntü de; ses özellikleri açıksa ElevenLabs'e seslendirilecek metin ya da yazıya çevrilecek ses.
- Anahtarlar Windows şifrelemesiyle (DPAPI) saklanır; arayüze asla tam halleri gönderilmez.
- Arayüz sadece `127.0.0.1`'den erişilebilir; yerel olmayan `Host` ve özel başlığı olmayan `POST` istekleri reddedilir.
- E-postalara dokunmaz: okundu işaretlemez, silmez, taşımaz. İlk bağlantıda eski postaları değil, o andan sonra gelenleri görür.
- Takvim (Ayarlar → Takvim): Google Takvim'in gizli iCal adresiyle yalnızca okur; takvime yazamaz. Adres şifreli saklanır, kayıtlarda ve hata metinlerinde gizlenir.
- Windows bildirimleri (Ayarlar → Algı, varsayılan kapalı): Windows'un bildirim veritabanını salt okunur açar, hiçbir bildirime dokunmaz; açıldıktan sonra gelenleri görür. Kendi bildirimlerini ve seçilen uygulamaları duymaz; WhatsApp bağlıyken WhatsApp bildirimleri kendi yolundan gelir.
- Dışa dönük eylemler (başkasına mesaj, e-posta gönderme) varsayılan olarak **gölge modda**dır: yapmaz, "şunu yapardım" diye raporlar. Polis ve acil servis hiçbir ayarla açılmaz.
- **Ayarlar → Veri**: bütün veriyi JSON olarak (istersen şifreli) indir, yedekleyerek sıfırla (veri `data/yedekler/` altına taşınır) ya da kalıcı olarak sil (yedek alınmaz, eski yedekler, gelen ekler ve günlükler de silinir; ayarlar ve bağlantılar kalır).
- **Odak**: Öndeki pencerenin sadece uygulama adını ve ne kadar süredir önde olduğunu bilir; pencere başlığını, içeriği, ekranı görmez.
- **WhatsApp**: Bağlandıktan sonra gelen kişisel mesajlar olay olur (kanallar ve yayınlar sayılmaz). Eski sohbetleri sadece sen isteyince okur; okuduğu metin modele gider.
- **Görünmezlik**: Sunum yaparken, Zoom/Teams öndeyken, OBS açıkken ya da tam ekrandayken bildirimde içerik göstermez ve yüksek sesle konuşmaz (içerik Telegram'a gider). Pet ve panel ekran paylaşımında ve kayıtta görünmez (pet menüsünden kapatılır).
- Kayıtlar: `data/logs/seneschal.log`.

## Dışarıdan olay atmak

Her yerel kaynak bir şey "gösterebilir" (ör. telefondan iletilen bildirimler):

```
POST http://127.0.0.1:7900/api/event   (başlık: X-Seneschal: 1)
{"source":"telefon","kind":"bildirim","text":"WhatsApp — ...: ..."}
```

## Klasör yapısı

```
src/
  main.js, app.js, tui.js   giriş noktası, bileşim kökü, terminal arayüzü
  core/       olay akışı, depo, ayarlar, gizliler (DPAPI), kimlik, saat dilimi, tek kopya kilidi, bakım, açılışta başlatma
  senses/     algı: dosya, saat (nabız), ritim ve odak, e-posta, takvim (iCal), Windows bildirimleri
  mind/       dikkat, muhakeme, bağlam, iç ses, yansıtma, konuşmalar, tehlike, kodlama modu, zihin haritası
  memory/     hafıza: anılar, insanlar, dersler
  hands/      yetenekler (araçlar), yetki kapısı, komut güvenliği, sistem, ekran görme
  channels/   web arayüzü, Telegram, WhatsApp, ek dosyalar, ElevenLabs sesi ve ses etiketleri
  llm/        model sağlayıcıları (Ollama, Claude, OpenAI, Gemini) ve Ollama'yı başlatma
  look/       görünüm: gardırop ve kıyafet seçimi
  ward/       sohbette kurulan ekranların tarifi, doğrulaması ve sunucu tarafı çalıştırması
public/       web arayüzü (panel, ayarlar, oturumlar, filtreler, doğum ekranı)
pet/          Electron masaüstü peti ve panel penceresi
scripts/      check.js (sözdizimi), degerlendir.js (gerçek model değerlendirmesi), oyun.js ve oyun/ (oyun alanı), sifirla.js
test/         sahte modelle birim ve bütünleşik testler
docs/         belgeler
```

## Geliştirme

- `npm run check`: src, public, pet ve scripts altındaki her .js dosyasına `node --check` uygular (hızlı; `npm test` öncesinde otomatik çalışır).
- `npm test`: sahte modelle; gerçek modele dokunmaz.
- `npm run degerlendir`: Seneschal'ın muhakemesini **gerçek modelle** senaryolarda ölçer (şaka mesajı, uzun sessizlik, e-posta enjeksiyonu, gece aciliyeti…); sahte ev klasöründe çalışır, komut ve internet taklit edilir. Sonuç için `RAPOR=dosya.md`.
- `npm start`: çalıştırır; `SENESCHAL_DATA` ve `PORT` ile ayrı bir veri klasörü ve port kullanılabilir.
- Biçim: `.editorconfig` (utf-8, lf, 2 boşluk).

## Lisans

[MIT](LICENSE)

## Sorun giderme

- **Node sürümü:** `node -v` en az 24.11 olmalı (`node:sqlite` gerekir). Eskiyse Node'u güncelle.
- **Port 7900 dolu:** başka bir program o portu tutuyor ya da Seneschal zaten açık. `PORT=7901` ile başka porta alabilirsin.
- **Açılmıyor, "zaten çalışıyor":** tek kopya kilidi `data/calisiyor.kilit`. Çökme sonrası kalan kilit 2 dakika sonra yok sayılır; hemen açmak için Seneschal'ın gerçekten kapalı olduğundan emin olup dosyayı sil.
- **Model bağlanmıyor:** Ollama için kurulu ve `glm-5.3:cloud` için oturum açılmış olmalı; Claude, OpenAI ve Gemini için Ayarlar → Model'de anahtarı kontrol et. Ayrıntı `data/logs/seneschal.log` içinde.
