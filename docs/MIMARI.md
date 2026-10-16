# Seneschal mimarisi (v0.2)

Bu doküman `SENESCHAL.md`'deki vizyonun koda dökülmüş hâlidir. İlke: **modül yok, döngü var.**
Seneschal'ın tek bir davranışı vardır ve her şey bunun sonucudur:

```
algı → dikkat → muhakeme → (niyet) → yetki kapısı → eylem → hafıza
  ↑                                                          │
  └──────────── zaman / kendine not / sahibinin tepkisi ───────┘
```

## Parçalar

| Klasör | Ne yapar | Neden genel |
|---|---|---|
| `src/senses/` | Dünyadan olay üretir: dosya sistemi, saat (nabız), sahibinin mesajları. | Bir duyu sadece "şu oldu" der; ne anlama geldiğine karar vermez. Yeni duyu = yeni olay kaynağı. |
| `src/core/bus.js` | Olaylar tek bir akışa düşer ve kalıcı olarak kaydedilir. | Her şey aynı kapıdan girer. |
| `src/mind/attention.js` | Ucuz/hızlı ilk bakış: "Bu sahibim için önemli mi?" Önemsizleri toplu not eder, önemlileri derin düşünceye yollar. | Kural yok; ölçüt sahibini tanıyan bağlam. |
| `src/mind/think.js` | Derin muhakeme: hafıza, kişilik, son olaylar ve yeteneklerle ne yapılacağına karar verir. | Önceden tanımlı görev yok, genel yetenekler var. |
| `src/memory/` | Sahibi, insanlar, ilişkiler, alışkanlıklar, geçmiş kararlar ve **sahibinin tepkileri**. | Öğrenme = tepkilerin sonraki kararlara bağlam olması. |
| `src/hands/` | Yetenekler (dosya, not, sahibine bildirim, kendine hatırlatma, web, komut, başkasına mesaj…). | Her yetenek bir **kademe** taşır. |
| `src/hands/gate.js` | Yetki kapısı: kademe + gölge mod + "sus" freni + sıklık sınırı + kayıt. | Muhakeme ile yetki ayrıdır (4.1/1). |
| `src/channels/` | Sahibiyle konuşma: yerel web arayüzü (yazı + ses), Windows bildirimi, Telegram, acil durumda bilgisayardan sesli söyleme. | Kanal da muhakemenin seçtiği bir şey. |
| `src/app.js` | Bileşim kökü: parçaları birleştirir, ayar değişince ilgili parçayı yeniden kurar, dışa aktarma ve sıfırlama. | Tek yer, test edilebilir. |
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
Sahibinin cevabı: `doğru #id` (haklısın; yapılmaz, öğrenilir), `yap #id` (açıkça yap; tek yol budur), `saçmalama #id` (gereksiz).
Gölge raporda `evet` "doğru" sayılır: gölge mod dışarıya hiç dokunmaz. Tepkiler hafızaya `tepki` olarak yazılır ve sonraki muhakemeye bağlam olur.
İç düşünce (yansıtma) çekirdek kayıtları ve `tepki` derslerini silemez ya da değiştiremez.
Yetkiler `data/yetkiler.json` ile tek tek açılır (sahibi açar, Seneschal açamaz).

**"sus"**: Sahibi "sus" derse bütün proaktif bildirimler ve dışa dönük eylemler durur; "devam" ile açılır.

## Dayanıklılık

Tek kopya çalışır (ikinci açılış var olanı gösterir), düzgün kapanır, yakalanmamış hatalar kayda düşer (`data/logs`, 2 MB'ta döner). Model ve Telegram durumu 5 dakikada bir denetlenip arayüzde gösterilir.

## Model

`src/llm/` sağlayıcı soyutlaması, çalışırken değiştirilebilir (`SwitchableLLM`). Varsayılan `ollama:glm-5.3:cloud` (ücretsiz). Ayarlardan Claude seçilince dikkat katmanı hızlı, muhakeme güçlü Claude modeline geçer.
