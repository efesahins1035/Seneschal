'use strict';
// Sag alt gosterge (Efe, 2026-11-23/24): halka son muhakemenin baglamini (pencereye orani) gosterir. Tiklayinca
// plan kullanim sinirlari (5 saatlik / haftalik, saglayicinin bildirdigi) ve baglam; ayrintisi /usage (kullanim.js).
// Veri: GET /api/gosterge (core/olcum.js, core/sinirlar.js).
(function () {
  const el = document.getElementById('gosterge');
  if (!el) return;
  el.hidden = true; // veri gelene kadar
  const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace('.0', '')}k` : String(n || 0)).replace('.', ',');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let veri = null;

  function ciz() {
    const s = veri?.son;
    const oran = s?.oran ?? null;
    el.style.setProperty('--oran', `${Math.min(100, oran ?? 0)}%`);
    el.classList.toggle('uyari', Boolean(s?.kirpildi || (oran ?? 0) >= 80));
    el.querySelector('.g-yazi').textContent = s ? (oran != null ? `%${oran}` : k(s.girdi)) : '—';
    el.title = s ? `Son düşünce: ${k(s.girdi)} token${s.pencere ? ` / ${k(s.pencere)}` : ''}` : 'Henüz ölçüm yok';
    const p = document.getElementById('gostergeAyr');
    if (!p || p.hidden) return;
    // Claude'daki gibi: once plan sinirlari (kullanilan saglayici), sonra baglam; ayrinti "Tümünü gör" (/usage)
    const K = window.Kullanim;
    const plan = (veri.sinirlar || []).find((x) => x.saglayici === veri.saglayici) || (veri.sinirlar || [])[0];
    const b = veri.bugun || {};
    const bas = `<div class="ku-ozet-bas"><span>${plan ? `Plan kullanım sınırları · ${esc(plan.saglayici)}` : esc(veri.saglayici || 'Kullanım')}</span><button type="button" class="ku-tumu" data-kullanim>Tümünü gör →</button></div>`;
    const sinir = plan && K ? plan.satirlar.map(K.cubuk).join('') : '';
    const baglam = s?.pencere && K ? K.cubuk({ ad: 'Bağlam', yuzde: s.oran }) : s ? `<div class="g-sat"><span>Son düşünce</span><b>${k(s.girdi)} token</b></div>` : '';
    p.innerHTML = `${bas}${sinir}${baglam}${s?.kirpildi ? '<div class="g-sat uyari">Pencere doldu; girdi kırpılmış olabilir.</div>' : ''}
      <div class="g-sat ku-bugun"><span>Bugün</span><b>${b.cagri || 0} düşünme · ${k(b.girdi)} / ${k(b.cikti)}</b></div>`;
  }

  // Uc yoksa (eski surum calisiyor) ya da sunucu yoksa gosterge gizlenir: yaniltici bir sey gostermesin
  async function yenile() {
    try {
      const r = await fetch('/api/gosterge', { cache: 'no-store' });
      if (!r.ok) { el.hidden = true; return; }
      veri = await r.json();
      el.hidden = false;
      ciz();
    } catch { el.hidden = true; }
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-kullanim]')) return;
    const p = document.getElementById('gostergeAyr');
    if (p) { p.hidden = true; el.setAttribute('aria-expanded', 'false'); }
    window.Kullanim?.ac();
  });
  el.addEventListener('click', () => {
    const p = document.getElementById('gostergeAyr');
    p.hidden = !p.hidden;
    el.setAttribute('aria-expanded', String(!p.hidden));
    if (!p.hidden) yenile();
  });
  document.addEventListener('click', (e) => {
    const p = document.getElementById('gostergeAyr');
    if (p && !p.hidden && !p.contains(e.target) && !el.contains(e.target)) { p.hidden = true; el.setAttribute('aria-expanded', 'false'); }
  });
  yenile();
  setInterval(yenile, 15000);
})();
