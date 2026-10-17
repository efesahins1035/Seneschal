// Petin yuzu: ana surecten (main.js) gelen canli olaylari durum ve balona cevirir.
// Gizlilik: varsayilan balonlar geneldir ("bir e-postaya baktim"); ayrintili mod acikken modelin kendi notu gorunur.
const pet = document.getElementById('pet');
const bubble = document.getElementById('bubble');
const textEl = document.getElementById('text');
const api = window.petApi;

let detailed = false;
let sleepy = false; // gece ya da "sus"
let connected = false;
let thinking = false;
let walking = false;
let hideTimer = null;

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
};

function render() {
  const mode = !connected ? 'off' : thinking ? 'think' : sleepy ? 'sleep' : walking ? 'walk' : 'idle';
  pet.className = `pet ${mode}${pet.classList.contains('left') ? ' left' : ''}`;
}

function say(text, { ms = 6000, urgent = false, dots = false, muse = false } = {}) {
  clearTimeout(hideTimer);
  if (dots) textEl.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  else textEl.textContent = text;
  bubble.classList.toggle('urgent', urgent);
  bubble.classList.toggle('muse', muse);
  bubble.classList.add('show');
  if (ms) hideTimer = setTimeout(() => bubble.classList.remove('show'), ms);
}
const hush = () => { clearTimeout(hideTimer); bubble.classList.remove('show'); };

function talk() {
  pet.classList.add('talk');
  setTimeout(() => pet.classList.remove('talk'), 1000);
}

const clip = (s, n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const firstSentence = (s) => String(s || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s/)[0];

api.onEvent((p) => {
  switch (p.type) {
    case 'conn':
      connected = p.ok;
      if (!p.ok) say('Seneschal\'a ulaşamıyorum…', { ms: 4000 });
      break;
    case 'settings':
      detailed = p.detailed;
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
      const did = used.map((n) => TOOL[n]).filter(Boolean);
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
      say(clip(p.text, 180), { ms: 11000, muse: true });
      break;
    case 'message':
      if (p.role !== 'seneschal') break;
      if (p.urgency === 'cevap') { say(detailed ? clip(firstSentence(p.text)) : 'Cevap yazdım.', { ms: 5000 }); talk(); }
      else if (p.urgency !== 'sessiz') { say(detailed ? clip(firstSentence(p.text)) : 'Sana bir şey söyledim.', { ms: 9000, urgent: p.urgency === 'acil' }); talk(); }
      break;
    case 'state':
      if (p.sus) say('Susuyorum.', { ms: 3000 });
      break;
    case 'peek':
      say(p.text, { ms: 5000 });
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
