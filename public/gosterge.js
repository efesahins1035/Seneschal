'use strict';
// Sag alt gosterge (Efe, 2026-11-23): son muhakemenin baglami (saglayicinin kendi token sayisi, pencereye orani) ve
// bugunku kullanim. Tiklayinca en buyuk bolumler. Veri: GET /api/gosterge (core/olcum.js).
(function () {
  const el = document.getElementById('gosterge');
  if (!el) return;
  el.hidden = true; // veri gelene kadar
  const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace('.0', '')}k` : String(n || 0)).replace('.', ',');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let veri = null;

  // Ollama hesabi (resmi rakamlar): son 24 saat ve kalan kredi / oturum-hafta yuzdesi
  const usd = (x) => (x == null ? '—' : `$${Number(x).toFixed(x < 1 ? 3 : 2)}`);
  function hesapHtml(h) {
    if (!h) return '';
    if (h.hata) return `<div class="g-bas">Ollama hesabı</div><div class="g-not">${esc(h.hata)}</div>`;
    const g = h.gun || {};
    const b = h.bakiye || {};
    return `<div class="g-bas">Ollama hesabı</div>
      <div class="g-sat"><span>Son 24 saat</span><b>${g.istek ?? '—'} istek</b></div>
      <div class="g-sat"><span>Girdi / çıktı</span><b>${k(g.girdi)} / ${k(g.cikti)}</b></div>
      ${g.usd != null ? `<div class="g-sat"><span>Maliyet</span><b>${usd(g.usd)}</b></div>` : ''}
      ${b.dahil ? `<div class="g-sat"><span>Kalan</span><b>${usd(b.dahil.usd)} / ${usd(b.dahil.hak)}</b></div>` : ''}
      ${b.alinan ? `<div class="g-sat"><span>Satın alınan</span><b>${usd(b.alinan)}</b></div>` : ''}
      ${b.oturum ? `<div class="g-sat"><span>Oturum</span><b>%${b.oturum.kalanYuzde} kaldı</b></div>` : ''}
      ${b.hafta ? `<div class="g-sat"><span>Hafta</span><b>%${b.hafta.kalanYuzde} kaldı</b></div>` : ''}`;
  }

  function ciz() {
    const s = veri?.son;
    const oran = s?.oran ?? null;
    el.style.setProperty('--oran', `${Math.min(100, oran ?? 0)}%`);
    el.classList.toggle('uyari', Boolean(s?.kirpildi || (oran ?? 0) >= 80));
    el.querySelector('.g-yazi').textContent = s ? (oran != null ? `%${oran}` : k(s.girdi)) : '—';
    el.title = s ? `Son düşünce: ${k(s.girdi)} token${s.pencere ? ` / ${k(s.pencere)}` : ''}` : 'Henüz ölçüm yok';
    const p = document.getElementById('gostergeAyr');
    if (!p || p.hidden) return;
    const b = veri.bugun || {};
    p.innerHTML = s
      ? `<div class="g-bas">Bağlam</div>
        <div class="g-sat"><span>Son düşünce</span><b>${k(s.girdi)}${s.pencere ? ` / ${k(s.pencere)}` : ''} token</b></div>
        ${s.kirpildi ? '<div class="g-sat uyari">Pencere doldu: girdinin bir kısmı kırpılmış olabilir.</div>' : ''}
        <div class="g-bolum">${s.bolumler.map((x) => `<div class="g-sat"><span>${esc(x.ad)}</span><span>${k(x.token)}</span></div>`).join('')}</div>
        <div class="g-bas">Bugün</div>
        <div class="g-sat"><span>Düşünme</span><b>${b.cagri || 0}</b></div>
        <div class="g-sat"><span>Girdi / çıktı</span><b>${k(b.girdi)} / ${k(b.cikti)}</b></div>
        ${hesapHtml(veri.hesap)}
        ${veri.ses?.karakter ? `<div class="g-sat"><span>Ses (bu ay)</span><b>${k(veri.ses.karakter)} harf</b></div>` : ''}
        <div class="g-not">${esc(s.model)}${s.kaynak === 'tahmin' ? ' · tahmin' : ''}</div>`
      : '<div class="g-not">Ölçüm yok.</div>';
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
