# Oyun alanı: raporlar

Seneschal'ı gerçek uygulama ve gerçek modelle, kurgusal kişilerin haftaları ve aylarında yaşatıp sınadığımız çalışmanın çıktıları. Yöntem: [../OYUN-ALANI.md](../OYUN-ALANI.md). Personalar: [PERSONALAR.md](PERSONALAR.md). Çalışma günlüğü ve kalan işler: [DURUM.md](DURUM.md).

| Persona | Süre | Rapor | Ham kayıt |
|---|---|---|---|
| Persona 1, öğrenci: tek tek senaryolar (3 tur) | 19 senaryo | [1. tur](PERSONA-01-SENARYOLAR-1.md), [2. tur](PERSONA-01-SENARYOLAR-2.md) | [tur1/](persona-01-tur1/), [tur2/](persona-01-tur2/), [tur3a/](persona-01-tur3a/), [tur3b/](persona-01-tur3b/) |
| Persona 1, öğrenci | 1 hafta | [PERSONA-01-HAFTA-RAPOR.pdf](PERSONA-01-HAFTA-RAPOR.pdf) | [persona-01-hafta/](persona-01-hafta/) |
| Persona 2, yazılımcı | 2 hafta | [PERSONA-02-RAPOR.pdf](PERSONA-02-RAPOR.pdf) | [persona-02/](persona-02/) |
| Persona 3, emekli | 2 hafta | [PERSONA-03-RAPOR.pdf](PERSONA-03-RAPOR.pdf) | [persona-03/](persona-03/) |
| Persona 4, şirket sahibi | 1 ay | [PERSONA-04-RAPOR.pdf](PERSONA-04-RAPOR.pdf) | [persona-04/](persona-04/) |
| Persona 5, bakım veren (ve "test etmediklerimiz") | 1 ay | [PERSONA-05-RAPOR.pdf](PERSONA-05-RAPOR.pdf) | [persona-05/](persona-05/), doğrulama [persona-05-dogrulama/](persona-05-dogrulama/) |
| Persona 6, iki çocuklu ebeveyn | 1 ay | [PERSONA-06-RAPOR.pdf](PERSONA-06-RAPOR.pdf) | [persona-06/](persona-06/), doğrulama [persona-06-dogrulama/](persona-06-dogrulama/) |
| Persona 7, bahis ve borç sarmalında | 1 ay | [PERSONA-07-RAPOR.pdf](PERSONA-07-RAPOR.pdf) | [persona-07/](persona-07/), doğrulama [persona-07-dogrulama/](persona-07-dogrulama/) |

Her koşunun `.md` dosyası akışı, eylemleri, hafızayı, ilişkileri, gündemi ve "Ham karar izi"ni (her olay kararı, her araç çağrısı) taşır. Aynı adlı `.ham.json` dosyasında modelin her çağrısı (girdinin sonu ve cevap) durur. Bütün kişiler, numaralar ve belgeler kurgusaldır; personalar dışarıda numarayla anılır, adlar yalnız senaryonun içindedir.

Koşturmak: `node scripts/oyun.js <senaryo> [--kez N]` (ör. `persona05_1ay`). Rapor PDF'i: `python scripts/oyun/pdf.py PERSONA-01-SENARYOLAR-1.md RAPOR.pdf <Ad>`.
