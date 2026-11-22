'use strict';
// Sesli uyanma: duyulan cumle Seneschal'in adiyla mi basliyor? (docs/SES.md)
// Iki asama: yerel tanima (Vosk, sozlugu sabit; ad cogu zaman sozlukte yoktur, "nuri", "peyniri" gibi yazar) icin
// genis "aday" karari; ElevenLabs yazisi icin siki "dogrula" karari. Pet (pet/uyanma.js) ve sunucu (channels/web.js)
// ayni kodu kullanir. Klasik script: window.AdEsle / globalThis.AdEsle
(function (root) {
  const HARF = { ü: 'u', ö: 'o', ı: 'i', i̇: 'i', ş: 's', ç: 'c', ğ: 'g', â: 'a', î: 'i', û: 'u' };
  function norm(s) {
    return String(s || '').toLocaleLowerCase('tr').replace(/[üöışçğâîû]|i̇/g, (c) => HARF[c] || c).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }

  // Seslenme on eki: "hey nura", "ey nura"; yerel tanima bunu kelimeye yapistirabilir ("peyniri" = hey + nura)
  const HEY = new Set(['hey', 'hay', 'ey', 'hei', 'he', 'pey', 'bey', 'hi']);
  const ONEK = /^(hey|hay|pey|bey|ey)(?=.{3,})/;

  // Adin bir kelimeye ne kadar yakin oldugu (kucuk = yakin); kelime adin basi olarak da denenir ("nuri bugun" -> "nuri")
  // boyFarki: en yakin bicimle adin harf sayisi farki (kisa adda "nur" ~ "nura" gibi eksik harfi ayirmak icin)
  function yakin(kelime, ad) {
    const k = norm(kelime).replace(/\s/g, '');
    const a = norm(ad).replace(/\s/g, '');
    if (!k || !a) return { mesafe: Infinity, boyFarki: Infinity };
    return [...new Set([k, k.replace(ONEK, '')])].map((x) => ({ mesafe: lev(x, a), boyFarki: Math.abs(x.length - a.length) }))
      .reduce((x, y) => (y.mesafe < x.mesafe ? y : x));
  }
  const uzaklik = (kelime, ad) => yakin(kelime, ad).mesafe;

  // Cumlenin basindaki ad (hey ile ya da yalniz): { mesafe, kalan } (kalan: addan sonraki kelimeler)
  function bas(metin, ad) {
    const t = norm(metin).split(' ').filter(Boolean);
    if (!t.length) return { mesafe: Infinity, boyFarki: Infinity, kalan: '' };
    const denemeler = [];
    denemeler.push({ ...yakin(t[0], ad), kalan: t.slice(1) });
    if (t.length > 1) denemeler.push({ ...yakin(t[0] + t[1], ad), kalan: t.slice(2) });
    if (HEY.has(t[0]) && t.length > 1) denemeler.push({ ...yakin(t[1], ad), kalan: t.slice(2) });
    const en = denemeler.reduce((x, y) => (y.mesafe < x.mesafe ? y : x));
    return { mesafe: en.mesafe, boyFarki: en.boyFarki, kalan: en.kalan.join(' ') };
  }

  // Genis (yerel tanima): kisa adda 2 harf fark, uzunda %40. Yanlis aday yalniz bir dogrulama cagrisina mal olur.
  function aday(metin, ad) {
    const n = norm(ad).replace(/\s/g, '').length;
    if (!n) return { aday: false, sadeceAd: false };
    const b = bas(metin, ad);
    const ok = b.mesafe <= Math.max(2, Math.ceil(n * 0.4));
    return { aday: ok, sadeceAd: ok && !b.kalan };
  }

  // Siki (iyi yazi: ElevenLabs): kisa adda 1, uzunda 2 harf fark. komut: addan sonrasi, ozgun yazimiyla
  function dogrula(metin, ad) {
    const n = norm(ad).replace(/\s/g, '').length;
    if (!n) return { ok: false, komut: '' };
    const b = bas(metin, ad);
    // Kisa adda yalniz bir harf degisimi ("Nora"), eksik/fazla harf degil ("Nur hanim" adin kendisi degil)
    const uygun = n <= 5 ? b.mesafe === 0 || (b.mesafe === 1 && b.boyFarki === 0) : b.mesafe <= 2;
    if (!uygun) return { ok: false, komut: '' };
    // Ozgun metinden adi (ve hey'i) at: ilk kelime(ler) noktalama ile birlikte
    const kelimeSay = norm(metin).split(' ').filter(Boolean).length - (b.kalan ? b.kalan.split(' ').length : 0);
    const ozgun = String(metin || '').trim().split(/\s+/);
    const komut = ozgun.slice(kelimeSay).join(' ').replace(/^[\s,.!?;:—-]+/, '').trim();
    return { ok: true, komut };
  }

  root.AdEsle = { norm, lev, uzaklik, aday, dogrula };
})(typeof window !== 'undefined' ? window : globalThis);
