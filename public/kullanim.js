'use strict';
// Kullanim (Efe, 2026-11-24): plan sinirlari cubuklarla (yuzde ve sifirlanma), saglayici basina. Ayrinti /usage ile
// acilan pencerede: her saglayicinin sinirlari, bugun, son dusuncenin baglami, ses. Veri: GET /api/gosterge, /api/olcum.
// window.Kullanim = { ac, cubuk, sifirlanma, k }
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace('.0', '')}k` : String(n || 0)).replace('.', ',');
  const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  // Bugunse "22:40", baska gunse "Cmt 14:00"
  function sifirlanma(ts, now = Date.now()) {
    if (!ts) return '';
    const d = new Date(ts);
    const saat = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return new Date(now).toDateString() === d.toDateString() ? saat : `${GUN[d.getDay()]} ${saat}`;
  }
  // Tek sinir satiri: ad, sifirlanma, yuzde ve cubuk
  function cubuk(s) {
    const y = Math.max(0, Math.min(100, Number(s.yuzde) || 0));
    return `<div class="ku-sinir${y >= 90 ? ' dolu' : ''}">
      <div class="ku-ust"><b>${esc(s.ad)}</b><span>${s.sifirlanma ? `Sıfırlanma: ${esc(sifirlanma(s.sifirlanma))}` : ''}</span><em>%${y}</em></div>
      <div class="ku-cubuk" role="progressbar" aria-label="${esc(s.ad)}" aria-valuenow="${y}" aria-valuemin="0" aria-valuemax="100"><i style="width:${y}%"></i></div></div>`;
  }
  const blok = (baslik, ic) => `<section class="ku-blok"><h3>${baslik}</h3>${ic}</section>`;
  const sat = (a, b) => `<div class="g-sat"><span>${esc(a)}</span><b>${esc(b)}</b></div>`;
  const usd = (x) => (x == null ? '—' : `$${Number(x).toFixed(x < 1 ? 3 : 2)}`);

  function govde(g, o) {
    const parca = [];
    // Plan sinirlari: once kullanilan saglayici
    const plan = [...(g.sinirlar || [])].sort((a, b) => (b.saglayici === g.saglayici) - (a.saglayici === g.saglayici));
    for (const p of plan) parca.push(blok(`Plan kullanım sınırları · ${esc(p.saglayici)}`, p.satirlar.map(cubuk).join('')));
    if (g.saglayici && !plan.some((p) => p.saglayici === g.saglayici)) {
      parca.push(blok(esc(g.saglayici), `<div class="g-not">${g.saglayici === 'ChatGPT' ? 'Sınırlar ilk cevaptan sonra görünür.' : 'Plan sınırı yok; kullandıkça ödenir.'}</div>`));
    }
    const b = g.bugun || {};
    parca.push(blok('Bugün', sat('Düşünme', String(b.cagri || 0)) + sat('Girdi / çıktı', `${k(b.girdi)} / ${k(b.cikti)} token`)));
    const s = g.son;
    if (s) {
      parca.push(blok('Son düşünce', `${s.pencere ? cubuk({ ad: 'Bağlam penceresi', yuzde: s.oran }) : ''}
        ${sat('Girdi', `${k(s.girdi)}${s.pencere ? ` / ${k(s.pencere)}` : ''} token`)}
        <div class="g-bolum">${(s.bolumler || []).map((x) => `<div class="g-sat"><span>${esc(x.ad)}</span><span>${k(x.token)}</span></div>`).join('')}</div>
        <div class="g-not">${esc(s.model)}${s.kaynak === 'tahmin' ? ' · tahmin' : ''}</div>`));
    }
    const bg = o?.baglam;
    if (bg?.n) parca.push(blok(`Son ${bg.n} düşünce`, sat('Ortanca girdi', `${k(bg.girdi.medyan)} token`) + sat('En çok', `${k(bg.girdi.enCok)} token`) + (bg.kirpilan ? sat('Kırpılan', String(bg.kirpilan)) : '')));
    const h = g.hesap;
    if (h && !h.hata) {
      const gu = h.gun || {};
      parca.push(blok('Ollama hesabı', sat('Son 24 saat', `${gu.istek ?? '—'} istek`) + (gu.usd != null ? sat('Maliyet', usd(gu.usd)) : '')
        + (h.bakiye?.dahil ? sat('Kalan', `${usd(h.bakiye.dahil.usd)} / ${usd(h.bakiye.dahil.hak)}`) : '') + (h.bakiye?.alinan ? sat('Satın alınan', usd(h.bakiye.alinan)) : '')));
    } else if (h?.hata) parca.push(blok('Ollama hesabı', `<div class="g-not">${esc(h.hata)}</div>`));
    if (g.ses?.karakter) parca.push(blok('Ses', sat('Bu ay', `${k(g.ses.karakter)} harf`)));
    return parca.join('');
  }

  let dlg = null;
  async function ac() {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'kullanimDlg';
      dlg.className = 'ku-dlg';
      dlg.setAttribute('aria-label', 'Kullanım');
      dlg.innerHTML = '<div class="ku-bas"><h2>Kullanım</h2><button type="button" class="icon-btn" data-kapat aria-label="Kapat">✕</button></div><div class="ku-govde"></div>';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-kapat]')) dlg.close(); });
    }
    const yer = dlg.querySelector('.ku-govde');
    yer.innerHTML = '<div class="g-not">Yükleniyor…</div>';
    if (!dlg.open) dlg.showModal();
    try {
      const [g, o] = await Promise.all([fetch('/api/gosterge', { cache: 'no-store' }).then((r) => r.json()), fetch('/api/olcum', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
      yer.innerHTML = govde(g, o);
    } catch (e) { yer.innerHTML = `<div class="g-not">Okunamadı: ${esc(e.message)}</div>`; }
  }

  window.Kullanim = { ac, cubuk, sifirlanma, k, govde };
})();
