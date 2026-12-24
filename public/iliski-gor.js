'use strict';
// Iliskiler ekraninin saf mantigi (DOM yok, model yok): kim hangi halkada, sahibinin nesi, portreler nereye oturur.
(function (root) {
  const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const HALKALAR = ['aile', 'arkadaşlar', 'iş, okul, çevre'];

  // Iyelik ekiyle: baba, babam, babasi, baban. Tam sozcuk; "babacan" ya da "halay" aile sayilmaz.
  const EK = '(?:s?[iu]|[iu]?[mn]|lar[iu]?)?';
  const sozcuk = (l) => new RegExp(`(?:^|[^\\p{L}])(?:${l.join('|')})${EK}(?![\\p{L}])`, 'u');
  const AILE = sozcuk(['anne', 'baba', 'es', 'koca', 'kari', 'kiz', 'ogul', 'ogl', 'kardes', 'abi', 'agabey', 'abla', 'amca', 'dayi', 'hala', 'teyze', 'yenge', 'eniste', 'kuzen', 'yegen', 'dede', 'nine', 'babaanne', 'anneanne', 'torun', 'gelin', 'damat', 'damad', 'kayinvalide', 'kayinpeder', 'kayinbirader', 'baldiz', 'bacanak', 'bacanag', 'gorumce', 'akraba', 'aile', 'nisanli', 'sevgili',
    'mother', 'father', 'mom', 'dad', 'wife', 'husband', 'spouse', 'partner', 'son', 'daughter', 'brother', 'sister', 'sibling', 'uncle', 'aunt', 'cousin', 'nephew', 'niece', 'grandmother', 'grandfather', 'girlfriend', 'boyfriend', 'family']);
  const SEVGILI = /(?:^|[^\p{L}])(?:kiz|erkek) arkadas/u;
  const DOST = sozcuk(['arkadas', 'dost', 'kanka', 'ahbap', 'ahbab', 'friend']);
  const DIS = /(?:^|[^\p{L}])(?:is arkadas|eski|ex|ev arkadasinin|coworker|colleague)/u;
  // Hitap: "Kemal amca", "Ayse abla" yabanciya da denir; adin kendisi ancak "babam", "amcam" bicimindeyse aileyi gosterir
  const BENIM = new RegExp(`^(?:${['anne', 'baba', 'es', 'koca', 'kari', 'kiz', 'ogl', 'kardes', 'abi', 'agabey', 'abla', 'amca', 'dayi', 'hala', 'teyze', 'yenge', 'eniste', 'kuzen', 'yegen', 'dede', 'nine', 'babaanne', 'anneanne', 'torun'].join('|')})[iu]?m$`, 'u');

  function sinif(metin) {
    const n = norm(metin);
    if (!n) return null;
    if (DIS.test(n)) return 2;
    if (SEVGILI.test(n) || AILE.test(n)) return 0;
    if (DOST.test(n)) return 1;
    return null;
  }
  const sahibeBag = (v) => (v.baglar || []).filter((g) => (g.a === v.id && g.b_tur === 'sahip'));

  // 0 aile, 1 arkadaslar, 2 digerleri. Sahibi elle sectiyse o gecerli.
  function halka(v) {
    if ([0, 1, 2].includes(v.halka)) return v.halka;
    const bag = sahibeBag(v);
    for (const g of bag) { const s = sinif(g.tur); if (s !== null) return s; }
    if (bag.length) return 2;
    for (const e of v.etiketler || []) { const s = sinif(e); if (s !== null) return s; }
    if ([v.ad, ...(v.adlar || [])].some((a) => BENIM.test(norm(a).trim()))) return 0;
    return 2;
  }

  // Kalabalikta halkaya once kim girer: cekirdek aile, son konusulan bir kuzen yuzunden disarida kalmasin
  const CEKIRDEK = sozcuk(['anne', 'baba', 'es', 'koca', 'kari', 'kiz', 'ogul', 'ogl', 'kardes', 'abi', 'agabey', 'abla', 'mother', 'father', 'wife', 'husband', 'spouse', 'partner', 'son', 'daughter', 'brother', 'sister']);
  const cekirdek = (v) => sahibeBag(v).some((g) => sinif(g.tur) === 0 && CEKIRDEK.test(norm(g.tur)));
  const oncelik = (a, b) => cekirdek(b) - cekirdek(a) || b.updated - a.updated || a.id - b.id;

  // "babası" -> "baban", "arkadaşı" -> "arkadaşın" (yalniz Turkce arayuzde; tanimadigi bicime dokunmaz)
  function seninki(tur) {
    const t = String(tur || '').trim();
    const a = t.toLocaleLowerCase('tr');
    if (/(?:polis|reis|servis|komis)i$/u.test(a)) return `${t}n`;
    if (/[aeıioöuü]s[ıiuü]$/u.test(a)) return `${t.slice(0, -2)}n`;
    if (/[^aeıioöuü\s][ıiuü]$/u.test(a)) return `${t}n`;
    return t;
  }
  function kim(v, dil = 'tr') {
    const g = sahibeBag(v)[0];
    if (g) return dil === 'tr' ? seninki(g.tur) : g.tur;
    return (v.etiketler || [])[0] || '';
  }

  // Iki kisi arasindaki bag, digerinin portresinin altinda: Aylin -eşi-> Mehmet ise Mehmet'in sayfasinda Aylin "eşi"
  const TERS = [[/^eş/u, 'eşi'], [/kardeş|abi|abla|ağabey/u, 'kardeşi'], [/arkadaş|dost|kanka/u, null], [/kuzen/u, 'kuzeni'], [/^(?:baba|anne)s/u, 'çocuğu'], [/^(?:kızı|oğlu|çocuğu)$/u, 'ebeveyni'], [/^(?:amca|dayı|hala|teyze|yenge|enişte)s/u, 'yeğeni'], [/^(?:dede|nine|babaanne|anneanne)s/u, 'torunu']];
  function karsi(g, id) {
    if (g.b === id) return g.tur;
    const t = String(g.tur).toLocaleLowerCase('tr');
    for (const [re, ad] of TERS) if (re.test(t)) return ad || g.tur;
    return `onun ${g.tur}`;
  }

  function zaman(ts, now) {
    const dk = Math.max(0, (now - ts) / 6e4);
    if (dk < 60) return 'az önce';
    const gun = (x) => { const d = new Date(x); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
    const g = gun(now) - gun(ts);
    if (g <= 0) return 'bugün';
    if (g === 1) return 'dün';
    if (g < 7) return `${g} gün önce`;
    if (g < 30) return `${Math.floor(g / 7)} hafta önce`;
    if (g < 365) return `${Math.floor(g / 30)} ay önce`;
    return `${Math.floor(g / 365)} yıl önce`;
  }

  const basHarf = (ad) => {
    const p = String(ad || '').trim().split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x));
    return p.slice(0, 2).map((x) => [...x.replace(/^[^\p{L}\p{N}]+/u, '')][0]).join('').toLocaleUpperCase('tr') || '?';
  };

  // Portreleri halkalara oturtur. halkalar: [[{id, ad}], [...], [...]] (onem sirasiyla). Hicbir portre ya da ad
  // digerine binmez: sigmayan kisi dusurulur (arayuz "tümü" listesinde gosterir). Ayni girdi hep ayni yerlesim.
  function yerlestir(w, h, halkalar) {
    const dar = w < 620;
    const ph = dar ? 58 : 78, pw = ph * 20 / 27, sh = dar ? 76 : 104, ad = 26;
    const yari = dar ? 44 : 62;
    const c = [w / 2, h / 2 - ad / 2];
    const X = Math.max(60, w / 2 - yari), Y = Math.max(60, h / 2 - ph / 2 - ad / 2 - 8);
    const enAz = sh / 2 + ph / 2 + ad + 6;
    const r = (dar ? [[0.5, 0.4], [0.8, 0.7], [1, 1]] : [[0.38, 0.48], [0.69, 0.76], [1, 1]]).map(([a, b], i) => [X * a, i ? Y * b : Math.max(enAz, Y * b)]);
    const nokta = (i, a) => [c[0] + r[i][0] * Math.cos(a), c[1] + r[i][1] * Math.sin(a)];
    const kutu = (x, y, k) => { const g = Math.max(pw, Math.min(dar ? 84 : 116, [...String(k.ad)].length * (dar ? 7.4 : 8.6))) / 2; return [x - g, y - ph / 2, x + g, y + ph / 2 + ad]; };
    const ara = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
    const sen = [c[0] - sh * 10 / 27, c[1] - sh / 2, c[0] + sh * 10 / 27, c[1] + sh / 2 + ad];
    const sigar = (b) => b[0] >= 2 && b[2] <= w - 2 && b[1] >= 0 && b[3] <= h;

    const kutular = [sen], yer = [];
    halkalar.forEach((l, i) => {
      for (let n = Math.min(l.length, (dar ? [4, 5, 6] : [6, 8, 10])[i]); n > 0; n--) {
        const sec = l.slice(0, n).sort((a, b) => a.id - b.id); // yer, kimin en son konustuguna gore ziplamasin
        let iyi = null;
        for (let k = 0; k < 24; k++) {
          const bas = -Math.PI / 2 + (k / 24) * (2 * Math.PI / n);
          const p = sec.map((kisi, j) => { const [x, y] = nokta(i, bas + j * 2 * Math.PI / n); return { id: kisi.id, x, y, b: kutu(x, y, kisi) }; });
          let bos = Infinity;
          p.forEach((q, j) => { if (!sigar(q.b)) bos = -1; for (const o of kutular) bos = Math.min(bos, ara(q.b, o)); for (let m = 0; m < j; m++) bos = Math.min(bos, ara(q.b, p[m].b)); });
          if (!iyi || bos > iyi.bos + 0.5) iyi = { bos, p };
        }
        if (iyi.bos >= 4) { for (const q of iyi.p) { kutular.push(q.b); yer.push({ id: q.id, x: q.x, y: q.y, halka: i }); } break; }
      }
    });
    // Halka adi: cizginin en bos yerinde; sigmazsa yazilmaz
    const etiketler = [];
    r.forEach((_, i) => {
      if (!yer.some((q) => q.halka === i)) return;
      let iyi = null;
      for (let k = 0; k < 48; k++) {
        const [x, y] = nokta(i, -Math.PI / 2 + k * Math.PI / 24);
        const g = HALKALAR[i].length * (dar ? 3.6 : 4) + 4;
        const b = [x - g, y - 11, x + g, y + 11];
        const bos = sigar(b) ? Math.min(...kutular.map((o) => ara(b, o))) : -1;
        if (!iyi || bos > iyi.bos + 0.5) iyi = { bos, x, y, b };
      }
      if (iyi.bos >= 3) { kutular.push(iyi.b); etiketler.push({ halka: i, ad: HALKALAR[i], x: iyi.x, y: iyi.y }); }
    });
    return { dar, merkez: c, r, ph, sh, yer, etiketler };
  }

  root.IliskiGor = { HALKALAR, norm, halka, oncelik, seninki, kim, karsi, zaman, basHarf, yerlestir };
})(typeof window !== 'undefined' ? window : globalThis);
