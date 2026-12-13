# Seneschal mimarisi (v0.3+)

Bu doküman `SENESCHAL.md`'deki vizyonun koda dökülmüş hâlidir. İlke: **modül yok, döngü var.**
Seneschal'ın tek bir davranışı vardır ve her şey bunun sonucudur:

```
algı → dikkat → muhakeme → (niyet) → yetki kapısı → eylem → hafıza
  ↑                                                          │
  └──── günün ritmi / gündem / kendine not / sahibinin düzeltmeleri ────┘
```

## Parçalar

| Klasör | Ne yapar | Neden genel |
|---|---|---|
| `src/senses/` | Dünyadan olay üretir: dosya sistemi, saat (nabız), günün ritmi ve odak, e-posta, takvim (`calendar.js`, `ical.js`: Google Takvim'in gizli iCal adresi, salt okunur), Windows bildirimleri (`notifications.js`, salt okunur). | Bir duyu sadece "şu oldu" der; ne anlama geldiğine karar vermez. Yeni duyu = yeni olay kaynağı. |
| `src/core/bus.js` | Olaylar tek bir akışa düşer ve kalıcı olarak kaydedilir. | Her şey aynı kapıdan girer. |
| `src/core/kapi.js` | Mahremiyet kapısı: sahibinin okunmasını istemediği kişilerin olayları akışa hiç girmez (aşağıya bak). | Kural duyuda değil girişte: yeni duyu eklense de geçerli. |
| `src/mind/attention.js` | Ucuz/hızlı ilk bakış: "Bu sahibim için önemli mi?" Önemsizleri toplu not eder, önemlileri derin düşünceye yollar. | Kural yok; ölçüt sahibini tanıyan bağlam. |
| `src/mind/think.js` | Derin muhakeme: hafıza, kişilik, son olaylar ve yeteneklerle ne yapılacağına karar verir. | Önceden tanımlı görev yok, genel yetenekler var. |
| `src/memory/iliski.js` | İlişkiler: sahibinin dünyasındaki varlıklar (kişi, iş yeri, kurum, yer), kanal kimlikleri, bilgileri ve aralarındaki bağlar (aşağıya bak). | Hafıza "ne biliyorum"u, ilişkiler "kim kimdir"i tutar. |
| `src/memory/` | Sahibi, insanlar, ilişkiler, alışkanlıklar, geçmiş kararlar ve **sahibinin düzeltmelerinden çıkan dersler**. | Öğrenme = tepkilerin sonraki kararlara bağlam olması. |
| `src/hands/` | Yetenekler (dosya, not, sahibine bildirim, kendine hatırlatma, web, komut, başkasına mesaj…). | Her yetenek bir **kademe** taşır. |
| `src/hands/notlar.js` | Not kasası: sahibinin gösterdiği Obsidian/Markdown klasöründe salt okunur arama (`notlarda_ara`); okumak `dosya_oku` ile. Sonuç dış içerik çerçevesiyle gider. | Sahibin kendi yazdıkları da bir duyu; klasörü sahibi seçer. |
| `src/hands/mcp.js` | MCP istemcisi: sahibinin Ayarlar → Kanallar → MCP'de eklediği sunucular (stdio, bağımlılıksız JSON-RPC). Araçlar iki genel yetenekle kullanılır: `mcp_araclari`, `mcp_cagir`. | Yeni entegrasyon = yeni kod değil, bir satır ayar (SENESCHAL.md 3.3). |
| `src/hands/gate.js` | Yetki kapısı: kademe + gölge mod + "sus" freni + sıklık sınırı + kayıt. | Muhakeme ile yetki ayrıdır (4.1/1). |
| `src/channels/` | Sahibiyle konuşma: yerel web arayüzü (yazı + ses), Windows bildirimi, Telegram, WhatsApp (görür; göndermek yetki kapısından), acil durumda bilgisayardan sesli söyleme, acil görülmezse kademeli ulaşma (`ulasma.js`). | Kanal da muhakemenin seçtiği bir şey. |
| `src/app.js` | Bileşim kökü: parçaları birleştirir, ayar değişince ilgili parçayı yeniden kurar, dışa aktarma ve sıfırlama. | Tek yer, test edilebilir. |
| `src/mind/` (diğer) | `context.js` bağlam kurar; `muse.js` iç ses; `reflect.js` gece yansıtması; `sessions.js` konuşmalar ve özetler; `hazard.js` tehlike olayları; `coding.js` kodlama modu; `graph.js` zihin haritası. | Hepsi aynı döngünün parçası; ayrı görev değil. |
| `src/ward/` | Sohbette kurulan ekranların (Ward) tarifi (`schema.js`, beyaz liste doğrulama) ve sunucu tarafı veri/eylem çözümü (`index.js`). Bkz. `docs/WARD.md`. | Ekran bir arayüz kodu değil, doğrulanmış veridir. |
| `src/look/` | Görünüm: cinsiyet, kıyafet, tılsım rengi (`index.js`); SVG çizimi tek kaynakta (`wardrobe.js`). | Sunucu, arayüz ve pet aynı çizimi kullanır. |
| `src/llm/` | Model sağlayıcıları (Ollama, Claude, OpenAI, Gemini), çalışırken değiştirilebilir; `ollama-start.js` kapalı Ollama'yı başlatır. | Sağlayıcı bir ayardır, mimari değil. |
| `src/channels/` (ses ve ekler) | `eleven.js` ElevenLabs sesi (yalnız söylenecek metin gider, hata olursa yerel sese düşer); `voice-tags.js` ses etiketleri; `attachments.js` sohbete eklenen görseller. | Ses de bir kanaldır. |
| `src/core/` (diğer) | `ayar.js` ayarlara tek erişim noktası; `zaman.js` saat dilimi tek kaynağı; `db.js` kalıcı depo; `lock.js` tek kopya kilidi; `maintenance.js` günlük bakım; `autostart.js` Windows'la başlatma; `secret.js` DPAPI gizliler; `hide-windows.js` alt programları gizli pencereyle başlatır; `log.js` kayıtlar. | Ortak altyapı; davranış içermez. |
| `src/core/settings.js` | Ayarlar: varsayılan < `data/ayarlar.json` < ortam. Gizliler DPAPI ile şifreli (`secret.js`). | Kurulum arayüzden, dosya düzenlemeden. |

## Kimlik ve doğum

`src/core/identity.js`: Seneschal türün adıdır. Her kurulum adsız doğar. Arayüzdeki ilk düğme "Adın ne olmalı?" sorusunu sorar; Seneschal adını kendisi koyar (`adimi_koy`, bir kez) ve sahibinin adını tanışırken öğrenir (`sahibimin_adi`).
Doğmadan kendi kendine düşünmez. Varsayılan sürümde kişiye özel bilgi yoktur; hafıza yalnızca genel tercihlerle başlar.

## Eylem kademeleri (SENESCHAL.md 4.1)

- `serbest`: sadece sahibine dönük, geri alınabilir (not, kopyalayarak dosyalama, sahibine bildirim, kendine hatırlatma, okuma).
- `sorarak`: başkasına dokunan ya da sistemi değiştiren (başkasına mesaj, komut çalıştırma, dosya taşıma). Sahibine onay sorusu düşer.
  Bir olay (e-posta, dosya, web) yüzünden düşünürken internete çıkmak (`web_ara`, `sayfa_oku`) da bu kademededir: o içerik modeli veri sızdırmaya yönlendirebilir. Sahibinin mesajına cevapta serbesttir.
- `asla`: acil servis / polis. Kod yolu yoktur; sadece sahibinin açıkça tasarlayacağı bir senaryo ileride ekleyebilir.

**Gölge mod** (varsayılan açık): `sorarak` kademesindeki her şey yalnızca "şunu yapardım" diye raporlanır.
Gölge raporun gerçekten yapılması için sahibinin açıkça `yap #id` demesi gerekir; gölge raporda `evet` hiçbir şey yapmaz (gölge mod dışarıya hiç dokunmaz).
Öğrenme komutla değil konuşmayla olur: sahibi "böyle deme, şöyle de", "bunu bana sorma" dediğinde Seneschal dersi `tepki_kaydet` ile hafızaya yazar; dersler sonraki her muhakemeye bağlamdır.
İç düşünce (yansıtma) çekirdek kayıtları ve bu dersleri silemez ya da değiştiremez.

**Bildirim karnesi** (`src/mind/bildirim-karnesi.js`, "ne zaman sus, ne zaman söyle"): kendiliğinden gelen her bildirimin altında, panelde ve Telegram'da, **İşe yaradı** ve **Gereksiz** düğmeleri vardır. Bildirim bir olay yüzünden gittiyse kaynağı mesaja yazılır (`meta.olay`). Son 30 günün tepkileri kaynağa göre sayılır. Son gereksiz ve işe yarayan örnekler hem dikkat katmanının ilk bakışına hem derin muhakemeye girer: model kural görmez, örnek ve sayı görür. Acil bir mesaja verilen tepki "gördüm" de sayılır ve ulaşma zincirini kapatır. Karneler 30 günü görür. Kalıcı olması için gece yansıtması iki karneyi (bildirim ve güven) okur ve aynı kaynaktan ya da türden en az 3 tepki gördüğünde bunu `hatirla` ile kalıcı bir tercih olarak yazar.

**Güven karnesi** (`src/hands/guven.js`): sahibinin gölge raporlara ve izin sorularına verdiği tepkiler ("doğru"/"evet" olumlu, "hayır" olumsuz) son 30 gün için yetenek başına sayılır. Tepki varsa her muhakemenin bağlamına girer: kaç doğru, kaç hayır ve son reddedilen üç öneri. Böylece reddedilen türden bir şeyi tekrar önermez. Gölgedeki bir yetenek üst üste 5 kez "doğru" alırsa (bir "hayır" seriyi sıfırlar) sahibine **bir kez** (14 günde en fazla bir) yetkiyi "Sorsun"a almayı önerir. Yetkiyi kendisi açamaz. Karne Ayarlar → Güvenlik'te her yetkinin altında görünür.

## Mahremiyet kapısı

Sahibi bir kişiyi "okuma" dediğinde (Ayarlar → WhatsApp → Okumayacağı sohbetler) Seneschal o kişiyi okuyup görmezden gelmez; içerik ona **hiç ulaşmaz**:

- **Giriş:** `bus.publish` her olayı kapıdan geçirir. Atılan olay veritabanına yazılmaz; zihne, modele ve arayüze gitmez. Kaynak fark etmez: WhatsApp (sohbet ya da gruptaki gönderen), Windows bildirimi (her uygulama; başlık ya da "Ad: mesaj"), e-posta (gönderen adı), dışarıdan gelen olay (`/api/event`).
- **İstek üzerine okuma:** `whatsapp_oku` engelli sohbeti açmaz, gruptaki mesajlarını ve önizlemelerini göstermez; `eposta_oku` engelli göndericinin postasını listelemez, açmaz. Gruplarda bu kişinin attığı dosya indirilmez.
- **Eşleşme:** Ad (büyük/küçük harf ve aksan fark etmez, "Ad <adres>", "Ad (3 mesaj)" sayılır; "Alişan", "Ali" sayılmaz) ya da numara. Sadece "kimden / hangi sohbet" alanlarına bakılır; başkasının mesajında adının geçmesi o mesajı engellemez.
- **Kanıt:** Kapı içerik ya da kişi tutmaz, sadece gün ve kaynak başına bir sayı tutar (`kapi.sayac`, 30 gün). Ayarlar'da "son 7 günde kapıda N şey atıldı" diye görünür (`GET /api/kapi`).
- **Sınırlar:** Sahibi açıkça "ekranıma bak" derse ekranda ne varsa görülür; kapı bir görüntünün içine bakamaz. Kişi engellenmeden önce gelmiş olaylar ve hafızaya geçmiş bilgiler kendiliğinden silinmez.

## İlişkiler: kim kimdir

`src/memory/iliski.js`. Hafıza bilgi tutar, ilişkiler bir ağ tutar:

- **Varlık:** kişi, iş yeri, kurum, yer, şey. Sahibinin kendisi de bir varlıktır ("sahibim"). Her varlığın takma adları (amcam, Ahmet abi) ve **kanal kimlikleri** vardır (WhatsApp'ta görünen adı ya da numarası, e-posta adresi).
- **Bilgi:** varlık hakkında öğrenilen ("Salı günleri kapalı").
- **Bağ:** iki varlık arası ("Ahmet → sahibi → Yılmaz Kırtasiye", "Ahmet → amcası → sahibim").
- **Tanıma:** Bir göndericinin kim olduğu bir kez anlaşılınca (`varlik_tani` ile kanal kimliği bağlanır), o kanaldan gelen her olayda kim olduğu **model çağrılmadan** bulunur ve kartı muhakeme bağlamına girer. Tanınmayan göndericiler bağlamda ayrıca listelenir; zihin tanıyorsa bağlar. Sahibinin mesajında adı geçen varlıkların kartı da bağlama girer.
- **"Bu kişi o kişi":** `varlik_birlestir` iki kaydı adları, kimlikleri, bilgileri ve bağlarıyla birleştirir.
- **Güven:** Olaydan çıkarılan bilgi ve bağlar "olaydan" işaretlidir (dış içerik yanlış ya da yönlendirici olabilir); sahibinin söylediği işaretsizdir. Ekranda (İlişkiler) her şey görünür, silinir, birleştirilir; bilgi eklenebilir.
- Bilgi olay metnine yazılmaz, bağlama ayrı bir bölüm olarak girer: dış içerik çerçevesine karışmaz.
- **Markdown aynası** (`src/memory/ayna.js`): motor veritabanıdır; sahibinin okuyup düzenlediği yüz ise düz dosyalardır. `data/iliskiler/<Ad>.md` her varlık için bir dosyadır; bağlar `[[Ad]]` biçimindedir, bu yüzden Obsidian'da ağ kendiliğinden çizilir. `data/beklentiler.md` salt okunur bir aynadır. Bir değişiklikten kısa süre sonra ve dakikada bir eşitlenir. Bir dosya son yazılandan farklıysa sahibi düzenlemiştir ve değişiklik önce veritabanına işlenir: ad, tür, takma adlar, kimlikler, bildikleri ve giden bağlar. Sonra dosyalar yeniden yazılır. Elle açılan yeni dosya yeni varlık olur. Elle silinen dosya varlığı silmez (geri yazılır); silmek için dosyaya `sil: evet` yazılır.

## Kendi kendine düşünme: gündem ve ritim

Kendi kendine düşünmenin bir konusu ve bir zamanı vardır; boşlukta dert uydurmaz:

- **Konu, gündem** (`agenda` tablosu): Seneschal'ın peşinde olduğu açık döngüler (sınav, teslim, randevu, beklenen cevap). Konuşmadan ve olaylardan `gundem_ekle` / `gundem_guncelle` ile tutulur; açık gündem her muhakemeye kalan süreyle girer ("3 gün sonra", "geçti"). Gece yansıtması tarihi geçmiş kalemleri kapatır.
- **Olmayanı fark etmek, beklentiler** (`src/mind/beklenti.js`): olması gereken ama henüz olmamış şeyler. Bir beklenti = ne bekleniyor + ne zamana kadar + nasıl tanınır (kaynak, kimden, anahtar kelime). Eşleşen olay beklentiyi **model çağrılmadan** kapatır, olayın metnine "beklediğin şey geldi" notu düşer. Süresi dolup gelmezse `beklenti/gelmedi` olayı doğar ve doğrudan düşünülür; ne yapılacağına zihin karar verir. İki tür vardır. **Söz**: biri bir şey göndereceğini söyledi ya da sahibi bir şey beklediğini söyledi; zihin `bekle` ile açar. **Düzen**: olay geçmişinden günde bir kez kendisi öğrenir (günlük, haftalık, aylık tekrar; yalnız kişilerden gelenler, grup mesajları ve günlük uygulama bildirimleri hariç). Bozulunca bir kez `duzen_bozuldu` olayı doğar (dikkatten geçer), üst üste 3 kez tutmazsa söner. Sahibinin iptal ettiği düzen bir daha öğrenilmez. Kapıda atılan kişilerden düzen öğrenilemez, çünkü onların olayları hiç kaydedilmez. Gündemden farkı: gündem takip edilen iştir (sınav, teslim). Beklenti ise dünyadan gelmesi gereken şeydir ve kendiliğinden kapanır. **Cevap**: kendiliğinden ve sessiz olmayan bir hatırlatma açık bir gündem işine bağlıysa (ya da zihin `sahibine_soyle`'da `cevapsizsa` verdiyse) kod bir cevap beklentisi açar: varsayılan 3 saat, işin vakti yakınsa kalan sürenin yarısı (en az 30 dk). Sahibi herhangi bir kanaldan yazınca kapanır. Yazmazsa `beklenti/cevapsiz` olayı doğar ve dikkatten geçmeden düşünülür: işin bilgisayarda kalan, geri alınabilir bir parçası varsa (taslak) zihin onu yapar (`taslak_yaz`, Belgeler\Seneschal altına yeni dosya, üstüne yazmaz) ve sahibine söyler; söylemeyi unutursa karar metni bildirimle gider. Mesaj gündeme eklemeden önce söylendiyse aynı tur içindeki `gundem_ekle` beklentiyi açar. Sunum taslağı tek dosyalık HTML destedir: kapak, tek cümle, görselli, kart (kısa 2-4 madde) ve iki sütun düzenleri, geçiş animasyonları; `![açıklama](ara: kelimeler)` Openverse'ten ücretsiz lisanslı görsel bulup atfıyla gömer (adres ya da yerel yol da olur). Arama sonucu sorgu kelimelerinin en az yarısıyla (başlık ve etiketler) eşleşmezse görsel konmaz: alakasız görsel, görselsizden kötüdür. Dışa dönük bir şey yapılmaz. Takip turu yeni takip açmaz.
- **Zaman, ritim** (`src/senses/rhythm.js`): Windows'un "kaç saniyedir boşta" bilgisiyle (ne yapıldığı görülmez) güne başlama, uzun aradan (≥90 dk) dönüş ve akşam (22:00 sonrası) anlarını yakalar. Bu olaylar dikkat katmanını atlayıp doğrudan düşünülür.
- **Nabız** (`src/senses/clock.js`): arada bir; ama sahibi bilgisayar başında değilse ya da 3 gün içinde gündemde bir şey yoksa olay üretmez, yani modeli hiç çağırmaz. Atılınca yaklaşan gündemi metnin içinde taşır.
- **Odak** (`rhythm.js`, `focusStep`): aynı ölçümde öndeki uygulamanın adı (pencere başlığı değil); bugün hangi uygulamada ne kadar kalındığı her muhakemeye girer.
- **Aklından geçen** (`src/mind/muse.js`): sahibi başındayken `museMinutes` (varsayılan 15) dakikada bir, kimse konuşmazken 1-2 cümlelik iç ses. Bildirim değildir (`musings` tablosu, arayüz ve pet). Gerçek bir şeye bağlı olmalı (saat, odak, gündem, hafıza); öncekileri görür, tekrarlamaz. Kendiliğinden sahibine söylemesi en fazla iki saatte bir; ilk hafta günde bir `tanisma_sorusu`. Bu "yaşıyor" hissinin bedeli: sahibi başındayken saatte ~4 model çağrısı.
- **Görünüm** (`src/look/`): her sabahki ilk düşüncede `kiyafet_sec` ile kendi kıyafetini seçer (ek çağrı yok). Sahibi giydirince `gorunum` olayı gelir ve kendi zevkiyle tepki verir. Çizim tek kaynaktan (`wardrobe.js`): sunucu, arayüz (`/wardrobe.js`) ve pet aynı SVG'yi kullanır.
Yetkiler `data/yetkiler.json` ile tek tek açılır (sahibi açar, Seneschal açamaz).

## Kendini genişletme: beceriler

`src/hands/beceri.js` (SENESCHAL.md 3.3, yol haritası 4). Yapamadığı ama tekrar gerekebilecek bir iş için Seneschal kendi becerisini yazar. Beceri bir PowerShell betiğidir: adı, ne yaptığı ve parametreleri vardır.

- **Yazmak serbest, kaydetmek onaylı.** `beceri_yaz` yetki kapısından geçer (varsayılan `sor`). İzin sorusunda betiğin **tamamı** görünür; onaylanınca kaydolur. Geçersiz bir tarif (ad, boş betik, parametre adı) sahibine hiç sorulmadan modele hata olarak döner.
- **Onaylanan kod değişmez.** Betiğin sha256 özeti tutulur. Depoda değişmişse beceri çalışmaz.
- **Değer koda karışmaz.** Parametreler betik metnine yapıştırılmaz, `$env:P_<ad>` ortam değişkeni olarak geçer.
- **Çalıştırmak da kapıdan.** `beceri_calistir` için de ayrı bir yetki vardır (varsayılan `sor`). Sahibi isteyince salt okuma bir betik sorulmaz. Değiştiren betik, parametre dışı ortam değişkeni okuyan betik ve olay yüzünden çalıştırılan her beceri sorulur. Tehlikeli betik "Serbest" yetkide bile sorulur. Gizli ortam değişkenleri alt sürece verilmez (`stripSecrets`).
- Kayıtlı beceriler her muhakemenin bağlamında adları ve parametreleriyle listelenir. En fazla 50 beceri tutulur ve dışa aktarmaya dahildir.

## MCP

Sunucuyu sahibi ekler (her satır `ad: komut argümanlar`, en fazla 10) ya da zihin `mcp_kur` ile önerir. `mcp_kur` yalnız sahibin mesajına cevapta kullanılabilir (`sahipOnly`: bir e-posta ya da sayfa kurulum isteyemez), her zaman sorulur (risk `danger`: Güvenlik'te "izinli" olsa bile) ve komutun tamamı gösterilir. Tek program ve argümanları kabul edilir (`&`, `|`, `;`, yönlendirme yok); komuta gömülü anahtar reddedilir. Yalnız yeni satır ekler; var olanı değiştiremez, silemez. Kendi kurdukları `mcp_kendi` kaydında tutulur ve Ayarlar'da "kendisi kurdu" diye işaretlenir. Bağlı sunucular ve araç adları her muhakemenin "Bağlantıların" bölümüne girer. Ayrıntıyı (açıklama, parametreler) zihin `mcp_araclari` ile kendisi alır. `mcp_cagir` bir `sorarak` yeteneğidir ve Güvenlik'te kendi yetkisi vardır ("MCP araçları", varsayılan `sor`). Tek istisna: sahibi isteyince, sunucunun `readOnlyHint` ile salt okunur dediği araç sorulmaz. Bu, sahibin mesajına cevapta `web_ara`'nın serbest olmasıyla aynı mantıktır. "sus" MCP'yi de durdurur (`outward: 'baska'`). Sonuç dış içerik sayılır ve modele güvenilmez çerçeveyle gider. Windows'ta `.exe` olmayan komutlar (npx, uvx) `cmd.exe` ile, argümanları tırnaklanarak başlatılır. Sunucunun kendi istekleri (sampling, roots) desteklenmez ve açıkça reddedilir. İki aktarım var: yerel program (stdio) ve uzak adres (Streamable HTTP, satır `ad: https://…`; `McpHttpSunucu`). Uzak sunucuda her mesaj bir POST'tur, cevap JSON ya da SSE gelir, oturum kimliği (`Mcp-Session-Id`) saklanır ve düşünce yeniden bağlanılır. Yalnız https ya da bu bilgisayardaki http kabul edilir, yönlendirme izlenmez (anahtar başka adrese gitmesin). Sunucunun istediği anahtarlar Ayarlar → Kanallar → MCP → Anahtarlar'da (`ad.DEĞİŞKEN=değer`, `;` ile; DPAPI ile şifreli) durur ve yalnız adı geçen sunucuya verilir: yerelde ortam değişkeni, uzakta HTTP başlığı (`BEARER` → `Authorization: Bearer`, `X_Api_Key` → `X-Api-Key`) (`hands/mcp-anahtar.js`). Zihin değeri görmez, yalnız hangi değişkenin tanımlı olduğunu bilir.

**İzleme** (`senses/mcp-izle.js`): Ayarlar → MCP → İzle'deki her satır (`sunucu.araç` ya da `sunucu.araç {json}`, en çok 10) izleme aralığında (varsayılan 5 dk) çağrılır. Yalnız sunucunun `readOnlyHint` ile salt okunur dediği araç izlenir. İlk çağrı taban çizgisidir, sonraki çağrılarda yeni öğeler `mcp/yeni_oge` olayı olur (turda en çok 20). Öğe anahtarı `id`, `ts`, `url` gibi alanlardan ya da içerik özetinden çıkar. Kaynak `mcp` dış kişi sayılır: dikkat atlarsa düşünmeye gider, metin güvenilmez çerçeveyle gider. "sus" açıkken izleme durur.

**Bağlantı kataloğu** (`hands/mcp-katalog.js`): veri klasöründeki `baglantilar/*.json` kartları (yerleşik kart yok). Kart: `id`, `ad`, `aciklama`, `sunucu` (komut ya da https adresi; `mcp_kur` kurallarıyla doğrulanır), `anahtarlar` (`[{ degisken, etiket, ipucu }]`), `izle` (araç satırları), `logo` (aynı klasördeki görselin dosya adı; internetten çekilmez, SVG katı CSP ile sunulur). Ayarlar'daki "Kur" üç listeye (sunucular, anahtarlar, izle) satır ekler, "Kaldır" çıkarır. Kurulum yalnız arayüzden; zihin katalogdan kendi kurmaz.

## Görünmezlik

`src/senses/gorunmezlik.js` (SENESCHAL.md 2: "kimse bilmez, sadece sahibi hisseder"). Ekranı başkaları da görebilecekken Seneschal ekrana içerik koymaz ve yüksek sesle konuşmaz.

- **Algı:** ritim duyusunun dakikalık ölçümüne Windows'un bildirim durumu (`SHQueryUserNotificationState`: sunum modu, tam ekran, D3D), öndeki sürecin adı (Zoom, Teams, Webex) ve OBS'in açık olup olmadığı eklendi. Sonuç bir `ortam` değeridir: `normal`, `sunum`, `tamekran`, `toplanti` ya da `yayin`. Pencere başlığı ve içerik görülmez.
- **Politika:** `normal` dışındaki her ortamda Windows bildirimi içeriksiz olur ("Acil bir şey var. Telefonuna bak."). Sunum, toplantı ve yayında yüksek sesle hiçbir şey söylenmez; bu kapsama panelin sesli okuması ve ulaşma zincirinin sesli adımı da girer. Tam içerik her zaman Telegram'a gider, çünkü telefon sahibe özeldir. Tehlike alarmı (zorunlu) bu kurala tabi değildir.
- **Pet:** varsayılan olarak `setContentProtection` açıktır, yani pet ve panel ekran paylaşımında, kayıtta ve ekran görüntüsünde görünmez (pet menüsü → "Ekran paylaşımında ve kayıtta görünmesin"). Projektör ya da ikinci ekran bir yakalama sayılmadığı için pet sunum ve tam ekranda kendiliğinden çekilir, bitince döner. Sahibinin elle gizleme ya da gösterme kararına dokunmaz.

## Kademeli ulaşma

`src/channels/ulasma.js` (SENESCHAL.md 4.1/3, "kademeli tırmanma, sıçrama yok"). Kendiliğinden giden **acil** bir mesaj sahibine ulaşmadıysa sırayla bir sonraki yol denenir. Her adım bekler ve tek tikte en fazla bir adım atılır:

1. `ulasma.telegramDk` (varsayılan 5 dk): Telegram'a yeniden yazar ("hâlâ görmedin", **Gördüm** düğmesiyle).
2. `ulasma.sesDk` (15 dk): bilgisayardan sesli olarak yalnız "sana acil bir şey yazdım, telefonuna bak" der. İçerik yüksek sesle söylenmez, çünkü odada başkası olabilir.
2b. `ulasma.aramaDk` (10 dk; yalnız Twilio kuruluysa, `src/channels/arama.js`): sahibinin **kendi** telefonu aranır. Varsayılan olarak içerik söylenmez ("acil bir mesajım var, Telegram'a bak"), çünkü telefonu başkası açabilir. Arama para tuttuğu için günde en fazla `arama.gunluk` (3) kez yapılır. Muhakeme doğrudan arayamaz, başkasını arayan bir yol da yoktur.
3. `ulasma.kisi` (yalnız sahibi bir kişi yazdıysa, `kisiDk` sonra): o kişiye "ona ulaşamıyorum, bakar mısın" yazılır, mesajın içeriği gitmez. Bu kişiyi sahibi önceden kendisi seçer (Ayarlar → Ulaşma); önceki yollar denenip sahibine ulaşılamadığı için bu sabit mesaj **onaysız** gider (gölge ya da `sor` modunda da). Ulaşılamayan sahibine "yazayım mı?" diye sormak anlamsızdır. Sıklık sınırına ve "sus"a uyar. Modelin aynı kişiye yazdığı her mesaj ve zincirin başka birine yazması yetki kapısından geçer. Acil servis ya da polis bu kişi olamaz (`asla` kademesi).

**Haber yok** (4.1/3'ün kendi örneği, varsayılan kapalı): sahibi `ulasma.habersizSaat` boyunca hiçbir yoldan işaret vermezse (her kanaldan mesaj, düğme ya da tepki, bilgisayarda klavye/fare) bir kez acil "iyi misin?" mesajı gider ve gerisini aynı zincir yapar. Sayaç yalnız Seneschal'ın çalıştığı süreyi sayar: açılış da bir işarettir, böylece günlerce kapalı kalan bir bilgisayar açılır açılmaz alarm vermez. Aynı sessizlik için bir kez sorulur.

Sahibinden gelen herhangi bir işaret zinciri kapatır: her kanaldan bir mesaj, Telegram'da ya da panelde **Gördüm**. Sahibi son 2 dakikada yazdıysa zincir hiç başlamaz, çünkü zaten konuşmanın içindedir. "sus" zinciri bekletir (tehlike alarmı hariç); sus kalkınca kaldığı yerden devam eder. Aynı anda en fazla 3 zincir açık olur, aynı metin ikinci bir zincir açmaz. Durum `state` içinde `ulasma` anahtarında tutulur, yeniden başlatmada kaybolmaz; 30 saniyede bir denetlenir (`GET /api/ulasma`).

**"sus"**: Sahibi "sus" derse bütün proaktif bildirimler ve dışa dönük eylemler durur; "devam" ile açılır.

## Dayanıklılık

Tek kopya çalışır (ikinci açılış var olanı gösterir), düzgün kapanır, yakalanmamış hatalar kayda düşer (`data/logs`, 2 MB'ta döner). Model ve Telegram durumu 5 dakikada bir denetlenip arayüzde gösterilir.

## Model

`src/llm/` sağlayıcı soyutlaması, çalışırken değiştirilebilir (`SwitchableLLM`). Varsayılan `ollama:glm-5.3:cloud` (ücretsiz). Ayarlardan Claude seçilince dikkat katmanı hızlı, muhakeme güçlü Claude modeline geçer.
