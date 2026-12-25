'use strict';
// Beklentiler ve Iliskiler ekranlari. app.js'in yardimcilarini (api, esc, dt, toast, guard, confirmDialog, adSor) kullanir.
(() => {
  const BK = { veri: null };
  const IL = { veri: null, foto: {}, now: 0, q: '', kisi: null, tumu: false, daha: false, surum: 0 };
  const KISI_T = new Set(['kisi', 'ajan', 'sahip']);
  const TUR = { kisi: 'kişi', ajan: 'ajan', isyeri: 'iş yeri', kurum: 'kurum', yer: 'yer', sey: 'şey', sahip: 'sen' };
  const KANAL = { whatsapp: 'WhatsApp', eposta: 'E-posta', telegram: 'Telegram', discord: 'Discord', bildirim: 'Bildirim', telefon: 'Telefon' };
  const DURUM = { bekliyor: 'bekliyor', geldi: 'geldi', gelmedi: 'gelmedi', iptal: 'iptal', soldu: 'düzen bitti' };
  const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

  function kalan(ts, now) {
    const d = ts - now;
    const s = Math.round(Math.abs(d) / 36e5);
    const t = s >= 48 ? `${Math.round(s / 24)} gün` : s >= 1 ? `${s} saat` : 'az';
    return d >= 0 ? `${t} kaldı` : `${t} geçti`;
  }
  const tarif = (b) => [b.kimden && `kimden: ${b.kimden}`, b.kaynak && `kaynak: ${b.kaynak}`, b.anahtar && `kelime: ${b.anahtar}`].filter(Boolean).join(' · ');

  // ---------- beklentiler ----------
  async function renderBeklenti() {
    const page = $('#beklentiPage');
    if (!BK.veri) page.innerHTML = '<div class="empty">Yükleniyor…</div>';
    try { BK.veri = await api('/api/beklentiler'); } catch (e) { toastErr(e); return; }
    const { bekleyen, kapanan, now } = BK.veri;
    $('#n-beklenti').textContent = bekleyen.length || '';
    const soz = bekleyen.filter((b) => !['duzen', 'cevap'].includes(b.tur));
    const cevap = bekleyen.filter((b) => b.tur === 'cevap');
    const duzen = bekleyen.filter((b) => b.tur === 'duzen');
    const satir = (b, acik) => `<div class="row${acik ? '' : ' done'}"><div class="h"><b>${esc(b.ne)}</b><span>${dt(b.son)}</span>${acik ? `<span class="chip gold">${kalan(b.son, now)}</span>` : `<span class="chip t-${esc(b.durum)}">${esc(DURUM[b.durum] || b.durum)}</span>`}</div>
      ${tarif(b) ? `<div class="why">${esc(tarif(b))}</div>` : b.tur === 'cevap' ? '' : '<div class="why">Yalnızca zamanı gelince hatırlar.</div>'}
      ${acik ? `<div class="acts"><button class="btn mini" data-bgeldi="${b.id}">Geldi</button><button class="btn mini" data-biptal="${b.id}" data-bduzen="${b.tur === 'duzen' ? 1 : ''}">${b.tur === 'duzen' ? 'Takip etme' : 'Bekleme'}</button></div>` : ''}</div>`;
    page.innerHTML = `<div class="wards-head"><div><h2>Beklentiler</h2><p>Olması gereken ama henüz olmamış şeyler. Gelince kendiliğinden kapanır; gelmezse fark eder ve ne yapacağına kendisi karar verir.</p></div></div>
      ${soz.length ? `<div class="list-sub">Sözler (biri bir şey göndereceğini, yapacağını söyledi)</div>${soz.map((b) => satir(b, true)).join('')}` : ''}
      ${cevap.length ? `<div class="list-sub">Senden cevap bekliyor</div>${cevap.map((b) => satir(b, true)).join('')}` : ''}
      ${duzen.length ? `<div class="list-sub">Fark ettiği düzenler (geçmişten kendisi öğrendi)</div>${duzen.map((b) => satir(b, true)).join('')}` : ''}
      ${!bekleyen.length ? '<div class="empty">Şu an beklediği bir şey yok. Biri "yarın gönderirim" dediğinde ya da bir şey düzenli gelmeye başladığında burada görünür.</div>' : ''}
      ${kapanan.length ? `<div class="list-sub">Son 30 gün</div>${kapanan.map((b) => satir(b, false)).join('')}` : ''}`;
  }

  // ---------- iliskiler ----------
  // Ortada sahibi, cevresinde halka halka insanlari. Birine basinca bilinenler onun etrafinda acilir; sabit bolme
  // yoktur, ne biliniyorsa o cikar. Model cagrilmaz: her sey kayitli varliklardan cizilir. Yerlesim: iliski-gor.js
  const G = window.IliskiGor;
  const GUN = 864e5;
  const T = (s) => window.Dil?.ceviri?.(s) || s;
  const bul = (id) => (IL.veri || []).find((v) => v.id === id);
  const zayifMi = (v) => v.tur === 'kisi' && !v.baglar.length && !v.kimlikler.length && v.bilgiler.length > 0 && v.bilgiler.every((b) => String(b.kaynak).startsWith('olay'));
  const neyi = (v) => (v.tur === 'sahip' ? '' : G.kim(v, window.Dil?.dil || 'tr') || (KISI_T.has(v.tur) ? '' : T(TUR[v.tur] || v.tur)));
  const adi = (v) => (v.tur === 'sahip' ? T('Sen') : v.ad);
  // Son bir gunde bir sey ogrenildiyse kemer isikli durur
  const yeniMi = (v) => v.bilgiler.some((b) => IL.now - b.ts < GUN);

  function kemer(v) {
    const f = IL.foto[v.id];
    return `<span class="ig-kemer ${v.tur === 'sahip' ? 'rs' : `r${v.id % 8}`}${f ? '' : KISI_T.has(v.tur) ? ' bos' : ''}">${f ? `<img src="${esc(f)}" alt="">` : `<i data-dil-yok>${esc(G.basHarf(adi(v)))}</i>`}</span>`;
  }

  function eslesir(v, q) {
    const n = norm(q);
    return [v.ad, ...v.adlar, ...(v.etiketler || []), ...v.kimlikler.map((k) => k.deger), ...v.bilgiler.map((b) => b.bilgi), ...v.baglar.map((g) => `${g.a_ad} ${g.tur} ${g.b_ad}`)].some((x) => norm(x).includes(n));
  }

  const basHtml = () => `<div class="ig-bas"><h2>İlişkiler</h2><span></span><input id="ilq" type="search" placeholder="Ara…" aria-label="Ara…" value="${esc(IL.q)}"></div>`;

  // Halkalar: cekirdek aile, sonra en son hareket gorenler onde; sigmayanlar ve kisi olmayanlar "Tümü" listesinde
  function halkalarHtml(w, h) {
    const kisiler = IL.veri.filter((v) => (v.tur === 'kisi' || v.tur === 'ajan') && !zayifMi(v)).sort(G.oncelik);
    const sahip = IL.veri.find((v) => v.tur === 'sahip');
    const gr = [[], [], []];
    for (const v of kisiler) gr[G.halka(v)].push(v);
    const y = G.yerlestir(w, h, gr);
    const el = y.r.map(([a, b]) => `<ellipse cx="${y.merkez[0]}" cy="${y.merkez[1]}" rx="${a}" ry="${b}"/>`).join('');
    const dugme = (v, x, yy, ph, s = '') => `<button class="ig-kisi ${s}${yeniMi(v) ? ' yeni' : ''}" data-ilac="${v.id}" style="left:${x.toFixed(1)}px;top:${(yy - ph / 2).toFixed(1)}px;--h:${ph}px">${kemer(v)}<b data-dil-yok>${esc(adi(v))}</b></button>`;
    const kalan = IL.veri.length - (sahip ? 1 : 0) - y.yer.length;
    return `<div class="ig-sahne${y.dar ? ' dar' : ''}"><svg class="ig-halka" width="${w}" height="${h}" aria-hidden="true">${el}</svg>
      ${y.etiketler.map((e) => `<span class="ig-et" style="left:${e.x.toFixed(1)}px;top:${e.y.toFixed(1)}px">${e.ad}</span>`).join('')}
      ${sahip ? dugme(sahip, y.merkez[0], y.merkez[1], y.sh, 'sen') : `<div class="ig-kisi sen" style="left:${y.merkez[0]}px;top:${y.merkez[1] - y.sh / 2}px;--h:${y.sh}px"><span class="ig-kemer rs bos"><i>${esc(G.basHarf(T('Sen')))}</i></span><b>Sen</b></div>`}
      ${y.yer.map((p) => dugme(bul(p.id), p.x, p.y, y.ph)).join('')}
      ${kisiler.length ? '' : '<p class="ig-bos">Henüz kimseyi tanımıyor.</p>'}
      ${kalan > 0 ? `<button class="btn mini ig-tumu" data-iltumu="1"><span>Tümü</span> ${IL.veri.length - (sahip ? 1 : 0)}</button>` : ''}</div>`;
  }

  // Liste: arama ve "Tümü"
  function listeHtml() {
    const l = IL.veri.filter((v) => v.tur !== 'sahip' && (!IL.q || eslesir(v, IL.q))).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const satir = (v) => { const o = neyi(v) || v.bilgiler.at(-1)?.bilgi || ''; return `<button class="ig-satir" data-ilac="${v.id}">${kemer(v)}<span><b data-dil-yok>${esc(v.ad)}</b>${o ? `<small data-dil-yok>${esc(o)}</small>` : ''}</span></button>`; };
    const grup = (baslik, x) => (x.length ? `${baslik ? `<div class="list-sub">${baslik}</div>` : ''}${x.map(satir).join('')}` : '');
    const kisi = l.filter((v) => KISI_T.has(v.tur));
    return `<div class="ig-liste">${IL.q ? '' : '<button class="ig-geri" data-ilgeri="1"><span aria-hidden="true">‹</span> <span>İlişkiler</span></button>'}
      ${grup('', kisi.filter((v) => !zayifMi(v)))}${grup('Yalnız gruplarda görülenler', kisi.filter(zayifMi))}${grup('Kurumlar ve yerler', l.filter((v) => !KISI_T.has(v.tur)))}
      ${l.length ? '' : '<div class="empty">Eşleşen yok.</div>'}</div>`;
  }

  // Kisi: bilinenler cumle cumle (en yeni once). Kisi olmayanlarla bagi da bir cumledir; insanlar altta portre.
  function cumleler(v) {
    const git = (id, ad) => `<a href="#" data-ilac="${id}">${esc(ad)}</a>`;
    const l = v.bilgiler.map((b) => ({ ts: b.ts, html: esc(b.bilgi), kaynak: b.kaynak, tur: 'bilgi', id: b.id }));
    for (const g of v.baglar) {
      const oteki = g.a === v.id ? [g.b, g.b_ad, g.b_tur] : [g.a, g.a_ad, g.a_tur];
      if (KISI_T.has(oteki[2]) && (oteki[2] !== 'sahip' || g.a === v.id)) continue; // portrede ya da adin altinda
      l.push({ ts: g.ts, html: `${git(oteki[0], oteki[1])} · ${esc(g.tur)}${g.notu ? ` (${esc(g.notu)})` : ''}`, kaynak: g.kaynak, tur: 'bag', id: g.id });
    }
    return l.sort((a, b) => b.ts - a.ts || b.id - a.id);
  }
  const cumleHtml = (c) => `<li class="ig-cumle${IL.now - c.ts < GUN ? ' yeni' : ''}"><div><span data-dil-yok>${c.html}</span><small><span>${G.zaman(c.ts, IL.now)}</span>${String(c.kaynak).startsWith('olay') ? ' · <span>kendisi fark etti</span>' : ''}</small></div><button class="x" title="Sil" aria-label="Sil" data-ilsil="${c.tur}" data-id="${c.id}">✕</button></li>`;

  function kisiHtml(v, w) {
    const c = cumleler(v);
    const ust = c.slice(0, 6), kalan = c.slice(6);
    const yan = w >= 820;
    const yakin = new Map();
    for (const g of v.baglar) {
      const [id, tur] = g.a === v.id ? [g.b, g.b_tur] : [g.a, g.a_tur];
      if (KISI_T.has(tur) && tur !== 'sahip' && !yakin.has(id) && bul(id)) yakin.set(id, G.karsi(g, v.id));
    }
    const yk = v.tur === 'sahip' ? [] : [...yakin].slice(0, 6);
    const ul = (x, s) => `<ul class="ig-cumleler ${s}">${x.map(cumleHtml).join('')}</ul>`;
    const kisiBag = v.baglar.filter((g) => KISI_T.has(g.a_tur) && KISI_T.has(g.b_tur));
    const sec = KISI_T.has(v.tur) && v.tur !== 'sahip';
    return `<div class="ig-kisi-sayfa${yan ? ' yan' : ''}"><svg class="ig-ip" aria-hidden="true"></svg>
      <button class="ig-geri" data-ilgeri="1"><span aria-hidden="true">‹</span> <span>İlişkiler</span></button>
      <div class="ig-orta">
        ${yan ? ul(ust.filter((_, i) => i % 2 === 0), 'sol') : ''}
        <div class="ig-yuz${yeniMi(v) ? ' yeni' : ''}"><button class="ig-foto" data-ilfoto="${v.id}" title="Fotoğraf seç" aria-label="Fotoğraf seç">${kemer(v)}</button><h2 data-dil-yok>${esc(adi(v))}</h2><em data-dil-yok>${esc(neyi(v))}</em></div>
        ${yan ? ul(ust.filter((_, i) => i % 2 === 1), 'sag') : ul(ust, 'tek')}
      </div>
      ${c.length ? '' : '<p class="ig-bos">Henüz bir şey bilmiyor.</p>'}
      ${yk.length ? `<div class="ig-yakin">${yk.map(([id, t]) => `<button class="ig-kisi" data-ilac="${id}" style="--h:64px">${kemer(bul(id))}<b data-dil-yok>${esc(bul(id).ad)}</b><em data-dil-yok>${esc(t)}</em></button>`).join('')}</div>` : ''}
      <details class="ig-daha"${IL.daha ? ' open' : ''}><summary>Daha fazla</summary>
        ${kalan.length ? ul(kalan, 'tek') : ''}
        ${v.adlar.length || v.etiketler?.length ? `<p class="why">${esc([...v.adlar, ...(v.etiketler || [])].join(' · '))}</p>` : ''}
        ${kisiBag.length ? `<ul class="il-list">${kisiBag.map((g) => `<li>${esc(g.a_ad)} → ${esc(g.tur)} → ${esc(g.b_ad)}<button class="x" title="Bu bağı sil" aria-label="Sil" data-ilsil="bag" data-id="${g.id}">✕</button></li>`).join('')}</ul>` : ''}
        ${v.kimlikler.length ? `<ul class="il-list">${v.kimlikler.map((k) => `<li>${esc(KANAL[k.kanal] || k.kanal)}: ${esc(k.deger)}<button class="x" title="Bu kimlik bu kişi değil" aria-label="Sil" data-ilsil="kimlik" data-id="${v.id}" data-deger="${esc(k.deger)}">✕</button></li>`).join('')}</ul>` : ''}
        <div class="acts">${sec ? `<select id="ilHalka" aria-label="Halkası" data-id="${v.id}"><option value="">Halkası: kendisi seçsin</option>${G.HALKALAR.map((a, i) => `<option value="${i}"${v.halka === i ? ' selected' : ''}>${esc(T(a))}</option>`).join('')}</select>` : ''}
          ${IL.foto[v.id] ? `<button class="btn mini" data-ilfotosil="${v.id}">Fotoğrafı kaldır</button>` : ''}
          <button class="btn mini" data-ilbirles="${v.id}">Başka biriyle aynı…</button>
          ${v.tur === 'sahip' ? '' : `<button class="btn mini danger" data-ilsil="varlik" data-id="${v.id}">Sil</button>`}</div>
      </details>
      <form class="ig-soyle" data-id="${v.id}"><input id="ilSoyle" maxlength="160" autocomplete="off" placeholder="Bildiğin bir şey ekle…" aria-label="Bildiğin bir şey ekle…"><button class="btn mini primary">Ekle</button></form>
    </div>`;
  }

  // Genis ekranda portreden cumlelere ince ipler
  function ipler() {
    const s = $('.ig-kisi-sayfa.yan'); if (!s) return;
    const svg = s.querySelector('.ig-ip'), k = s.getBoundingClientRect(), p = s.querySelector('.ig-foto').getBoundingClientRect();
    svg.setAttribute('width', s.scrollWidth); svg.setAttribute('height', s.scrollHeight);
    svg.innerHTML = [...s.querySelectorAll('.ig-orta > .ig-cumleler .ig-cumle')].map((c) => {
      const r = c.getBoundingClientRect(), sol = r.right < p.left;
      const x = (sol ? r.right + 12 : r.left - 12) - k.left, y = r.top + 13 - k.top;
      const px = (sol ? p.left - 6 : p.right + 6) - k.left, py = Math.min(p.bottom - 14, Math.max(p.top + p.height * 0.35, r.top + 13)) - k.top;
      const m = (x + px) / 2;
      return `<g class="${c.classList.contains('yeni') ? 'yeni' : ''}"><path d="M${px} ${py}C${m} ${py} ${m} ${y} ${x} ${y}"/><circle cx="${x}" cy="${y}" r="3.5"/></g>`;
    }).join('');
  }

  function ciz(zorla = false) {
    const page = $('#iliskiPage');
    if (!IL.veri || !page.clientWidth) return;
    const v = IL.kisi ? bul(IL.kisi) : null;
    if (IL.kisi && !v) IL.kisi = null;
    const mod = v ? `k${v.id}` : IL.q || IL.tumu ? 'liste' : 'halka';
    // Ayni sey yeniden cizilmez: arka plandaki her yenilemede ekran titremesin, yazilan silinmesin
    const imza = `${mod}|${page.clientWidth}x${mod === 'halka' ? page.clientHeight : ''}|${IL.q}|${IL.surum}`;
    if (!zorla && imza === IL.imza) return;
    const odak = document.activeElement?.id;
    const yarim = IL.mod === mod ? $('#ilSoyle')?.value : '';
    const kay = IL.mod === mod ? page.scrollTop : 0;
    page.classList.toggle('gir', IL.mod !== mod);
    IL.imza = imza; IL.mod = mod;
    if (v) page.innerHTML = kisiHtml(v, page.clientWidth);
    else {
      page.innerHTML = basHtml() + (mod === 'liste' ? listeHtml() : '');
      if (mod === 'halka') page.insertAdjacentHTML('beforeend', halkalarHtml(page.clientWidth, Math.max(400, page.clientHeight - $('.ig-bas').offsetHeight)));
    }
    page.scrollTop = kay;
    if (yarim) $('#ilSoyle').value = yarim;
    if (odak === 'ilq' || odak === 'ilSoyle') { const i = $(`#${odak}`); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    ipler();
  }

  async function renderIliski({ yukle = true } = {}) {
    if (yukle || !IL.veri) {
      if (!IL.veri) $('#iliskiPage').innerHTML = '<div class="empty">Yükleniyor…</div>';
      try {
        const r = await api('/api/iliskiler');
        const ham = JSON.stringify([r.varliklar, r.foto]);
        if (ham !== IL.ham) { IL.ham = ham; IL.surum++; }
        IL.veri = r.varliklar; IL.foto = r.foto || {}; IL.now = r.now || Date.now();
      } catch (e) { toastErr(e); return; }
    }
    $('#n-iliski').textContent = IL.veri.filter((v) => (v.tur === 'kisi' || v.tur === 'ajan') && !zayifMi(v)).length || '';
    ciz();
  }
  function ac(id) { IL.kisi = id; IL.daha = false; ciz(); $('#iliskiPage').scrollTop = 0; $('#iliskiPage .ig-geri')?.focus({ preventScroll: true }); }
  function geri() { const id = IL.kisi; if (IL.kisi) IL.kisi = null; else IL.tumu = false; ciz(); if (id) $(`#iliskiPage [data-ilac="${id}"]`)?.focus({ preventScroll: true }); }

  // Portre kemerin oranina kirpilir ve kucultulur; tarayicida yapilir, disari bir sey gitmez
  async function portre(file) {
    const b = await createImageBitmap(file);
    const o = 20 / 27, kw = Math.min(b.width, b.height * o), kh = kw / o;
    const c = document.createElement('canvas'); c.width = 320; c.height = 432;
    c.getContext('2d').drawImage(b, (b.width - kw) / 2, (b.height - kh) * 0.3, kw, kh, 0, 0, 320, 432);
    return c.toDataURL('image/jpeg', 0.85);
  }
  function fotoSec(id) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/webp';
    i.onchange = async () => {
      if (!i.files[0]) return;
      let veri; try { veri = await portre(i.files[0]); } catch { toast('Görsel okunamadı.', true); return; }
      try { await api('/api/iliski/foto', { id, veri }); await renderIliski(); } catch (e) { toastErr(e); }
    };
    i.click();
  }

  let boyut = null;
  new ResizeObserver(() => { clearTimeout(boyut); boyut = setTimeout(() => { if (document.body.dataset.view === 'iliski') ciz(); }, 80); }).observe($('#iliskiPage'));
  document.addEventListener('input', (e) => { if (e.target.id === 'ilq') { IL.q = e.target.value; ciz(); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'ilHalka') guard(e.target, async () => { const d = e.target.value; await api('/api/iliski/halka', { id: Number(e.target.dataset.id), halka: d === '' ? null : Number(d) }); await renderIliski(); }); });
  document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('ig-daha')) { IL.daha = e.target.open; ipler(); } }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.dataset.view === 'iliski' && !document.querySelector('dialog[open]') && (IL.kisi || IL.tumu)) geri(); });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('.ig-soyle'); if (!f) return;
    e.preventDefault();
    const i = $('#ilSoyle'), bilgi = i.value.trim();
    if (bilgi) guard(f.querySelector('button'), async () => { await api('/api/iliski/bilgi', { id: Number(f.dataset.id), bilgi }); i.value = ''; await renderIliski(); });
  });
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-bgeldi],[data-biptal],[data-ilac],[data-ilgeri],[data-iltumu],[data-ilfoto],[data-ilfotosil],[data-ilsil],[data-ilbirles]');
    if (!t) return;
    if (t.dataset.bgeldi) return guard(t, async () => { await api('/api/beklenti/durum', { id: Number(t.dataset.bgeldi), durum: 'geldi' }); toast('Geldi olarak işaretlendi'); await renderBeklenti(); });
    if (t.dataset.biptal) {
      if (t.dataset.bduzen && !(await confirmDialog({ baslik: 'Bu düzeni takip etmesin mi?', govde: 'Bir daha bu düzeni öğrenmeye çalışmaz.', onay: 'Takip etme' }))) return;
      return guard(t, async () => { await api('/api/beklenti/durum', { id: Number(t.dataset.biptal), durum: 'iptal' }); toast('Artık beklemiyor'); await renderBeklenti(); });
    }
    if (t.dataset.ilac) { e.preventDefault(); return ac(Number(t.dataset.ilac)); }
    if (t.dataset.ilgeri) return geri();
    if (t.dataset.iltumu) { IL.tumu = true; return ciz(); }
    if (t.dataset.ilfoto) return fotoSec(Number(t.dataset.ilfoto));
    if (t.dataset.ilfotosil) return guard(t, async () => { await api('/api/iliski/foto', { id: Number(t.dataset.ilfotosil), veri: null }); await renderIliski(); });
    if (t.dataset.ilsil) {
      const tur = t.dataset.ilsil;
      if (tur === 'varlik' && !(await confirmDialog({ baslik: 'Bu kaydı sil?', govde: 'Bütün bilgileri, kimlikleri ve bağlarıyla birlikte silinir.', onay: 'Sil', tehlikeli: true }))) return;
      return guard(t, async () => { await api('/api/iliski/sil', { tur, id: Number(t.dataset.id), deger: t.dataset.deger }); toast('Silindi'); await renderIliski(); });
    }
    if (t.dataset.ilbirles) {
      const id = Number(t.dataset.ilbirles);
      const diger = (IL.veri || []).filter((v) => v.id !== id);
      const ad = await adSor({ baslik: 'Hangisiyle aynı kişi?', govde: 'Adını yaz; ikisi tek kayıtta birleşir (adları, kimlikleri, bilgileri ve bağları).', etiket: 'Ad', ipucu: diger.slice(0, 3).map((v) => v.ad).join(', ') });
      if (!ad) return;
      const n = norm(ad);
      const aday = diger.filter((v) => norm(v.ad) === n || v.adlar.some((x) => norm(x) === n));
      const hedef = aday.length === 1 ? aday[0] : diger.filter((v) => norm(v.ad).includes(n)).length === 1 ? diger.find((v) => norm(v.ad).includes(n)) : null;
      if (!hedef) { toast(aday.length > 1 ? 'Birden fazla kayıt eşleşti; tam adını yaz.' : 'Böyle bir kayıt yok.', true); return; }
      return guard(t, async () => { await api('/api/iliski/birlestir', { kalan: id, katilan: hedef.id }); toast(`${hedef.ad} bu kayda katıldı`); await renderIliski(); });
    }
  });

  window.renderBeklenti = renderBeklenti;
  window.renderIliski = renderIliski;
})();
