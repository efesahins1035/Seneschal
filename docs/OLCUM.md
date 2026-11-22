# Ölçümler

Bu belge Seneschal'ın kaynak kullanımı ve sesli yolun gecikmesi için yapılan ölçümleri ve bunlara göre yapılan değişiklikleri tutar. Tarih: 2026-11-22. Makine: Efe'nin dizüstü bilgisayarı (Ryzen 7 6800H, Windows 11).

## Sürekli ölçüm

`GET /api/olcum`: sesli turun aşamaları (ms; medyan, p90, son). Bellekte son 300 kayıt tutulur (`src/core/olcum.js`). Her sesli turda günlüğe tek satır yazılır: "Sesli tur: ilk ses X sn (yazıya çevirme Y sn)".

| Ad | Neyi ölçer |
|---|---|
| `ses.yazi` | Kayıt geldiği andan yazı dönene kadar (ElevenLabs Scribe) |
| `ses.dusunme` | Yazı hazır olduğu andan cevap metni hazır olana kadar (model) |
| `ses.seslendirme` | Cevap metninden ses hazır olana kadar (ElevenLabs) |
| `ses.ilk` | Kayıt geldiği andan ilk sesin çalmaya başlamasına kadar (toplam) |

## Bulgular ve değişiklikler

| Ne | Önce | Sonra | Nasıl |
|---|---|---|---|
| Uyanma penceresi, sessiz oda | Tek çekirdeğin ~%14'ü | ~%1 | Ses kapısı (`AdEsle.Kapi`): yerel tanıma yalnız enerji ortam gürültüsünün üstündeyken çalışır. Konuşma başlarken 0,5 sn öncesiyle beslenir, susunca 1,2 sn kuyruk. Sürekli seste (müzik) 20 sn sonra taban uyar. |
| Uyanma penceresi, konuşurken | ~%14 | Kısa süre %10-26 | Değişmedi (asıl iş) |
| Uyanma belleği | ~270 MB | ~270 MB | Değişmedi: çoğu modelin kendisi (WASM) |
| Bilgisayardan ses çalma ek gecikmesi | ~500 ms (her seferinde yeni PowerShell) | Sunucu yolu 65 ms, Electron'da çalma 15 ms (ilk sefer 120 ms) | Pet "çalıcı" olarak bağlanır (`/api/stream?calici=1`), WAV'ı kendisi çalar. Cevap vermezse PowerShell'e düşer. |
| Pet'in durum isteği | 152 KB (`/api/state`, gerçek veri) | Birkaç yüz bayt | `/api/pet`: yalnız sus, görünmezlik, uyanma, yazıya çevirme |
| Uyanma yanlış aday (124 sık cümle başı) | Nüra: 32/135 (gevşek eşleme) | Nüra 1/124, Asaf 4/124, Jarvis 0/124 | Ünlü ağırlıklı uzaklık, ilk ünsüz tutmalı, kelime çok kısa olmamalı |

## Değişiklik gerektirmeyenler

- Çekirdek (node): ~105 MB bellek, boşta işlemci ~%0. Açılış (boş veri) ~0,7 sn: modüller ~580 ms, kurulum ~80 ms, başlatma ~20 ms.
- `/api/state` gerçek veride ~9 ms (ilk istek ~44 ms). En büyük alanlar: olaylar 99 KB, eylemler 36 KB.
- WhatsApp için gizli Chrome: 5-6 süreç, ~630-820 MB, boşta ~%2. Ek Chromium bayraklarıyla bellek değişmedi (820 → 822 MB); yük WhatsApp Web'in kendisi. Değişiklik yapılmadı.
- Canlı akış, boştayken dakikada birkaç olay (düşünme). Sık "refresh" yok.

## Ölçülemeyenler

- Gerçek ElevenLabs ve model gecikmeleri: Efe'nin kredisini harcamamak için ölçülmedi. Yukarıdaki `GET /api/olcum` bunları gerçek kullanımda toplar.
- Gerçek mikrofonla uyanma isabeti: yalnız sentetik Türkçe sesle (Windows "Tolga") ölçüldü.

## Bağlam (modele giden girdi), 2026-11-22

Toplam her zaman sağlayıcının kendi sayısıdır. Ollama'da `prompt_eval_count` önbellek varken de tüm girdiyi sayıyor (bulut ve yerel modelde aynı istek iki kez: 2719/2719, 1222/1222). Bölüm dağılımı karakter payıyla yaklaşıktır; fark yöntemiyle (aynı istek bölümlü/bölümsüz) doğrulandı:

| Bölüm | Kesin | Karakter payı | Hata |
|---|---|---|---|
| Araç tanımları (44 araç) | 8.179 | 8.241 | +%0,8 |
| Persona | 2.066 | 2.135 | +%3,3 |

Gerçek veride (glm-5.3:cloud) bir sahip turu 15.313 token, bir olay turu 13.276 token: Ollama penceresinin (32.768) yaklaşık yarısı. En büyük kalemler: araç tanımları ~%54, persona ~%14, hafıza ~%10, son olaylar ~%7. Türkçe bağlam 2,77 karakter/token (sağlayıcı sayı vermezse tahmin 2,8 ile yapılır ve "tahmin" diye işaretlenir).

### Araç seçimi sonrası (2026-11-23)

Her turda yalnız uygun araç grupları gidiyor (`src/mind/arac-secimi.js`; çekirdek her zaman, gruplar olay kaynağına ya da mesajdaki ipucuna göre, belirsizse eklenir; eksik grup `arac_ac` ile açılır). Aynı yöntem, gerçek veri kopyası, glm-5.3:cloud:

| Tur | Önce | Sonra | Kazanç | Araç tanımları |
|---|---|---|---|---|
| Sahip ("yarın neler var?") | 15.313 | 10.541 | %31 | 8.240 → 3.297 |
| Olay (e-posta) | 13.276 | 11.887 | %10 | 6.039 → 4.537 |

Davranış: 12 senaryonun 12'si geçti. Gündüz senaryoları artık sessiz saati şimdiki saatin dışına alıyor (gece koşulunca Seneschal doğru olarak sessiz not düşüyordu).

### Bağlam penceresi: bulut ve yerel (2026-11-23)

Seneschal Ollama'ya `num_ctx: 32768` gönderiyor. Ölçüm: glm-5.3:cloud bunu yok sayıyor (32.768 verilip ~45.000 token gönderildi, sağlayıcı 45.019 saydı); modelin kendi sınırı 1.048.576 (`/api/show`). Bu yüzden bulut modellerinde pencere modelin kendi sınırı, kırpılma uyarısı yok. Yerel modellerde (ör. qwen3.5 4B, kendi sınırı 262.144) 32.768 gerçek sınırdır: bellek (KV önbelleği) bağlamla büyüdüğü için bilerek düşük tutulur; aşılırsa Ollama sessizce kırpar ve gösterge kırmızı olur.
