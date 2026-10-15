# Seneschal çekirdek mimarisi (v0)

Bu doküman `SENESCHAL.md`'deki vizyonun koda dökülmüş hâlidir. İlke: **modül yok, döngü var.**
Seneschal'ın tek bir davranışı vardır ve her şey bunun sonucudur:

```
algı → dikkat → muhakeme → (niyet) → yetki kapısı → eylem → hafıza
  ↑                                                          │
  └──────────── zaman / kendine not / Efe'nin tepkisi ───────┘
```

## Parçalar

| Klasör | Ne yapar | Neden genel |
|---|---|---|
| `src/senses/` | Dünyadan olay üretir: dosya sistemi, saat (nabız), Efe'nin mesajları. | Bir duyu sadece "şu oldu" der; ne anlama geldiğine karar vermez. Yeni duyu = yeni olay kaynağı. |
| `src/core/bus.js` | Olaylar tek bir akışa düşer ve kalıcı olarak kaydedilir. | Her şey aynı kapıdan girer. |
| `src/mind/attention.js` | Ucuz/hızlı ilk bakış: "Bu Efe için önemli mi?" Önemsizleri toplu not eder, önemlileri derin düşünceye yollar. | Kural yok; ölçüt Efe'yi tanıyan bağlam. |
| `src/mind/think.js` | Derin muhakeme: hafıza, kişilik, son olaylar ve yeteneklerle ne yapılacağına karar verir. | Önceden tanımlı görev yok, genel yetenekler var. |
| `src/memory/` | Efe, insanlar, ilişkiler, alışkanlıklar, geçmiş kararlar ve **Efe'nin tepkileri**. | Öğrenme = tepkilerin sonraki kararlara bağlam olması. |
| `src/hands/` | Yetenekler (dosya, not, Efe'ye bildirim, kendine hatırlatma, web, komut, başkasına mesaj…). | Her yetenek bir **kademe** taşır. |
| `src/hands/gate.js` | Yetki kapısı: kademe + gölge mod + "sus" freni + sıklık sınırı + kayıt. | Muhakeme ile yetki ayrıdır (4.1/1). |
| `src/channels/` | Efe ile konuşma: yerel web arayüzü, Windows bildirimi, (token gelince) Telegram. | Kanal da muhakemenin seçtiği bir şey. |

## Eylem kademeleri (SENESCHAL.md 4.1)

- `serbest`: sadece Efe'ye dönük, geri alınabilir (not, kopyalayarak dosyalama, Efe'ye bildirim, kendine hatırlatma, okuma).
- `sorarak`: başkasına dokunan ya da sistemi değiştiren (başkasına mesaj, komut çalıştırma, dosya taşıma). Efe'ye onay sorusu düşer.
- `asla`: acil servis / polis. Kod yolu yoktur; sadece Efe'nin açıkça tasarlayacağı bir senaryo ileride ekleyebilir.

**Gölge mod** (varsayılan açık): `sorarak` kademesindeki her şey yalnızca "şunu yapardım" diye raporlanır.
Efe'nin "evet / saçmalama" tepkisi hafızaya `tepki` olarak yazılır ve sonraki muhakemeye bağlam olur.
Yetkiler `data/yetkiler.json` ile tek tek açılır (Efe açar, Seneschal açamaz).

**"sus"**: Efe "sus" derse bütün proaktif bildirimler ve dışa dönük eylemler durur; "devam" ile açılır.

## Model

`src/llm/` sağlayıcı soyutlaması. Şu an `ollama:glm-5.3:cloud` (çalışıyor, ücretsiz).
`ANTHROPIC_API_KEY` verildiğinde dikkat katmanı küçük, muhakeme büyük Claude modeline geçer.
