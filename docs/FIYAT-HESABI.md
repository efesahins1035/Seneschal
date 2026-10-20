# Fiyat hesabı (taslak, 20.10.2026)

Bulut planlarının model maliyetini karşılayıp karşılamadığını görmek için yapılan tahmin. Sayılar ölçüm değil, varsayımdan türetilmiş tahmindir; aşağıdaki "Belirsizlikler" bölümüne bakın.

## Yöntem

Birim oranlar Seneschal'ın kendi kayıtlarından ölçüldü (yalnızca sayılar):

| Birim | Model çağrısı | Girdi / çağrı | Çıktı / çağrı |
|---|---|---|---|
| Sahibin bir mesajı | 3 (ortalama 2 araç adımı + cevap) | ~10 bin jeton | ~400 |
| Derin düşünülen olay | 2,5 | ~9 bin | ~300 |
| Süzülen olay (toplu) | 0,6 | ~3 bin | ~200 |
| İç ses | 1,5 | ~8 bin | ~300 |
| Günlük sabit (özet, gece yansıması) | — | 70 bin / gün | 6 bin / gün |

Çıktı jetonları 3 ile çarpıldı: yeni modeller düşünme jetonlarını çıktı olarak faturalar.

Kullanıcı profilleri gerçek kullanım beklentisine göre tanımlandı (geliştirme sırasındaki kullanım ortalama sayılmadı):

| Profil | Mesaj / gün | Olay / gün | Derin olay / gün | İç ses / gün | Aylık jeton (girdi / çıktı) |
|---|---|---|---|---|---|
| Hafif | 10 | 40 | 12 | 8 | 24M / 3M |
| Orta | 25 | 120 | 35 | 24 | 63M / 8M |
| Yoğun | 60 | 300 | 90 | 40 | 148M / 18M |

## Aylık model maliyeti (kişi başı)

Kur: 1 $ ≈ 49,2 TL (Ekim 2026 başı).

| Model düzeni | Hafif | Orta | Yoğun |
|---|---|---|---|
| Claude Haiku 5.5 (hepsi) | $4,0 · 198 TL | $10,3 · 505 TL | $23,7 · 1.167 TL |
| Sonnet 5.5 sohbet + Haiku 5.5 arka plan | $31,4 · 1.544 TL | $78,7 · 3.871 TL | $187,9 · 9.244 TL |
| Gemini 3.6 Flash (hepsi) | $30,1 · 1.482 TL | $77,0 · 3.790 TL | $177,9 · 8.754 TL |
| GPT-5.5 sohbet + GPT-5 mini arka plan | $85,4 · 4.203 TL | $214,1 · 10.531 TL | $510,7 · 25.127 TL |

Fiyatlar ($/milyon jeton, girdi/çıktı): Haiku 5.5 0,10/0,50 · Sonnet 5.5 2/10 (Anthropic tablosu) · Gemini 3.6 Flash 0,75/3,75 (tanıtım fiyatı; 1 Ocak 2027'de 1,50/7,50'ye çıkacağı bildiriliyor) · GPT-5.5 5/30 · GPT-5 mini 0,25/2 (üçüncü taraf kaynaklar, resmi sayfadan doğrulanmadı).

Model dışı giderler (tahmin): sunucu kişi başı ~$1,5 (~74 TL; WhatsApp için kullanıcı başına bir tarayıcı süreci), KDV %20, ödeme komisyonu ~%3,5.

## Sonuçlar

1. **249 TL, model dahil bir planı karşılamaz.** 249 TL'den KDV ve komisyon düşülünce ~200 TL kalır. En ucuz düzende (Haiku 5.5) hafif bir kullanıcı bile ~272 TL tutar (model 198 + sunucu 74).
2. **Kendi anahtarıyla bulut (BYOK): 5 $ ≈ 249 TL uygundur.** Model maliyeti kullanıcıdadır; ~200 TL net gelire karşı ~74 TL sunucu gideri kalır.
3. **Model dahil plan yalnızca Haiku sınıfı bir modelle mümkündür.** Orta kullanıcının gideri ~579 TL (model 505 + sunucu 74). 899 TL'lik bir fiyat ~723 TL net bırakır (~%20 pay) ve aylık bir kullanım sınırı gerektirir. Yoğun kullanıcı ek paket almalı ya da kendi anahtarına geçmelidir.
4. **Sonnet, Gemini veya GPT sınıfı bir model dahil plan, Türkiye fiyatlarıyla sürdürülebilir değildir** (orta kullanıcı için 3.800 TL'nin üstü). Bu modeller için doğru yol kendi anahtarını getirmektir.

## Opus 5.5 + Haiku 5.5

Sohbet Opus 5.5 (4 $ / 20 $, önbellekten okuma 0,20 $), arka plan Haiku 5.5. Düşünme jetonları için varsayılan çarpanlar: effort low ~1,5 kat, medium ~3 kat, high ~5 kat (tahmin; Opus 5.5'te varsayılan medium). Önbellek: araç döngüsünde girdinin ~%72'si önbellekten okunur.

| Düzen | Hafif | Orta | Yoğun |
|---|---|---|---|
| Opus her sohbette, effort medium, önbelleksiz | 2.960 TL | 7.413 TL | 17.746 TL |
| Opus her sohbette, effort low + önbellek | 1.298 TL | 3.250 TL | 7.767 TL |
| Haiku varsayılan, sohbetlerin %10'unda Opus (low + önbellek) | 245 TL | 618 TL | 1.450 TL |
| Haiku varsayılan, sohbetlerin %20'sinde Opus (low + önbellek) | 362 TL | 911 TL | 2.152 TL |

Opus'un her sohbette kullanıldığı bir plan Türkiye fiyatlarıyla satılamaz. Uygulanabilir düzen yönlendirmedir: Haiku 5.5 varsayılan; Opus 5.5 yalnızca kodlama modunda ve karmaşık isteklerde, effort low ile ve önbellek açık. Bu düzenle orta kullanıcı için 1.299 TL'lik bir plan (~1.045 TL net) sunucuyla birlikte karşılanır (%10 Opus'ta ~%34, %20'de ~%6 pay). Yoğun kullanıcıya kullanım sınırı gerekir.

Bunun için uygulamada yapılması gerekenler: Anthropic sağlayıcısında effort ayarı, istem önbelleği ve rol bazlı yönlendirme (kod ve karmaşık istekler Opus'a, kalanı Haiku'ya). Şu an hiçbiri yok.

## Önerilen plan yapısı (taslak)

| Plan | Fiyat | Model | Not |
|---|---|---|---|
| Yerel | 0 TL | Kullanıcının bilgisayarı, kendi anahtarı ya da Ollama | Bugünkü sürüm |
| Bulut, kendi anahtarınızla | 249 TL / ay (5 $) | Kullanıcının anahtarı (Claude, OpenAI, Gemini) | 7/24 çekirdek |
| Bulut, model dahil | 1.299 TL / ay | Haiku 5.5 varsayılan, zor işlerde Opus 5.5 | Kullanım sınırı; aşımda ek paket. Yalnızca Haiku ile 899 TL de mümkün |

## Belirsizlikler

- **Profiller varsayımdır.** Gerçek token kullanımı henüz kaydedilmiyor. Fiyat kesinleşmeden önce sağlayıcıların döndürdüğü jeton sayıları günlük olarak kaydedilmeli ve birkaç gerçek kullanıcıyla ölçülmelidir.
- **Haiku 5.5'in Seneschal'da yeterli olup olmadığı ölçülmedi.** Model dahil planın tamamı bu varsayıma dayanıyor; önce davranış değerlendirmesi Haiku 5.5 ile çalıştırılmalıdır.
- **Önbellek hesaba katılmadı.** Bağlamın sabit kısmı (kişilik, araçlar) önbelleğe alınırsa girdi maliyeti kabaca %25-35 düşebilir. Bu pay artışı demektir, fiyat indirimi için kullanılmamalıdır.
- **Kur dalgalıdır.** TL fiyatlar düzenli aralıklarla güncellenmelidir.
- **Gemini ve OpenAI fiyatları resmi sayfalardan doğrulanmadı.**
- **Arama eklentisi (59 TL) hesaplanmadı.** Telefon araması sağlayıcısının dakika ücretine bağlıdır.
