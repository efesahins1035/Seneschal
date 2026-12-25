'use strict';
// Sohbet oturumlari: kenar cubugu listesi, arama, filtre menusu, satir menusu, baslik, ayarlardaki arsiv listesi.
// Sunucu: /api/oturumlar, /api/oturum/{yeni,sec,ad,arsiv,sabit,sil,disa}. Hafiza oturumlara bolunmez; burasi yalniz sohbet penceresi.
// app.js'ten yalniz renderSessions() cagrilir (state yuklenince / refresh'te).
(() => {
  const PREF_KEY = 'sess-prefs';
  const DEFAULTS = { sort: 'updated', preview: true, archived: false };
  // Kapali proje gruplari (kenar cubugu; Claude Code'daki gibi proje basligina tiklayinca katlanir)
  let kapali = new Set();
  try { kapali = new Set(JSON.parse(localStorage.getItem('sess-kapali') || '[]')); } catch { /* gizli pencere */ }
  const kapaliKaydet = () => { try { localStorage.setItem('sess-kapali', JSON.stringify([...kapali])); } catch { /* onemsiz */ } };
  const KANAL = { telegram: 'Telegram', discord: 'Discord', whatsapp: 'WhatsApp', ses: 'Ses' }; // panel disi kanallar (kanal yoksa panel)
  const unread = new Set(); // baska kanaldan yeni mesaj gelen, henuz acilmamis oturumlar
  const SS = { list: [], arch: [], q: '', aktif: null, editing: null, menu: null, prefs: { ...DEFAULTS }, timer: 0, qTimer: 0, busy: false, again: false };
  try { Object.assign(SS.prefs, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch { /* gizli pencere */ }
  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(SS.prefs)); } catch { /* onemsiz */ } };
  const customized = () => SS.prefs.sort !== DEFAULTS.sort || SS.prefs.preview !== DEFAULTS.preview || SS.prefs.archived !== DEFAULTS.archived;
  const $s = (s, r = document) => r.querySelector(s);

  function rel(ts) {
    const m = Math.round((Date.now() - ts) / 60e3);
    if (m < 1) return 'şimdi';
    if (m < 60) return `${m} dk`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} sa`;
    const d = Math.round(h / 24);
    if (d === 1) return 'dün';
    if (d < 7) return `${d} gün`;
    return new Date(ts).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { day: 'numeric', month: 'short' });
  }

  // ---------- iskelet (bir kez) ----------
  function mount() {
    if ($s('#sessions')) return;
    const nav = $s('#nav');
    if (!nav) return;
    const box = document.createElement('section');
    box.id = 'sessions';
    box.setAttribute('aria-label', 'Sohbetler');
    box.innerHTML = `<div class="ss-head"><span class="navlabel">Sohbetler</span>
        <button type="button" class="icon-btn ss-filter" id="ssFilter" aria-haspopup="menu" aria-expanded="false" title="Sohbet listesi görünümü"><svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button></div>
      <button type="button" class="ss-new" id="ssNew" title="Yeni sohbet (Ctrl+Shift+O)"><span aria-hidden="true">+</span> Yeni sohbet</button>
      <input type="search" id="ssSearch" class="ss-search" placeholder="Sohbetlerde ara…" autocomplete="off" spellcheck="false" aria-label="Sohbetlerde ara">
      <div id="ssList" class="ss-list" role="list"></div>`;
    nav.after(box);
    // "Ic dunya" katlanir (durum hatirlanir)
    const katla = $s('#icKatla');
    if (katla) {
      const uygula = (k) => { nav.classList.toggle('ic-kapali', k); katla.setAttribute('aria-expanded', String(!k)); };
      try { uygula(localStorage.getItem('nav-ic-kapali') === '1'); } catch { /* gizli pencere */ }
      katla.onclick = () => { const k = !nav.classList.contains('ic-kapali'); uygula(k); try { localStorage.setItem('nav-ic-kapali', k ? '1' : '0'); } catch { /* onemsiz */ } };
    }
    $s('#ssNew').onclick = () => newChat();
    $s('#ssSearch').addEventListener('input', (e) => { SS.q = e.target.value.trim(); clearTimeout(SS.qTimer); SS.qTimer = setTimeout(refresh, 250); });
    $s('#ssFilter').onclick = (e) => { e.stopPropagation(); openFilterMenu(e.currentTarget); };
    $s('#ssList').addEventListener('click', onListClick);
    $s('#ssList').addEventListener('contextmenu', (e) => { const pj = e.target.closest('[data-proj]'); if (pj) { e.preventDefault(); popup([{ label: 'Projenin adını değiştir…', run: () => projeAdlandir(pj.dataset.proj) }], e.clientX, e.clientY); return; } const row = e.target.closest('[data-sid]'); if (row) { e.preventDefault(); openRowMenu(Number(row.dataset.sid), e.clientX, e.clientY); } });
    $s('#ssList').addEventListener('keydown', (e) => {
      if (e.target.matches('.ss-edit')) return;
      const row = e.target.closest('[data-sid]');
      if (row && e.key === 'F2') { e.preventDefault(); startRename(Number(row.dataset.sid)); }
    });
  }

  // ---------- veri ----------
  async function fetchAll() {
    const q = encodeURIComponent(SS.q);
    const main = await api(`/api/oturumlar?q=${q}&arsiv=0`);
    SS.aktif = main.aktif;
    SS.list = main.oturumlar;
    SS.arch = SS.prefs.archived ? (await api(`/api/oturumlar?q=${q}&arsiv=1`)).oturumlar : [];
  }
  async function refresh() {
    if (SS.busy) { SS.again = true; return; }
    SS.busy = true;
    try { await fetchAll(); renderList(); } catch { /* sunucu yok: liste eski kalir */ }
    SS.busy = false;
    if (SS.again) { SS.again = false; refresh(); }
  }
  // app.js'ten: baska oturuma dusen yeni sahip mesaji (ornegin Telegram) listede kalin gorunur
  window.markSessionUnread = (id) => { if (id != null && id !== SS.aktif) unread.add(id); };
  // app.js'ten: kisa surede cok cagri gelirse tek istek
  window.renderSessions = () => {
    mount();
    renderTitle();
    if (SS.editing) return; // yeniden adlandirirken liste yerinden oynamasin
    clearTimeout(SS.timer); SS.timer = setTimeout(refresh, 60);
  };

  // ---------- liste ----------
  const ordered = (arr) => {
    const key = SS.prefs.sort === 'created' ? 'ts' : 'updated';
    return arr.slice().sort((a, b) => (b[key] - a[key]) || (b.id - a.id));
  };
  function rowHtml(o, { archived = false } = {}) {
    const active = o.id === SS.aktif;
    if (active) unread.delete(o.id);
    const okunmamis = unread.has(o.id);
    const rozet = KANAL[o.kanal] ? `<span class="ss-chan" title="${esc(KANAL[o.kanal])} sohbeti">${esc(KANAL[o.kanal])}</span>` : '';
    const title = SS.editing === o.id
      ? `<input class="ss-edit" value="${esc(o.baslik)}" maxlength="80" aria-label="Sohbet adı">`
      : `<span class="ss-title">${esc(o.baslik)}</span>`;
    const sub = o.snippet ? `<small class="ss-sub snip">${esc(hideTags(o.snippet))}</small>`
      : (SS.prefs.preview && o.onizleme ? `<small class="ss-sub">${esc(hideTags(o.onizleme))}</small>` : '');
    return `<div class="ss-row${active ? ' on' : ''}${archived ? ' arch' : ''}${okunmamis ? ' unread' : ''}" role="listitem" data-sid="${o.id}">
      <div class="ss-main" tabindex="0" role="button" aria-current="${active}"><div class="ss-line">${o.sabit ? '<span class="ss-pin" title="Sabit" aria-hidden="true">●</span>' : ''}${title}${rozet}<time>${esc(rel(o.updated))}</time></div>${sub}</div>
      <button type="button" class="icon-btn ss-more" data-more aria-label="Sohbet menüsü" aria-haspopup="menu">⋯</button></div>`;
  }
  function renderList() {
    const el = $s('#ssList');
    if (!el) return;
    const searching = Boolean(SS.q);
    const pinned = ordered(SS.list.filter((o) => o.sabit));
    const rest = ordered(SS.list.filter((o) => !o.sabit));
    const parts = [];
    if (pinned.length) parts.push(`<div class="ss-group">Sabitlenenler</div>${pinned.map((o) => rowHtml(o)).join('')}`);
    // Projeler: sohbetler ait oldugu ise gore toplanir (en son konusulan proje ustte); projesizler en altta
    const projeler = new Map();
    for (const o of rest) if (o.proje) { if (!projeler.has(o.proje)) projeler.set(o.proje, []); projeler.get(o.proje).push(o); }
    for (const [ad, l] of projeler) {
      const acik = searching || !kapali.has(ad) || l.some((o) => o.id === SS.aktif);
      parts.push(`<button type="button" class="ss-proj" data-proj="${esc(ad)}" aria-expanded="${acik}"><span>${esc(ad)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><em>${l.length}</em></button>${acik ? `<div class="ss-projler">${l.map((o) => rowHtml(o)).join('')}</div>` : ''}`);
    }
    const tek = rest.filter((o) => !o.proje);
    if (tek.length) parts.push((pinned.length || projeler.size ? '<div class="ss-group">Diğerleri</div>' : '') + tek.map((o) => rowHtml(o)).join(''));
    if (SS.prefs.archived && SS.arch.length) parts.push(`<div class="ss-group">Arşiv</div>${ordered(SS.arch).map((o) => rowHtml(o, { archived: true })).join('')}`);
    el.innerHTML = parts.join('') || `<div class="ss-empty">${searching ? 'Eşleşen sohbet yok.' : 'Henüz sohbet yok.'}</div>`;
    $s('#ssFilter')?.classList.toggle('active', customized());
    if (SS.editing) { const inp = $s('.ss-edit', el); if (inp) { inp.focus(); inp.select(); } }
  }
  const find = (id) => SS.list.find((o) => o.id === id) || SS.arch.find((o) => o.id === id) || null;

  function onListClick(e) {
    const pb = e.target.closest('[data-proj]');
    if (pb) { const ad = pb.dataset.proj; if (kapali.has(ad)) kapali.delete(ad); else kapali.add(ad); kapaliKaydet(); renderList(); return; }
    const row = e.target.closest('[data-sid]');
    if (!row) return;
    const id = Number(row.dataset.sid);
    if (e.target.closest('[data-more]')) { e.stopPropagation(); const r = e.target.getBoundingClientRect(); openRowMenu(id, r.left, r.bottom + 4); return; }
    if (e.target.closest('.ss-edit')) return;
    select(id);
  }
  document.addEventListener('keydown', (e) => {
    const main = e.target.closest?.('.ss-main');
    if (main && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(Number(main.closest('[data-sid]').dataset.sid)); }
  });

  // ---------- eylemler ----------
  async function select(id) {
    try {
      await api('/api/oturum/sec', { id });
      SS.aktif = id; unread.delete(id);
      document.body.classList.remove('menu');
      if (view !== 'sohbet') setView('sohbet');
      await load();
      refresh();
    } catch (e) { toastErr(e); }
  }
  async function newChat() {
    try {
      const r = await api('/api/oturum/yeni', {});
      SS.aktif = r.id;
      document.body.classList.remove('menu');
      if (view !== 'sohbet') setView('sohbet');
      await load();
      refresh();
      $('#t')?.focus();
    } catch (e) { toastErr(e); }
  }
  // Doner: true (oldu) / false (olmadi). basari: API basarili olunca, liste yenilenmeden once calisir.
  // hataKoru: hatada listeyi yeniden cizme (satir ici duzenleme acik kalsin, yazilan ad kaybolmasin)
  async function act(path, body, okText, { basari, hataKoru = false } = {}) {
    let ok = false;
    try { await api(path, body); ok = true; basari?.(); if (okText) toast(okText); } catch (e) { toastErr(e); }
    if (!ok && hataKoru) return false;
    await load();
    refresh();
    const arch = document.getElementById('setArchivedSessions');
    if (arch) window.renderArchivedSessions(arch);
    return ok;
  }
  function startRename(id) {
    SS.editing = id;
    closeMenu();
    renderList();
    const inp = $s('.ss-edit');
    if (!inp) return;
    let done = false;
    let blurKaydet = true; // kayit basarisiz olduysa odak kaybi yeniden denemesin (hata tekrar tekrar cikmasin)
    const finish = async (save, kaynak) => {
      if (done) return;
      if (kaynak === 'blur' && !blurKaydet) return;
      done = true;
      const v = inp.value.trim();
      const cur = find(id)?.baslik;
      if (save && v && v !== cur) {
        inp.readOnly = true;
        const ok = await act('/api/oturum/ad', { id, baslik: v }, null, { basari: () => { SS.editing = null; }, hataKoru: true });
        if (!ok) { done = false; blurKaydet = false; inp.readOnly = false; inp.focus(); } // duzenleme acik, yazilan ad yerinde
        return;
      }
      SS.editing = null;
      renderList();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); blurKaydet = true; finish(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); blurKaydet = true; finish(false); } });
    inp.addEventListener('blur', () => finish(true, 'blur'));
    inp.addEventListener('click', (e) => e.stopPropagation());
  }
  async function confirmDelete(id, baslik) {
    const o = find(id);
    const ad = Yardim.kisalt(baslik || o?.baslik || 'Bu sohbet', 60);
    const ipucu = o?.arsiv ? '' : '\nSilmek yerine saklamak istersen menüden Arşivle.';
    const evet = await confirmDialog({
      baslik: `“${ad}” silinsin mi?`,
      govde: `Bu sohbetin mesajları silinir; Seneschal'ın hafızası silinmez. Geri alınamaz.${ipucu}`,
      onay: 'Sil', tehlikeli: true,
    });
    if (evet) await act('/api/oturum/sil', { id, onay: true }, 'Sohbet silindi');
  }
  // Sahibinin sectigi proje Seneschal'in tahminiyle degismez; bos birakilirsa projeden cikar
  async function projeyeTasi(id) {
    const o = find(id);
    const var_ = [...new Set(SS.list.map((x) => x.proje).filter(Boolean))];
    const r = await onayDlgAc({ baslik: 'Projeye taşı', govde: var_.length ? `Projeler: ${var_.join(', ')}` : '', onay: 'Taşı', girdi: { etiket: 'Proje', deger: o?.proje || '', ipucu: 'Proje adı (boş: projeden çıkar)' } }); // eslint-disable-line no-undef
    if (!r.ok) return;
    await act('/api/oturum/proje', { id, proje: r.deger.trim() }, r.deger.trim() ? 'Taşındı' : 'Projeden çıktı');
  }
  // Projenin adi butun sohbetleriyle degisir
  async function projeAdlandir(ad) {
    const r = await onayDlgAc({ baslik: 'Projenin adını değiştir', onay: 'Değiştir', girdi: { etiket: 'Yeni ad', deger: ad, ipucu: 'Proje adı' } }); // eslint-disable-line no-undef
    if (!r.ok || !r.deger.trim() || r.deger.trim() === ad) return;
    await act('/api/proje/ad', { eski: ad, yeni: r.deger.trim() }, 'Adı değişti');
  }
  function exportMd(id) {
    const a = document.createElement('a');
    a.href = `/api/oturum/disa?id=${encodeURIComponent(id)}`;
    a.download = `sohbet-${id}.md`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- acilir menuler (body'ye, kaydirma alaninda kirpilmasin) ----------
  function closeMenu() { SS.menu?.remove(); SS.menu = null; $s('#ssFilter')?.setAttribute('aria-expanded', 'false'); }
  function popup(items, x, y) {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'ss-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = items.map((it, i) => (it === '-' ? '<hr>' : it.head ? `<div class="ss-mhead">${esc(it.head)}</div>`
      : `<button type="button" role="${it.radio ? 'menuitemradio' : it.check ? 'menuitemcheckbox' : 'menuitem'}" data-i="${i}" class="${it.danger ? 'danger' : ''}"${it.radio || it.check ? ` aria-checked="${Boolean(it.on)}"` : ''}><span class="ss-tick">${it.on ? '✓' : ''}</span>${esc(it.label)}</button>`)).join('');
    document.body.appendChild(m);
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
    m.style.top = `${Math.max(8, Math.min(y, innerHeight - h - 8))}px`;
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      const it = items[Number(b.dataset.i)];
      if (!it.keep) closeMenu();
      it.run();
    });
    m.addEventListener('keydown', (e) => {
      const bs = [...m.querySelectorAll('button')];
      const i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    });
    SS.menu = m;
    m.querySelector('button')?.focus();
    return m;
  }
  function openRowMenu(id, x, y) {
    const o = find(id);
    if (!o) return;
    popup([
      { label: 'Yeniden adlandır', run: () => startRename(id) },
      { label: o.sabit ? 'Sabitlemeyi kaldır' : 'Sabitle', run: () => act('/api/oturum/sabit', { id, on: !o.sabit }) },
      { label: 'Projeye taşı…', run: () => projeyeTasi(id) },
      { label: o.arsiv ? 'Arşivden çıkar' : 'Arşivle', run: () => act('/api/oturum/arsiv', { id, on: !o.arsiv }, o.arsiv ? 'Geri alındı' : 'Arşivlendi') },
      { label: 'Markdown olarak dışa aktar', run: () => exportMd(id) },
      '-',
      { label: 'Sil…', danger: true, run: () => confirmDelete(id) },
    ], x, y);
  }
  function openFilterMenu(btn) {
    if (SS.menu && btn.getAttribute('aria-expanded') === 'true') { closeMenu(); return; }
    const r = btn.getBoundingClientRect();
    const keep = (it) => ({ keep: true, ...it });
    const build = () => {
      const items = [
        { head: 'Sırala' },
        keep({ label: 'Son güncellenen', radio: true, on: SS.prefs.sort === 'updated', run: () => set({ sort: 'updated' }) }),
        keep({ label: 'Oluşturulma', radio: true, on: SS.prefs.sort === 'created', run: () => set({ sort: 'created' }) }),
        { head: 'Göster' },
        keep({ label: 'Önizleme', check: true, on: SS.prefs.preview, run: () => set({ preview: !SS.prefs.preview }) }),
        keep({ label: 'Arşivlileri göster', check: true, on: SS.prefs.archived, run: () => set({ archived: !SS.prefs.archived }) }),
      ];
      if (customized()) items.push('-', { label: 'Görünümü sıfırla', run: () => set({ ...DEFAULTS }) });
      return items;
    };
    const set = async (p) => {
      const at = SS.menu ? { x: parseFloat(SS.menu.style.left), y: parseFloat(SS.menu.style.top) } : { x: r.left, y: r.bottom + 4 };
      const wasOpen = Boolean(SS.menu);
      Object.assign(SS.prefs, p); savePrefs();
      await refresh();
      if (wasOpen && SS.menu) { popup(build(), at.x, at.y); btn.setAttribute('aria-expanded', 'true'); }
    };
    popup(build(), r.left, r.bottom + 4);
    btn.setAttribute('aria-expanded', 'true');
  }
  document.addEventListener('mousedown', (e) => { if (SS.menu && !SS.menu.contains(e.target) && !e.target.closest('#ssFilter, [data-more]')) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && SS.menu) { const f = $s('#ssFilter'); closeMenu(); f?.focus(); } });
  window.addEventListener('resize', closeMenu);

  // ---------- kisayol ----------
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'O' || e.key === 'o')) { e.preventDefault(); newChat(); }
  });

  // ---------- sohbet basligi ----------
  function renderTitle() {
    const sec = $s('#v-sohbet');
    if (!sec || typeof S === 'undefined' || !S) return;
    let bar = $s('#chatTitle');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'chatTitle'; bar.className = 'chat-title';
      sec.insertBefore(bar, sec.firstChild);
      bar.addEventListener('click', (e) => { if (e.target.closest('.ct-name')) editTitle(bar); });
    }
    if (bar.querySelector('.ct-edit')) return;
    const baslik = S.oturum?.baslik || 'Yeni sohbet';
    const slot = bar.querySelector('.ct-slot');
    bar.innerHTML = `<button type="button" class="ct-name" title="Yeniden adlandır">${esc(baslik)}</button>`;
    bar.appendChild(slot || Object.assign(document.createElement('span'), { className: 'ct-slot' }));
  }
  function editTitle(bar) {
    const id = S.oturum?.id;
    if (id == null) return;
    const cur = S.oturum?.baslik || '';
    const btn = bar.querySelector('.ct-name');
    const inp = document.createElement('input');
    inp.className = 'ct-edit'; inp.value = cur; inp.maxLength = 80; inp.placeholder = 'Sohbet adı'; inp.setAttribute('aria-label', 'Sohbet adı');
    btn.replaceWith(inp); inp.focus(); inp.select();
    let done = false;
    let blurKaydet = true;
    const finish = async (save, kaynak) => {
      if (done) return;
      if (kaynak === 'blur' && !blurKaydet) return;
      done = true;
      const v = inp.value.trim();
      if (save && v && v !== cur) {
        inp.readOnly = true;
        const ok = await act('/api/oturum/ad', { id, baslik: v }, null, { hataKoru: true });
        if (!ok) { done = false; blurKaydet = false; inp.readOnly = false; inp.focus(); } // duzenleme acik, yazilan ad yerinde
        return;
      }
      inp.remove(); renderTitle();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); blurKaydet = true; finish(true); } else if (e.key === 'Escape') { e.preventDefault(); blurKaydet = true; finish(false); } });
    inp.addEventListener('blur', () => finish(true, 'blur'));
  }

  // ---------- Ayarlar > Oturumlar: arsiv listesi ----------
  window.renderArchivedSessions = async (el) => {
    if (!el) return;
    let list = [];
    try { list = (await api('/api/oturumlar?q=&arsiv=1')).oturumlar; } catch (e) { el.innerHTML = `<div class="row-s"><span class="why">Liste alınamadı: ${esc(e.message)}</span></div>`; return; }
    if (!list.length) { el.innerHTML = '<div class="row-s"><span class="why">Arşivlenmiş sohbet yok.</span></div>'; return; }
    el.innerHTML = list.map((o) => `<div class="row-s" data-asid="${o.id}"><div class="lbl"><b>${esc(o.baslik)}</b><small>${o.n} mesaj · ${esc(new Date(o.updated).toLocaleString((globalThis.Dil?.yerel || 'tr-TR'), { day: 'numeric', month: 'short', year: 'numeric' }))}</small></div>
      <button type="button" class="btn" data-aact="geri">Geri al</button><button type="button" class="btn danger" data-aact="sil">Sil…</button></div>`).join('');
    el.onclick = async (e) => {
      const b = e.target.closest('[data-aact]');
      if (!b) return;
      const id = Number(b.closest('[data-asid]').dataset.asid);
      if (b.dataset.aact === 'geri') await act('/api/oturum/arsiv', { id, on: false }, 'Arşivden çıkarıldı');
      else confirmDelete(id, b.closest('[data-asid]').querySelector('.lbl b')?.textContent);
    };
  };
})();
