// Model saglayicilari. Ortak bicim:
//   chat({ system, messages, tools, deep }) -> { content, toolCalls: [{ id, name, args }] }
//   messages: [{ role: 'user'|'assistant'|'tool', content, toolCalls?, toolCallId?, name? }]
//   tools:    [{ name, description, parameters (JSON Schema) }]
// deep=false: dikkat katmani (hizli/ucuz), deep=true: muhakeme (guclu).

export class OllamaProvider {
  // idleMs: akista sessizlik siniri; streamMs/deepMs/fastMs: toplam sinir (akisli / akissiz derin / akissiz hizli)
  // Roller: sohbet (sahibiyle konusma), kod (kodlama modu), arka (olay, ic ses, yansitma), hizli (suzme, ozet).
  // fastModel arka plan ve hizli islerde, codeModel kodlama modunda; verilmezse ana model.
  constructor({ url = 'http://127.0.0.1:11434', model = 'glm-5.3:cloud', fastModel, codeModel, visionModel, idleMs = 60e3, streamMs = 240e3, deepMs = 180e3, fastMs = 90e3 } = {}) {
    this.codeModel = codeModel || model;
    this.visionModel = visionModel || model; // gorsel iceren mesajlar (gormeyen modelde gorsel yok sayilir)
    Object.assign(this, { idleMs, streamMs, deepMs, fastMs });
    this.url = url.replace(/\/$/, '');
    this.model = model;
    this.fastModel = fastModel || model;
    this.name = `ollama:${model}`;
  }

  async health() {
    try {
      const r = await fetch(`${this.url}/api/tags`, { signal: AbortSignal.timeout(5000) });
      const names = ((await r.json()).models || []).map((m) => m.name);
      if (!names.includes(this.model)) return { ok: false, error: `Ollama açık ama "${this.model}" modeli yüklü değil.`, models: names };
      return { ok: true, models: names };
    } catch { return { ok: false, error: `Ollama'ya ulaşılamıyor (${this.url}). Ollama açık mı?` }; }
  }

  // onText verilirse cevap parca parca akar (sahibi beklemesin); onThink: modelin dusuncesi (glm-5.3 ayri alanda verir)
  modelFor(role, deep = true) {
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
    const body = JSON.stringify({
      model: this.modelFor(role, deep),
      messages: msgs,
      tools: tools.map((t) => ({ type: 'function', function: t })),
      stream,
      // glm-5.3: think kapaliyken dusuncesini cevaba karistiriyor
      think: true,
      options: { temperature: deep ? 0.4 : 0.1, num_ctx: 32768 },
    });
    // Zaman siniri: takilan tek bir cagri zihni dakikalarca kilitliyordu (eskiden 3 dk + yeniden denemeler).
    // Akista 60 sn hic parca gelmezse ya da toplam 4 dk dolarsa kes; akissiz hizli cagrilar (suzme) en fazla 90 sn.
    const ac = new AbortController();
    const fail = (why) => ac.abort(new Error(why));
    const total = setTimeout(() => fail(`Model ${Math.round(this.totalMs(deep, stream) / 1000)} sn içinde bitiremedi`), this.totalMs(deep, stream));
    let idle = null;
    const kick = () => { if (!stream) return; clearTimeout(idle); idle = setTimeout(() => fail(`Model ${this.idleMs / 1000} sn yanıt vermedi`), this.idleMs); };
    signal?.addEventListener('abort', () => fail('İptal edildi'), { once: true });
    try {
      return await this.request({ body, stream, kick, signal: ac.signal, onText, onThink });
    } catch (e) {
      throw ac.signal.aborted && ac.signal.reason instanceof Error ? ac.signal.reason : e;
    } finally { clearTimeout(total); clearTimeout(idle); }
  }

  totalMs(deep, stream) { return stream ? this.streamMs : deep ? this.deepMs : this.fastMs; }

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
    const take = (m = {}) => {
      if (m.thinking) { thinking += m.thinking; onThink?.(m.thinking); }
      if (m.content) { content += m.content; onText?.(m.content); }
      for (const tc of m.tool_calls || []) calls.push(tc);
    };
    if (!stream) take((await res.json()).message);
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
          take(j.message);
        }
      }
      // Son satir yeni satirla bitmeyebilir
      const rest = (buf + dec.decode()).trim();
      if (rest) { const j = JSON.parse(rest); if (j.error) throw new Error(j.error); take(j.message); }
    }
    const toolCalls = calls.map((tc, i) => {
      let args = tc.function?.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = { _raw: args }; } }
      return { id: `c${Date.now()}_${i}`, name: tc.function?.name, args };
    });
    // Bazi modeller dusunceyi <think> etiketiyle cevabin icine yazar
    for (const t of content.matchAll(/<think>([\s\S]*?)<\/think>/g)) thinking += t[1];
    return { content: stripThink(content), toolCalls, thinking: thinking.trim() };
  }
}

export class AnthropicProvider {
  constructor({ apiKey, fastModel = 'claude-haiku-5-5', deepModel = 'claude-sonnet-5-5', fetchImpl = (...a) => fetch(...a) }) {
    this.fetch = fetchImpl;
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

  modelFor(role, deep = true) { return role === 'hizli' || (!role && !deep) ? this.fastModel : this.deepModel; }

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
    const body = JSON.stringify({
      model: this.modelFor(role, deep),
      max_tokens: deep ? 4096 : 1500,
      system,
      messages: msgs,
      tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
    });
    // Gecici hatalarda (asiri yuk, hiz siniri) kisa bekleyip tekrar dene
    const res = await retrying(() => this.fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' },
      body,
      signal: signal || AbortSignal.timeout(120000),
    }));
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = await res.json();
    let content = '';
    const toolCalls = [];
    for (const b of j.content || []) {
      if (b.type === 'text') content += b.text;
      if (b.type === 'tool_use') toolCalls.push({ id: b.id, name: b.name, args: b.input || {} });
    }
    return { content, toolCalls };
  }
}

// OpenAI uyumlu "chat completions" arayuzu: OpenAI (ChatGPT modelleri) ve Google Gemini (OpenAI uyumluluk adresi).
// Ikisi de gorsel anlar; ayri gorme modeli gerekmez. Model adlari surekli degistigi icin baglanti kontrolu
// API'den gercek listeyi ceker; secilen model listede yoksa bunu acikca soyler.
export const COMPAT = {
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-5.5', keyHint: 'platform.openai.com → API keys' },
  gemini: { label: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.6-flash', keyHint: 'aistudio.google.com → Get API key' },
};

export class OpenAICompatProvider {
  constructor({ kind = 'openai', apiKey, model, fastModel, codeModel, base, timeoutMs = 180e3, fetchImpl = (...a) => fetch(...a) }) {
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
  modelFor(role, deep = true) {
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
    const body = JSON.stringify({
      model: this.modelFor(role, deep),
      messages: msgs,
      ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) } : {}),
    });
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const res = await retrying(() => this.fetch(`${this.base}/chat/completions`, {
      method: 'POST', headers: this.headers(), body,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    }));
    if (!res.ok) throw new Error(`${COMPAT[this.kind].label} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const msg = (await res.json()).choices?.[0]?.message || {};
    const toolCalls = (msg.tool_calls || []).map((tc, i) => {
      let args = tc.function?.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args || '{}'); } catch { args = { _raw: args }; } }
      return { id: tc.id || `c${Date.now()}_${i}`, name: tc.function?.name, args };
    });
    const text = typeof msg.content === 'string' ? msg.content : (msg.content || []).map((p) => p.text || '').join('');
    let thinking = msg.reasoning_content || msg.reasoning || '';
    for (const t of text.matchAll(/<think>([\s\S]*?)<\/think>/g)) thinking += t[1];
    return { content: stripThink(text), toolCalls, thinking: String(thinking).trim() };
  }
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

// Calisirken saglayici degistirilebilsin diye ince bir sarmalayici
export class SwitchableLLM {
  constructor(inner) { this.inner = inner; }
  set(inner) { this.inner = inner; }
  get name() { return this.inner.name; }
  chat(req) { return this.inner.chat(req); }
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
