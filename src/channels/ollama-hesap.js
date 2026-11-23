// Ollama hesap kullanimi (bulut): https://ollama.com/api/usage ve /api/balance (docs/cloud/usage.mdx).
// Anahtar: Ayarlar > Model > Ollama API anahtari (ollama.com'dan). Hiz siniri dakikada 10 istek: sonuc 5 dk onbellekte.
const ONBELLEK_MS = 5 * 60e3;
let son = { anahtar: null, ts: 0, veri: null };

export function hesapSifirla() { son = { anahtar: null, ts: 0, veri: null }; }

export async function hesapBilgisi(anahtar, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!anahtar) return null;
  if (son.anahtar === anahtar && now - son.ts < ONBELLEK_MS) return son.veri;
  const al = async (yol) => {
    const r = await fetchImpl(`https://ollama.com${yol}`, { headers: { Authorization: `Bearer ${anahtar}` }, signal: AbortSignal.timeout(8000) });
    if (r.status === 401 || r.status === 403) throw new Error('Ollama anahtarı geçersiz');
    if (r.status === 429) throw new Error('Ollama: çok sık soruldu, biraz sonra');
    if (!r.ok) throw new Error(`Ollama hesabı: HTTP ${r.status}`);
    return r.json();
  };
  let veri;
  try {
    const [k, b] = await Promise.all([al('/api/usage?range=24h'), al('/api/balance')]);
    const t = k?.totals || {};
    const yuzde = (o) => (o && Number.isFinite(Number(o.remaining_percent)) ? { kalanYuzde: Number(o.remaining_percent), sifirlanma: o.resets_at || null } : null);
    veri = {
      gun: { istek: t.request_count ?? null, girdi: t.input_tokens ?? null, onbellek: t.cached_input_tokens ?? null, cikti: t.output_tokens ?? null, usd: t.usage_usd ?? null },
      bakiye: {
        dahil: b?.included ? { usd: b.included.balance_usd ?? null, hak: b.included.allowance_usd ?? null, bitis: b.included.period?.until || null } : null,
        alinan: b?.purchased?.balance_usd ?? null,
        oturum: yuzde(b?.session),
        hafta: yuzde(b?.weekly),
      },
      hata: null,
    };
  } catch (e) {
    veri = { hata: e.message };
  }
  son = { anahtar, ts: now, veri };
  return veri;
}
