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

  // Ses benzerligi icin agirlikli uzaklik: unlu <-> unlu degisimi yarim (yerel tanima unluleri en cok karistirir:
  // "nura" -> "nuri", "nivea"), digerleri 1
  const UNLU = new Set('aeiou');
  function levSes(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        const x = a[i - 1];
        const y = b[j - 1];
        const deg = x === y ? 0 : UNLU.has(x) && UNLU.has(y) ? 0.5 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + deg);
      }
      prev = cur;
    }
    return prev[b.length];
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
  function yakin(kelime, ad, olc = lev) {
    const k = norm(kelime).replace(/\s/g, '');
    const a = norm(ad).replace(/\s/g, '');
    if (!k || !a) return { mesafe: Infinity, boyFarki: Infinity };
    return [...new Set([k, k.replace(ONEK, '')])].map((x) => ({ mesafe: olc(x, a), boyFarki: Math.abs(x.length - a.length), ilk: ilkUnsuz(x) === ilkUnsuz(a), ilkYakin: ilkBenzer(ilkUnsuz(x), ilkUnsuz(a)), boy: x.length }))
      .reduce((x, y) => (y.mesafe < x.mesafe ? y : x));
  }
  const uzaklik = (kelime, ad) => yakin(kelime, ad).mesafe;
  // Ilk unsuz (yoksa ilk harf): "Asaf" icin s; boylece "ama" gibi siradan baslangiclar aday olmaz
  const ilkUnsuz = (x) => [...x].find((c) => !UNLU.has(c)) || x[0];
  // Yerel tanima akici unsuzleri birbirine karistirir ("Loris" -> "yoris", "yo r i s"): l, r, y ayni sayilir
  const AKICI = new Set('lry');
  const ilkBenzer = (x, y) => x === y || (AKICI.has(x) && AKICI.has(y));

  // Cumlenin basindaki ad (hey ile ya da yalniz): { mesafe, kalan } (kalan: addan sonraki kelimeler)
  function bas(metin, ad, olc = lev) {
    const t = norm(metin).split(' ').filter(Boolean);
    if (!t.length) return { mesafe: Infinity, boyFarki: Infinity, kalan: '' };
    const denemeler = [];
    denemeler.push({ ...yakin(t[0], ad, olc), kalan: t.slice(1) });
    if (t.length > 1) denemeler.push({ ...yakin(t[0] + t[1], ad, olc), kalan: t.slice(2) });
    // Tanimadigi adi harf harf yazar ("yo r i s"): bastaki kisa parcalar birlesir
    for (let k = 3; k <= Math.min(5, t.length); k++) {
      if (t.slice(1, k).every((w) => w.length <= 2)) denemeler.push({ ...yakin(t.slice(0, k).join(''), ad, olc), kalan: t.slice(k) });
    }
    if (HEY.has(t[0]) && t.length > 1) denemeler.push({ ...yakin(t[1], ad, olc), kalan: t.slice(2) });
    const en = denemeler.reduce((x, y) => (y.mesafe < x.mesafe ? y : x));
    return { mesafe: en.mesafe, boyFarki: en.boyFarki, ilk: en.ilk, ilkYakin: en.ilkYakin, boy: en.boy, kalan: en.kalan.join(' ') };
  }

  // Genis (yerel tanima): unlu agirlikli uzaklik, kisa adda 2,5, uzunda adin %60'i. Yanlis aday yalniz bir
  // dogrulama cagrisina mal olur (test/uyanma.test.js'te gunluk cumle baslangiclariyla olculur).
  // Kalibrasyonda ogrenilen bicimler (sahibinin sesinden: "yo r i s", "yoris"): cumlenin basi bunlardan biriyse
  // { kalan, kelime } (kelime: adin kapladigi kelime sayisi), degilse null. Bosluklar yok sayilir.
  function bicimEsle(metin, bicimler) {
    const t = norm(metin).split(' ').filter(Boolean);
    for (const b of bicimler || []) {
      const bj = norm(b).replace(/\s/g, '');
      if (bj.length < 2) continue;
      for (let k = 1; k <= Math.min(6, t.length); k++) {
        const j = t.slice(0, k).join('');
        if (j === bj) return { kalan: t.slice(k).join(' '), kelime: k };
        if (j.length >= bj.length) break;
      }
    }
    return null;
  }

  function aday(metin, ad, bicimler) {
    const n = norm(ad).replace(/\s/g, '').length;
    if (!n) return { aday: false, sadeceAd: false };
    const kb = bicimEsle(metin, bicimler);
    if (kb) return { aday: true, sadeceAd: !kb.kalan };
    const b = bas(metin, ad, levSes);
    // Yerel tanima ilk unsuzu hep dogru yakaladi (nuri, nivea, (pey)niri, nora): tutmali; kelime cok kisa olmamali
    const ok = Boolean(b.ilkYakin && b.boy >= n - 1 && b.mesafe <= Math.max(2.5, n * 0.6));
    return { aday: ok, sadeceAd: ok && !b.kalan };
  }

  // Siki (iyi yazi: ElevenLabs): kisa adda 1, uzunda 2 harf fark. komut: addan sonrasi, ozgun yazimiyla
  function dogrula(metin, ad, yazilar) {
    const n = norm(ad).replace(/\s/g, '').length;
    if (!n) return { ok: false, komut: '' };
    // Kalibrasyonda yazıya çevirmenin adı yazdığı biçimler ("Doris", "Loriş")
    const kb = bicimEsle(metin, yazilar);
    if (kb) return { ok: true, komut: String(metin || '').trim().split(/\s+/).slice(kb.kelime).join(' ').replace(/^[\s,.!?;:—-]+/, '').trim() };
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

  // Ses kapisi: yerel tanima yalniz konusma varken calissin (sessizlikte islemci harcamasin).
  // Her parcada enerji (rms) verilir: 'ac' (konusma basladi: on ek ile besle), 'besle', 'kapat' (kuyruk bitti:
  // son sonucu iste), 'bos' (sessiz: tanimaya gitmez). Taban gurultu sessizken izlenir: hizli iner, yavas cikar.
  class Kapi {
    constructor({ oran = 16000, kuyrukSn = 1.2, enAz = 0.006, kat = 3 } = {}) {
      Object.assign(this, { oran, kuyrukSn, enAz, kat });
      this.taban = null;
      this.acik = false;
      this.t = 0;
      this.sonSes = -Infinity;
    }
    esik() { return Math.max(this.enAz, (this.taban ?? 0) * this.kat); }
    adim(r, n) {
      this.t += n;
      const ses = this.taban != null && r > this.esik();
      if (!ses) this.taban = this.taban == null ? r : r < this.taban ? this.taban * 0.7 + r * 0.3 : this.taban * 0.99 + r * 0.01;
      // Surekli ses (muzik, TV): 20 sn'den uzun acik kalirsa taban ona uyar ve kapi kapanir; yoksa tanima hep calisir
      else if (this.acik && this.t - this.acilis > 20 * this.oran) this.taban = this.taban * 0.9 + (r / this.kat) * 0.1;
      if (ses) {
        this.sonSes = this.t;
        if (!this.acik) { this.acik = true; this.acilis = this.t; return 'ac'; }
        return 'besle';
      }
      if (!this.acik) return 'bos';
      if (this.t - this.sonSes >= this.kuyrukSn * this.oran) { this.acik = false; return 'kapat'; }
      return 'besle';
    }
  }

  // Kalibrasyon sonucu: adlar [{ vosk, yazi }] (sahibi yalniz adini soyledi), cumleler [vosk] (adsiz cumleler).
  // bicim: yerel tanimanin adi yazdigi bicimler; adsiz cumlelerin basinda da cikan ya da zaten aday olan atilir.
  // yazi: yaziya cevirmenin bicimleri; zaten dogrulanan atilir. En cok 12'ser.
  function kalibreSonuc({ adlar = [], cumleler = [] } = {}, ad = '') {
    const tek = (xs) => [...new Set(xs.map((x) => norm(x)).filter((x) => x.replace(/\s/g, '').length >= 2))];
    const cumledeVar = (b) => cumleler.some((c) => bicimEsle(c, [b]));
    const bicim = tek(adlar.map((a) => a.vosk || '')).filter((b) => !cumledeVar(b) && !aday(b, ad).aday).slice(0, 12);
    const yazi = tek(adlar.map((a) => (a.yazi || '').split(/\s+/).slice(0, 3).join(' '))).filter((y) => !dogrula(y, ad).ok && !cumledeVar(y)).slice(0, 12);
    return { bicim, yazi };
  }

  root.AdEsle = { norm, lev, levSes, uzaklik, aday, dogrula, bicimEsle, kalibreSonuc, Kapi };
})(typeof window !== 'undefined' ? window : globalThis);
