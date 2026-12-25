'use strict';
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hm = (ts) => new Date(ts).toLocaleTimeString((globalThis.Dil?.yerel || 'tr-TR'), { hour: '2-digit', minute: '2-digit' });
// 23:59:59 = saati soylenmemis is (core/zaman.js saatsizMi): uydurma saat gosterilmez, yalniz gun
const dt = (ts) => { const d = new Date(ts); const saatli = d.getHours() !== 23 || d.getMinutes() !== 59 || d.getSeconds() !== 59; return d.toLocaleString((globalThis.Dil?.yerel || 'tr-TR'), { day: 'numeric', month: 'short', ...(saatli ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short' }) }); };
const dayLabel = (ts) => {
  const d = new Date(ts); const t = new Date();
  const diff = Math.round((new Date(t.toDateString()) - new Date(d.toDateString())) / 864e5);
  return diff === 0 ? 'Bugün' : diff === 1 ? 'Dün' : d.toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { day: 'numeric', month: 'long', weekday: 'long' });
};
// Ag hatasi ve HTTP durumlari Turkce metne cevrilir (yardim.js); hata .ag / .status tasir
// Ayar kilidi kapaliysa (423) sifre sorulur, kilit acilir ve istek bir kez yeniden denenir
const kilitAc = async () => {
  const sifre = await onayDlgAc({ baslik: 'Ayar kilidi', govde: 'Bu değişiklik için şifreni gir.', onay: 'Aç', girdi: { etiket: 'Şifre', sifre: true } }).then((r) => (r.ok ? r.deger : null));
  if (!sifre) return false;
  const { token } = await Yardim.apiCagri((url, init) => fetch(url, init), '/api/kilit/ac', { sifre });
  Yardim.kilit.anahtar = token || '';
  return true;
};
const api = async (u, body) => {
  const cagir = () => Yardim.apiCagri((url, init) => fetch(url, init), u, body);
  let j;
  try { j = await cagir(); } catch (e) {
    if (e.status !== 423) throw e;
    Yardim.kilit.anahtar = '';
    if (!await kilitAc()) throw Object.assign(new Error('Kilit açılmadı; değişiklik yapılmadı.'), { status: 423 });
    j = await cagir();
  }
  if (u === '/api/settings' && body && Object.keys(body).some((k) => /^voice(.|$)/.test(k))) resetEleven(); // ses ayari degisti: ElevenLabs'i yeniden dene
  return j;
};
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* gizli pencere */ } },
};
// hata: kirmizi sinif (toast.err) ve daha uzun sure. popover="manual": <dialog> acikken ve dogum ekraninda da ustte gorunur.
function toast(text, hata = false) {
  const el = $('#toast'); el.textContent = text;
  el.classList.toggle('err', Boolean(hata)); el.setAttribute('role', hata ? 'alert' : 'status');
  el.classList.add('show');
  try { if (el.showPopover && !el.matches(':popover-open')) el.showPopover(); } catch { /* popover yok: eski davranis */ }
  clearTimeout(toast.t); clearTimeout(toast.h);
  toast.t = setTimeout(() => {
    el.classList.remove('show');
    toast.h = setTimeout(() => { try { if (el.matches(':popover-open')) el.hidePopover(); } catch { /* onemsiz */ } }, 260);
  }, Yardim.toastSuresi(text, hata));
}
// Hata nedeniyle bildirim: ham hatayi okunur metne cevirir, konsola da yazar
const toastErr = (e) => { console.error(e); toast(Yardim.hataMetni(e), true); };
// Dugme koruyucusu (K3/K4): islem boyunca disabled, hata -> toast, finally geri acilir
const guard = (btn, fn, o) => Yardim.guard(btn, fn, toastErr, o);
// Beklenmeyen hatalar (yakalanmamis promise) sessiz kalmasin
window.addEventListener('unhandledrejection', (e) => { if (e.reason?.name === 'AbortError') return; toastErr(e.reason ?? new Error('Beklenmeyen bir hata oldu')); });

// Uygulama ici onay/ad penceresi (yerel confirm/prompt yerine). Doner: { ok, deger }
let onayBitir = null;
function onayDlgAc({ baslik, govde = '', onay = 'Tamam', iptal = 'Vazgeç', tehlikeli = false, girdi = null }) {
  const dlg = $('#onayDlg');
  if (!dlg?.showModal) return Promise.resolve({ ok: window.confirm([baslik, govde].filter(Boolean).join('\n\n')), deger: '' });
  if (onayBitir) onayBitir(false); // acik olan kapanir (iptal sayilir)
  return new Promise((resolve) => {
    $('#onayBaslik').textContent = baslik;
    $('#onayGovde').replaceChildren(...String(govde).split('\n').filter((l) => l.trim()).map((l) => Object.assign(document.createElement('div'), { textContent: l })));
    const inp = $('#onayGirdi');
    inp.hidden = !girdi;
    inp.type = girdi?.sifre ? 'password' : 'text';
    if (girdi) { inp.value = girdi.deger || ''; inp.placeholder = girdi.ipucu || ''; inp.setAttribute('aria-label', girdi.etiket || baslik); }
    const tamam = $('#onayTamam');
    tamam.textContent = onay; tamam.className = `btn ${tehlikeli ? 'danger' : 'primary'}`;
    $('#onayIptal').textContent = iptal;
    let bitti = false;
    const bitir = (ok) => {
      if (bitti) return; bitti = true; onayBitir = null;
      const deger = inp.type === 'password' ? inp.value : inp.value.trim();
      // close olayi gec gelir: arkasindan hemen acilan ikinci pencereyi iptal etmesin
      dlg.onclose = null;
      if (dlg.open) dlg.close();
      resolve({ ok, deger });
    };
    onayBitir = bitir;
    $('#onayForm').onsubmit = (e) => { e.preventDefault(); if (girdi && !inp.value.trim()) { inp.focus(); return; } bitir(true); };
    $('#onayIptal').onclick = () => bitir(false);
    // Onceki pencerenin gec gelen close olayi, pencere yeniden acilmisken gelirse yok sayilir
    dlg.onclose = () => { if (!dlg.open) bitir(false); };
    dlg.onclick = (e) => { if (e.target === dlg) bitir(false); };
    dlg.showModal();
    // Tehlikeli onayda odak "Vazgec"te: yanlislikla Enter'a basilirsa silinmez
    const hedef = girdi ? inp : tehlikeli ? $('#onayIptal') : tamam;
    hedef.focus(); if (girdi) inp.select();
  });
}
const confirmDialog = (o) => onayDlgAc(o).then((r) => r.ok);
// Doner: yazilan metin ya da vazgecildiyse null
const adSor = (o) => onayDlgAc({ ...o, girdi: { deger: o.deger, etiket: o.etiket, ipucu: o.ipucu } }).then((r) => (r.ok ? r.deger : null));
// Bos durum: gorsel + aciklama (gorsel yuklenmezse yalniz metin kalir); filtreliyken yalniz "eslesen yok"
const bosGorsel = (ad, metin) => `<div class="empty bos-gorsel"><img src="img/${ad}.webp" alt="" loading="lazy" onerror="this.remove()"><p>${esc(metin)}</p></div>`;
const bos = (filtered, ad, metin) => (filtered ? '<div class="empty">Eşleşen bir şey yok.</div>' : bosGorsel(ad, metin));
const SIGIL ='<svg class="av" aria-hidden="true"><use href="#sigil"/></svg>';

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
// Ses etiketi ([whispers] gibi) yalnız sesli okunur, ekranda görünmez (eski mesajlarda metne sızmış olabilir)
const VOICE_TAG = /\[(?:laughs|laughing|chuckles|whispers|sighs|excited|sarcastic|curious|crying|giggles|gasps|happy|sad|angry|calm|softly|pause|short pause|long pause|smiles|smiling|grins|grinning|laughing softly|laughs softly|giggling|chuckling|sighing|sighs softly|whispering|gently|warmly|warm|cheerful|cheerfully|playful|playfully|nervous|nervously|surprised|thoughtful|thoughtfully|serious|seriously|tired|relieved|amused|teasing|hopeful|concerned|empathetic|winks|nods|shrugs|snorts|exhales|inhales|gulps|clears throat|hums|sings|yawns|beat)\]/gi;
const hideTags = (t) => String(t ?? '').replace(VOICE_TAG, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '');

// ---------- durum ----------
let S = null;
let view = store.get('view', 'sohbet');
let thinking = { cevap: false, olay: false, ic: false };
let partial = '';
let lastOturum;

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
  sendDurum();
}
// Uretim surerken gonder dugmesi "Durdur" olur
function sendDurum() {
  const b = $('#sendBtn'); const busy = Boolean(thinking.cevap);
  if (!b || b.classList.contains('dur') === busy) return;
  b.classList.toggle('dur', busy); b.type = busy ? 'button' : 'submit';
  b.setAttribute('aria-label', busy ? 'Durdur' : 'Gönder');
  b.innerHTML = busy ? '<span aria-hidden="true">■</span> Durdur' : '<svg><use href="#i-send"/></svg>';
}
async function durdur() {
  try {
    const r = await api('/api/durdur', {});
    if (r?.ok === false) toast(r.neden ? `Durdurulamadı: ${r.neden}` : 'Şu an durdurulamıyor');
    else if (r?.durdu === false) toast('Şu an durduracak bir şey yok');
    else toast('Durduruldu');
  } catch (e) { if (e.status === 404) toast('Bu sürümde durdurma yok'); else toastErr(e); }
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
// Cevabin altinda adimlar: her biri kapali tek satir ("Takvime baktı ›"); tiklayinca kisa ayrinti. Ic isler gizli,
// en fazla 3 satir, fazlasi "+N adım". Cumle sunucudan (insan); eski kayitlarda STEP; arac adi gorunmez.
function adimSatiri(s) {
  const metin = s.insan || STEP[s.ad] || 'Bir iş yaptı';
  const ayr = [s.ozet, s.ok === false ? 'olmadı' : ''].filter(Boolean).join(' · ');
  return ayr ? `<details class="adim${s.ok === false ? ' bad' : ''}"><summary>${esc(metin)}</summary><div class="adim-ayr">${esc(ayr)}</div></details>` : `<div class="adim${s.ok === false ? ' bad' : ''}"><span>${esc(metin)}</span></div>`;
}
function adimSatirlari(adimlar = []) {
  const gor = adimlar.filter((s) => !s.ic && !['sahibine_soyle', 'tepki_kaydet', 'onayla'].includes(s.ad));
  if (!gor.length) return '';
  const ilk = gor.slice(0, 3).map(adimSatiri).join('');
  const kalan = gor.slice(3);
  return `<div class="adimlar">${ilk}${kalan.length ? `<details class="adim adim-daha"><summary>+${kalan.length} adım</summary>${kalan.map(adimSatiri).join('')}</details>` : ''}</div>`;
}
function thoughtBox({ dusunce = '', adimlar = [], mod = null, model = null } = {}, key, live = false) {
  const satirlar = adimSatirlari(adimlar);
  if (!dusunce && !live && !mod) return satirlar;
  const title = (live ? 'Düşünüyor…' : 'Düşündü') + (mod ? ` · ${mod === 'gorsel' ? 'görsel' : 'kodlama modu'}${model ? ` (${String(model).replace(/:cloud$/, '')})` : ''}` : '');
  const steps = '';
  const n = 0;
  const rawKey = `${key}:ham`;
  const raw = dusunce ? `<details class="raw" data-tk="${rawKey}"${openThoughts.has(rawKey) ? ' open' : ''}><summary>Ham düşünce <small>modelin kendi dili</small></summary><pre>${esc(dusunce)}</pre></details>` : '';
  const open = live ? !openThoughts.has(`${key}:kapali`) : openThoughts.has(key);
  return `${satirlar}${raw || live ? `<details class="thought${live ? ' live' : ''}" data-tk="${key}"${open ? ' open' : ''}><summary>${title}</summary>${steps ? `<ol>${steps}</ol>` : ''}${raw}${live && !n && !dusunce ? '<div class="why">Henüz bir adım yok.</div>' : ''}</details>` : ''}`;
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
    if (window.Dil && S.dil && S.dil !== window.Dil.dil) window.Dil.ayarla(S.dil);
    calInvalidate();
    wardInvalidate();
    if (typeof catchOpinion === 'function') catchOpinion();
    applyTilsim(S);
    // Baska bir oturuma gecince o oturumun eski mesajlari sesli okunmaz
    speakNew(S.messages, first || S.oturum?.id !== lastOturum);
    lastOturum = S.oturum?.id;
    render();
    window.showBirth?.(S); // doğmamışsa karşılama katmanı (dogum.js)
  } catch (e) { console.error(e); setStatus('err', Yardim.yuklemeDurumu(e)); }
}

// Sus durumu: sunucu bugun.sus verdiyse (bitisli) o, yoksa eski S.sus
const susDurum = () => (S?.bugun?.sus ? { acik: Boolean(S.bugun.sus.acik), bitis: S.bugun.sus.bitis || null } : { acik: Boolean(S?.sus), bitis: null });
// Karar: bekleyen izne evet/hayir (golgede eski kod 'yap' gonderir)
async function kararVer(id, k) {
  try {
    const a = S?.actions?.find((x) => String(x.id) === String(id));
    const karar = k === 'evet' && a?.status === 'golge' ? 'yap' : k;
    const r = await api(`/api/action/${id}`, { karar });
    toast(String(r.text || 'Tamam').slice(0, 140), r.ok === false);
    await load();
  } catch (e) { toastErr(e); }
}
document.addEventListener('bugun:karar', (e) => kararVer(e.detail.id, e.detail.karar));
// Sohbete hazir metin yazar (gondermez)
function sohbeteYaz(text) {
  setView('sohbet');
  const t = $('#t'); t.value = text; t.dispatchEvent(new Event('input')); setTimeout(() => t.focus(), 0);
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
  $('#restartChannels').hidden = !['telegram', 'discord', 'whatsapp', 'email', 'calendar', 'notifications'].some((k) => S.status[k]?.ok === false);
}

function render() {
  const ad = S.kimlik?.ad;
  $('#name').textContent = ad || 'Seneschal';
  $('#kind').textContent = ad ? 'bir Seneschal' : 'henüz doğmadı';
  $('#mName').textContent = ad || 'Seneschal';
  document.title = ad ? `${ad} · Seneschal` : 'Seneschal';
  // yonelme eki: son unluye gore a/e, unluyle bitiyorsa kaynastirma y (Mira'ya, Arel'e)
  const yonelme = (s) => { const u = (String(s).toLocaleLowerCase('tr').match(/[aeıioöuü]/g) || ['a']).pop(); return `${/[aeıioöuü]$/i.test(s) ? 'y' : ''}${'aıou'.includes(u) ? 'a' : 'e'}`; };
  $('#t').placeholder = ad ? `${ad}'${yonelme(ad)} yaz…` : 'Yaz…';
  const sus = susDurum();
  $('#susSwitch').classList.toggle('on', sus.acik);
  $('#susBanner').classList.toggle('show', sus.acik);
  $('#susBannerText').textContent = `${sus.acik && sus.bitis ? `${PanelGor.susBitisMetni(sus.bitis)}.` : 'Susuyor.'} Bildirim ve dışa dönük eylem yok; yalnızca sessizce not alıyor.`;
  $('#susLabel').textContent = sus.acik && sus.bitis ? PanelGor.susBitisMetni(sus.bitis).replace(' susuyor', '') : 'Sus';
  $('#sus').setAttribute('aria-pressed', String(sus.acik));
  const c = S.telegram.claim;
  $('#claimBanner').classList.toggle('show', Boolean(c));
  if (c) $('#claimText').innerHTML = `Telegram'da <b>${esc(c.name)}</b> konuşmak istiyor. Bu sen misin?`;
  // Rozetler yalniz "senden bir sey bekliyor" / "yeni" sayisi (toplam degil)
  const R = PanelGor.rozetler(S);
  $('#n-akis').textContent = R.akis || '';
  $('#n-eylem').textContent = R.eylem || '';
  $('#n-hafiza').textContent = R.hafiza || '';
  $('#n-not').textContent = R.not || '';
  if (S.sayilar) { $('#n-beklenti').textContent = S.sayilar.beklenti || ''; $('#n-iliski').textContent = S.sayilar.iliski || ''; }
  $$('#nav button').forEach((b) => b.classList.toggle('sel', b.dataset.view === view));
  document.body.dataset.view = view;
  renderStatus();
  window.renderSessions?.();
  try { window.Bugun?.render(S, { karar: kararVer, sohbeteYaz }); } catch (e) { console.error(e); }
  if (view === 'sohbet') renderMessages(); else if (view === 'zihin') renderZihin(); else if (view === 'takvim') renderTakvim(); else if (view === 'wards') renderWards(); else if (view === 'beklenti') window.renderBeklenti?.(); else if (view === 'iliski') window.renderIliski?.(); else renderList();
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
  const long = new Date(ms).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
  return k === today ? `Bugün · ${long}` : k === tomorrow ? `Yarın · ${long}` : k === yesterday ? `Dün · ${long}` : long;
};
const calTime = (ms) => new Date(ms).toLocaleTimeString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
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
  const tarih = new Date(it.bas).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
  const saat = it.tumGun ? 'Tüm gün' : `${calTime(it.bas)}${it.bit && it.bit > it.bas ? ` – ${calTime(it.bit)}` : ''}`;
  const kalan = !it.tumGun && it.bas > Date.now() ? relTime(it.bas) : '';
  const rows = [
    ['Ne zaman', `${tarih}, ${saat}${kalan ? ` · ${kalan}` : ''}`],
    it.yer && ['Yer', it.yer],
    it.takvim && ['Takvim', it.takvim + (it.tekrar ? ' · tekrarlayan' : '')],
    it.tur !== 'etkinlik' && ['Tür', { gundem: 'Gündem kalemi', gecikmis: 'Gündem kalemi (gecikmiş)', hatirlatma: 'Seneschal\'ın hatırlatması' }[it.tur]],
    it.tur === 'hatirlatma' && it.tekrar && ['Tekrar', it.tekrar],
    it.not && ['Not', it.not],
    it.aciklama && ['Açıklama', it.aciklama],
  ].filter(Boolean);
  const acts = it.tur === 'gundem' || it.tur === 'gecikmis'
    ? `<div class="acts"><button class="btn primary" data-caldone="${it.id}">Tamamlandı</button><button class="btn" data-calcancel="${it.id}">İptal et</button></div>`
    : it.tur === 'hatirlatma' ? `<div class="acts"><button class="btn" data-hatsil="${it.id}">Hatırlatmayı sil</button></div>` : '';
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
  const title = multi ? `${new Date(w.from + 3600e3).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, day: 'numeric', month: 'long' })} – ${new Date(w.to - 3600e3).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, day: 'numeric', month: 'long' })}` : calDayName(w.from + 3600e3);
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
  Flt.bar('takvim', $('.cal-page'), body);
  try {
    const d = await calData({ gun_sonra: CAL.off, gun: CAL.span }, { fresh });
    const first = d.from + 3600e3;
    $('#calTitle').textContent = CAL.span === 1
      ? calDayName(first)
      : `${new Date(first).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, day: 'numeric', month: 'long' })} – ${new Date(d.to - 3600e3).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, day: 'numeric', month: 'long' })}`;
    $('#calSub').textContent = d.google
      ? `Google Takvim, gündem ve hatırlatmalar${d.esitleme ? ` · son eşitleme ${hm(d.esitleme)}` : ''}`
      : 'Gündem ve hatırlatmalar · Google Takvim bağlı değil (Ayarlar → Takvim)';
    const shown = { ...d, items: Flt.apply('takvim', d.items) };
    Flt.count('takvim', shown.items.length, d.items.length);
    body.innerHTML = calHtml(shown);
    if (Flt.get('takvim').q.trim()) Flt.highlight(body, Flt.get('takvim').q, '.cal-row');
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
      .catch(toastErr);
    return;
  }
  const hs = e.target.closest('[data-hatsil]');
  if (hs) {
    hs.disabled = true;
    api('/api/hatirlatma/sil', { id: Number(hs.dataset.hatsil) })
      .then(() => { calCache.clear(); toast('Silindi'); calRerender(); }).catch((h) => { hs.disabled = false; toastErr(h); });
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
    const r = await api('/api/gundem', { baslik: $('#calAddTitle').value.trim(), ...($('#calAddTime').value ? { zaman: new Date($('#calAddTime').value).toISOString() } : {}) });
    $('#calAddTitle').value = ''; $('#calAddTime').value = '';
    calCache.clear();
    toast(`Eklendi: ${dt(r.due)}`);
    renderTakvim({ fresh: true });
  } catch (err) { toastErr(err); }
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
const wDate = (ms) => (ms ? new Date(ms).toLocaleString((globalThis.Dil?.yerel || 'tr-TR'), { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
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
    } catch (e) { el.innerHTML = `<div class="w-empty">${/bulunamadı/i.test(e.message) ? 'Bu ward silinmiş.' : `Ward açılamadı: ${esc(e.message)}`}</div>`; }
  });
}
async function renderWards() {
  const page = $('#wardsPage'); const head = $('#wardsHead');
  Flt.bar('wards', $('#v-wards'), page); Flt.hide('wards', Boolean(WD.open));
  head.hidden = Boolean(WD.open);
  if (WD.open) {
    try {
      const d = await wardData(WD.open);
      page.innerHTML = `<div class="ward-detail-head"><button class="icon-btn" data-wback aria-label="Wards">‹</button><h2>${esc(d.ad)}</h2><div class="acts">
        ${d.kayitli ? '' : `<button class="btn primary" data-wsave="${d.id}">Kaydet</button>`}
        <button class="btn" data-wrename="${d.id}">Yeniden adlandır</button><button class="btn" data-wshare="${d.id}">Paylaş</button><button class="btn danger" data-wdel="${d.id}">Sil</button></div></div>
        <p class="ward-perm">${d.kaynak === 'paylasilan' ? 'Paylaşılan ward · ' : ''}${esc(d.izin.metin)}</p>${wardHtml(d)}`;
    } catch (e) { WD.open = null; toastErr(e); renderWards(); }
    return;
  }
  let list = [];
  try { list = (await api('/api/wards')).wards; } catch (e) { toastErr(e); }
  $('#n-wards').textContent = list.filter((w) => w.kayitli).length || '';
  Flt.hide('wards', list.length === 0 && Flt.active('wards') === 0);
  const shown = Flt.apply('wards', list);
  Flt.count('wards', shown.length, list.length);
  const filtered = Flt.active('wards') > 0;
  const saved = shown.filter((w) => w.kayitli);
  const temp = shown.filter((w) => !w.kayitli);
  const tile = (w) => `<button class="ward-tile" data-wopen="${w.id}"><b>${esc(w.ad)}</b>${w.aciklama ? `<span>${esc(w.aciklama)}</span>` : ''}<small>${w.kaynak === 'paylasilan' ? 'paylaşılan · ' : ''}${esc(w.izin)}</small></button>`;
  const imp = WD.importing ? `<div class="ward-import"><b>Paylaşılan ward'ı yapıştır</b><textarea id="wImport" placeholder='{"v":1,"ad":"…","bloklar":[…]}' spellcheck="false"></textarea>
    ${WD.preview ? `<div class="perm">"<b>${esc(WD.preview.tarif.ad)}</b>" kurulursa: ${esc(WD.preview.izin.metin)}. Kendi verini görürsün; paylaşan kişinin verisi gelmez.</div>` : ''}
    <div class="acts"><button class="btn" data-wpreview>Önizle</button>${WD.preview ? '<button class="btn primary" data-winstall>Kur</button>' : ''}<button class="btn" data-wimportclose>Vazgeç</button></div></div>` : '';
  head.innerHTML = `<div class="wards-head"><div><h2>Wards</h2><p><b>Ward</b>: Seneschal'ın sohbette kurduğu küçük ekran. Sohbette "bana … gösteren bir ekran yap" de; beğendiğini buraya kaydet.</p></div><div class="acts"><button class="btn" data-wimport>Paylaşılan ward'ı yapıştır</button></div></div>`;
  const yok = !list.length && !filtered;
  page.innerHTML = `${imp}${yok ? `<div class="ward-empty ornek"><p>Henüz bir ward yok. İstediğin ekranı sohbette tarif et, o kursun.</p><button class="btn primary" data-wornek>Örnek bir ward iste</button></div>` : saved.length ? `<div class="ward-grid">${saved.map(tile).join('')}</div>` : `<div class="ward-empty">${filtered && !temp.length ? 'Eşleşen ward yok.' : filtered ? 'Eşleşen kayıtlı ward yok.' : `Kayıtlı ward yok.${temp.length ? ' Aşağıdakileri açıp kaydedebilirsin.' : ''}`}</div>`}
    ${temp.length ? `<h3 class="wards-sub">Kaydedilmemiş</h3><p class="wards-subnote">Sohbette kurulan ama kaydedilmeyen ward'lar. Kaydetmezsen 7 gün sonra silinir.</p><div class="ward-grid temp">${temp.map(tile).join('')}</div>` : ''}`;
  if (WD.importing && WD.draft) $('#wImport').value = WD.draft;
}
async function wardAct(payload, btn) {
  try {
    const out = await api('/api/ward/eylem', payload);
    if (out.ok) toast('Tamam'); else toast(String(out.text || 'Olmadı').slice(0, 160), true);
  } catch (e) { toastErr(e); } finally { if (btn?.isConnected) btn.disabled = false; }
  wardCache.delete(Number(payload.id));
  calInvalidate();
  if (view === 'wards') renderWards(); else renderMessages();
}
// Tarifi panoya koyar (prompt yerine); pano izni yoksa gizli alan yoluyla dener
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* eski yol */ }
  const ta = Object.assign(document.createElement('textarea'), { value: text });
  ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* yok */ }
  ta.remove();
  return ok;
}
document.addEventListener('click', async (e) => {
  const t = e.target;
  const act = t.closest('[data-wact]');
  if (act) {
    act.disabled = true;
    return wardAct({ id: Number(act.dataset.wact), blok: Number(act.dataset.blok), eylem: act.dataset.eylem != null ? Number(act.dataset.eylem) : undefined, oge: act.dataset.oge }, act);
  }
  const open = t.closest('[data-wopen]');
  if (open) { WD.open = Number(open.dataset.wopen); view = 'wards'; store.set('view', view); return render(); }
  if (t.closest('[data-wback]')) { WD.open = null; return renderWards(); }
  const save = t.closest('[data-wsave]');
  if (save) {
    await guard(save, async () => { const id = Number(save.dataset.wsave); await api('/api/ward/kaydet', { id, kayitli: true }); wardCache.delete(id); toast("Wards'a kaydedildi"); });
    return view === 'wards' ? renderWards() : renderMessages();
  }
  const ren = t.closest('[data-wrename]');
  if (ren) {
    const ad = await adSor({ baslik: 'Ward\'ı yeniden adlandır', govde: 'Yalnızca adı değişir; ekranın içeriği ve verin aynı kalır.', onay: 'Kaydet', etiket: 'Yeni ad', deger: $('.ward-detail-head h2')?.textContent || '' });
    if (ad) await guard(ren, async () => { await api('/api/ward/adlandir', { id: Number(ren.dataset.wrename), ad }); wardCache.delete(Number(ren.dataset.wrename)); toast('Adı değişti'); });
    return renderWards();
  }
  const del = t.closest('[data-wdel]');
  if (del) {
    const ad = $('.ward-detail-head h2')?.textContent || 'Bu ward';
    const evet = await confirmDialog({ baslik: `“${Yardim.kisalt(ad, 60)}” silinsin mi?`, govde: 'Yalnızca ekranın kendisi silinir; takvimine, gündemine ve diğer verilerine dokunulmaz. Geri alınamaz.', onay: 'Sil', tehlikeli: true });
    if (!evet) return;
    await guard(del, async () => { await api('/api/ward/sil', { id: Number(del.dataset.wdel) }); WD.open = null; toast('Silindi'); });
    return renderWards();
  }
  const share = t.closest('[data-wshare]');
  if (share) {
    await guard(share, async () => {
      const { tarif } = await api(`/api/ward/disa?id=${Number(share.dataset.wshare)}`);
      if (await copyText(JSON.stringify(tarif))) toast('Kopyalandı. Yalnızca ekran tarifi paylaşılır, verin değil.');
      else toast('Kopyalanamadı: tarayıcı panoya yazmaya izin vermedi.', true);
    });
    return;
  }
  if (t.closest('[data-wornek]')) return sohbeteYaz('Bana bugünkü takvimimi ve açık gündem kalemlerimi gösteren bir ward kur.');
  if (t.closest('[data-wimport]')) { WD.importing = true; WD.preview = null; WD.draft = ''; return renderWards(); }
  if (t.closest('[data-wimportclose]')) { WD.importing = false; WD.preview = null; return renderWards(); }
  const prev = t.closest('[data-wpreview]');
  if (prev) {
    WD.draft = $('#wImport').value;
    await guard(prev, async () => { try { WD.preview = await api('/api/ward/onizle', { tarif: WD.draft }); } catch (err) { WD.preview = null; throw err; } });
    return renderWards();
  }
  const inst = t.closest('[data-winstall]');
  if (inst && WD.preview) {
    await guard(inst, async () => { const r = await api('/api/ward/ice', { tarif: WD.preview.tarif }); WD.importing = false; WD.preview = null; WD.open = r.id; toast('Ward kuruldu'); });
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
  const sb = f.querySelector('button[type=submit]');
  sb.disabled = true;
  wardAct({ id: Number(f.dataset.wform), blok: Number(f.dataset.blok), form }, sb);
});

// ---------- zihin kuresi ----------
// Kure bir kez kurulur (her yeniden cizimde degil); veri /api/zihin'den, renk tilsimdan.
let ZK = null; // { mod, globe, types, graph }
let zihinTimer = 0;
const zTime = (t) => (t ? dt(t) : '');
async function loadZihin() {
  if (!ZK?.globe) return;
  try { ZK.graph = await api('/api/zihin'); ZK.globe.update(ZK.graph); renderZihinChips(); } catch (e) { toastErr(e); }
}
const zihinSoon = () => { clearTimeout(zihinTimer); zihinTimer = setTimeout(loadZihin, 1500); };
function renderZihinChips() {
  const counts = {};
  for (const n of ZK.graph?.nodes || []) counts[n.tur] = (counts[n.tur] || 0) + 1;
  $('#zchips').innerHTML = PanelGor.zihinCipleri(counts, ZK.mod.TURLER).map(([k, t, n]) => `<button class="${ZK.types.has(k) ? 'sel' : ''}" data-ztur="${k}" aria-pressed="${ZK.types.has(k)}">${t}<em>${n}</em></button>`).join('');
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
  } catch (e) { ZK = null; console.error(e); toast(`Zihin açılamadı: ${Yardim.hataMetni(e)}`, true); }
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
    ['Dosyalarını görebiliyor', (S.dirs || []).length > 0, 'calisma', 'Çalışma alanı'],
  ];
  if (steps.every((s) => s[1]) || store.get('setupHidden', '') === '1') return '';
  return `<div class="setup"><h3>Onu tamamla</h3><p>Ne kadar çok şey görürse o kadar işe yarar. İstediğin zaman Ayarlar'dan değiştirebilirsin.</p>
    ${steps.map(([t, ok, sec, b]) => `<div class="step ${ok ? 'done' : ''}"><span class="mark">${ok ? '✓' : ''}</span><span>${t}</span>${ok ? '<small>tamam</small>' : `<button class="btn" data-open="${sec}" title="${b} ayarlarını aç">Ayarla</button>`}</div>`).join('')}
    <div class="actions" style="margin-top:12px"><button class="btn" id="hideSetup">Şimdilik gizle</button></div></div>`;
}

// Mesaj eylemleri (hover/odakta): Kopyala, Sesli oku, Bunu hatirla
const mesajEylemleri = (m) => (m.id == null ? '' : `<div class="macts" role="group" aria-label="Mesaj eylemleri"><button type="button" class="mact" data-mact="kopya" data-mid="${m.id}">Kopyala</button>${m.role === 'seneschal' && 'speechSynthesis' in window ? `<button type="button" class="mact" data-mact="ses" data-mid="${m.id}">Sesli oku</button>` : ''}<button type="button" class="mact" data-mact="hatirla" data-mid="${m.id}">Bunu hatırla</button>${tepkiDugmeleri(m)}</div>`);
// Kendiliginden bildirime tek tikla tepki: Seneschal ne zaman susacagini buradan ogrenir (mind/bildirim-karnesi.js)
const kendiliginden = (m) => m.role === 'seneschal' && ['normal', 'acil'].includes(m.urgency) && !['onay', 'rapor', 'sessiz'].includes(m.channel);
function tepkiDugmeleri(m) {
  if (!kendiliginden(m)) return '';
  const t = m.meta?.tepki;
  return ['iyi', 'gereksiz'].map((k) => `<button type="button" class="mact${t === k ? ' sel' : ''}" data-tepki="${k}" data-mid="${m.id}" aria-pressed="${t === k}">${k === 'iyi' ? 'İşe yaradı' : 'Gereksiz'}</button>`).join('');
}
const kanalCipi = (c) => { const e = PanelGor.kanalEtiketi(c); return e ? `<span class="kchip k-${esc(c)}">${esc(e)}</span>` : ''; };
let forceScroll = false; // kendi mesajini gonderince en alta in
let lastMsgKey = '';
let altta = true; // kullanici en altta mi (kaydirma olayindan)
function yeniYanitHapi(goster) { const b = $('#yeniYanit'); if (b) b.hidden = !goster; }
function enAlta() { const box = $('#msgs'); box.scrollTop = box.scrollHeight; altta = true; yeniYanitHapi(false); }
function renderMessages() {
  const box = $('#msgs');
  const nearBottom = PanelGor.nearBottom(box.scrollHeight, box.scrollTop, box.clientHeight) || forceScroll;
  const acts = new Map(S.actions.map((a) => [a.id, a]));
  const ad = S.kimlik?.ad;
  const html = [];
  const msgs = Flt.chat(S.messages);
  const fq = Flt.get('sohbet').q.trim();
  Flt.bar('sohbet', $('#v-sohbet'), box); Flt.chatToggle(); Flt.count('sohbet', msgs.length, S.messages.length);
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
  if (S.messages.length && !msgs.length) html.push('<div class="empty">Eşleşen mesaj yok.</div>');
  for (const m of msgs) {
    const day = dayLabel(m.ts);
    if (day !== lastDay) html.push(`<div class="day">${esc(day)}</div>`);
    // Ayni gun icinde 3 saatten uzun ara: yeni konusma (oncekiler ona ozet olarak tasinir)
    else if (lastTs && m.ts - lastTs >= 3 * 3600e3) html.push(`<div class="day">Yeni konuşma · ${Math.round((m.ts - lastTs) / 3600e3)} saat sonra</div>`);
    lastDay = day;
    lastTs = m.ts;
    if (m.role === 'sahip') {
      const imgs = m.meta?.ekler?.length ? `<div class="m-imgs">${m.meta.ekler.map((r) => `<img src="/api/ek?yol=${encodeURIComponent(r)}" alt="Gönderdiğin görsel" loading="lazy" tabindex="0" role="button" aria-expanded="false" title="Büyüt / küçült">`).join('')}</div>` : '';
      html.push(`<div class="m me">${imgs}${m.text === '(görsel)' && imgs ? '' : md(m.text)}<span class="meta">${hm(m.ts)} ${kanalCipi(m.channel) || (m.channel && m.channel !== 'web' ? esc(m.channel) : '')}</span>${mesajEylemleri(m)}</div>`);
      if (m.meta) html.push(`<div class="tline">${thoughtBox(m.meta, `m${m.id}`)}</div>`);
      continue;
    }
    const quiet = m.channel === 'sessiz';
    const cls = ['m', 'it', m.urgency === 'cevap' ? '' : 'pro', m.urgency === 'acil' ? 'acil' : '', quiet ? 'quiet' : ''].join(' ');
    const id = Number(m.meta?.actionId ?? (m.text.match(/#(\d+)/) || [])[1]);
    const a = id && (m.channel === 'rapor' || m.channel === 'onay') ? acts.get(id) : null;
    const open = a && ['golge', 'onay_bekliyor'].includes(a.status) && !a.feedback;
    const kk = open && a.karar && window.Bugun?.kararKarti ? window.Bugun.kararKarti(a) : '';
    const btns = kk || (!open ? '' : a.status === 'golge'
      ? `<div class="acts"><button class="btn primary" data-decide="${a.id}" data-k="yap">Yap</button></div>`
      : `<div class="acts"><button class="btn primary" data-decide="${a.id}" data-k="evet">Evet</button><button class="btn" data-decide="${a.id}" data-k="hayir">Hayır</button></div>`);
    // Acil mesaj gorulmediyse kademeli ulasma suruyor: "Gordum" zinciri durdurur
    const zn = m.meta?.ulasma && (S.ulasma || []).find((z) => z.id === m.meta.ulasma);
    const ulasmaHtml = zn ? `<div class="acts"><button class="btn primary" data-gordum="${zn.id}">Gördüm</button>${zn.gecmis?.length ? `<span class="meta">Ulaşmayı denedi: ${zn.gecmis.map((g) => esc(g.ad === 'telegram' ? 'Telegram' : g.ad === 'ses' ? 'sesli' : 'kişiye haber')).join(', ')}</span>` : ''}</div>` : '';
    const chip = m.urgency === 'cevap' ? '' : quiet ? '<span class="chip">sessiz not</span>' : m.urgency === 'acil' ? '<span class="chip red">acil</span>' : m.channel === 'onay' ? '<span class="chip gold">izin istiyor</span>' : m.channel === 'rapor' ? '<span class="chip gold">gölge</span>' : ''; // "kendiliğinden" etiketi yok (Efe, 2026-12-11)
    const sesliChip = m.meta?.yol === 'sesli' ? '<span class="chip" title="Bilgisayardan sesli söyledi">sesli söyledi</span>' : '';
    const cards = (m.meta?.widgets || []).map((w) => (w.tur === 'takvim' ? calCardHtml(w) : w.tur === 'ward' ? wardCardHtml(w) : '')).join('');
    html.push(`<div class="${cls}">${SIGIL}<div><div class="who"><b>${esc(ad || 'Seneschal')}</b>${chip}${sesliChip}<span class="meta">${hm(m.ts)}</span>${kanalCipi(m.channel)}</div>${kk ? '' : `<div class="content">${md(hideTags(m.text))}</div>`}${cards}${btns}${ulasmaHtml}${mesajEylemleri(m)}</div></div>`);
  }
  html.push(`<div class="typing ${thinking.cevap ? 'show' : ''}" id="typing">${SIGIL}<div><div class="tlive">${thinking.cevap ? thoughtBox({ dusunce: liveThink, adimlar: liveSteps }, 'live', true) : ''}</div><div class="content">${partial ? md(hideTags(stripThink(partial))) : '<span class="dots"><i></i><i></i><i></i></span>'}</div></div></div>`);
  box.innerHTML = html.join('');
  if (fq) Flt.highlight(box, fq, '.m .content, .m.me');
  hydrateCalCards(box, nearBottom);
  hydrateWardCards(box, nearBottom);
  const son = S.messages.at(-1);
  const sonKey = son ? `${son.id ?? ''}:${son.ts}` : '';
  if (nearBottom) enAlta();
  else if (lastMsgKey && sonKey !== lastMsgKey && son?.role !== 'sahip') yeniYanitHapi(true);
  lastMsgKey = sonKey; forceScroll = false;
}
// Yalniz yazma balonu (dusunuyor/akan metin): tum mesaj listesini yeniden kurmaz
function renderTyping() {
  const t = $('#typing'); if (!t) return;
  const box = $('#msgs');
  const yakin = PanelGor.nearBottom(box.scrollHeight, box.scrollTop, box.clientHeight);
  t.classList.toggle('show', Boolean(thinking.cevap));
  t.querySelector('.tlive').innerHTML = thinking.cevap ? thoughtBox({ dusunce: liveThink, adimlar: liveSteps }, 'live', true) : '';
  t.querySelector('.content').innerHTML = partial ? md(hideTags(stripThink(partial))) : '<span class="dots"><i></i><i></i><i></i></span>';
  if (yakin) enAlta();
}
// Akan metin: karelere toplanir (her partial'da tum metni yeniden isleme yok), kaydirma yalniz en alttaysa
let partialFrame = 0;
function partialCiz() {
  if (partialFrame) return;
  const calis = () => {
    partialFrame = 0;
    const el = $('#typing .content'); if (!el) return;
    const box = $('#msgs');
    const yakin = altta || PanelGor.nearBottom(box.scrollHeight, box.scrollTop, box.clientHeight);
    $('#typing').classList.add('show');
    el.innerHTML = md(hideTags(stripThink(partial)));
    if (yakin) enAlta(); else yeniYanitHapi(true);
  };
  partialFrame = requestAnimationFrame(calis);
  setTimeout(() => { if (partialFrame) { cancelAnimationFrame(partialFrame); calis(); } }, 120); // arka plan sekmesinde rAF durur
}
$('#msgs').addEventListener('scroll', () => {
  const box = $('#msgs');
  altta = PanelGor.nearBottom(box.scrollHeight, box.scrollTop, box.clientHeight);
  if (altta) yeniYanitHapi(false);
}, { passive: true });
$('#yeniYanit').onclick = () => enAlta();

const STATUS = { yeni: 'yeni', not_edildi: 'not edildi', dusunuldu: 'düşünüldü', yapildi: 'yapıldı', golge: 'gölge', onay_bekliyor: 'onay bekliyor', ertelendi: 'ertelendi', reddedildi: 'reddedildi', engellendi: 'engellendi', hata: 'hata' };
const statusName = (s) => STATUS[s] || s;
const DUZ = { id: null, text: '' }; // satir ici duzeltme (yeniden cizimde korunur)
const hafizaSatiri = (m) => {
  const now = Date.now();
  const durum = HafizaGor.durumEtiketi(m);
  const gun = HafizaGor.gunMetni(m.gun_sayisi);
  const son = HafizaGor.sonGorulme(m.son_gorulme ?? m.updated, now);
  const kaynak = HafizaGor.kaynakEtiketi(m.kaynak);
  const yz = HafizaGor.yuzde(m.canlilik);
  const alt = [gun, son && `son görülme ${son}`, kaynak].filter(Boolean).map(esc).join(' · ');
  const duz = DUZ.id === m.id;
  const govde = duz
    ? `<div class="mem-duzelt"><textarea class="mem-edit" data-duzmetin="${m.id}" rows="3" maxlength="2000" aria-label="Anıyı düzelt">${esc(DUZ.text)}</textarea><div class="acts"><button class="btn primary" data-duzkaydet="${m.id}">Kaydet</button><button class="btn" data-duziptal>Vazgeç</button></div></div>`
    : `<div class="mem-text">${esc(m.text)}</div>`;
  return `<div class="row mem${m.sonuyor ? ' sonuyor' : ''}"><div class="h"><b>${esc(m.subject || KIND[m.kind] || m.kind)}</b><span class="chip">${esc(KIND[m.kind] || m.kind)}</span><span class="chip${m.core ? ' gold' : durum === 'Yerleşik' ? ' green' : ''}">${durum}</span>${m.sonuyor ? '<span class="chip red">sönüyor</span>' : ''}<span class="spacer"></span>${duz ? '' : `<button class="btn" data-duzelt="${m.id}">Düzelt</button>`}<button class="btn" data-forget="${m.id}">Unut</button></div>${govde}<div class="mem-alt"><span>${alt}</span><span class="canli" role="meter" aria-label="Canlılık" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${yz}" title="Canlılık %${yz}"><i style="width:${yz}%"></i></span></div></div>`;
};
// Uzun komut/sonuc: ~4 satir kisaltilmis; "Tamamini goster" ile acilir, kaydirilabilir, kopyalanabilir
const kodBlok = (metin, ek = '') => {
  const t = String(metin ?? '');
  if (!t) return '';
  const k = HafizaGor.kisalt(t);
  if (!k.uzun) return `<pre class="kod ${ek}">${esc(t)}</pre>`;
  return `<div class="kod-blok ${ek}"><pre class="kod kisa">${esc(k.kisa)}…</pre><pre class="kod tam" hidden>${esc(t)}</pre><div class="kod-bar"><button type="button" class="btn mini" data-kod="ac" aria-expanded="false">Tamamını göster</button><button type="button" class="btn mini" data-kod="kopya">Kopyala</button></div></div>`;
};
const KIND = { gercek: 'bilgi', kisi: 'kişi', iliski: 'ilişki', aliskanlik: 'alışkanlık', tercih: 'tercih', tepki: 'ders', olay: 'olay' };

// Liste ekranlari: veri once yerelden (state) suzulur ve hemen cizilir; filtre aktifse sunucu aramasi (eski kayitlar) gelince yeniden cizilir.
function renderList() {
  const [title, lead] = VIEWS[view];
  $('#listTitle').textContent = title;
  $('#listLead').textContent = lead;
  const v = view;
  Flt.bar(v, $('.list-head'), $('#q'));
  const local = {
    ic: S.musings || [], akis: S.events, eylem: S.actions, hafiza: S.memories, not: S.agenda || [],
  }[v];
  Flt.hide(v, local.length === 0 && Flt.active(v) === 0);
  paintList(v, Flt.apply(v, local), local.length);
  const pending = Flt.remote(v, Flt.apply(v, local));
  if (pending) pending.then((rows) => { if (rows && view === v) paintList(v, rows, null); });
}
function paintList(v, rows, total) {
  rows = rows.slice();
  const pane = $('#pane');
  const fq = Flt.get(v).q.trim();
  const filtered = Flt.active(v) > 0;
  Flt.count(v, rows.length, total);
  if (v === 'ic') {
    const head = `<div class="row summary"><div class="h"><b>Şu an</b><span class="spacer"></span><button class="btn" id="museBtn">Şimdi düşün</button></div>${S.odak ? esc(S.odak) : ''}</div>`;
    pane.innerHTML = (filtered ? '' : head) + (rows.map((m) => `<div class="row"><div class="h"><span>${dt(m.ts)}</span></div><i>${esc(m.text)}</i></div>`).join('')
      || (filtered ? '<div class="empty">Eşleşen bir şey yok.</div>' : bosGorsel('bos-ic', 'Henüz aklından bir şey geçmedi.')));
  } else if (v === 'akis') {
    pane.innerHTML = rows.map((e) => `<div class="row"><div class="h"><b>${esc(e.source)}</b><span>${dt(e.ts)}</span><span class="chip t-${e.status}">${esc(statusName(e.status))}</span>${e.salience != null ? `<span>önem ${e.salience}/10</span>` : ''}</div>${esc(e.text)}${e.why ? `<div class="why">→ ${esc(e.why)}</div>` : ''}</div>`).join('')
      || bos(filtered, 'bos-gordukleri', 'Henüz bir şey görmedi. Dosya, e-posta ve takvim gibi kaynakları Ayarlar\'dan bağlarsan gördükleri buraya akar.');
  } else if (v === 'eylem') {
    const icAcik = (Flt.get('eylem').chips.ic || []).includes('ic');
    rows = rows.filter((a) => icAcik || !PanelGor.eylemIc(a));
    Flt.count(v, rows.length, total);
    pane.innerHTML = rows.map((a) => {
      const tier = PanelGor.eylemTier(a);
      const ayr = [kodBlok(HafizaGor.argsMetni(a.args)), a.result || a.reason ? `<div class="why">${kodBlok(String(a.result || a.reason), 'why')}</div>` : ''].join('');
      return `<div class="row eylem-satir${PanelGor.eylemIc(a) ? ' ic' : ''}"><div class="h"><b>${esc(PanelGor.eylemInsan(a))}</b><span>${dt(a.ts)}</span><span class="chip t-${a.status}">${esc(statusName(a.status))}</span>${tier ? `<span class="chip gold">${tier}</span>` : ''}</div><details class="ayrinti"><summary>Ayrıntı <small>${esc(a.tool)} · kayıt ${a.id}</small></summary>${ayr || '<div class="why">Ek ayrıntı yok.</div>'}</details></div>`;
    }).join('')
      || bos(filtered, 'bos-yaptiklari', 'Henüz bir şey yapmadı. Bir iş yaptığında ya da senden izin istediğinde burada kayıtlı durur.');
  } else if (v === 'hafiza') {
    const head = filtered ? '' : `<div class="row summary"><div class="h"><b>Kendi özeti</b><span>${S.reflectAt ? `son düşünme ${dt(S.reflectAt)}` : 'henüz düşünmedi'}</span><span class="spacer"></span><button class="btn" id="reflectBtn">Şimdi düşün</button></div>${S.ozet ? md(S.ozet) : '<span class="why-ui">Yeterince yaşayınca kendi kendine hafızasını düzenler ve burada bir özet tutar.</span>'}</div>`;
    pane.innerHTML = head + (rows.map(hafizaSatiri).join('')
      || bos(filtered, 'bos-hafiza', 'Hafıza boş. Ona bir şey anlattıkça ya da kendisi fark ettikçe buraya yazılır.'));
  } else {
    const AG = { acik: 'açık', bitti: 'bitti', iptal: 'iptal' };
    const agenda = rows.map((a) => `<div class="row${a.status === 'acik' ? '' : ' done'}"><div class="h"><b>${esc(a.title)}</b>${a.due ? `<span>${dt(a.due)}</span>` : ''}<span class="chip${a.status === 'acik' ? ' gold' : ''}">${AG[a.status] || esc(a.status)}</span>${a.status === 'acik' ? `<span class="spacer"></span><span class="satir-is"><button class="btn" data-caldone="${a.id}">Tamamlandı</button><button class="btn" data-calcancel="${a.id}">İptal et</button></span>` : ''}</div>${a.note ? ozetHtml(a, `ag${a.id}`, 'note') : ''}</div>`).join('');
    const niyet = Flt.notes(S.intentions);
    const hat = niyet.filter((i) => i.sahibine).map((i) => `<div class="row"><div class="h"><b>${esc(i.sahibine)}</b><span>${dt(i.due)}</span>${i.tekrarAdi ? `<span class="chip">${esc(i.tekrarAdi)}</span>` : ''}<span class="spacer"></span><button class="btn" data-hatsil="${i.id}">Sil</button></div></div>`).join('');
    const notes = niyet.filter((i) => !i.sahibine).map((i) => `<div class="row"><div class="h"><b>${dt(i.due)}</b><span class="chip">not</span></div>${ozetHtml(i, `ni${i.id}`, 'text')}</div>`).join('');
    pane.innerHTML = (agenda ? `<div class="list-sub">Gündem</div>${agenda}` : '') + (hat ? `<div class="list-sub">Hatırlatmalar</div>${hat}` : '') + (notes ? `<div class="list-sub">Kendine notlar</div>${notes}` : '')
      || bos(filtered, 'bos-gundem', 'Gündemi boş. Sınav, teslim ya da beklediğin bir cevaptan bahsedersen takip eder.');
  }
  if (fq) Flt.highlight(pane, fq, '.row');
}

// Ozet: soluk italik tek satir; tiklayinca tam metin (ham ic talimat varsayilan gorunmez)
const ozetAcik = new Set();
function ozetHtml(it, key, alan) {
  const o = PanelGor.ozetSatiri(it, alan);
  if (!o.ozet && !o.tam) return '';
  // baslikla ayni ozet tekrar yazilmaz
  const bas = String(it?.title ?? '').trim().toLocaleLowerCase('tr');
  if (bas && String(o.ozet).trim().toLocaleLowerCase('tr') === bas && !o.farkli) return '';
  const ac = ozetAcik.has(key);
  if (!o.farkli) return `<div class="ozet"><i>${esc(o.ozet || o.tam)}</i></div>`;
  return `<div class="ozet" role="button" tabindex="0" aria-expanded="${ac}" data-ozet="${esc(key)}"><i>${esc(ac ? o.tam : o.ozet)}</i></div>`;
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-ozet]'); if (!el) return;
  const k = el.dataset.ozet; if (ozetAcik.has(k)) ozetAcik.delete(k); else ozetAcik.add(k);
  renderList();
});
document.addEventListener('keydown', (e) => { const el = e.target.closest?.('[data-ozet]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); } });
function setView(v) {
  view = v; store.set('view', v);
  document.body.classList.remove('menu');
  render();
  if (v === 'sohbet') setTimeout(() => $('#t').focus(), 0);
}

// ---------- eylemler ----------
// Doner: true (gitti) / false (gitmedi). bildir=false: cagiran kendi uyarisini verir (sonHata'ya bakar)
async function send(text, gorseller = [], { bildir = true } = {}) {
  try { await api('/api/say', { text, gorseller }); return true; } catch (e) {
    console.error(e);
    send.sonHata = Yardim.hataMetni(e);
    if (bildir) toast(`Gönderilemedi: ${send.sonHata}`, true);
    return false;
  }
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
    try { pending.push(await shrink(f)); } catch { toast(`${f.name || 'Görsel'} okunamadı.`, true); }
  }
  renderAttach();
}
function renderAttach() {
  $('#attachRow').innerHTML = pending.map((u, i) => `<div class="att"><img src="${u}" alt=""><button type="button" data-unattach="${i}" aria-label="Kaldır">×</button></div>`).join('');
  $('#attachRow').classList.toggle('show', pending.length > 0);
}
$('#attachBtn').onclick = () => $('#attachInput').click();
// Buyutulmus gorsel: tiklayarak ya da klavyeyle (Enter/Bosluk) acilir, Esc ya da tekrar tiklamayla kapanir
const toggleBig = (img, on) => { const v = on ?? !img.classList.contains('big'); img.classList.toggle('big', v); img.setAttribute('aria-expanded', String(v)); };
$('#msgs').addEventListener('click', (e) => { const img = e.target.closest('.m-imgs img'); if (img) toggleBig(img); });
$('#msgs').addEventListener('keydown', (e) => { const img = e.target.closest?.('.m-imgs img'); if (img && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleBig(img); } });
function closeBigImages() { let any = false; for (const img of $$('.m-imgs img.big')) { toggleBig(img, false); any = true; } return any; }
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
    else if (b.id === 'bornBtn') await guard(b, () => send(window.Dil?.dil === 'en' ? 'What should your name be?' : 'Adın ne olmalı?'));
    else if (b.id === 'hideSetup') { store.set('setupHidden', '1'); renderMessages(); }
    else if (b.dataset.tepki) await guard(b, async () => { await api('/api/mesaj/tepki', { id: Number(b.dataset.mid), tepki: b.dataset.tepki }); toast('Tamam'); await load(); });
    else if (b.dataset.gordum) await guard(b, async () => { await api('/api/ulasma/gordum', { id: Number(b.dataset.gordum) }); await load(); });
    else if (b.dataset.decide) await guard(b, async () => { const r = await api(`/api/action/${b.dataset.decide}`, { karar: b.dataset.k }); toast(String(r.text || 'Tamam').slice(0, 140), r.ok === false); await load(); });
    else if (b.id === 'museBtn') await guard(b, async () => { const r = await api('/api/muse', {}); if (!r.text) toast('Bir şey çıkmadı'); await load(); }, { metin: 'Düşünüyor…' });
    else if (b.id === 'reflectBtn') await guard(b, async () => { const r = await api('/api/reflect', {}); toast(r.used.length ? `Hafızasını düzenledi (${r.used.length} işlem)` : 'Düşündü'); await load(); }, { metin: 'Düşünüyor…' });
    else if (b.dataset.forget) await forgetMemory(b);
    else if (b.dataset.kod) await kodEylem(b);
    else if (b.dataset.duzelt) { const m = S.memories.find((x) => String(x.id) === b.dataset.duzelt); DUZ.id = m?.id ?? null; DUZ.text = m?.text || ''; renderList(); $('.mem-edit')?.focus(); }
    else if (b.dataset.duziptal !== undefined) { DUZ.id = null; renderList(); }
    else if (b.dataset.duzkaydet) await guard(b, async () => {
      const metin = DUZ.text.trim(); if (!metin) { toast('Boş bırakılamaz', true); return; }
      await api(`/api/memory/${b.dataset.duzkaydet}/duzelt`, { metin }); DUZ.id = null; toast('Düzeltildi'); await load();
    });
    else if (b.dataset.mact) await mesajEylem(b);
    else if (b.id === 'sendBtn' && thinking.cevap) await durdur();
  } catch (err) { toastErr(err); }
});
async function mesajEylem(b) {
  const m = S?.messages?.find((x) => String(x.id) === b.dataset.mid);
  if (!m) return;
  if (b.dataset.mact === 'kopya') { toast(await copyText(hideTags(m.text)) ? 'Kopyalandı' : 'Kopyalanamadı', false); return; }
  if (b.dataset.mact === 'ses') { say(m.ses || m.meta?.ses || m.text, true); return; }
  await guard(b, async () => {
    try {
      const r = await api('/api/hatirla', { mesajId: m.id });
      if (r?.ok === false) toast(r.neden || 'Hatırlanamadı', true); else toast('Hafızama yazdım');
    } catch (e) { if (e.status === 404) toast('Bu sürümde "bunu hatırla" yok', true); else throw e; }
  });
}
document.addEventListener('input', (e) => { if (e.target.matches?.('.mem-edit')) DUZ.text = e.target.value; });
async function kodEylem(b) {
  const blok = b.closest('.kod-blok');
  const tam = blok.querySelector('.tam');
  if (b.dataset.kod === 'ac') {
    const ac = tam.hidden;
    tam.hidden = !ac; blok.querySelector('.kisa').hidden = ac;
    b.textContent = ac ? 'Daralt' : 'Tamamını göster'; b.setAttribute('aria-expanded', String(ac));
    return;
  }
  try { await navigator.clipboard.writeText(tam.textContent); toast('Kopyalandı'); } catch { toast('Kopyalanamadı', true); }
}
// Unutma: ne unutulacagi onay penceresinde yazar
async function forgetMemory(b) {
  const id = b.dataset.forget;
  const m = S?.memories?.find((x) => String(x.id) === String(id));
  const node = ZK?.graph?.nodes?.find((n) => String(n.ref) === String(id));
  const ne = Yardim.kisalt(m?.text || node?.metin || '', 140);
  const evet = await confirmDialog({ baslik: 'Bu bilgi unutulsun mu?', govde: `${ne ? `“${ne}”\n` : ''}Hafızadan silinir; geri alınamaz.`, onay: 'Unut', tehlikeli: true });
  if (!evet) return;
  await guard(b, async () => { await api(`/api/memory/${id}/forget`, {}); await load(); if (ZK?.globe) { zihinDetail(null); loadZihin(); } });
}
$('#q').addEventListener('input', renderList);
async function susAyarla(dakika) {
  const r = await api('/api/sus', { dakika });
  toast(dakika === null ? 'Konuşabilir' : r?.bitis ? PanelGor.susBitisMetni(r.bitis) : 'Susuyor');
  await load();
}
$('#sus').onclick = (e) => guard(e.currentTarget, () => susAyarla(susDurum().acik ? null : 0));
// Guncelleme hazir: ustte serit (indirme petin isi; kurulum yalniz sahibi "Kur" deyince)
let GN = null;
function gnSerit(g) {
  GN = Yardim.guncellemeSerit(g, store.get('gnGecilen', ''));
  $('#gnBanner').classList.toggle('show', Boolean(GN));
  // Metin surum numarasini tasir; dil sozlugu tam eslesmeyle cevirdiginden Ingilizcesi burada kurulur
  if (GN) $('#gnBannerText').textContent = window.Dil?.dil === 'en' ? `New version ready${GN.surum ? ` (${GN.surum})` : ''}. Install? Seneschal will close and reopen.` : GN.metin;
}
api('/api/guncelleme').then(gnSerit).catch(() => {});
$('#gnSonra').onclick = () => { if (GN) store.set('gnGecilen', GN.surum); gnSerit(null); };
$('#gnKur').onclick = (e) => guard(e.currentTarget, async () => { await api('/api/guncelleme/kur', {}); $('#gnBannerText').textContent = 'Kuruluyor; Seneschal birazdan yeniden açılır.'; $('#gnKur').hidden = true; $('#gnSonra').hidden = true; });
$('#susOff').onclick = (e) => guard(e.currentTarget, () => susAyarla(null));
function susMenuKapat() { const m = $('#susMenu'); m.hidden = true; $('#susMore').setAttribute('aria-expanded', 'false'); }
$('#susMore').onclick = (e) => {
  e.stopPropagation();
  const m = $('#susMenu');
  if (!m.hidden) { susMenuKapat(); return; }
  const ogeler = [['saat', '1 saat'], ['sabah', 'Yarın sabaha kadar'], ['suresiz', 'Süresiz']];
  m.innerHTML = (susDurum().acik ? '<button type="button" role="menuitem" data-sus="ac">Konuşabilirsin</button>' : '') + ogeler.map(([k, l]) => `<button type="button" role="menuitem" data-sus="${k}">${l}</button>`).join('');
  m.hidden = false; $('#susMore').setAttribute('aria-expanded', 'true');
  m.querySelector('button')?.focus();
};
$('#susMenu').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sus]'); if (!b) return;
  susMenuKapat();
  guard(b, () => susAyarla(b.dataset.sus === 'ac' ? null : PanelGor.susDakika(b.dataset.sus)));
});
document.addEventListener('click', (e) => { if (!e.target.closest('.susrow')) susMenuKapat(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') susMenuKapat(); });
$('#pulse').onclick = (e) => guard(e.currentTarget, async () => { await api('/api/pulse', {}); toast('Etrafa bakıyor…'); });
async function restartChannels() {
  toast('Bağlantılar onarılıyor…');
  try { await api('/api/channels/restart', {}); toast('Bağlantılar yeniden kuruldu'); } catch (err) { toast(`Olmadı: ${Yardim.hataMetni(err)}`, true); }
  try { await load(); } catch { /* sunucu kapali */ }
}
window.restartChannels = restartChannels;
$('#restartChannels').onclick = (e) => guard(e.currentTarget, () => restartChannels());
$('#claimBtn').onclick = (e) => guard(e.currentTarget, async () => {
  const r = await api('/api/telegram/claim', { id: S.telegram.claim?.id });
  toast(r.ok ? 'Telegram bağlandı' : 'Bu arada başka biri yazdı; yeni isteği kontrol et', !r.ok);
  await load();
});
$('#menuBtn').onclick = () => document.body.classList.toggle('menu');
$('#scrim').onclick = () => document.body.classList.remove('menu');
const ta = $('#t');
const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`; };
ta.addEventListener('input', grow);
ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); } });
// Gonderim basarisizsa yazilan metin ve eklenen gorseller yerine geri gelir; surerken ikinci Enter yok sayilir
const submitComposer = Yardim.gonderici({
  oku: () => { const text = ta.value.trim(); return text || pending.length ? { text, imgs: pending } : null; },
  temizle: () => { pending = []; renderAttach(); ta.value = ''; grow(); forceScroll = true; },
  geriYukle: (v) => {
    const yeni = ta.value.trim(); // bu arada yazilan varsa altina eklenir
    ta.value = yeni && v.text ? `${v.text}\n${yeni}` : (v.text || yeni);
    pending = [...v.imgs, ...pending].slice(0, 4);
    grow(); renderAttach(); ta.focus();
  },
  gonder: (v) => send(v.text, v.imgs, { bildir: false }),
  basarisiz: () => toast(`Gönderilemedi, mesajın yerinde duruyor. ${send.sonHata || ''}`.trim(), true),
});
$('#composer').onsubmit = (e) => { e.preventDefault(); submitComposer(); };
// Komut paleti (palet.js): Ctrl+K; gorunum degistirme ve eylemler
const PALET_EYLEM = {
  'sus-1s': () => susAyarla(PanelGor.susDakika('saat')),
  'sus-yarin': () => susAyarla(PanelGor.susDakika('sabah')),
  'dusun': async () => { const r = await api('/api/muse', {}); if (!r.text) toast('Bir şey çıkmadı'); await load(); },
  'etrafa-bak': async () => { await api('/api/pulse', {}); toast('Etrafa bakıyor…'); },
  'yeni-sohbet': () => { setView('sohbet'); $('#ssNew')?.click(); },
  'tarayici': () => window.ypGoster?.(),
};
function paletKur() {
  window.Palet?.kur({
    git: (v) => { if (v === 'ayarlar') openSettings(); else setView(v); },
    eylem: (ad) => { Promise.resolve(PALET_EYLEM[ad]?.()).catch(toastErr); },
  });
}
window.addEventListener('load', () => { paletKur(); if (S) try { window.Bugun?.render(S, { karar: kararVer, sohbeteYaz }); } catch (e) { console.error(e); } });
document.addEventListener('keydown', (e) => {
  if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey) && !e.shiftKey && window.Palet?.ac) { e.preventDefault(); paletKur(); window.Palet.ac(); }
  if (e.key === ',' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openSettings(); }
  if (e.key === 'Escape') { document.body.classList.remove('menu'); closeBigImages(); }
});

// ---------- ayarlar: ekran settings.js'te (openSettings, renderSettings, catchOpinion, settingsOnLook, settingsOnStatus) ----------
let LOOK = null; // gorunum durumu; applyTilsim okur, settings.js yonetir

function applyTheme() {
  const t = store.get('theme', 'auto');
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#060912';
}
$('#openSettings').onclick = () => openSettings();
// Sahibine ozel sayfalar (ozel/*.html, or. Senecharm): kenar cubugunda da acilir
fetch('/api/pet').then((r) => r.json()).then((st) => {
  const kutu = $('#ozelSayfalar');
  if (!kutu || !Array.isArray(st?.ozel)) return;
  kutu.innerHTML = st.ozel.map((o) => `<button class="item" type="button" data-ozel="${esc(o.ad)}"><svg><use href="#i-orb"/></svg><span>${esc(o.baslik)}</span></button>`).join('');
  kutu.querySelectorAll('[data-ozel]').forEach((b) => { b.onclick = () => { location.href = `/${encodeURIComponent(b.dataset.ozel)}?panel=1`; }; });
}).catch(() => {});
$('#statusPill').onclick = () => openSettings('model');
$('#modelFix').onclick = () => openSettings('model');
$('#closeSettings').onclick = () => $('#settings').close();
$('#settings').addEventListener('click', (e) => { if (e.target === $('#settings')) $('#settings').close(); });

// ---------- ses: konusarak yaz, sesli oku (tarayicinin kendi motoru) ----------
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let speak = store.get('speak', '0') === '1';
const spoken = new Set();
const sesByText = new Map(); // SSE 'message' olayindaki ses etiketli metin (state'e gelene kadar)
function setSpeak(v) {
  speak = v; store.set('speak', v ? '1' : '0');
  $('#speakBtn').setAttribute('aria-pressed', String(v));
  if (!v) { window.speechSynthesis?.cancel(); stopEleven(); }
}
// ElevenLabs sesi (sunucu uzerinden; anahtar tarayiciya gelmez). Ayarli degilse ya da olmazsa tarayicinin sesine dusulur.
// Kalici/yogun hatalarda (401/402/404/429) 10 dk kapali kalir ve toast yalniz bir kez cikar; ses ayari kaydedilince ya da
// sesli okuma yeniden acilinca sifirlanir (resetEleven).
let elevenOff = false; // ElevenLabs ayarli degil (409): ayar degisene kadar denenmez
let elevenOffUntil = 0; // zamanli kapali (kalici/yogun hata)
let elevenWarned = false; // hata toast'u bir kez
let autoplayWarned = false; // "tikla" toast'u (tikladikca yeniden hak dogar)
const ELEVEN_BACKOFF = [401, 402, 404, 429];
let elevenQueue = Promise.resolve();
let elevenAudio = null;
let elevenGen = 0;
const elevenBlocked = () => elevenOff || elevenOffUntil > Date.now();
function resetEleven() { elevenOff = false; elevenOffUntil = 0; elevenWarned = false; autoplayWarned = false; }
document.addEventListener('pointerdown', () => { autoplayWarned = false; }, true);
function stopEleven() { elevenGen++; if (elevenAudio) { elevenAudio.pause(); elevenAudio = null; } }
async function playEleven(text, gen = elevenGen) {
  if (gen !== elevenGen) return; // susturuldu
  const r = await Yardim.istek((u, init) => fetch(u, init), '/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify({ text }) });
  const url = URL.createObjectURL(await r.blob());
  if (gen !== elevenGen) { URL.revokeObjectURL(url); return; }
  await new Promise((resolve, reject) => {
    const a = new Audio(url); elevenAudio = a;
    const free = () => { URL.revokeObjectURL(url); if (elevenAudio === a) elevenAudio = null; };
    a.onended = a.onpause = () => { free(); resolve(); };
    a.onerror = () => { free(); reject(new Error('Ses çalınamadı')); };
    // Otomatik oynatma engeli (NotAllowedError) yutulmaz: say() yakalar, kullaniciya bildirir
    a.play().catch((e) => { free(); reject(e); });
  });
}
function voice() {
  const vs = speechSynthesis.getVoices();
  const dil = window.Dil?.dil === 'en' ? /^en/i : /^tr/i;
  return vs.find((v) => dil.test(v.lang) && /natural|online/i.test(v.name)) || vs.find((v) => dil.test(v.lang)) || null;
}
// text: sesli okunacak metin (ses etiketli olabilir: "[whispers] ...")
function say(text, zorla = false) {
  if (!speak && !zorla) return;
  if (!elevenBlocked()) {
    const gen = elevenGen;
    elevenQueue = elevenQueue.then(() => playEleven(text, gen)).catch((e) => {
      if (e.name === 'NotAllowedError') {
        if (!autoplayWarned) { autoplayWarned = true; toast('Sesi açmak için bir kez tıkla'); }
      } else if (e.status === 409) elevenOff = true;
      else {
        if (ELEVEN_BACKOFF.includes(e.status)) elevenOffUntil = Date.now() + 10 * 60e3;
        if (!elevenWarned) { elevenWarned = true; toast(`Ses: ${e.message}`, true); }
      }
      sayLocal(text, zorla);
    });
    return;
  }
  sayLocal(text, zorla);
}
function sayLocal(text, zorla = false) {
  if ((!speak && !zorla) || !('speechSynthesis' in window)) return;
  // Emojiler okunmaz ("dişlerini göstererek gülen yüz" demesin): resim karakterleri, ten tonlari, bayraklar, birlestiriciler
  const plain = String(text).replace(/```[\s\S]*?```/g, ' kod bloğu ').replace(/https?:\/\/\S+/g, 'bağlantı').replace(VOICE_TAG, ' ').replace(/[*_`#>]/g, '')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, '').replace(/\s{2,}/g, ' ');
  const u = new SpeechSynthesisUtterance(plain.slice(0, 600));
  u.lang = (globalThis.Dil?.yerel || 'tr-TR'); const v = voice(); if (v) u.voice = v; u.rate = 1.05;
  speechSynthesis.speak(u);
}
function speakNew(messages, first) {
  for (const m of messages) {
    if (m.role !== 'seneschal' || spoken.has(m.id)) continue;
    spoken.add(m.id);
    if (!first && m.channel !== 'sessiz' && !m.sesli && !m.meta?.sesli && m.meta?.yol !== 'sesli' && !S?.gorunmez?.sesYok) say(m.ses || m.meta?.ses || sesByText.get(m.text) || m.text); // ekranda hep text; sesli okunan etiketli hali
    sesByText.delete(m.text);
  }
}
if ('speechSynthesis' in window) setSpeak(speak); else $('#speakBtn').style.display = 'none';
$('#speakBtn').onclick = () => { setSpeak(!speak); if (speak) resetEleven(); toast(speak ? 'Yanıtları sesli okuyacak' : 'Sesli okuma kapalı'); };
if (!Rec && !Kayit.destek()) $('#micBtn').style.display = 'none';
// Konusarak yaz: ElevenLabs ayarliysa kayit sunucuda yaziya cevrilir (Seneschal penceresinde tarayici ses tanimasi calismaz);
// degilse tarayicinin kendi ses tanimasi. Susunca kendiliginden durur, metin mesaj kutusuna yazilip gonderilir.
let kayitDinle = null;
const micDurum = (on) => { $('#micBtn').classList.toggle('listening', on); $('#micBtn').setAttribute('aria-pressed', String(on)); };
let kayitAciliyor = false; // mikrofon izni beklenirken ikinci tik ikinci kayit acmasin
async function sunucuyaKonus() {
  if (kayitDinle) { kayitDinle.durdur(); return; }
  if (kayitAciliyor) return;
  kayitAciliyor = true;
  try { kayitDinle = await Kayit.dinle(); } catch (e) { kayitDinle = null; kayitAciliyor = false; toast(e?.name === 'NotAllowedError' ? 'Mikrofon izni yok' : e?.name === 'NotFoundError' ? 'Mikrofon bulunamadı' : 'Mikrofon açılamadı', true); return; }
  kayitAciliyor = false;
  micDurum(true);
  window.speechSynthesis?.cancel(); stopEleven(); // soz kesme: konusmaya baslayinca okuma susar
  api('/api/ses/dur', {}).catch(() => {});
  try {
    const r = await kayitDinle.sonuc;
    if (!r.konustu || !r.blob) { toast('Ses duyulmadı'); return; }
    $('#micBtn').classList.add('busy');
    const { text } = await api('/api/ses', { data: await Kayit.base64(r.blob), mime: r.mime });
    if (!text) { toast('Ne dediğini anlayamadım'); return; }
    ta.value = ta.value ? `${ta.value} ${text}` : text; grow();
    $('#composer').requestSubmit();
  } catch (e) { toastErr(e); } finally { kayitDinle = null; micDurum(false); $('#micBtn').classList.remove('busy'); }
}
$('#micBtn').onclick = () => {
  if (kayitDinle || kayitAciliyor || (S?.sesYazi && Kayit.destek())) { sunucuyaKonus(); return; }
  if (!Rec) { toast('Konuşarak yazmak için Ayarlar → Ses → ElevenLabs anahtarı gerekli', true); return; }
  if (rec) { rec.stop(); return; }
  try { rec = new Rec(); } catch { rec = null; toast('Ses tanıma başlatılamadı', true); return; }
  rec.lang = (globalThis.Dil?.yerel || 'tr-TR'); rec.interimResults = true; rec.continuous = false;
  const before = ta.value ? `${ta.value} ` : '';
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
    }
    ta.value = before + finalText + interim; grow();
  };
  rec.onerror = (e) => { const m = Yardim.micHata(e.error); if (m) toast(m, true); };
  rec.onend = () => {
    $('#micBtn').classList.remove('listening'); $('#micBtn').setAttribute('aria-pressed', 'false');
    rec = null;
    if (finalText.trim()) $('#composer').requestSubmit(); // konusma gibi aksin
  };
  try { rec.start(); } catch { rec = null; toast('Ses tanıma başlatılamadı', true); return; }
  $('#micBtn').classList.add('listening'); $('#micBtn').setAttribute('aria-pressed', 'true');
};

// ---------- canli akis ----------
let timer = null;
const soon = () => { clearTimeout(timer); timer = setTimeout(load, 120); };
// Sunucu yeniden baslarsa (yeni kod) sayfa eski arayuzle kalmasin: taslagi saklayip kendini yeniler
let sunucuBasladi = null;
async function surumKontrol() {
  try {
    const h = await fetch('/api/health', { cache: 'no-store' }).then((r) => r.json());
    const bas = Date.now() - (Number(h.uptime) || 0) * 1000;
    if (sunucuBasladi == null) { sunucuBasladi = bas; return; }
    if (Math.abs(bas - sunucuBasladi) > 15000) {
      try { const ta = $('#t'); if (ta?.value) sessionStorage.setItem('seneschal-taslak', ta.value); } catch { /* depolama kapali */ }
      location.reload();
    }
  } catch { /* sunucu henuz hazir degil */ }
}
try { const tk = sessionStorage.getItem('seneschal-taslak'); if (tk && $('#t') && !$('#t').value) { $('#t').value = tk; } sessionStorage.removeItem('seneschal-taslak'); } catch { /* depolama kapali */ }
// Yan pencere (Efe, 2026-12-11: "yan pencereler Claude gibi"): Seneschal kendi tarayicisini kullanirken canli goruntu.
// Tarayici acilinca pencere kendiliginden acilir; sahibi kapatirsa tarayici yeniden acilana kadar yalniz dugme kalir.
// Sekmeler: Seneschal yeni sekme acinca ya da sekme degistirince gorunum onu izler; sahibi bir sekmeye tiklarsa o sekmeyi izler.
const YP = { durum: { acik: false, sekmeler: [] }, kapatti: false, zaman: null, izlenen: null };
function ypSekme() {
  const s = YP.durum.sekmeler || [];
  return s.find((x) => x.id === YP.izlenen) || s.find((x) => x.id === YP.durum.aktif) || s.at(-1) || null;
}
function ypCiz() {
  const d = YP.durum;
  const goster = d.acik && !YP.kapatti;
  const acikMi = !$('#yanPencere').hidden;
  if (goster && !acikMi) { $('#yanPencere').hidden = false; document.body.classList.add('yp-acik'); }
  $('#ypAc').hidden = !(d.acik && YP.kapatti);
  $('#ypDurum').classList.toggle('on', Boolean(d.acik));
  const sec = ypSekme();
  $('#ypSekmeler').innerHTML = (d.sekmeler || []).map((s) => `<button type="button" class="yp-sekme" role="tab" data-id="${s.id}" aria-selected="${s.id === sec?.id}" title="${esc(s.url)}"><span class="ad">${esc(s.baslik || s.url || 'Yeni sekme')}</span><span class="x" data-kapat="${s.id}" aria-label="Sekmeyi kapat">×</span></button>`).join('') || '<span class="yp-sekme" aria-selected="false">Tarayıcı</span>';
  if (document.activeElement !== $('#ypUrl')) $('#ypUrl').value = sec?.url || '';
  $('#ypBos').hidden = Boolean(d.acik || $('#ypGoruntu').getAttribute('src'));
  if (!d.acik) $('#ypBos').textContent = 'Tarayıcı kapalı. Yukarıya bir adres yaz.';
  clearInterval(YP.zaman);
  if (d.acik && !$('#yanPencere').hidden) { ypYenile(); YP.zaman = setInterval(ypYenile, 1000); }
}
$('#ypSekmeler').onclick = async (e) => {
  const x = e.target.closest('[data-kapat]');
  if (x) { e.stopPropagation(); await api('/api/tarayici/sekme-kapat', { sekme: Number(x.dataset.kapat) }).catch(() => {}); return; }
  const b = e.target.closest('.yp-sekme[data-id]');
  if (b) { YP.izlenen = Number(b.dataset.id); ypCiz(); }
};
async function ypYenile() {
  try {
    const sec = ypSekme();
    const r = await fetch(`/api/tarayici/goruntu${sec ? `?sekme=${sec.id}` : ''}`, { cache: 'no-store' });
    if (r.status !== 200) return;
    const url = URL.createObjectURL(await r.blob());
    const img = $('#ypGoruntu');
    const eski = img.getAttribute('src');
    img.src = url;
    $('#ypBos').hidden = true;
    if (eski) URL.revokeObjectURL(eski);
  } catch { /* sunucu kapali */ }
}
function ypGuncelle(d) {
  if (d.acik && !YP.durum.acik) YP.kapatti = false; // tarayici yeniden acildi: pencere yine gorunur
  // Seneschal sekme degistirdi ya da yeni sekme acti: gorunum onu izler
  if (d.aktif !== YP.durum.aktif || !(d.sekmeler || []).some((s) => s.id === YP.izlenen)) YP.izlenen = null;
  if (!d.sekmeler) d.sekmeler = d.acik ? [{ id: d.aktif ?? 0, url: d.url, baslik: d.baslik }] : [];
  YP.durum = d;
  ypCiz();
}
$('#ypKapat').onclick = () => { YP.kapatti = true; $('#yanPencere').hidden = true; document.body.classList.remove('yp-acik'); ypCiz(); };
$('#ypAc').onclick = () => { YP.kapatti = false; ypCiz(); };
// Palet/komut: tarayici kapaliyken de pencere acilir; sahibi adres yazip baslatir
window.ypGoster = () => { YP.kapatti = false; $('#yanPencere').hidden = false; document.body.classList.add('yp-acik'); ypCiz(); if (!YP.durum.acik) $('#ypUrl').focus(); };
// Sayfa yenilenince pencere zorla acilmaz, dugme kalir
fetch('/api/tarayici', { cache: 'no-store' }).then((r) => r.json()).then((d) => { if (d?.acik) { YP.durum = d; YP.kapatti = true; ypCiz(); } }).catch(() => {});

// Sahibi de dokunur (Efe, 2026-12-11): tiklama, yazma, kaydirma, adres, geri, yeni sekme. Izlenen sekmeye gider.
const ypEl = (yol, govde = {}) => api(`/api/tarayici/${yol}`, { sekme: ypSekme()?.id ?? null, ...govde })
  .then((r) => { setTimeout(ypYenile, 150); setTimeout(ypYenile, 700); return r; })
  .catch((e) => { toast(e.message || 'Tarayıcı', true); });
$('#ypGoruntu').addEventListener('click', (e) => {
  const img = e.currentTarget;
  if (!img.naturalWidth) return;
  const k = img.naturalWidth / img.clientWidth;
  $('#ypGovde').focus({ preventScroll: true });
  ypEl('tikla', { x: Math.round(e.offsetX * k), y: Math.round(e.offsetY * k) });
});
$('#ypGovde').addEventListener('wheel', (e) => { if (!YP.durum.acik) return; e.preventDefault(); ypEl('kaydir', { dy: Math.round(e.deltaY * 2) }); }, { passive: false });
// Klavye: yazilabilir karakterler biriktirilip toplu gider; ozel tuslar tek tek
let ypTampon = ''; let ypTamponZ = null;
const ypBosalt = () => { const t = ypTampon; ypTampon = ''; if (t) ypEl('yaz', { metin: t }); };
const YP_TUS = new Set(['Enter', 'Backspace', 'Tab', 'Escape', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
$('#ypGovde').addEventListener('keydown', (e) => {
  if (!YP.durum.acik || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.length === 1) { e.preventDefault(); ypTampon += e.key; clearTimeout(ypTamponZ); ypTamponZ = setTimeout(ypBosalt, 120); return; }
  if (YP_TUS.has(e.key)) { e.preventDefault(); clearTimeout(ypTamponZ); ypBosalt(); ypEl('tus', { tus: e.key }); }
});
$('#ypGovde').addEventListener('paste', (e) => { const t = e.clipboardData?.getData('text'); if (t && YP.durum.acik) { e.preventDefault(); ypEl('yaz', { metin: t }); } });
$('#ypNav').onsubmit = (e) => { e.preventDefault(); const u = $('#ypUrl').value.trim(); if (u) { ypEl('git', { url: u, yeni: Boolean(YP.yeniSekme) }); YP.yeniSekme = false; $('#ypUrl').blur(); } };
$('#ypGeri').onclick = () => ypEl('geri');
$('#ypYenile').onclick = () => ypEl('yenile');
$('#ypYeni').onclick = () => { $('#ypUrl').value = ''; $('#ypUrl').focus(); YP.yeniSekme = true; };
$('#ypUrl').addEventListener('blur', () => { setTimeout(() => { YP.yeniSekme = false; }, 300); });

function stream() {
  const es = new EventSource('/api/stream');
  es.onopen = () => { surumKontrol(); load(); };
  es.onmessage = (e) => {
    let p;
    try { p = JSON.parse(e.data); } catch (err) { console.error('Akış verisi okunamadı', err); return; }
    if (p.type === 'tarayici') { ypGuncelle(p); return; }
    if (p.type === 'thinking') {
      if (p.on) { if (p.mode === 'cevap' && !thinking.cevap) { liveThink = ''; liveSteps = []; openThoughts.delete('live:kapali'); } thinking[p.mode] = true; } else if (p.mode && p.mode !== 'cevap') { thinking[p.mode] = false; } else { thinking.cevap = false; if (!p.mode) thinking = { cevap: false, olay: false, ic: false }; partial = ''; liveThink = ''; liveSteps = []; }
      if (S && view === 'sohbet') renderTyping();
      if (S) renderStatus();
      fx();
      ZK?.globe?.setThinking(thinking.cevap || thinking.olay || thinking.ic);
      return;
    }
    // Zihin kuresi canli: yeni olay disaridan iceri ucar; ani/gundem degisince harita tazelenir
    if (ZK?.globe && (p.type === 'event' || p.type === 'thought' || p.type === 'refresh' || p.type === 'muse')) { if (p.type === 'event') ZK.globe.spawn(); zihinSoon(); }
    if (p.type === 'guncelleme') { gnSerit(p.durum); return; }
    if (p.type === 'gorunmez') { if (S) S.gorunmez = p; return; } // sunum/paylasim: sesli okuma durur
    if (p.type === 'look') { LOOK = p; applyTilsim(p); ZK?.globe?.setColor(p.tilsim); if (typeof settingsOnLook === 'function') settingsOnLook(); return; }
    if (p.type === 'think') { if (thinking.cevap) { liveThink += p.delta; renderLive(); } return; }
    if (p.type === 'step') { if (thinking.cevap) { liveSteps.push(p); renderLive(); } return; }
    if (p.type === 'partial') {
      const el = $('#typing .content');
      if (p.reset) { partial = ''; if (el) el.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; return; }
      partial += p.delta;
      fx();
      if (el) partialCiz();
      return;
    }
    if (p.type === 'status' && S) { S.status = p.status; renderStatus(); if (typeof settingsOnStatus === 'function') settingsOnStatus(); return; }
    if (p.type === 'message' && p.role !== 'sahip' && p.ses) sesByText.set(p.text, p.ses);
    // Baska bir oturuma (ornegin Telegram sohbeti) dusen mesaj ekrandaki sohbete eklenmez; yalniz sohbet listesi tazelenir
    if (p.type === 'message' && p.oturum != null && S && p.oturum !== S.oturum?.id) {
      if (p.role === 'sahip' && typeof markSessionUnread === 'function') markSessionUnread(p.oturum);
      if (typeof renderSessions === 'function') renderSessions();
      return;
    }
    if (p.type === 'message' && p.role === 'sahip' && S) {
      S.messages.push({ role: 'sahip', text: p.text, channel: p.channel, ts: Date.now(), meta: p.ekler?.length ? { ekler: p.ekler } : null });
      forceScroll = true;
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
