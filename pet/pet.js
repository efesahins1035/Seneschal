// Petin yuzu: ana surecten (main.js) gelen canli olaylari durum ve balona cevirir.
// Gizlilik: varsayilan balonlar geneldir ("bir e-postaya baktim"); ayrintili mod acikken modelin kendi notu gorunur.
const pet = document.getElementById('pet');
const bubble = document.getElementById('bubble');
const textEl = document.getElementById('text');
const api = window.petApi;

let senecharmAcik = false; // ozel tam ekran arayuz acik mi (akistan 'senecharm')
let detailed = false;
let sleepy = false; // gece ya da "sus"
let connected = false;
let thinking = false;
let walking = false;
let hideTimer = null;
let listening = false; // mikrofon acik (Ctrl+Alt+Space)
let uyaniyor = false; // uyanma: cumle adla basliyor gibi, dogrulaniyor

// Olay kaynagina gore genel ifade (balonda ozel icerik olmasin)
const SOURCE = {
  dosya: 'Yeni bir dosyaya bakıyorum.',
  gorunum: 'Üstüme bir bakayım…',
  eposta: 'Bir e-posta geldi, bakıyorum.',
  telefon: 'Bir bildirim geldi.',
  whatsapp: 'Bir WhatsApp mesajı geldi.',
  saat: 'Etrafa bir göz atıyorum.',
  kendim: 'Kendime bıraktığım nota bakıyorum.',
  ritim: 'Gündemime bir bakayım.',
  // ic sesi kendi balonuyla gelir ('muse')
  web: null, telegram: null, // sahibin kendi mesaji: zaten biliyor
};
const TOOL = {
  dosyala: 'Bir dosyayı yerine koydum.',
  hatirla: 'Bir şeyi hafızama yazdım.',
  kendime_not: 'Sonra bakmak için not aldım.',
  gundem_ekle: 'Gündemime ekledim.',
  gundem_guncelle: 'Gündemimi güncelledim.',
  sahibine_soyle: 'Sana bir şey söyledim.',
  baskasina_mesaj: 'Birine yazmayı düşündüm; sana sordum.',
  eposta_gonder: 'Bir e-posta taslağı düşündüm; sana sordum.',
  komut_calistir: 'Bilgisayarda bir şeye baktım.',
  web_ara: 'İnternette bir şeye baktım.',
  sayfa_oku: 'Bir sayfa okudum.',
  ekrana_bak: 'Ekranına baktım.',
};

function render() {
  const mode = listening || uyaniyor ? 'listen' : !connected ? 'off' : thinking ? 'think' : sleepy ? 'sleep' : walking ? 'walk' : 'idle';
  pet.className = `pet ${mode}${['left', 'speaking', 'kulak'].filter((c) => pet.classList.contains(c)).map((c) => ` ${c}`).join('')}`;
}

// Ic ses okunurken siradan balonlar ("dosyaya bakiyorum", dusunme noktalari) onu ezmez; sadece gercek mesaj (force)
let museUntil = 0;
let typer = null;
const reading = () => Date.now() < museUntil;
function say(text, { ms = 6000, urgent = false, dots = false, force = false } = {}) {
  if (reading() && !force) return;
  museUntil = 0;
  clearTimeout(hideTimer);
  clearInterval(typer);
  if (dots) textEl.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  else textEl.textContent = PetDil.cevir(text);
  bubble.classList.toggle('urgent', urgent);
  bubble.classList.remove('muse', 'typing');
  bubble.classList.add('show');
  if (ms) hideTimer = setTimeout(() => bubble.classList.remove('show'), ms);
}
const hush = () => { if (reading()) return; clearTimeout(hideTimer); bubble.classList.remove('show'); };

// Aklindan gecen: dusunce bulutu; harf harf yazilir (en fazla ~5 sn), tamami okunur, 30 sn kalir.
// Fare ustundeyken kaybolmaz.
const MUSE_MS = 30000;
let museHide = () => {};
function muse(text) {
  clearTimeout(hideTimer);
  clearInterval(typer);
  museUntil = Date.now() + MUSE_MS + 6000;
  bubble.classList.remove('urgent');
  bubble.classList.add('muse', 'show', 'typing');
  textEl.textContent = '';
  const all = String(text || '');
  const step = Math.max(1, Math.ceil(all.length / 170)); // uzun dusunce de ~5 sn'de biter
  let i = 0;
  museHide = (ms = MUSE_MS) => { clearTimeout(hideTimer); hideTimer = setTimeout(() => { museUntil = 0; bubble.classList.remove('show'); }, ms); };
  typer = setInterval(() => {
    i = Math.min(all.length, i + step);
    textEl.textContent = all.slice(0, i);
    textEl.scrollTop = textEl.scrollHeight;
    if (i >= all.length) {
      clearInterval(typer);
      bubble.classList.remove('typing');
      museUntil = Date.now() + MUSE_MS;
      museHide();
    }
  }, 28);
}
// Acil balon: tiklamak "gordum" (ulasma zinciri durur) ve balon kapanir
bubble.addEventListener('click', () => {
  if (!bubble.classList.contains('urgent')) return;
  api.gordum?.();
  bubble.classList.remove('urgent', 'show');
});
bubble.addEventListener('mouseenter', () => { if (bubble.classList.contains('muse')) { clearTimeout(hideTimer); museUntil = Date.now() + 3600e3; } });
bubble.addEventListener('mouseleave', () => { if (bubble.classList.contains('muse') && !bubble.classList.contains('typing')) { museUntil = Date.now() + 8000; museHide(8000); } });

function talk() {
  pet.classList.add('talk');
  setTimeout(() => pet.classList.remove('talk'), 1000);
}

const clip = (s, n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const firstSentence = (s) => String(s || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s/)[0];

// ---------- Seneschal'in sesi: sunucu hazir WAV'i yollar, pet calar (PowerShell acilisi yok, ~500 ms kazanc) ----------
// Adini duyunca kisa, yumusak iki nota (Efe, 2026-12-11: "duydugunu bir sekilde belli etmesi lazim"). Pet ekranda
// gorunmese de duyulur; ses dosyasi yok, tarayicinin kendi sesiyle uretilir.
let cingilCtx = null;
function cingil() {
  try {
    cingilCtx ||= new AudioContext();
    const t = cingilCtx.currentTime;
    [[660, 0], [990, 0.09]].forEach(([hz, d]) => {
      const o = cingilCtx.createOscillator(); const g = cingilCtx.createGain();
      o.type = 'sine'; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.12, t + d + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18);
      o.connect(g).connect(cingilCtx.destination); o.start(t + d); o.stop(t + d + 0.2);
    });
  } catch { /* ses cihazi yok */ }
}

let calan = null;
function sesDur() {
  if (!calan) return;
  const { a, url } = calan;
  calan = null;
  a.onended = a.onerror = null;
  a.pause();
  URL.revokeObjectURL(url);
}
function sesCal({ id, wav }) {
  sesDur();
  try {
    const ikili = atob(wav);
    const b = new Uint8Array(ikili.length);
    for (let i = 0; i < ikili.length; i++) b[i] = ikili.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
    const a = new Audio(url);
    calan = { a, url };
    const bit = (durum) => { if (calan?.a === a) { calan = null; URL.revokeObjectURL(url); } api.sesCal?.(id, durum); };
    a.onended = () => bit('bitti');
    a.onerror = () => bit('hata');
    a.play().then(() => api.sesCal?.(id, 'basladi')).catch(() => bit('hata'));
  } catch { api.sesCal?.(id, 'hata'); }
}

// ---------- konusma: Ctrl+Alt+Space (ya da menuden "Konuş") ----------
// Basinca dinler, susunca kendiliginden durur (tekrar basmak da durdurur). Kayit yaziya cevrilip Seneschal'a
// sesli soylenmis mesaj olarak gider; cevap hoparlorden gelir. Mikrofon yalniz bu sure acik ve pet bunu gosterir.
let kayit = null;
// devam: Seneschal sesli bir soru sordu, okuma bitti; tusa basmadan kisa bir sure cevap beklenir.
// Konusulmazsa sessizce kapanir (balon yok).
async function konus({ devam = false } = {}) {
  if (kayit) { if (!devam) kayit.durdur(); return; }
  if (!window.Kayit?.destek()) { say('Bu bilgisayarda mikrofonu açamıyorum.', { ms: 4000, force: true }); return; }
  try {
    kayit = await Kayit.dinle({ ...(devam ? { ilkBekleMs: 5000 } : {}), onSeviye: (r) => pet.style.setProperty('--seviye', Math.min(1, r * 12).toFixed(2)) });
  } catch (e) {
    kayit = null;
    if (devam) return;
    say(e?.name === 'NotAllowedError' ? 'Mikrofon izni yok.' : 'Mikrofonu açamadım.', { ms: 4000, force: true });
    return;
  }
  listening = true;
  api.sesBasladi?.();
  say(devam ? 'Seni dinliyorum…' : 'Dinliyorum…', { ms: 0, force: true });
  render();
  try {
    const r = await kayit.sonuc;
    listening = false;
    pet.style.removeProperty('--seviye');
    render();
    if (!r.konustu || !r.blob) { if (devam) hush(); else say('Bir şey duymadım.', { ms: 2500, force: true }); return; }
    say('', { dots: true, ms: 0, force: true });
    const out = await api.ses(await Kayit.base64(r.blob), r.mime);
    if (out?.error) say(out.error, { ms: 7000, force: true });
    else if (!out?.text) say('Ne dediğini anlayamadım.', { ms: 3500, force: true });
    else say(detailed ? clip(`“${out.text}”`) : 'Duydum.', { ms: 3000, force: true });
  } catch {
    say('Kayıt yarıda kaldı.', { ms: 3500, force: true });
  } finally {
    kayit = null;
    listening = false;
    pet.style.removeProperty('--seviye');
    api.sesBitti?.();
    render();
  }
}

api.onEvent((p) => {
  switch (p.type) {
    case 'dinle':
      konus();
      break;
    case 'konusma':
      // Hoparlorden konusurken agzi yok ama kor nabiz gibi atar
      pet.classList.toggle('speaking', Boolean(p.on));
      return;
    case 'kulak':
      // Uyanma acik: mikrofon adini dinliyor (gorunur isaret, SES.md)
      pet.classList.toggle('kulak', Boolean(p.on));
      return;
    case 'uyaniyor':
      uyaniyor = Boolean(p.on);
      if (uyaniyor) say('', { dots: true, ms: 0, force: true });
      else if (textEl.querySelector('.dots')) hush();
      break;
    case 'zil':
      // Ad dogrulandi (ya da yalniz ad dendi): aday aninda degil, yanlis adayda zil calmasin
      cingil();
      return;
    case 'ses-cal':
      sesCal(p);
      return;
    case 'ses-dur':
      sesDur();
      return;
    case 'senecharm':
      // Tam ekran ozel arayuz acikken sesli devam onda: pet ayni anda ikinci mikrofon acmasin
      senecharmAcik = Boolean(p.acik);
      return;
    case 'dinle-devam':
      if (!senecharmAcik) konus({ devam: true });
      break;
    case 'conn':
      connected = p.ok;
      if (!p.ok) pet.classList.remove('speaking');
      if (!p.ok) say('Seneschal\'a ulaşamıyorum…', { ms: 4000 });
      break;
    case 'settings':
      detailed = p.detailed;
      if (p.dil) { PetDil.dil = p.dil; pet.title = PetDil.cevir('Seneschal — sürükle; sağ tık: menü'); }
      break;
    case 'sleepy':
      sleepy = p.on;
      break;
    case 'walk':
      walking = p.on;
      if (p.dir) pet.classList.toggle('left', p.dir < 0);
      break;
    case 'thinking':
      thinking = p.on;
      if (p.on) say('', { dots: true, ms: 0 });
      else if (textEl.querySelector('.dots')) hush();
      break;
    case 'event': {
      const e = p.event || {};
      if (e.kind === 'sahip_mesaji') break;
      const generic = SOURCE[e.source] ?? 'Bir şey oldu, bakıyorum.';
      if (generic) say(detailed ? clip(e.text) : generic, { ms: 4000 });
      break;
    }
    case 'thought': {
      const used = (p.used || []).map((u) => u.name);
      const did = used.map((n) => TOOL[n]).filter(Boolean).map(PetDil.cevir);
      const line = detailed ? clip(firstSentence(p.text)) : did[0] || 'Bir şey yapmama gerek yok.';
      say(line, { ms: 7000 });
      talk();
      break;
    }
    case 'look':
      // Gunun kiyafeti: cizim sunucudan (src/look/wardrobe.js), animasyon siniflari ayni
      if (p.svg) pet.querySelector('svg').innerHTML = p.svg;
      break;
    case 'muse':
      // Ic sesi: zaten sahibine donuk bir dusunce; balonda ince, dusunce bulutu gibi
      muse(p.text);
      break;
    case 'message':
      if (p.role !== 'seneschal') break;
      if (p.urgency === 'cevap') { say(detailed ? clip(firstSentence(p.text)) : p.sesli ? 'Söylüyorum.' : 'Cevap yazdım.', { ms: 5000, force: true }); talk(); }
      else if (p.urgency !== 'sessiz') { say(detailed ? clip(firstSentence(p.text)) : 'Sana bir şey söyledim.', { ms: 9000, urgent: p.urgency === 'acil', force: true }); talk(); }
      break;
    case 'state':
      if (p.sus) say('Susuyorum.', { ms: 3000 });
      break;
    case 'peek':
      say(p.text, { ms: p.force ? 7000 : 5000, force: Boolean(p.force) });
      break;
  }
  render();
});

// Surukleme: pencereyi ana surec tasir
pet.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  pet.setPointerCapture(e.pointerId);
  api.drag('start', e.screenX, e.screenY);
});
pet.addEventListener('pointermove', (e) => { if (pet.hasPointerCapture(e.pointerId)) api.drag('move', e.screenX, e.screenY); });
pet.addEventListener('pointerup', (e) => { if (pet.hasPointerCapture(e.pointerId)) { pet.releasePointerCapture(e.pointerId); api.drag('end', e.screenX, e.screenY); } });
pet.addEventListener('contextmenu', (e) => { e.preventDefault(); api.menu(); });
pet.addEventListener('dblclick', () => api.open());

// Seffaf alanlar tiklamayi alttaki pencereye gecirir; sadece figur ve balon tiklanir
let interactive = false;
document.addEventListener('mousemove', (e) => {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const on = Boolean(el && (pet.contains(el) || (bubble.classList.contains('show') && bubble.contains(el))));
  if (on !== interactive) { interactive = on; api.interactive(on); }
});
document.addEventListener('mouseleave', () => { if (interactive) { interactive = false; api.interactive(false); } });

render();
