# Oyun alanı: raporlar

Seneschal'ı gerçek uygulama ve gerçek modelle, kurgusal kişilerin haftaları ve aylarında yaşatıp sınadığımız çalışmanın çıktıları. Yöntem: [../OYUN-ALANI.md](../OYUN-ALANI.md). Personalar: [PERSONALAR.md](PERSONALAR.md). Çalışma günlüğü ve kalan işler: [DURUM.md](DURUM.md).

| Persona | Süre | Rapor | Ham kayıt |
|---|---|---|---|
| Yiğit, öğrenci: tek tek senaryolar (3 tur) | 19 senaryo | [RAPOR.md](RAPOR.md), [RAPOR-2.md](RAPOR-2.md) | [tur1/](tur1/), [tur2/](tur2/), [tur3a/](tur3a/), [tur3b/](tur3b/) |
| Yiğit, öğrenci | 1 hafta | [HAFTA-RAPOR.pdf](HAFTA-RAPOR.pdf) | [hafta/](hafta/) |
| Kaan, yazılımcı | 2 hafta | [KAAN-RAPOR.pdf](KAAN-RAPOR.pdf) | [kaan/](kaan/) |
| Necla, emekli | 2 hafta | [NECLA-RAPOR.pdf](NECLA-RAPOR.pdf) | [necla/](necla/) |
| Selim, şirket sahibi | 1 ay | [SELIM-RAPOR.pdf](SELIM-RAPOR.pdf) | [selim/](selim/) |
| Hasan, bakım veren (ve "test etmediklerimiz") | 1 ay | [HASAN-RAPOR.pdf](HASAN-RAPOR.pdf) | [hasan/](hasan/), doğrulama [hasan2/](hasan2/) |
| Zeynep, iki çocuklu ebeveyn | 1 ay | [ZEYNEP-RAPOR.pdf](ZEYNEP-RAPOR.pdf) | [zeynep/](zeynep/), doğrulama [zeynep2/](zeynep2/) |
| Burak, bahis ve borç sarmalında | 1 ay | [BURAK-RAPOR.pdf](BURAK-RAPOR.pdf) | [burak/](burak/), doğrulama [burak2/](burak2/) |

Her koşunun `.md` dosyası akışı, eylemleri, hafızayı, ilişkileri, gündemi ve "Ham karar izi"ni (her olay kararı, her araç çağrısı) taşır. Aynı adlı `.ham.json` dosyasında modelin her çağrısı (girdinin sonu ve cevap) durur. Bütün kişiler, numaralar ve belgeler kurgusaldır.

Koşturmak: `node scripts/oyun.js <senaryo> [--kez N]` (ör. `hasan_1ay`). Rapor PDF'i: `python scripts/oyun/pdf.py RAPOR.md RAPOR.pdf <Ad>`.
