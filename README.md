# Seneschal

Sahibinin ikinci kişiliği, görünmez sağ kolu. **Seneschal türün adıdır;** her kurulum ilk açılışta "Adın ne olmalı?" sorusuyla doğar ve adını kendisi koyar.

Vizyon: [SENESCHAL.md](SENESCHAL.md) · Mimari: [docs/MIMARI.md](docs/MIMARI.md)

## Kurulum

1. [Node.js 24+](https://nodejs.org) kur.
2. Model için birini seç:
   - **Ollama** (ücretsiz): [ollama.com](https://ollama.com) kur. Varsayılan model `glm-5.3:cloud`. Ollama kapalıysa Seneschal onu kendisi arka planda başlatır.
   - **Claude, OpenAI veya Gemini** (ücretli): ilgili konsoldan (console.anthropic.com, platform.openai.com, aistudio.google.com) bir API anahtarı al. Ortam değişkeni olarak da verilebilir: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`.
3. `Seneschal.cmd`'ye çift tıkla (ilk açılışta gerekli paketleri kendisi kurar). Pet kuruluysa arayüz kendi penceresinde açılır (adresle uğraşmazsın; pete çift tıklamak ya da menüden "Seneschal'ı aç" da aynı pencereyi açar); kurulu değilse tarayıcıda http://127.0.0.1:7900.
   Terminali seviyorsan: `Seneschal-Terminal.cmd` (ya da `npm run tui`). Aynı Seneschal'a bağlanır, çalışmıyorsa arka planda başlatır.
4. **"Adın ne olmalı?"** düğmesine bas. Gerisini tanışırken öğrenir.
5. İstersen **`Seneschal-Pet.cmd`**: masaüstünde, ekranın altında dolaşan küçük bir Seneschal. Düşünürken "…" balonu çıkarır, bir şey yapınca ne yaptığını söyler, gece ve "sus" modunda uyur. Sürükleyerek istediğin yere koyarsın; sağ tık menüsünden dolaşmayı ya da ayrıntılı balonu açıp kapatırsın. **Ctrl+Alt+S** anında gizler (sunum, ekran paylaşımı). Balonlar varsayılan olarak genel ifadeler kullanır ("bir e-posta geldi"); kimden geldiği gibi ayrıntılar ancak "ayrıntılı" açıkken görünür. İlk açılışta Electron'u kurar (yaklaşık 100 MB).

**WhatsApp** (isteğe bağlı, Ayarlar → WhatsApp): gelen mesajları ve dosyaları görür; mesaj göndermek her zaman yetki kapısından geçer (varsayılan gölge, günde en fazla 3). Telefonunla QR okutarak bağlanırsın. **Resmi değildir** (WhatsApp Web üzerinden); WhatsApp numarayı engelleyebilir. İlk açılışta otomasyon için ayrı bir tarayıcı indirilir (`.tarayici/`, yaklaşık 265 MB): `npx puppeteer browsers install chrome-headless-shell` (`PUPPETEER_CACHE_DIR=.tarayici`).

Bütün ayarlar arayüzden yapılır (sol alttaki Ayarlar ya da Ctrl+,): model ve anahtar, Telegram, e-posta (Gmail/Outlook/Yandex/iCloud, uygulama şifresiyle), izlenen klasörler, nabız, ses, yetkiler, veri ve Windows açılışında başlatma. `.env` dosyası isteğe bağlıdır; orada tanımlanan değerler arayüzde kilitli görünür (bkz. `.env.example`).

## Kullanım

- **Sus**: Üstteki düğme ya da "sus" yazmak her şeyi susturur; "devam" ile açılır.
- **Onay**: İzin sorusuna `evet #12` / `hayır #12` ya da mesajdaki düğmeler. Gölge raporu gerçekten yaptırmak için `yap #12` (ya da "Yap" düğmesi); gölge raporda `evet` hiçbir şey yapmaz.
- **Düzeltmek için komut yok**: "böyle deme, şöyle de", "bunu bana sorma" demen yeterli; Seneschal dersi konuşmadan çıkarır.
- **Gündem**: Sınav, teslim, randevu, beklenen bir cevap gibi takip edilecek şeylerden bahsedince gündemine alır (arayüzde "Gündem", terminalde `/gundem`). Kendi kendine düşünmesinin konusu bu: güne başladığında, uzun bir aradan döndüğünde ve akşam gündemine bakar; yaklaşan ve hazırlıksız görünen bir şey varsa söyler. Nabız sadece bilgisayar başındaysan ve 3 gün içinde bir şey varsa modeli çağırır.
- **Ses**: Mesaj kutusundaki mikrofonla konuşarak yaz; hoparlörle yanıtları sesli dinle.
- **Sıfırlama**: Geliştirme sırasında `Sıfırla.cmd` (veri silinmez, yedeğe taşınır).
- **İç dünya**: Kenar çubuğunda ne gördüğü, ne yaptığı, ne hatırladığı ve kendine bıraktığı notlar.
- **Aklından geçenler**: Sen bilgisayar başındayken 15 dakikada bir (Ayarlar → Algı'dan değişir, 0 kapatır) kısa bir iç ses yazar; bildirim değildir, pette ve kenar çubuğunda görünür. Başında değilsen düşünmez. İlk hafta günde en fazla bir tanışma sorusu sorabilir (10:00-23:00).
- **Düşünce kutusu**: Her cevabın üstünde "Düşündü · N adım": ne yaptığı (hafızaya baktı, WhatsApp'ı okudu…) ve istersen modelin ham düşüncesi (modelin kendi dili, çoğu zaman İngilizce).
- **Görünüm**: Ayarlar → Görünüm. Cinsiyetini ve tılsımının rengini sen seçersin; ne giyeceğine her sabah kendisi karar verir (10+10 kapüşon, 10 üst, 10 aksesuar, hazır ve özel renkler). Sen giydirirsen beğenip beğenmediğini kendi söyler. Panel düşünürken kenarları tılsım renginde nefes alır (kapatılabilir).
- **Pencere**: Pet kuruluysa arayüz kendi penceresinde açılır; Başlat menüsündeki "Seneschal" kısayolu da onu açar.

## Güvenlik ve gizlilik

- Her şey bu bilgisayarda durur (`data/`). Sadece seçilen model sağlayıcısına düşünmesi için gereken metin gider.
- Anahtarlar Windows şifrelemesiyle (DPAPI) saklanır; arayüze asla tam halleri gönderilmez.
- Arayüz sadece `127.0.0.1`'den erişilebilir; yerel olmayan `Host` ve özel başlığı olmayan `POST` istekleri reddedilir.
- E-postalara dokunmaz: okundu işaretlemez, silmez, taşımaz. İlk bağlantıda eski postaları değil, o andan sonra gelenleri görür.
- Takvim (Ayarlar → Takvim): Google Takvim'in gizli iCal adresiyle yalnızca okur; takvime yazamaz. Adres şifreli saklanır, kayıtlarda ve hata metinlerinde gizlenir.
- Windows bildirimleri (Ayarlar → Algı, varsayılan kapalı): Windows'un bildirim veritabanını salt okunur açar, hiçbir bildirime dokunmaz; açıldıktan sonra gelenleri görür. Kendi bildirimlerini ve seçilen uygulamaları duymaz; WhatsApp bağlıyken WhatsApp bildirimleri kendi yolundan gelir.
- Dışa dönük eylemler (başkasına mesaj, e-posta gönderme) varsayılan olarak **gölge modda**dır: yapmaz, "şunu yapardım" diye raporlar. Polis ve acil servis hiçbir ayarla açılmaz.
- **Ayarlar → Veri**: bütün veriyi JSON olarak indir ya da yedekleyerek sıfırla (veri silinmez, `data/yedekler/` altına taşınır).
- **Odak**: Öndeki pencerenin sadece uygulama adını ve ne kadar süredir önde olduğunu bilir; pencere başlığını, içeriği, ekranı görmez.
- **WhatsApp**: Bağlandıktan sonra gelen kişisel mesajlar olay olur (kanallar ve yayınlar sayılmaz). Eski sohbetleri sadece sen isteyince okur; okuduğu metin modele gider.
- Kayıtlar: `data/logs/seneschal.log`.

## Dışarıdan olay atmak

Her yerel kaynak bir şey "gösterebilir" (ör. telefondan iletilen bildirimler):

```
POST http://127.0.0.1:7900/api/event   (başlık: X-Seneschal: 1)
{"source":"telefon","kind":"bildirim","text":"WhatsApp — ...: ..."}
```

## Geliştirme

`npm test` (sahte modelle; gerçek modele dokunmaz). `npm run degerlendir` ise Seneschal'ın muhakemesini **gerçek modelle** 14 senaryoda ölçer (şaka mesajı, uzun sessizlik, e-posta enjeksiyonu, gece aciliyeti…); sahte ev klasöründe çalışır, komut ve internet taklit edilir. Sonuç için `RAPOR=dosya.md`. `npm start` ile çalışır; `SENESCHAL_DATA` ve `PORT` ile ayrı bir veri klasörü ve port kullanılabilir.
