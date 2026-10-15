# Seneschal

Sahibinin ikinci kişiliği. Seneschal türün adıdır; her kurulum ilk açılışta "Adın ne olmalı?" sorusuyla doğar ve adını kendisi koyar. Vizyon: [SENESCHAL.md](SENESCHAL.md) · Mimari: [docs/MIMARI.md](docs/MIMARI.md)

## Çalıştırma

`Seneschal.cmd`'ye çift tıkla (ya da `npm start`). Arayüz: http://127.0.0.1:7900

- Model: varsayılan olarak Ollama `glm-5.3:cloud` (Ollama açık olmalı). `.env` içine `ANTHROPIC_API_KEY` yazılırsa Claude'a geçer.
- Telegram: `.env` içine `TELEGRAM_BOT_TOKEN`. Bota ilk yazdığında arayüzde "Evet, benim" ile sahiplen.
- Yetkiler: `data/yetkiler.json` (sadece sahibi değiştirir). `golge` = yapmaz, raporlar · `sor` = sorar · `izinli` = sormadan yapar.
- **sus**: Arayüzdeki düğme ya da "sus" yazmak her şeyi susturur; "devam" ile açılır.
- Onay/tepki: `evet #12`, `hayır #12`, `saçmalama #12` ya da mesajdaki düğmeler.

## Dışarıdan olay atmak

Her yerel kaynak Seneschal'a bir şey "gösterebilir" (ör. telefondan iletilen bildirimler):

```
POST http://127.0.0.1:7900/api/event   (başlık: X-Seneschal: 1)
{"source":"telefon","kind":"bildirim","text":"WhatsApp — Ayşe: ..."}
```

## Test

`npm test` (sahte modelle; gerçek modele dokunmaz).
