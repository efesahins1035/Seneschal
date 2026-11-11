'use strict';
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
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
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2800);
}
const SIGIL = '<svg class="av" aria-hidden="true"><use href="#sigil"/></svg>';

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
const stripThink = (t) => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, '');

// ---------- durum ----------
let S = null;
let view = store.get('view', 'sohbet');
let thinking = { cevap: false, olay: false, ic: false };
let partial = '';

// ---------- panel efektleri ----------
// Dusunurken kenarlar tilsim renginde soluk nefes alir; yazarken cevap balonu parlar.
// Kapatilabilir (bu tarayicida hatirlanir); sistemde "hareketi azalt" aciksa CSS animasyonu durdurur.
const fxOff = () => { try { return localStorage.getItem('seneschal-efekt') === 'kapali'; } catch { return false; } };
function applyTilsim(src) {
  const t = src?.tilsim || LOOK?.tilsim;
  if (t && /^#[0-9a-f]{6}$/i.test(t)) document.documentElement.style.setProperty('--tilsim', t);
}
function fx() {
  const on = !fxOff();
  const busy = thinking.cevap || thinking.olay || thinking.ic;
  document.body.classList.toggle('dusunuyor', on && busy);
  document.body.classList.toggle('yaziyor', on && thinking.cevap && partial.length > 0);
}

// ---------- dusunce kutusu ----------
// Cevaptan once ne yaptigi (Turkce adimlar) ve modelin ham dusuncesi (modelin kendi dili, cogu zaman Ingilizce)
const STEP = {
  hafizada_ara: 'Hafızama baktım', hatirla: 'Hafızama yazdım', hafizayi_guncelle: 'Hafızamı düzelttim', unut: 'Bir şeyi unuttum',
  whatsapp_oku: "WhatsApp'a baktım", web_ara: 'İnternette aradım', sayfa_oku: 'Bir sayfa okudum', dosya_oku: 'Bir dosya okudum',
  klasor_listele: 'Bir klasöre baktım', dosyala: 'Bir dosyayı yerleştirdim', komut_calistir: 'Bilgisayarda komut çalıştırdım', sistem_durumu: 'Sisteme baktım',
  gundem_ekle: 'Gündeme ekledim', gundem_guncelle: 'Gündemi güncelledim', kendime_not: 'Kendime not bıraktım', sahibine_soyle: 'Sana yazdım',
  baskasina_mesaj: 'Birine mesaj taslağı', eposta_gonder: 'E-posta taslağı', onayla: 'Kararını uyguladım', tepki_kaydet: 'Bir ders çıkardım',
  sahibimin_adi: 'Adını kaydettim', adimi_koy: 'Adımı koydum', ekrana_bak: 'Ekranına baktım',
};
const openThoughts = new Set(); // kullanicinin actigi kutular yeniden cizimde kapanmasin
let liveThink = '';
let liveSteps = [];
function thoughtBox({ dusunce = '', adimlar = [], mod = null, model = null } = {}, key, live = false) {
  if (!dusunce && !adimlar.length && !live && !mod) return '';
  const n = adimlar.length;
  const title = (live ? 'Düşünüyor…' : n ? `Düşündü · ${n} adım` : 'Düşündü') + (mod ? ` · ${mod === 'gorsel' ? 'görsel' : 'kodlama modu'}${model ? ` (${String(model).replace(/:cloud$/, '')})` : ''}` : '');
  const steps = adimlar.map((s) => `<li class="${s.ok === false ? 'bad' : ''}">${esc(STEP[s.ad] || s.ad)}${s.ozet ? ` <span>${esc(s.ozet)}</span>` : ''}</li>`).join('');
  const rawKey = `${key}:ham`;
  const raw = dusunce ? `<details class="raw" data-tk="${rawKey}"${openThoughts.has(rawKey) ? ' open' : ''}><summary>Ham düşünce <small>modelin kendi dili</small></summary><pre>${esc(dusunce)}</pre></details>` : '';
  const open = live ? !openThoughts.has(`${key}:kapali`) : openThoughts.has(key);
  return `<details class="thought${live ? ' live' : ''}" data-tk="${key}"${open ? ' open' : ''}><summary>${title}</summary>${steps ? `<ol>${steps}</ol>` : ''}${raw}${live && !n && !dusunce ? '<div class="why">Henüz bir adım yok.</div>' : ''}</details>`;
}
document.addEventListener('toggle', (e) => {
  const k = e.target?.dataset?.tk;
  if (!k) return;
  if (k === 'live') { if (e.target.open) openThoughts.delete('live:kapali'); else openThoughts.add('live:kapali'); return; }
  if (e.target.open) openThoughts.add(k); else openThoughts.delete(k);
}, true);
let liveFrame = 0;
function renderLive() {
  if (liveFrame) return; // en fazla 80 ms'de bir ciz (rAF arka plandaki sekmede durur)
  liveFrame = setTimeout(() => {
    liveFrame = 0;
    const el = $('#typing .tlive');
    if (!el) return;
    el.innerHTML = thoughtBox({ dusunce: liveThink, adimlar: liveSteps }, 'live', true);
    const pre = el.querySelector('pre');
    if (pre) pre.scrollTop = pre.scrollHeight;
  }, 80);
}
const VIEWS = {
  ic: ['Aklından geçenler', 'Sen bilgisayar başındayken kimse konuşmasa da düşünür. Bunlar bildirim değil; kendi iç sesi.'],
  akis: ['Gördükleri', 'Hayatına akan her şey. Neyin önemli olduğuna kendisi karar verir.'],
  eylem: ['Yaptıkları', 'Kendi kararıyla ya da senin onayınla yaptığı her şey. Her eylem kayıtlıdır.'],
  hafiza: ['Hafıza', 'Senin, insanların ve alışkanlıkların hakkında öğrendikleri.'],
  not: ['Gündem ve notlar', 'Peşinde olduğu şeyler ve kendine bıraktığı notlar. Kendi kendine düşünmesinin konusu bunlar.'],
};

async function load() {
  try {
    const first = !S;
    S = await api('/api/state');
    calInvalidate();
    wardInvalidate();
    catchOpinion();
    applyTilsim(S);
    speakNew(S.messages, first);
    render();
  } catch { setStatus('err', 'Seneschal kapalı'); }
}

function setStatus(kind, text) {
  for (const id of ['#statusDot', '#mDot']) $(id).className = `dot ${kind}`;
  $('#statusText').textContent = text;
}

function renderStatus() {
  const m = S.status.model;
  if (thinking.cevap || thinking.olay || thinking.ic) setStatus('busy', thinking.cevap ? 'Yazıyor…' : thinking.ic ? 'Aklından geçiyor…' : 'Düşünüyor…');
  else if (m.ok === false) setStatus('err', 'Model bağlı değil');
  else if (m.ok) setStatus('ok', `Hazır · ${m.name?.split(':').slice(1).join(':') || m.name}`);
  else setStatus('', 'Kontrol ediliyor…');
  $('#modelBanner').classList.toggle('show', m.ok === false);
  $('#modelBannerText').textContent = m.error ? `Şu an düşünemiyor: ${m.error}` : '';
}

function render() {
  const ad = S.kimlik?.ad;
  $('#name').textContent = ad || 'Seneschal';
  $('#kind').textContent = ad ? 'bir Seneschal' : 'henüz doğmadı';
  $('#mName').textContent = ad || 'Seneschal';
  document.title = ad ? `${ad} · Seneschal` : 'Seneschal';
  $('#t').placeholder = ad ? `${ad} dinliyor…` : 'Yaz…';
  $('#susSwitch').classList.toggle('on', S.sus);
  $('#susBanner').classList.toggle('show', S.sus);
  const c = S.telegram.claim;
  $('#claimBanner').classList.toggle('show', Boolean(c));
  if (c) $('#claimText').innerHTML = `Telegram'da <b>${esc(c.name)}</b> konuşmak istiyor. Bu sen misin?`;
  $('#n-akis').textContent = S.events.length || '';
  $('#n-eylem').textContent = S.actions.length || '';
  $('#n-hafiza').textContent = S.memories.length || '';
  $('#n-not').textContent = (S.agenda || []).filter((a) => a.status === 'acik').length + S.intentions.length || '';
  $$('#nav button').forEach((b) => b.classList.toggle('sel', b.dataset.view === view));
  document.body.dataset.view = view;
  renderStatus();
  if (view === 'sohbet') renderMessages(); else if (view === 'zihin') renderZihin(); else if (view === 'takvim') renderTakvim(); else if (view === 'wards') renderWards(); else renderList();
}

// ---------- takvim ----------
// Tek bilesen: sohbetteki takvim karti ve Takvim ekrani ayni veriden (/api/takvim) ve ayni cizimden gelir.
// Veri canli: kart, mesaj yazildigi andaki listeyi degil, takvimin su anki halini gosterir.
const TZ = 'Europe/Istanbul';
const CAL = { off: 0, span: Number(store.get('calSpan', 1)) === 7 ? 7 : 1 };
const calCache = new Map(); // anahtar -> { at, data }
const dayKey = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ });
const calDayName = (ms) => {
  const k = dayKey(ms), today = dayKey(Date.now()), tomorrow = dayKey(Date.now() + 864e5), yesterday = dayKey(Date.now() - 864e5);
  const long = new Date(ms).toLocaleDateString('tr-TR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
  return k === today ? `Bugün · ${long}` : k === tomorrow ? `Yarın · ${long}` : k === yesterday ? `Dün · ${long}` : long;
};
const calTime = (ms) => new Date(ms).toLocaleTimeString('tr-TR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
async function calData(q, { fresh = false } = {}) {
  const key = new URLSearchParams(q).toString();
  const hit = calCache.get(key);
  if (hit && !fresh && Date.now() - hit.at < 30e3) return hit.data;
  const data = await api(`/api/takvim?${key}`);
  calCache.set(key, { at: Date.now(), data });
  return data;
}
function calHtml(d) {
  const now = Date.now();
  const days = [];
  for (let t = d.from; t < d.to; t += 864e5) days.push({ key: dayKey(t + 3600e3), ms: t + 3600e3, items: [] });
  const byKey = new Map(days.map((x) => [x.key, x]));
  for (const it of d.items) {
    const k = it.tur === 'gecikmis' ? dayKey(now) : dayKey(Math.max(it.bas, d.from));
    (byKey.get(k) || days[0])?.items.push(it);
  }
  return days.map((day) => {
    const isToday = day.key === dayKey(now);
    let nowDone = !isToday;
    const rows = [];
    for (const it of day.items) {
      const past = (it.bit || it.bas) < now && it.tur !== 'gecikmis' && !it.tumGun;
      if (!nowDone && !it.tumGun && it.tur !== 'gecikmis' && it.bas > now) { rows.push('<div class="cal-now" title="Şimdi"></div>'); nowDone = true; }
      const when = it.tumGun ? 'Tüm gün' : it.tur === 'gecikmis' ? 'Gecikti' : calTime(it.bas) + (it.bit && it.bit > it.bas ? `<br>${calTime(it.bit)}` : '');
      const tag = { gundem: 'gündem', hatirlatma: 'hatırlatma', gecikmis: dt(it.bas) }[it.tur];
      const sub = [it.yer, it.takvim, it.not].filter(Boolean).map(esc).join(' · ');
      const key = calKey(it);
      calSeen.set(key, it);
      const open = calOpen.has(key);
      rows.push(`<div class="cal-row t-${it.tur}${past ? ' past' : ''}" data-calitem="${esc(key)}" role="button" tabindex="0" aria-expanded="${open}"><time>${when}</time><i aria-hidden="true"></i><div><b>${esc(it.baslik)}</b>${tag ? `<span class="tag">${esc(tag)}</span>` : ''}${sub && !open ? `<small>${sub}</small>` : ''}</div>${open ? calDetailHtml(it) : ''}</div>`);
    }
    if (!nowDone && rows.length) rows.push('<div class="cal-now" title="Şimdi"></div>');
    return `<section class="cal-day${isToday ? ' today' : ''}"><h3>${esc(calDayName(day.ms))}</h3><div class="cal-list">${rows.length ? rows.join('') : '<div class="cal-empty">Bu gün için bir şey yok.</div>'}</div></section>`;
  }).join('');
}
// Uygulama icinde ayrinti: Google'a gitmeden etkinligin saati, yeri, aciklamasi; gundemi buradan kapatma
const calSeen = new Map(); // anahtar -> kalem (son cizimden)
const calOpen = new Set(); // acik ayrintilar
const calKey = (it) => `${it.tur}:${it.id ?? ''}:${it.bas}:${it.baslik}`;
function calDetailHtml(it) {
  const tarih = new Date(it.bas).toLocaleDateString('tr-TR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
  const saat = it.tumGun ? 'Tüm gün' : `${calTime(it.bas)}${it.bit && it.bit > it.bas ? ` – ${calTime(it.bit)}` : ''}`;
  const kalan = !it.tumGun && it.bas > Date.now() ? relTime(it.bas) : '';
  const rows = [
    ['Ne zaman', `${tarih}, ${saat}${kalan ? ` · ${kalan}` : ''}`],
    it.yer && ['Yer', it.yer],
    it.takvim && ['Takvim', it.takvim + (it.tekrar ? ' · tekrarlayan' : '')],
    it.tur !== 'etkinlik' && ['Tür', { gundem: 'Gündem kalemi', gecikmis: 'Gündem kalemi (gecikmiş)', hatirlatma: 'Seneschal\'ın hatırlatması' }[it.tur]],
    it.not && ['Not', it.not],
    it.aciklama && ['Açıklama', it.aciklama],
  ].filter(Boolean);
  const acts = it.tur === 'gundem' || it.tur === 'gecikmis'
    ? `<div class="acts"><button class="btn primary" data-caldone="${it.id}">Tamamlandı</button><button class="btn" data-calcancel="${it.id}">İptal et</button></div>`
    : '';
  return `<div class="cal-detail"><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${acts}</div>`;
}
function relTime(ms) {
  const m = Math.round((ms - Date.now()) / 60e3);
  if (m < 60) return `${m} dakika sonra`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} saat${m % 60 ? ` ${m % 60} dakika` : ''} sonra` : `${Math.round(h / 24)} gün sonra`;
}
function calRerender() {
  if (view === 'takvim') renderTakvim(); else if (view === 'sohbet') renderMessages();
}

function calCardHtml(w) {
  const q = { from: w.from, to: w.to };
  const hit = calCache.get(new URLSearchParams(q).toString());
  const multi = w.to - w.from > 864e5 + 3600e3;
  const title = multi ? `${new Date(w.from + 3600e3).toLocaleDateString('tr-TR', { timeZone: TZ, day: 'numeric', month: 'long' })} – ${new Date(w.to - 3600e3).toLocaleDateString('tr-TR', { timeZone: TZ, day: 'numeric', month: 'long' })}` : calDayName(w.from + 3600e3);
  return `<div class="calcard${multi ? ' multi' : ''}" data-calfrom="${w.from}" data-calto="${w.to}"><div class="cal-cardhead"><b>${esc(title)}</b><button type="button" data-opencal="${w.from}">Takvimi aç ›</button></div><div class="cal-in">${hit ? calHtml(hit.data) : '<div class="cal-empty">Takvim yükleniyor…</div>'}</div></div>`;
}
function hydrateCalCards(box, stick) {
  box.querySelectorAll('.calcard').forEach(async (el) => {
    const q = { from: el.dataset.calfrom, to: el.dataset.calto };
    try {
      const d = await calData(q);
      const html = calHtml(d);
      const inner = el.querySelector('.cal-in');
      if (inner.innerHTML !== html) { inner.innerHTML = html; if (stick) box.scrollTop = box.scrollHeight; }
    } catch (e) { el.querySelector('.cal-in').innerHTML = `<div class="cal-empty">Takvim okunamadı: ${esc(e.message)}</div>`; }
  });
}
async function renderTakvim({ fresh = false } = {}) {
  $$('[data-calspan]').forEach((b) => b.classList.toggle('sel', Number(b.dataset.calspan) === CAL.span));
  const body = $('#calBody');
  try {
    const d = await calData({ gun_sonra: CAL.off, gun: CAL.span }, { fresh });
    const first = d.from + 3600e3;
    $('#calTitle').textContent = CAL.span === 1
      ? calDayName(first)
      : `${new Date(first).toLocaleDateString('tr-TR', { timeZone: TZ, day: 'numeric', month: 'long' })} – ${new Date(d.to - 3600e3).toLocaleDateString('tr-TR', { timeZone: TZ, day: 'numeric', month: 'long' })}`;
    $('#calSub').textContent = d.google
      ? `Google Takvim, gündem ve hatırlatmalar${d.esitleme ? ` · son eşitleme ${hm(d.esitleme)}` : ''}`
      : 'Gündem ve hatırlatmalar · Google Takvim bağlı değil (Ayarlar → Takvim)';
    body.innerHTML = calHtml(d);
    const today = d.items.filter((i) => dayKey(i.bas) === dayKey(Date.now()) && i.tur !== 'gecikmis').length;
    if (CAL.off === 0) $('#n-takvim').textContent = today || '';
  } catch (e) { body.innerHTML = `<div class="cal-empty">Takvim okunamadı: ${esc(e.message)}</div>`; }
}
document.addEventListener('keydown', (e) => {
  const row = e.target.closest?.('[data-calitem]');
  if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); row.click(); }
});
document.addEventListener('click', (e) => {
  const mv = e.target.closest('[data-calmove]');
  if (mv) { const n = Number(mv.dataset.calmove); CAL.off = n === 0 ? 0 : CAL.off + n * CAL.span; renderTakvim(); return; }
  const sp = e.target.closest('[data-calspan]');
  if (sp) { CAL.span = Number(sp.dataset.calspan); store.set('calSpan', CAL.span); if (CAL.span === 7) CAL.off = 0; renderTakvim(); return; }
  const done = e.target.closest('[data-caldone], [data-calcancel]');
  if (done) {
    const id = done.dataset.caldone || done.dataset.calcancel;
    api('/api/gundem/durum', { id: Number(id), durum: done.dataset.caldone ? 'bitti' : 'iptal' })
      .then(() => { calCache.clear(); toast(done.dataset.caldone ? 'Tamamlandı' : 'İptal edildi'); calRerender(); })
      .catch((err) => toast(err.message));
    return;
  }
  if (e.target.closest('.cal-detail')) return;
  const row = e.target.closest('[data-calitem]');
  if (row) { const k = row.dataset.calitem; if (calOpen.has(k)) calOpen.delete(k); else calOpen.add(k); calRerender(); return; }
  const op = e.target.closest('[data-opencal]');
  if (op) {
    // Kartin gunune git
    const diff = Math.round((new Date(dayKey(Number(op.dataset.opencal) + 3600e3)) - new Date(dayKey(Date.now()))) / 864e5);
    CAL.off = diff; CAL.span = 1; view = 'takvim'; store.set('view', view); render();
  }
});
$('#calAdd').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/gundem', { baslik: $('#calAddTitle').value.trim(), zaman: new Date($('#calAddTime').value).toISOString() });
    $('#calAddTitle').value = '';
    calCache.clear();
    toast('Eklendi');
    renderTakvim({ fresh: true });
  } catch (err) { toast(err.message); }
});
// Gelen her guncellemede (yeni etkinlik, gundem degisikligi) takvim verisi tazelenir
// Silmek yerine eskit: kart eski veriyi gostermeye devam eder, arkadan tazelenir (titreme yok)
const calInvalidate = () => { for (const v of calCache.values()) v.at = 0; };

// ---------- wards ----------
// Ward tarifini cizer. Guvenlik: tarif ve veriden gelen her metin esc() ile kacislanir; tarifte HTML yoktur.
// Eylemler yalnizca "blok, eylem, kalem" olarak sunucuya gider; hangi skill'in calisacagina sunucu karar verir.
const wardCache = new Map(); // id -> { at, data }
const wardInvalidate = () => { for (const v of wardCache.values()) v.at = 0; };
const WD = { open: null, importing: false, preview: null };
async function wardData(id, { fresh = false } = {}) {
  const hit = wardCache.get(id);
  if (hit && !fresh && Date.now() - hit.at < 30e3) return hit.data;
  const data = await api(`/api/ward?id=${encodeURIComponent(id)}`);
  wardCache.set(id, { at: Date.now(), data });
  return data;
}
const wDate = (ms) => (ms ? new Date(ms).toLocaleString('tr-TR', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const W_COLS = { baslik: 'Başlık', bas: 'Zaman', bit: 'Bitiş', yer: 'Yer', not: 'Not', durum: 'Durum', konu: 'Konu', takvim: 'Takvim' };
const W_DURUM = { acik: 'açık', bitti: 'bitti', iptal: 'iptal' };
function wardCell(col, it) {
  const v = it[col];
  if (v == null || v === '') return '';
  if (col === 'bas' || col === 'bit') return esc(wDate(v));
  if (col === 'durum') return esc(W_DURUM[v] || v);
  return esc(v);
}
function wardHtml(w) {
  const wid = w.id;
  return `<div class="ward">${w.tarif.bloklar.map((b, bi) => {
    const d = w.veri[bi];
    const head = b.baslik ? `<h4>${esc(b.baslik)}</h4>` : '';
    if (b.tip === 'baslik') return `<h3 class="w-h">${esc(b.metin)}</h3>`;
    if (b.tip === 'metin') return `<p class="w-p">${esc(b.metin).replace(/\n/g, '<br>')}</p>`;
    if (b.tip === 'zaman') return `<div class="w-block">${head}${calHtml(d)}</div>`;
    if (b.tip === 'sayi') return `<div class="w-block"><div class="w-stat"><b>${d.items.length}</b><span>${esc(b.etiket)}</span></div></div>`;
    if (b.tip === 'tablo') {
      if (!d.items.length) return `<div class="w-block">${head}<div class="w-empty">Boş.</div></div>`;
      return `<div class="w-block">${head}<table><thead><tr>${b.sutunlar.map((c) => `<th>${esc(W_COLS[c] || c)}</th>`).join('')}</tr></thead><tbody>${d.items.map((it) => `<tr>${b.sutunlar.map((c) => `<td>${wardCell(c, it)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (b.tip === 'liste' || b.tip === 'onay') {
      if (!d.items.length) return `<div class="w-block">${head}<div class="w-empty">${esc(b.bos || 'Boş.')}</div></div>`;
      const rows = d.items.map((it) => {
        const sub = [it.bas ? wDate(it.bas) : '', it.yer, it.not, it.konu].filter(Boolean).map(esc).join(' · ');
        const done = it.durum === 'bitti';
        const canAct = it.id != null;
        const check = b.tip === 'onay'
          ? `<input type="checkbox" class="w-check" ${done ? 'checked disabled' : canAct ? `data-wact="${wid}" data-blok="${bi}" data-oge="${esc(it.id)}"` : 'disabled'} aria-label="${esc(b.isaretle.etiket)}">`
          : '';
        const acts = b.tip === 'liste' && canAct && b.eylemler.length
          ? `<div class="w-acts">${b.eylemler.map((a, ei) => `<button class="btn" data-wact="${wid}" data-blok="${bi}" data-eylem="${ei}" data-oge="${esc(it.id)}">${esc(a.etiket)}</button>`).join('')}</div>`
          : '';
        return `<div class="w-item${done ? ' done' : ''}">${check}<div><b>${esc(it.baslik)}</b>${sub ? `<small>${sub}</small>` : ''}</div>${acts}</div>`;
      }).join('');
      return `<div class="w-block">${head}<div class="w-list">${rows}</div></div>`;
    }
    if (b.tip === 'dugme') return `<div class="w-block"><button class="btn primary" data-wact="${wid}" data-blok="${bi}">${esc(b.eylem.etiket)}</button></div>`;
    if (b.tip === 'form') {
      const type = { metin: 'text', zaman: 'datetime-local', sayi: 'number' };
      return `<div class="w-block">${head}<form class="w-form" data-wform="${wid}" data-blok="${bi}">${b.alanlar.map((f) => `<label>${esc(f.etiket)}<input name="${esc(f.ad)}" type="${type[f.tur]}" maxlength="500"></label>`).join('')}<button class="btn primary" type="submit">${esc(b.gonder.etiket)}</button></form></div>`;
    }
    return '';
  }).join('')}</div>`;
}
function wardCardHtml(w) {
  const hit = wardCache.get(w.id);
  return `<div class="wardcard" data-ward="${Number(w.id)}">${hit ? wardCardInner(hit.data) : '<div class="w-empty">Ward yükleniyor…</div>'}</div>`;
}
function wardCardInner(d) {
  const save = d.kayitli ? '<button class="btn" disabled>Kayıtlı ✓</button>' : `<button class="btn primary" data-wsave="${d.id}">Wards'a kaydet</button>`;
  return `<div class="w-cardhead"><b>${esc(d.ad)}</b><div class="acts">${save}<button class="btn" data-wopen="${d.id}">Aç ›</button></div></div>${wardHtml(d)}`;
}
function hydrateWardCards(box, stick) {
  box.querySelectorAll('.wardcard').forEach(async (el) => {
    const id = Number(el.dataset.ward);
    try {
      const html = wardCardInner(await wardData(id));
      if (el.innerHTML !== html) { el.innerHTML = html; if (stick) box.scrollTop = box.scrollHeight; }
    } catch (e) { el.innerHTML = `<div class="w-empty">${/bulunamadı/.test(e.message) ? 'Bu ward silinmiş.' : `Ward açılamadı: ${esc(e.message)}`}</div>`; }
  });
}
async function renderWards() {
  const page = $('#wardsPage');
  if (WD.open) {
    try {
      const d = await wardData(WD.open);
      page.innerHTML = `<div class="ward-detail-head"><button class="icon-btn" data-wback aria-label="Wards">‹</button><h2>${esc(d.ad)}</h2><div class="acts">
        ${d.kayitli ? '' : `<button class="btn primary" data-wsave="${d.id}">Kaydet</button>`}
        <button class="btn" data-wrename="${d.id}">Yeniden adlandır</button><button class="btn" data-wshare="${d.id}">Paylaş</button><button class="btn danger" data-wdel="${d.id}">Sil</button></div></div>
        <p class="ward-perm">${d.kaynak === 'paylasilan' ? 'Paylaşılan ward · ' : ''}${esc(d.izin.metin)}</p>${wardHtml(d)}`;
    } catch (e) { WD.open = null; toast(e.message); renderWards(); }
    return;
  }
  let list = [];
  try { list = (await api('/api/wards')).wards; } catch (e) { toast(e.message); }
  const saved = list.filter((w) => w.kayitli);
  const temp = list.filter((w) => !w.kayitli);
  $('#n-wards').textContent = saved.length || '';
  const tile = (w) => `<button class="ward-tile" data-wopen="${w.id}"><b>${esc(w.ad)}</b>${w.aciklama ? `<span>${esc(w.aciklama)}</span>` : ''}<small>${w.kaynak === 'paylasilan' ? 'paylaşılan · ' : ''}${esc(w.izin)}</small></button>`;
  const imp = WD.importing ? `<div class="ward-import"><b>Paylaşılan bir ward'ı içe al</b><textarea id="wImport" placeholder='{"v":1,"ad":"…","bloklar":[…]}' spellcheck="false"></textarea>
    ${WD.preview ? `<div class="perm">"<b>${esc(WD.preview.tarif.ad)}</b>" kurulursa: ${esc(WD.preview.izin.metin)}. Kendi verini görürsün; paylaşan kişinin verisi gelmez.</div>` : ''}
    <div class="acts"><button class="btn" data-wpreview>Önizle</button>${WD.preview ? '<button class="btn primary" data-winstall>Kur</button>' : ''}<button class="btn" data-wimportclose>Vazgeç</button></div></div>` : '';
  page.innerHTML = `<div class="wards-head"><div><h2>Wards</h2><p>Seneschal'ın senin için kurduğu ekranlar. Sohbette "bana … gösteren bir ekran yap" de; beğendiğini buraya kaydet.</p></div><div class="acts"><button class="btn" data-wimport>İçe al</button></div></div>
    ${imp}${saved.length ? `<div class="ward-grid">${saved.map(tile).join('')}</div>` : `<div class="ward-empty">Henüz kayıtlı bir ward yok.${temp.length ? ' Aşağıdakileri açıp kaydedebilirsin.' : ''}</div>`}
    ${temp.length ? `<h3 class="wards-sub">Kaydedilmemiş</h3><p class="wards-subnote">Sohbette kurulan ama kaydedilmeyen ward'lar. Kaydetmezsen 7 gün sonra silinir.</p><div class="ward-grid temp">${temp.map(tile).join('')}</div>` : ''}`;
  if (WD.importing && WD.draft) $('#wImport').value = WD.draft;
}
async function wardAct(payload) {
  try {
    const out = await api('/api/ward/eylem', payload);
    toast(out.ok ? 'Tamam' : out.text.slice(0, 160));
  } catch (e) { toast(e.message); }
  wardCache.delete(Number(payload.id));
  calInvalidate();
  if (view === 'wards') renderWards(); else renderMessages();
}
document.addEventListener('click', async (e) => {
  const t = e.target;
  const act = t.closest('[data-wact]');
  if (act) {
    if (act.type === 'checkbox') act.disabled = true;
    else act.disabled = true;
    return wardAct({ id: Number(act.dataset.wact), blok: Number(act.dataset.blok), eylem: act.dataset.eylem != null ? Number(act.dataset.eylem) : undefined, oge: act.dataset.oge });
  }
  const open = t.closest('[data-wopen]');
  if (open) { WD.open = Number(open.dataset.wopen); view = 'wards'; store.set('view', view); return render(); }
  if (t.closest('[data-wback]')) { WD.open = null; return renderWards(); }
  const save = t.closest('[data-wsave]');
  if (save) {
    try { await api('/api/ward/kaydet', { id: Number(save.dataset.wsave), kayitli: true }); wardCache.delete(Number(save.dataset.wsave)); toast("Wards'a kaydedildi"); } catch (err) { toast(err.message); }
    return view === 'wards' ? renderWards() : renderMessages();
  }
  const ren = t.closest('[data-wrename]');
  if (ren) {
    const ad = prompt('Yeni ad', $('.ward-detail-head h2')?.textContent || '');
    if (!ad) return;
    try { await api('/api/ward/adlandir', { id: Number(ren.dataset.wrename), ad }); wardCache.delete(Number(ren.dataset.wrename)); } catch (err) { toast(err.message); }
    return renderWards();
  }
  const del = t.closest('[data-wdel]');
  if (del) {
    if (!confirm('Bu ward silinsin mi? Verilerine dokunulmaz, yalnızca ekran silinir.')) return;
    try { await api('/api/ward/sil', { id: Number(del.dataset.wdel) }); WD.open = null; toast('Silindi'); } catch (err) { toast(err.message); }
    return renderWards();
  }
  const share = t.closest('[data-wshare]');
  if (share) {
    try {
      const { tarif } = await api(`/api/ward/disa?id=${Number(share.dataset.wshare)}`);
      const json = JSON.stringify(tarif);
      try { await navigator.clipboard.writeText(json); toast('Tarif kopyalandı. Yalnızca tarif paylaşılır, verin değil.'); }
      catch { prompt('Tarifi kopyala (verin değil, yalnızca ekran tarifi):', json); }
    } catch (err) { toast(err.message); }
    return;
  }
  if (t.closest('[data-wimport]')) { WD.importing = true; WD.preview = null; WD.draft = ''; return renderWards(); }
  if (t.closest('[data-wimportclose]')) { WD.importing = false; WD.preview = null; return renderWards(); }
  if (t.closest('[data-wpreview]')) {
    WD.draft = $('#wImport').value;
    try { WD.preview = await api('/api/ward/onizle', { tarif: WD.draft }); } catch (err) { WD.preview = null; toast(err.message); }
    return renderWards();
  }
  if (t.closest('[data-winstall]') && WD.preview) {
    try { const r = await api('/api/ward/ice', { tarif: WD.preview.tarif }); WD.importing = false; WD.preview = null; WD.open = r.id; toast('Ward kuruldu'); } catch (err) { toast(err.message); }
    return renderWards();
  }
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-wform]');
  if (!f) return;
  e.preventDefault();
  const form = {};
  for (const inp of f.querySelectorAll('input[name]')) {
    if (!inp.value) continue;
    form[inp.name] = inp.type === 'datetime-local' ? new Date(inp.value).toISOString() : inp.value;
  }
  f.querySelector('button[type=submit]').disabled = true;
  wardAct({ id: Number(f.dataset.wform), blok: Number(f.dataset.blok), form });
});

// ---------- zihin kuresi ----------
// Kure bir kez kurulur (her yeniden cizimde degil); veri /api/zihin'den, renk tilsimdan.
let ZK = null; // { mod, globe, types, graph }
let zihinTimer = 0;
const zTime = (t) => (t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
async function loadZihin() {
  if (!ZK?.globe) return;
  try { ZK.graph = await api('/api/zihin'); ZK.globe.update(ZK.graph); renderZihinChips(); } catch (e) { toast(e.message); }
}
const zihinSoon = () => { clearTimeout(zihinTimer); zihinTimer = setTimeout(loadZihin, 1500); };
function renderZihinChips() {
  const counts = {};
  for (const n of ZK.graph?.nodes || []) counts[n.tur] = (counts[n.tur] || 0) + 1;
  $('#zchips').innerHTML = Object.entries(ZK.mod.TURLER).map(([k, t]) => `<button class="${ZK.types.has(k) ? 'sel' : ''}" data-ztur="${k}">${t}<em>${counts[k] || 0}</em></button>`).join('');
}
function zihinDetail(n) {
  const box = $('#zdetail');
  if (!n) { box.classList.remove('show'); return; }
  const forget = (n.tur === 'ani' || n.tur === 'temel') ? `<button class="btn" data-forget="${n.ref}">Unut</button>` : '';
  const extra = n.tur === 'gundem' && n.due ? `<div class="zmeta">Tarih: ${zTime(n.due)}</div>` : n.tur === 'konusma' && n.start ? `<div class="zmeta">${zTime(n.start)} – ${zTime(n.ts)}</div>` : '';
  box.innerHTML = `<button class="zclose" data-zclose aria-label="Kapat">×</button><div class="zkind">${esc(ZK.mod.TURLER[n.tur] || n.tur)}${n.alt && n.tur !== 'olay' ? ` · ${esc(n.alt)}` : ''}</div><h3>${esc(n.baslik)}</h3><p>${esc(n.metin)}</p><div class="zmeta">${zTime(n.ts)}</div>${extra}${forget}`;
  box.classList.add('show');
}
async function renderZihin() {
  if (ZK?.globe) { ZK.globe.setColor(S.tilsim); return; }
  if (ZK?.loading) return;
  ZK = { loading: true, types: new Set(['temel', 'ani', 'konusma', 'gundem', 'olay', 'icses']) };
  try {
    const mod = await import('/zihin.js');
    const tip = $('#ztip');
    const globe = mod.mount($('#zihinCanvas'), {
      color: S.tilsim || '#f0a35e',
      onOpen: (n) => zihinDetail(n),
      onHover: (n, x, y) => {
        if (!n) { tip.classList.remove('show'); return; }
        tip.innerHTML = `<b>${esc(n.baslik)}</b>${esc(String(n.metin || '').slice(0, 140))}${(n.metin || '').length > 140 ? '…' : ''}`;
        // Kenarda tasmasin: sigmiyorsa imlecin soluna/ustune gecer
        const wrap = $('#zihinWrap').getBoundingClientRect();
        const tx = x + 14 + tip.offsetWidth > wrap.width - 8 ? x - 14 - tip.offsetWidth : x + 14;
        const ty = y + 14 + tip.offsetHeight > wrap.height - 8 ? y - 14 - tip.offsetHeight : y + 14;
        tip.style.transform = `translate(${Math.round(Math.max(8, tx))}px, ${Math.round(Math.max(8, ty))}px)`;
        tip.classList.add('show');
      },
    });
    ZK = { ...ZK, mod, globe, loading: false };
    globe.setThinking(thinking.cevap || thinking.olay || thinking.ic);
    await loadZihin();
  } catch (e) { ZK = null; toast(`Zihin açılamadı: ${e.message}`); }
}
$('#zq').addEventListener('input', (e) => ZK?.globe?.setFilter({ q: e.target.value }));
$('#zihinWrap').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-ztur]');
  if (chip && ZK) {
    const k = chip.dataset.ztur;
    if (ZK.types.has(k)) ZK.types.delete(k); else ZK.types.add(k);
    ZK.globe.setFilter({ types: new Set(ZK.types) });
    renderZihinChips();
  }
  if (e.target.closest('[data-zclose]')) zihinDetail(null);
});

function setupCard() {
  const st = S.status;
  const steps = [
    ['Düşünebiliyor', st.model.ok === true, 'model', 'Model'],
    ['Telegram ile telefonuna ulaşabiliyor', S.telegram.owner, 'telegram', 'Telegram'],
    ['E-postanı görebiliyor', Boolean(st.email?.ok), 'eposta', 'E-posta'],
    ['Dosyalarını görebiliyor', (S.dirs || []).length > 0, 'algi', 'Algı'],
  ];
  if (steps.every((s) => s[1]) || store.get('setupHidden', '') === '1') return '';
  return `<div class="setup"><h3>Onu tamamla</h3><p>Ne kadar çok şey görürse o kadar işe yarar. İstediğin zaman Ayarlar'dan değiştirebilirsin.</p>
    ${steps.map(([t, ok, sec, b]) => `<div class="step ${ok ? 'done' : ''}"><span class="mark">${ok ? '✓' : ''}</span><span>${t}</span>${ok ? '<small>tamam</small>' : `<button class="btn" data-open="${sec}">${b}</button>`}</div>`).join('')}
    <div class="actions" style="margin-top:12px"><button class="btn" id="hideSetup">Şimdilik gizle</button></div></div>`;
}

function renderMessages() {
  const box = $('#msgs');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
  const acts = new Map(S.actions.map((a) => [a.id, a]));
  const ad = S.kimlik?.ad;
  const html = [];
  if (!ad) {
    html.push(`<div class="birth"><div class="kindlabel">SENESCHAL</div><svg class="seed" aria-hidden="true"><use href="#sigil"/></svg>
      <h2>Henüz bir adı yok.</h2><p>Görünmez bir sağ kol, ikinci bir kişilik. Adını sen değil, kendisi koyacak.</p>
      <button class="btn primary" id="bornBtn">Adın ne olmalı?</button></div>`);
  } else if (!S.messages.length) {
    html.push(`<div class="birth"><svg class="seed" aria-hidden="true"><use href="#sigil"/></svg><h2>${esc(ad)} burada.</h2><p>Ona bir şey yaz ya da hayatına akanları izlemesine izin ver.</p></div>`);
  }
  if (ad) { const sc = setupCard(); if (sc) html.push(sc); }
  let lastDay = '';
  let lastTs = 0;
  for (const m of S.messages) {
    const day = dayLabel(m.ts);
    if (day !== lastDay) html.push(`<div class="day">${esc(day)}</div>`);
    // Ayni gun icinde 3 saatten uzun ara: yeni konusma (oncekiler ona ozet olarak tasinir)
    else if (lastTs && m.ts - lastTs >= 3 * 3600e3) html.push(`<div class="day">Yeni konuşma · ${Math.round((m.ts - lastTs) / 3600e3)} saat sonra</div>`);
    lastDay = day;
    lastTs = m.ts;
    if (m.role === 'sahip') {
      const imgs = m.meta?.ekler?.length ? `<div class="m-imgs">${m.meta.ekler.map((r) => `<img src="/api/ek?yol=${encodeURIComponent(r)}" alt="Gönderdiğin görsel" loading="lazy">`).join('')}</div>` : '';
      html.push(`<div class="m me">${imgs}${m.text === '(görsel)' && imgs ? '' : md(m.text)}<span class="meta">${hm(m.ts)}${m.channel !== 'web' ? ` · ${esc(m.channel)}` : ''}</span></div>`);
      if (m.meta) html.push(`<div class="tline">${thoughtBox(m.meta, `m${m.id}`)}</div>`);
      continue;
    }
    const quiet = m.channel === 'sessiz';
    const cls = ['m', 'it', m.urgency === 'cevap' ? '' : 'pro', m.urgency === 'acil' ? 'acil' : '', quiet ? 'quiet' : ''].join(' ');
    const id = Number((m.text.match(/#(\d+)/) || [])[1]);
    const a = id && (m.channel === 'rapor' || m.channel === 'onay') ? acts.get(id) : null;
    const open = a && ['golge', 'onay_bekliyor'].includes(a.status) && !a.feedback;
    const btns = !open ? '' : a.status === 'golge'
      ? `<div class="acts"><button class="btn primary" data-decide="${a.id}" data-k="yap">Yap</button></div>`
      : `<div class="acts"><button class="btn primary" data-decide="${a.id}" data-k="evet">Evet</button><button class="btn" data-decide="${a.id}" data-k="hayir">Hayır</button></div>`;
    const chip = m.urgency === 'cevap' ? '' : quiet ? '<span class="chip">sessiz not</span>' : m.urgency === 'acil' ? '<span class="chip red">acil</span>' : m.channel === 'onay' ? '<span class="chip gold">izin istiyor</span>' : m.channel === 'rapor' ? '<span class="chip gold">gölge</span>' : '<span class="chip gold">kendiliğinden</span>';
    const cards = (m.meta?.widgets || []).map((w) => (w.tur === 'takvim' ? calCardHtml(w) : w.tur === 'ward' ? wardCardHtml(w) : '')).join('');
    html.push(`<div class="${cls}">${SIGIL}<div><div class="who"><b>${esc(ad || 'Seneschal')}</b>${chip}<span class="meta">${hm(m.ts)}</span></div><div class="content">${md(m.text)}</div>${cards}${btns}</div></div>`);
  }
  html.push(`<div class="typing ${thinking.cevap ? 'show' : ''}" id="typing">${SIGIL}<div><div class="tlive">${thinking.cevap ? thoughtBox({ dusunce: liveThink, adimlar: liveSteps }, 'live', true) : ''}</div><div class="content">${partial ? md(stripThink(partial)) : '<span class="dots"><i></i><i></i><i></i></span>'}</div></div></div>`);
  box.innerHTML = html.join('');
  hydrateCalCards(box, nearBottom || thinking.cevap);
  hydrateWardCards(box, nearBottom || thinking.cevap);
  if (nearBottom || thinking.cevap) box.scrollTop = box.scrollHeight;
}

const STATUS = { yeni: 'yeni', not_edildi: 'not edildi', dusunuldu: 'düşünüldü', yapildi: 'yapıldı', golge: 'gölge', onay_bekliyor: 'onay bekliyor', reddedildi: 'reddedildi', engellendi: 'engellendi', hata: 'hata' };
const statusName = (s) => STATUS[s] || s;
const KIND = { gercek: 'bilgi', kisi: 'kişi', iliski: 'ilişki', aliskanlik: 'alışkanlık', tercih: 'tercih', tepki: 'ders', olay: 'olay' };

function renderList() {
  const [title, lead] = VIEWS[view];
  $('#listTitle').textContent = title;
  $('#listLead').textContent = lead;
  const q = $('#q').value.trim().toLocaleLowerCase('tr-TR');
  const pane = $('#pane');
  if (view === 'ic') {
    const head = `<div class="row summary"><div class="h"><b>Şu an</b><span>${S.museMinutes ? `${S.museMinutes} dakikada bir, sen başındayken` : 'kapalı (Ayarlar)'}</span><span class="spacer"></span><button class="btn" id="museBtn">Şimdi düşün</button></div>${S.odak ? esc(S.odak) : '<span class="why">Bilgisayarda ne kadar süredir ne açık, henüz bilmiyor.</span>'}</div>`;
    pane.innerHTML = head + ((S.musings || []).map((m) => `<div class="row"><div class="h"><span>${dt(m.ts)}</span></div><i>${esc(m.text)}</i></div>`).join('')
      || '<div class="empty">Henüz aklından bir şey geçmedi. Sen bilgisayar başındayken birkaç dakikada bir düşünür.</div>');
  } else if (view === 'akis') {
    pane.innerHTML = S.events.map((e) => `<div class="row"><div class="h"><b>${esc(e.source)}</b><span>${dt(e.ts)}</span><span class="chip t-${e.status}">${esc(statusName(e.status))}</span>${e.salience != null ? `<span>önem ${e.salience}/10</span>` : ''}</div>${esc(e.text)}${e.why ? `<div class="why">→ ${esc(e.why)}</div>` : ''}</div>`).join('')
      || '<div class="empty">Henüz bir şey görmedi.</div>';
  } else if (view === 'eylem') {
    pane.innerHTML = S.actions.map((a) => `<div class="row"><div class="h"><b>${esc(a.tool)}</b><span>#${a.id} · ${dt(a.ts)}</span><span class="chip t-${a.status}">${esc(statusName(a.status))}</span><span class="chip">${esc(a.tier)}</span></div><div>${esc(JSON.stringify(a.args)).slice(0, 300)}</div>${a.result || a.reason ? `<div class="why">${esc(String(a.result || a.reason).slice(0, 300))}</div>` : ''}</div>`).join('')
      || '<div class="empty">Henüz bir şey yapmadı.</div>';
  } else if (view === 'hafiza') {
    const list = S.memories.filter((m) => !q || `${m.subject} ${m.text} ${m.kind}`.toLocaleLowerCase('tr-TR').includes(q));
    const head = q ? '' : `<div class="row summary"><div class="h"><b>Kendi özeti</b><span>${S.reflectAt ? `son düşünme ${dt(S.reflectAt)}` : 'henüz düşünmedi'}</span><span class="spacer"></span><button class="btn" id="reflectBtn">Şimdi düşün</button></div>${S.ozet ? md(S.ozet) : '<span class="why">Yeterince yaşayınca kendi kendine hafızasını düzenler ve burada bir özet tutar.</span>'}</div>`;
    pane.innerHTML = head + (list.map((m) => `<div class="row"><div class="h"><b>${esc(m.subject || KIND[m.kind] || m.kind)}</b><span class="chip">${esc(KIND[m.kind] || m.kind)}</span>${m.core ? '<span class="chip gold">temel</span>' : ''}<span class="spacer"></span><button class="btn" data-forget="${m.id}">Unut</button></div>${esc(m.text)}</div>`).join('')
      || `<div class="empty">${q ? 'Eşleşen bir şey yok.' : 'Hafıza boş.'}</div>`);
  } else {
    const AG = { acik: 'açık', bitti: 'bitti', iptal: 'iptal' };
    const agenda = (S.agenda || []).map((a) => `<div class="row${a.status === 'acik' ? '' : ' done'}"><div class="h"><b>${esc(a.title)}</b>${a.due ? `<span>${dt(a.due)}</span>` : ''}<span class="chip${a.status === 'acik' ? ' gold' : ''}">${AG[a.status] || esc(a.status)}</span></div>${a.note ? esc(a.note) : ''}</div>`).join('');
    const notes = S.intentions.map((i) => `<div class="row"><div class="h"><b>${dt(i.due)}</b><span class="chip">not</span></div>${esc(i.text)}</div>`).join('');
    pane.innerHTML = (agenda ? `<div class="list-sub">Gündem</div>${agenda}` : '') + (notes ? `<div class="list-sub">Kendine notlar</div>${notes}` : '')
      || '<div class="empty">Gündemi boş. Sınav, teslim ya da beklediğin bir cevaptan bahsedersen takip eder.</div>';
  }
}

function setView(v) {
  view = v; store.set('view', v);
  document.body.classList.remove('menu');
  render();
  if (v === 'sohbet') setTimeout(() => $('#t').focus(), 0);
}

// ---------- eylemler ----------
async function send(text, gorseller = []) {
  try { await api('/api/say', { text, gorseller }); } catch (e) { toast(e.message); }
}

// ---------- gorsel ekleme ----------
// Atac, yapistirma (Ctrl+V) ya da surukle-birak. Buyukler tarayicida 1600 piksele kucultulur (yukleme ve model kotasi icin).
let pending = [];
async function shrink(file) {
  if (file.type === 'image/gif' && file.size < 4e6) return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === 'image/png' && k === 1 && file.size < 3e6 ? 'image/png' : 'image/jpeg', 0.86);
}
async function addFiles(files) {
  const imgs = [...files].filter((f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type));
  if (!imgs.length) return;
  for (const f of imgs) {
    if (pending.length >= 4) { toast('En fazla 4 görsel.'); break; }
    try { pending.push(await shrink(f)); } catch { toast(`${f.name || 'Görsel'} okunamadı.`); }
  }
  renderAttach();
}
function renderAttach() {
  $('#attachRow').innerHTML = pending.map((u, i) => `<div class="att"><img src="${u}" alt=""><button type="button" data-unattach="${i}" aria-label="Kaldır">×</button></div>`).join('');
  $('#attachRow').classList.toggle('show', pending.length > 0);
}
$('#attachBtn').onclick = () => $('#attachInput').click();
$('#msgs').addEventListener('click', (e) => { const img = e.target.closest('.m-imgs img'); if (img) img.classList.toggle('big'); });
$('#attachInput').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
$('#attachRow').addEventListener('click', (e) => { const b = e.target.closest('[data-unattach]'); if (b) { pending.splice(Number(b.dataset.unattach), 1); renderAttach(); } });
$('#t').addEventListener('paste', (e) => { const files = [...(e.clipboardData?.files || [])]; if (files.some((f) => f.type.startsWith('image/'))) { e.preventDefault(); addFiles(files); } });
$('#composer').addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#composer').classList.add('drop'); } });
$('#composer').addEventListener('dragleave', () => $('#composer').classList.remove('drop'));
$('#composer').addEventListener('drop', (e) => { e.preventDefault(); $('#composer').classList.remove('drop'); addFiles(e.dataTransfer.files); });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.view) setView(b.dataset.view);
    else if (b.dataset.open) openSettings(b.dataset.open);
    else if (b.id === 'bornBtn') send('Adın ne olmalı?');
    else if (b.id === 'hideSetup') { store.set('setupHidden', '1'); renderMessages(); }
    else if (b.dataset.decide) { b.disabled = true; const r = await api(`/api/action/${b.dataset.decide}`, { karar: b.dataset.k }); toast(r.text.slice(0, 140)); load(); }
    else if (b.id === 'museBtn') { b.disabled = true; b.textContent = 'Düşünüyor…'; const r = await api('/api/muse', {}); if (!r.text) toast('Bir şey çıkmadı'); load(); }
    else if (b.id === 'reflectBtn') { b.disabled = true; b.textContent = 'Düşünüyor…'; const r = await api('/api/reflect', {}); toast(r.used.length ? `Hafızasını düzenledi (${r.used.length} işlem)` : 'Düşündü'); load(); }
    else if (b.dataset.forget) { if (confirm('Bu bilgi unutulsun mu?')) { await api(`/api/memory/${b.dataset.forget}/forget`, {}); load(); if (ZK?.globe) { zihinDetail(null); loadZihin(); } } }
  } catch (err) { toast(err.message); }
});
$('#q').addEventListener('input', renderList);
$('#sus').onclick = async () => { await api('/api/sus', { on: !S.sus }); toast(S.sus ? 'Konuşabilir' : 'Susuyor'); load(); };
$('#susOff').onclick = async () => { await api('/api/sus', { on: false }); load(); };
$('#pulse').onclick = async () => { await api('/api/pulse', {}); toast('Etrafa bakıyor…'); };
$('#claimBtn').onclick = async () => {
  const r = await api('/api/telegram/claim', { id: S.telegram.claim?.id });
  toast(r.ok ? 'Telegram bağlandı' : 'Bu arada başka biri yazdı; yeni isteği kontrol et');
  load();
};
$('#menuBtn').onclick = () => document.body.classList.toggle('menu');
$('#scrim').onclick = () => document.body.classList.remove('menu');
const ta = $('#t');
const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`; };
ta.addEventListener('input', grow);
ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); } });
$('#composer').onsubmit = (e) => {
  e.preventDefault();
  const text = ta.value.trim();
  if (!text && !pending.length) return;
  const imgs = pending;
  pending = []; renderAttach();
  ta.value = ''; grow();
  send(text, imgs);
};
document.addEventListener('keydown', (e) => {
  if (e.key === ',' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openSettings(); }
  if (e.key === 'Escape') document.body.classList.remove('menu');
});

// ---------- ayarlar ----------
const SECTIONS = [['gorunum', 'Görünüm'], ['model', 'Model'], ['telegram', 'Telegram'], ['whatsapp', 'WhatsApp'], ['eposta', 'E-posta'], ['takvim', 'Takvim'], ['algi', 'Algı'], ['ses', 'Ses'], ['yetki', 'Yetkiler'], ['veri', 'Veri ve gizlilik'], ['genel', 'Genel']];
let sec = 'model';
let CFG = null;

// ---------- gorunum (gardirop) ----------
// Cizim sunucuyla ayni modulden gelir (/wardrobe.js). LOOK: sunucudaki durum; lookDraft: sahibin denedigi
let WR = null;
let LOOK = null;
let lookDraft = null;
let lookTab = 'kapuson';
// Sahibi giydirip kaydedince fikri: { since, wait, text }. Sohbete gitmeden Gorunum ekraninda gorunur.
let lookOpinion = null;
// Taslagin karsilastirildigi kayitli hal: kiyafet + tilsim
const lookBase = () => ({ ...LOOK.giyili, tilsim: LOOK.tilsim });
const lookChangeText = (d) => {
  const base = lookBase();
  const tilsim = d.tilsim !== base.tilsim;
  const kiyafet = Object.keys(LOOK.giyili).some((k) => d[k] !== base[k]);
  return tilsim && kiyafet ? 'Kıyafet ve tılsım' : tilsim ? 'Tılsım rengi' : 'Seçtiğin kıyafet';
};
function catchOpinion() {
  if (!lookOpinion?.wait || !S) return;
  const m = S.messages.filter((x) => x.role === 'seneschal' && x.ts >= lookOpinion.since).at(-1);
  if (m) { lookOpinion = { text: m.text, since: lookOpinion.since }; if ($('#settings').open && sec === 'gorunum') renderSettings(); }
  else if (Date.now() - lookOpinion.since > 3 * 60e3) lookOpinion = null; // cevap gelmediyse bekleme yazisi kalmasin
}
import('/wardrobe.js').then((m) => { WR = m; if ($('#settings').open && sec === 'gorunum') renderSettings(); }).catch(() => {});
const LOOK_TABS = [['kapuson', 'Kapüşon'], ['kapusonRenk', 'Kapüşon rengi'], ['ust', 'Üst'], ['ustRenk', 'Üst rengi'], ['aksesuar', 'Aksesuar'], ['tilsim', 'Tılsım']];
const TILSIM_AD = { kor: 'Kor', altin: 'Altın', ay: 'Ay', deniz: 'Deniz', zumrut: 'Zümrüt', mor: 'Mor', gul: 'Gül', kan: 'Kan' };
let figN = 0;
const fig = (o, g, cls = '') => `<svg class="${cls}" viewBox="-4 -6 72 92" aria-hidden="true">${WR.renderFigure({ tilsim: LOOK?.tilsim, ...o }, g, `f${++figN}`)}</svg>`;
const swatch = (sel, pick, bg, name) => `<button class="lookswatch${sel ? ' sel' : ''}" data-pick="${pick}" title="${esc(name)}"><i style="background:${bg}"></i><span>${esc(name)}</span></button>`;
// Ozel renk: hazir paletlerin disinda istedigin renk (tarayicinin renk secicisi)
const customSwatch = (cur, isSel) => `<label class="lookswatch custom${isSel ? ' sel' : ''}" title="İstediğin renk"><i style="background:${WR.isHex(cur) ? cur : 'conic-gradient(#f44, #fd4, #4d6, #4cf, #a6f, #f44)'}"></i><span>Özel</span><input type="color" data-custom value="${WR.isHex(cur) ? cur : '#888888'}"></label>`;
function lookSection() {
  if (!WR || !LOOK) return '<h2>Görünüm</h2><p class="lead">Yükleniyor…</p>';
  const ad = esc(S?.kimlik?.ad || 'Seneschal');
  if (!LOOK.cinsiyet) {
    const ornek = { erkek: WR.VARSAYILAN, kadin: { kapuson: 'fiyonk', kapusonRenk: 'lavanta', ust: 'hirka', ustRenk: 'krem', aksesuar: 'yok' } };
    return `<h2>Görünüm</h2><p class="lead">${ad}'un görünümü. Cinsiyetini ve tılsımının rengini sen seçersin; ne giyeceğine her sabah kendisi karar verir.</p>
      <div class="lookgender">${['erkek', 'kadin'].map((g) => `<button data-gender="${g}">${fig(ornek[g], g)}<span>${g === 'kadin' ? 'Kadın' : 'Erkek'}</span></button>`).join('')}</div>`;
  }
  const g = LOOK.cinsiyet;
  const d = lookDraft || lookBase();
  const changed = Boolean(lookDraft) && JSON.stringify(lookDraft) !== JSON.stringify(lookBase());
  const b = LOOK.bugun;
  const who = !b ? 'Henüz bir şey seçmedi.' : b.kim === 'sahip' ? 'Bugün sen giydirdin.' : `${ad} seçti${b.gun ? ` (${b.gun})` : ''}${b.neden ? `: “${esc(b.neden)}”` : '.'}`;
  const items = lookTab === 'kapuson' ? WR.hoods(g) : lookTab === 'ust' ? WR.UST : lookTab === 'aksesuar' ? WR.AKSESUAR : null;
  let grid;
  if (items) grid = items.map((x) => `<button class="lookitem${d[lookTab] === x.id ? ' sel' : ''}" data-pick="${x.id}" title="${esc(x.ad)}">${fig({ ...d, [lookTab]: x.id }, g)}<span>${esc(x.ad)}</span></button>`).join('');
  else if (lookTab === 'tilsim') {
    const t = d.tilsim;
    const glow = (c) => `radial-gradient(circle, #fff 0, ${c} 38%, color-mix(in srgb, ${c} 25%, transparent) 72%)`;
    grid = Object.entries(WR.TILSIM).map(([k, c]) => swatch(t === c, c, glow(c), TILSIM_AD[k] || k)).join('') + customSwatch(Object.values(WR.TILSIM).includes(t) ? null : t, !Object.values(WR.TILSIM).includes(t));
  } else {
    const cur = d[lookTab];
    grid = Object.entries(WR.RENK).map(([k, r]) => swatch(cur === k, k, `linear-gradient(135deg, ${r.c2}, ${r.c1} 55%, ${r.c3})`, r.ad)).join('') + customSwatch(WR.isHex(cur) ? cur : null, WR.isHex(cur));
  }
  return `<h2>Görünüm</h2><p class="lead">Her sabah ne giyeceğini kendisi seçer. Sen de giydirebilirsin; o zaman ne düşündüğünü, beğenip beğenmediğini kendisi söyler. Tılsımının rengi senin seçimin; panel de düşünürken o renkte nefes alır.</p>
    <div class="lookhead">${fig(d, g, 'lookbig')}<div><div class="lookwho">${changed ? 'Önizleme: henüz kaydetmedin.' : who}</div>
      ${lookOpinion ? `<div class="lookopinion${lookOpinion.wait ? ' wait' : ''}"><b>${ad}</b> ${lookOpinion.wait ? 'ne düşündüğünü söylüyor…' : esc(lookOpinion.text)}</div>` : ''}
      <div class="actions">${changed ? '' : '<button class="btn" id="lookChoose">Kendin seç</button>'}</div>
      <div class="row-s lookauto"><div class="lbl"><b>Her sabah kendisi seçsin</b></div>${toggle('id="tLookAuto"', LOOK.otomatik)}</div>
      <div class="row-s lookauto"><div class="lbl"><b>Panel efektleri</b><small>Düşünürken kenarlar tılsım renginde nefes alır, yazarken parlar</small></div>${toggle('id="tFx"', !fxOff())}</div>
      <button class="linkbtn" id="lookGender">${g === 'kadin' ? 'Erkek' : 'Kadın'} figüre geç</button></div></div>
    <div class="looktabs">${LOOK_TABS.map(([k, t]) => `<button class="${k === lookTab ? 'sel' : ''}" data-looktab="${k}">${t}</button>`).join('')}</div>
    <div class="lookgrid${items ? '' : ' swatches'}">${grid}</div>
    ${changed ? `<div class="looksave"><span>${lookChangeText(d)} henüz kaydedilmedi.</span><button class="btn" id="lookReset">Vazgeç</button><button class="btn primary" id="lookWear">Kaydet</button></div>` : ''}`;
}

async function openSettings(which) {
  if (which) sec = which;
  [CFG, LOOK] = await Promise.all([api('/api/settings'), api('/api/gorunum').catch(() => null)]);
  renderSettings();
  if (!$('#settings').open) $('#settings').showModal();
}
const locked = (k) => CFG.settings.locked.includes(k);
const L = (k) => (locked(k) ? 'disabled title=".env dosyasında tanımlı"' : '');
const lockCls = (k) => (locked(k) ? ' locked' : '');
const statusbar = (ok, okText, errText, extra = '') => `<div class="statusbar"><i class="dot ${ok === true ? 'ok' : ok === false ? 'err' : ''}"></i><span>${esc(ok === true ? okText : ok === false ? errText : 'Henüz bağlanmadı')}</span>${extra}</div>`;
// WhatsApp: okumayacagi sohbetler. Liste sayfadan gelir; engellenen sohbetin mesajlari ona hic ulasmaz.
let WA_CHATS = null;
let waQuery = '';
function waChatsCard(blocked) {
  const list = WA_CHATS?.chats || [];
  const q = waQuery.toLocaleLowerCase('tr');
  const shown = list.filter((c) => !q || String(c.name).toLocaleLowerCase('tr').includes(q));
  // Engelliler hep ustte; listede olmayanlar da (ad degismis, sohbet silinmis) gorunur
  const extra = blocked.filter((b) => !list.some((c) => c.id === b.id)).map((b) => ({ ...b, blocked: true, gone: true }));
  const rows = [...extra, ...shown.filter((c) => c.blocked), ...shown.filter((c) => !c.blocked).slice(0, 60)];
  const row = (c) => `<div class="row-s"><div class="lbl"><b>${esc(c.name || '?')}</b><small>${c.gone ? 'listede yok' : c.isGroup ? 'grup' : 'kişi'}${c.blocked ? ' · okumuyor' : ''}</small></div>${toggle(`data-wablock="${esc(c.id)}" data-waname="${esc(c.name || '')}"`, c.blocked)}</div>`;
  return `<h3 style="margin-top:22px">Okumayacağı sohbetler</h3><p class="note">Açtığın sohbetlerin mesajları ona hiç ulaşmaz: olay olmaz, dosyaları inmez, istesen de okuyamaz; Windows bildirimlerinde de duymaz. ${blocked.length ? `Şu an ${blocked.length} sohbet kapalı.` : ''}</p>
    <div class="card"><div class="row-s"><input id="waSearch" type="text" placeholder="Sohbet ara…" value="${esc(waQuery)}" style="width:100%"></div>
    <div id="waChatRows">${WA_CHATS ? (rows.length ? rows.map(row).join('') : '<div class="row-s"><span class="why">Eşleşen sohbet yok.</span></div>') : '<div class="row-s"><span class="why">Sohbetler yükleniyor…</span></div>'}</div></div>`;
}

const toggle = (attr, on) => `<button type="button" class="toggle ${on ? 'on' : ''}" ${attr} role="switch" aria-checked="${on}"></button>`;
const secDot = (k) => {
  const st = S?.status || {};
  const ok = { model: st.model?.ok, telegram: S?.telegram.configured ? st.telegram?.ok : null, eposta: CFG?.settings.email?.enabled ? st.email?.ok : null, takvim: CFG?.settings.calendar?.icalUrl?.set ? st.calendar?.ok : null, whatsapp: CFG?.settings.whatsapp?.enabled ? st.whatsapp?.ok : null }[k];
  return ok === true ? '<i class="dot ok"></i>' : ok === false ? '<i class="dot err"></i>' : '';
};
const EMAIL_PRESETS = {
  gmail: { imapHost: 'imap.gmail.com', imapPort: 993, smtpHost: 'smtp.gmail.com', smtpPort: 465, hint: 'Google Hesabı → Güvenlik → 2 Adımlı Doğrulama açıkken "Uygulama şifreleri"nden bir şifre oluştur.' },
  outlook: { imapHost: 'outlook.office365.com', imapPort: 993, smtpHost: 'smtp.office365.com', smtpPort: 587, hint: 'Microsoft hesabında IMAP açık olmalı; iki adımlı doğrulama varsa uygulama şifresi kullan.' },
  yandex: { imapHost: 'imap.yandex.com', imapPort: 993, smtpHost: 'smtp.yandex.com', smtpPort: 465, hint: 'Yandex Mail ayarlarından IMAP erişimini ve uygulama şifresini aç.' },
  icloud: { imapHost: 'imap.mail.me.com', imapPort: 993, smtpHost: 'smtp.mail.me.com', smtpPort: 587, hint: 'appleid.apple.com → Uygulamaya özel parolalar.' },
};

function renderSettings() {
  $('#setNav').innerHTML = `<div class="dlg-title">Ayarlar</div>${SECTIONS.map(([k, t]) => `<button class="${k === sec ? 'sel' : ''}" data-sec="${k}">${t}${secDot(k)}</button>`).join('')}`;
  const c = CFG.settings;
  const st = S?.status || {};
  const body = {
    gorunum: lookSection,
    model: () => {
      const models = st.model?.models || [];
      return `<h2>Model</h2><p class="lead">Düşünmesini sağlayan yapay zekâ. Ollama ücretsiz başlar; Claude, OpenAI ve Gemini kendi ücretli API anahtarınla çalışır.</p>
      ${statusbar(st.model?.ok, `Bağlı · ${st.model?.name || ''}`, st.model?.error || 'Bağlantı yok', '<button class="btn" id="testModel">Test et</button>')}
      <div class="card">
        <div class="row-s${lockCls('llm.provider')}"><div class="lbl"><b>Sağlayıcı</b><small>Nerede düşüneceği</small></div><div class="seg">${[['ollama', 'Ollama'], ['anthropic', 'Claude'], ['openai', 'OpenAI'], ['gemini', 'Gemini']].map(([v, t]) => `<button type="button" data-prov="${v}" class="${c.llm.provider === v ? 'sel' : ''}" ${L('llm.provider')}>${t}</button>`).join('')}</div></div>
        <div data-for="ollama" style="display:${c.llm.provider === 'ollama' ? 'contents' : 'none'}">
          <div class="row-s${lockCls('llm.ollamaUrl')}"><div class="lbl"><b>Ollama adresi</b><small>Genelde değiştirmen gerekmez</small></div><input id="fOllamaUrl" value="${esc(c.llm.ollamaUrl)}" ${L('llm.ollamaUrl')}></div>
          <div class="row-s${lockCls('llm.ollamaModel')}"><div class="lbl"><b>Sohbet modeli</b><small>Seninle konuşurken; araç kullanabilen güçlü bir model</small></div><input id="fOllamaModel" list="ollamaModels" value="${esc(c.llm.ollamaModel)}" ${L('llm.ollamaModel')}><datalist id="ollamaModels">${models.map((m) => `<option value="${esc(m)}">`).join('')}</datalist></div>
          <div class="row-s"><div class="lbl"><b>Kodlama modeli</b><small>Kodla ilgili bir şey sorunca otomatik geçer (boş: sohbet modeli)</small></div><input id="fOllamaCode" list="ollamaModels" value="${esc(c.llm.ollamaCodeModel || '')}" placeholder="sohbet modeli"></div>
          <div class="row-s"><div class="lbl"><b>Görme modeli</b><small>Görsel gönderdiğinde; görsel destekli olmalı (ör. glm-5.3-flash)</small></div><input id="fOllamaVision" list="ollamaModels" value="${esc(c.llm.ollamaVisionModel || '')}" placeholder="glm-5.3-flash:cloud"></div>
          <div class="row-s"><div class="lbl"><b>Arka plan modeli</b><small>Olay süzme, iç ses, özetler; kotanın çoğunu bunlar harcar, daha ucuz bir model seçilebilir (boş: sohbet modeli)</small></div><input id="fOllamaFast" list="ollamaModels" value="${esc(c.llm.ollamaFastModel || '')}" placeholder="sohbet modeli"></div>
        </div>
        <div data-for="anthropic" style="display:${c.llm.provider === 'anthropic' ? 'contents' : 'none'}">
          <div class="row-s${lockCls('llm.anthropicKey')}"><div class="lbl"><b>API anahtarı</b><small>${c.llm.anthropicKey.set ? `Kayıtlı: ${esc(c.llm.anthropicKey.hint)}` : 'console.anthropic.com → API Keys'}</small></div><input id="fKey" type="password" autocomplete="off" placeholder="${c.llm.anthropicKey.set ? 'Değiştirmek için yeni anahtar' : 'sk-ant-…'}" ${L('llm.anthropicKey')}></div>
          <div class="row-s${lockCls('llm.deepModel')}"><div class="lbl"><b>Derin düşünme</b><small>Kararlar ve konuşma</small></div><input id="fDeep" value="${esc(c.llm.deepModel)}" ${L('llm.deepModel')}></div>
          <div class="row-s${lockCls('llm.fastModel')}"><div class="lbl"><b>Hızlı bakış</b><small>Gelen her şeye ilk bakış</small></div><input id="fFast" value="${esc(c.llm.fastModel)}" ${L('llm.fastModel')}></div>
        </div>
        ${[['openai', 'OpenAI', 'platform.openai.com → API keys', 'sk-…', 'gpt-5.5'], ['gemini', 'Gemini', 'aistudio.google.com → Get API key', 'AIza…', 'gemini-3.6-flash']].map(([p, label, where, ph, def]) => `
        <div data-for="${p}" style="display:${c.llm.provider === p ? 'contents' : 'none'}">
          <div class="row-s${lockCls(`llm.${p}Key`)}"><div class="lbl"><b>API anahtarı</b><small>${c.llm[`${p}Key`].set ? `Kayıtlı: ${esc(c.llm[`${p}Key`].hint)}` : where}</small></div><input id="f_${p}Key" type="password" autocomplete="off" placeholder="${c.llm[`${p}Key`].set ? 'Değiştirmek için yeni anahtar' : ph}" ${L(`llm.${p}Key`)}></div>
          <div class="row-s"><div class="lbl"><b>Sohbet modeli</b><small>Seninle konuşma ve görseller (boş: ${def}). Kaydedince hesabındaki modeller listelenir.</small></div><input id="f_${p}Model" list="ollamaModels" value="${esc(c.llm[`${p}Model`] || '')}" placeholder="${def}"></div>
          <div class="row-s"><div class="lbl"><b>Kodlama modeli</b><small>Kodla ilgili sorularda (boş: sohbet modeli)</small></div><input id="f_${p}CodeModel" list="ollamaModels" value="${esc(c.llm[`${p}CodeModel`] || '')}" placeholder="sohbet modeli"></div>
          <div class="row-s"><div class="lbl"><b>Arka plan modeli</b><small>Olay süzme, iç ses, özetler. Maliyetin çoğu burada; küçük ve ucuz bir model seç (boş: sohbet modeli)</small></div><input id="f_${p}FastModel" list="ollamaModels" value="${esc(c.llm[`${p}FastModel`] || '')}" placeholder="sohbet modeli"></div>
        </div>`).join('')}
      </div>
      <div class="actions"><button class="btn primary" id="saveModel">Kaydet</button></div>
      <p class="note">Anahtarlar bu bilgisayarda Windows şifrelemesiyle saklanır ve hiçbir yere gösterilmez.</p>`;
    },
    telegram: () => `<h2>Telegram</h2><p class="lead">Bilgisayarın başında değilken de konuşabilmen, dosya gönderebilmen ve önemli bir şey olduğunda telefonuna haber verebilmesi için.</p>
      ${statusbar(c.telegram.token.set ? st.telegram?.ok : null, `Bağlı · @${st.telegram?.bot || ''}${S?.telegram.owner ? ' · sahibi onaylı' : ' · bota bir mesaj at ve sahiplen'}`, st.telegram?.error || 'Bağlantı yok')}
      <ol class="steps"><li>Telegram'da <b>@BotFather</b>'a yaz, <code>/newbot</code> de ve bir ad ver.</li><li>Verdiği token'ı aşağıya yapıştırıp kaydet.</li><li>Kendi botuna bir mesaj at; ekranda çıkan "Evet, benim" ile sahiplen.</li></ol>
      <div class="card"><div class="row-s${lockCls('telegram.token')}"><div class="lbl"><b>Bot token</b><small>${c.telegram.token.set ? `Kayıtlı: ${esc(c.telegram.token.hint)}` : 'Henüz yok'}</small></div><input id="fTg" type="password" autocomplete="off" placeholder="123456:ABC…" ${L('telegram.token')}></div></div>
      <div class="actions"><button class="btn primary" id="saveTg">Kaydet</button>${c.telegram.token.set && !locked('telegram.token') ? '<button class="btn danger" id="clearTg">Bağlantıyı kaldır</button>' : ''}</div>`,
    whatsapp: () => `<h2>WhatsApp</h2><p class="lead">Gelen mesajları ve dosyaları görür; senin onayınla mesaj gönderebilir.</p>
      <div class="warnbox"><b>Dikkat:</b> Bu bağlantı resmi değil (WhatsApp Web üzerinden çalışır). WhatsApp bu tür bağlantıları tespit edip numarayı engelleyebilir. Riski azaltmak için Seneschal mesajları okur; göndermek her zaman yetki kapısından geçer (varsayılan gölge: sen "yap" demedikçe tek mesaj gitmez; günde en fazla 3).</div>
      ${(() => {
        const w = st.whatsapp || {};
        if (!c.whatsapp?.enabled) return `${statusbar(null, '', '')}<div class="actions"><button class="btn primary" id="waStart">Bağla</button></div>`;
        if (w.ok) return `${statusbar(true, `Bağlı${w.me ? ` · ${esc(w.me)}` : ''}`, '')}<div class="actions"><button class="btn danger" id="waLogout">Cihaz bağlantısını kaldır</button></div>${waChatsCard(c.whatsapp.blocked || [])}`;
        const wait = w.syncing ? '<div class="qr"><p>Eşleşti; sohbetler yükleniyor…</p></div>' : w.qrImg
          ? `<div class="qr"><img src="${w.qrImg}" alt="WhatsApp QR kodu"><p>Telefonunda WhatsApp → Ayarlar → Bağlı cihazlar → Cihaz bağla, sonra bu kodu okut. Kod kendiliğinden yenilenir; eşleşince bu ekran değişir.</p></div>`
          : `<div class="qr"><p>${w.error ? `${esc(w.error)}<br>Birazdan kendiliğinden yeniden deneyecek…` : 'QR kodu hazırlanıyor (ilk seferde 10-20 saniye sürebilir)…'}</p></div>`;
        return `${statusbar(w.error ? false : null, '', w.error || '')}${wait}<div class="actions"><button class="btn" id="waCancel">Vazgeç</button></div>`;
      })()}`,
    eposta: () => {
      const e = c.email;
      return `<h2>E-posta</h2><p class="lead">Gelen postalarını görür; önemli olanı sana söyler, gerisini sessizce not eder. Senin adına bir şey göndermek her zaman yetki kapısından geçer (varsayılan: gölge).</p>
      ${statusbar(e.enabled ? st.email?.ok : null, `Bağlı · ${esc(e.user)}${st.email?.last ? ` · son bakış ${hm(st.email.last)}` : ''}`, st.email?.error || 'Bağlantı yok', e.enabled ? '<button class="btn" id="testMail">Şimdi bak</button>' : '')}
      <div class="card">
        <div class="row-s"><div class="lbl"><b>E-postayı izle</b><small>Gelen kutusuna belirli aralıklarla bakar</small></div>${toggle('id="mailOn"', e.enabled)}</div>
        <div class="row-s"><div class="lbl"><b>Hızlı kurulum</b><small id="presetHint">Sağlayıcını seç; sunucu ayarları dolar</small></div><div class="seg">${Object.keys(EMAIL_PRESETS).map((k) => `<button type="button" data-preset="${k}">${{ gmail: 'Gmail', outlook: 'Outlook', yandex: 'Yandex', icloud: 'iCloud' }[k]}</button>`).join('')}</div></div>
        <div class="row-s"><div class="lbl"><b>E-posta adresi</b></div><input id="fMailUser" type="text" value="${esc(e.user)}" placeholder="ad@ornek.com" autocomplete="off"></div>
        <div class="row-s"><div class="lbl"><b>Uygulama şifresi</b><small>${e.password.set ? `Kayıtlı: ${esc(e.password.hint)}` : 'Normal şifren değil, uygulama şifresi'}</small></div><input id="fMailPass" type="password" autocomplete="off" placeholder="${e.password.set ? 'Değiştirmek için yeni şifre' : '•••• •••• •••• ••••'}"></div>
        <div class="row-s"><div class="lbl"><b>Gelen (IMAP)</b></div><input id="fImap" type="text" value="${esc(e.imapHost)}${e.imapHost ? `:${e.imapPort}` : ''}" placeholder="imap.gmail.com:993"></div>
        <div class="row-s"><div class="lbl"><b>Giden (SMTP)</b></div><input id="fSmtp" type="text" value="${esc(e.smtpHost)}${e.smtpHost ? `:${e.smtpPort}` : ''}" placeholder="smtp.gmail.com:465"></div>
        <div class="row-s"><div class="lbl"><b>Bakma aralığı</b><small>dakika</small></div><input id="fMailEvery" type="number" min="1" max="120" value="${esc(e.checkMinutes)}" style="width:100px"></div>
      </div>
      <div class="actions"><button class="btn primary" id="saveMail">Kaydet ve bağlan</button></div>
      <p class="note">Şifre bu bilgisayarda şifreli saklanır. Okuduğu postalar yalnızca düşünmesi için modele gider; postaların kendisi kutunda kalır, hiçbir şey silinmez ya da okundu olarak işaretlenmez.</p>`;
    },
    takvim: () => {
      const k = c.calendar;
      const s = st.calendar || {};
      return `<h2>Takvim</h2><p class="lead">Google Takvimini görür: ders programı, teslimler, davetler. Yaklaşanları bilir, yeni eklenen ya da saati değişen etkinliği fark eder. Takvime yazamaz; yalnızca okur.</p>
      ${statusbar(k.icalUrl.set ? s.ok : null, `Bağlı · ${esc((s.takvimler || []).join(', ') || 'takvim')} · önümüzde ${s.count ?? 0} etkinlik${s.last ? ` · son eşitleme ${hm(s.last)}` : ''}`, s.error || 'Bağlı değil', k.icalUrl.set ? '<button class="btn" id="calSync">Şimdi eşitle</button>' : '')}
      <ol class="steps"><li>Bilgisayarda <b>calendar.google.com</b> → takviminin yanındaki ⋮ → <b>Ayarlar ve paylaşım</b>.</li><li>En altta <b>Takvimi entegre et</b> → <b>iCal biçiminde gizli adres</b>'i kopyala.</li><li>Aşağıya yapıştır. Birden fazla takvim için adresleri virgülle ayır.</li></ol>
      <div class="card">
        <div class="row-s"><div class="lbl"><b>Gizli iCal adresi</b><small>${k.icalUrl.set ? `Kayıtlı: ${esc(k.icalUrl.hint)}` : 'Bir şifre gibidir; bu bilgisayarda şifreli saklanır'}</small></div><input id="fCal" type="password" autocomplete="off" placeholder="${k.icalUrl.set ? 'Değiştirmek için yeni adres' : 'https://calendar.google.com/calendar/ical/…/basic.ics'}"></div>
        <div class="row-s"><div class="lbl"><b>Bakma aralığı</b><small>dakika</small></div><input id="fCalEvery" type="number" min="5" max="240" value="${esc(k.checkMinutes)}" style="width:100px"></div>
      </div>
      <div class="actions"><button class="btn primary" id="saveCal">Kaydet ve eşitle</button>${k.icalUrl.set ? '<button class="btn danger" id="clearCal">Bağlantıyı kaldır</button>' : ''}</div>
      <p class="note">Adres sızarsa Google Takvim'de aynı yerdeki <b>Sıfırla</b> ile eskisini geçersiz kıl. Etkinlik başlıkları düşünmesi için modele gider.</p>`;
    },
    algi: () => `<h2>Algı</h2><p class="lead">Neleri görebileceği. Ne anlama geldiğine kendisi karar verir.</p>
      <div class="card">
        <div class="row-s stack${lockCls('watchDirs')}"><div class="lbl"><b>İzlenen klasörler</b><small>Her satıra bir klasör. Boş bırakılırsa İndirilenler, Masaüstü ve Belgeler. Şu an: ${esc((S?.dirs || []).map((d) => d.split(/[\\/]/).pop()).join(', ') || '—')}</small></div><textarea id="fDirs" rows="4" ${L('watchDirs')}>${esc(c.watchDirs.join('\n'))}</textarea></div>
        <div class="row-s"><div class="lbl"><b>Windows bildirimleri</b><small>Discord, Teams, tarayıcı gibi uygulamaların bildirimlerini görür; ne anlama geldiğine kendisi karar verir. Bildirim metni düşünmesi için modele gider. Şu an: ${c.notifications.enabled ? (st.notifications?.ok === false ? esc(st.notifications.error || 'okunamıyor') : 'açık') : 'kapalı'}</small></div>${toggle('id="notesOn"', c.notifications.enabled)}</div>
        <div class="row-s"><div class="lbl"><b>Görmeyeceği uygulamalar</b><small>Virgülle ayır (ör. Spotify, Steam)</small></div><input id="fNoteSkip" type="text" value="${esc(c.notifications.skipApps.join(', '))}" placeholder="Spotify, Steam"></div>
        <div class="row-s${lockCls('museMinutes')}"><div class="lbl"><b>Aklından geçen</b><small>Sen bilgisayar başındayken bu aralıkla kendi kendine düşünür; bildirim göndermez (dakika, 0 = kapalı). Her düşünce bir model çağrısıdır.</small></div><input id="fMuse" type="number" min="0" max="240" value="${esc(c.museMinutes)}" style="width:100px" ${L('museMinutes')}></div>
        <div class="row-s${lockCls('pulseMinutes')}"><div class="lbl"><b>Nabız</b><small>Kimse bir şey demese de bu aralıkla etrafa bakar (dakika, 0 = kapalı)</small></div><input id="fPulse" type="number" min="0" max="1440" value="${esc(c.pulseMinutes)}" style="width:100px" ${L('pulseMinutes')}></div>
      </div>
      <div class="actions"><button class="btn primary" id="saveAlgi">Kaydet</button></div>
      <p class="note">Başka kaynaklar da ona bir şey gösterebilir: <code>POST /api/event</code> (ör. telefondan iletilen bildirimler).</p>`,
    ses: () => `<h2>Ses</h2><p class="lead">Konuşarak yazmak için mesaj kutusundaki mikrofonu, yanıtları dinlemek için hoparlörü kullan.</p>
      <div class="card">
        <div class="row-s"><div class="lbl"><b>Yanıtları sesli oku</b><small>Bu tarayıcıda</small></div>${toggle('id="speakToggle"', speak)}</div>
        <div class="row-s"><div class="lbl"><b>Acil durumda bilgisayardan söyle</b><small>Tarayıcı kapalı olsa bile acil bir şeyi hoparlörden söyler. Odadaki başkaları da duyabilir.</small></div>${toggle('id="voiceUrgent"', c.voice.speakUrgent)}</div>
      </div>
      <p class="note">Ses tanıma tarayıcının kendi hizmetini kullanır. Microsoft Edge'de daha doğal Türkçe sesler bulunur.</p>`,
    yetki: () => `<h2>Yetkiler</h2><p class="lead">Fark etmek serbest; dışarıya dokunan işler senin yetkinle olur. Bu ayarları yalnızca sen değiştirebilirsin, o değiştiremez.</p>
      <div class="card">${CFG.perms.map((p) => `<div class="row-s"><div class="lbl"><b>${esc(p.label)}</b><small>${esc(p.tool)}</small></div><div class="seg">${[['golge', 'Gölge'], ['sor', 'Sorsun'], ['izinli', 'Serbest']].map(([v, t]) => `<button type="button" data-perm="${p.tool}" data-mode="${v}" class="${p.mode === v ? 'sel' : ''}">${t}</button>`).join('')}</div></div>`).join('')}</div>
      <p class="note"><b>Gölge</b>: yapmaz, "şunu yapardım" diye raporlar; istersen "Yap" dersin. <b>Sorsun</b>: her seferinde sorar. <b>Serbest</b>: sormadan yapar (riskli komutlar yine de sorulur). Polis ve acil servis hiçbir ayarla açılmaz.</p>`,
    veri: () => `<h2>Veri ve gizlilik</h2><p class="lead">Her şey bu bilgisayarda durur. Yalnızca seçtiğin model sağlayıcısına düşünmesi için gereken metin gider.</p>
      <div class="card">
        <div class="row-s"><div class="lbl"><b>Dışa aktar</b><small>Hafıza, konuşmalar, olaylar, eylemler ve notlar (JSON)</small></div><a href="/api/export" download><button class="btn">İndir</button></a></div>
        <div class="row-s"><div class="lbl"><b>Yedekle ve sıfırla</b><small>Veri silinmez, data/yedekler altına taşınır; ardından adsız, yeni bir Seneschal doğar</small></div><input id="fReset" placeholder="SIFIRLA yaz" style="width:140px"><button class="btn danger" id="doReset">Sıfırla</button></div>
      </div>`,
    genel: () => `<h2>Genel</h2><p class="lead">${esc(S?.kimlik?.ad || 'Henüz doğmadı')}${S?.kimlik?.dogum ? ` · ${dt(S.kimlik.dogum)} doğdu` : ''}${S?.kimlik?.neden ? `<br><i>“${esc(S.kimlik.neden)}”</i>` : ''}</p>
      <div class="card">
        <div class="row-s"><div class="lbl"><b>Tema</b></div><div class="seg">${[['auto', 'Sistem'], ['dark', 'Koyu'], ['light', 'Açık']].map(([v, t]) => `<button type="button" data-theme="${v}" class="${store.get('theme', 'auto') === v ? 'sel' : ''}">${t}</button>`).join('')}</div></div>
        ${CFG.autostart.supported ? `<div class="row-s"><div class="lbl"><b>Windows açılınca başlat</b><small>Pencere açmadan arka planda çalışır</small></div>${toggle('id="autoToggle"', CFG.autostart.on)}</div>` : ''}
        <div class="row-s"><div class="lbl"><b>Terminal</b><small>Terminali seviyorsan: <code>Seneschal-Terminal.cmd</code> ya da <code>npm run tui</code></small></div></div>
        <div class="row-s"><div class="lbl"><b>Sürüm</b><small>Seneschal ${esc(S?.version || '')} · kısayol: Ctrl+, ayarlar</small></div></div>
      </div>`,
  }[sec]();
  $('#setBody').innerHTML = body;
  bindSettings();
}

function bindSettings() {
  const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = async () => { try { await fn(el); } catch (e) { toast(e.message); } }; };
  const reopen = async () => { await load(); CFG = await api('/api/settings'); renderSettings(); };
  $$('[data-sec]').forEach((b) => { b.onclick = () => { sec = b.dataset.sec; renderSettings(); }; });
  // Gorunum
  const setLook = async (body) => { LOOK = await api('/api/gorunum', body); lookDraft = null; renderSettings(); };
  $$('[data-gender]').forEach((b) => { b.onclick = () => setLook({ cinsiyet: b.dataset.gender }).catch((e) => toast(e.message)); });
  $$('[data-looktab]').forEach((b) => { b.onclick = () => { lookTab = b.dataset.looktab; renderSettings(); }; });
  // Tilsim kalici tercih: secince hemen kaydolur. Kiyafet parcalari once onizlenir, "Giydir" ile kaydolur.
  // Kiyafet de tilsim da once onizlenir; tek "Kaydet" ikisini birlikte kaydeder (biri digerini silmez)
  const pick = (v) => { lookDraft = { ...(lookDraft || lookBase()), [lookTab]: v }; lookOpinion = null; renderSettings(); };
  $$('[data-pick]').forEach((b) => { b.onclick = () => pick(b.dataset.pick); });
  // Ozel renk: secici acikken sadece buyuk figur canli degisir (tum ekrani yeniden cizmek seciciyi kapatir)
  $$('[data-custom]').forEach((inp) => {
    inp.oninput = () => {
      lookDraft = { ...(lookDraft || lookBase()), [lookTab]: inp.value.toLowerCase() };
      const big = $('.lookbig');
      if (big) big.outerHTML = fig(lookDraft, LOOK.cinsiyet, 'lookbig');
    };
    inp.onchange = () => pick(inp.value.toLowerCase());
  });
  on('#lookWear', async () => {
    const since = Date.now() - 1000;
    const { tilsim, ...giy } = lookDraft;
    const body = {};
    if (tilsim !== LOOK.tilsim) body.tilsim = tilsim;
    if (JSON.stringify(giy) !== JSON.stringify(LOOK.giyili)) body.giy = giy;
    await setLook(body);
    applyTilsim(LOOK);
    lookOpinion = { since, wait: true };
    renderSettings();
  });
  on('#lookReset', () => { lookDraft = null; renderSettings(); });
  on('#tLookAuto', () => setLook({ otomatik: !LOOK.otomatik }));
  on('#tFx', () => { const off = !fxOff(); try { localStorage.setItem('seneschal-efekt', off ? 'kapali' : 'acik'); } catch { /* gizli pencere */ } fx(); renderSettings(); });
  on('#lookGender', () => setLook({ cinsiyet: LOOK.cinsiyet === 'kadin' ? 'erkek' : 'kadin' }));
  // Kendin sec: konusmanin parcasi olsun diye ona soylenir; kiyafet_sec ile kendisi halleder
  on('#lookChoose', () => api('/api/say', { text: 'Bugün ne giymek istersin? Kendin seç.' }).then(() => toast(`${S?.kimlik?.ad || 'Seneschal'} seçiyor…`)));
  $$('[data-prov]').forEach((b) => {
    b.onclick = () => {
      $$('[data-prov]').forEach((x) => x.classList.toggle('sel', x === b));
      $$('[data-for]').forEach((x) => { x.style.display = x.dataset.for === b.dataset.prov ? 'contents' : 'none'; });
    };
  });
  on('#saveModel', async (b) => {
    const prov = $('[data-prov].sel')?.dataset.prov;
    const patch = { provider: prov, ollamaUrl: $('#fOllamaUrl').value.trim(), ollamaModel: $('#fOllamaModel').value.trim(), ollamaCodeModel: ($('#fOllamaCode')?.value || '').trim(), ollamaFastModel: ($('#fOllamaFast')?.value || '').trim(), ollamaVisionModel: ($('#fOllamaVision')?.value || '').trim(), deepModel: $('#fDeep').value.trim(), fastModel: $('#fFast').value.trim() };
    if ($('#fKey').value.trim()) patch.anthropicKey = $('#fKey').value.trim();
    for (const p of ['openai', 'gemini']) {
      for (const f of ['Model', 'FastModel', 'CodeModel']) patch[`${p}${f}`] = ($(`#f_${p}${f}`)?.value || '').trim();
      const k = ($(`#f_${p}Key`)?.value || '').trim();
      if (k) patch[`${p}Key`] = k;
    }
    for (const k of Object.keys(patch)) if (locked(`llm.${k}`)) delete patch[k];
    b.disabled = true; b.textContent = 'Bağlanıyor…';
    await api('/api/settings', { llm: patch });
    const r = await api('/api/settings/test-model', {});
    toast(r.ok ? 'Kaydedildi, bağlantı tamam' : `Kaydedildi ama: ${r.error}`);
    await reopen();
  });
  on('#testModel', async (b) => { b.disabled = true; b.textContent = 'Deneniyor…'; const r = await api('/api/settings/test-model', {}); toast(r.ok ? 'Bağlantı tamam' : r.error); await reopen(); });
  on('#waStart', async () => { await api('/api/settings', { whatsapp: { enabled: true } }); await reopen(); });
  on('#waCancel', async () => { await api('/api/settings', { whatsapp: { enabled: false } }); await reopen(); });
  if ($('#waSearch')) {
    if (!WA_CHATS) api('/api/whatsapp/chats').then((r) => { WA_CHATS = r; if (sec === 'whatsapp') renderSettings(); }).catch((e) => { WA_CHATS = { chats: [] }; toast(e.message); });
    $('#waSearch').oninput = (e) => {
      waQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderSettings();
      const s = $('#waSearch'); s.focus(); s.setSelectionRange(pos, pos);
    };
  }
  $$('[data-wablock]').forEach((b) => {
    b.onclick = async () => {
      try {
        const on = !b.classList.contains('on');
        await api('/api/whatsapp/block', { id: b.dataset.wablock, name: b.dataset.waname, on });
        const c = WA_CHATS?.chats?.find((x) => x.id === b.dataset.wablock);
        if (c) c.blocked = on;
        toast(on ? `${b.dataset.waname || 'Sohbet'} artık okunmayacak` : `${b.dataset.waname || 'Sohbet'} yeniden okunacak`);
        await reopen();
      } catch (e) { toast(e.message); }
    };
  });
  on('#waLogout', async () => { if (!confirm('WhatsApp cihaz bağlantısı kaldırılsın mı? Tekrar bağlamak için QR okutman gerekir.')) return; await api('/api/whatsapp/logout', {}); await reopen(); });
  on('#saveTg', async () => {
    const v = $('#fTg').value.trim();
    if (!v) return toast('Token boş');
    await api('/api/settings', { telegram: { token: v } }); toast('Kaydedildi, bağlanıyor…');
    setTimeout(reopen, 2500);
  });
  on('#clearTg', async () => { if (!confirm('Telegram bağlantısı kaldırılsın mı?')) return; await api('/api/settings', { telegram: { token: '' } }); await reopen(); });
  $$('[data-preset]').forEach((b) => {
    b.onclick = () => {
      const p = EMAIL_PRESETS[b.dataset.preset];
      $('#fImap').value = `${p.imapHost}:${p.imapPort}`; $('#fSmtp').value = `${p.smtpHost}:${p.smtpPort}`;
      $('#presetHint').textContent = p.hint;
      $$('[data-preset]').forEach((x) => x.classList.toggle('sel', x === b));
    };
  });
  const hostPort = (v, def) => { const [h, p] = String(v).trim().split(':'); return { host: h || '', port: Number(p) || def }; };
  const saveMail = async (enabled) => {
    const imap = hostPort($('#fImap').value, 993); const smtp = hostPort($('#fSmtp').value, 465);
    const email = { enabled, user: $('#fMailUser').value.trim(), imapHost: imap.host, imapPort: imap.port, smtpHost: smtp.host, smtpPort: smtp.port, checkMinutes: Number($('#fMailEvery').value) || 5 };
    if ($('#fMailPass').value.trim()) email.password = $('#fMailPass').value.trim();
    await api('/api/settings', { email });
  };
  on('#saveMail', async (b) => { b.disabled = true; b.textContent = 'Bağlanıyor…'; await saveMail(true); const r = await api('/api/email/check', {}).catch((e) => ({ ok: false, error: e.message })); toast(r.ok ? `Bağlandı · ${r.yeni ?? 0} yeni posta` : `Bağlanamadı: ${r.error}`); await reopen(); });
  on('#mailOn', async (b) => { await saveMail(!b.classList.contains('on')); await reopen(); });
  on('#saveCal', async (b) => {
    const calendar = { checkMinutes: Number($('#fCalEvery').value) || 15 };
    if ($('#fCal').value.trim()) calendar.icalUrl = $('#fCal').value.trim();
    b.disabled = true; b.textContent = 'Eşitleniyor…';
    await api('/api/settings', { calendar });
    const r = await api('/api/calendar/sync', {}).catch((e) => ({ ok: false, error: e.message }));
    toast(r.ok ? `Bağlandı · ${r.count ?? 0} etkinlik` : `Eşitlenemedi: ${r.error}`);
    await reopen();
  });
  on('#calSync', async (b) => { b.disabled = true; const r = await api('/api/calendar/sync', {}).catch((e) => ({ ok: false, error: e.message })); toast(r.ok ? `${r.count ?? 0} etkinlik` : r.error); await reopen(); });
  on('#clearCal', async () => { if (!confirm('Takvim bağlantısı kaldırılsın mı?')) return; await api('/api/settings', { calendar: { icalUrl: '' } }); await reopen(); });
  on('#testMail', async (b) => { b.disabled = true; const r = await api('/api/email/check', {}).catch((e) => ({ ok: false, error: e.message })); toast(r.ok ? `${r.yeni ?? 0} yeni posta` : r.error); await reopen(); });
  on('#saveAlgi', async () => {
    const patch = {};
    if (!locked('watchDirs')) patch.watchDirs = $('#fDirs').value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!locked('museMinutes')) patch.museMinutes = Number($('#fMuse').value);
    if (!locked('pulseMinutes')) patch.pulseMinutes = Number($('#fPulse').value);
    patch.notifications = { skipApps: $('#fNoteSkip').value };
    await api('/api/settings', patch); toast('Kaydedildi'); await reopen();
  });
  on('#notesOn', async (b) => { await api('/api/settings', { notifications: { enabled: !b.classList.contains('on') } }); await reopen(); });
  on('#speakToggle', async () => { setSpeak(!speak); renderSettings(); });
  on('#voiceUrgent', async (b) => { await api('/api/settings', { voice: { speakUrgent: !b.classList.contains('on') } }); await reopen(); });
  on('#autoToggle', async (b) => { await api('/api/autostart', { on: !b.classList.contains('on') }); toast(b.classList.contains('on') ? 'Otomatik başlatma kapandı' : 'Windows açılınca başlayacak'); await reopen(); });
  $$('[data-perm]').forEach((b) => {
    b.onclick = async () => {
      if (b.dataset.mode === 'izinli' && !confirm('Bunu sana sormadan yapabilecek. Emin misin?')) return;
      try { CFG.perms = (await api('/api/perms', { tool: b.dataset.perm, mode: b.dataset.mode })).perms; renderSettings(); toast('Yetki güncellendi'); } catch (e) { toast(e.message); }
    };
  });
  on('#doReset', async () => {
    if ($('#fReset').value.trim() !== 'SIFIRLA') return toast('Onay için SIFIRLA yaz');
    await api('/api/reset', { onay: 'SIFIRLA' });
    toast('Sıfırlandı; eski veri yedekte'); $('#settings').close(); store.set('setupHidden', ''); load();
  });
  $$('[data-theme]').forEach((b) => { b.onclick = () => { store.set('theme', b.dataset.theme); applyTheme(); renderSettings(); }; });
}
function applyTheme() {
  const t = store.get('theme', 'auto');
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#060912';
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
  if (!v) window.speechSynthesis?.cancel();
}
function voice() {
  const vs = speechSynthesis.getVoices();
  return vs.find((v) => /^tr/i.test(v.lang) && /natural|online/i.test(v.name)) || vs.find((v) => /^tr/i.test(v.lang)) || null;
}
function say(text) {
  if (!speak || !('speechSynthesis' in window)) return;
  // Emojiler okunmaz ("dişlerini göstererek gülen yüz" demesin): resim karakterleri, ten tonlari, bayraklar, birlestiriciler
  const plain = String(text).replace(/```[\s\S]*?```/g, ' kod bloğu ').replace(/https?:\/\/\S+/g, 'bağlantı').replace(/[*_`#>]/g, '')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, '').replace(/\s{2,}/g, ' ');
  const u = new SpeechSynthesisUtterance(plain.slice(0, 600));
  u.lang = 'tr-TR'; const v = voice(); if (v) u.voice = v; u.rate = 1.05;
  speechSynthesis.speak(u);
}
function speakNew(messages, first) {
  for (const m of messages) {
    if (m.role !== 'seneschal' || spoken.has(m.id)) continue;
    spoken.add(m.id);
    if (!first && m.channel !== 'sessiz') say(m.text);
  }
}
if ('speechSynthesis' in window) setSpeak(speak); else $('#speakBtn').style.display = 'none';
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
    if (finalText.trim()) $('#composer').requestSubmit(); // konusma gibi aksin
  };
  rec.start();
  $('#micBtn').classList.add('listening'); $('#micBtn').setAttribute('aria-pressed', 'true');
};

// ---------- canli akis ----------
let timer = null;
const soon = () => { clearTimeout(timer); timer = setTimeout(load, 120); };
function stream() {
  const es = new EventSource('/api/stream');
  es.onopen = () => load();
  es.onmessage = (e) => {
    const p = JSON.parse(e.data);
    if (p.type === 'thinking') {
      if (p.on) { if (p.mode === 'cevap' && !thinking.cevap) { liveThink = ''; liveSteps = []; openThoughts.delete('live:kapali'); } thinking[p.mode] = true; } else if (p.mode && p.mode !== 'cevap') { thinking[p.mode] = false; } else { thinking.cevap = false; if (!p.mode) thinking = { cevap: false, olay: false, ic: false }; partial = ''; liveThink = ''; liveSteps = []; }
      if (S && view === 'sohbet') renderMessages();
      if (S) renderStatus();
      fx();
      ZK?.globe?.setThinking(thinking.cevap || thinking.olay || thinking.ic);
      return;
    }
    // Zihin kuresi canli: yeni olay disaridan iceri ucar; ani/gundem degisince harita tazelenir
    if (ZK?.globe && (p.type === 'event' || p.type === 'thought' || p.type === 'refresh' || p.type === 'muse')) { if (p.type === 'event') ZK.globe.spawn(); zihinSoon(); }
    if (p.type === 'look') { LOOK = p; applyTilsim(p); ZK?.globe?.setColor(p.tilsim); if ($('#settings').open && sec === 'gorunum' && !lookDraft) renderSettings(); return; }
    if (p.type === 'think') { if (thinking.cevap) { liveThink += p.delta; renderLive(); } return; }
    if (p.type === 'step') { if (thinking.cevap) { liveSteps.push(p); renderLive(); } return; }
    if (p.type === 'partial') {
      const el = $('#typing .content');
      if (p.reset) { partial = ''; if (el) el.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; return; }
      partial += p.delta;
      fx();
      if (el) { $('#typing').classList.add('show'); el.innerHTML = md(stripThink(partial)); $('#msgs').scrollTop = $('#msgs').scrollHeight; }
      return;
    }
    if (p.type === 'status' && S) { S.status = p.status; renderStatus(); if ($('#settings').open && sec === 'whatsapp' && CFG) renderSettings(); return; }
    if (p.type === 'message' && p.role === 'sahip' && S) {
      S.messages.push({ role: 'sahip', text: p.text, channel: p.channel, ts: Date.now(), meta: p.ekler?.length ? { ekler: p.ekler } : null });
      if (view === 'sohbet') renderMessages();
      return;
    }
    soon();
  };
  es.onerror = () => { es.close(); setStatus('err', 'Bağlantı koptu'); setTimeout(stream, 3000); };
}
applyTheme();
document.body.dataset.view = view;
load();
stream();
