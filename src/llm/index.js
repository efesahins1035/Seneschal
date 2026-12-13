// Model saglayicilari. Ortak bicim:
//   chat({ system, messages, tools, deep }) -> { content, toolCalls: [{ id, name, args }] }
//   messages: [{ role: 'user'|'assistant'|'tool', content, toolCalls?, toolCallId?, name? }]
//   tools:    [{ name, description, parameters (JSON Schema) }]
// deep=false: dikkat katmani (hizli/ucuz), deep=true: muhakeme (guclu).

import { istekGovdesi } from './govde.js';
import { ayar } from '../core/ayar.js';
import { baglamKaydet } from '../core/olcum.js';
import { log } from '../core/log.js';
import { ChatGPTProvider, chatgptKimlik } from './chatgpt.js';
import { COPILOT, KIMLIK_BASLIKLARI, copilotKimlik } from './copilot.js';

export { ChatGPTProvider } from './chatgpt.js';

// Ayarlar > Model: zaman asimi (sn, 180 = eski varsayilanlar) ve dusunme derinligi; cagri aninda okunur
const zamanOrani = () => (Number(ayar('model.zamanAsimiSn')) || 180) / 180;
const dusunme = () => { const v = ayar('model.dusunme'); return v === 'hizli' || v === 'derin' ? v : 'normal'; };
// hizli: sohbet ve arka plan hizli modelde (kod ve gorsel modeline dokunmaz); derin: arka plan isleri de ana modelde
function etkinRol(role, deep) {
  const d = dusunme();
  if (d === 'hizli' && (role === 'sohbet' || role === 'arka' || (!role && deep))) return 'hizli';
  if (d === 'derin' && role === 'arka') return 'sohbet';
  return role;
}
// Ollama baglam penceresi (yerel modeller): asilirsa Ollama metni SESSIZCE kirpar; olcum bunu isaretler.
// Bulut modelleri (":cloud") num_ctx'i yok sayar (olculdu: 32768 verilip 45.019 token islendi); onlarda pencere
// modelin kendi siniridir (/api/show context_length; glm-5.3:cloud 1.048.576).
export const OLLAMA_PENCERE = 32768;
export const bulutMu = (model) => /:cloud$/i.test(String(model || ''));
const VARSAYILAN_MS = { idleMs: 60e3, streamMs: 240e3, deepMs: 180e3, fastMs: 90e3 };


export class OllamaProvider {
  // idleMs: akista sessizlik siniri; streamMs/deepMs/fastMs: toplam sinir (akisli / akissiz derin / akissiz hizli)
  // Roller: sohbet (sahibiyle konusma), kod (kodlama modu), arka (olay, ic ses, yansitma), hizli (suzme, ozet).
  // fastModel arka plan ve hizli islerde, codeModel kodlama modunda; verilmezse ana model.
  constructor({ url = 'http://127.0.0.1:11434', model = 'glm-5.3:cloud', fastModel, codeModel, visionModel, idleMs, streamMs, deepMs, fastMs } = {}) {
    this.codeModel = codeModel || model;
    this.visionModel = visionModel || model; // gorsel iceren mesajlar (gormeyen modelde gorsel yok sayilir)
    this.sabit = { idleMs, streamMs, deepMs, fastMs }; // verilenler ayari ezer; verilmeyenler zamanAsimiSn ile olceklenir
    Object.assign(this, { idleMs: idleMs ?? VARSAYILAN_MS.idleMs, streamMs: streamMs ?? VARSAYILAN_MS.streamMs, deepMs: deepMs ?? VARSAYILAN_MS.deepMs, fastMs: fastMs ?? VARSAYILAN_MS.fastMs });
    this.url = url.replace(/\/$/, '');
    this.model = model;
    this.fastModel = fastModel || model;
    this.name = `ollama:${model}`;
  }

  async health() {
    try {
      const r = await fetch(`${this.url}/api/tags`, { signal: AbortSignal.timeout(5000) });
      const names = ((await r.json()).models || []).map((m) => m.name);
      // /api/tags adlari etiketle doner (qwen3:latest); etiketsiz ad ':latest' sayilir
      const etiketli = this.model.includes(':') ? this.model : `${this.model}:latest`;
      if (!names.includes(this.model) && !names.includes(etiketli)) return { ok: false, error: `Ollama açık ama "${this.model}" modeli yüklü değil.`, models: names };
      return { ok: true, models: names };
    } catch { return { ok: false, error: `Ollama'ya ulaşılamıyor (${this.url}). Ollama açık mı?` }; }
  }

  // onText verilirse cevap parca parca akar (sahibi beklemesin); onThink: modelin dusuncesi (glm-5.3 ayri alanda verir)
  modelFor(role, deep = true) {
    role = etkinRol(role, deep);
    if (role === 'kod') return this.codeModel;
    if (role === 'gorsel') return this.visionModel;
    if (role === 'arka' || role === 'hizli') return this.fastModel;
    if (role === 'sohbet') return this.model;
    return deep ? this.model : this.fastModel;
  }

  async chat({ system, messages, tools = [], deep = true, role, signal, onText, onThink }) {
    const msgs = [{ role: 'system', content: system }];
    for (const m of messages) {
      if (m.role === 'tool') msgs.push({ role: 'tool', content: m.content, tool_name: m.name });
      else if (m.role === 'assistant') {
        msgs.push({ role: 'assistant', content: m.content || '', tool_calls: (m.toolCalls || []).map((t) => ({ function: { name: t.name, arguments: t.args } })) });
      } else msgs.push({ role: 'user', content: m.content, ...(m.images?.length ? { images: m.images.map((i) => i.data) } : {}) });
    }
    const stream = typeof onText === 'function' || typeof onThink === 'function';
    const body = istekGovdesi({
      model: this.modelFor(role, deep),
      messages: msgs,
      tools: tools.map((t) => ({ type: 'function', function: t })),
      stream,
      // glm-5.3: think kapaliyken dusuncesini cevaba karistiriyor
      think: true,
      options: { temperature: dusunme() === 'hizli' ? 0.1 : dusunme() === 'derin' && deep ? 0.5 : deep ? 0.4 : 0.1, num_ctx: OLLAMA_PENCERE },
    });
    // Zaman siniri: takilan tek bir cagri zihni dakikalarca kilitliyordu (eskiden 3 dk + yeniden denemeler).
    // Akista 60 sn hic parca gelmezse ya da toplam 4 dk dolarsa kes; akissiz hizli cagrilar (suzme) en fazla 90 sn.
    const ac = new AbortController();
    const fail = (why) => ac.abort(new Error(why));
    const total = setTimeout(() => fail(`Model ${Math.round(this.totalMs(deep, stream) / 1000)} sn içinde bitiremedi`), this.totalMs(deep, stream));
    let idle = null;
    const kick = () => { if (!stream) return; clearTimeout(idle); idle = setTimeout(() => fail(`Model ${this.idleLimit() / 1000} sn yanıt vermedi`), this.idleLimit()); };
    signal?.addEventListener('abort', () => fail('İptal edildi'), { once: true });
    try {
      return await this.request({ body, stream, kick, signal: ac.signal, onText, onThink });
    } catch (e) {
      throw ac.signal.aborted && ac.signal.reason instanceof Error ? ac.signal.reason : e;
    } finally { clearTimeout(total); clearTimeout(idle); }
  }

  limit(k) { return this.sabit[k] ?? VARSAYILAN_MS[k] * zamanOrani(); }
  idleLimit() { return this.limit('idleMs'); }
  totalMs(deep, stream) { return this.limit(stream ? 'streamMs' : deep ? 'deepMs' : 'fastMs'); }

  async request({ body, stream, kick, signal, onText, onThink }) {
    kick();
    // Bulut modelleri (":cloud") araya ag girer: gecici 5xx'te kisa bekleyip tekrar dene
    const res = await retrying(() => fetch(`${this.url}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal,
    }));
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const calls = [];
    let content = '';
    let thinking = '';
    let son = null; // son parca (done: true): prompt_eval_count / eval_count
    const take = (m = {}) => {
      if (m.thinking) { thinking += m.thinking; onThink?.(m.thinking); }
      if (m.content) { content += m.content; onText?.(m.content); }
      for (const tc of m.tool_calls || []) calls.push(tc);
    };
    if (!stream) { const j = await res.json(); son = j; take(j.message); }
    else {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        kick(); // parca geldi: sessizlik sayaci sifirlanir
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const j = JSON.parse(line);
          if (j.error) throw new Error(j.error);
          if (j.done) son = j;
          take(j.message);
        }
      }
      // Son satir yeni satirla bitmeyebilir
      const rest = (buf + dec.decode()).trim();
      if (rest) { const j = JSON.parse(rest); if (j.error) throw new Error(j.error); if (j.done) son = j; take(j.message); }
    }
    const toolCalls = calls.map((tc, i) => {
      let args = tc.function?.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = { _raw: args }; } }
      return { id: `c${Date.now()}_${i}`, name: tc.function?.name, args };
    });
    // Bazi modeller dusunceyi <think> etiketiyle cevabin icine yazar
    for (const t of content.matchAll(/<think>([\s\S]*?)<\/think>/g)) thinking += t[1];
    const model = JSON.parse(body).model;
    const bulut = bulutMu(model);
    return { content: stripThink(content), toolCalls, thinking: thinking.trim(), kullanim: son?.prompt_eval_count == null ? null : kullanimOllama(son, { bulut, pencere: bulut ? (await this.pencereOf(model)) || OLLAMA_PENCERE : OLLAMA_PENCERE }) };
  }

  // Modelin kendi baglam siniri (/api/show; bir kez sorulur, onbellekte)
  async pencereOf(model) {
    this.pencereler ||= new Map();
    if (this.pencereler.has(model)) return this.pencereler.get(model);
    let n = null;
    try {
      const j = await (await fetch(`${this.url}/api/show`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model }), signal: AbortSignal.timeout(5000) })).json();
      const mi = j.model_info || {};
      const k = Object.keys(mi).find((x) => /context_length$/.test(x));
      n = Number(mi[k]) || null;
    } catch { /* bilinmiyor */ }
    this.pencereler.set(model, n);
    return n;
  }
}

export class AnthropicProvider {
  constructor({ apiKey, fastModel = 'claude-haiku-5-5', deepModel = 'claude-sonnet-5-5', timeoutMs, fetchImpl = (...a) => fetch(...a) }) {
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.apiKey = apiKey;
    this.fastModel = fastModel;
    this.deepModel = deepModel;
    this.name = `anthropic:${deepModel}`;
  }

  async health() {
    try {
      const r = await fetch(`https://api.anthropic.com/v1/models/${encodeURIComponent(this.deepModel)}`, {
        headers: { 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' }, signal: AbortSignal.timeout(10000),
      });
      if (r.status === 401) return { ok: false, error: 'Claude API anahtarı geçersiz.' };
      if (r.status === 404) return { ok: false, error: `"${this.deepModel}" modeli bulunamadı.` };
      if (!r.ok) return { ok: false, error: `Claude API HTTP ${r.status}` };
      return { ok: true };
    } catch (e) { return { ok: false, error: `Claude API'ye ulaşılamıyor: ${e.message}` }; }
  }

  timeoutNow() { return this.timeoutMs ?? 120e3 * zamanOrani(); }

  modelFor(role, deep = true) { role = etkinRol(role, deep); return role === 'hizli' || (!role && !deep) ? this.fastModel : this.deepModel; }

  async chat({ system, messages, tools = [], deep = true, role, signal }) {
    const msgs = [];
    const push = (role, block) => {
      const last = msgs[msgs.length - 1];
      if (last && last.role === role) last.content.push(block);
      else msgs.push({ role, content: [block] });
    };
    for (const m of messages) {
      if (m.role === 'tool') push('user', { type: 'tool_result', tool_use_id: m.toolCallId, content: String(m.content) });
      else if (m.role === 'assistant') {
        if (m.content) push('assistant', { type: 'text', text: m.content });
        for (const t of m.toolCalls || []) push('assistant', { type: 'tool_use', id: t.id, name: t.name, input: t.args || {} });
      } else {
        for (const i of m.images || []) push('user', { type: 'image', source: { type: 'base64', media_type: i.mime, data: i.data } });
        push('user', { type: 'text', text: m.content });
      }
    }
    // Gecmis Seneschal'in kendiliginden yazdigi bir mesajla baslayabilir; API ilk mesajin kullanicidan olmasini ister
    if (msgs[0]?.role === 'assistant') msgs.unshift({ role: 'user', content: [{ type: 'text', text: '(Önceki konuşmanın devamı.)' }] });
    // Onbellek: araclar her turda ayni oldugu icin son araca sabit bir kirilma noktasi,
    // ust duzeyde de otomatik onbellek (gecmisin buyuyen kismi). Okuma ~%90 ucuz.
    const apiTools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
    if (apiTools.length) apiTools[apiTools.length - 1].cache_control = { type: 'ephemeral' };
    const body = istekGovdesi({
      model: this.modelFor(role, deep),
      max_tokens: dusunme() === 'hizli' ? 1500 : dusunme() === 'derin' ? (deep ? 8192 : 3000) : deep ? 4096 : 1500,
      cache_control: { type: 'ephemeral' },
      output_config: { effort: dusunme() === 'hizli' ? 'low' : dusunme() === 'derin' ? 'high' : 'medium' },
      system,
      messages: msgs,
      tools: apiTools,
    });
    // Gecici hatalarda (asiri yuk, hiz siniri) kisa bekleyip tekrar dene
    const timeout = AbortSignal.timeout(this.timeoutNow());
    const res = await retrying(() => this.fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' },
      body,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    }));
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = await res.json();
    let content = '';
    const toolCalls = [];
    for (const b of j.content || []) {
      if (b.type === 'text') content += b.text;
      if (b.type === 'tool_use') toolCalls.push({ id: b.id, name: b.name, args: b.input || {} });
    }
    return { content, toolCalls, usage: j.usage, kullanim: kullanimAnthropic(j.usage) };
  }
}

// OpenAI uyumlu "chat completions" arayuzu: OpenAI (ChatGPT modelleri) ve Google Gemini (OpenAI uyumluluk adresi).
// Ikisi de gorsel anlar; ayri gorme modeli gerekmez. Model adlari surekli degistigi icin baglanti kontrolu
// API'den gercek listeyi ceker; secilen model listede yoksa bunu acikca soyler.
export const COMPAT = {
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-5.5', keyHint: 'platform.openai.com → API keys' },
  copilot: { label: 'Copilot', base: COPILOT.copilotApi, model: 'claude-sonnet-5.5', fastModel: 'gpt-4.1', keyHint: 'GitHub Copilot aboneliği' },
  gemini: { label: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.6-flash', keyHint: 'aistudio.google.com → Get API key' },
};

export class OpenAICompatProvider {
  constructor({ kind = 'openai', apiKey, model, fastModel, codeModel, base, timeoutMs, fetchImpl = (...a) => fetch(...a) }) {
    const k = COMPAT[kind];
    if (!k) throw new Error(`Bilinmeyen sağlayıcı: ${kind}`);
    Object.assign(this, { kind, apiKey, timeoutMs, fetch: fetchImpl });
    this.base = (base || k.base).replace(/\/$/, '');
    this.model = model || k.model;
    this.fastModel = fastModel || this.model;
    this.codeModel = codeModel || this.model;
    this.name = `${kind}:${this.model}`;
  }

  headers() { return { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` }; }

  async health() {
    const label = COMPAT[this.kind].label;
    try {
      const r = await this.fetch(`${this.base}/models`, { headers: this.headers(), signal: AbortSignal.timeout(10000) });
      if (r.status === 401 || r.status === 403) return { ok: false, error: `${label} API anahtarı geçersiz ya da yetkisiz.` };
      if (!r.ok) return { ok: false, error: `${label} API HTTP ${r.status}` };
      // Gemini kimlikleri "models/..." onekiyle gelir
      const models = ((await r.json()).data || []).map((m) => String(m.id).replace(/^models\//, '')).sort();
      const missing = [this.model, this.fastModel, this.codeModel].filter((m, i, a) => a.indexOf(m) === i && models.length && !models.includes(m));
      if (missing.length) return { ok: false, error: `${label} hesabında "${missing.join('", "')}" modeli yok; listeden birini seç.`, models };
      return { ok: true, models };
    } catch (e) { return { ok: false, error: `${label} API'ye ulaşılamıyor: ${e.message}` }; }
  }

  // Sohbet ve gorsel ana modelde; arka plan ve hizli isler hizli modelde; kod kod modelinde
  timeoutNow() { return this.timeoutMs ?? 180e3 * zamanOrani(); }

  modelFor(role, deep = true) {
    role = etkinRol(role, deep);
    if (role === 'kod') return this.codeModel;
    if (role === 'arka' || role === 'hizli' || (!role && !deep)) return this.fastModel;
    return this.model;
  }

  async chat({ system, messages, tools = [], deep = true, role, signal }) {
    const msgs = [{ role: 'system', content: system }];
    for (const m of messages) {
      if (m.role === 'tool') msgs.push({ role: 'tool', tool_call_id: m.toolCallId, content: String(m.content) });
      else if (m.role === 'assistant') {
        const calls = (m.toolCalls || []).map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } }));
        msgs.push({ role: 'assistant', content: m.content || (calls.length ? null : ''), ...(calls.length ? { tool_calls: calls } : {}) });
      } else if (m.images?.length) {
        msgs.push({ role: 'user', content: [{ type: 'text', text: m.content }, ...m.images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.data}` } }))] });
      } else msgs.push({ role: 'user', content: m.content });
    }
    // Sicaklik ve en fazla jeton verilmez: yeni akil yuruten modeller bunlari reddedebiliyor
    const body = istekGovdesi({
      model: this.modelFor(role, deep),
      messages: msgs,
      ...(dusunme() === 'hizli' ? { reasoning_effort: 'low' } : dusunme() === 'derin' ? { reasoning_effort: 'high' } : {}),
      ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) } : {}),
    });
    const timeout = AbortSignal.timeout(this.timeoutNow());
    const res = await retrying(() => this.fetch(`${this.base}/chat/completions`, {
      method: 'POST', headers: this.headers(), body,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    }));
    if (!res.ok) throw new Error(`${COMPAT[this.kind].label} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const cevap = await res.json();
    const msg = cevap.choices?.[0]?.message || {};
    const toolCalls = (msg.tool_calls || []).map((tc, i) => {
      let args = tc.function?.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args || '{}'); } catch { args = { _raw: args }; } }
      return { id: tc.id || `c${Date.now()}_${i}`, name: tc.function?.name, args };
    });
    const text = typeof msg.content === 'string' ? msg.content : (msg.content || []).map((p) => p.text || '').join('');
    let thinking = msg.reasoning_content || msg.reasoning || '';
    for (const t of text.matchAll(/<think>([\s\S]*?)<\/think>/g)) thinking += t[1];
    return { content: stripThink(text), toolCalls, thinking: String(thinking).trim(), kullanim: kullanimOpenAI(cevap.usage) };
  }
}

// GitHub Copilot aboneligi (llm/copilot.js): OpenAI uyumlu; fark adres, basliklar ve izin. Arac sonucuyla devam eden
// istek "agent" sayilir (VS Code gibi): sahibinin bir mesaji, kac arac adimi surerse sursun, tek kullanici istegidir.
export class CopilotProvider extends OpenAICompatProvider {
  constructor({ kimlik = copilotKimlik, ...o } = {}) {
    // Arka plan isleri varsayilan olarak ek ucretli istek saymayan modelde (gpt-4.1)
    super({ kind: 'copilot', ...o, fastModel: o.fastModel || COMPAT.copilot.fastModel, apiKey: '' });
    this.kimlik = kimlik;
    this.baslatan = 'user';
    this.gorsel = false;
  }

  get base() { return this.kimlik()?.api || COPILOT.copilotApi; }
  set base(_) { /* kimlikten gelir */ }

  headers() {
    return { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${this.kimlik()?.access || ''}`, ...KIMLIK_BASLIKLARI, 'x-initiator': this.baslatan, ...(this.gorsel ? { 'Copilot-Vision-Request': 'true' } : {}) };
  }

  async health() {
    if (!this.kimlik()?.access) return { ok: false, error: 'GitHub Copilot ile giriş yapılmamış (Ayarlar → Model).' };
    const h = await super.health();
    if (!h.ok && /anahtarı geçersiz/.test(h.error || '')) return { ok: false, error: 'Copilot oturumu geçersiz; yeniden giriş yap (Ayarlar → Model).' };
    return h;
  }

  async chat(o) {
    this.baslatan = o.messages?.at(-1)?.role === 'tool' ? 'agent' : 'user';
    this.gorsel = (o.messages || []).some((m) => m.images?.length);
    return super.chat(o);
  }
}

// Saglayicinin kendi bildirdigi token sayilari -> { girdi, cikti, onbellek } (girdi: modelin isledigi TUM girdi).
// Anthropic: input_tokens onbellegi saymaz; okunan ve yazilan onbellek ayri alanlardadir, toplam = ucu.
// OpenAI / Gemini (OpenAI uyumlu): prompt_tokens onbellegi zaten icerir (cached_tokens alt kirilim).
// Ollama: prompt_eval_count. Bilinmeyen/eksikse null (olcum "tahmin" diye isaretler, uydurmaz).
const sayi = (x) => (Number.isFinite(Number(x)) && x !== null && x !== undefined ? Number(x) : null);
export function kullanimAnthropic(u) {
  const g = sayi(u?.input_tokens);
  if (g == null) return null;
  const yaz = sayi(u.cache_creation_input_tokens) || 0;
  const oku = sayi(u.cache_read_input_tokens) || 0;
  return { girdi: g + yaz + oku, cikti: sayi(u.output_tokens), onbellek: oku };
}
export function kullanimOpenAI(u) {
  const g = sayi(u?.prompt_tokens);
  if (g == null) return null;
  return { girdi: g, cikti: sayi(u.completion_tokens), onbellek: sayi(u.prompt_tokens_details?.cached_tokens) || 0 };
}
export function kullanimOllama(j, { pencere = OLLAMA_PENCERE, bulut = false } = {}) {
  const g = sayi(j?.prompt_eval_count);
  if (g == null) return null;
  // Pencereye dayandiysa (son %2) Ollama girdiyi kirpmis olabilir
  return { girdi: g, cikti: sayi(j.eval_count), onbellek: null, pencere, kirpildi: !bulut && g >= pencere * 0.98 };
}

function stripThink(s) { return s.replace(/<think>[\s\S]*?<\/think>/g, '').trim(); }

const RETRYABLE = new Set([429, 500, 502, 503, 529]);
export const RETRY_WAITS = [2000, 6000];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Gecici hatalarda (asiri yuk, hiz siniri, ag gecidi) kisa bekleyip tekrar dener; retry-after'a uyar
async function retrying(send) {
  for (let attempt = 0; ; attempt++) {
    const res = await send();
    if (res.ok || attempt >= RETRY_WAITS.length || !RETRYABLE.has(res.status)) return res;
    const after = Number(res.headers.get('retry-after'));
    await sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 20) * 1000 : RETRY_WAITS[attempt]);
  }
}

// cfg: ayarlarin llm bolumu
export function createProvider(cfg = {}) {
  if (cfg.provider === 'anthropic') {
    if (!cfg.anthropicKey) return new MissingProvider('Claude API anahtarı girilmemiş (Ayarlar → Model).');
    return new AnthropicProvider({ apiKey: cfg.anthropicKey, fastModel: cfg.fastModel || undefined, deepModel: cfg.deepModel || undefined });
  }
  if (cfg.provider === 'chatgpt') {
    if (!chatgptKimlik()?.access) return new MissingProvider('ChatGPT ile giriş yapılmamış (Ayarlar → Model).');
    return new ChatGPTProvider({ model: cfg.chatgptModel || undefined, fastModel: cfg.chatgptFastModel || undefined, codeModel: cfg.chatgptCodeModel || undefined });
  }
  if (cfg.provider === 'copilot') {
    if (!copilotKimlik()?.access) return new MissingProvider('GitHub Copilot ile giriş yapılmamış (Ayarlar → Model).');
    return new CopilotProvider({ model: cfg.copilotModel || undefined, fastModel: cfg.copilotFastModel || undefined, codeModel: cfg.copilotCodeModel || undefined });
  }
  if (cfg.provider === 'openai' || cfg.provider === 'gemini') {
    const p = cfg.provider;
    const key = p === 'openai' ? cfg.openaiKey : cfg.geminiKey;
    if (!key) return new MissingProvider(`${COMPAT[p].label} API anahtarı girilmemiş (Ayarlar → Model).`);
    return new OpenAICompatProvider({ kind: p, apiKey: key, model: cfg[`${p}Model`] || undefined, fastModel: cfg[`${p}FastModel`] || undefined, codeModel: cfg[`${p}CodeModel`] || undefined });
  }
  return new OllamaProvider({ url: cfg.ollamaUrl || undefined, model: cfg.ollamaModel || 'glm-5.3:cloud', fastModel: cfg.ollamaFastModel || undefined, codeModel: cfg.ollamaCodeModel || undefined, visionModel: cfg.ollamaVisionModel || undefined });
}

class MissingProvider {
  constructor(reason) { this.reason = reason; this.name = 'yapılandırılmamış'; }
  async chat() { throw new Error(this.reason); }
  async health() { return { ok: false, error: this.reason }; }
}

// Yedek saglayici (Ayarlar > Model > yedek): ana saglayici yeniden denemeler tukendikten sonra hala
// ag/model kesintisiyle (429/5xx/baglanti/zaman asimi) dusuyorsa bir kez denenir.
const KESINTI = /(HTTP (429|5\d\d)|fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|network|socket|terminated|ulaşılamıyor|bitiremedi|yanıt vermedi|zaman aşımı|timed? ?out|aborted due to timeout)/i;
const kesintiMi = (e) => e?.name === 'TimeoutError' || KESINTI.test(`${e?.message || ''} ${e?.cause?.code || ''} ${e?.cause?.message || ''}`);

// Calisirken saglayici degistirilebilsin diye ince bir sarmalayici
export class SwitchableLLM {
  constructor(inner, { yedekFabrika = createProvider } = {}) { this.inner = inner; this.yedekFabrika = yedekFabrika; }
  set(inner) { this.inner = inner; }
  get name() { return this.inner.name; }

  async chat(req) {
    let yazildi = false;
    const onText = req?.onText ? (d) => { yazildi = true; req.onText(d); } : null;
    const onThink = req?.onThink ? (d) => { yazildi = true; req.onThink(d); } : null;
    try {
      return this.#olc(req, await this.inner.chat(onText || onThink ? { ...req, ...(onText ? { onText } : {}), ...(onThink ? { onThink } : {}) } : req), this.inner);
    } catch (e) {
      const y = yazildi ? null : this.#yedek(e, req); // cevap yarim akmissa ikinci bir cevap karisir: denenmez
      if (!y) throw e;
      log.warn(`Ana model kesintisi (${String(e?.message).slice(0, 120)}); yedek sağlayıcı deneniyor: ${y.ad}`);
      try {
        const r = this.#olc(req, await y.p.chat(req), y.p);
        log.info(`Cevap yedek sağlayıcıdan geldi: ${y.p.name || y.ad}`);
        return { ...r, yedek: y.ad };
      } catch (e2) {
        log.warn(`Yedek sağlayıcı da başarısız (${y.ad}): ${String(e2?.message).slice(0, 120)}`);
        throw e;
      }
    }
  }

  // Her cagrida modele giden baglam (saglayicinin kendi token sayisiyla) olcum kaydina gider (core/olcum.js)
  #olc(req, r, p) {
    try {
      const model = p?.modelFor?.(req?.role, req?.deep ?? true) || p?.name || '';
      const k = baglamKaydet({ req, kullanim: r?.kullanim || null, model, rol: req?.role || '' });
      if (r?.yarim) log.warn(`Model cevabı yarım kesildi (${r.yarim}; çıktı ${r?.kullanim?.cikti ?? '?'} token)`);
      if (k.kirpildi) log.warn(`Bağlam penceresi doldu (${k.girdi}/${k.pencere} token): model girdinin bir kısmını görmemiş olabilir. En büyük bölüm: ${[...k.bolumler].sort((a, b) => b.token - a.token)[0]?.ad}`);
    } catch { /* olcum cevabi bozmasin */ }
    return r;
  }

  #yedek(e, req) {
    const ad = ayar('model.yedek');
    if (!ad || !kesintiMi(e) || req?.signal?.aborted) return null;
    const cfg = ayar('llm') || {};
    if (String(this.inner.name).split(':')[0] === ad || (cfg.provider || 'ollama') === ad) return null; // yedek = ana
    let p;
    try { p = this.yedekFabrika({ ...cfg, provider: ad }); } catch { return null; }
    if (!p || p instanceof MissingProvider) return null; // anahtari yok
    return { ad, p };
  }

  modelFor(role, deep = true) { return this.inner.modelFor?.(role, deep) || this.inner.name; }
  health() { return this.inner.health ? this.inner.health() : Promise.resolve({ ok: true }); }
}

// Modelin cevabindan ilk JSON nesnesini/dizisini cikarir (```json bloklari dahil)
export function extractJson(text) {
  const s = String(text || '').replace(/```(?:json)?/g, '');
  const start = s.search(/[[{]/);
  if (start < 0) return null;
  const open = s[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) {
      try { return JSON.parse(s.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}
