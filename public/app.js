'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hm = (ts) => new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const dt = (ts) => new Date(ts).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dayLabel = (ts) => {
  const d = new Date(ts); const t = new Date();
  const diff = Math.round((new Date(t.toDateString()) - new Date(d.toDateString())) / 864e5);
  return diff === 0 ? 'Bugün' : diff === 1 ? 'Dün' : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
};
const api = async (u, body) => {
  const r = await fetch(u, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
};
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* gizli pencere */ } },
};
function toast(text) {
  const el = $('#toast'); el.textContent = text; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------- kucuk markdown ----------
function md(src) {
  const blocks = [];
  let s = String(src ?? '').replace(/```(\w*)\n?([\s\S]*?)```/g, (_, l, code) => `\u0000${blocks.push(`<pre><code>${esc(code.trim())}</code></pre>`) - 1}\u0000`);
  s = esc(s)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  const out = [];
  for (const para of s.split(/\n{2,}/)) {
    const lines = para.split('\n');
    if (lines.every((l) => /^\s*[-•]\s+/.test(l))) out.push(`<ul>${lines.map((l) => `<li>${l.replace(/^\s*[-•]\s+/, '')}</li>`).join('')}</ul>`);
    else if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) out.push(`<ol>${lines.map((l) => `<li>${l.replace(/^\s*\d+[.)]\s+/, '')}</li>`).join('')}</ol>`);
    else out.push(`<p>${lines.join('<br>')}</p>`);
  }
  return out.join('').replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[i]);
}

// ---------- durum ----------
let S = null;
let tab = store.get('tab', 'akis');
let thinking = { cevap: false, olay: false };
const TABS = [['akis', 'Gördükleri', () => S.events.length], ['eylem', 'Yaptıkları', () => S.actions.length], ['hafiza', 'Hafıza', () => S.memories.length], ['not', 'Notları', () => S.intentions.length]];

async function load() {
  try {
    const first = !S;
    S = await api('/api/state');
    speakNew(S.messages, first);
    render();
  } catch (e) { setStatus('err', 'Seneschal kapalı'); }
}

function setStatus(kind, text) { $('#statusDot').className = `dot ${kind}`; $('#statusText').textContent = text; }

function renderStatus() {
  const m = S.status.model;
  if (thinking.cevap || thinking.olay) setStatus('busy', 'Düşünüyor…');
  else if (m.ok === false) setStatus('err', 'Model bağlı değil');
  else if (m.ok) setStatus('ok', 'Hazır');
  else setStatus('', 'Kontrol ediliyor…');
  $('#modelBanner').classList.toggle('show', m.ok === false);
  $('#modelBannerText').textContent = m.error ? `Düşünemiyor: ${m.error}` : '';
}

function render() {
  const ad = S.kimlik?.ad;
  $('#name').innerHTML = ad ? `${esc(ad)}<small>bir Seneschal</small>` : 'Seneschal<small>henüz doğmadı</small>';
  document.title = ad || 'Seneschal';
  $('#t').placeholder = ad ? `${ad} dinliyor… (Enter gönderir)` : 'Yaz… (Enter gönderir)';
  $('#sus').className = S.sus ? 'on' : '';
  $('#sus').textContent = S.sus ? 'Susuyor' : 'Sus';
  $('#susBanner').classList.toggle('show', S.sus);
  const c = S.telegram.claim;
  $('#claimBanner').classList.toggle('show', Boolean(c));
  if (c) $('#claimText').innerHTML = `Telegram'da <b>${esc(c.name)}</b> konuşmak istiyor. Bu sen misin?`;
  renderStatus();
  renderMessages();
  renderSide();
}

function renderMessages() {
  const box = $('#msgs');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  const acts = new Map(S.actions.map((a) => [a.id, a]));
  if (!S.messages.length) {
    box.innerHTML = S.kimlik?.ad ? '<div class="empty">Henüz konuşmadınız. Bir şey yaz.</div>'
      : '<div class="birth"><div class="kind">SENESCHAL</div><div class="seed"></div><button id="bornBtn">Adın ne olmalı?</button><p>Yeni doğdu, henüz bir adı yok. Adını kendisi koyacak.</p></div>';
    $('#bornBtn')?.addEventListener('click', () => send('Adın ne olmalı?'));
    return;
  }
  let lastDay = '';
  const html = [];
  // Adi konmamissa (eski bir kurulumdan mesaj kalmis olsa bile) dogum her zaman ilk sirada
  if (!S.kimlik?.ad) html.push('<div class="birth"><div class="kind">SENESCHAL</div><div class="seed"></div><button id="bornBtn">Adın ne olmalı?</button><p>Henüz bir adı yok. Adını kendisi koyacak.</p></div>');
  for (const m of S.messages) {
    const day = dayLabel(m.ts);
    if (day !== lastDay) { html.push(`<div class="day">${esc(day)}</div>`); lastDay = day; }
    if (m.role === 'sahip') { html.push(`<div class="m me">${md(m.text)}<span class="meta">${hm(m.ts)}${m.channel !== 'web' ? ` · ${esc(m.channel)}` : ''}</span></div>`); continue; }
    const quiet = m.channel === 'sessiz';
    const cls = ['m', 'it', m.urgency === 'cevap' ? '' : 'pro', m.urgency === 'acil' ? 'acil' : '', quiet ? 'quiet' : ''].join(' ');
    const id = Number((m.text.match(/#(\d+)/) || [])[1]);
    const a = id && (m.channel === 'rapor' || m.channel === 'onay') ? acts.get(id) : null;
    const open = a && ['golge', 'onay_bekliyor'].includes(a.status) && !a.feedback;
    const btns = open ? `<div class="acts"><button class="primary" data-decide="${a.id}" data-k="evet">${a.status === 'golge' ? 'Doğru, yap' : 'Evet'}</button><button data-decide="${a.id}" data-k="hayir">${a.status === 'golge' ? 'Saçmalama' : 'Hayır'}</button></div>` : '';
    const label = m.urgency === 'cevap' ? '' : quiet ? ' · sessiz not' : m.urgency === 'acil' ? ' · acil' : ' · kendiliğinden';
    html.push(`<div class="${cls}">${md(m.text)}${btns}<span class="meta">${hm(m.ts)}${label}</span></div>`);
  }
  html.push(`<div class="typing ${thinking.cevap ? 'show' : ''}${partial ? ' streaming' : ''}" id="typing">${partial ? md(stripThink(partial)) : '<i></i><i></i><i></i>'}</div>`);
  box.innerHTML = html.join('');
  $('#bornBtn')?.addEventListener('click', () => send('Adın ne olmalı?'));
  if (nearBottom || thinking.cevap) box.scrollTop = box.scrollHeight;
}

function renderSide() {
  $('#tabs').innerHTML = TABS.map(([k, t, n]) => `<button role="tab" class="${k === tab ? 'sel' : ''}" data-tab="${k}">${t}<span class="n">${n()}</span></button>`).join('');
  $('#tools').classList.toggle('show', tab === 'hafiza');
  const q = $('#q').value.trim().toLocaleLowerCase('tr-TR');
  const pane = $('#pane');
  if (tab === 'akis') {
    pane.innerHTML = S.events.map((e) => `<div class="row"><div class="h"><b>${esc(e.source)}</b><span>${dt(e.ts)}</span><span class="tag t-${e.status}">${esc(statusName(e.status))}</span>${e.salience != null ? `<span>önem ${e.salience}</span>` : ''}</div>${esc(e.text)}${e.why ? `<div class="why">→ ${esc(e.why)}</div>` : ''}</div>`).join('')
      || '<div class="empty">Henüz bir şey görmedi.</div>';
  } else if (tab === 'eylem') {
    pane.innerHTML = S.actions.map((a) => `<div class="row"><div class="h"><b>#${a.id} ${esc(a.tool)}</b><span>${dt(a.ts)}</span><span class="tag t-${a.status}">${esc(statusName(a.status))}</span><span>${esc(a.tier)}</span>${a.feedback ? `<span>${a.feedback === 'olumlu' ? '👍' : '👎'}</span>` : ''}</div><div>${esc(JSON.stringify(a.args)).slice(0, 300)}</div>${a.result || a.reason ? `<div class="why">${esc(String(a.result || a.reason).slice(0, 300))}</div>` : ''}${!a.feedback && a.status === 'yapildi' ? `<div class="acts"><button data-fb="${a.id}" data-k="olumlu" title="İyi yapmış">👍</button><button data-fb="${a.id}" data-k="olumsuz" title="Yapmamalıydı">👎</button></div>` : ''}</div>`).join('')
      || '<div class="empty">Henüz bir şey yapmadı.</div>';
  } else if (tab === 'hafiza') {
    const list = S.memories.filter((m) => !q || `${m.subject} ${m.text} ${m.kind}`.toLocaleLowerCase('tr-TR').includes(q));
    const head = `<div class="row"><div class="h"><b>Kendi özeti</b><span>${S.reflectAt ? `son düşünme: ${dt(S.reflectAt)}` : 'henüz düşünmedi'}</span><span class="spacer"></span><button class="ghost" id="reflectBtn" title="Hafızasını şimdi gözden geçirsin">Şimdi düşün</button></div>${S.ozet ? md(S.ozet) : '<span class="why">Yeterince yaşayınca kendi kendine hafızasını düzenleyip burada bir özet tutar.</span>'}</div>`;
    pane.innerHTML = (q ? '' : head) + list.map((m) => `<div class="row"><div class="h"><b>${esc(m.subject || m.kind)}</b><span class="tag">${esc(m.kind)}</span>${m.core ? '<span class="tag">çekirdek</span>' : ''}<span class="spacer"></span><button class="ghost" data-forget="${m.id}">Unut</button></div>${esc(m.text)}</div>`).join('')
      || `<div class="empty">${q ? 'Eşleşen bir şey yok.' : 'Hafıza boş.'}</div>`;
  } else {
    pane.innerHTML = S.intentions.map((i) => `<div class="row"><div class="h"><b>${dt(i.due)}</b></div>${esc(i.text)}</div>`).join('')
      || '<div class="empty">Kendine bıraktığı not yok.</div>';
  }
}

const STATUS = { yeni: 'yeni', not_edildi: 'not edildi', dusunuldu: 'düşünüldü', yapildi: 'yapıldı', golge: 'gölge', onay_bekliyor: 'onay bekliyor', reddedildi: 'reddedildi', engellendi: 'engellendi', hata: 'hata' };
const statusName = (s) => STATUS[s] || s;

// ---------- eylemler ----------
async function send(text) {
  try { await api('/api/say', { text }); } catch (e) { toast(e.message); }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.tab) { tab = b.dataset.tab; store.set('tab', tab); renderSide(); }
    else if (b.dataset.decide) { b.disabled = true; const r = await api(`/api/action/${b.dataset.decide}`, { karar: b.dataset.k }); toast(r.text.slice(0, 120)); load(); }
    else if (b.dataset.fb) { await api(`/api/feedback/${b.dataset.fb}`, { tepki: b.dataset.k }); toast('Tepkin iletildi'); load(); }
    else if (b.id === 'reflectBtn') { b.disabled = true; b.textContent = 'Düşünüyor…'; const r = await api('/api/reflect', {}); toast(r.used.length ? `Hafızasını düzenledi (${r.used.length} işlem)` : 'Düşündü'); load(); }
    else if (b.dataset.forget) { if (confirm('Bu bilgi unutulsun mu?')) { await api(`/api/memory/${b.dataset.forget}/forget`, {}); load(); } }
  } catch (err) { toast(err.message); }
});
$('#q').addEventListener('input', renderSide);
$('#sus').onclick = async () => { await api('/api/sus', { on: !S.sus }); load(); };
$('#susOff').onclick = async () => { await api('/api/sus', { on: false }); load(); };
$('#pulse').onclick = async () => { await api('/api/pulse', {}); toast('Etrafa bakıyor…'); };
$('#claimBtn').onclick = async () => { await api('/api/telegram/claim', {}); toast('Telegram bağlandı'); load(); };
$('#viewBtn').onclick = () => {
  const v = document.body.dataset.view === 'chat' ? 'side' : 'chat';
  document.body.dataset.view = v;
  $('#viewBtn').textContent = v === 'chat' ? 'İç dünya' : 'Sohbet';
};
const ta = $('#t');
const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`; };
ta.addEventListener('input', grow);
ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); } });
$('#composer').onsubmit = (e) => {
  e.preventDefault();
  const text = ta.value.trim();
  if (!text) return;
  ta.value = ''; grow();
  send(text);
};

// ---------- ayarlar ----------
const SECTIONS = [['model', 'Model'], ['telegram', 'Telegram'], ['algi', 'Algı'], ['ses', 'Ses'], ['yetki', 'Yetkiler'], ['veri', 'Veri'], ['hakkinda', 'Hakkında']];
let sec = 'model';
let CFG = null;

async function openSettings(which) {
  if (which) sec = which;
  CFG = await api('/api/settings');
  renderSettings();
  if (!$('#settings').open) $('#settings').showModal();
}
const locked = (k) => CFG.settings.locked.includes(k);
const fieldCls = (k) => `field${locked(k) ? ' locked' : ''}`;
const lockNote = (k) => (locked(k) ? '<div class="hint">.env dosyasında tanımlı; buradan değiştirilemez.</div>' : '');
const dis = (k) => (locked(k) ? 'disabled' : '');

function renderSettings() {
  $('#setNav').innerHTML = SECTIONS.map(([k, t]) => `<button class="${k === sec ? 'sel' : ''}" data-sec="${k}">${t}</button>`).join('');
  const c = CFG.settings;
  const st = S?.status || {};
  const line = (ok, okText, errText) => `<div class="status-line"><span class="dot ${ok === true ? 'ok' : ok === false ? 'err' : ''}"></span>${esc(ok === true ? okText : ok === false ? errText : 'Henüz kontrol edilmedi')}</div>`;
  const body = {
    model: () => {
      const models = st.model?.models || [];
      return `<h2>Model</h2><p class="lead">Düşünmesini sağlayan yapay zekâ. Ollama bilgisayarında çalışır (ücretsiz); Claude daha hızlı ve güçlüdür (ücretli API anahtarı gerekir).</p>
      ${line(st.model?.ok, `Bağlı: ${st.model?.name || ''}`, st.model?.error || 'Bağlantı yok')}
      <div class="${fieldCls('llm.provider')}"><label>Sağlayıcı</label><div class="seg" id="provSeg">${[['ollama', 'Ollama'], ['anthropic', 'Claude']].map(([v, t]) => `<button type="button" data-prov="${v}" class="${c.llm.provider === v ? 'sel' : ''}" ${dis('llm.provider')}>${t}</button>`).join('')}</div>${lockNote('llm.provider')}</div>
      <div id="provOllama" style="display:${c.llm.provider === 'ollama' ? 'block' : 'none'}">
        <div class="${fieldCls('llm.ollamaUrl')}"><label>Ollama adresi</label><input id="fOllamaUrl" value="${esc(c.llm.ollamaUrl)}" ${dis('llm.ollamaUrl')}>${lockNote('llm.ollamaUrl')}</div>
        <div class="${fieldCls('llm.ollamaModel')}"><label>Model</label><input id="fOllamaModel" list="ollamaModels" value="${esc(c.llm.ollamaModel)}" ${dis('llm.ollamaModel')}><datalist id="ollamaModels">${models.map((m) => `<option value="${esc(m)}">`).join('')}</datalist><div class="hint">Araç kullanabilen güçlü bir model seç (örn. glm-5.3:cloud).</div>${lockNote('llm.ollamaModel')}</div>
      </div>
      <div id="provClaude" style="display:${c.llm.provider === 'anthropic' ? 'block' : 'none'}">
        <div class="${fieldCls('llm.anthropicKey')}"><label>Claude API anahtarı</label><input id="fKey" type="password" autocomplete="off" placeholder="${c.llm.anthropicKey.set ? `Kayıtlı: ${esc(c.llm.anthropicKey.hint)} (değiştirmek için yeni anahtarı yaz)` : 'sk-ant-…'}" ${dis('llm.anthropicKey')}><div class="hint">console.anthropic.com → API Keys. Bu bilgisayarda Windows şifrelemesiyle saklanır.</div>${lockNote('llm.anthropicKey')}</div>
        <div class="inline"><div class="${fieldCls('llm.deepModel')}" style="flex:1"><label>Derin düşünme modeli</label><input id="fDeep" value="${esc(c.llm.deepModel)}" ${dis('llm.deepModel')}></div>
        <div class="${fieldCls('llm.fastModel')}" style="flex:1"><label>Hızlı bakış modeli</label><input id="fFast" value="${esc(c.llm.fastModel)}" ${dis('llm.fastModel')}></div></div>
      </div>
      <div class="inline"><button class="primary" id="saveModel">Kaydet</button><button id="testModel">Bağlantıyı test et</button></div>`;
    },
    telegram: () => `<h2>Telegram</h2><p class="lead">Bilgisayarın başında değilken de konuşabilmen ve önemli şeyleri telefonuna bildirebilmesi için.</p>
      ${line(st.telegram?.ok, `Bağlı: @${st.telegram?.bot || ''}${S?.telegram.owner ? ' · sahibi onaylı' : ' · bota bir mesaj yazıp burada onayla'}`, st.telegram?.error || 'Bağlantı yok')}
      <ol class="hint" style="font-size:13px;color:var(--muted);padding-left:18px;margin:0 0 14px"><li>Telegram'da <b>@BotFather</b>'a yaz, <code>/newbot</code> de, bir ad ver.</li><li>Verdiği token'ı aşağıya yapıştır ve kaydet.</li><li>Kendi botuna bir mesaj at; burada "Evet, benim" diyerek sahiplen.</li></ol>
      <div class="${fieldCls('telegram.token')}"><label>Bot token</label><input id="fTg" type="password" autocomplete="off" placeholder="${c.telegram.token.set ? `Kayıtlı: ${esc(c.telegram.token.hint)}` : '123456:ABC…'}" ${dis('telegram.token')}>${lockNote('telegram.token')}</div>
      <div class="inline"><button class="primary" id="saveTg">Kaydet</button>${c.telegram.token.set && !locked('telegram.token') ? '<button class="danger" id="clearTg">Bağlantıyı kaldır</button>' : ''}</div>`,
    algi: () => `<h2>Algı</h2><p class="lead">Neleri görebileceği. Ne anlama geldiğine kendisi karar verir.</p>
      <div class="${fieldCls('watchDirs')}"><label>İzlenen klasörler (her satıra bir tane)</label><textarea id="fDirs" rows="4" placeholder="Boş bırakılırsa: İndirilenler, Masaüstü, Belgeler" ${dis('watchDirs')}>${esc(c.watchDirs.join('\n'))}</textarea><div class="hint">Şu an izlenen: ${esc((S?.dirs || []).join(', ') || '—')}</div>${lockNote('watchDirs')}</div>
      <div class="${fieldCls('pulseMinutes')}"><label>Nabız (dakika)</label><input id="fPulse" type="number" min="0" max="1440" value="${esc(c.pulseMinutes)}" ${dis('pulseMinutes')}><div class="hint">Kimse bir şey demese de bu aralıkla etrafa bakar. 0 = kapalı.</div>${lockNote('pulseMinutes')}</div>
      <button class="primary" id="saveAlgi">Kaydet</button>`,
    ses: () => `<h2>Ses</h2><p class="lead">Konuşarak yazmak için mesaj kutusunun yanındaki mikrofonu, yanıtları dinlemek için hoparlörü kullan.</p>
      <div class="perm"><div><b>Acil durumda bilgisayardan sesli söyle</b><div class="hint">Tarayıcı kapalı olsa bile acil bir şeyi hoparlörden söyler. Odadaki başkaları da duyabilir.</div></div>
      <div class="seg">${[[false, 'Kapalı'], [true, 'Açık']].map(([v, t]) => `<button type="button" data-voice="${v}" class="${c.voice.speakUrgent === v ? 'sel' : ''}">${t}</button>`).join('')}</div></div>
      <div class="hint" style="margin-top:12px">Ses tanıma tarayıcının kendi hizmetini kullanır (Edge/Chrome). Microsoft Edge'de daha doğal Türkçe sesler bulunur.</div>`,
    yetki: () => `<h2>Yetkiler</h2><p class="lead">Fark etmek serbest; dışarıya dokunan işler senin yetkinle olur. Bu ayarları sadece sen değiştirebilirsin.</p>
      ${CFG.perms.map((p) => `<div class="perm"><div><b>${esc(p.label)}</b><div class="hint">${esc(p.tool)}</div></div><div class="seg">${[['golge', 'Gölge'], ['sor', 'Sorsun'], ['izinli', 'Serbest']].map(([v, t]) => `<button type="button" data-perm="${p.tool}" data-mode="${v}" class="${p.mode === v ? 'sel' : ''}">${t}</button>`).join('')}</div></div>`).join('')}
      <div class="hint" style="margin-top:12px"><b>Gölge</b>: yapmaz, "şunu yapardım" diye sana raporlar ve tepkinden öğrenir. <b>Sorsun</b>: her seferinde sana sorar. <b>Serbest</b>: sormadan yapar (riskli komutlar yine de sorulur).<br>Polis ve acil servis hiçbir ayarla açılmaz.</div>`,
    veri: () => `<h2>Veri</h2><p class="lead">Her şey bu bilgisayarda durur. Hiçbir yere gönderilmez; sadece seçtiğin model sağlayıcısına düşünmesi için gerekenler gider.</p>
      <div class="field"><label>Dışa aktar</label><a href="/api/export" download><button>Bütün veriyi indir (JSON)</button></a><div class="hint">Hafıza, konuşmalar, olaylar, eylemler ve notlar.</div></div>
      <div class="field"><label>Yedekle ve sıfırla</label><div class="inline"><input id="fReset" placeholder="Onaylamak için SIFIRLA yaz" style="max-width:260px"><button class="danger" id="doReset">Sıfırla</button></div><div class="hint">Mevcut veri silinmez, data/yedekler altına taşınır. Ardından adsız, yeni bir Seneschal doğar.</div></div>`,
    hakkinda: () => `<h2>Hakkında</h2><p class="lead">Seneschal: görünmez sağ kol, ikinci kişilik.</p>
      <div class="field"><label>Ad</label>${esc(S?.kimlik?.ad || 'Henüz doğmadı')}${S?.kimlik?.dogum ? ` · ${dt(S.kimlik.dogum)} doğdu` : ''}</div>
      ${S?.kimlik?.neden ? `<div class="field"><label>Neden bu ad</label>${esc(S.kimlik.neden)}</div>` : ''}
      ${CFG.autostart.supported ? `<div class="perm"><div><b>Windows açılınca başlat</b><div class="hint">Pencere açmadan arka planda çalışır; arayüze bu adresten ulaşırsın.</div></div><div class="seg">${[[false, 'Kapalı'], [true, 'Açık']].map(([v, t]) => `<button type="button" data-auto="${v}" class="${CFG.autostart.on === v ? 'sel' : ''}">${t}</button>`).join('')}</div></div>` : ''}
      <div class="field" style="margin-top:14px"><label>Sürüm</label>${esc(S?.version || '')}</div>
      <div class="field"><label>Tema</label><div class="seg">${[['auto', 'Sistem'], ['dark', 'Koyu'], ['light', 'Açık']].map(([v, t]) => `<button type="button" data-theme="${v}" class="${store.get('theme', 'auto') === v ? 'sel' : ''}">${t}</button>`).join('')}</div></div>`,
  }[sec]();
  $('#setBody').innerHTML = body;
  bindSettings();
}

function bindSettings() {
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = async () => { try { await fn(el); } catch (e) { toast(e.message); } }; };
  document.querySelectorAll('[data-sec]').forEach((b) => { b.onclick = () => { sec = b.dataset.sec; renderSettings(); }; });
  document.querySelectorAll('[data-prov]').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('[data-prov]').forEach((x) => x.classList.toggle('sel', x === b));
      $('#provOllama').style.display = b.dataset.prov === 'ollama' ? 'block' : 'none';
      $('#provClaude').style.display = b.dataset.prov === 'anthropic' ? 'block' : 'none';
    };
  });
  on('#saveModel', async (b) => {
    const prov = document.querySelector('[data-prov].sel')?.dataset.prov;
    const patch = { llm: { provider: prov, ollamaUrl: $('#fOllamaUrl').value.trim(), ollamaModel: $('#fOllamaModel').value.trim(), deepModel: $('#fDeep').value.trim(), fastModel: $('#fFast').value.trim() } };
    if ($('#fKey').value.trim()) patch.llm.anthropicKey = $('#fKey').value.trim();
    for (const k of Object.keys(patch.llm)) if (locked(`llm.${k}`)) delete patch.llm[k];
    b.disabled = true; b.textContent = 'Kaydediliyor…';
    await api('/api/settings', patch);
    const r = await api('/api/settings/test-model', {});
    toast(r.ok ? 'Kaydedildi, bağlantı tamam' : `Kaydedildi ama: ${r.error}`);
    await load(); openSettings();
  });
  on('#testModel', async (b) => { b.disabled = true; b.textContent = 'Deneniyor…'; const r = await api('/api/settings/test-model', {}); toast(r.ok ? 'Bağlantı tamam' : r.error); await load(); openSettings(); });
  on('#saveTg', async () => {
    const v = $('#fTg').value.trim();
    if (!v) return toast('Token boş');
    await api('/api/settings', { telegram: { token: v } }); toast('Kaydedildi, bağlanıyor…');
    setTimeout(async () => { await load(); openSettings(); }, 2500);
  });
  on('#clearTg', async () => { if (!confirm('Telegram bağlantısı kaldırılsın mı?')) return; await api('/api/settings', { telegram: { token: '' } }); await load(); openSettings(); });
  on('#saveAlgi', async () => {
    const patch = {};
    if (!locked('watchDirs')) patch.watchDirs = $('#fDirs').value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!locked('pulseMinutes')) patch.pulseMinutes = Number($('#fPulse').value);
    await api('/api/settings', patch); toast('Kaydedildi'); await load(); openSettings();
  });
  document.querySelectorAll('[data-auto]').forEach((b) => { b.onclick = async () => { try { await api('/api/autostart', { on: b.dataset.auto === 'true' }); CFG = await api('/api/settings'); renderSettings(); toast(CFG.autostart.on ? 'Windows açılınca başlayacak' : 'Otomatik başlatma kapandı'); } catch (e) { toast(e.message); } }; });
  document.querySelectorAll('[data-voice]').forEach((b) => { b.onclick = async () => { await api('/api/settings', { voice: { speakUrgent: b.dataset.voice === 'true' } }); CFG = await api('/api/settings'); renderSettings(); toast('Kaydedildi'); }; });
  document.querySelectorAll('[data-perm]').forEach((b) => {
    b.onclick = async () => {
      if (b.dataset.mode === 'izinli' && !confirm('Bunu sormadan yapabilecek. Emin misin?')) return;
      try { CFG.perms = (await api('/api/perms', { tool: b.dataset.perm, mode: b.dataset.mode })).perms; renderSettings(); toast('Yetki güncellendi'); } catch (e) { toast(e.message); }
    };
  });
  on('#doReset', async () => {
    if ($('#fReset').value.trim() !== 'SIFIRLA') return toast('Onay için SIFIRLA yaz');
    const r = await api('/api/reset', { onay: 'SIFIRLA' });
    toast('Sıfırlandı. Yedek alındı.'); console.info('Yedek:', r.yedek);
    $('#settings').close(); load();
  });
  document.querySelectorAll('[data-theme]').forEach((b) => { b.onclick = () => { store.set('theme', b.dataset.theme); applyTheme(); renderSettings(); }; });
}
function applyTheme() {
  const t = store.get('theme', 'auto');
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
}
$('#openSettings').onclick = () => openSettings();
$('#statusPill').onclick = () => openSettings('model');
$('#modelFix').onclick = () => openSettings('model');
$('#closeSettings').onclick = () => $('#settings').close();
$('#settings').addEventListener('click', (e) => { if (e.target === $('#settings')) $('#settings').close(); });

// ---------- ses: konusarak yaz, sesli oku (tarayicinin kendi motoru) ----------
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let speak = store.get('speak', '0') === '1';
const spoken = new Set();
function setSpeak(v) {
  speak = v; store.set('speak', v ? '1' : '0');
  $('#speakBtn').setAttribute('aria-pressed', String(v));
  if (!v) speechSynthesis?.cancel();
}
function voice() {
  const vs = speechSynthesis.getVoices();
  return vs.find((v) => /^tr/i.test(v.lang) && /natural|online/i.test(v.name)) || vs.find((v) => /^tr/i.test(v.lang)) || null;
}
function say(text) {
  if (!speak || !('speechSynthesis' in window)) return;
  const plain = String(text).replace(/```[\s\S]*?```/g, ' kod bloğu ').replace(/https?:\/\/\S+/g, 'bağlantı').replace(/[*_`#>]/g, '');
  const u = new SpeechSynthesisUtterance(plain.slice(0, 600));
  u.lang = 'tr-TR'; const v = voice(); if (v) u.voice = v; u.rate = 1.05;
  speechSynthesis.speak(u);
}
// Yeni gelen (sessiz olmayan) Seneschal mesajlarini oku; ilk yuklemedekileri okuma
function speakNew(messages, first) {
  for (const m of messages) {
    if (m.role !== 'seneschal' || spoken.has(m.id)) continue;
    spoken.add(m.id);
    if (!first && m.channel !== 'sessiz') say(m.text);
  }
}
if ('speechSynthesis' in window) { setSpeak(speak); speechSynthesis.onvoiceschanged = () => {}; } else $('#speakBtn').style.display = 'none';
$('#speakBtn').onclick = () => { setSpeak(!speak); toast(speak ? 'Yanıtları sesli okuyacak' : 'Sesli okuma kapalı'); };
if (!Rec) $('#micBtn').style.display = 'none';
$('#micBtn').onclick = () => {
  if (rec) { rec.stop(); return; }
  rec = new Rec();
  rec.lang = 'tr-TR'; rec.interimResults = true; rec.continuous = false;
  const before = ta.value ? `${ta.value} ` : '';
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
    }
    ta.value = before + finalText + interim; grow();
  };
  rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast(e.error === 'not-allowed' ? 'Mikrofon izni verilmedi' : `Ses tanıma: ${e.error}`); };
  rec.onend = () => {
    $('#micBtn').classList.remove('listening'); $('#micBtn').setAttribute('aria-pressed', 'false');
    rec = null;
    // Konusarak yazildiysa dogrudan gonder: konusma gibi aksin
    if (finalText.trim()) $('#composer').requestSubmit();
  };
  rec.start();
  $('#micBtn').classList.add('listening'); $('#micBtn').setAttribute('aria-pressed', 'true');
};

// ---------- canli akis ----------
let partial = '';
const stripThink = (t) => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, '');
let timer = null;
const soon = () => { clearTimeout(timer); timer = setTimeout(load, 120); };
function stream() {
  const es = new EventSource('/api/stream');
  es.onopen = () => load();
  es.onmessage = (e) => {
    const p = JSON.parse(e.data);
    if (p.type === 'thinking') {
      if (p.on) thinking[p.mode] = true; else { thinking = { cevap: false, olay: false }; partial = ''; }
      $('#typing')?.classList.toggle('show', thinking.cevap);
      if (thinking.cevap) $('#msgs').scrollTop = $('#msgs').scrollHeight;
      if (S) renderStatus();
      return;
    }
    if (p.type === 'partial') {
      const el = $('#typing');
      if (!el) return;
      if (p.reset) { partial = ''; el.innerHTML = '<i></i><i></i><i></i>'; return; }
      partial += p.delta;
      el.classList.add('show', 'streaming');
      el.innerHTML = md(stripThink(partial));
      $('#msgs').scrollTop = $('#msgs').scrollHeight;
      return;
    }
    if (p.type === 'status' && S) { S.status = p.status; renderStatus(); return; }
    if (p.type === 'message' && p.role === 'sahip' && S) {
      S.messages.push({ role: 'sahip', text: p.text, channel: p.channel, ts: Date.now() });
      renderMessages();
      return;
    }
    soon();
  };
  es.onerror = () => { es.close(); setStatus('err', 'Bağlantı koptu'); setTimeout(stream, 3000); };
}
applyTheme();
load();
stream();
