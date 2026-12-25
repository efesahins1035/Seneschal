// "Bugun" seridi + karar karti. Bagimsiz: yalniz window.Bugun koyar. Veri state.bugun'dan gelir (yoksa hicbir sey cizmez).
(function () {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KATLA = 'sen.bugun.katlandi';
  const ERTE = 'sen.bugun.ertelendi';
  let cb = {};

  function oku(k, yedek) { try { const v = window.localStorage && window.localStorage.getItem(k); return v ? JSON.parse(v) : yedek; } catch { return yedek; } }
  function yaz(k, v) { try { if (window.localStorage) window.localStorage.setItem(k, JSON.stringify(v)); } catch { /* depo yok */ } }
  const katlandi = () => oku(KATLA, false) === true;
  const ertelendiMi = (id) => !!(oku(ERTE, {}) || {})[String(id)];
  function erteleIsaretle(id, acik) {
    const m = oku(ERTE, {}) || {};
    if (acik) m[String(id)] = Date.now(); else delete m[String(id)];
    const ks = Object.keys(m);
    if (ks.length > 50) ks.sort((a, b) => m[a] - m[b]).slice(0, ks.length - 50).forEach((k) => delete m[k]);
    yaz(ERTE, m);
  }

  // Dogru Turkce cumle: "Sen yokken 2 şey gördüm, 1 kararın bekliyor." Bos hal: ''.
  function ozet(gorulen, karar, niyet) {
    const g = Math.max(0, Number(gorulen) || 0), k = Math.max(0, Number(karar) || 0), n = Math.max(0, Number(niyet) || 0);
    if (g && k) return `Sen yokken ${g} şey gördüm, ${k} kararın bekliyor.`;
    if (g) return `Sen yokken ${g} şey gördüm.`;
    if (k) return `${k} kararın bekliyor.`;
    if (n) return n === 1 ? 'Sıradaki bir niyetim var.' : `Sıradaki ${n} niyetim var.`;
    return '';
  }

  function saat(ms) {
    const t = Number(ms); if (!t) return '';
    const d = new Date(t);
    const bugun = new Date();
    const saatli = d.getHours() !== 23 || d.getMinutes() !== 59 || d.getSeconds() !== 59; // 23:59:59 = saati soylenmemis is
    const hm = saatli ? d.toLocaleTimeString((globalThis.Dil?.yerel || 'tr-TR'), { hour: '2-digit', minute: '2-digit' }) : '';
    if (d.toDateString() === bugun.toDateString()) return hm || 'bugün';
    const yarin = new Date(bugun.getTime() + 864e5);
    if (d.toDateString() === yarin.toDateString()) return `yarın ${hm}`.trim();
    return `${d.toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { day: 'numeric', month: 'short' })} ${hm}`.trim();
  }

  function geri(v) {
    if (v === true) return { sinif: 'evet', metin: 'Evet' };
    if (v === false) return { sinif: 'hayir', metin: 'Hayır' };
    return { sinif: 'belirsiz', metin: 'Belirsiz' };
  }

  // Ham yol -> insan adi: $env:USERPROFILE\Downloads -> Indirilenler (tam yol title'da kalir)
  const YOLLAR = [[/downloads|indirilenler/i, 'İndirilenler'], [/desktop|masa(ü|u)st(ü|u)/i, 'Masaüstü'], [/documents|belgeler/i, 'Belgeler'], [/pictures|resimler/i, 'Resimler'], [/music|müzik/i, 'Müzik'], [/videos|videolar/i, 'Videolar']];
  function insanYol(h) {
    const t = String(h || '');
    if (!/[\\/]|\$env:|%[a-z]+%/i.test(t)) return t;
    const parca = t.replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean);
    const ev = /^(\$env:USERPROFILE|%USERPROFILE%|~|C:\\Users\\[^\\]+)/i.test(t);
    for (const [re, ad] of YOLLAR) { const i = parca.findIndex((x) => re.test(x)); if (i >= 0 && (ev || i <= 3)) { const kalan = parca.slice(i + 1); return kalan.length ? `${ad} › ${kalan.join(' › ')}` : ad; } }
    return parca.slice(-2).join(' › ') || t;
  }
  // action: {id, karar:{baslik,hedef,geriAlinir,neden}, command?/args?} ya da bugun.kararlar ogesi {id,baslik,hedef,geriAlinir,neden,komut?}
  function kararKarti(action) {
    const a = action || {};
    const k = a.karar || a;
    const id = a.id ?? k.id;
    const baslik = k.baslik || 'Bir izin istiyor';
    const g = geri(k.geriAlinir);
    const komut = k.komut ?? a.komut ?? a.command ?? (a.args ? (typeof a.args === 'string' ? a.args : JSON.stringify(a.args, null, 2)) : '');
    const kucuk = ertelendiMi(id);
    const komutHtml = komut ? `<details class="bk-det"><summary>Ayrıntı</summary><pre class="bk-cmd">${esc(typeof komut === 'string' ? komut : JSON.stringify(komut, null, 2))}</pre></details>` : '';
    return `<div class="bk${kucuk ? ' kucuk' : ''}" data-karar-kart="${esc(id)}" role="group" aria-label="${esc(baslik)}">`
      + `<div class="bk-baslik">${esc(baslik)}</div>`
      + (k.hedef ? `<div class="bk-hedef" title="${esc(k.hedef)}">${esc(insanYol(k.hedef))}</div>` : '')
      + `<div class="bk-geri ${g.sinif}">Geri alınabilir mi: <b>${g.metin}</b></div>`
      + (k.neden && String(k.neden).trim() !== String(baslik).trim() ? `<div class="bk-neden">${esc(k.neden)}</div>` : '')
      + komutHtml
      + `<div class="bk-btn"><button type="button" class="btn primary" data-karar-id="${esc(id)}" data-karar-ver="evet">Yap</button>`
      + `<button type="button" class="btn" data-karar-id="${esc(id)}" data-karar-ver="sonra">Şimdi değil</button>`
      + `<button type="button" class="btn danger" data-karar-id="${esc(id)}" data-karar-ver="hayir">Hayır</button></div></div>`;
  }

  const sonHtml = (l) => `<li><span class="bg-nokta" aria-hidden="true"></span>${esc(l && l.metin)}</li>`;
  const niyetHtml = (n) => `<li><span class="bg-saat">${esc(saat(n && n.due))}</span>${esc(n && n.ozet)}</li>`;

  // Karar sohbette zaten tam kart olarak duruyorsa seritte tek satir + "Goster" (ayni kart iki kez cizilmez)
  const kararSatiri = (k) => `<div class="bg-karar-satir"><span>${esc(k.baslik || 'Bir izin istiyor')}</span><button type="button" class="btn" data-karar-goster="${esc(k.id)}">Göster</button></div>`;
  function govde(state, sohbetteVar = () => false) {
    const b = state && state.bugun;
    if (!b) return '';
    const kararlar = (b.kararlar || []).filter((x) => x && x.id != null);
    const gor = (b.gordukleri || []).slice(0, 3);
    const niy = (b.niyetler || []).slice(0, 3);
    const arada = (b.arada || []).slice(0, 5);
    const od = b.odak || null;
    const cumle = (od ? `${od.mod} · ${od.kalan} kaldı` : '') || ozet(gor.length, kararlar.length, niy.length) || (arada.length ? `${arada.length} şeyi arana bıraktım` : '');
    if (!cumle) return '';
    const ad = (state.kimlik && state.kimlik.ad) || 'Seneschal';
    const kat = katlandi();
    return `<section class="bugun-serit${kat ? ' kat' : ''}" aria-label="Bugün">`
      + `<button type="button" class="bg-ust" data-bugun-kat aria-expanded="${kat ? 'false' : 'true'}"><span class="bg-ad">${esc(ad)}</span><span class="bg-cumle">${esc(cumle)}</span><span class="bg-ok" aria-hidden="true"></span></button>`
      + `<div class="bg-icerik"${kat ? ' hidden' : ''}>`
      + (kararlar.length ? `<div class="bg-karar">${kararlar.map((k) => (sohbetteVar(k.id) ? kararSatiri(k) : kararKarti(k))).join('')}</div>` : '')
      + (gor.length ? `<div class="bg-blok"><h3>Gördüklerim</h3><ul>${gor.map(sonHtml).join('')}</ul></div>` : '')
      + (niy.length ? `<div class="bg-blok"><h3>Sıradakiler</h3><ul>${niy.map(niyetHtml).join('')}</ul></div>` : '')
      + (od ? `<div class="bg-blok"><h3>Odak</h3><ul><li>${esc(od.mod)} · ${esc(od.kalan)} kaldı</li></ul><button type="button" class="btn" data-odak-bitir>Bitir</button></div>` : '')
      + (arada.length ? `<div class="bg-blok"><h3>Arana bıraktıklarım</h3><ul>${arada.map((a) => `<li>${esc(a.metin)}</li>`).join('')}</ul><button type="button" class="btn" data-mola-simdi>Şimdi söyle</button></div>` : '')
      + '</div></section>';
  }

  function render(state, opts) {
    if (opts) cb = opts;
    const el = typeof document !== 'undefined' && document.getElementById('bugun');
    if (!el) return;
    const sohbette = (id) => !!document.querySelector(`#msgs [data-karar-id="${String(id).replace(/"/g, '')}"]`);
    el.innerHTML = govde(state, sohbette);
    // sohbet ayni karede sonra cizilebilir: bir kare sonra yeniden bak
    requestAnimationFrame(() => { const h = govde(state, sohbette); if (h !== el.innerHTML) el.innerHTML = h; });
  }

  function tikla(e) {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    const kat = t.closest('[data-bugun-kat]');
    if (kat) {
      const yeni = !katlandi(); yaz(KATLA, yeni);
      const s = kat.closest('.bugun-serit');
      if (s) { s.classList.toggle('kat', yeni); kat.setAttribute('aria-expanded', yeni ? 'false' : 'true'); const ic = s.querySelector('.bg-icerik'); if (ic) ic.hidden = yeni; }
      return;
    }
    const ob = t.closest('[data-odak-bitir]');
    if (ob) { ob.disabled = true; fetch('/api/odak', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify({ bitir: true }) }).catch(() => { ob.disabled = false; }); return; }
    const m = t.closest('[data-mola-simdi]');
    if (m) { m.disabled = true; fetch('/api/mola/simdi', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: '{}' }).catch(() => { m.disabled = false; }); return; }
    const g = t.closest('[data-karar-goster]');
    if (g) { const k = document.querySelector(`#msgs [data-karar-id="${g.getAttribute('data-karar-goster').replace(/"/g, '')}"]`); k?.closest('.bk, .msg, div')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const b = t.closest('[data-karar-id]');
    if (!b) return;
    const id = b.getAttribute('data-karar-id'), ver = b.getAttribute('data-karar-ver');
    if (ver === 'sonra') {
      const kart = b.closest('.bk'); const kucuk = !(kart && kart.classList.contains('kucuk'));
      erteleIsaretle(id, kucuk);
      if (kart) kart.classList.toggle('kucuk', kucuk);
      return;
    }
    if (ver === 'evet' || ver === 'hayir') {
      if (typeof cb.karar === 'function') cb.karar(Number.isNaN(Number(id)) ? id : Number(id), ver);
      else document.dispatchEvent(new CustomEvent('bugun:karar', { detail: { id, karar: ver } }));
    }
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', tikla);

  window.Bugun = { render, kararKarti, ozet, saat, govde, ertelendiMi };
})();
