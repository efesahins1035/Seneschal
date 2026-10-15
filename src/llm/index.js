// Model saglayicilari. Ortak bicim:
//   chat({ system, messages, tools, deep }) -> { content, toolCalls: [{ id, name, args }] }
//   messages: [{ role: 'user'|'assistant'|'tool', content, toolCalls?, toolCallId?, name? }]
//   tools:    [{ name, description, parameters (JSON Schema) }]
// deep=false: dikkat katmani (hizli/ucuz), deep=true: muhakeme (guclu).

export class OllamaProvider {
  constructor({ url = 'http://127.0.0.1:11434', model = 'glm-5.3:cloud', fastModel } = {}) {
    this.url = url.replace(/\/$/, '');
    this.model = model;
    this.fastModel = fastModel || model;
    this.name = `ollama:${model}`;
  }

  async chat({ system, messages, tools = [], deep = true, signal }) {
    const msgs = [{ role: 'system', content: system }];
    for (const m of messages) {
      if (m.role === 'tool') msgs.push({ role: 'tool', content: m.content, tool_name: m.name });
      else if (m.role === 'assistant') {
        msgs.push({ role: 'assistant', content: m.content || '', tool_calls: (m.toolCalls || []).map((t) => ({ function: { name: t.name, arguments: t.args } })) });
      } else msgs.push({ role: 'user', content: m.content });
    }
    const res = await fetch(`${this.url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: deep ? this.model : this.fastModel,
        messages: msgs,
        tools: tools.map((t) => ({ type: 'function', function: t })),
        stream: false,
        // glm-5.3: think kapaliyken dusuncesini cevaba karistiriyor
        think: true,
        options: { temperature: deep ? 0.4 : 0.1, num_ctx: 32768 },
      }),
      signal: signal || AbortSignal.timeout(180000),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = await res.json();
    const m = j.message || {};
    const toolCalls = (m.tool_calls || []).map((tc, i) => {
      let args = tc.function?.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = { _raw: args }; } }
      return { id: `c${Date.now()}_${i}`, name: tc.function?.name, args };
    });
    return { content: stripThink(m.content || ''), toolCalls };
  }
}

export class AnthropicProvider {
  constructor({ apiKey, fastModel = 'claude-haiku-5-5', deepModel = 'claude-sonnet-5-5' }) {
    this.apiKey = apiKey;
    this.fastModel = fastModel;
    this.deepModel = deepModel;
    this.name = `anthropic:${deepModel}`;
  }

  async chat({ system, messages, tools = [], deep = true, signal }) {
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
      } else push('user', { type: 'text', text: m.content });
    }
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: deep ? this.deepModel : this.fastModel,
        max_tokens: deep ? 4096 : 1500,
        system,
        messages: msgs,
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      }),
      signal: signal || AbortSignal.timeout(120000),
    });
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

function stripThink(s) { return s.replace(/<think>[\s\S]*?<\/think>/g, '').trim(); }

export function createProvider(env = process.env) {
  const p = (env.LLM_PROVIDER || (env.ANTHROPIC_API_KEY ? 'anthropic' : 'ollama')).toLowerCase();
  if (p === 'anthropic') {
    if (!env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY yok');
    return new AnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY, fastModel: env.ANTHROPIC_FAST_MODEL || undefined, deepModel: env.ANTHROPIC_DEEP_MODEL || undefined });
  }
  return new OllamaProvider({ url: env.OLLAMA_URL || undefined, model: env.OLLAMA_MODEL || 'glm-5.3:cloud', fastModel: env.OLLAMA_FAST_MODEL || undefined });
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
