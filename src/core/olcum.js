// Olcum: suren islerin sureleri (ms), bellekte son 300 kayit. GET /api/olcum ozetler (medyan, p90, son).
// Sesli tur asamalari: ses.yazi (yaziya cevirme), ses.dusunme (cevap), ses.seslendirme (ses uretimi),
// ses.ilk (sahibi susup kayit gelince ilk sesin duyulmasina kadar toplam).
const kayit = [];
const EN_COK = 300;

export function olc(ad, ms) {
  if (!Number.isFinite(ms) || ms < 0) return;
  kayit.push({ ad, ms: Math.round(ms), ts: Date.now() });
  if (kayit.length > EN_COK) kayit.splice(0, kayit.length - EN_COK);
}

const yuzdelik = (dizi, y) => dizi[Math.min(dizi.length - 1, Math.floor((dizi.length - 1) * y))];

export function ozet() {
  const gruplar = new Map();
  for (const k of kayit) { if (!gruplar.has(k.ad)) gruplar.set(k.ad, []); gruplar.get(k.ad).push(k); }
  const out = {};
  for (const [ad, ks] of gruplar) {
    const s = ks.map((k) => k.ms).sort((a, b) => a - b);
    out[ad] = { n: s.length, medyan: yuzdelik(s, 0.5), p90: yuzdelik(s, 0.9), son: ks.at(-1).ms };
  }
  return out;
}

export function sifirla() { kayit.length = 0; }

// ---------- Baglam olcumu: her model cagrisinda modele ne gitti ----------
// Toplam token SAGLAYICININ KENDI bildirdigi sayidir (Anthropic: input + onbellek okuma/yazma; OpenAI/Gemini: prompt_tokens;
// Ollama: prompt_eval_count). Saglayici bildirmezse "tahmin" (karakter / 2.8; Turkce icin olculen) diye isaretlenir.
// Bolum dagilimi YAKLASIKTIR: saglayici bolum vermez; toplam, bolumlerin karakter payina gore bolustrulur
// (arac tanimlari dahil; ayraclar ve rol isaretleri payla dagilir). Gorsel varsa dagilim guvenilmez diye isaretlenir.
const baglamKayit = [];
const gunluk = new Map(); // 'YYYY-AA-GG' -> { cagri, girdi, cikti }
const BAGLAM_EN_COK = 200;
const TAHMIN_KAR = 2.8; // olculdu: Turkce baglam glm-5.3'te 2,77 karakter/token (docs/OLCUM.md)

// req: { system, bolumler?, messages, tools }; kullanim: saglayicidan { girdi, cikti, onbellek, kirpildi? } ya da null
export function baglamParcalari(req = {}) {
  const sistem = String(req.system || '');
  const parca = [];
  const bol = Array.isArray(req.bolumler) && req.bolumler.length ? req.bolumler : [{ ad: 'sistem', karakter: sistem.length }];
  for (const b of bol) parca.push({ ad: b.ad, karakter: Number(b.karakter) || 0 });
  // Bolum toplami sistem metninden kisaysa fark ayraclardir
  const bolToplam = parca.reduce((a, b) => a + b.karakter, 0);
  if (sistem.length > bolToplam) parca.push({ ad: 'ayraçlar', karakter: sistem.length - bolToplam });
  let sahip = 0;
  let kendi = 0;
  let arac = 0;
  let gorsel = 0;
  for (const m of req.messages || []) {
    const c = String(m.content ?? '').length;
    if (m.role === 'tool') arac += c;
    else if (m.role === 'assistant') kendi += c + JSON.stringify(m.toolCalls || []).length;
    else { sahip += c; gorsel += (m.images || []).length; }
  }
  if (sahip) parca.push({ ad: 'mesaj / olay', karakter: sahip });
  if (kendi) parca.push({ ad: 'kendi adımları', karakter: kendi });
  if (arac) parca.push({ ad: 'araç sonuçları', karakter: arac });
  const tanim = (req.tools || []).length ? JSON.stringify(req.tools).length : 0;
  if (tanim) parca.push({ ad: 'araç tanımları', karakter: tanim });
  return { parca, gorsel };
}

export function baglamKaydet({ req = {}, kullanim = null, model = '', rol = '' } = {}) {
  const { parca, gorsel } = baglamParcalari(req);
  const karakter = parca.reduce((a, b) => a + b.karakter, 0);
  const gercek = Number.isFinite(kullanim?.girdi);
  const girdi = gercek ? kullanim.girdi : Math.round(karakter / TAHMIN_KAR);
  const bolumler = parca.map((b) => ({ ...b, token: karakter ? Math.round((girdi * b.karakter) / karakter) : 0 }));
  const k = { ts: Date.now(), model: String(model || ''), rol: String(rol || ''), girdi, cikti: kullanim?.cikti ?? null, onbellek: kullanim?.onbellek ?? null, kaynak: gercek ? 'sağlayıcı' : 'tahmin', karakter, gorsel, dagilim: gorsel ? 'görsel var: dağılım güvenilmez' : 'yaklaşık (karakter payı)', kirpildi: Boolean(kullanim?.kirpildi), pencere: kullanim?.pencere ?? null, bolumler };
  baglamKayit.push(k);
  if (baglamKayit.length > BAGLAM_EN_COK) baglamKayit.splice(0, baglamKayit.length - BAGLAM_EN_COK);
  olc('baglam.girdi', girdi);
  // Gunluk kullanim (yerel gun; Seneschal acik kaldigi surece bellekte)
  const gun = new Date(k.ts).toLocaleDateString('en-CA');
  const g = gunluk.get(gun) || { cagri: 0, girdi: 0, cikti: 0 };
  g.cagri++; g.girdi += girdi; g.cikti += Number(k.cikti) || 0;
  gunluk.set(gun, g);
  if (gunluk.size > 7) gunluk.delete(gunluk.keys().next().value);
  return k;
}

export function baglamOzet({ son = 5 } = {}) {
  const ks = baglamKayit;
  if (!ks.length) return { n: 0 };
  const ort = new Map();
  for (const k of ks) for (const b of k.bolumler) { const o = ort.get(b.ad) || { token: 0, n: 0 }; o.token += b.token; o.n++; ort.set(b.ad, o); }
  const toplamOrt = ks.reduce((a, k) => a + k.girdi, 0) / ks.length;
  const bolum = [...ort].map(([ad, o]) => ({ ad, ortalamaToken: Math.round(o.token / ks.length), pay: toplamOrt ? Math.round(((o.token / ks.length) / toplamOrt) * 1000) / 10 : 0 }))
    .sort((a, b) => b.ortalamaToken - a.ortalamaToken);
  const s = ks.map((k) => k.girdi).sort((a, b) => a - b);
  return {
    n: ks.length,
    girdi: { medyan: s[Math.floor((s.length - 1) / 2)], p90: s[Math.floor((s.length - 1) * 0.9)], enCok: s.at(-1) },
    kaynak: { 'sağlayıcı': ks.filter((k) => k.kaynak === 'sağlayıcı').length, tahmin: ks.filter((k) => k.kaynak === 'tahmin').length },
    kirpilan: ks.filter((k) => k.kirpildi).length,
    bolum,
    son: ks.slice(-son).reverse(),
  };
}

export function baglamSifirla() { baglamKayit.length = 0; gunluk.clear(); }

// Sag alttaki gosterge: son sohbet cagrisinin baglami (pencereye orani) ve bugunku kullanim
export function gosterge(now = Date.now()) {
  const son = [...baglamKayit].reverse().find((k) => k.rol !== 'arka') || baglamKayit.at(-1) || null;
  const bugun = gunluk.get(new Date(now).toLocaleDateString('en-CA')) || { cagri: 0, girdi: 0, cikti: 0 };
  return {
    son: son ? { girdi: son.girdi, pencere: son.pencere, oran: son.pencere ? Math.round((son.girdi / son.pencere) * 100) : null, kaynak: son.kaynak, model: son.model, kirpildi: son.kirpildi, ts: son.ts,
      bolumler: [...son.bolumler].sort((a, b) => b.token - a.token).slice(0, 6).map(({ ad, token }) => ({ ad, token })) } : null,
    bugun,
  };
}
