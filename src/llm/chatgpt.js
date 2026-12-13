// ChatGPT aboneligi ile model (OpenAI Codex'in "Sign in with ChatGPT" akisi). Kaynak: openai/codex
// codex-rs/login/src/device_code_auth.rs, auth/manager.rs, oauth/client.rs; model-provider-info (CHATGPT_CODEX_BASE_URL).
//   Giris (cihaz kodu): POST {auth}/api/accounts/deviceauth/usercode {client_id} -> { device_auth_id, user_code, interval }
//     sahibi {auth}/codex/device adresinde kodu girer; POST .../deviceauth/token {device_auth_id, user_code} 403/404 = bekliyor,
//     200 = { authorization_code, code_verifier } -> POST {auth}/oauth/token (form, authorization_code, PKCE)
//   Yenileme: POST {auth}/oauth/token (JSON, refresh_token). Yenileme izni tek kullanimlik: yenisi hemen saklanir.
//   Model: POST https://chatgpt.com/backend-api/codex/responses (Responses API, yalniz akis, store:false),
//     basliklar: Authorization, chatgpt-account-id (erisim izninin "https://api.openai.com/auth" iddiasindan), OpenAI-Beta.
// Seneschal sifreyi hic gormez: sahibi tarayicida kendisi onaylar. Izinler Ayarlar'da sifreli (oauth.chatgpt).
// Risk: bu giris resmi olarak Codex icindir; kosullar degisirse kesilebilir; kota abonelikle paylasilir.

import { istekGovdesi } from './govde.js';
import * as sinirlar from '../core/sinirlar.js';
import { randomUUID } from 'node:crypto';
import { ayar } from '../core/ayar.js';

export const CHATGPT = {
  clientId: 'app_EMoamEEZ73f0CkXaXp7hrann',
  auth: 'https://auth.openai.com',
  api: 'https://chatgpt.com/backend-api/codex',
  model: 'gpt-6.2-sol',
};
const CLAIM = 'https://api.openai.com/auth';
const YENILE_PAY_MS = 5 * 60e3; // Codex gibi: bitmesine 5 dk kala yenile

const zamanOrani = () => (Number(ayar('model.zamanAsimiSn')) || 180) / 180;
const dusunme = () => { const v = ayar('model.dusunme'); return v === 'hizli' || v === 'derin' ? v : 'normal'; };

export function jwtGovde(t) {
  try { return JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString('utf8')); } catch { return null; }
}

// Token cevabindan saklanacak kimlik: { access, refresh, expires, accountId, email, plan }
export function kimlikCikar(j, onceki = {}) {
  const access = j.access_token || onceki.access;
  const govde = jwtGovde(access) || {};
  const kimlik = jwtGovde(j.id_token) || {};
  const a = govde[CLAIM] || kimlik[CLAIM] || {};
  const expires = j.expires_in ? Date.now() + Number(j.expires_in) * 1000 : govde.exp ? govde.exp * 1000 : Date.now() + 3600e3;
  return {
    access,
    refresh: j.refresh_token || onceki.refresh,
    expires,
    accountId: a.chatgpt_account_id || onceki.accountId || '',
    email: kimlik.email || govde['https://api.openai.com/profile']?.email || onceki.email || '',
    plan: a.chatgpt_plan_type || onceki.plan || '',
  };
}

// Izin deposu: app.js ayarlara baglar ({ oku, yaz }); testlerde bellekte
let depo = null;
export function chatgptDeposu(d) { depo = d; }
export function chatgptKimlik() {
  try { const s = depo?.oku?.(); return s ? JSON.parse(s) : null; } catch { return null; }
}
function kimlikYaz(k) { depo?.yaz?.(k ? JSON.stringify(k) : ''); }

async function jsonVeyaMetin(r) { const t = await r.text(); try { return JSON.parse(t); } catch { return { _metin: t }; } }

// ---------- Cihaz kodu girisi ----------
export async function cihazKoduIste({ auth = CHATGPT.auth, fetchImpl = fetch } = {}) {
  const r = await fetchImpl(`${auth}/api/accounts/deviceauth/usercode`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: CHATGPT.clientId }), signal: AbortSignal.timeout(20e3),
  });
  if (r.status === 404) throw new Error('ChatGPT cihaz kodu girişi kapalı.');
  if (!r.ok) throw new Error(`ChatGPT giriş isteği başarısız (HTTP ${r.status}).`);
  const j = await r.json();
  const kod = j.user_code || j.usercode;
  if (!j.device_auth_id || !kod) throw new Error('ChatGPT beklenmeyen giriş cevabı verdi.');
  return { url: `${auth}/codex/device`, kod, id: j.device_auth_id, aralik: Math.max(1, Number(j.interval) || 5) };
}

// Sahibi onaylayana kadar bekler (en fazla 15 dk); onaylaninca izinleri alir ve dondurur
export async function cihazKoduBekle(c, { auth = CHATGPT.auth, fetchImpl = fetch, signal, sureMs = 15 * 60e3, bekle = (ms) => new Promise((res) => setTimeout(res, ms)) } = {}) {
  const bas = Date.now();
  let aralik = c.aralik * 1000;
  for (;;) {
    if (signal?.aborted) throw new Error('Giriş iptal edildi.');
    const r = await fetchImpl(`${auth}/api/accounts/deviceauth/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device_auth_id: c.id, user_code: c.kod }), signal: AbortSignal.timeout(20e3),
    });
    if (r.ok) {
      const j = await r.json();
      if (!j.authorization_code || !j.code_verifier) throw new Error('ChatGPT beklenmeyen onay cevabı verdi.');
      return izinAl({ code: j.authorization_code, verifier: j.code_verifier, auth, fetchImpl });
    }
    const j = await jsonVeyaMetin(r);
    const kodu = typeof j.error === 'object' ? j.error?.code : j.error;
    if (r.status === 403 || r.status === 404 || kodu === 'deviceauth_authorization_pending') { /* bekliyor */ }
    else if (kodu === 'slow_down') aralik += 5000;
    else throw new Error(`ChatGPT girişi başarısız (HTTP ${r.status}).`);
    if (Date.now() - bas >= sureMs) throw new Error('Kodun süresi doldu; yeniden dene.');
    await bekle(aralik);
  }
}

async function izinAl({ code, verifier, auth, fetchImpl }) {
  const r = await fetchImpl(`${auth}/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: CHATGPT.clientId, code, redirect_uri: `${auth}/deviceauth/callback`, code_verifier: verifier }).toString(),
    signal: AbortSignal.timeout(30e3),
  });
  if (!r.ok) throw new Error(`ChatGPT izin değişimi başarısız (HTTP ${r.status}).`);
  const k = kimlikCikar(await r.json());
  if (!k.access || !k.refresh) throw new Error('ChatGPT izin vermedi.');
  if (!k.accountId) throw new Error('ChatGPT hesabı bulunamadı; abonelik açık mı?');
  return k;
}

export async function izinYenile(k, { auth = CHATGPT.auth, fetchImpl = fetch } = {}) {
  const r = await fetchImpl(`${auth}/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'refresh_token', client_id: CHATGPT.clientId, refresh_token: k.refresh }), signal: AbortSignal.timeout(45e3),
  });
  if (!r.ok) {
    const j = await jsonVeyaMetin(r);
    const kodu = typeof j.error === 'object' ? j.error?.code : j.error;
    const e = new Error(r.status === 400 || r.status === 401 || /refresh_token|invalid_grant/.test(String(kodu)) ? 'ChatGPT oturumu sona erdi; yeniden giriş yap (Ayarlar → Model).' : `ChatGPT izni yenilenemedi (HTTP ${r.status}).`);
    e.oturumBitti = r.status === 400 || r.status === 401;
    throw e;
  }
  return kimlikCikar(await r.json(), k);
}

// ---------- Saglayici ----------
export class ChatGPTProvider {
  constructor({ model, fastModel, codeModel, api = CHATGPT.api, auth = CHATGPT.auth, timeoutMs, idleMs, fetchImpl = (...a) => fetch(...a) } = {}) {
    Object.assign(this, { api: api.replace(/\/$/, ''), auth, timeoutMs, idleMs, fetch: fetchImpl });
    this.model = model || CHATGPT.model;
    this.fastModel = fastModel || this.model;
    this.codeModel = codeModel || this.model;
    this.name = `chatgpt:${this.model}`;
    this.oturum = randomUUID(); // onbellek anahtari: ayni surecte ayni onek tekrar kullanilir
  }

  modelFor(role, deep = true) {
    const d = dusunme();
    if (d === 'hizli' && (role === 'sohbet' || role === 'arka' || (!role && deep))) role = 'hizli';
    if (d === 'derin' && role === 'arka') role = 'sohbet';
    if (role === 'kod') return this.codeModel;
    if (role === 'arka' || role === 'hizli' || (!role && !deep)) return this.fastModel;
    return this.model;
  }

  // Gecerli erisim izni; bitmek uzereyse yeniler ve yenisini saklar (yenileme izni tek kullanimlik)
  async izin({ zorla = false } = {}) {
    const k = chatgptKimlik();
    if (!k?.access) throw new Error('ChatGPT ile giriş yapılmamış (Ayarlar → Model).');
    if (!zorla && k.expires - Date.now() > YENILE_PAY_MS) return k;
    this.yenileniyor ||= izinYenile(k, { auth: this.auth, fetchImpl: this.fetch })
      .then((y) => { kimlikYaz(y); return y; })
      .finally(() => { this.yenileniyor = null; });
    return this.yenileniyor;
  }

  basliklar(k) {
    return {
      Authorization: `Bearer ${k.access}`, 'chatgpt-account-id': k.accountId, 'OpenAI-Beta': 'responses=experimental',
      originator: 'seneschal', 'session-id': this.oturum, accept: 'text/event-stream', 'content-type': 'application/json',
    };
  }

  async health() {
    let k;
    try { k = await this.izin(); } catch (e) { return { ok: false, error: e.message }; }
    try {
      const r = await this.fetch(`${this.api}/models?client_version=1.0.0`, { headers: this.basliklar(k), signal: AbortSignal.timeout(10e3) });
      if (r.status === 401 || r.status === 403) return { ok: false, error: 'ChatGPT oturumu geçersiz; yeniden giriş yap.' };
      if (!r.ok) return { ok: true }; // liste alinamadi; cagri yine denenebilir
      const j = await r.json();
      const models = (j.models || j.data || []).map((m) => m.slug || m.id).filter(Boolean).sort();
      const eksik = [this.model, this.fastModel, this.codeModel].filter((m, i, a) => a.indexOf(m) === i && models.length && !models.includes(m));
      if (eksik.length) return { ok: false, error: `ChatGPT hesabında "${eksik.join('", "')}" modeli yok; listeden birini seç.`, models };
      return { ok: true, models };
    } catch (e) { return { ok: false, error: `ChatGPT'ye ulaşılamıyor: ${e.message}` }; }
  }

  // Ortak mesaj bicimi -> Responses API girdisi
  girdi(system, messages) {
    const input = [{ type: 'message', role: 'developer', content: [{ type: 'input_text', text: String(system || '') }] }];
    for (const m of messages) {
      if (m.role === 'tool') input.push({ type: 'function_call_output', call_id: m.toolCallId, output: String(m.content ?? '') });
      else if (m.role === 'assistant') {
        if (m.content) input.push({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: m.content }] });
        for (const t of m.toolCalls || []) input.push({ type: 'function_call', call_id: t.id, name: t.name, arguments: JSON.stringify(t.args || {}) });
      } else {
        input.push({ type: 'message', role: 'user', content: [{ type: 'input_text', text: String(m.content ?? '') }, ...(m.images || []).map((i) => ({ type: 'input_image', image_url: `data:${i.mime};base64,${i.data}` }))] });
      }
    }
    return input;
  }

  // Gecici sunucu hatasi ("Our servers are currently overloaded", server_error) cevap akisinin icinde gelir (HTTP 200):
  // henuz metin uretilmediyse kisa bekleyip yeniden denenir (Burak: ilk denemede pes edildi, cevap 19 saat sonra geldi)
  async chat(o = {}) {
    const bekle = this.yenidenDeneMs ?? [3000, 8000, 20000];
    let metinGeldi = false;
    const onText = o.onText ? (t) => { metinGeldi = true; o.onText(t); } : undefined;
    for (let i = 0; ; i++) {
      try {
        return await this.chatTek({ ...o, onText });
      } catch (e) {
        const gecici = /overloaded|server_error|temporarily|try again later|service unavailable|internal error/i.test(e.message) && !/kullanım sınırı|usage_limit/i.test(e.message);
        if (!gecici || metinGeldi || i >= bekle.length || o.signal?.aborted) throw e;
        await new Promise((r) => setTimeout(r, bekle[i]));
      }
    }
  }

  async chatTek({ system, messages, tools = [], deep = true, role, signal, onText, onThink }) {
    const body = istekGovdesi({
      model: this.modelFor(role, deep),
      stream: true,
      store: false, // arka uc store:true'yu reddeder
      input: this.girdi(system, messages),
      ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters, strict: false })) } : {}),
      tool_choice: 'auto',
      parallel_tool_calls: true,
      reasoning: { effort: dusunme() === 'hizli' ? 'low' : dusunme() === 'derin' && deep ? 'high' : deep ? 'medium' : 'low', summary: 'auto' },
      prompt_cache_key: this.oturum,
    });
    const ac = new AbortController();
    const kes = (why) => ac.abort(new Error(why));
    const toplamMs = this.timeoutMs ?? 240e3 * zamanOrani();
    const sessizMs = this.idleMs ?? 60e3 * zamanOrani();
    const total = setTimeout(() => kes(`Model ${Math.round(toplamMs / 1000)} sn içinde bitiremedi`), toplamMs);
    let idle = null;
    const kick = () => { clearTimeout(idle); idle = setTimeout(() => kes(`Model ${Math.round(sessizMs / 1000)} sn yanıt vermedi`), sessizMs); };
    signal?.addEventListener('abort', () => kes('İptal edildi'), { once: true });
    try {
      kick();
      let k = await this.izin();
      const gonder = () => this.fetch(`${this.api}/responses`, { method: 'POST', headers: this.basliklar(k), body, signal: ac.signal });
      let res = await gonder();
      if (res.status === 401) { k = await this.izin({ zorla: true }); res = await gonder(); }
      for (let i = 0; !res.ok && [500, 502, 503].includes(res.status) && i < 2; i++) { await new Promise((r) => setTimeout(r, 2000 * (i + 1))); res = await gonder(); }
      if (!res.ok) {
        const t = (await res.text()).slice(0, 300);
        if (res.status === 429 || /usage_limit_reached|usage_not_included/.test(t)) throw new Error(`ChatGPT HTTP ${res.status}: abonelik kullanım sınırı doldu. ${t}`);
        throw new Error(`ChatGPT HTTP ${res.status}: ${t}`);
      }
      // Plan siniri (5 saatlik / haftalik) cevabin basliklarinda gelir (core/sinirlar.js)
      try { sinirlar.kaydet('ChatGPT', sinirlar.codexBasliklari(res.headers)); } catch { /* baslik yoksa gosterge bos kalir */ }
      return await this.oku(res, { kick, onText, onThink });
    } catch (e) {
      throw ac.signal.aborted && ac.signal.reason instanceof Error ? ac.signal.reason : e;
    } finally { clearTimeout(total); clearTimeout(idle); }
  }

  // SSE akisi: metin parcalari, dusunce ozeti, arac cagrilari, sonda kullanim
  async oku(res, { kick, onText, onThink }) {
    let content = '';
    let thinking = '';
    const calls = [];
    let usage = null;
    let yarim = null; // response.incomplete: cikti siniri ya da icerik filtresi metni kesti
    const olay = (j) => {
      switch (j.type) {
        case 'response.output_text.delta': content += j.delta || ''; onText?.(j.delta || ''); break;
        case 'response.reasoning_summary_text.delta': case 'response.reasoning_text.delta': thinking += j.delta || ''; onThink?.(j.delta || ''); break;
        case 'response.output_item.done':
          if (j.item?.type === 'function_call') calls.push(j.item);
          break;
        case 'response.incomplete': yarim = j.response?.incomplete_details?.reason || 'bilinmiyor'; usage = j.response?.usage || usage; break;
        case 'response.completed': case 'response.done': usage = j.response?.usage || usage; break;
        case 'codex.rate_limits': try { sinirlar.kaydet('ChatGPT', sinirlar.codexOlayi(j)); } catch { /* */ } break;
        case 'response.failed': throw new Error(`ChatGPT: ${j.response?.error?.message || 'cevap başarısız'}`);
        case 'error': throw new Error(`ChatGPT: ${j.message || j.error?.message || j.code || 'hata'}`);
        default: break;
      }
    };
    const satir = (blok) => {
      const data = blok.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
      if (!data || data === '[DONE]') return;
      let j; try { j = JSON.parse(data); } catch { return; }
      olay(j);
    };
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      kick();
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
        const blok = buf.slice(0, i);
        buf = buf.slice(i).replace(/^\r?\n\r?\n/, '');
        satir(blok);
      }
    }
    if ((buf + dec.decode()).trim()) satir(buf);
    const toolCalls = calls.map((c, n) => {
      let args = c.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args || '{}'); } catch { args = { _raw: args }; } }
      return { id: c.call_id || c.id || `c${Date.now()}_${n}`, name: c.name, args };
    });
    return { content: content.trim(), toolCalls, thinking: thinking.trim(), kullanim: kullanimResponses(usage), ...(yarim ? { yarim } : {}) };
  }
}

// Responses API kullanimi: input_tokens onbellegi icerir (input_tokens_details.cached_tokens alt kirilim)
export function kullanimResponses(u) {
  const g = Number(u?.input_tokens);
  if (!u || !Number.isFinite(g)) return null;
  const c = Number(u.output_tokens);
  return { girdi: g, cikti: Number.isFinite(c) ? c : null, onbellek: Number(u.input_tokens_details?.cached_tokens) || 0 };
}

// ---------- Giris yoneticisi (web ve kurulum sihirbazi kullanir) ----------
// durum: { durum: 'yok'|'bekliyor'|'bagli'|'hata', url, kod, hata, email, plan }
export function chatgptGiris({ fetchImpl = fetch, auth = CHATGPT.auth, onDegisti = () => {}, bekle } = {}) {
  let bekleyen = null; // { url, kod, ac }
  let hata = null;
  const durum = () => {
    const k = chatgptKimlik();
    if (bekleyen) return { durum: 'bekliyor', url: bekleyen.url, kod: bekleyen.kod };
    if (k?.access) return { durum: 'bagli', email: k.email || '', plan: k.plan || '' };
    return hata ? { durum: 'hata', hata } : { durum: 'yok' };
  };
  return {
    durum,
    async basla() {
      bekleyen?.ac.abort();
      hata = null;
      const c = await cihazKoduIste({ auth, fetchImpl });
      const ac = new AbortController();
      const b = { url: c.url, kod: c.kod, ac };
      bekleyen = b;
      cihazKoduBekle(c, { auth, fetchImpl, signal: ac.signal, ...(bekle ? { bekle } : {}) })
        .then((k) => { if (bekleyen !== b) return; bekleyen = null; kimlikYaz(k); onDegisti('giris'); })
        .catch((e) => { if (bekleyen !== b) return; bekleyen = null; hata = e.message; onDegisti('hata'); });
      return durum();
    },
    vazgec() { bekleyen?.ac.abort(); bekleyen = null; return durum(); },
    cikis() { bekleyen?.ac.abort(); bekleyen = null; hata = null; kimlikYaz(null); onDegisti('cikis'); return durum(); },
  };
}
