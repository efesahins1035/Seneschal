// GitHub Copilot aboneligi ile model. Kaynak: openclaw/openclaw extensions/github-copilot (login.ts, runtime-auth.ts,
// runtime-identity.ts, src/agents/copilot-dynamic-headers.ts), 2026-11-28.
//   Giris (GitHub cihaz akisi): POST https://github.com/login/device/code {client_id, scope: read:user}
//     -> { device_code, user_code, verification_uri, interval, expires_in }; sahibi github.com/login/device'ta kodu girer.
//     POST https://github.com/login/oauth/access_token {client_id, device_code, grant_type: device_code}
//     -> authorization_pending | slow_down (+5 sn) | expired_token | access_denied | { access_token }
//   Hesap: GET https://api.github.com/copilot_internal/user (Bearer GitHub izni) -> endpoints.api (varsayilan
//     https://api.individual.githubcopilot.com). Eski /copilot_internal/v2/token degisimi artik kullanilmiyor:
//     GitHub izni dogrudan Copilot API'ye gider.
//   Model: POST {api}/chat/completions (OpenAI uyumlu); basliklar Copilot istemci kimligi.
// Seneschal sifreyi gormez: sahibi tarayicida kendisi onaylar. Izin Ayarlar'da sifreli (oauth.copilot).
// Risk: GitHub resmi olarak yalniz kendi istemcilerini ve OpenCode'u destekliyor; kosullar degisirse kesilebilir.
// Kota abonelikle ortak; ucretli ("premium") istek sayisi modele gore degisir.

export const COPILOT = {
  clientId: 'Iv1.b507a08c87ecfe98',
  github: 'https://github.com',
  api: 'https://api.github.com',
  copilotApi: 'https://api.individual.githubcopilot.com',
};
// Copilot istemci kimligi (OpenClaw'in kullandigi degerler)
export const KIMLIK_BASLIKLARI = {
  'Editor-Version': 'vscode/1.107.0',
  'Editor-Plugin-Version': 'copilot-chat/0.35.0',
  'User-Agent': 'GitHubCopilotChat/0.35.0',
  'Copilot-Integration-Id': 'vscode-chat',
  'Openai-Organization': 'github-copilot',
};

// Izin deposu: app.js ayarlara baglar ({ oku, yaz }); testlerde bellekte
let depo = null;
export function copilotDeposu(d) { depo = d; }
export function copilotKimlik() {
  try { const s = depo?.oku?.(); return s ? JSON.parse(s) : null; } catch { return null; }
}
function kimlikYaz(k) { depo?.yaz?.(k ? JSON.stringify(k) : ''); }

const form = (o) => ({ method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString(), signal: AbortSignal.timeout(30e3) });

// API adresi yalniz Copilot'un kendi alan adlarindan kabul edilir (izin baska yere gitmesin)
export function guvenliApi(u) {
  try {
    const url = new URL(String(u));
    const h = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    if (h !== 'copilot-proxy.githubusercontent.com' && !h.endsWith('.githubcopilot.com')) return null;
    return url.href.replace(/\/+$/, '');
  } catch { return null; }
}

// ---------- Cihaz kodu girisi ----------
export async function cihazKoduIste({ github = COPILOT.github, fetchImpl = fetch } = {}) {
  const r = await fetchImpl(`${github}/login/device/code`, form({ client_id: COPILOT.clientId, scope: 'read:user' }));
  if (r.status === 429) throw new Error('GitHub çok fazla giriş denemesi gördü; biraz sonra dene.');
  if (!r.ok) throw new Error(`GitHub giriş isteği başarısız (HTTP ${r.status}).`);
  const j = await r.json();
  if (!j.device_code || !j.user_code) throw new Error('GitHub beklenmeyen giriş cevabı verdi.');
  return { url: `${github}/login/device`, kod: String(j.user_code).trim(), id: j.device_code, aralik: Math.max(1, Number(j.interval) || 5), sureMs: Math.max(60e3, (Number(j.expires_in) || 900) * 1000) };
}

// Sahibi onaylayana kadar bekler; onaylaninca GitHub iznini alir, Copilot hesabini dogrular ve kimligi dondurur
export async function cihazKoduBekle(c, { github = COPILOT.github, api = COPILOT.api, fetchImpl = fetch, signal, bekle = (ms) => new Promise((res) => setTimeout(res, ms)) } = {}) {
  const bas = Date.now();
  let aralik = c.aralik * 1000;
  for (;;) {
    if (signal?.aborted) throw new Error('Giriş iptal edildi.');
    await bekle(aralik);
    if (signal?.aborted) throw new Error('Giriş iptal edildi.');
    const r = await fetchImpl(`${github}/login/oauth/access_token`, form({ client_id: COPILOT.clientId, device_code: c.id, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }));
    if (!r.ok) throw new Error(`GitHub girişi başarısız (HTTP ${r.status}).`);
    const j = await r.json();
    if (j.access_token) return hesapDogrula(j.access_token, { api, fetchImpl });
    if (j.error === 'authorization_pending') { /* bekliyor */ }
    else if (j.error === 'slow_down') aralik = Math.max(aralik + 5000, (Number(j.interval) || 0) * 1000);
    else if (j.error === 'expired_token') throw new Error('Kodun süresi doldu; yeniden dene.');
    else if (j.error === 'access_denied') throw new Error('Giriş GitHub\'da reddedildi.');
    else throw new Error(`GitHub girişi başarısız (${j.error || 'bilinmeyen hata'}).`);
    if (Date.now() - bas >= c.sureMs) throw new Error('Kodun süresi doldu; yeniden dene.');
  }
}

// GitHub izniyle Copilot hesabini okur: abonelik yoksa giris tamamlanmaz
export async function hesapDogrula(token, { api = COPILOT.api, fetchImpl = fetch } = {}) {
  const h = { Accept: 'application/json', Authorization: `Bearer ${token}` };
  const r = await fetchImpl(`${api}/copilot_internal/user`, { headers: h, signal: AbortSignal.timeout(30e3) });
  if (r.status === 401) throw new Error('GitHub izni geçersiz; yeniden giriş yap.');
  if (r.status === 403 || r.status === 404) throw new Error('Bu GitHub hesabında Copilot aboneliği görünmüyor.');
  if (!r.ok) throw new Error(`Copilot hesabı okunamadı (HTTP ${r.status}).`);
  const j = await r.json();
  const apiAdres = j.endpoints?.api ? guvenliApi(j.endpoints.api) : COPILOT.copilotApi;
  if (!apiAdres) throw new Error('Copilot beklenmeyen bir API adresi bildirdi; bağlanmadım.');
  let login = j.login || '';
  if (!login) { try { const u = await fetchImpl(`${api}/user`, { headers: h, signal: AbortSignal.timeout(15e3) }); if (u.ok) login = (await u.json()).login || ''; } catch { /* ad yok */ } }
  return { access: token, api: apiAdres, login, plan: j.copilot_plan || j.access_type_sku || '' };
}

// ---------- Giris yoneticisi (web kullanir) ----------
// durum: { durum: 'yok'|'bekliyor'|'bagli'|'hata', url, kod, hata, email }
export function copilotGiris({ fetchImpl = fetch, github = COPILOT.github, api = COPILOT.api, onDegisti = () => {}, bekle } = {}) {
  let bekleyen = null;
  let hata = null;
  const durum = () => {
    const k = copilotKimlik();
    if (bekleyen) return { durum: 'bekliyor', url: bekleyen.url, kod: bekleyen.kod };
    if (k?.access) return { durum: 'bagli', email: k.login ? `@${k.login}` : '', plan: k.plan || '' };
    return hata ? { durum: 'hata', hata } : { durum: 'yok' };
  };
  return {
    durum,
    async basla() {
      bekleyen?.ac.abort();
      hata = null;
      const c = await cihazKoduIste({ github, fetchImpl });
      const ac = new AbortController();
      const b = { url: c.url, kod: c.kod, ac };
      bekleyen = b;
      cihazKoduBekle(c, { github, api, fetchImpl, signal: ac.signal, ...(bekle ? { bekle } : {}) })
        .then((k) => { if (bekleyen !== b) return; bekleyen = null; kimlikYaz(k); onDegisti('giris'); })
        .catch((e) => { if (bekleyen !== b) return; bekleyen = null; hata = e.message; onDegisti('hata'); });
      return durum();
    },
    vazgec() { bekleyen?.ac.abort(); bekleyen = null; return durum(); },
    cikis() { bekleyen?.ac.abort(); bekleyen = null; hata = null; kimlikYaz(null); onDegisti('cikis'); return durum(); },
  };
}

