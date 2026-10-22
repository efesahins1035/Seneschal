# Ward

Ward, Seneschal'ın bir istek için kurduğu ekrandır: sohbette kart olarak açılır, kaydedilirse **Wards** sekmesinde durur, adıyla yeniden çağrılır. Ortaçağ şatosunda "ward", surlarla çevrili iç avludur: korunan, sınırlı bir alan.

## Skill ile Ward ayrı şeylerdir

- **Skill** Seneschal'ın yapabildiği bir iştir: takvimi okumak, gündeme yazmak, hafızaya not almak. Skill'ler onun elleridir (`src/hands/tools.js`).
- **Ward** bir ekrandır. Kendi başına hiçbir şey yapmaz: verisini izin verilen kaynaklardan alır, düğmeleri izin verilen skill'leri çağırır. Seneschal'ın gerekli skill'i yoksa ward'ı kuramaz ve bunu söyler.

## Ward kod değil, tariftir

Seneschal HTML ya da JavaScript yazmaz; neyin gösterileceğini anlatan bir JSON tarifi yazar. Web arayüzü tarifi kendi bileşenleriyle çizer; ileride telefon uygulaması aynı tarifi yerel bileşenlerle çizer.

```json
{
  "v": 1,
  "ad": "Bugün",
  "aciklama": "Bugünkü program ve açık işler",
  "bloklar": [
    { "tip": "baslik", "metin": "Bugünkü program" },
    { "tip": "zaman", "kaynak": { "ad": "takvim", "gun_sonra": 0, "gun": 1 } },
    { "tip": "liste", "baslik": "Açık işler", "kaynak": { "ad": "gundem", "durum": "acik" },
      "eylemler": [{ "etiket": "Tamamlandı", "skill": "gundem_guncelle", "girdi": { "id": "$oge.id", "durum": "bitti" } }] },
    { "tip": "form", "baslik": "Hızlı ekle",
      "alanlar": [{ "ad": "baslik", "etiket": "Ne", "tur": "metin" }, { "ad": "zaman", "etiket": "Ne zaman", "tur": "zaman" }],
      "gonder": { "etiket": "Ekle", "skill": "gundem_ekle", "girdi": { "baslik": "$form.baslik", "ne_zaman": "$form.zaman" } } }
  ]
}
```

### Bloklar (v1)

| Tip | Ne gösterir |
|---|---|
| `baslik`, `metin` | Sabit yazı |
| `zaman` | Takvim çizelgesi (takvim kaynağından) |
| `liste` | Kaynaktaki kalemler; her kaleme en fazla 3 düğme |
| `onay` | İşaretlenebilir liste; işaretlemek bir skill çağırır |
| `tablo` | Kaynaktaki kalemler, seçilen sütunlarla |
| `sayi` | Kaynaktaki kalem sayısı |
| `dugme` | Tek düğme |
| `form` | En fazla 5 alanlık form ve gönder düğmesi |

### Kaynaklar (v1)

`takvim` (Google Takvim, gündem, hatırlatmalar), `gundem`, `hatirlatmalar`, `hafiza`. WhatsApp, e-posta ve dosyalar v1'de ward kaynağı değildir.

### Eylemler (v1)

Yalnızca sahibine dönük, geri alınabilir skill'ler: `gundem_ekle`, `gundem_guncelle`, `kendime_not`, `hatirla`. Başkasına mesaj, e-posta, komut ve dosya işlemleri ward'dan çağrılamaz.

## Güvenlik modeli

1. **Sıkı doğrulama.** Tarif beyaz listeden geçer: bilinmeyen alan, blok, kaynak ya da skill varsa tarif reddedilir (sessizce düzeltilmez). Boyut sınırları vardır: en fazla 20 blok, 16 KB, metinler 1000 karakter.
2. **Kod yok.** Tarifte HTML, betik, bağlantı ya da görsel adresi yoktur. Bütün metinler kaçışlanarak çizilir.
3. **Veri sunucuda çözülür.** İstemci "şu veriyi ver" diyemez. Sunucu, kayıtlı tarifteki kaynağı kendisi okur ve yalnızca o bloğun verisini döndürür.
4. **Eylem sunucuda çözülür.** İstemci yalnızca "şu bloğun şu düğmesi, şu kalem" der. Hangi skill'in hangi girdiyle çağrılacağını sunucu kayıtlı tariften okur. Kalem kimliği, sunucunun o an çözdüğü veride yoksa eylem reddedilir. İstemci skill adı gönderemez.
5. **Yetki kapısı.** Her eylem `gate.execute` üzerinden çalışır: kademe, gölge mod, `sus` ve kayıt ward için de geçerlidir.
6. **Paylaşım veriyi taşımaz.** Paylaşılan şey yalnızca tariftir. İçe alınan tarif aynı doğrulamadan geçer ve kurulmadan önce izin özeti gösterilir ("takviminizi okur, gündeme yazar"). Kuran kişi kendi verisini görür.
7. **Yerel erişim.** Ward uç noktaları, arayüzün geri kalanı gibi yalnızca `127.0.0.1`'den ve `X-Seneschal` başlığıyla çağrılabilir.

## Yaşam döngüsü

- Seneschal, görsel bir yapıdan fayda gören isteklerde (program, liste, takip, pano) ward kurar; her soruda kurmaz.
- Kurulan ward önce geçicidir ve sohbette kart olarak görünür. **Wards'a kaydet** ile kalıcı olur.
- Sohbette düzeltilir ("tamamlananları gizle"); Seneschal tarifi günceller.
- Wards sekmesinden açılır, yeniden adlandırılır, paylaşılır ve silinir. Kaydedilmemiş geçici ward'lar 7 gün sonra temizlenir.
