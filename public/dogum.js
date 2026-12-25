'use strict';
// Doğum ve karşılama: Seneschal henüz doğmadıysa (kimlik.ad yok) sohbetin yerine tam ekran bir katman açılır.
// Akış: giriş -> kim düşünsün (model) -> kodu kim yazsın -> telefon -> ad -> doğum anı -> ilk soru -> cevap -> sohbet.
// Model ve kod adımları her kurulumda görünür; çalışan seçenek seçili gelir, tek tıkla geçilir.
// Doğma mantığı sunucudadır (POST /api/dogum -> MODE_BIRTH); burası yalnız sahneyi kurar.
// Bu dosya app.js'ten sonra yüklenir; $, api, esc, md, hideTags, stripThink, toast, load, S, openSettings oradan gelir.
(() => {
  const BEKLE_AD_EN_AZ = 120e3; // ad ya da ilk soru için en az bekleme; model.zamanAsimiSn daha uzunsa o (yavaş modeller)
  let zamanAsimiMs = 0; // /api/settings > model.zamanAsimiSn (dogum() başında okunur)
  const bekleAd = () => Math.max(BEKLE_AD_EN_AZ, zamanAsimiMs);
  const BEKLE_SORU = 75e3; // ad geldikten sonra ilk soru için
  const IKINCI = 4e3; // "Tekrar dene"den sonra hata işaretini bu kadar süre yok say
  const MODELLER = {
    ollama: { ad: 'Ollama', alan: null },
    chatgpt: { ad: 'ChatGPT', giris: true, not: 'ChatGPT aboneliğinle giriş yaparsın.' },
    copilot: { ad: 'Copilot', giris: true, not: 'GitHub Copilot aboneliğinle giriş yaparsın.' },
    anthropic: { ad: 'Claude', alan: 'anthropicKey', etiket: 'Claude anahtarı', ipucu: 'sk-ant-…', not: 'console.anthropic.com > API Keys.' },
    openai: { ad: 'OpenAI', alan: 'openaiKey', etiket: 'OpenAI anahtarı', ipucu: 'sk-…', not: 'platform.openai.com > API keys.' },
    gemini: { ad: 'Gemini', alan: 'geminiKey', etiket: 'Gemini anahtarı', ipucu: 'AIza…', not: 'aistudio.google.com adresinden ücretsiz.' },
  };
  const KOD_ARACLARI = [['claude', 'Claude Code'], ['codex', 'Codex'], ['kendi', 'Kendisi']];
  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let root = null; let body = null; let orb = null;
  let active = false; let skipped = false; let tur = 0;

  function mount() {
    root = document.createElement('div');
    root.id = 'dogum';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Seneschal doğuyor');
    root.innerHTML = `<div class="dg-wrap"><div class="dg-eyebrow">SENESCHAL</div>
      <div class="dg-orb" aria-hidden="true"><i class="ring"></i><i class="ring r2"></i><i class="ring r3"></i><i class="core"></i></div>
      <div id="dgBody" aria-live="polite" style="width:100%"></div></div>
      <button class="dg-link dg-skip" id="dgSkip" type="button">Şimdilik geç</button>`;
    document.body.appendChild(root);
    for (const el of document.querySelectorAll('#sidebar, main')) el.inert = true;
    body = root.querySelector('#dgBody');
    orb = root.querySelector('.dg-orb');
    root.querySelector('#dgSkip').onclick = () => close(true);
    root.setAttribute('tabindex', '-1');
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); return; }
      if (e.key !== 'Tab') return;
      // Odak katmanin disina (inert kenar cubuguna / gizli ogelere) kacmasin
      const list = [...root.querySelectorAll('button, input, textarea, select, a[href], [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && !x.hidden && !x.closest('[hidden]'));
      const i = list.indexOf(document.activeElement);
      const to = Yardim.odakDongusu(list.length, i, e.shiftKey);
      if (to === null) return;
      e.preventDefault();
      (list[to] || root).focus();
    });
    requestAnimationFrame(() => root.classList.add('in'));
    root.focus(); // adim kendi alanina odaklanana kadar odak katmanin icinde
  }

  function close(geç) {
    if (!root) return;
    tur++;
    active = false;
    if (geç) skipped = true;
    const r = root;
    root = null;
    for (const el of document.querySelectorAll('#sidebar, main')) el.inert = false;
    r.classList.remove('in');
    r.classList.add('out');
    setTimeout(() => r.remove(), reduce() ? 30 : 1100);
    if (typeof load === 'function') load();
    if (!geç) setTimeout(() => $('#t')?.focus(), 400);
  }

  const step = (html) => { body.innerHTML = `<div class="dg-step">${html}</div>`; };
  const orbState = (c) => { orb.className = `dg-orb ${c || ''}`.trim(); };
  const focusFirst = (sel) => setTimeout(() => body.querySelector(sel)?.focus(), 60);

  // ---------- 1. giriş ----------
  function giris() {
    orbState('');
    const m = S?.status?.model;
    step(`<h1 class="dg-h">Birazdan biri doğacak.</h1>
      <p class="dg-p">Seneschal, senin bilgisayarında yaşayan kişisel bir asistan. Seni zamanla tanır.</p>
      <p class="dg-p dim">Her şey bu bilgisayarda kalır. Dışarıya dokunan her şeyi yalnızca senin iznin ile yapar.</p>
      <div class="dg-seg" role="group" aria-label="Dil / Language"><button type="button" data-dil="tr" aria-pressed="${(window.Dil?.dil || 'tr') === 'tr'}">Türkçe</button><button type="button" data-dil="en" aria-pressed="${window.Dil?.dil === 'en'}">English</button></div>
      ${platformNotu()}
      <div class="dg-ready" id="dgReady" ${m?.ok === true ? '' : 'hidden'}><i></i><span>Model hazır</span></div>
      <button class="dg-btn" id="dgGo" type="button">Başlayalım</button>`);
    // Dil: Seneschal seninle bu dilde konusur (Ayarlar > Genel'den de degisir)
    body.querySelectorAll('[data-dil]').forEach((b) => { b.onclick = () => {
      body.querySelectorAll('[data-dil]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      api('/api/settings', { genel: { dil: b.dataset.dil } }).catch(() => {});
      // Sihirbaz hemen o dile gecer
      if (window.Dil && window.Dil.dil !== b.dataset.dil) { window.Dil.ayarla(b.dataset.dil); if (b.dataset.dil === 'tr') giris(); }
    }; });
    $('#dgGo').onclick = async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      b.textContent = 'Hazırlanıyor…';
      const mm = await modelDurumu();
      modelAdimi(mm.ok ? '' : mm.error);
    };
    focusFirst('#dgGo');
  }

  async function modelDurumu() {
    const m = S?.status?.model;
    if (m?.ok === true) return m;
    try { return await api('/api/settings/test-model', {}); } catch (e) { return { ok: false, error: e.message }; }
  }

  // ---------- 2. model: her kurulumda sorulur, çalışan seçenek seçili gelir ----------
  async function modelAdimi(hata = '') {
    const benim = tur;
    let ayar = {}; let oa = {}; let m = S?.status?.model || {};
    try { ayar = (await api('/api/settings')).settings || {}; } catch { /* varsayılan */ }
    try { oa = (await api('/api/oauth')) || {}; } catch { /* giriş yok */ }
    if (benim !== tur || !root) return;
    let simdiki = MODELLER[ayar.llm?.provider] ? ayar.llm.provider : 'ollama';
    let secili = simdiki;
    let izle = null;
    const calisiyor = () => secili === simdiki && m.ok === true;
    const ciz = (err) => {
      clearTimeout(izle);
      if (benim !== tur || !root) return;
      const t = MODELLER[secili];
      const d = oa[secili] || {};
      const bekliyor = t.giris && d.durum === 'bekliyor';
      let alan;
      if (calisiyor()) alan = `<div class="dg-ready"><i></i><span>Çalışıyor${m.name ? ` · ${esc(m.name)}` : ''}</span></div>`;
      else if (t.alan) alan = `<div class="dg-field"><label for="dgKey">${esc(t.etiket)}</label><input id="dgKey" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(t.ipucu)}"><span class="dg-p dim" style="font-size:12.5px">${esc(t.not)} Anahtar yalnız bu bilgisayarda kalır.</span></div>`;
      else if (bekliyor) alan = `<p class="dg-p">Bu adresi aç ve kodu gir: <a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url)}</a></p><p class="dg-kod"><code>${esc(d.kod)}</code></p>`;
      else if (t.giris) alan = `<p class="dg-p dim">${d.durum === 'bagli' ? `Giriş yapıldı${d.email ? ` · ${esc(d.email)}` : ''}.` : esc(t.not)}</p>`;
      else alan = '<p class="dg-p dim">Ollama kurulu değilse ollama.com adresinden kur.</p>';
      const dugme = calisiyor() ? 'Devam' : t.alan ? 'Bağla' : t.giris ? (bekliyor ? '' : d.durum === 'bagli' ? 'Bunu kullan' : `${t.ad} ile giriş yap`) : 'Bağla';
      step(`<h1 class="dg-h">Kim düşünsün?</h1>
        <p class="dg-p">Sonra Ayarlar'dan değiştirebilirsin.</p>
        <div class="dg-seg" role="group" aria-label="Model sağlayıcısı">${Object.entries(MODELLER).map(([k, v]) => `<button type="button" data-p="${k}" aria-pressed="${k === secili}">${esc(v.ad)}</button>`).join('')}</div>
        ${alan}
        <p class="dg-err" id="dgErr" role="alert">${err ? esc(err) : ''}</p>
        <div class="dg-row">${dugme ? `<button class="dg-btn" id="dgBagla" type="button">${esc(dugme)}</button>` : ''}${bekliyor ? '<button class="dg-btn ghost" id="dgVazgec" type="button">Vazgeç</button>' : ''}</div>
        <button class="dg-link" id="dgDaha" type="button">Ayarlarda daha fazlası</button>`);
      body.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { secili = b.dataset.p; ciz(''); }; });
      $('#dgDaha').onclick = () => {
        const dlg = $('#settings');
        dlg?.addEventListener('close', async () => { if (!root) return; const mm = await modelDurumu(); if (mm.ok) kodAdimi(); }, { once: true });
        openSettings('model');
      };
      if (dugme) $('#dgBagla').onclick = bagla;
      if (bekliyor) {
        $('#dgVazgec').onclick = async () => { try { await api('/api/oauth/vazgec', { p: secili }); oa = (await api('/api/oauth')) || {}; } catch { /* */ } ciz(''); };
        // Sahibi tarayıcıda onaylayınca giriş kendiliğinden tamamlanır
        izle = setTimeout(async () => {
          if (benim !== tur || !root) return;
          try { oa = (await api('/api/oauth')) || {}; } catch { /* */ }
          if (oa[secili]?.durum === 'bagli') bagla(); else ciz(oa[secili]?.durum === 'hata' ? (oa[secili].hata || 'Giriş olmadı.') : '');
        }, 3000);
      }
      $('#dgKey')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') bagla(); });
      focusFirst(t.alan && !calisiyor() ? '#dgKey' : '#dgBagla');
    };
    const bagla = async () => {
      const t = MODELLER[secili];
      if (calisiyor()) return kodAdimi();
      const btn = $('#dgBagla'); const errEl = $('#dgErr');
      if (t.giris && oa[secili]?.durum !== 'bagli') {
        if (btn) btn.disabled = true;
        try { await api('/api/oauth/basla', { p: secili }); oa = (await api('/api/oauth')) || {}; ciz(''); } catch (e) { ciz(`Giriş başlamadı: ${e.message}`); }
        return;
      }
      const llm = { provider: secili };
      if (t.alan) {
        const v = $('#dgKey').value.trim();
        if (!v) { errEl.textContent = 'Önce anahtarı yapıştır.'; return; }
        llm[t.alan] = v;
      }
      if (btn) { btn.disabled = true; btn.textContent = 'Deneniyor…'; }
      errEl.textContent = '';
      try {
        await api('/api/settings', { llm });
        simdiki = secili;
        m = await api('/api/settings/test-model', {});
        if (m.ok) return kodAdimi();
        ciz(m.error ? `Bağlanamadı: ${m.error}` : 'Model yanıt vermedi.');
      } catch (e) { ciz(`Kaydedilemedi: ${e.message}`); }
    };
    ciz(hata ? `Şu an düşünemiyor: ${hata}` : '');
  }

  // ---------- 2a. kod: kurulu kodlama aracı ya da kendisi ----------
  async function kodAdimi(hata = '') {
    const benim = tur;
    let k = {};
    try { k = (await api('/api/kod/araclar')) || {}; } catch { /* araç bulunamadı */ }
    if (benim !== tur || !root) return;
    const kurulu = Array.isArray(k.kurulu) ? k.kurulu : [];
    let secili = k.secili === 'kendi' || kurulu.includes(k.secili) ? k.secili : (kurulu[0] || 'kendi');
    const ciz = (err) => {
      step(`<h1 class="dg-h">Kodu kim yazsın?</h1>
        <p class="dg-p">${kurulu.length ? 'Bilgisayarındaki kodlama aracı bulundu.' : 'Kodlama aracı bulunamadı; kodu kendisi yazar.'}</p>
        <div class="dg-seg" role="group" aria-label="Kodlama aracı">${KOD_ARACLARI.map(([v, a]) => { const yok = v !== 'kendi' && !kurulu.includes(v); return `<button type="button" data-a="${v}" aria-pressed="${v === secili}"${yok ? ' disabled title="Kurulu değil"' : ''}>${esc(a)}</button>`; }).join('')}</div>
        <p class="dg-err" id="dgErr" role="alert">${err ? esc(err) : ''}</p>
        <div class="dg-row"><button class="dg-btn" id="dgKod" type="button">Devam</button></div>`);
      body.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { if (b.disabled) return; secili = b.dataset.a; ciz(''); }; });
      $('#dgKod').onclick = async () => {
        $('#dgKod').disabled = true;
        try { await api('/api/settings', { kod: { arac: secili } }); sesAdimi(); } catch (e) { ciz(`Kaydedilemedi: ${e.message}`); }
      };
      focusFirst('#dgKod');
    };
    ciz(hata);
  }

  // ---------- 2b. ses: konuşulanı bu bilgisayarda yazıya çevirmek için model (isteğe bağlı) ----------
  async function sesAdimi() {
    if (S?.platform && !S.platform.windows) return kanalAdimi(); // yerel çeviri şimdilik yalnız Windows'ta
    const benim = tur;
    let w = {};
    try { w = (await api('/api/whisper')) || {}; } catch { /* yok */ }
    if (benim !== tur || !root) return;
    if (w.hazir || w.indirme?.suruyor) return kanalAdimi();
    const mb = (k, v) => w.modeller?.[k]?.mb || v;
    step(`<h1 class="dg-h">Sesli konuşacak mısın?</h1>
      <p class="dg-p">Konuştuğun bu bilgisayarda yazıya çevrilir; ses dışarı çıkmaz.</p>
      <div class="dg-row"><button class="dg-btn" id="dgSesTurbo" type="button">Evet</button><button class="dg-btn ghost" id="dgSesHafif" type="button">Evet, hafif</button><button class="dg-btn ghost" id="dgSesYok" type="button">Hayır</button></div>
      <p class="dg-p dim" style="font-size:12.5px">Evet: ${mb('turbo', 575)} MB, daha doğru. Hafif: ${mb('small', 190)} MB, daha hızlı. Arka planda iner.</p>
      <p class="dg-err" id="dgErr" role="alert"></p>`);
    const sec = async (model) => {
      try { await api('/api/whisper/indir', { model }); kanalAdimi(); } catch (e) { $('#dgErr').textContent = `Başlamadı: ${e.message}`; }
    };
    $('#dgSesTurbo').onclick = () => sec('turbo');
    $('#dgSesHafif').onclick = () => sec('small');
    $('#dgSesYok').onclick = () => kanalAdimi();
    focusFirst('#dgSesTurbo');
  }

  // Bu platformda olmayanlar (Windows disi): kurulumda bir kez soylenir
  function platformNotu() {
    const p = S?.platform;
    if (!p || p.windows) return '';
    return `<p class="dg-p dim" style="font-size:12.5px">Bu bilgisayarda (${p.ad === 'darwin' ? 'macOS' : p.ad === 'linux' ? 'Linux' : esc(p.ad)}) Windows'a özel kısımlar çalışmaz: uygulama bildirimlerini görmek, otomatik başlatma, bilgisayardan sesli söyleme, odak ve sunum algısı. Anahtarlar şifrelenmeden saklanır.</p>`;
  }

  // ---------- 2b. isteğe bağlı kanallar (atlanabilir) ----------
  function kanalAdimi(hata = '') {
    orbState('');
    step(`<h1 class="dg-h">Telefonuna da ulaşsın mı?</h1>
      <p class="dg-p">İkisi de isteğe bağlı; sonra Ayarlar'dan da eklenir.</p>
      <div class="dg-field"><label for="dgTg">Telegram bot anahtarı</label><input id="dgTg" type="password" autocomplete="off" spellcheck="false" placeholder="@BotFather → /newbot"></div>
      <div class="dg-field"><label for="dgEl">ElevenLabs anahtarı (ses)</label><input id="dgEl" type="password" autocomplete="off" spellcheck="false" placeholder="sk_…"></div>
      <p class="dg-err" id="dgErr" role="alert">${hata ? esc(hata) : ''}</p>
      <div class="dg-row"><button class="dg-btn" id="dgKanal" type="button">Devam</button><button class="dg-btn ghost" id="dgAtla" type="button">Atla</button></div>`);
    $('#dgAtla').onclick = () => adAdimi();
    $('#dgKanal').onclick = async () => {
      const tg = $('#dgTg').value.trim();
      const el = $('#dgEl').value.trim();
      const ayar = {};
      if (tg) ayar.telegram = { token: tg };
      if (el) ayar.voice = { elevenKey: el };
      if (!Object.keys(ayar).length) return adAdimi();
      $('#dgKanal').disabled = true;
      try { await api('/api/settings', ayar); adAdimi(); } catch (e) { kanalAdimi(`Kaydedilemedi: ${e.message}`); }
    };
    focusFirst('#dgTg');
  }

  // ---------- 3. ad: kendisi mi koysun, sen mi (Efe'nin kararı, 2026-11-23) ----------
  function adAdimi(hata = '') {
    orbState('');
    step(`<h1 class="dg-h">Adını kim koysun?</h1>
      <div class="dg-row"><button class="dg-btn" id="dgKendisi" type="button">Kendisi koysun</button><button class="dg-btn ghost" id="dgBen" type="button">Ben koyayım</button></div>
      <div class="dg-field" id="dgAdAlan" ${hata ? '' : 'hidden'}><label for="dgAd">Adı</label><input id="dgAd" type="text" maxlength="12" autocomplete="off" spellcheck="false" placeholder="ör. Atlas"><button class="dg-btn" id="dgAdTamam" type="button">Bu ad olsun</button></div>
      <p class="dg-err" id="dgErr" role="alert">${hata ? esc(hata) : ''}</p>`);
    $('#dgKendisi').onclick = () => dogum();
    $('#dgBen').onclick = () => { $('#dgAdAlan').hidden = false; focusFirst('#dgAd'); };
    const tamam = () => { const v = $('#dgAd').value.trim(); if (!v) { $('#dgErr').textContent = 'Bir ad yaz.'; return; } dogum(v); };
    $('#dgAdTamam').onclick = tamam;
    $('#dgAd').addEventListener('keydown', (e) => { if (e.key === 'Enter') tamam(); });
    focusFirst(hata ? '#dgAd' : '#dgKendisi');
  }

  // ---------- 4. doğum anı ----------
  async function dogum(ad = null) {
    const benim = ++tur;
    const canli = () => benim === tur && root;
    orbState('wake');
    step(`<h1 class="dg-h">Uyanıyor…</h1>${ad ? '' : '<p class="dg-p dim">Kendine bir ad seçiyor. Bu birkaç saniye sürebilir.</p>'}`);
    let temel = 0;
    try { temel = (await api('/api/state')).messages.reduce((a, m) => Math.max(a, m.id || 0), 0); } catch { /* boş */ }
    try { await api('/api/dogum', ad ? { ad } : {}); } catch (e) { return e.status === 400 ? adAdimi(e.message) : basarisiz('Seneschal’a ulaşılamadı.', benim); }
    try { zamanAsimiMs = (Number((await api('/api/settings')).settings?.model?.zamanAsimiSn) || 0) * 1e3; } catch { /* varsayılan */ }
    const t0 = Date.now();
    let adGoster = false; let adZamani = 0;
    while (canli()) {
      await bekle(1200);
      if (!canli()) return;
      let d; let st;
      try { d = await api('/api/dogum'); st = await api('/api/state'); } catch { if (Date.now() - t0 > bekleAd()) return basarisiz('Seneschal’a ulaşılamadı.', benim); continue; }
      if (d.hata && Date.now() - t0 > IKINCI) return basarisiz('Şu an düşünemiyor; model yanıt vermiyor ya da bağlantı kopuk.', benim);
      const soru = [...st.messages].reverse().find((m) => m.role === 'seneschal' && (m.id || 0) > temel && !/^(?:Şu an düşünemiyorum|I can't think right now) \(/.test(m.text));
      let yeni = false;
      if (d.dogdu && !adGoster) { adGoster = true; yeni = true; adZamani = Date.now(); adEkrani(d); }
      if (soru && (d.dogdu || !d.surer)) {
        if (yeni) await bekle(reduce() ? 800 : 3400); // adı görsün
        return soruEkrani(soru.text, benim, d.dogdu);
      }
      if (!adGoster && !d.surer && Date.now() - t0 > bekleAd()) return basarisiz('Henüz bir yanıt gelmedi.', benim);
      if (adGoster && Date.now() - adZamani > BEKLE_SORU) return bitir(); // ad var ama soru gelmedi: sohbette sürer
    }
  }

  function adEkrani(d) {
    orbState('born');
    step(`<div class="dg-eyebrow" style="letter-spacing:.3em">ADIM</div>
      <h1 class="dg-name">${esc(d.ad)}</h1>
      ${d.neden ? `<p class="dg-why">${esc(d.neden)}</p>` : ''}
      <div class="dg-typing" id="dgTyping" aria-label="İlk sorusunu hazırlıyor"><i></i><i></i><i></i></div>`);
    $('#dgSkip')?.setAttribute('hidden', '');
  }

  // ---------- 4. ilk soru ----------
  function soruEkrani(metin, benim, adli) {
    if (benim !== tur || !root) return;
    orbState('');
    orb.classList.add('small');
    const ad = body.querySelector('.dg-name');
    const ustu = adli && ad ? `<div class="dg-step" style="gap:6px;animation:none"><h2 class="dg-name" style="font-size:30px;animation:none">${ad.innerHTML}</h2></div>` : '';
    step('');
    body.innerHTML = `${ustu}<div class="dg-step" style="margin-top:8px"><div class="dg-ask">${md(hideTags(stripThink(metin)))}</div>
      <div class="dg-answer"><textarea id="dgAns" rows="2" placeholder="Cevabını yaz…" aria-label="Cevabın"></textarea>
      <button class="dg-btn" id="dgSend" type="button">Cevapla</button>
      <button class="dg-link" id="dgLater" type="button">Sonra konuşuruz</button></div></div>`;
    const gonder = async () => {
      const v = $('#dgAns').value.trim();
      if (!v) { $('#dgAns').focus(); return; }
      $('#dgSend').disabled = true; $('#dgSend').textContent = 'Gönderiliyor…';
      try { await api('/api/say', { text: v }); bitir(); } catch (e) { $('#dgSend').disabled = false; $('#dgSend').textContent = 'Cevapla'; toast(`Gönderilemedi, cevabın yerinde duruyor. ${Yardim.hataMetni(e)}`, true); }
    };
    $('#dgSend').onclick = gonder;
    $('#dgLater').onclick = () => bitir();
    $('#dgAns').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); gonder(); } });
    $('#dgSkip')?.removeAttribute('hidden');
    focusFirst('#dgAns');
  }

  // Cevap verildi ya da "sonra" denildi: karşılama tamam; model ad koymamış olsa bile (kimlik hâlâ adsız) yeniden açılmaz
  function bitir() { skipped = true; close(false); }

  // ---------- hata ----------
  function basarisiz(neden, benim) {
    if (benim !== tur || !root) return;
    orbState('fail');
    step(`<h1 class="dg-h">Uyanamadı.</h1><p class="dg-p">${esc(neden)}</p>
      <div class="dg-row"><button class="dg-btn" id="dgTekrar" type="button">Tekrar dene</button><button class="dg-btn ghost" id="dgAyar" type="button">Ayarları aç</button></div>`);
    $('#dgSkip')?.removeAttribute('hidden');
    $('#dgTekrar').onclick = async () => {
      $('#dgTekrar').disabled = true;
      const m = await modelDurumu();
      if (m.ok) dogum(); else modelAdimi(m.error);
    };
    $('#dgAyar').onclick = () => {
      $('#settings')?.addEventListener('close', async () => { if (!root) return; const m = await modelDurumu(); if (m.ok) dogum(); }, { once: true });
      openSettings('model');
    };
    focusFirst('#dgTekrar');
  }

  // ---------- giriş noktası (app.js yükleme sonrası çağırır) ----------
  window.showBirth = (state) => {
    const born = Boolean(state?.kimlik?.ad);
    if (born) { if (root && !active) close(false); return; }
    if (root || skipped) return;
    active = true;
    mount();
    giris();
  };

  // ---------- kimlik menüsü: kenar çubuğunda ada tıkla ----------
  let menu = null;
  function menuKapat() {
    const brand = document.querySelector('.brand');
    // Odak menunun icindeyse (ya da menu icerigi degisince bosa dustuyse) marka dugmesine doner; baska yere tiklandiysa calinmaz
    const odakMenude = menu && !menu.hidden && (menu.contains(document.activeElement) || document.activeElement === document.body || !document.activeElement);
    if (menu) menu.hidden = true;
    brand?.setAttribute('aria-expanded', 'false');
    if (odakMenude) brand?.focus();
  }
  function menuAc() {
    const k = S?.kimlik || {};
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'kimlikMenu';
      menu.setAttribute('role', 'dialog');
      menu.setAttribute('aria-label', 'Kimlik');
      document.body.appendChild(menu);
    }
    const dogum = k.dogum ? new Date(k.dogum).toLocaleDateString((globalThis.Dil?.yerel || 'tr-TR'), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    menu.innerHTML = k.ad
      ? `<div class="km-name">${esc(k.ad)}</div>${dogum ? `<div class="km-meta">${dogum} doğdu${k.sahip?.ad ? ` · sahibi ${esc(k.sahip.ad)}` : ''}</div>` : ''}
         ${k.neden ? `<div class="km-why">“${esc(k.neden)}”</div>` : ''}<hr>
         <button class="km-item danger" id="kmYeni" type="button">Yeniden doğ (sıfırla)</button>`
      : '<div class="km-name">Henüz doğmadı</div><div class="km-meta">Adını kendisi koyacak.</div><hr><button class="km-item" id="kmDog" type="button">Karşılamayı aç</button>';
    menu.hidden = false;
    const r = document.querySelector('.brand').getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(r.left + 8, innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${Math.min(r.bottom + 6, innerHeight - menu.offsetHeight - 12)}px`;
    document.querySelector('.brand').setAttribute('aria-expanded', 'true');
    menu.querySelector('button')?.focus();
    $('#kmYeni')?.addEventListener('click', yenidenDog);
    $('#kmDog')?.addEventListener('click', () => { menuKapat(); skipped = false; window.showBirth(S); });
  }

  function yenidenDog() {
    menu.innerHTML = `<div class="km-name">Yeniden doğ</div>
      <p>Konuşmalar ve hafıza silinmez, yedeğe taşınır; yeni ve adsız bir Seneschal doğar.</p>
      <input id="kmOnay" type="text" autocomplete="off" spellcheck="false" placeholder="SIFIRLA" aria-label="Onay metni" aria-describedby="kmIpucu">
      <p class="km-meta" id="kmIpucu">Devam etmek için <b>SIFIRLA</b> yaz.</p>
      <button class="km-go" id="kmGo" type="button" disabled>Yedekle ve yeniden doğ</button>
      <button class="km-item" id="kmIptal" type="button">Vazgeç</button>`;
    const inp = $('#kmOnay'); const go = $('#kmGo');
    inp.oninput = () => { go.disabled = !Yardim.sifirlaUygun(inp.value); };
    inp.focus();
    $('#kmIptal').onclick = menuKapat;
    go.onclick = async () => {
      if (!Yardim.sifirlaUygun(inp.value)) return;
      go.disabled = true;
      try {
        await api('/api/reset', { onay: 'SIFIRLA' });
        store.set('setupHidden', '');
        menuKapat();
        skipped = false;
        toast('Eski veri yedeğe taşındı');
        await load(); // ad yok: karşılama kendiliğinden açılır
      } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); go.disabled = !Yardim.sifirlaUygun(inp.value); }
    };
  }

  function brandHazirla() {
    const b = document.querySelector('.brand');
    if (!b) return;
    b.dataset.kimlik = '1';
    b.setAttribute('role', 'button');
    b.setAttribute('tabindex', '0');
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-expanded', 'false');
    b.title = 'Kimlik';
    const ac = () => { if (menu && !menu.hidden) menuKapat(); else menuAc(); };
    b.addEventListener('click', ac);
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ac(); } });
    document.addEventListener('click', (e) => { if (menu && !menu.hidden && e.target.isConnected && !e.target.closest('#kimlikMenu') && !e.target.closest('.brand')) menuKapat(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu && !menu.hidden) menuKapat(); });
  }
  brandHazirla();
  if (typeof S !== 'undefined' && S) window.showBirth(S); // app.js ilk yüklemesini bizden önce bitirdiyse
})();
