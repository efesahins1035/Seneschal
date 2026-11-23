# Güvenlik

## Veri şifreleme
- API anahtarları, şifreler ve token'lar diskte Windows DPAPI ile şifreli durur (yalnız bu Windows hesabı çözer).
- Ayar kilidi şifresi saklanmaz; `data/kilit.json`'da yalnız scrypt özeti durur. 5 yanlış denemeden sonra bekletir.
- Dışa aktarma şifreyle istenirse AES-256-GCM ile şifrelenir; anahtar şifreden scrypt ile türetilir.
- Veritabanı (`seneschal.db`) ve hafıza dosyaları uygulama içinde şifrelenmez. Node'un yerleşik SQLite'ı şifreleme desteklemez, sütun şifreleme de aramayı (FTS) bozar. Tam koruma için Windows'un cihaz şifrelemesi (BitLocker) açılmalı; kurucu disk şifreli değilse uyarır.

# Bağımlılık güvenliği

## Kapı
- `npm run audit`, kök ve `pet/` için `npm audit` çalıştırır.
- Bilinen uyarılar `audit-istisna.json` içinde, bitiş tarihiyle durur.
- CI şu üç durumda kırılır: listede olmayan yeni uyarı, süresi geçmiş istisna, artık görülmeyen istisna.
- `npm audit fix` otomatik çalıştırılmaz.

## Kabul edilen risk: WhatsApp zinciri (bitiş 2027-02-23)
- 16 uyarı (11 yüksek, 5 orta) tek kökten gelir: `whatsapp-web.js` 1.34.7 → `puppeteer`, `archiver`.
- E-posta (`nodemailer`, `mailparser`, `imapflow`) ve `pet/` temiz.
- `npm audit` 1.34.2'ye geri dönüşü öneriyor. Bu, eski bir WhatsApp Web uyumluluğu demek; uygulanmadı.
- Uyarıların çoğu Puppeteer'ın tarayıcı indirme ve proxy yolundadır (`extract-zip`, `basic-ftp`, `proxy-agent`). Seneschal tarayıcı indirmez (`PUPPETEER_SKIP_DOWNLOAD`), sistemdeki tarayıcıyı kullanır.
- WhatsApp isteğe bağlıdır. Kullanılmayacaksa bağlantısı açılmaz; zincir yüklü kalır ama çalışmaz.

## Dağıtım notu
- Üretimde WhatsApp kapalıysa risk yalnız diskte duran koddur.
- Açıksa: Seneschal'ı yönetici olmayan kullanıcıyla çalıştır, sistem proxy'sine PAC/FTP adresi verme.
- Bitiş tarihinde `whatsapp-web.js` sürümlerini yeniden kontrol et; düzeltilmiş sürüm çıktıysa güncelle ve istisnayı sil.
