# Sıradaki işler (Efe, 2026-11-23)

Bu listeyi bir sonraki oturumda ya da bir zamanlanmış görevde aynen kullan. Önce SENESCHAL.md, CLAUDE.md ve CHANGELOG.md'nin başını oku; 00:35 görevinin (bağlam küçültme + ad seçimi) yaptıklarını bozma. Limit %85'te dur. Push etme; her işi ayrı commit et, `npm test` geçmeli. Arayüzü deneme örneğinde (geçici veri, 7931) kontrol et; gerçek Seneschal'ı ve peti kapatıp açma.

Öncelik sırasıyla:

✅ 1. **İlk kurulum sihirbazı (tüm platformlar).** İlk açılışta (doğumdan önce): dil → model sağlayıcısı (Anthropic / OpenAI / Gemini API anahtarıyla ya da Ollama; ne gerektiği tek cümle ve anahtarın nereden alınacağı) → anahtar ve "bağlantıyı dene" → isteğe bağlı kanallar (Telegram, ElevenLabs; atlanabilir) → doğum. Windows, macOS ve Linux: platforma özel kısımlar (PowerShell, Windows bildirimleri, otomatik başlatma, ses çalma) diğerlerinde gizlenir ya da alternatif gösterir; sihirbaz o platformda olmayanı söyler.
✅ 2. **Sağlayıcı seçimi kolay.** Ayarlar → Model: sağlayıcı açılır listeden; anahtarı kayıtlı sağlayıcılar düz liste, seçilince alanları açılır. Hiçbir öğe üst üste binmez (dar ekranda da). Yedek sağlayıcı aynı listeden.
✅ 3. **Ekran görüntüsü ayarı.** Pet ve panelin ekran görüntüsü/kayıt/paylaşımda görünmemesi (şu an yalnız pet menüsünde, `cfg.paylasimGizli`) Ayarlar'a da gelsin: sunucu ayarı, pet bağlanınca ve değişince uygular; pet menüsü aynı ayarı değiştirir. Varsayılan açık kalır.
✅ 4. **Çalışma modları + odak oturumu (bağlı).** Sahibi modlar tanımlar (Ders, İş, Teknofest): önemli kişiler/kaynaklar, bölme eşiği. Mod seçmek isteğe bağlı süreli odak oturumu başlatır ("2 saat Ders"): acil dışında bölmez (mind/mola.js ile birleşir), bitince tek mesajla özet. Mod ve oturum bağlama girer (context.js yerMetni). Pet menüsü ve panelden başlat/bitir. Kural motoru değil, muhakemenin girdisi. (Proje alanları, yani her projenin ayrı hafıza/sohbeti, sonraki aşama.)
5. **İlişkiler kısa.** iliski.js: bilgi satırına uzunluk sınırı, aynı kişideki benzer/eski bilgilerin bakımda model özetiyle birleştirilmesi (sahibinin elle yazdıkları korunur), bağlama giden ilişki metnine bütçe. `GET /api/olcum` → `baglam` ile önce/sonra ölç.
6. **Yabancı dil.** Arayüz metinleri dil dosyasından (önce Türkçe + İngilizce); Ayarlar ve sihirbazda dil seçimi; persona ve zihin seçilen dilde konuşur; ses tanıma ve ElevenLabs dil kodu uyar. Eksik çeviri Türkçe kalabilir, yapı hazır olsun.

Kurallar: Arayüz kendi işleyişini anlatmaz (ayar açıklamaları hariç). Özellik listesi gibi tasarlama. 4.1 eylem sınırlarına dokunma.

✅ 7. **Cevabın altında adımlar (Efe, 2026-11-23).** Sohbette Seneschal'ın cevabının altında, o turda yaptığı işler kapalı tek satırlar olarak görünsün ("Takvime baktı ›", "Ödevi gündemine ekledi ›"), Claude uygulamasındaki adım satırları gibi. Metin `insanCumlesi` (src/hands/tools.js) ile insan dilinde; araç adı görünmez. Tıklayınca açılır: kısa argüman/sonuç özeti ve izin durumu (onay bekliyor, gölge, engellendi). İç işler (`icIs`: hafıza, kendine not…) varsayılan gizli. En fazla 3 satır, fazlası "+N adım". Cevap yazılırken canlı belirir (SSE `step`/`tool` olayları). Yalnız panelde; Telegram'da yok. Mekanizma anlatan cümle yok.
