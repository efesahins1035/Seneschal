# Seneschal

> Kimse varlığını bilmese de, sadece senin hissettiğin ikinci bir kişilik. Yaşayan bir sistem, bir sağ kol.

Efe ile birlikte üzerinde çalıştığımız **nihai hedef.** Diğer projeler (Tulpar, Efsane Koç, Sofram…) bu yolda öğrenme adımlarıdır.

---

## 1. Ne değildir

- **Özellik listesi değildir.** "PDF gelince kaydet", "sınavı hatırlat" gibi modüller yazılmaz. Bunlar Efe'nin verdiği örneklerdir, tasarımın kendisi değil.
- **Sorulunca cevap veren bir sohbet botu değildir** (ChatGPT, Claude sohbet uygulaması gibi).
- **OpenClaw çakması değildir.** Hazır bir ajan çatısına birkaç entegrasyon takmak değil.
- **Belirli bir amaca yönelik değildir.** Genel bir varlıktır; ne yapacağını durum belirler.

## 2. Ne'dir

İyi bir insan asistanı gibi: seni tanır, her şeyi görür, ne yapacağına **kendisi karar verir.** Kural yazılmaz, **muhakeme** vardır. Bugün bir PDF'i dosyalar; yarın kimsenin düşünmediği bir şeyi fark eder ("Bu mesaj önemli, Efe'yi aramalıyım", "Sınav yaklaşıyor ve hiç çalışmadı").

Efe'nin tarifi (kendi sözleriyle özetlenmiş):
- **Her şeyi yapan** çok gelişmiş bir sistem.
- **Hızlı.**
- **Ekosistem odaklı**, entegrasyonu kolay.
- **Sesli** çalışabilen.
- **Proaktif:** ders programını takip eder, WhatsApp'tan PDF gelince kaydeder, sınav yaklaşınca hatırlatır, acil bir şey olunca **telefonu arar**, sevgilisi acil bir şey yazarsa arayıp söyler.
- **Yaşayan:** sürekli açık, hafızası olan, kişiliği olan.
- **Görünmez:** kimse bilmez, sadece Efe hisseder.

## 3. Mimari çekirdek: üç parça, gerisi kendiliğinden

### 3.1 Algı: her şey ona akar
Hayata giren her şey Seneschal'a da akar: bildirimler, dosyalar, mesajlar, takvim, e-posta, ekran, ses, konum… Kural tabanlı bir filtre yoktur. Algı kanalları eklenebilir "duyular"dır.

### 3.2 Zihin: Efe'yi tanıyan muhakeme
- Gelen her olayı "**bu Efe için ne anlama geliyor?**" diye değerlendirir: ne yapılmalı, ne zaman, hangi kanaldan (sessiz not / bildirim / sesli söyleme / telefon araması)?
- **Dikkat katmanları:** Ucuz ve hızlı bir model her şeyi tarar, önemli olanı güçlü ve derin düşünen bir modele yollar. İnsan dikkati de böyle çalışır; maliyeti ve hızı da bu belirler.
- **Kalıcı hafıza ve öğrenme:** Efe'nin hayatı, insanları, alışkanlıkları ve tercihleri. Tepkilerinden öğrenir: neye kızdı, neye sevindi, neyi gereksiz buldu.
- **Kişilik:** Tutarlı bir karakter, bir "ikinci kişilik".

### 3.3 Yetenek: genel eller ve kendini genişletme
- Önceden tanımlı görevler yoktur; genel yetenekler vardır: dosya, komut, internet, takvim, mesaj, arama, ses.
- **Kendini genişletir:** Bir şeyi yapamıyorsa o yeteneği **kendisi yazar** (Claude Code'un kod yazabilmesi gibi). Yeni bir entegrasyon gerekiyorsa kendisi kurar.
- Entegrasyonlar mümkün olduğunca **MCP** (Model Context Protocol) üzerinden yapılır: hazır ekosistem, kolay ekleme.

## 4. Temel mimari kararları (ilk taslak; ayrı oturumda netleşecek)

- **Her zaman açık beyin:** Bilgisayar kapanınca ölmemeli. Çekirdek sürekli açık bir yerde yaşar: ucuz bir sunucu ya da evde mini PC. Bilgisayar ve telefon onun kolları ve kulaklarıdır.
- **Model:** Hız ve güç için Claude API. Basit ve hızlı işlere küçük model, derin işlere güçlü model. Yerel modeller (Ollama) sadece yedek; önceki denemelerde (Jarvis, Nova) yavaş ve yetersiz kaldılar.
- **Ulaşma kanalları:** Telegram botu (yazı, ses, dosya; resmi ve ücretsiz API), bilgisayarda sesli uyanma ("Hey Seneschal"), acil durumda gerçek telefon araması (Twilio vb.).
- **Güvenlik:** Geri alınamaz işlemler (silme, para, mesaj gönderme, sistem ayarı) onaysız yapılmaz. Tulpar'daki risk sınıflandırması (`Desktop\Tulpar\src\safety.js`) temel alınabilir.
- **Gizlilik:** Başkalarına ait veriler (örneğin sevgilisinin mesajları) hassastır; özenle ve gerekirse onların bilgisiyle ele alınır.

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

*Durum (2026-10-15): Vizyon yazıldı, kod yok. Geliştirme ayrı ve temiz bir oturumda bu dokümanla başlayacak.*
