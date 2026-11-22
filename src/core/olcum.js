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
