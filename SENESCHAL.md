# Seneschal

> Kimse varlığını bilmese de, sadece senin hissettiğin ikinci bir kişilik. Yaşayan bir sistem, bir sağ kol.

---

## 0. Seneschal bir tür, her biri kendi adını koyar

- **Seneschal ürünün (türün) adıdır**, tek tek asistanların adı değil. İleride ticari bir ürün olabilir: herkese aynı varsayılan sürüm gider, içinde kimseye özel bilgi yoktur.
- Her yeni Seneschal **doğar**. Kurulumda ilk düğme: **"Adın ne olmalı?"** Adını sahibi değil, **Seneschal kendisi koyar**: bir kez, kalıcı ve nedeniyle. ("Seneschal" kendi adı olamaz.)
- **Sahibi isterse adı kendisi koyabilir**: kurulumda "Adını kim koysun?" sorulur; varsayılan "Kendisi koysun". Sahibin koyduğu ad da aynı kurallara uyar (tek kelime, "Seneschal" değil, sahibin ya da tanıdığın adı değil). Adı kimin koyduğu kimliğinde durur ve kendini anlatırken bilir.
- **Sahibi isterse adı kendisi koyabilir**: kurulumda "Adını kim koysun?" sorulur; varsayılan "Kendisi koysun". Sahibin koyduğu ad da aynı kurallara uyar (tek kelime, "Seneschal" değil, sahibin ya da tanıdığının adı değil). Adı kimin koyduğu kimliğinde durur ve kendini anlatırken bilir.
- Ad **karakterden bağımsızdır**: Jarvis, Mark, Friday gibi kısa, insan adı gibi duran, "Hey ..." diye seslenmesi kolay bir ad. Karakterini anlatan bir kelime ya da benzetme değil (Kor, Gölge gibi değil). Ayırt edicidir: sahibinin çevresinde yaygın bir ad ya da tanıdığı birinin adı olmaz ("Hey ..." denince odada başkası dönmemeli). Kişilik addan değil davranıştan belli olur.
- Sahibini (adı dahil) tanışarak ve yaşayarak öğrenir. Kodda hiçbir sahip gömülü değildir;

## 1. Ne değildir

- **Özellik listesi değildir.** "PDF gelince kaydet", "sınavı hatırlat" gibi modüller yazılmaz. Bunlar örneklerdir, tasarımın kendisi değil.
- **Sorulunca cevap veren bir sohbet botu değildir** (ChatGPT, Claude sohbet uygulaması gibi).
- **OpenClaw çakması değildir.** Hazır bir ajan çatısına birkaç entegrasyon takmak değil.
- **Belirli bir amaca yönelik değildir.** Genel bir varlıktır; ne yapacağını durum belirler.

## 2. Ne'dir

İyi bir insan asistanı gibi: seni tanır, her şeyi görür, ne yapacağına **kendisi karar verir.** Kural yazılmaz, **muhakeme** vardır. Bugün bir PDF'i dosyalar; yarın kimsenin düşünmediği bir şeyi fark eder ("Bu mesaj önemli, sahibimi aramalıyım", "Sınav yaklaşıyor ve hiç çalışmadı").

Tarif:
- **Her şeyi yapan** çok gelişmiş bir sistem.
- **Hızlı.**
- **Ekosistem odaklı**, entegrasyonu kolay.
- **Sesli** çalışabilen.
- **Proaktif:** ders programını takip eder, WhatsApp'tan PDF gelince kaydeder, sınav yaklaşınca hatırlatır, acil bir şey olunca **telefonu arar**, sevgilisi acil bir şey yazarsa arayıp söyler.
- **Yaşayan:** sürekli açık, hafızası olan, kişiliği olan.
- **Görünmez:** kimse bilmez, sadece sahibi hisseder.

## 3. Mimari çekirdek: üç parça, gerisi kendiliğinden

### 3.1 Algı: her şey ona akar
Hayata giren her şey Seneschal'a da akar: bildirimler, dosyalar, mesajlar, takvim, e-posta, ekran, ses, konum… Kural tabanlı bir filtre yoktur. Algı kanalları eklenebilir "duyular"dır.

### 3.2 Zihin: sahibini tanıyan muhakeme
- Gelen her olayı "**bu sahibim için ne anlama geliyor?**" diye değerlendirir: ne yapılmalı, ne zaman, hangi kanaldan (sessiz not / bildirim / sesli söyleme / telefon araması)?
- **Dikkat katmanları:** Ucuz ve hızlı bir model her şeyi tarar, önemli olanı güçlü ve derin düşünen bir modele yollar. İnsan dikkati de böyle çalışır; maliyeti ve hızı da bu belirler.
- **Kalıcı hafıza ve öğrenme:** Sahibinin hayatı, insanları, alışkanlıkları ve tercihleri. Tepkilerinden öğrenir: neye kızdı, neye sevindi, neyi gereksiz buldu.
- **Kişilik:** Tutarlı bir karakter, bir "ikinci kişilik".

### 3.3 Yetenek: genel eller ve kendini genişletme
- Önceden tanımlı görevler yoktur; genel yetenekler vardır: dosya, komut, internet, takvim, mesaj, arama, ses.
- **Kendini genişletir:** Bir şeyi yapamıyorsa o yeteneği **kendisi yazar** (Claude Code'un kod yazabilmesi gibi). Yeni bir entegrasyon gerekiyorsa kendisi kurar.
- Entegrasyonlar mümkün olduğunca **MCP** (Model Context Protocol) üzerinden yapılır: hazır ekosistem, kolay ekleme.

## 4. Temel mimari kararları (ilk taslak; ayrı oturumda netleşecek)

- **Her zaman açık beyin:** Bilgisayar kapanınca ölmemeli. Çekirdek sürekli açık bir yerde yaşar: ucuz bir sunucu ya da evde mini PC. Bilgisayar ve telefon onun kolları ve kulaklarıdır.
- **Model:** Hız ve güç için Claude API. Basit ve hızlı işlere küçük model, derin işlere güçlü model. Yerel modeller (Ollama) sadece yedek; önceki denemelerde (Jarvis, Nova) yavaş ve yetersiz kaldılar.
- **Ulaşma kanalları:** Telegram botu (yazı, ses, dosya; resmi ve ücretsiz API), bilgisayarda sesli uyanma ("Hey Seneschal"), acil durumda gerçek telefon araması (Twilio vb.).
- **Güvenlik:** Geri alınamaz işlemler (silme, para, mesaj gönderme, sistem ayarı) onaysız yapılmaz.
- **Gizlilik:** Başkalarına ait veriler (örneğin sevgilisinin mesajları) hassastır; özenle ve gerekirse onların bilgisiyle ele alınır.

## 4.1 Eylem sınırları ve güven (TEMEL KURAL)

Proaktif bir sistemi değerli yapan, ne zaman **yapmayacağını** bilmesidir. Yanlış bir polis araması ya da birine gereksiz bir mesaj, sistemin bütün faydasını siler. sahibinin örnekleri:
- 1 saat haber alamayınca polisi araması.
- Sevgilisinin şakayla yazdığı "seni döverim eşek" mesajını tehdit sanıp birini araması.
- Gereksiz yere birine yazması.

İlkeler:
1. **Muhakeme ile yetki ayrıdır.** Fark etmek ve yorumlamak serbesttir. Dışarıya dokunan eylemler (başkasına yazmak, aramak, acil servis, para, paylaşım) muhakemeyle değil, **sahibinin önceden verdiği yetkiyle** yapılır.
2. **Eylem kademeleri:**
   - **Serbest:** Sadece sahibine dönük ve geri alınabilir işler: not almak, dosyalamak, sahibine bildirim göndermek.
   - **Sorarak:** Sahibi adına başkasına bir şey söylemek ya da yapmak. Önce sahibine sorar.
   - **Asla kendi kararıyla değil:** Acil servisler ve polis. Ancak sahibinin açıkça tasarladığı bir senaryo tetikleyebilir.
3. **Kademeli tırmanma, sıçrama yok.** "Haber yok" gibi durumlarda sıra şöyledir: sahibine yaz → sahibini ara → bekle → sahibinin seçtiği güvendiği kişiye haber ver. Zinciri, süreleri ve kişileri sahibi belirler ya da hiç kurmaz.
4. **İlişki bağlamı.** Kimin kimle nasıl konuştuğunu öğrenir: şakalaşma tarzını, hangi ifadelerin o ilişkide normal olduğunu. Aynı cümle farklı kişiden farklı anlama gelir.
5. **Emin değilse sorar.** Belirsizlik yüksek ya da sonuç ağırsa tek eylem sahibine sormaktır. Sormanın bedeli küçük, yanlış eylemin bedeli büyüktür.
6. **Gölge mod.** Başlangıçta hiçbir dışa dönük eylemi gerçekten yapmaz, "şunu yapardım" diye raporlar. Sahibinin "evet" ya da "saçmalama" tepkisinden öğrenir. Yetkiler güven geldikçe sahibi tarafından tek tek açılır.
7. **Görünürlük ve fren.** Her eylem kayda geçer. Tek bir "sus" komutuyla bütün dışa dönük eylemler durur. Dışarıya gönderilen mesajlarda sıklık sınırı vardır.
8. **Kapıdaki misafir.** Discord ya da Telegram'dan sahibinden başkası yazarsa kâhya gibi konuşur: kim olduğunu sorar, mesaj alır, sahibine iletir. Sahibinin bilgisini vermemesi modelin dikkatine bırakılmaz: misafir turunda önünde yalnız sahibinin verdiği seviyenin izin verdiği bilgi vardır (yabancı: hiçbir şey; tanıdık: müsait mi; yakın: bugünkü program). Herkes yabancı başlar; seviyeyi yalnız sahibi yükseltir. Misafir adına söz vermez, sahibinin adına bir şey yapmaz.

## 5. Bilinen sınırlar ve riskler

- **Algı izin ister.** WhatsApp'ın kişisel kullanım için resmi API'si yok. WhatsApp Web otomasyonu resmi değil, hesap engellenebilir. Başlangıç için güvenli yollar (indirme klasörünü izlemek, bildirimleri okumak) kullanılır; sistem zamanla yenilerini bulur.
- **Maliyet:** Her olayı güçlü modelle düşünmek pahalıdır. Dikkat katmanı şart.
- **Güven:** Proaktif bir sistem yanlış zamanda rahatsız ederse işe yaramaz. "Ne zaman sus, ne zaman ara" öğrenimi en kritik kısım.

## 6. Yol haritası (taslak)

1. **Çekirdek:** Olay akışı, dikkat katmanı, hafıza, kişilik, Telegram kanalı.
2. **İlk duyular:** Dosyalar/indirilenler, takvim, e-posta, bilgisayar bildirimleri.
3. **Ses:** Uyanma kelimesi, doğal Türkçe ses, telefon araması.
4. **Kendini genişletme:** Yeni yetenekleri (araç/entegrasyon) kendi yazıp güvenli biçimde ekleme.
5. **7/24:** Sunucuya taşıma, telefon ve bilgisayar istemcileri.

## 7. Başlarken gerekecekler

- Claude API anahtarı (console.anthropic.com; Pro aboneliğinden ayrı ücretlendirilir)
- Telegram bot token'ı (@BotFather → `/newbot`)
- Google hesabı izinleri (takvim, e-posta)
- İleride: Twilio (arama), sunucu ya da mini PC

---

*Durum (2026-10-15): Çekirdek v0 yazıldı (cekirdek-v0 dalı): olay akışı, dikkat katmanı, muhakeme, hafıza, yetki kapısı (gölge mod, sus, sıklık sınırı), dosya ve zaman duyuları, web arayüzü, Telegram kanalı. Ayrıntı: docs/MIMARI.md.*

*Durum (2026-11-22): 4.1'in kalan parçaları koda döküldü. Kademeli ulaşma zinciri ve "haber yok" kuruldu: Telegram, sesli, Twilio araması, seçilen kişi; polis/acil servis yok. Gölge ve bildirim tepkilerinden öğrenme (güven ve bildirim karneleri) eklendi. Yol haritasının 4. adımı başladı: onaylı beceriler ve MCP. Görünmezlik (sunum/paylaşımda içerik yok) ve Telegram'da sesli konuşma eklendi. Ayrıntı: CHANGELOG.md.*

*Durum (2026-11-22, akşam): Yol haritasının 3. adımı (ses) kuruldu: bas-konuş, "Hey <ad>" ile yerel uyanma, sesli sohbet. 3.2'deki kanal seçimi muhakemeye geçti: zihin neyi, ne zaman (odaklanmışsa molada) ve hangi yoldan (yazılı, bilgisayardan sesli, uzaktaysa telefona sesli) söyleyeceğine kendisi karar veriyor; dönüşte "sen yokken" özetini görüyor, "sus" tepkisinden öğreniyor. 4. adımda kendine MCP entegrasyonu kurabiliyor (onayla; uzak sunucu ve şifreli anahtar dahil). Ölçümler: docs/OLCUM.md. Ayrıntı: CHANGELOG.md.*
