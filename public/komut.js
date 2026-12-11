'use strict';
// "/" komutlari (Efe, 2026-11-24): mesaj kutusuna "/" yazinca komut listesi acilir (Claude Code'daki gibi);
// yazdikca suzulur, yon tuslari ve Enter/Tab ile secilir, Esc kapatir. "/usage" gibi tam yazilip Enter'a basilirsa
// da calisir; mesaj olarak gitmez. Gorunum ve eylemler app.js'teki setView, openSettings ve PALET_EYLEM'den.
(function () {
  const ta = document.getElementById('t');
  const form = document.getElementById('composer');
  if (!ta || !form) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const git = (v) => () => (v === 'ayarlar' ? openSettings() : setView(v)); // eslint-disable-line no-undef
  const eylem = (ad) => () => PALET_EYLEM[ad]?.(); // eslint-disable-line no-undef
  const KOMUTLAR = [
    { ad: 'usage', not: 'Kullanım ve sınırlar', calis: () => window.Kullanim?.ac() },
    { ad: 'yeni', not: 'Yeni sohbet', calis: eylem('yeni-sohbet') },
    { ad: 'tarayici', not: 'Tarayıcıyı aç', calis: eylem('tarayici') },
    { ad: 'sus', not: '1 saat sus', calis: eylem('sus-1s') },
    { ad: 'dusun', not: 'Şimdi düşün', calis: eylem('dusun') },
    { ad: 'etrafa-bak', not: 'Etrafa bak', calis: eylem('etrafa-bak') },
    { ad: 'hafiza', not: 'Hafıza', calis: git('hafiza') },
    { ad: 'gundem', not: 'Gündem', calis: git('not') },
    { ad: 'iliskiler', not: 'İlişkiler', calis: git('iliski') },
    { ad: 'beklentiler', not: 'Beklentiler', calis: git('beklenti') },
    { ad: 'takvim', not: 'Takvim', calis: git('takvim') },
    { ad: 'zihin', not: 'Zihin', calis: git('zihin') },
    { ad: 'yaptiklari', not: 'Yaptıkları', calis: git('eylem') },
    { ad: 'model', not: 'Model ayarı', calis: () => openSettings('model') }, // eslint-disable-line no-undef
    { ad: 'ayarlar', not: 'Ayarlar', calis: git('ayarlar') },
  ];
  // Suzme: palet.js'in Turkce katlamali skoru (yoksa onek)
  const ara = (q) => (window.Palet?.ara
    ? window.Palet.ara(q, KOMUTLAR.map((x) => ({ ...x, ad: x.ad, tur: 'komut' }))).map((o) => KOMUTLAR.find((x) => x.ad === o.ad))
    : KOMUTLAR.filter((x) => x.ad.startsWith(q)));

  let menu = null; let liste = []; let sec = 0;
  const sorgu = () => { const m = ta.value.match(/^\/(\S*)$/); return m ? m[1] : null; };
  function kapat() { if (menu) { menu.remove(); menu = null; ta.removeAttribute('aria-activedescendant'); ta.setAttribute('aria-expanded', 'false'); } }
  function ciz() {
    const q = sorgu();
    if (q == null) return kapat();
    liste = ara(q);
    if (!liste.length) return kapat();
    sec = Math.min(sec, liste.length - 1);
    if (!menu) {
      menu = document.createElement('ul');
      menu.className = 'komut-menu';
      menu.id = 'komutMenu';
      menu.setAttribute('role', 'listbox');
      menu.setAttribute('aria-label', 'Komutlar');
      form.querySelector('.box').appendChild(menu);
      menu.addEventListener('mousedown', (e) => e.preventDefault()); // kutu odagini kaybetmesin
      menu.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) calistir(liste[Number(li.dataset.i)]); });
      ta.setAttribute('aria-controls', 'komutMenu');
    }
    ta.setAttribute('aria-expanded', 'true');
    menu.innerHTML = liste.map((x, i) => `<li role="option" id="km-${i}" data-i="${i}" aria-selected="${i === sec}" class="${i === sec ? 'sel' : ''}"><b>/${esc(x.ad)}</b><span>${esc(x.not)}</span></li>`).join('');
    ta.setAttribute('aria-activedescendant', `km-${sec}`);
    menu.querySelector('.sel')?.scrollIntoView?.({ block: 'nearest' });
  }
  function calistir(x) {
    kapat();
    if (!x) return;
    ta.value = '';
    ta.dispatchEvent(new Event('input'));
    Promise.resolve().then(() => x.calis()).catch((e) => toastErr(e)); // eslint-disable-line no-undef
  }
  ta.addEventListener('input', () => { sec = 0; ciz(); });
  ta.addEventListener('blur', () => setTimeout(kapat, 120));
  // Yakalama asamasi (form): app.js'in Enter=gonder isleyicisinden once calisir
  form.addEventListener('keydown', (e) => {
    if (e.target !== ta || e.isComposing) return;
    if (menu) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); sec = (sec + (e.key === 'ArrowDown' ? 1 : liste.length - 1)) % liste.length; ciz(); return; }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); calistir(liste[sec]); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); kapat(); return; }
    }
    // Tam yazilmis komut: mesaj olarak gitmesin
    if (e.key === 'Enter' && !e.shiftKey) {
      const m = ta.value.trim().match(/^\/(\S+)$/);
      const x = m && KOMUTLAR.find((k) => k.ad === m[1].toLocaleLowerCase('tr'));
      if (x) { e.preventDefault(); e.stopPropagation(); calistir(x); }
    }
  }, true);
  window.Komut = { KOMUTLAR, ara };
})();
