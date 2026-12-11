// Komut paleti (Ctrl/Cmd+K). Bagimsiz: yalniz window.Palet koyar. Palet.kur({git(view), eylem(ad)}) ile baglanir.
(function () {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const OGELER = [
    { tur: 'git', ad: 'Sohbet', hedef: 'sohbet' }, { tur: 'git', ad: 'Takvim', hedef: 'takvim' }, { tur: 'git', ad: 'Wards', hedef: 'wards' },
    { tur: 'git', ad: 'Zihin', hedef: 'zihin' }, { tur: 'git', ad: 'Aklından geçenler', hedef: 'ic' }, { tur: 'git', ad: 'Gördükleri', hedef: 'akis' },
    { tur: 'git', ad: 'Yaptıkları', hedef: 'eylem' }, { tur: 'git', ad: 'Hafıza', hedef: 'hafiza' }, { tur: 'git', ad: 'Gündem', hedef: 'not' },
    { tur: 'git', ad: 'Ayarlar', hedef: 'ayarlar' },
    { tur: 'eylem', ad: 'Sus 1 saat', hedef: 'sus-1s' }, { tur: 'eylem', ad: 'Yarın sabaha kadar sus', hedef: 'sus-yarin' },
    { tur: 'eylem', ad: 'Şimdi düşün', hedef: 'dusun' }, { tur: 'eylem', ad: 'Etrafa bak', hedef: 'etrafa-bak' }, { tur: 'eylem', ad: 'Yeni sohbet', hedef: 'yeni-sohbet' }, { tur: 'eylem', ad: 'Tarayıcı', hedef: 'tarayici' },
  ];

  // Turkce katlama: buyuk/kucuk, i/ı/İ, ş ç ğ ö ü -> ASCII
  function katla(s) {
    return String(s ?? '').replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase()
      .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u');
  }
  // Skor: 0 = eslesmez; onek > kelime basi > icerir > harf dizisi
  function skor(ad, sorgu) {
    const a = katla(ad), q = katla(sorgu).trim();
    if (!q) return 1;
    if (a.startsWith(q)) return 100 - a.length / 100;
    if (a.split(/\s+/).some((w) => w.startsWith(q))) return 70;
    if (a.includes(q)) return 50;
    if (/\s/.test(q)) return 0;
    let i = 0;
    for (const c of a) if (c === q[i]) i++;
    return i === q.length ? 20 : 0;
  }
  function ara(sorgu, ogeler = OGELER) {
    return ogeler.map((o, i) => ({ o, s: skor(o.ad, sorgu), i })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s || x.i - y.i).map((x) => x.o);
  }

  let bag = {}, kok = null, liste = [], sec = 0, onceki = null;
  function ciz() {
    const ul = kok.querySelector('.pl-liste');
    ul.innerHTML = liste.length
      ? liste.map((o, i) => `<li role="option" id="pl-o${i}" data-i="${i}" aria-selected="${i === sec}" class="${i === sec ? 'sel' : ''}"><span>${esc(o.ad)}</span><em>${o.tur === 'git' ? 'Görünüm' : 'Eylem'}</em></li>`).join('')
      : '<li class="bos" role="presentation">Eşleşen bir şey yok</li>';
    const inp = kok.querySelector('input');
    if (liste.length) inp.setAttribute('aria-activedescendant', `pl-o${sec}`); else inp.removeAttribute('aria-activedescendant');
    const s = ul.querySelector('.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }
  function calistir(o) {
    kapat();
    if (!o) return;
    if (o.tur === 'git') { if (bag.git) bag.git(o.hedef); } else if (bag.eylem) bag.eylem(o.hedef);
  }
  function tus(e) {
    const inp = kok.querySelector('input');
    if (e.key === 'Escape') { e.preventDefault(); kapat(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (liste.length) { sec = (sec + 1) % liste.length; ciz(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (liste.length) { sec = (sec - 1 + liste.length) % liste.length; ciz(); } }
    else if (e.key === 'Enter') { e.preventDefault(); calistir(liste[sec]); }
    else if (e.key === 'Tab') { e.preventDefault(); inp.focus(); } // odak tuzagi: tek odaklanabilir oge girdi
  }
  function ac() {
    if (typeof document === 'undefined') return;
    if (kok) { kok.querySelector('input').focus(); return; }
    onceki = document.activeElement;
    kok = document.createElement('div');
    kok.className = 'palet';
    kok.innerHTML = '<div class="pl-kutu" role="dialog" aria-modal="true" aria-label="Komut paleti"><input type="text" role="combobox" aria-expanded="true" aria-controls="pl-liste" aria-autocomplete="list" placeholder="Nereye gidelim ya da ne yapalım?" autocomplete="off" spellcheck="false"><ul class="pl-liste" id="pl-liste" role="listbox" aria-label="Sonuçlar"></ul></div>';
    document.body.appendChild(kok);
    const inp = kok.querySelector('input');
    liste = ara(''); sec = 0; ciz();
    inp.addEventListener('input', () => { liste = ara(inp.value); sec = 0; ciz(); });
    kok.addEventListener('keydown', tus);
    kok.addEventListener('mousedown', (e) => { if (e.target === kok) kapat(); });
    kok.querySelector('.pl-liste').addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) calistir(liste[Number(li.dataset.i)]); });
    inp.focus();
  }
  function kapat() {
    if (!kok) return;
    kok.remove(); kok = null;
    if (onceki && onceki.focus) { try { onceki.focus(); } catch { /* odak yok */ } }
    onceki = null;
  }
  function kur(b) { bag = b || {}; }
  window.Palet = { ac, kapat, kur, katla, ara, skor, OGELER };
})();
