# Denenecekler (2026-11-23)

Her satır: ne yap → ne olmalı. Olmayanı işaretle, bana yaz.

## Başlamadan
- [ ] Peti yeniden başlat (tepsi → Peti kapat, sonra Seneschal-Pet.cmd) → pet açılır, "Buradayım."
- [ ] "Sus"u kapat (sohbette "devam") → bildirimler yeniden gelir.

## Kurulum ve kilit
- [ ] Kur.cmd → Hızlı → %LOCALAPPDATA%\Seneschal'a kurar; masaüstü ve Başlat menüsünde Seneschal çıkar, açılır.
- [ ] Kur.cmd → Özel → port 7950, WhatsApp hayır → Seneschal 7950'de açılır; pet de ona bağlanır.
- [ ] Ayarlar → Veri → Ayar kilidi → Şifre koy; sayfayı yenile, bir ayarı değiştir → şifre sorar.
- [ ] Dışa aktar, şifre ver → indirilen dosya okunmaz; `node scripts/coz.js <dosya>` ile açılır.
- [ ] Başlat → Seneschal'ı kaldır → KALDIR, verileri koru → klasör gider, ev klasöründe Seneschal-veri-… kalır.

## Ses
- [ ] Ctrl+Alt+Boşluk, "yarın ne var" de → pet dinler, susunca durur, cevabı sesli verir.
- [ ] Cevap soruyla biterse → pet birkaç saniye cevabını dinler, tuşa basmadan konuşabilirsin.
- [ ] Ayarlar → Ses → ElevenLabs → "Adımı duyunca dinlesin" aç → petin üstünde yeşil ışık.
- [ ] "Nüra, bugün ne var?" de → anlar ve cevaplar. Adsız konuşmaya tepki vermez.
- [ ] Seneschal konuşurken Ctrl+Alt+Boşluk → hemen susar.

## Ne zaman, nasıl söyler
- [ ] Ayarlar → Bildirimler → Çalışma modları: "Ders: sınav ve ödev önemli" yaz.
- [ ] Sohbette "1 saat ders çalışacağım" → Bugün şeridinde "Ders · 1 sa kaldı" ve "Bitir".
- [ ] Oturumda önemsiz bir e-posta gelsin → bölmez; bitince tek mesajla gelir.
- [ ] Masadayken önemli bir şey olsun → bazen sesli söyler, panelde "sesli söyledi" etiketi.
- [ ] Sesli söyledikten hemen sonra "sus" de → o söz "gereksiz" sayılır.
- [ ] Uzun aradan sonra masaya dön → yokken önemli bir şey olduysa tek cümleyle söyler.

## Panel
- [ ] Ayarlar → Model → Sağlayıcı: ChatGPT → "ChatGPT ile giriş yap" → kodu tarayıcıda onayla → "Giriş yapıldı"; "Modeli dene" hesabındaki modelleri listeler, sohbet cevap verir.
- [ ] Sağ alttaki halkaya tıkla → bağlam (~10k / 1M), bölümler, bugünkü kullanım.
- [ ] Ayarlar → Model → Ollama API anahtarı gir → göstergede "Ollama hesabı": 24 saat ve kalan kredi.
- [ ] Bir soru sor → cevabın üstünde "Takvimine baktı ›" gibi satırlar; tıklayınca ayrıntı.
- [ ] Panelde bir metni seç, fareyi bırak, Ctrl+C → kopyalanır (pet yeniden başladıktan sonra).
- [ ] Ayarlar → Model → Sağlayıcı açılır listesi ve "Kayıtlı sağlayıcılar"; dar pencerede üst üste binme yok.
- [ ] Ayarlar → Veri ve gizlilik → "Ekran görüntüsünde görünmesin" kapat → ekran görüntüsünde pet ve panel görünür.
- [ ] Ayarlar → Genel → Dil: English → menü İngilizce, Seneschal İngilizce konuşur. Geri Türkçe yap.
- [ ] İlişkiler ekranı → kartta son 5 bilgi, eskiler "+N eski bilgi" altında.

## Kendini genişletme
- [ ] "GitHub issue'larıma bakabilmen için gerekeni kur" → bir MCP sunucusu önerir, komutun tamamını gösterir, onaylarsan kurar.
- [ ] Ayarlar → Kanallar → MCP → Anahtarlar: `github.BEARER=…` → sunucu bağlanır, "kendisi kurdu" etiketi.

## Yeniden doğmadan denenemeyenler
- Kurulum sihirbazı (dil, model, kanallar, "Adını kim koysun?") yalnız yeni bir Seneschal'da görünür. Gerçek Seneschal'ı sıfırlama; istersen ben ayrı bir deneme örneğinde gösteririm.

## Bilinen eksikler (sırada, docs/SIRADAKI.md)
- WhatsApp: okuduğun mesajı tekrar söyleyebilir (8).
- WhatsApp: senin yazdıklarını görmüyor, yalnız karşıdakini (9).
- Olaydan çıkan anılar uzun olabilir (10).

## Abonelik
- Chat aboneliği (ChatGPT Plus, Claude Pro gibi) API anahtarı vermez; Seneschal'ın sağlayıcı olarak kullanabilmesi için API anahtarı gerekir (platform.openai.com ya da console.anthropic.com, ayrı ücretlendirilir). Hangi aboneliği aldığını söyle, nasıl denenir bakalım.
