// Plan kullanim sinirlari (Efe, 2026-11-24): aboneligin "5 saatlik / haftalik" pencereleri, saglayici basina.
// Kaynaklar saglayicinin KENDI bildirdigi rakamlardir; tahmin yoktur:
//   - ChatGPT (OAuth, Codex arka ucu): her cevabin basliklari x-codex-primary-* / x-codex-secondary-*
//     (used-percent, window-minutes, reset-after-seconds | reset-at) ya da akistaki codex.rate_limits olayi.
//   - Ollama (bulut hesabi): /api/balance session ve weekly (channels/ollama-hesap.js).
// Anahtarla (kullandikca ode) baglanan saglayicilarin plan siniri yoktur; onlarda yalniz harcanan token gosterilir.
const son = new Map(); // saglayici -> { ts, satirlar: [{ ad, yuzde, sifirlanma }] }

// Pencere dakikasindan ad: 300 -> "5 saatlik sınır", 10080 -> "Haftalık"
export function pencereAdi(dk, yedek = 'Sınır') {
  const d = Number(dk);
  if (!Number.isFinite(d) || d <= 0) return yedek;
  if (d % 10080 === 0) return d === 10080 ? 'Haftalık' : `${d / 10080} haftalık`;
  if (d % 1440 === 0) return d === 1440 ? 'Günlük' : `${d / 1440} günlük`;
  if (d % 60 === 0) return `${d / 60} saatlik sınır`;
  return `${d} dakikalık sınır`;
}

const yuzdeYap = (x) => { if (x == null || x === '') return null; const n = Number(x); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null; };

// Codex basliklari (Headers ya da duz nesne) -> satirlar; hic yoksa null
export function codexBasliklari(h, now = Date.now()) {
  const al = (k) => (typeof h?.get === 'function' ? h.get(k) : h?.[k]) ?? null;
  const satirlar = [];
  for (const [ad, yedek] of [['primary', '5 saatlik sınır'], ['secondary', 'Haftalık']]) {
    const yuzde = yuzdeYap(al(`x-codex-${ad}-used-percent`));
    if (yuzde == null) continue;
    const resetAt = Number(al(`x-codex-${ad}-reset-at`));
    const resetSn = Number(al(`x-codex-${ad}-reset-after-seconds`));
    const sifirlanma = Number.isFinite(resetAt) && resetAt > 0 ? resetAt * 1000 : Number.isFinite(resetSn) ? now + resetSn * 1000 : null;
    satirlar.push({ ad: pencereAdi(al(`x-codex-${ad}-window-minutes`), yedek), yuzde, sifirlanma });
  }
  return satirlar.length ? satirlar : null;
}

// Akistaki { type: 'codex.rate_limits', rate_limits: { primary: { used_percent, window_minutes, resets_at|reset_after_seconds } } }
export function codexOlayi(j, now = Date.now()) {
  const r = j?.rate_limits || j?.rateLimits;
  if (!r) return null;
  const satirlar = [];
  for (const [ad, yedek] of [['primary', '5 saatlik sınır'], ['secondary', 'Haftalık']]) {
    const o = r[ad];
    const yuzde = yuzdeYap(o?.used_percent);
    if (!o || yuzde == null) continue;
    const at = Number(o.resets_at);
    const sn = Number(o.reset_after_seconds ?? o.resets_in_seconds);
    satirlar.push({ ad: pencereAdi(o.window_minutes, yedek), yuzde, sifirlanma: Number.isFinite(at) && at > 0 ? at * 1000 : Number.isFinite(sn) ? now + sn * 1000 : null });
  }
  return satirlar.length ? satirlar : null;
}

// Ollama /api/balance: kalan yuzde -> kullanilan
export function ollamaSatirlari(bakiye) {
  if (!bakiye) return null;
  const satirlar = [];
  const ekle = (o, ad) => {
    if (!o || !Number.isFinite(Number(o.kalanYuzde))) return;
    const t = o.sifirlanma ? Date.parse(o.sifirlanma) : NaN;
    satirlar.push({ ad, yuzde: yuzdeYap(100 - Number(o.kalanYuzde)), sifirlanma: Number.isFinite(t) ? t : null });
  };
  ekle(bakiye.oturum, 'Oturum sınırı');
  ekle(bakiye.hafta, 'Haftalık');
  return satirlar.length ? satirlar : null;
}

export function kaydet(saglayici, satirlar, now = Date.now()) {
  if (!saglayici || !Array.isArray(satirlar) || !satirlar.length) return;
  son.set(saglayici, { ts: now, satirlar });
}

// Bilinen butun saglayicilarin son gorulen sinirlari: [{ saglayici, ts, satirlar }]
export function hepsi() { return [...son].map(([saglayici, v]) => ({ saglayici, ...v })); }
export function sifirla() { son.clear(); }
