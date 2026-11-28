# OpenClaw ile karşılaştırma (2026-11-28)

Kaynak: [openclaw/openclaw](https://github.com/openclaw/openclaw) (README, VISION, SECURITY, CONTRIBUTING, depo yapısı). Amaç kopyalamak değil, profesyonel bir uygulamada bizde eksik kalanı görmek. Seneschal OpenClaw çakması olmaz: o "senin istediğini yapan" bir ajan, Seneschal ise "kendiliğinden fark eden" bir akıl.

## Temel fark

| | OpenClaw | Seneschal |
|---|---|---|
| Çekirdek fikir | Komut alan, iş yapan ajan; kanallardan erişilir | Olayları kendiliğinden fark eden, ne zaman ve nasıl söyleyeceğine karar veren akıl |
| Varsayılan eylem | Araçlar ana oturumda doğrudan çalışır (sandbox isteğe bağlı) | Dışa dönük her şey yetki kapısından; varsayılan gölge mod |
| Kişilik | soul.md, kısa | ruh/SOUL.md + rehberler (Hermes düzeni) |
| Platform | macOS, Linux, Windows, iOS, Android, Docker | Windows (diğerleri kısmen) |
| Ölçek | Foundation, çekirdek ekip, ~400 bin yıldız | Tek geliştirici, özel depo |

## Bizde olup onlarda öne çıkmayanlar

- Dikkat ve zamanlama: gece uyandırmama, odaktayken araya bırakma, akşam toplu söyleme, ulaşma zinciri.
- Gölge mod ve "sor" modu: yapmadan önce "şunu yapardım" raporu.
- Oyun alanı: gerçek uygulamanın kurgusal personalarla haftalarca sınanması ve raporlanması.
- Ritim ve odak algısı, görünmezlik (sunum ve ekran paylaşımında içerik göstermeme).

## Eksiklerimiz (önem sırasıyla)

### Depo ve topluluk (hemen)
1. **LICENSE yok.** Açık kaynak olacaksa lisans şart (OpenClaw: MIT). Karar Efe'nin.
2. **Depo özel.** Herkese açılması ayrı bir karar.
3. **SECURITY.md yok:** açık bildirme yolu, güven modeli, kapsam dışı olanlar.
4. **CONTRIBUTING.md yok:** geliştirme kurulumu, PR kuralları, test beklentisi.
5. **Issue ve PR şablonları, CODEOWNERS, dependabot yok.**
6. **İngilizce README yok;** rozetler (CI, Node sürümü, lisans) yok.

### Dağıtım ve bakım
7. **Tek satırlık kurulum** (`iwr … | iex`) ve npm paketi yok; şimdilik `Kur.cmd` var.
8. **Sürüm yayını yok:** etiket, GitHub Releases, sürüm notları, imzalı dağıtım.
9. **Güncelleme denetimi yok** ("yeni sürüm var" ve tek tıkla güncelleme).
10. **Doktor komutu yok:** OpenClaw'daki `doctor --fix` gibi ayar ve kurulum denetimi, eski ayarı açıklayıp yedekleyerek onarma.
11. **Docker ya da sunucuda çalıştırma yok.** Seneschal yerel olmayı seçiyor; yine de "evdeki ikinci bilgisayarda" çalışma yolu düşünülebilir.

### Çalışma zamanı
12. **Eklenti sistemi yok.** Bizde MCP ve beceriler var ama paketlenmiş eklenti (kanal, sağlayıcı, beceri paketi) ve bir eklenti arayüzü yok. OpenClaw'ın kuralı iyi: çekirdek her istekte maliyet getirir, yeni yetenek eklentiye.
13. **Kanallar az:** WhatsApp, Telegram, e-posta var; Discord, Slack, Signal, iMessage, SMS yok.
14. **Model sağlayıcıları az:** Ollama, ChatGPT aboneliği, OpenAI, Claude, Gemini var; OpenRouter, Copilot (SIRADAKI 11), yerel llama.cpp/LM Studio yok. Model yokken yedek sağlayıcıya geçiş zayıf.
15. **Komut sandbox'ı yok:** komutlar yetki kapısından geçiyor ama izole bir ortamda çalışmıyor.
16. **Tanımadığı göndericiyle eşleştirme:** Telegram'da yabancıya cevap vermiyor ve sahibine söylüyor; OpenClaw'daki gibi kodla onaylanan eşleştirme yok.
17. **Alt ajanlar ve uzun işler:** OpenClaw'da oturumlar, otomasyonlar ve alt ajanlar var; bizde kodlama modu var ama uzun süren işleri arka planda yürütme zayıf.

### Uygulamalar
18. **Mobil uygulama yok:** telefona yalnız Telegram üzerinden ulaşıyor.
19. **macOS ve Linux tam değil:** sihirbaz platforma göre gizliyor, ama ses, bildirim ve otomatik başlatma Windows odaklı.
20. **Belge sitesi yok:** belgeler depo içinde ve Türkçe.

## Önerilen sıra

1. Hemen (SIRADAKI 12, 14): İngilizce README, SECURITY.md, CONTRIBUTING.md, şablonlar, dependabot. LICENSE ve depoyu açma kararı Efe'de.
2. Kısa vade: sürüm etiketi ve GitHub Releases, doktor komutu, güncelleme denetimi.
3. Orta vade: eklenti arayüzü (kanal ve sağlayıcı eklentisi), yedek model, Copilot girişi.
4. Uzun vade: macOS ve Linux tam destek, mobil eşlik uygulaması.
