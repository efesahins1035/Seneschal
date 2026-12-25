'use strict';
// Ayarlar ekrani. Tek sema kaynagi: SET_SCHEMA. Her alan tek bir renderField ile turune gore cizilir;
// degisiklikler 550 ms sonra otomatik kaydolur (son kaydedilene gore yalnizca DEGISEN alanlar, seri kuyruk).
// app.js'ten sonra yuklenir: $, $$, esc, api, toast, store, S, LOOK, speak, setSpeak, playEleven, load, applyTheme, fx, hm, dt global.

// ---------- gezinme mantigi (saf; DOM'a dokunmaz, testte tek basina yuklenir) ----------
const SettingsNav = (function () {
  // Eski (tek seviyeli) bolum kimlikleri -> yeni sayfa kimlikleri. Eski #ayarlar/<id> baglantilari bununla yonlenir.
  const OLD_IDS = {
    genel: 'genel', bildirim: 'bildirim', model: 'model-saglayici', hafiza: 'hafiza', ses: 'ses-okuma', algi: 'algi',
    telegram: 'telegram', whatsapp: 'whatsapp', eposta: 'eposta', takvim: 'takvim', yetki: 'guvenlik', oturum: 'oturum',
    gorunum: 'gorunum-karakter', veri: 'veri', hakkinda: 'hakkinda',
  };
  const sep = ' › ';
  const fold = (s) => String(s ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  // Sema sayfalarindan ağaç: ust'u olanlar o ana basligin altina toplanir; olmayan kendisi duz ana baslik.
  function buildTree(schema, tops) {
    const out = []; const byId = {};
    for (const s of schema) {
      if (!s.ust) { out.push({ id: s.id, label: s.label, icon: s.icon, flat: true, leaves: [{ id: s.id, label: s.label }] }); continue; }
      let t = byId[s.ust];
      if (!t) { const d = (tops || {})[s.ust] || {}; t = byId[s.ust] = { id: s.ust, label: d.label || s.ust, icon: d.icon, flat: false, leaves: [] }; out.push(t); }
      t.leaves.push({ id: s.id, label: s.label });
    }
    return out;
  }
  const leafIds = (tree) => tree.flatMap((t) => t.leaves.map((l) => l.id));
  const topOf = (tree, id) => tree.find((t) => t.leaves.some((l) => l.id === id)) || null;
  // Herhangi bir kimlik (yeni sayfa, ana baslik ya da eski kimlik) -> acilacak sayfa kimligi; bilinmiyorsa null
  function resolve(tree, id) {
    if (!id) return null;
    if (leafIds(tree).includes(id)) return id;
    if (Object.prototype.hasOwnProperty.call(OLD_IDS, id) && leafIds(tree).includes(OLD_IDS[id])) return OLD_IDS[id];
    const top = tree.find((t) => t.id === id);
    return top ? top.leaves[0].id : null;
  }
  // 'Üst › Alt' (duz ana baslikta yalniz ad)
  function crumb(tree, id) {
    const t = topOf(tree, id);
    if (!t) return [];
    const l = t.leaves.find((x) => x.id === id);
    return t.flat ? [t.label] : [t.label, l.label];
  }
  const crumbText = (tree, id) => crumb(tree, id).join(sep);
  // Menu katlanma durumu: kayitli deger varsa o, yoksa yalniz aktif sayfanin basligi acik
  function isOpen(state, topId, curTop) {
    if (state && typeof state[topId] === 'boolean') return state[topId];
    return topId === curTop;
  }
  function parseNav(raw) {
    try { const o = JSON.parse(raw); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; }
  }
  // Gelismis bolumlerin DOM'daki GERCEK acik durumu (yeniden cizimden once okunur; toggle olayi gecikebilir)
  function readAdvOpen(root) {
    const o = {};
    for (const d of root?.querySelectorAll?.('details[data-advsec]') || []) o[d.dataset.advsec] = Boolean(d.open);
    return o;
  }
  // Arama: etiket, aciklama, kirinti ve anahtar kelimelerde tum sozcukler gecmeli (Turkce harf duyarsiz)
  function filterIndex(index, q, max = 40) {
    const toks = fold(q).split(/\s+/).filter(Boolean);
    return index.filter((r) => { const h = fold(`${r.label} ${r.desc} ${r.crumb} ${r.kw || ''}`); return toks.every((t) => h.includes(t)); }).slice(0, max);
  }
  const ICONS = {
    genel: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    model: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    sohbet: '<path d="M4 5h16v11H8l-4 3z"/>',
    gorunum: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
    calisma: '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.2h7a1.5 1.5 0 0 1 1.5 1.5V18A1.5 1.5 0 0 1 18 19.5H5A1.5 1.5 0 0 1 3.5 18z"/>',
    algi: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
    guvenlik: '<path d="M12 3l7 2.8v5.4c0 4.4-3 7.6-7 9.3-4-1.7-7-4.9-7-9.3V5.8z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
    hafiza: '<path d="M6 4h9l3 3v13H6z M15 4v3h3 M9 11h6 M9 15h6"/>',
    ses: '<path d="M11 5 6.5 9H3.5v6h3L11 19z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    bildirim: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    kanallar: '<path d="M21 4 10 14M21 4l-6.5 16-3.5-6-6-3.5z"/>',
    anahtarlar: '<circle cx="8" cy="15" r="3.5"/><path d="M10.6 12.4 19.5 3.5M16.5 6.5 19 9"/>',
    kisayollar: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    oturum: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    veri: '<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6"/>',
    hakkinda: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.01"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
  };
  const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.genel}</svg>`;
  // Ayni gorunen ad (ornegin iki "Davranis" sayfasi) kirintida ayirt edilemez: tekrar eden adlari dondurur
  function duplicateLeafLabels(tree) {
    const seen = new Set(); const dup = new Set();
    for (const t of tree) for (const l of t.leaves) { const k = fold(l.label); if (seen.has(k)) dup.add(k); seen.add(k); }
    return dup;
  }
  // Anahtarlar sayfasi: secili saglayicinin (show kosulu saglanan) satirlari ustte, digerleri "Diger saglayicilar"da
  function splitKeyRows(fields, cur) {
    const primary = []; const others = [];
    for (const f of fields) (f.show && !f.show(cur) ? others : primary).push(f);
    return { primary, others };
  }
  const keyShort = (label) => String(label ?? '').replace(/ anahtarı$/, '');
  const keyState = (set) => (set ? 'Kayıtlı' : 'Girilmedi');
  const pressed = (on) => ` aria-pressed="${on ? 'true' : 'false'}"`;
  // Durum noktasi yalniz renkle anlam tasimaz
  const dotText = (ok) => (ok === true ? 'Bağlı' : ok === false ? 'Hata' : '');
  // Dar ekranda ayarlar tam sayfa liste ya da tek sayfa gorunumu
  const mobView = ({ mobile, sec }) => (mobile && !sec ? 'list' : 'page');
  return { OLD_IDS, duplicateLeafLabels, splitKeyRows, keyShort, keyState, pressed, dotText, mobView, buildTree, leafIds, topOf, resolve, crumb, crumbText, isOpen, parseNav, readAdvOpen, filterIndex, fold, icon, ICONS };
})();
if (typeof globalThis !== 'undefined') globalThis.SettingsNav = SettingsNav;

(function () {
  if (typeof $ !== 'function') return; // arayuz olmadan (testte) yalnizca SettingsNav yuklenir
  const dlg = $('#settings');
  // Dar ekranda (<=520px) ayarlar tam sayfa liste; bir sayfa secilince sayfa, geri dugmesiyle liste
  const isMob = () => { try { return Boolean(window.matchMedia && window.matchMedia('(max-width: 520px)').matches); } catch { return false; } };
  const ST = {
    mobList: false, sec: 'genel', CFG: null, CUR: null, BASE: null,
    pendSecret: {}, failed: {}, editing: null, q: '',
    timer: null, chain: Promise.resolve(), tipT: null, skipMailHook: false,
  };

  // ---------- kucuk yardimcilar ----------
  const getv = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
  const setv = (o, k, v) => { const ps = k.split('.'); const last = ps.pop(); ps.reduce((a, p) => (a[p] ??= {}), o)[last] = v; };
  const delv = (o, k) => { const ps = k.split('.'); const last = ps.pop(); const t = ps.reduce((a, p) => a?.[p], o); if (t) delete t[last]; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const flat = (o, pre = '') => Object.entries(o || {}).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${pre}${k}.`) : [[`${pre}${k}`, v]]));
  const locked = (k) => Boolean(ST.CFG?.settings.locked?.includes(k));
  const fold = (s) => String(s ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  const toggleBtn = (attr, on) => `<button type="button" class="toggle ${on ? 'on' : ''}" ${attr} role="switch" aria-checked="${Boolean(on)}"></button>`;
  // Kendine yazdigi beceriler (hands/beceri.js): ne yaptigi, kac kez kullanildi, betigin tamami; silinebilir
  const becerilerHtml = () => {
    const list = ST.CFG?.beceriler || [];
    if (!list.length) return '';
    return `<h3 style="margin-top:22px" id="setting-field-beceriler">Kendine yazdığı beceriler</h3><div class="card">${list.map((b) => `<div class="row-s sf stack" id="setting-field-beceri-${esc(b.ad)}"><div class="lbl"><b>${esc(b.ad)}</b><small>${esc(b.aciklama)} · sürüm ${b.surum} · ${b.kullanim || 0} kez kullandı${b.parametreler?.length ? ` · parametreler: ${esc(b.parametreler.map((p) => p.ad).join(', '))}` : ''}</small><details><summary>Betiği gör</summary><pre class="kod tam">${esc(b.betik)}</pre></details></div><div class="sf-ctl"><button type="button" class="btn danger" data-becerisil="${esc(b.ad)}">Sil</button></div></div>`).join('')}</div>`;
  };
  // Baglanti katalogu kartlari: kurulu olan "Kaldır", olmayan anahtar kutulari + "Kur"
  const baglantiKartlari = () => {
    const { kartlar = [], hatalar = [] } = S?.baglantilar || {};
    const kart = (k) => `<div class="row-s sf stack" data-bkart="${esc(k.id)}"><div class="lbl"><b>${k.logo ? `<img src="/api/baglanti/logo?id=${encodeURIComponent(k.id)}" alt="" width="18" height="18" style="vertical-align:-3px;margin-right:6px;border-radius:4px">` : ''}${esc(k.ad)}</b>${k.aciklama ? `<small>${esc(k.aciklama)}</small>` : ''}${!k.kurulu ? k.anahtarlar.map((a) => `<input class="inp" type="password" autocomplete="off" data-bdeg="${esc(a.degisken)}" placeholder="${esc(a.etiket)}${a.ipucu ? ` · ${esc(a.ipucu)}` : ''}">`).join('') : ''}</div><div class="sf-ctl">${k.kurulu ? `<button type="button" class="btn danger" data-act="baglantiKaldir" data-id="${esc(k.id)}">Kaldır</button>` : `<button type="button" class="btn" data-act="baglantiKur" data-id="${esc(k.id)}">Kur</button>`}</div></div>`;
    return `${kartlar.map(kart).join('')}${hatalar.map((h) => `<div class="sf-warn">${esc(h)}</div>`).join('')}`;
  };
  const statusbar = (ok, okText, errText, extra = '', retry = false) => `<div class="statusbar"><i class="dot ${ok === true ? 'ok' : ok === false ? 'err' : ''}"></i><span>${esc(ok === true ? okText : ok === false ? errText : 'Henüz bağlanmadı')}</span>${extra}${retry && ok === false ? '<button class="btn" type="button" data-act="restartCh">Yeniden bağlan</button>' : ''}</div>`;

  // Satir: sol baslik + gri aciklama, sag kontrol (genis editorler altta tam genislik). id: setting-field-<id>
  // Anahtar nereden alinir: etiketin yanindaki ? isaretinin ustune gelince (ya da odaklaninca) adimlar gorunur
  const YARDIM = {
    'llm.anthropicKey': ['console.anthropic.com\'a gir.', 'Settings → API Keys → Create Key.', 'Kullanım ücretli: Billing\'den kredi yükle.', 'Anahtar bir kez gösterilir; hemen kopyala.'],
    'llm.openaiKey': ['platform.openai.com\'a gir.', 'API keys → Create new secret key.', 'Kullanım ücretli: Billing\'den kredi yükle.', 'ChatGPT aboneliği bunun yerine geçmez; onun için sağlayıcıda ChatGPT\'yi seç.'],
    'llm.geminiKey': ['aistudio.google.com\'a Google hesabınla gir.', 'Get API key → Create API key.', 'Ücretsiz kullanım hakkı vardır.'],
    'llm.ollamaKey': ['ollama.com\'da hesap aç.', 'Settings → Keys → Add.', 'Bilgisayarındaki Ollama için gerekmez.'],
    'web.braveKey': ['brave.com/search/api\'de hesap aç.', 'Bir plan seç.', 'API Keys\'ten anahtarı kopyala.'],
    'voice.elevenKey': ['elevenlabs.io\'da hesap aç.', 'Sol altta profil → API Keys → Create.', 'Ücretsiz planla başlayabilirsin.'],
    'telegram.token': ['Telegram\'da @BotFather\'ı aç.', '/newbot yaz; bota bir ad ve kullanıcı adı ver.', 'Verdiği anahtarı buraya yapıştır.'],
    'discord.token': ['discord.com/developers/applications\'a gir.', 'New Application → soldan Bot.', 'Reset Token → kopyala, buraya yapıştır.'],
    'email.password': ['Google Hesabı → Güvenlik.', '2 Adımlı Doğrulama açık olmalı.', '"Uygulama şifreleri"nden yeni şifre oluştur.', '16 haneli şifreyi buraya yapıştır.'],
    'calendar.icalUrl': ['Google Takvim → Ayarlar.', 'Soldan takvimini seç.', '"iCal biçiminde gizli adres"i kopyala.'],
    'arama.token': ['console.twilio.com\'a gir.', 'Ana sayfada Account Info bölümü.', 'Auth Token\'ı göster ve kopyala.'],
    'mcp.anahtarlar': ['Anahtarı sunucunun kendi sitesi verir.', 'Ör. GitHub: Settings → Developer settings → Personal access tokens.'],
  };
  const yardimHtml = (id) => (YARDIM[id] ? `<button type="button" class="yardim" aria-label="Nasıl alınır?">?<span class="yardim-bal" role="tooltip"><b>Nasıl alınır?</b><ol>${YARDIM[id].map((x) => `<li>${esc(x)}</li>`).join('')}</ol></span></button>` : '');

  function row(id, label, desc, ctl, o = {}) {
    const d = [desc, o.locked ? '(.env dosyasında tanımlı)' : ''].filter(Boolean).join(' ');
    return `<div class="row-s sf${o.wide ? ' stack' : ''}${o.cls ? ` ${o.cls}` : ''}${o.locked ? ' locked' : ''}" id="setting-field-${esc(id)}" data-field="${esc(id)}"><div class="lbl"><b>${esc(label)}${yardimHtml(id)}</b>${d ? `<small>${esc(d)}</small>` : ''}<div class="sf-err" role="alert"></div>${o.warn ? `<div class="sf-warn">${esc(o.warn)}</div>` : ''}</div>${ctl ? `<div class="sf-ctl${o.ta ? ' sf-ctl-ta' : ''}">${ctl}</div>` : ''}</div>`;
  }

  const EMAIL_PRESETS = {
    gmail: { name: 'Gmail', imapHost: 'imap.gmail.com', imapPort: 993, smtpHost: 'smtp.gmail.com', smtpPort: 465, hint: 'Google Hesabı → Güvenlik → 2 Adımlı Doğrulama açıkken "Uygulama şifreleri"nden bir şifre oluştur.' },
    outlook: { name: 'Outlook', imapHost: 'outlook.office365.com', imapPort: 993, smtpHost: 'smtp.office365.com', smtpPort: 587, hint: 'Microsoft hesabında IMAP açık olmalı; iki adımlı doğrulama varsa uygulama şifresi kullan.' },
    yandex: { name: 'Yandex', imapHost: 'imap.yandex.com', imapPort: 993, smtpHost: 'smtp.yandex.com', smtpPort: 465, hint: 'Yandex Mail ayarlarından IMAP erişimini ve uygulama şifresini aç.' },
    icloud: { name: 'iCloud', imapHost: 'imap.mail.me.com', imapPort: 993, smtpHost: 'smtp.mail.me.com', smtpPort: 587, hint: 'appleid.apple.com → Uygulamaya özel parolalar.' },
  };

  // ---------- gorunum (gardirop) ----------
  // Cizim sunucuyla ayni modulden gelir (/wardrobe.js). LOOK (app.js): sunucudaki durum; lookDraft: sahibin denedigi
  let WR = null;
  let lookDraft = null;
  let lookTab = 'kapuson';
  // Sahibi giydirip kaydedince fikri: { since, wait, text }. Sohbete gitmeden Gorunum ekraninda gorunur.
  let lookOpinion = null;
  const lookBase = () => ({ ...LOOK.giyili, tilsim: LOOK.tilsim });
  const lookChangeText = (d) => {
    const base = lookBase();
    const tilsim = d.tilsim !== base.tilsim;
    const kiyafet = Object.keys(LOOK.giyili).some((k) => d[k] !== base[k]);
    return tilsim && kiyafet ? 'Kıyafet ve tılsım' : tilsim ? 'Tılsım rengi' : 'Seçtiğin kıyafet';
  };
  function catchOpinion() {
    if (!lookOpinion?.wait || !S) return;
    const m = S.messages.filter((x) => x.role === 'seneschal' && x.ts >= lookOpinion.since).at(-1);
    if (m) { lookOpinion = { text: m.text, since: lookOpinion.since }; if (dlg.open && ST.sec === 'gorunum-karakter') renderBody(); }
    else if (Date.now() - lookOpinion.since > 3 * 60e3) lookOpinion = null; // cevap gelmediyse bekleme yazisi kalmasin
  }
  import('/wardrobe.js').then((m) => { WR = m; if (dlg.open && ST.sec === 'gorunum-karakter') renderBody(); }).catch(() => {});
  const LOOK_TABS = [['kapuson', 'Kapüşon'], ['kapusonRenk', 'Kapüşon rengi'], ['ust', 'Üst'], ['ustRenk', 'Üst rengi'], ['aksesuar', 'Aksesuar'], ['tilsim', 'Tılsım']];
  const TILSIM_AD = { kor: 'Kor', altin: 'Altın', ay: 'Ay', deniz: 'Deniz', zumrut: 'Zümrüt', mor: 'Mor', gul: 'Gül', kan: 'Kan' };
  let figN = 0;
  const fig = (o, g, cls = '') => `<svg class="${cls}" viewBox="-4 -6 72 92" aria-hidden="true">${WR.renderFigure({ tilsim: LOOK?.tilsim, ...o }, g, `f${++figN}`)}</svg>`;
  const swatch = (sel, pick, bg, name) => `<button class="lookswatch${sel ? ' sel' : ''}"${SettingsNav.pressed(sel)} data-pick="${pick}" title="${esc(name)}"><i style="background:${bg}"></i><span>${esc(name)}</span></button>`;
  // Ozel renk: hazir paletlerin disinda istedigin renk (tarayicinin renk secicisi)
  const customSwatch = (cur, isSel) => `<label class="lookswatch custom${isSel ? ' sel' : ''}" title="İstediğin renk"><i style="background:${WR.isHex(cur) ? cur : 'conic-gradient(#f44, #fd4, #4d6, #4cf, #a6f, #f44)'}"></i><span>Özel</span><input type="color" data-custom value="${WR.isHex(cur) ? cur : '#888888'}"></label>`;
  const lookLead = () => (!WR || !LOOK ? 'Yükleniyor…' : !LOOK.cinsiyet ? `${esc(S?.kimlik?.ad || 'Seneschal')}'un görünümü. Kıyafetini kendisi seçer ya da sen seçersin.` : 'Kıyafetini kendisi seçer ya da sen seçersin.');
  function lookSection() {
    if (!WR || !LOOK) return '';
    const ad = esc(S?.kimlik?.ad || 'Seneschal');
    if (!LOOK.cinsiyet) {
      const ornek = { erkek: WR.VARSAYILAN, kadin: { kapuson: 'fiyonk', kapusonRenk: 'lavanta', ust: 'hirka', ustRenk: 'krem', aksesuar: 'yok' } };
      return `<div class="lookgender">${['erkek', 'kadin'].map((g) => `<button data-gender="${g}">${fig(ornek[g], g)}<span>${g === 'kadin' ? 'Kadın' : 'Erkek'}</span></button>`).join('')}</div>`;
    }
    const g = LOOK.cinsiyet;
    const d = lookDraft || lookBase();
    const changed = Boolean(lookDraft) && JSON.stringify(lookDraft) !== JSON.stringify(lookBase());
    const b = LOOK.bugun;
    const who = !b ? 'Henüz bir şey seçmedi.' : b.kim === 'sahip' ? 'Bugün sen giydirdin.' : `${ad} seçti${b.gun ? ` (${b.gun})` : ''}${b.neden ? `: “${esc(b.neden)}”` : '.'}`;
    const items = lookTab === 'kapuson' ? WR.hoods(g) : lookTab === 'ust' ? WR.UST : lookTab === 'aksesuar' ? WR.AKSESUAR : null;
    let grid;
    if (items) grid = items.map((x) => `<button class="lookitem${d[lookTab] === x.id ? ' sel' : ''}"${SettingsNav.pressed(d[lookTab] === x.id)} data-pick="${x.id}" title="${esc(x.ad)}">${fig({ ...d, [lookTab]: x.id }, g)}<span>${esc(x.ad)}</span></button>`).join('');
    else if (lookTab === 'tilsim') {
      const t = d.tilsim;
      const glow = (c) => `radial-gradient(circle, #fff 0, ${c} 38%, color-mix(in srgb, ${c} 25%, transparent) 72%)`;
      grid = Object.entries(WR.TILSIM).map(([k, c]) => swatch(t === c, c, glow(c), TILSIM_AD[k] || k)).join('') + customSwatch(Object.values(WR.TILSIM).includes(t) ? null : t, !Object.values(WR.TILSIM).includes(t));
    } else {
      const cur = d[lookTab];
      grid = Object.entries(WR.RENK).map(([k, r]) => swatch(cur === k, k, `linear-gradient(135deg, ${r.c2}, ${r.c1} 55%, ${r.c3})`, r.ad)).join('') + customSwatch(WR.isHex(cur) ? cur : null, WR.isHex(cur));
    }
    return `<div class="lookhead">${fig(d, g, 'lookbig')}<div><div class="lookwho">${changed ? 'Önizleme: henüz kaydetmedin.' : who}</div>
      ${lookOpinion ? `<div class="lookopinion${lookOpinion.wait ? ' wait' : ''}"><b>${ad}</b> ${lookOpinion.wait ? 'ne düşündüğünü söylüyor…' : esc(lookOpinion.text)}</div>` : ''}
      <div class="actions">${changed ? '' : '<button class="btn" data-act="lookChoose">Kendin seç</button>'}</div>
      <div class="row-s lookauto" id="setting-field-look-auto"><div class="lbl"><b>Her sabah kendisi seçsin</b></div>${toggleBtn('data-act="lookAuto"', LOOK.otomatik)}</div>
      <button class="linkbtn" data-act="lookGender">${g === 'kadin' ? 'Erkek' : 'Kadın'} figüre geç</button></div></div>
    <div class="looktabs">${LOOK_TABS.map(([k, t]) => `<button class="${k === lookTab ? 'sel' : ''}"${SettingsNav.pressed(k === lookTab)} data-looktab="${k}">${t}</button>`).join('')}</div>
    <div class="lookgrid${items ? '' : ' swatches'}">${grid}</div>
    ${changed ? `<div class="looksave"><span>${lookChangeText(d)} henüz kaydedilmedi.</span><button class="btn" data-act="lookReset">Vazgeç</button><button class="btn primary" data-act="lookWear">Kaydet</button></div>` : ''}`;
  }

  // ---------- WhatsApp: okumayacagi sohbetler ----------
  // Liste sayfadan gelir; engellenen sohbetin mesajlari ona hic ulasmaz.
  let WA_CHATS = null;
  // Mahremiyet kapisinin raporu (/api/kapi): sadece sayilar, kim ya da ne yok
  let KAPI = null;
  const kapiText = () => (KAPI && KAPI.kisi ? (KAPI.hafta ? `Son 7 günde kapıda ${KAPI.hafta} şey atıldı (bugün ${KAPI.bugun}); içerikleri hiçbir yere yazılmadı.` : 'Son 7 günde kapıya takılan bir şey olmadı.') : '');
  let waQuery = '';
  function waRows() {
    const blocked = ST.CFG.settings.whatsapp?.blocked || [];
    const list = WA_CHATS?.chats || [];
    const q = waQuery.toLocaleLowerCase('tr');
    const shown = list.filter((c) => !q || String(c.name).toLocaleLowerCase('tr').includes(q));
    // Engelliler hep ustte; listede olmayanlar da (ad degismis, sohbet silinmis) gorunur
    const extra = blocked.filter((b) => !list.some((c) => c.id === b.id)).map((b) => ({ ...b, blocked: true, gone: true }));
    const rows = [...extra, ...shown.filter((c) => c.blocked), ...shown.filter((c) => !c.blocked).slice(0, 60)];
    const r = (c) => `<div class="row-s"><div class="lbl"><b>${esc(c.name || '?')}</b><small>${c.gone ? 'listede yok' : c.isGroup ? 'grup' : 'kişi'}${c.blocked ? ' · okumuyor' : ''}</small></div>${toggleBtn(`data-wablock="${esc(c.id)}" data-waname="${esc(c.name || '')}"`, c.blocked)}</div>`;
    return WA_CHATS ? (rows.length ? rows.map(r).join('') : '<div class="row-s"><span class="why">Eşleşen sohbet yok.</span></div>') : '<div class="row-s"><span class="why">Sohbetler yükleniyor…</span></div>';
  }
  // Misafirler (mind/misafir.js): seviye ve engel; son yazismalar acilir
  let MISAFIR = null;
  const SEVIYE = [['yabanci', 'Yabancı'], ['tanidik', 'Tanıdık'], ['yakin', 'Yakın']];
  function misafirHtml() {
    if (!MISAFIR) return '<div class="card"><div class="row-s"><span class="why">Yükleniyor…</span></div></div>';
    if (!MISAFIR.misafirler.length) return '<div class="card"><div class="row-s"><span class="why">Henüz kimse yazmadı.</span></div></div>';
    const satir = (m) => `<div class="row-s"><div class="lbl"><b>${esc(m.ad)}</b><small>${m.kanal === 'discord' ? 'Discord' : 'Telegram'}${m.kullanici ? ` · @${esc(m.kullanici)}` : ''}${m.engel ? ' · engelli' : ''}</small></div><div class="seg">${SEVIYE.map(([v, t]) => `<button type="button" data-misafir="${esc(m.anahtar)}" data-seviye="${v}" class="${m.seviye === v ? 'sel' : ''}">${t}</button>`).join('')}</div>${toggleBtn(`data-misafirengel="${esc(m.anahtar)}" title="Engelle"`, m.engel)}</div>${m.sohbet.length ? `<details class="misafir-sohbet"><summary>Son yazışma</summary>${m.sohbet.map((x) => `<p class="note"><b>${x.rol === 'misafir' ? esc(m.ad) : 'Seneschal'}:</b> ${esc(x.metin)}</p>`).join('')}</details>` : ''}`;
    return `<h3 style="margin-top:22px">Yazanlar</h3><div class="card">${MISAFIR.misafirler.map(satir).join('')}</div>`;
  }
  function waChatsHtml() {
    const st = S?.status || {};
    if (!ST.CFG.settings.whatsapp?.enabled || !st.whatsapp?.ok) return '';
    const n = (ST.CFG.settings.whatsapp?.blocked || []).length;
    return `<h3 style="margin-top:22px" id="setting-field-wa-blocked">Okumayacağı sohbetler</h3><p class="note">Açtığın kişilerin mesajları ona hiç ulaşmaz; okuyup görmezden gelmez, hiç görmez. Kural her yerde geçerli: bu sohbet, onun yazdığı gruplar, Windows bildirimleri (her uygulama) ve aynı addan gelen e-postalar. Olay olmaz, dosya inmez, istesen de okuyamaz. Ekran görüntüsü istersen ekranda ne varsa onu görür. ${n ? `Şu an ${n} sohbet kapalı.` : ''} <span id="kapiRapor">${kapiText()}</span></p>
    <div class="card"><div class="row-s"><input id="waSearch" type="text" placeholder="Sohbet ara…" value="${esc(waQuery)}" style="width:100%"></div><div id="waChatRows">${waRows()}</div></div>`;
  }
  function waHead() {
    const st = S?.status || {};
    const w = st.whatsapp || {};
    const warn = '<div class="warnbox"><b>Dikkat:</b> Bu bağlantı resmi değil (WhatsApp Web üzerinden çalışır). WhatsApp bu tür bağlantıları tespit edip numarayı engelleyebilir. Riski azaltmak için Seneschal mesajları okur; göndermek her zaman yetki kapısından geçer (varsayılan gölge: sen "yap" demedikçe tek mesaj gitmez; günde en fazla 3).</div>';
    let body;
    if (!ST.CFG.settings.whatsapp?.enabled) body = `${statusbar(null, '', '')}<div class="actions"><button class="btn primary" data-act="waStart">Bağla</button></div>`;
    else if (w.ok) body = `${statusbar(true, `Bağlı${w.me ? ` · ${w.me}` : ''}`, '')}<div class="actions"><button class="btn danger" data-act="waLogout">Cihaz bağlantısını kaldır</button></div>`;
    else {
      const wait = w.syncing ? '<div class="qr"><p>Eşleşti; sohbetler yükleniyor…</p></div>' : w.qrImg
        ? `<div class="qr"><img src="${esc(w.qrImg)}" alt="WhatsApp QR kodu"><p>Telefonunda WhatsApp → Ayarlar → Bağlı cihazlar → Cihaz bağla, sonra bu kodu okut. Kod kendiliğinden yenilenir; eşleşince bu ekran değişir.</p></div>`
        : `<div class="qr"><p>${w.error ? `${esc(w.error)}<br>Birazdan kendiliğinden yeniden deneyecek…` : 'QR kodu hazırlanıyor (ilk seferde 10-20 saniye sürebilir)…'}</p></div>`;
      body = `${statusbar(w.error ? false : null, '', w.error || '', '', true)}${wait}<div class="actions"><button class="btn" data-act="waCancel">Vazgeç</button></div>`;
    }
    return `<div id="setting-field-wa-connection">${warn}${body}</div>`;
  }

  // ---------- sema ----------
  const modelLike = (p, label, where, ph, def) => [
    { key: `llm.${p}Key`, type: 'secret', label: `${label} anahtarı`, desc: where, placeholder: ph, show: (c) => c.llm.provider === p },
    { key: `llm.${p}Model`, type: 'text', suggest: true, label: `${label} sohbet modeli`, desc: `Seninle konuşma ve görseller (boş: ${def}). Anahtarı kaydedince hesabındaki modeller listelenir.`, placeholder: def, show: (c) => c.llm.provider === p },
    { key: `llm.${p}CodeModel`, type: 'text', suggest: true, label: `${label} kodlama modeli`, desc: 'Kodla ilgili sorularda kullanılır (boş: sohbet modeli).', placeholder: 'sohbet modeli', show: (c) => c.llm.provider === p },
    { key: `llm.${p}FastModel`, type: 'text', suggest: true, label: `${label} arka plan modeli`, desc: 'Arka plan işleri için; ucuz bir model yeter (boş: sohbet modeli).', placeholder: 'sohbet modeli', show: (c) => c.llm.provider === p },
  ];

  const GEL = 'gelismis';
  const TZ_LIST = ['Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Madrid', 'Europe/Rome', 'Europe/Athens', 'Europe/Moscow', 'Asia/Dubai', 'Asia/Baku', 'Asia/Tbilisi', 'Asia/Tehran', 'Asia/Kolkata', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'UTC', 'America/Sao_Paulo', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'];
  const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
  function tzOptions(c) {
    const cur = getv(c, 'genel.saatDilimi');
    const out = TZ_LIST.map((z) => [z, z === 'Europe/Istanbul' ? 'Europe/Istanbul (Türkiye)' : z]);
    const b = browserTz();
    if (b && !TZ_LIST.includes(b)) out.splice(1, 0, [b, `${b} (bu tarayıcının bölgesi)`]);
    else if (b) { const i = out.findIndex(([z]) => z === b); if (i >= 0) out[i][1] = `${b} (bu tarayıcının bölgesi)`; }
    if (cur && !out.some(([z]) => z === cur)) out.push([cur, cur]);
    return out;
  }
  // Saglayicilar: acilir liste (yan yana dugmeler dar ekranda sarilip ust uste biniyordu) ve kayitli olanlarin duz listesi
  const SAG_AD = { ollama: 'Ollama', chatgpt: 'ChatGPT aboneliği', copilot: 'GitHub Copilot', openai: 'OpenAI API', anthropic: 'Claude API', gemini: 'Gemini API' };
  // Abonelikle giris yapilanlar (anahtar yok; izin sunucuda sifreli)
  const OAUTH = { chatgpt: { ad: 'ChatGPT', yer: 'ChatGPT aboneliğin' }, copilot: { ad: 'GitHub', yer: 'Copilot aboneliğin' } };
  const oaDurum = (p) => ST.CFG?.oauth?.[p] || { durum: 'yok' };
  const sagKayitli = (p) => { const cs = ST.CFG?.settings?.llm || {}; return p === 'ollama' || (OAUTH[p] ? oaDurum(p).durum === 'bagli' : Boolean(cs[`${p}Key`]?.set)); };
  const sagDurum = (p) => { const cs = ST.CFG?.settings?.llm || {}; if (OAUTH[p]) return sagKayitli(p) ? 'giriş yapıldı' : 'giriş gerekli'; return p === 'ollama' ? (/:cloud$/i.test(String(cs.ollamaModel || '')) ? 'bulut modeli' : 'bu bilgisayarda') : sagKayitli(p) ? 'anahtar kayıtlı' : 'anahtar gerekli'; };
  // Giris kutusu: cihaz kodu gosterilir, sahibi tarayicida onaylar; Seneschal sifreyi gormez
  let oaIzle = null;
  function oauthHtml(p) {
    const d = oaDurum(p);
    const a = OAUTH[p].ad;
    clearTimeout(oaIzle);
    if (d.durum === 'bekliyor') {
      oaIzle = setTimeout(async () => { if (!dlg.open) return; try { const s = await api('/api/oauth'); if (s?.[p]?.durum !== 'bekliyor') await reopen(); else oauthHtml(p); } catch { /* */ } }, 3000);
      return `<div class="qr"><p>Bu adresi aç ve kodu gir:<br><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url)}</a></p><p><code class="sf-mask" style="font-size:1.4em;letter-spacing:.12em;white-space:nowrap">${esc(d.kod)}</code></p></div><div class="actions"><button class="btn" type="button" data-act="oaKopya" data-kod="${esc(d.kod)}">Kodu kopyala</button><button class="btn" type="button" data-act="oaVazgec" data-p="${esc(p)}">Vazgeç</button></div>`;
    }
    if (d.durum === 'bagli') return `${statusbar(true, `Giriş yapıldı${d.email ? ` · ${d.email}` : ''}`, '')}<div class="actions"><button class="btn danger" type="button" data-act="oaCikis" data-p="${esc(p)}">Çıkış yap</button></div>`;
    return `${d.durum === 'hata' ? statusbar(false, '', d.hata || 'Giriş olmadı') : ''}<div class="actions"><button class="btn primary" type="button" data-act="oaBasla" data-p="${esc(p)}">${esc(a)} ile giriş yap</button></div>`;
  }
  // Guncelleme satiri (Hakkinda): durum ve tek dugme. Kurulu uygulamada pet indirir, "Simdi kur" kurar.
  function guncellemeHtml() {
    const g = ST.CFG?.guncelleme;
    if (!g) return '';
    const dene = '<button class="btn" type="button" data-act="gnDenetle">Denetle</button>';
    if (g.acik === false) return '';
    if (g.durum === 'var') {
      if (g.paket && g.pet?.durum === 'hazir') return `${statusbar(true, `Seneschal ${esc(g.son)} hazır.`, '')}<div class="actions"><button class="btn primary" type="button" data-act="gnKur">Şimdi kur</button></div>`;
      if (g.paket && g.pet?.durum === 'indiriliyor') return statusbar(true, `Seneschal ${esc(g.son)} iniyor${g.pet.yuzde != null ? ` (%${g.pet.yuzde})` : ''}.`, '');
      return `${statusbar(true, `Seneschal ${esc(g.son)} çıktı.`, '')}<div class="actions">${g.url ? `<a class="btn primary" href="${esc(g.url)}" target="_blank" rel="noopener">İndir</a>` : ''}${dene}</div>`;
    }
    if (g.durum === 'guncel') return `${statusbar(true, 'Güncel.', '')}<div class="actions">${dene}</div>`;
    if (g.durum === 'hata') return `${statusbar(false, '', 'Denetlenemedi.')}<div class="actions">${dene}</div>`;
    return `<div class="actions">${dene}</div>`;
  }
  const providerOptions = () => Object.keys(SAG_AD).map((p) => [p, `${SAG_AD[p]} · ${sagDurum(p)}`]);
  function kayitliSaglayicilar(c) {
    const cur = getv(c, 'llm.provider');
    const list = Object.keys(SAG_AD).filter(sagKayitli);
    return `<div class="sag-list">${list.map((p) => `<div class="sag-row"><span class="sag-ad">${esc(SAG_AD[p])}</span><span class="sag-durum">${esc(sagDurum(p))}</span>${p === cur ? '<span class="chip gold">kullanılıyor</span>' : `<button class="btn" type="button" data-act="saglayiciSec" data-p="${esc(p)}">Bunu kullan</button>`}</div>`).join('')}</div>`;
  }
  function backupOptions(c) {
    const cs = ST.CFG?.settings?.llm || {};
    const main = getv(c, 'llm.provider');
    const names = SAG_AD;
    const cur = getv(c, 'model.yedek');
    const out = [['', 'Yok']];
    for (const p of Object.keys(SAG_AD)) {
      if (p === main) continue;
      if (p === 'ollama' || (OAUTH[p] ? sagKayitli(p) : cs[`${p}Key`]?.set)) out.push([p, p === 'ollama' && /:cloud$/i.test(String(cs.ollamaModel || '')) ? `${names[p]} (bulut)` : names[p]]);
    }
    if (cur && !out.some(([v]) => v === cur)) out.push([cur, `${names[cur] || cur} (${OAUTH[cur] ? 'giriş yok' : 'anahtarı yok'})`]);
    return out;
  }

  // Iki seviyeli menu: her giris bir SAYFA. `ust` verilmisse o ana basligin alt sayfasi, verilmemisse kendisi ana baslik (duz).
  // Ana baslik adi/ikonu SET_TOPS'ta. Alan tanimlari (key, kural, etiket) degismez; yalnizca hangi sayfada cizildikleri.
  const SET_TOPS = {
    model: { label: 'Model', icon: 'model' },
    sohbet: { label: 'Sohbet', icon: 'sohbet' },
    gorunum: { label: 'Görünüm', icon: 'gorunum' },
    ses: { label: 'Ses', icon: 'ses' },
    kanallar: { label: 'Kanallar', icon: 'kanallar' },
  };
  const ML = [...modelLike('openai', 'OpenAI', 'platform.openai.com → API keys.', 'sk-…', 'gpt-5.5'), ...modelLike('gemini', 'Gemini', 'aistudio.google.com → Get API key.', 'AIza…', 'gemini-3.6-flash')];
  const modelDatalist = () => `<datalist id="ollamaModels">${(S?.status?.model?.models || []).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
  // Yedekler (Veri): liste sunucudan; satirda ne oldugu ve ne zaman alindigi
  const YEDEK_TUR = { gunluk: () => 'Günlük', surum: (y) => (y.surum ? `${y.surum} güncellenmeden önce` : 'Güncellemeden önce'), sifirlama: () => 'Sıfırlamadan önce', geri: () => 'Geri yüklemeden önce' };
  const yedekZamani = (ts) => new Date(ts).toLocaleString((globalThis.Dil?.yerel || 'tr-TR'), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  let YEDEKLER = null;
  function yedekHtml() {
    const l = YEDEKLER || [];
    const satir = l.map((y) => `<div class="row-s"><div class="lbl"><b>${esc((YEDEK_TUR[y.tur] || YEDEK_TUR.gunluk)(y))}</b><small>${esc(yedekZamani(y.ts))}</small></div><button class="btn" type="button" data-act="yedekGeri" data-id="${esc(y.id)}" aria-label="${esc(yedekZamani(y.ts))} yedeğini geri yükle">Geri yükle</button></div>`).join('');
    return `<h3 style="margin-top:22px" id="setting-field-yedekler">Yedekler</h3><div class="card">${satir || `<div class="row-s"><span class="why">${YEDEKLER ? 'Henüz yedek yok.' : 'Yükleniyor…'}</span></div>`}</div>`;
  }
  const archivedHtml = () => '<h3 style="margin-top:22px" id="setting-field-archived">Arşivlenmiş oturumlar</h3><div class="card" id="setArchivedSessions"><div class="row-s"><span class="why">Arşivlenmiş sohbet yok.</span></div></div>';

  // Tum gizli alanlarin tek listesi (maskeli); her biri kendi sayfasina gider
  const secretList = () => [...FIELDS.values()].filter((f) => f.type === 'secret');
  function keysHtml() {
    const { primary, others } = SettingsNav.splitKeyRows(secretList(), ST.CUR);
    const one = (f) => {
      const v = getv(ST.CUR, f.key);
      const state = v?.set ? `<code class="sf-mask" title="Kayıtlı">${esc(v.hint || '••••')}</code>` : `<span class="why">${SettingsNav.keyState(false)}</span>`;
      const short = SettingsNav.keyShort(f.label);
      return row(`key-${f.key}`, short, SettingsNav.crumbText(navTree(), f.sec), `${state}<button class="btn" type="button" data-keygo="${esc(f.key)}" aria-label="${esc(short)}: ${v?.set ? 'düzenle' : 'ekle'}"><span class="keytxt">${v?.set ? 'Düzenle' : 'Ekle'}</span><span class="keychev" aria-hidden="true"> ›</span></button>`, { cls: 'keyrow' });
    };
    const more = others.length ? `<details class="keys-other"><summary>Diğer sağlayıcılar <span class="adv-n">${others.length}</span></summary><div class="card">${others.map(one).join('')}</div></details>` : '';
    return `<div class="card">${primary.map(one).join('')}</div>${more}`;
  }
  // Panelde ve masaustu uygulamasinda gercekten bagli kisayollar (public/app.js, sessions.js, settings.js, pet/main.js)
  const SHORTCUTS = [
    ['Ctrl + ,', 'Ayarları aç', 'Panel'],
    ['Ctrl + Shift + O', 'Yeni sohbet', 'Panel'],
    ['Enter', 'Mesajı gönder', 'Panel'],
    ['Shift + Enter', 'Mesajda yeni satır', 'Panel'],
    ['Esc', 'Açık pencereyi, menüyü ya da büyütülmüş görseli kapat', 'Panel'],
    ['Herhangi bir harf', 'Ayarlarda aramayı başlat (Esc aramayı temizler)', 'Ayarlar'],
    ['↓ / ↑', 'Arama sonuçlarında gezin', 'Ayarlar'],
    ['Ctrl + Alt + S', 'Masaüstü Seneschal penceresini göster ya da gizle', 'Masaüstü uygulaması'],
    ['Ctrl + Alt + Boşluk', 'Konuş: dinler, susunca durur, sesli cevap verir', 'Masaüstü uygulaması'],
  ];
  const shortcutsHtml = () => `<div class="card">${SHORTCUTS.map(([k, t, w], i) => row(`kisayol-${i}`, t, w, `<span class="keys">${k.split(' + ').map((x) => `<kbd>${esc(x)}</kbd>`).join('<i>+</i>')}</span>`)).join('')}</div>`;

  const SET_SCHEMA = [
    {
      id: 'genel', label: 'Genel', icon: 'genel',
      lead: () => `${esc(S?.kimlik?.ad || 'Henüz doğmadı')}${S?.kimlik?.dogum ? ` · ${dt(S.kimlik.dogum)} doğdu` : ''}${S?.kimlik?.neden ? `<br><i>“${esc(S.kimlik.neden)}”</i>` : ''}`,
      fields: [
        { type: 'custom', id: 'ad', label: 'Adı', desc: 'Değiştirirsen eski adını unutur; uyanma sözcüğünü yeniden öğret.', show: () => Boolean(S?.kimlik?.ad), render: () => `<input id="fAd" maxlength="12" placeholder="${esc(S?.kimlik?.ad || '')}" style="width:140px"><button class="btn" type="button" data-act="adDegistir">Değiştir</button>` },
        { type: 'custom', id: 'autostart', label: 'Windows açılınca başlat', desc: 'Pencere açmadan arka planda çalışır.', show: () => Boolean(ST.CFG.autostart?.supported), render: () => toggleBtn('data-act="autostart"', ST.CFG.autostart?.on) },
        { key: 'genel.dil', type: 'select', label: 'Dil', desc: 'Seneschal seninle bu dilde konuşur.', options: [['tr', 'Türkçe'], ['en', 'English']] },
        { key: 'genel.saatDilimi', type: 'select', seviye: GEL, options: tzOptions, label: 'Saat dilimi', desc: 'Saatleri ve hatırlatmaları hangi bölgeye göre hesaplasın.' },
      ],
    },
    {
      id: 'model-saglayici', ust: 'model', label: 'Sağlayıcı ve anahtar',
      lead: () => 'Ollama ücretsiz; ChatGPT aboneliğinle, diğerleri kendi anahtarınla.',
      head: () => { const m = S?.status?.model || {}; return `${statusbar(m.ok, `Bağlı · ${m.name || ''}`, m.error || 'Bağlantı yok', '<button class="btn" data-act="testModel">Modeli dene</button>')}${modelDatalist()}`; },
      foot: () => 'Anahtarlar şifreli saklanır, gösterilmez.',
      fields: [
        { key: 'llm.provider', type: 'select', label: 'Sağlayıcı', desc: 'Nerede düşüneceği. Anahtarı olmayanı seçince anahtar alanı açılır.', options: providerOptions },
        { type: 'custom', id: 'kayitli-saglayicilar', label: 'Kayıtlı sağlayıcılar', desc: 'Kullanıma hazır olanlar; tek tıkla geç.', render: () => kayitliSaglayicilar(ST.CUR) },
        { key: 'llm.ollamaKey', type: 'secret', label: 'Ollama API anahtarı', desc: 'İsteğe bağlı: hesap kullanımı ve kalan kredi için (ollama.com → Settings → Keys).', show: (c) => c.llm.provider === 'ollama' },
        { key: 'llm.ollamaUrl', type: 'text', label: 'Ollama adresi', desc: 'Genelde değiştirmen gerekmez.', show: (c) => c.llm.provider === 'ollama' },
        { type: 'custom', id: 'oauth-chatgpt', label: 'ChatGPT hesabı', desc: 'Aboneliğinle bağlanır; kota aboneliğinle ortak.', show: (c) => c.llm.provider === 'chatgpt', render: () => oauthHtml('chatgpt') },
        { type: 'custom', id: 'oauth-copilot', label: 'GitHub hesabı', desc: 'Copilot aboneliğinle bağlanır; kota aboneliğinle ortak.', show: (c) => c.llm.provider === 'copilot', render: () => oauthHtml('copilot') },
        { key: 'llm.anthropicKey', type: 'secret', label: 'Claude anahtarı', desc: 'console.anthropic.com → “API Keys”.', placeholder: 'sk-ant-…', show: (c) => c.llm.provider === 'anthropic' },
        ...ML.filter((f) => f.type === 'secret'),
      ],
    },
    {
      id: 'model-modeller', ust: 'model', label: 'Modeller',
      lead: () => 'Sohbet, kod, görme ve arka plan işleri için hangi model kullanılsın.',
      head: modelDatalist,
      fields: [
        { key: 'llm.ollamaModel', type: 'text', suggest: true, label: 'Sohbet modeli', desc: 'Seninle konuşurken; araç kullanabilen güçlü bir model.', show: (c) => c.llm.provider === 'ollama' },
        { key: 'llm.ollamaCodeModel', type: 'text', suggest: true, label: 'Kodlama modeli', desc: 'Kodla ilgili bir şey sorunca otomatik geçer (boş: sohbet modeli).', placeholder: 'sohbet modeli', show: (c) => c.llm.provider === 'ollama' },
        { key: 'llm.ollamaVisionModel', type: 'text', suggest: true, label: 'Görme modeli', desc: 'Görsel gönderdiğinde kullanılır; görsel destekli olmalı (ör. glm-5.3-flash).', placeholder: 'glm-5.3-flash:cloud', show: (c) => c.llm.provider === 'ollama' },
        { key: 'llm.ollamaFastModel', type: 'text', suggest: true, label: 'Arka plan modeli', desc: 'Arka plan işleri için; ucuz bir model yeter (boş: sohbet modeli).', placeholder: 'sohbet modeli', show: (c) => c.llm.provider === 'ollama' },
        { key: 'llm.deepModel', type: 'text', label: 'Derin düşünme modeli', desc: 'Kararlar ve konuşma için.', show: (c) => c.llm.provider === 'anthropic' },
        { key: 'llm.fastModel', type: 'text', label: 'Hızlı bakış modeli', desc: 'Gelen her şeye ilk bakış için.', show: (c) => c.llm.provider === 'anthropic' },
        ...ML.filter((f) => f.type !== 'secret'),
        { key: 'llm.chatgptModel', type: 'text', suggest: true, label: 'ChatGPT sohbet modeli', desc: 'Boş: gpt-6.2-sol.', placeholder: 'gpt-6.2-sol', show: (c) => c.llm.provider === 'chatgpt' },
        { key: 'llm.chatgptCodeModel', type: 'text', suggest: true, label: 'ChatGPT kodlama modeli', desc: 'Boş: sohbet modeli.', placeholder: 'sohbet modeli', show: (c) => c.llm.provider === 'chatgpt' },
        { key: 'llm.copilotModel', type: 'text', suggest: true, label: 'Copilot sohbet modeli', desc: 'Boş: claude-sonnet-5.5.', placeholder: 'claude-sonnet-5.5', show: (c) => c.llm.provider === 'copilot' },
        { key: 'llm.copilotCodeModel', type: 'text', suggest: true, label: 'Copilot kodlama modeli', desc: 'Boş: sohbet modeli.', placeholder: 'sohbet modeli', show: (c) => c.llm.provider === 'copilot' },
        { key: 'llm.copilotFastModel', type: 'text', suggest: true, label: 'Copilot arka plan modeli', desc: 'Boş: gpt-4.1 (ek ücretli istek saymaz).', placeholder: 'gpt-4.1', show: (c) => c.llm.provider === 'copilot' },
        { key: 'llm.chatgptFastModel', type: 'text', suggest: true, label: 'ChatGPT arka plan modeli', desc: 'Boş: sohbet modeli.', placeholder: 'sohbet modeli', show: (c) => c.llm.provider === 'chatgpt' },
      ],
    },
    {
      id: 'model-davranis', ust: 'model', label: 'Düşünme',
      lead: () => 'Ne kadar derin düşüneceği ve model ulaşılamazsa ne yapacağı.',
      fields: [
        { key: 'model.dusunme', type: 'select', seg: true, label: 'Düşünme düzeyi', desc: 'Derin daha iyi ama yavaş ve pahalı.', options: [['hizli', 'Hızlı'], ['normal', 'Normal'], ['derin', 'Derin']] },
        { key: 'model.yedek', type: 'select', options: backupOptions, label: 'Yedek model', desc: 'Ana model yoksa buna geçer; ücretli olabilir.' },
        { key: 'model.zamanAsimiSn', type: 'number', min: 30, max: 600, int: true, strict: true, seviye: GEL, label: 'Cevap bekleme süresi (sn)', desc: 'Yavaş modellerde artır; tüm bekleme sürelerini orantılı uzatır.' },
        { key: 'model.adimSiniri', type: 'number', min: 2, max: 24, int: true, strict: true, seviye: GEL, label: 'Bir istekte en fazla adım', desc: 'Tek bir isteği çözmek için en çok kaç şey denesin.' },
        { key: 'model.kodaGec', type: 'toggle', seviye: GEL, label: 'Kod sorularında kodlama modeline geç', desc: 'Kodla ilgili sorularda kodlama için ayarlı modeli kullanır.' },
      ],
    },
    {
      id: 'sohbet-davranis', ust: 'sohbet', label: 'Davranış',
      lead: () => 'Nasıl konuştuğu ve ne sıklıkla kendiliğinden yazdığı.',
      fields: [
        { key: 'genel.ekNot', type: 'textarea', rows: 4, counter: 800, label: 'Ona ek talimat', desc: "Tonunu ve davranışını kendi cümlelerinle yönlendir (ör. 'daha kısa yaz'). Yetki sınırlarını değiştirmez.", placeholder: 'ör. Daha kısa yaz, bana "sen" diye hitap et.' },
        { key: 'bildirim.saatteEnFazla', type: 'number', min: 1, max: 20, int: true, strict: true, label: 'Saatte en fazla kendiliğinden mesaj', desc: 'Sen yazmadan bir saatte en çok bu kadar mesaj atar.' },
        { key: 'oturum.araSaat', type: 'number', min: 1, max: 48, int: true, strict: true, seviye: GEL, label: 'Yeni konuşma aralığı (saat)', desc: 'Bu kadar saat sessizlikten sonra yazarsan yeni bir konuşma başlar.' },
      ],
    },
    {
      id: 'sohbet-ekler', ust: 'sohbet', label: 'Ekler',
      lead: () => 'Sohbete ve kanallara gelen dosyalar.',
      fields: [{ key: 'kanal.dosyaSinirMb', type: 'number', min: 1, max: 200, int: true, strict: true, seviye: GEL, label: 'En büyük dosya boyutu (MB)', desc: 'Bundan büyük dosyaları indirmez.' }],
    },
    {
      id: 'gorunum-tema', ust: 'gorunum', label: 'Tema',
      lead: () => 'Panelin renkleri. Bu tarayıcıda hatırlanır.',
      fields: [
        { type: 'custom', id: 'theme', label: 'Tema', desc: 'Sistem, koyu ya da açık.', render: () => `<div class="seg">${[['auto', 'Sistem'], ['dark', 'Koyu'], ['light', 'Açık']].map(([v, t]) => `<button type="button" data-theme="${v}" class="${store.get('theme', 'auto') === v ? 'sel' : ''}">${t}</button>`).join('')}</div>` },
      ],
    },
    {
      id: 'gorunum-karakter', ust: 'gorunum', label: 'Karakter',
      lead: lookLead, fields: [], custom: lookSection,
      items: () => [{ id: 'look-auto', label: 'Her sabah kendisi seçsin', desc: 'Kıyafetini her sabah kendisi seçer.' }],
    },
    {
      id: 'gorunum-efekt', ust: 'gorunum', label: 'Efektler',
      lead: () => 'Düşünürken ve yazarken panelin kenarındaki ışık.',
      fields: [
        { type: 'custom', id: 'look-fx', label: 'Panel efektleri', desc: 'Düşünürken kenarlar tılsım renginde nefes alır.', render: () => toggleBtn('data-act="lookFx"', !fxOff()) },
      ],
    },
    {
      id: 'calisma', label: 'Çalışma alanı', icon: 'calisma',
      lead: () => 'Hangi klasörleri izlediği ve hangi dosyaları görmezden geldiği.',
      fields: [
        { key: 'watchDirs', type: 'list', multiline: true, rows: 4, label: 'İzlenen klasörler', desc: () => `Her satıra bir klasör. Boş bırakılırsa İndirilenler, Masaüstü ve Belgeler. Şu an: ${(S?.dirs || []).map((d) => d.split(/[\\/]/).pop()).join(', ') || '—'}` },
        { key: 'web.braveKey', type: 'secret', label: 'Arama anahtarı (Brave Search)', desc: 'İnternette araması için. Model Ollama ise gerekmez.', placeholder: 'BSA…' },
        { key: 'notlar.klasor', type: 'text', label: 'Not kasası', desc: 'Obsidian ya da Markdown klasörü. Yalnız okur.', placeholder: 'ör. C:\\Users\\Ad\\Notlar' },
        { key: 'algi.dosyaBeklemeSn', type: 'number', min: 1, max: 30, int: true, strict: true, seviye: GEL, label: 'Yeni dosya bekleme süresi (sn)', desc: 'Bir dosya gelince inmesi bitsin diye bu kadar bekler.' },
        { key: 'algi.yokSay', type: 'list', seviye: GEL, label: 'Görmezden geldiği dosya uzantıları', desc: 'Virgülle ayır (ör. .tmp, .part).', placeholder: '.tmp, .part' },
      ],
    },
    {
      id: 'algi', label: 'Algı', icon: 'algi',
      lead: () => 'Neleri görebileceği; ne anlama geldiğine kendisi karar verir.',
      fields: [
        { key: 'notifications.enabled', type: 'toggle', label: 'Diğer uygulamaların bildirimlerini görsün', desc: () => `Discord, Teams, tarayıcı gibi uygulamaların bildirimlerini görür; ne anlama geldiğine kendisi karar verir. Bildirim metni düşünmesi için modele gider. Şu an: ${ST.CUR?.notifications.enabled ? (S?.status?.notifications?.ok === false ? (S.status.notifications.error || 'okunamıyor') : 'açık') : 'kapalı'}` },
        { key: 'mahremiyet.yetiskin', type: 'toggle', label: 'Yetişkin içeriği görmesin', desc: 'Bildirim, indirilen dosya ve uygulama adlarında.' },
        { key: 'mahremiyet.konular', type: 'list', label: 'Görmeyeceği kelimeler ve siteler', desc: 'Virgülle ayır.', placeholder: 'ör. sitename, kelime' },
        { key: 'notifications.skipApps', type: 'list', label: 'Görmeyeceği uygulamalar', desc: 'Virgülle ayır (ör. Spotify, Steam).', placeholder: 'Spotify, Steam' },
        { key: 'museMinutes', type: 'number', min: 0, max: 240, label: 'Aklından geçen (dakika)', desc: 'Başındayken bu aralıkla kendi kendine düşünür (0 = kapalı).' },
        { key: 'pulseMinutes', type: 'number', min: 0, max: 1440, label: 'Etrafa bakma aralığı (dakika)', desc: 'Kimse bir şey demese de bu aralıkla etrafa bakar (0 = kapalı).' },
        { key: 'algi.basindaSn', type: 'number', min: 60, max: 3600, int: true, strict: true, seviye: GEL, label: 'Başında sayılma süresi (sn)', desc: 'Bu kadar saniye dokunmazsan başında sayılmazsın.' },
      ],
    },
    {
      id: 'guvenlik', label: 'Güvenlik', icon: 'guvenlik',
      lead: () => 'Fark etmek serbest; dışarıya dokunan işler senin yetkinle olur.',
      fields: [
        { key: 'yetki.mesajGunluk', type: 'number', min: 0, max: 20, int: true, strict: true, seviye: GEL, label: 'Günlük mesaj sınırı', desc: 'Onayınla bile bir günde en fazla bu kadar mesaj gider.' },
        { key: 'yetki.epostaGunluk', type: 'number', min: 0, max: 20, int: true, strict: true, seviye: GEL, label: 'Günlük e-posta sınırı', desc: 'Onayınla bile bir günde en fazla bu kadar e-posta gider.' },
      ],
      custom: () => `<div class="card">${ST.CFG.perms.map((p) => row(`perm-${p.tool}`, p.label, `${p.tool}${p.karne && (p.karne.olumlu || p.karne.olumsuz) ? ` · son 30 günde önerilerine ${p.karne.olumlu} doğru, ${p.karne.olumsuz} hayır dedin` : ''}`, `<div class="seg">${[['golge', 'Gölge'], ['sor', 'Sorsun'], ['izinli', 'Serbest']].map(([v, t]) => `<button type="button" data-perm="${esc(p.tool)}" data-mode="${v}" class="${p.mode === v ? 'sel' : ''}">${t}</button>`).join('')}</div>`)).join('')}</div>${becerilerHtml()}`,
      items: () => (ST.CFG?.perms || []).map((p) => ({ id: `perm-${p.tool}`, label: p.label, desc: `${p.tool} · gölge, sorsun ya da serbest` })),
      foot: () => '<b>Gölge</b>: yapmaz, raporlar. <b>Sorsun</b>: önce sorar. <b>Serbest</b>: sormadan yapar (riskli komut yine sorulur). Bunları yalnız sen değiştirirsin. Polis ve acil servis asla aranmaz.',
    },
    {
      id: 'hafiza', label: 'Hafıza ve bağlam', icon: 'hafiza',
      lead: () => 'Neleri aklında tutacağı ve kayıtları ne kadar sakladığı.',
      fields: [
        { key: 'hafiza.gecmisMesaj', type: 'number', min: 4, max: 100, int: true, strict: true, label: 'Hatırladığı son mesaj sayısı', desc: 'Cevap verirken kaç önceki mesajı hatırlasın; çoksa maliyet artar.' },
        { key: 'hafiza.oncekiOzet', type: 'number', min: 0, max: 20, int: true, strict: true, label: 'Hatırlanan önceki konuşma sayısı', desc: 'Yeni konuşmada geçmiş kaç konuşmanın özetini aklında tutsun.' },
        { key: 'hafiza.baglamAnisi', type: 'number', min: 0, max: 40, int: true, strict: true, seviye: GEL, label: 'Cevap verirken bakılan anı sayısı', desc: 'Konuya uyan en çok kaç eski anıyı hatırlasın (0 = hiç).' },
        { key: 'hafiza.yansitmaSaat', type: 'number', min: 0, max: 72, int: true, strict: true, seviye: GEL, label: 'Kendini gözden geçirme aralığı (saat)', desc: 'Bu kadar saatte bir yaşadıklarını düşünüp not çıkarır (0 = kapalı).' },
        { key: 'hafiza.taramaGun', type: 'number', min: 0, max: 30, int: true, strict: true, seviye: GEL, label: 'Hafıza taraması (kaç günde bir)', desc: 'Hafızasını tarar: kopyaları birleştirir, eskiyeni atar (0 = kapalı).' },
        { key: 'hafiza.taramaSaat', type: 'number', min: 0, max: 23, int: true, strict: true, seviye: GEL, label: 'Hafıza taraması saati', desc: 'Taramanın yapılacağı saat (0-23).' },
        { key: 'hafiza.olaySaklamaGun', type: 'number', min: 7, max: 365, int: true, strict: true, seviye: GEL, label: 'Eski kayıtları saklama süresi (gün)', desc: 'Bundan eski ham kayıtlar silinir; konuşmalar ve anılar silinmez.' },
      ],
    },
    {
      id: 'ses-okuma', ust: 'ses', label: 'Okuma',
      lead: () => 'Yanıtları sesli okuması ve acil durumda konuşması.',
      foot: () => 'Ctrl+Alt+Boşluk ya da mikrofon; susunca durur.',
      fields: [
        { type: 'custom', id: 'speak', label: 'Yanıtları sesli oku', desc: 'Yalnızca bu tarayıcıda.', render: () => toggleBtn('data-act="speak"', speak) },
        { key: 'voice.speakUrgent', type: 'toggle', label: 'Acil durumda bilgisayardan söyle', desc: 'Acil bir şeyi hoparlörden söyler; odadakiler duyabilir.' },
      ],
    },
    {
      id: 'ses-eleven', ust: 'ses', label: 'ElevenLabs',
      lead: () => 'Doğal Türkçe ses için ElevenLabs anahtarı, sesi ve modeli.',
      fields: [
        { key: 'voice.elevenKey', type: 'secret', label: 'ElevenLabs anahtarı', desc: 'Doğal Türkçe ses için. Bu bilgisayarda şifreli saklanır.', placeholder: 'sk_…' },
        { key: 'voice.elevenVoice', type: 'text', label: 'Ses kodu (voice ID)', desc: 'ElevenLabs\'ta Voices bölümünde sesin yanındaki kod.', placeholder: 'ör. ElevenLabs > Voices > ID', warn: (c) => (c.voice.elevenKey?.set && !c.voice.elevenVoice ? 'Ses kodu girilmeden ElevenLabs sesi kullanılmaz; şimdilik tarayıcı sesi çalar.' : '') },
        { key: 'voice.elevenModel', type: 'select', label: 'Ses modeli', desc: 'v4 Turbo hem duygulu hem hızlı; Flash en ucuzu.', options: [['eleven_v4_turbo', 'v4 Turbo (önerilen)'], ['eleven_v4', 'v4'], ['eleven_flash_v2_5', 'Flash v2.5'], ['eleven_multilingual_v2', 'Multilingual v2'], ['eleven_v3', 'v3'], ['eleven_v3_conversational', 'v3 Conversational']] },
        { key: 'ses.yaziyaCevir', type: 'toggle', label: 'Konuştuklarımı yazıya çevirsin', desc: 'Ses kaydı saklanmaz.', show: (c) => Boolean(c.voice.elevenKey?.set) },
        { key: 'ses.yaziMotoru', type: 'select', label: 'Yazıya çeviren', desc: 'ElevenLabs daha doğru ve hızlı; bu bilgisayarda ses dışarı çıkmaz.', options: [['otomatik', 'ElevenLabs, olmazsa bu bilgisayar'], ['elevenlabs', 'Yalnız ElevenLabs'], ['whisper', 'Yalnız bu bilgisayar (yavaş)']], show: (c) => Boolean(c.voice.elevenKey?.set && c.ses?.yaziyaCevir) },
        { type: 'custom', id: 'uyanma-indir', label: 'Adımı duyunca dinlemesi için ses modeli', desc: () => { const d = S?.uyanma?.indirme; return d?.suruyor ? `İniyor… ${d.toplam ? Math.round((d.alinan / d.toplam) * 100) : Math.round(d.alinan / 1e6)}${d.toplam ? '%' : ' MB'}` : d?.hata ? `Olmadı: ${d.hata}` : 'Türkçe konuşma tanıma modeli (~35 MB) bu bilgisayara iner; ses bu bilgisayarda çözülür.'; }, show: (c) => Boolean(c.voice.elevenKey?.set && S?.uyanma && !S.uyanma.hazir), render: () => `<button class="btn" data-act="uyanmaIndir"${S?.uyanma?.indirme?.suruyor ? ' disabled' : ''}>İndir</button>` },
        { key: 'ses.uyanma', type: 'toggle', label: 'Adımı duyunca dinlesin (“Hey …”)', desc: 'Adını duyunca dinler. Ses bu bilgisayarda çözülür; yalnız adınla başlayan cümle ElevenLabs’e gider.', show: (c) => Boolean(c.voice.elevenKey?.set && S?.uyanma?.hazir) },
        { type: 'custom', id: 'uyanma-ogret', label: 'Adımı öğret', desc: () => (S?.uyanma?.ogrenilen ? `Senin sesinden ${S.uyanma.ogrenilen} biçim öğrendi.` : 'Adını birkaç kez söylersin; seni nasıl duyduğunu öğrenir.'), show: (c) => Boolean(c.voice.elevenKey?.set && S?.uyanma?.hazir), render: () => '<button class="btn" data-act="uyanmaOgret">Başla</button>' },
        { key: 'ses.saatteSesli', type: 'number', min: 0, max: 20, int: true, strict: true, seviye: GEL, label: 'Kendiliğinden sesli söyleme (saatte en fazla)', desc: 'Fazlası yazılı gider (0 = hiç; acil hariç).' },
        { key: 'ses.sohbetDevam', type: 'toggle', label: 'Soru sorunca cevabımı dinlesin', desc: 'Soru sorunca cevabını birkaç saniye dinler.', show: (c) => Boolean(c.voice.elevenKey?.set) },
        { key: 'ses.sesliCevap', type: 'toggle', label: 'Sesli konuşunca sesli cevap versin', desc: 'Telegram\'da sesli mesajla.', show: (c) => Boolean(c.voice.elevenKey?.set && c.voice.elevenVoice) },
        { type: 'custom', id: 'eleven-test', label: 'Sesi dene', desc: 'Kayıtlı sesle kısa bir cümle okur.', show: (c) => Boolean(c.voice.elevenKey?.set && c.voice.elevenVoice), render: () => '<button class="btn" data-act="elevenTest">Dene</button>' },
      ],
    },
    {
      id: 'ses-sinir', ust: 'ses', label: 'Sınırlar',
      lead: () => 'Sesli okumanın uzunluğu ve ücret kontrolü.',
      fields: [
        { key: 'ses.sinirKarakter', type: 'number', min: 100, max: 2000, int: true, strict: true, seviye: GEL, label: 'Tek seferde okunan en uzun metin (harf)', desc: 'Bundan uzun cevaplarda sesli okuma kısaltılır.' },
        { key: 'ses.dakikadaUretim', type: 'number', min: 1, max: 60, int: true, strict: true, seviye: GEL, label: 'Dakikada en fazla ses', desc: 'Bir dakikada en çok bu kadar mesaj seslendirilir (ücret kontrolü).' },
      ],
    },
    {
      id: 'bildirim', label: 'Bildirimler', icon: 'bildirim',
      lead: () => 'Ne zaman, nereden haber vereceği.',
      // Ogrenmenin gorunur yuzu: bildirimlere verdigin "Ise yaradi / Gereksiz" tepkileri
      head: () => {
        const k = ST.CFG?.bildirimKarnesi;
        if (!k || !(k.iyi + k.gereksiz)) return '';
        const ad = { whatsapp: 'WhatsApp', eposta: 'e-posta', email: 'e-posta', telegram: 'Telegram', dosya: 'dosyalar', takvim: 'takvim', bildirim: 'uygulama bildirimleri', kendi: 'kendi kendine' };
        const en = Object.entries(k.kaynak || {}).filter(([, v]) => v.gereksiz).sort((a, b) => b[1].gereksiz - a[1].gereksiz)[0];
        return `<p class="note">Son 30 günde bildirimlerine verdiğin tepkiler: <b>${k.iyi}</b> işe yaradı, <b>${k.gereksiz}</b> gereksiz.${en ? ` En çok gereksiz bulduğun: ${esc(ad[en[0]] || en[0])} (${en[1].gereksiz}).` : ''} </p>`;
      },
      fields: [
        { type: 'timepair', key: 'bildirim.sessizBas', key2: 'bildirim.sessizBit', label: 'Sessiz saatler', label2: 'Sessiz saatler (bitiş)', desc: 'Bu saatlerde olaylar seni uyandırmaz; sabah akışta görürsün.' },
        { key: 'bildirim.telegram', type: 'select', label: 'Telefona (Telegram) ne gitsin', desc: 'Telefonuna hangi haberlerin düşeceğini seç.', options: [['normal', 'Önemli olanlar'], ['acil', 'Yalnız acil olanlar'], ['hic', 'Hiçbiri (yalnız cevaplar ve tehlike alarmı)']] },
        { key: 'bildirim.discord', type: 'select', label: 'Discord\'a ne gitsin', desc: 'Discord bağlıysa hangi haberlerin oraya düşeceğini seç.', options: [['normal', 'Önemli olanlar'], ['acil', 'Yalnız acil olanlar'], ['hic', 'Hiçbiri (yalnız cevaplar ve tehlike alarmı)']], show: () => Boolean(S?.discord?.configured) },
        { key: 'odak.modlar', type: 'list', multiline: true, rows: 3, label: 'Çalışma modları', desc: 'Her satıra bir mod: ad ve o modda ne önemli.', placeholder: 'Ders: hocalar, sınavlar ve ödevler önemli; gerisi bekleyebilir' },
        { key: 'bildirim.windows', type: 'toggle', label: 'Bana masaüstü bildirimiyle haber versin', desc: 'Sana bir şey söylediğinde ekranın köşesinde küçük bir bildirim çıkar.' },
        { key: 'bildirim.acilSessizde', type: 'toggle', seviye: GEL, label: 'Acil olanlar sessiz saatte de gelsin', desc: 'Kapatırsan acil şeyler bile sabahı bekler.' },
        { key: 'ulasma.acik', type: 'toggle', label: 'Acil bir şeyi görmezsem tekrar ulaşsın', desc: 'Sırayla dener; yazınca ya da "Gördüm" deyince durur.' },
        { key: 'ulasma.telegramDk', type: 'number', min: 0, max: 120, int: true, strict: true, label: 'Telegram\'a tekrar yazsın (dakika sonra)', desc: '0: bu adım yok.', show: (c) => c.ulasma.acik },
        { key: 'ulasma.sesDk', type: 'number', min: 0, max: 240, int: true, strict: true, label: 'Bilgisayardan sesli seslensin (dakika sonra)', desc: 'İçeriği söylemez. 0: kapalı.', show: (c) => c.ulasma.acik },
        { key: 'ulasma.kisi', type: 'text', label: 'Son çare: haber vereceği kişi', desc: 'Sana hiçbir yoldan ulaşamazsa ona onaysız yazar; mesajın içeriği gitmez. Boş: kapalı.', placeholder: 'WhatsApp\'taki adıyla, ör. Annem', show: (c) => c.ulasma.acik },
        { key: 'ulasma.habersizSaat', type: 'number', min: 0, max: 168, int: true, strict: true, label: 'Hiç haber alamazsa (saat)', desc: 'Bu kadar saat senden hiç haber gelmezse sorar. 0: kapalı.', show: (c) => c.ulasma.acik },
        { key: 'ulasma.kisiDk', type: 'number', min: 10, max: 720, int: true, strict: true, label: 'Kişiye haber (dakika sonra)', show: (c) => c.ulasma.acik && Boolean(c.ulasma.kisi) },
      ],
    },
    {
      id: 'telegram', ust: 'kanallar', label: 'Telegram',
      lead: () => 'Bilgisayar başında değilken de ulaşsın.',
      head: () => {
        const st = S?.status || {};
        return `${statusbar(ST.CFG.settings.telegram.token.set ? st.telegram?.ok : null, `Bağlı · @${st.telegram?.bot || ''}${S?.telegram.owner ? ' · sahibi onaylı' : ' · bota bir mesaj at ve sahiplen'}`, st.telegram?.error || 'Bağlantı yok', '', true)}
        <ol class="steps"><li>Telegram'da <b>@BotFather</b>'a yaz, <code>/newbot</code> de ve bir ad ver.</li><li>Verdiği anahtarı aşağıya yapıştır; kendiliğinden kaydolur.</li><li>Kendi botuna bir mesaj at; ekranda çıkan "Evet, benim" ile sahiplen.</li></ol>`;
      },
      fields: [
        { key: 'telegram.token', type: 'secret', label: 'Telegram bot anahtarı', desc: 'BotFather\'ın verdiği anahtar. Bu bilgisayarda şifreli saklanır.', placeholder: '123456:ABC…' },
      ],
    },
    {
      id: 'discord', ust: 'kanallar', label: 'Discord',
      lead: () => 'Discord\'dan özel mesajla konuşursunuz.',
      head: () => {
        const st = S?.status || {};
        return `${statusbar(ST.CFG.settings.discord?.token?.set ? st.discord?.ok : null, `Bağlı · ${st.discord?.bot || ''}`, st.discord?.error || 'Bağlantı yok', '', true)}
        <ol class="steps"><li>Discord Developer Portal'da bir uygulama aç; Bot sekmesinde <b>Message Content Intent</b>'i aç.</li><li>Bot anahtarını aşağıya yapıştır; kendiliğinden kaydolur.</li><li>Bota özel mesaj at. Yalnız uygulamanın sahibine cevap verir.</li></ol>`;
      },
      fields: [
        { key: 'discord.token', type: 'secret', label: 'Discord bot anahtarı', desc: 'Developer Portal → Bot → Token. Bu bilgisayarda şifreli saklanır.', placeholder: 'MTE…' },
      ],
    },
    {
      id: 'misafirler', ust: 'kanallar', label: 'Misafirler',
      lead: () => 'Discord ya da Telegram\'dan sana değil ona yazanlarla konuşur.',
      foot: () => 'Herkes yabancı başlar. Yabancı senin hakkında hiçbir şey öğrenemez; tanıdık yalnız müsait olup olmadığını, yakın bugünkü programını da duyar.',
      fields: [
        { key: 'misafir.acik', type: 'toggle', label: 'Misafirlerle konuşsun', desc: 'Kapalıyken cevap vermez, yalnız sana haber verir.' },
      ],
      custom: () => misafirHtml(),
    },
    {
      id: 'whatsapp', ust: 'kanallar', label: 'WhatsApp',
      lead: () => 'Gelen mesajları ve dosyaları görür; senin onayınla mesaj gönderebilir.',
      head: waHead, fields: [], custom: waChatsHtml,
      items: () => [
        { id: 'wa-connection', label: 'WhatsApp bağlantısı', desc: 'QR ile bağla ya da cihaz bağlantısını kaldır.' },
        { id: 'wa-blocked', label: 'Okumayacağı sohbetler', desc: 'Seçtiğin sohbetlerin mesajları ona hiç ulaşmaz.' },
      ],
    },
    {
      id: 'eposta', ust: 'kanallar', label: 'E-posta',
      lead: () => 'Gelen postalarını görür; önemli olanı söyler, gerisini sessizce not eder.',
      head: () => { const e = ST.CFG.settings.email; const st = S?.status || {}; return statusbar(e.enabled ? st.email?.ok : null, `Bağlı · ${e.user}${st.email?.last ? ` · son bakış ${hm(st.email.last)}` : ''}`, st.email?.error || 'Bağlantı yok', '<button class="btn" data-act="mailTest">Bağlan ve dene</button>', true); },
      foot: () => 'Göndermek her zaman yetki kapısından geçer. Şifre şifreli saklanır; postalar kutunda kalır, hiçbiri silinmez.',
      fields: [
        { key: 'email.enabled', type: 'toggle', label: 'E-postayı izle', desc: 'Gelen kutusuna belirli aralıklarla bakar.' },
        { type: 'custom', id: 'email-preset', label: 'Hızlı kurulum', desc: 'Sağlayıcını seç; sunucu ayarları dolar.', render: () => `<div class="seg">${Object.entries(EMAIL_PRESETS).map(([k, p]) => `<button type="button" data-preset="${k}">${p.name}</button>`).join('')}</div>` },
        { key: 'email.user', type: 'text', label: 'E-posta adresi', desc: 'İzlenecek hesap.', placeholder: 'ad@ornek.com' },
        { key: 'email.password', type: 'secret', label: 'E-posta uygulama şifresi (Gmail)', desc: 'Normal şifren değil: Google Hesabı → Güvenlik → Uygulama şifreleri.', placeholder: '•••• •••• •••• ••••' },
        { key: 'email.imapHost', type: 'text', label: 'Gelen sunucu (IMAP)', desc: 'Gelen postaların okunduğu sunucu.', placeholder: 'imap.gmail.com' },
        { key: 'email.imapPort', type: 'number', min: 1, max: 65535, label: 'IMAP bağlantı noktası', desc: 'Genelde 993.' },
        { key: 'email.smtpHost', type: 'text', label: 'Giden sunucu (SMTP)', desc: 'Gönderme yetkisi verirsen kullanılır.', placeholder: 'smtp.gmail.com' },
        { key: 'email.smtpPort', type: 'number', min: 1, max: 65535, label: 'SMTP bağlantı noktası', desc: 'Genelde 465 ya da 587.' },
        { key: 'email.checkMinutes', type: 'number', min: 1, max: 120, label: 'Bakma aralığı (dakika)', desc: 'Gelen kutusuna kaç dakikada bir bakılsın.' },
        { key: 'kanal.epostaKb', type: 'number', min: 50, max: 5000, int: true, strict: true, seviye: GEL, label: 'Okunan en uzun posta (KB)', desc: 'Bundan büyük postaların yalnızca baş kısmını okur.' },
      ],
    },
    {
      id: 'takvim', ust: 'kanallar', label: 'Takvim',
      lead: () => 'Google Takvimini yalnızca okur: ders programı, teslimler, davetler.',
      head: () => {
        const k = ST.CFG.settings.calendar; const s = S?.status?.calendar || {};
        return `${statusbar(k.icalUrl.set ? s.ok : null, `Bağlı · ${(s.takvimler || []).join(', ') || 'takvim'} · önümüzde ${s.count ?? 0} etkinlik${s.last ? ` · son eşitleme ${hm(s.last)}` : ''}`, s.error || 'Bağlı değil', k.icalUrl.set ? '<button class="btn" data-act="calSync">Şimdi eşitle</button>' : '', true)}
        <ol class="steps"><li>Bilgisayarda <b>calendar.google.com</b> → takviminin yanındaki ⋮ → <b>Ayarlar ve paylaşım</b>.</li><li>En altta <b>Takvimi entegre et</b> → <b>iCal biçiminde gizli adres</b>'i kopyala.</li><li>Aşağıya yapıştır. Birden fazla takvim için adresleri virgülle ayır.</li></ol>`;
      },
      foot: () => 'Takvimi okur, yazamaz. Adres sızarsa Google Takvim\'de <b>Sıfırla</b> ile yenile.',
      fields: [
        { key: 'calendar.icalUrl', type: 'secret', label: 'Gizli iCal adresi', desc: 'Bir şifre gibidir; bu bilgisayarda şifreli saklanır.', placeholder: 'https://calendar.google.com/calendar/ical/…/basic.ics' },
        { key: 'calendar.checkMinutes', type: 'number', min: 5, max: 240, label: 'Bakma aralığı (dakika)', desc: 'Takvime kaç dakikada bir bakılsın.' },
        { key: 'takvim.hatirlatDakika', type: 'number', min: 5, max: 1440, int: true, strict: true, label: 'Etkinlikten ne kadar önce haberdar olsun (dk)', desc: 'Etkinliğe bu kadar dakika kala hatırlatmayı düşünür.' },
      ],
    },
    {
      id: 'telefon', ust: 'kanallar', label: 'Telefon',
      lead: () => 'Acil bir şeyi hiçbir yoldan görmezsen seni telefonla arar (Twilio).',
      head: () => '<ol class="steps"><li><b>twilio.com</b>\'da hesap aç; bir telefon numarası al (deneme hesabında kendi numaranı doğrulaman yeter).</li><li>Konsoldaki <b>Account SID</b> ve <b>Auth Token</b>\'ı aşağıya gir.</li><li>Twilio numarasını ve seni arayacağı kendi numaranı + ile yaz; "Beni ara" ile dene.</li></ol>',
      foot: () => 'Her arama Twilio hesabından ücretlendirilir.',
      fields: [
        { key: 'arama.sid', type: 'text', label: 'Account SID', placeholder: 'AC…' },
        { key: 'arama.token', type: 'secret', label: 'Auth Token', desc: 'Bu bilgisayarda şifreli saklanır.' },
        { key: 'arama.from', type: 'text', label: 'Twilio numarası', placeholder: '+1…' },
        { key: 'arama.to', type: 'text', label: 'Seni arayacağı numara', placeholder: '+90…' },
        { key: 'ulasma.aramaDk', type: 'number', min: 0, max: 240, int: true, strict: true, label: 'Görmezsem kaç dakika sonra arasın', desc: '0: arama adımı yok.' },
        { key: 'arama.icerik', type: 'toggle', label: 'Aramada mesajın içeriğini de söylesin', desc: 'Telefonu başkası açabilir.' },
        { key: 'arama.gunluk', type: 'number', min: 0, max: 10, int: true, strict: true, seviye: GEL, label: 'Günde en fazla arama', desc: 'Ücret ve yanlış alarm için üst sınır.' },
        { type: 'custom', id: 'arama-dene', label: 'Dene', desc: 'Seni şimdi bir kez arar (günlük sınıra sayılır).', show: (c) => Boolean(c.arama.sid && c.arama.token?.set && c.arama.from && c.arama.to), render: () => '<button class="btn" data-act="aramaDene">Beni ara</button>' },
      ],
    },
    {
      id: 'mcp', ust: 'kanallar', label: 'MCP',
      lead: () => 'Hazır entegrasyonlar (Notion, GitHub, dosyalar…).',
      head: () => {
        const list = S?.status?.mcp || [];
        if (!list.length) return '<ol class="steps"><li>Kullanmak istediğin MCP sunucusunun başlatma komutunu bul (genelde <code>npx -y paket-adı</code>).</li><li>Aşağıya her satıra bir sunucu yaz: <code>ad: komut argümanlar</code>.</li><li>Kaydedince bağlanır; araçlarını kendisi görür.</li></ol>';
        const kendi = new Set(S?.mcpKendi || []);
        const ad = (m) => `${m.ad}${kendi.has(m.ad) ? ' (kendisi kurdu)' : ''}`;
        const izle = (S?.status?.mcpIzle || []).map((z) => statusbar(z.ok, `İzleniyor · ${z.kimlik}`, `${z.kimlik} · ${z.hata || ''}`));
        return [...list.map((m) => statusbar(m.ok, `${ad(m)} · bağlı · ${m.arac} araç`, `${ad(m)} · ${m.hata || 'bağlanıyor…'}`, '', true)), ...izle].join('');
      },
      foot: () => 'Sunucu senin yetkinle çalışır; yalnız güvendiğin kaynaktan ekle.',
      fields: [
        { key: 'mcp.anahtarlar', type: 'secret', label: 'Anahtarlar', desc: 'ad.DEĞİŞKEN=değer, ; ile ayır. Yalnız o sunucuya gider, şifreli saklanır.', placeholder: 'github.GITHUB_PERSONAL_ACCESS_TOKEN=ghp_…' },
        { type: 'custom', id: 'baglanti-katalog', wide: true, label: 'Hazır bağlantılar', desc: 'Veri klasöründeki baglantilar/ kartları; anahtarı gir, kur.', show: () => Boolean(S?.baglantilar?.kartlar?.length || S?.baglantilar?.hatalar?.length), render: () => baglantiKartlari() },
        { key: 'mcp.izle', type: 'list', multiline: true, rows: 2, label: 'İzle', desc: 'Her satıra sunucu.araç (salt okunur olmalı); yeni gelenleri kendisi görür.', placeholder: 'slack.okunmamislar' },
        { key: 'mcp.izleDakika', type: 'number', min: 1, max: 120, int: true, strict: true, label: 'İzleme aralığı (dakika)' },
        { key: 'mcp.sunucular', type: 'list', multiline: true, rows: 4, label: 'Sunucular', desc: 'Her satıra bir sunucu: ad: komut ya da ad: https://adres (en çok 10).', placeholder: 'dosyalar: npx -y @modelcontextprotocol/server-filesystem "C:\\Users\\Ben\\Belgeler"' },
      ],
    },
    {
      id: 'anahtarlar', label: 'Anahtarlar', icon: 'anahtarlar',
      lead: () => 'Tüm gizli anahtarlar tek yerde; değiştirmek için ilgili sayfaya gider.',
      fields: [], custom: keysHtml,
      foot: () => 'Anahtarlar şifreli saklanır, gösterilmez.',
      items: () => secretList().map((f) => ({ id: `key-${f.key}`, label: f.label, desc: 'Gizli anahtar · maskeli' })),
    },
    {
      id: 'kisayollar', label: 'Kısayollar', icon: 'kisayollar',
      lead: () => 'Panelde ve masaüstü uygulamasında kullanabileceğin tuşlar.',
      fields: [], custom: shortcutsHtml,
      items: () => SHORTCUTS.map(([k, t], i) => ({ id: `kisayol-${i}`, label: t, desc: k })),
    },
    {
      id: 'oturum', label: 'Oturumlar', icon: 'oturum',
      lead: () => 'Sohbet oturumlarının yönetimi.',
      fields: [
        { key: 'oturum.otoArsivGun', type: 'number', min: 0, max: 365, int: true, strict: true, label: 'Otomatik arşiv (gün)', desc: 'Bu kadar gün dokunulmayan sohbet arşivlenir (0 = kapalı).' },
      ],
      custom: archivedHtml,
      items: () => [{ id: 'archived', label: 'Arşivlenmiş oturumlar', desc: 'Arşive giden sohbet oturumlarının listesi.' }],
    },
    {
      id: 'veri', label: 'Veri ve gizlilik', icon: 'veri',
      lead: () => 'Her şey bu bilgisayarda; modele yalnız gereken metin gider.',
      fields: [
        { key: 'gizlilik.paylasimGizli', type: 'toggle', label: 'Ekran görüntüsü, kayıt ve paylaşımda görünmesin', desc: 'Pet ve pencere ekran görüntüsüne, kayda ve paylaşıma çıkmaz.' },
        { type: 'custom', id: 'kilit', label: 'Ayar kilidi', desc: () => (ST.CFG?.kilit?.var ? 'Ayar, yetki, dışa aktarma ve silme şifre ister.' : 'Ayar, yetki, dışa aktarma ve silme için şifre koy.'), render: () => (ST.CFG?.kilit?.var ? '<button class="btn" type="button" data-act="kilitKur">Şifreyi değiştir</button><button class="btn danger" type="button" data-act="kilitKaldir">Kaldır</button>' : '<button class="btn" type="button" data-act="kilitKur">Şifre koy</button>') },
        { type: 'custom', id: 'export', label: 'Verileri dışa aktar', desc: 'Şifre verirsen dosya şifreli iner.', render: () => '<input id="fExport" placeholder="AKTAR yaz" style="width:120px"><input id="fExportSifre" type="password" placeholder="Şifre (isteğe bağlı)" autocomplete="new-password" style="width:160px"><button class="btn" type="button" data-act="doExport">İndir</button>' },
        { type: 'custom', id: 'settings-io', label: 'Ayarları yönet', desc: 'Dosyaya aktar, dosyadan yükle ya da varsayılana dön. Anahtarlar, bağlantılar ve yetkiler değişmez.', render: () => '<button class="btn" type="button" data-act="exportSettings">Dışa aktar</button><button class="btn" type="button" data-act="importSettings">İçe aktar</button><button class="btn danger" type="button" data-act="defaults">Varsayılana dön</button>' },
        { type: 'custom', id: 'reset', label: 'Yedekle ve sıfırla', desc: 'Veri yedeklenir; yeni bir Seneschal doğar.', render: () => '<input id="fReset" placeholder="SIFIRLA yaz" style="width:140px"><button class="btn danger" type="button" data-act="doReset">Sıfırla</button>' },
        { type: 'custom', id: 'sil', label: 'Kalıcı olarak sil', desc: 'Yedek alınmaz, eski yedekler de silinir; geri alınamaz.', render: () => '<input id="fSil" placeholder="SIL yaz" style="width:140px"><button class="btn danger" type="button" data-act="doSil">Sil</button>' },
      ],
      custom: yedekHtml,
      items: () => [{ id: 'yedekler', label: 'Yedekler', desc: 'Hafızayı ve sohbetleri eski bir güne döndür.' }],
    },
    {
      id: 'hakkinda', label: 'Hakkında', icon: 'hakkinda',
      lead: () => 'Seneschal, bu bilgisayarda yaşayan kişisel asistanın.',
      fields: [
        { type: 'custom', id: 'version', label: 'Sürüm', desc: () => `Seneschal ${S?.version || ''}`, render: () => '' },
        { type: 'custom', id: 'guncelleme', label: 'Güncelleme', desc: 'Yeni sürüm çıkınca burada görünür.', render: guncellemeHtml },
        { key: 'guncelleme.denetle', type: 'toggle', label: 'Güncellemeleri denetle', desc: "Günde bir GitHub'a bakar; senin hakkında bir şey gitmez." },
        { type: 'custom', id: 'terminal', seviye: GEL, label: 'Terminal', desc: 'Terminali seviyorsan Seneschal-Terminal.cmd ya da npm run tui.', render: () => '<code class="sf-mask">npm run tui</code>' },
        { type: 'custom', id: 'event-url', seviye: GEL, label: 'Olay adresi', desc: 'Başka kaynaklardan gelenler (ör. telefon bildirimleri).', render: () => '<code class="sf-mask">POST /api/event</code>' },
      ],
    },
  ];
  const navTree = () => SettingsNav.buildTree(SET_SCHEMA, SET_TOPS);
  SettingsNav.currentTree = navTree;
  window.SET_SCHEMA = SET_SCHEMA;
  window.SET_TOPS = SET_TOPS;

  const FIELDS = new Map();
  for (const s of SET_SCHEMA) {
    for (const f of s.fields) {
      if (!f.key) continue;
      FIELDS.set(f.key, { ...f, sec: s.id });
      if (f.key2) FIELDS.set(f.key2, { key: f.key2, type: 'time', label: f.label2 || f.label, sec: s.id, seviye: f.seviye });
    }
  }
  const isAdv = (f) => f.seviye === GEL;
  const advKey = (sec) => `seneschal-ayar-gelismis-${sec}`;
  const advOpen = (sec) => { if (sec in advMem) return advMem[sec]; try { return localStorage.getItem(advKey(sec)) === '1'; } catch { return false; } };
  // Oturum ici durum bellekte de tutulur: localStorage yazilamasa (gizli pencere) bile yeniden cizimde acik kalir
  const advMem = {};
  const advSet = (sec, on) => { advMem[sec] = Boolean(on); try { localStorage.setItem(advKey(sec), on ? '1' : '0'); } catch { /* gizli pencere */ } };
  // Ekrandaki gelismis bolumlerin gercek acik durumunu kaydet (yeniden cizmeden hemen once)
  function snapshotAdv() {
    const b = $('#setBody');
    if (!b) return;
    for (const [sec, on] of Object.entries(SettingsNav.readAdvOpen(b))) advSet(sec, on);
  }
  const optsOf = (f, c) => (typeof f.options === 'function' ? f.options(c) : f.options);
  const SECRET_KEYS = [...FIELDS.values()].filter((f) => f.type === 'secret').map((f) => f.key);
  const secOf = (id) => SET_SCHEMA.find((s) => s.id === id);
  const descOf = (f, c) => (typeof f.desc === 'function' ? f.desc(c) : f.desc || '');

  // ---------- alan cizimi ----------
  function secretCtl(f, v, lk) {
    const k = esc(f.key);
    if (lk) return `<code class="sf-mask">${esc(v?.hint || '')}</code>`;
    if (v?.set && ST.editing !== f.key) return `<code class="sf-mask" title="Kayıtlı">${esc(v.hint)}</code><button class="btn" type="button" data-act="secretEdit" data-key="${k}">Değiştir</button><button class="btn danger" type="button" data-act="secretClear" data-key="${k}">Temizle</button>`;
    return `<input type="password" autocomplete="new-password" spellcheck="false" data-secret="${k}" placeholder="${esc(v?.set ? 'Yeni değer' : f.placeholder || '')}"${ST.editing === f.key ? ' data-autofocus' : ''}>`;
  }
  const fmtVal = (f, v) => (f.type === 'list' ? (Array.isArray(v) ? v : []).join(f.multiline ? '\n' : ', ') : v ?? '');

  // Tek renderField: turune gore kontrolu cizer
  function renderField(f, c) {
    if (f.show && !f.show(c)) return '';
    if (f.type === 'custom') return row(f.id, f.label, descOf(f, c), f.render(c), { wide: f.wide });
    const lk = locked(f.key);
    const k = esc(f.key);
    const v = getv(c, f.key);
    const dis = lk ? ' disabled' : '';
    const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
    let ctl;
    let wide = Boolean(f.wide);
    if (f.type === 'timepair') {
      const t = (key, val) => `<input type="time" data-k="${esc(key)}" value="${esc(val ?? '')}"${locked(key) ? ' disabled' : ''} style="width:110px">`;
      ctl = `<span class="sf-pair">${t(f.key, v)}<span class="sf-dash">–</span>${t(f.key2, getv(c, f.key2))}</span>`;
    } else if (f.type === 'time') ctl = `<input type="time" data-k="${k}" value="${esc(v ?? '')}"${dis} style="width:110px">`;
    else if (f.type === 'toggle') ctl = toggleBtn(`data-k="${k}"${dis}`, v);
    else if (f.type === 'number') ctl = `<input type="number" inputmode="numeric" data-k="${k}" value="${esc(v)}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${dis} style="width:110px">`;
    else if (f.type === 'select') ctl = f.seg
      ? `<div class="seg">${optsOf(f, c).map(([ov, t]) => `<button type="button" data-k="${k}" data-v="${esc(ov)}" class="${v === ov ? 'sel' : ''}"${SettingsNav.pressed(v === ov)}${dis}>${esc(t)}</button>`).join('')}</div>`
      : `<select data-k="${k}"${dis}>${optsOf(f, c).map(([ov, t]) => `<option value="${esc(ov)}"${v === ov ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    else if (f.type === 'secret') ctl = secretCtl(f, v, lk);
    else if (f.type === 'textarea' || (f.type === 'list' && f.multiline)) { wide = true; ctl = `<textarea data-k="${k}" rows="${f.rows || 4}" spellcheck="false"${f.counter ? ` maxlength="${f.counter}"` : ''}${ph}${dis}>${esc(fmtVal(f, v))}</textarea>${f.counter ? `<small class="sf-count">${String(v ?? '').length}/${f.counter}</small>` : ''}`; }
    else ctl = `<input type="text" data-k="${k}" value="${esc(fmtVal(f, v))}" autocomplete="off" spellcheck="false"${f.suggest ? ' list="ollamaModels"' : ''}${ph}${dis}>`;
    return row(f.key, f.label, descOf(f, c), ctl, { wide, ta: f.type === 'textarea' || (f.type === 'list' && f.multiline), locked: lk, warn: f.warn ? f.warn(c) : '' });
  }

  // ---------- menu ve arama ----------
  const NAVKEY = 'seneschal-ayar-menu';
  const navLoad = () => { try { return SettingsNav.parseNav(localStorage.getItem(NAVKEY)); } catch { return {}; } };
  const navSave = (o) => { try { localStorage.setItem(NAVKEY, JSON.stringify(o)); } catch { /* gizli pencere */ } };
  const navState = navLoad();
  const setFold = (topId, on) => { navState[topId] = on; navSave(navState); };

  const secDot = (id) => {
    const st = S?.status || {};
    const cs = ST.CFG?.settings;
    const ok = { 'model-saglayici': st.model?.ok, telegram: S?.telegram?.configured ? st.telegram?.ok : null, discord: S?.discord?.configured ? st.discord?.ok : null, eposta: cs?.email?.enabled ? st.email?.ok : null, takvim: cs?.calendar?.icalUrl?.set ? st.calendar?.ok : null, whatsapp: cs?.whatsapp?.enabled ? st.whatsapp?.ok : null }[id];
    const t = SettingsNav.dotText(ok);
    return t ? `<span class="dotw"><i class="dot ${ok ? 'ok' : 'err'}"></i><span class="dot-t">${t}</span></span>` : '';
  };
  // Katlanmis ana baslikta alt sayfalarin durumu ozetlenir (biri hataliysa kirmizi)
  const topDot = (t) => { const ds = t.leaves.map((l) => secDot(l.id)); return ds.find((d) => d.includes('err')) || ds.find(Boolean) || ''; };
  // Alan kimligiyle (key ya da custom id) sayfadaki tanimi bul
  const fieldDef = (secId, fid) => secOf(secId)?.fields.find((f) => (f.key || f.id) === fid) || null;

  function searchIndex() {
    const c = ST.CUR;
    const tree = navTree();
    const out = [];
    for (const t of tree) if (!t.flat) out.push({ sec: t.leaves[0].id, crumb: t.label, id: null, label: t.label, desc: '' });
    for (const s of SET_SCHEMA) {
      const cr = SettingsNav.crumbText(tree, s.id);
      out.push({ sec: s.id, crumb: cr, id: null, label: s.label, desc: '' });
      for (const f of s.fields) {
        if (f.show && !f.show(c)) continue;
        out.push({ sec: s.id, crumb: cr, id: f.key || f.id, label: f.label, desc: descOf(f, c), kw: f.type === 'secret' ? 'token api key api anahtari' : '' });
      }
      for (const it of (typeof s.items === 'function' ? s.items(c) : s.items || [])) out.push({ sec: s.id, crumb: cr, ...it });
    }
    return out;
  }
  const searchResults = (q) => SettingsNav.filterIndex(searchIndex(), q);

  function renderNav() {
    const nav = $('#setNav');
    if (!ST.CFG) return;
    if (ST.q.trim()) {
      const res = searchResults(ST.q);
      nav.innerHTML = res.length
        ? `<div class="set-group">Sonuçlar</div>${res.map((r, i) => `<button type="button" class="set-res" data-go="${esc(r.sec)}" data-gof="${esc(r.id || '')}" data-i="${i}"><b>${esc(r.label)}</b><small class="set-crumb-s">${esc(r.crumb)}</small>${r.desc ? `<small>${esc(r.desc)}</small>` : ''}</button>`).join('')}`
        : '<div class="set-empty">Eşleşen ayar yok.</div>';
      return;
    }
    const tree = navTree();
    const cur = SettingsNav.topOf(tree, ST.sec)?.id;
    nav.innerHTML = tree.map((t) => {
      if (t.flat) return `<div class="set-top flat"><button type="button" class="set-item set-toph${t.id === ST.sec ? ' sel' : ''}" data-sec="${esc(t.id)}">${SettingsNav.icon(t.icon, 'set-ico')}<span class="set-lbl">${esc(t.label)}</span>${secDot(t.id)}</button></div>`;
      const open = SettingsNav.isOpen(navState, t.id, cur);
      const here = t.id === cur;
      const kids = t.leaves.map((l) => `<button type="button" class="set-item sub${l.id === ST.sec ? ' sel' : ''}" data-sec="${esc(l.id)}"><span class="set-pre">${esc(t.label)} › </span><span class="set-lbl">${esc(l.label)}</span>${secDot(l.id)}</button>`).join('');
      return `<div class="set-top${open ? ' open' : ''}" data-top="${esc(t.id)}"><div class="set-row"><button type="button" class="set-item set-toph haskids${here ? ' here' : ''}" data-top="${esc(t.id)}" data-first="${esc(t.leaves[0].id)}">${SettingsNav.icon(t.icon, 'set-ico')}<span class="set-lbl">${esc(t.label)}</span>${open ? '' : topDot(t)}</button><button type="button" class="set-chev" data-fold="${esc(t.id)}" aria-expanded="${open}" aria-label="${esc(t.label)} alt sayfalarını ${open ? 'daralt' : 'aç'}">${SettingsNav.icon('chev')}</button></div><div class="set-kids">${kids}</div></div>`;
    }).join('');
  }

  function highlight(id) {
    const el = id && document.getElementById(`setting-field-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('setting-field-highlight');
    void el.offsetWidth;
    el.classList.add('setting-field-highlight');
    setTimeout(() => el.classList.remove('setting-field-highlight'), 1600);
  }
  function go(sec, fieldId) {
    sec = SettingsNav.resolve(navTree(), sec) || 'genel';
    ST.q = ''; $('#setSearch').value = '';
    snapshotAdv(); // sayfa degisirken acik gelismis bolumun durumu kaybolmasin
    ST.sec = sec; ST.mobList = false; setHash();
    const top = SettingsNav.topOf(navTree(), sec);
    if (top && !top.flat) setFold(top.id, true); // alt sayfaya gidilen baslik acik kalir
    const fd = fieldId && fieldDef(sec, fieldId);
    if (fd && isAdv(fd)) advSet(sec, true);
    applyMob(); renderNav(); renderBody();
    $('#setBody').scrollTop = 0;
    // Secili sayfa menude gorunur alanda kalsin (uzun listede alttaki sayfalar)
    try { $('#setNav').querySelector('.set-item.sel')?.scrollIntoView({ block: 'nearest' }); } catch { /* eski tarayici */ }
    if (fieldId) highlight(fieldId);
  }
  function setQuery(v) { ST.q = v; $('#setSearch').value = v; renderNav(); }

  const setHash = () => { try { history.replaceState(null, '', `#ayarlar/${ST.sec}`); } catch { /* onemsiz */ } };
  const clearHash = () => { if (/^#ayarlar/.test(location.hash)) try { history.replaceState(null, '', location.pathname + location.search); } catch { /* onemsiz */ } };

  // ---------- govde ----------
  function renderHead() {
    const s = secOf(ST.sec);
    const el = $('#setHead');
    if (s?.head && el) el.innerHTML = s.head(ST.CUR);
  }
  function renderBody() {
    if (!ST.CFG) return;
    const s = secOf(ST.sec) || SET_SCHEMA[0];
    const c = ST.CUR;
    const body = $('#setBody');
    const top = body.scrollTop;
    snapshotAdv(); // yeniden cizim, toggle olayi islenmeden gelse de acik bolum kapanmasin
    const rows = s.fields.filter((f) => !isAdv(f)).map((f) => renderField(f, c)).join('');
    const advRows = s.fields.filter(isAdv).map((f) => renderField(f, c)).filter(Boolean);
    // Sayfada yalnizca gelismis alan varsa gizleme: dogrudan goster
    const direct = !rows && advRows.length ? `<div class="card">${advRows.join('')}</div>` : '';
    const adv = rows && advRows.length ? `<details class="adv-fields" data-advsec="${esc(s.id)}"${advOpen(s.id) ? ' open' : ''}><summary><svg class="adv-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>Gelişmiş <span class="adv-n">${advRows.length}</span></summary><div class="card">${advRows.join('')}</div></details>` : '';
    const custom = s.custom ? s.custom(c) : '';
    const cr = SettingsNav.crumb(navTree(), s.id);
    const crumb = cr.length > 1 ? `<nav class="set-crumb" aria-label="Konum">${cr.map((x, i) => `<span${i === cr.length - 1 ? ' aria-current="page"' : ''}>${esc(x)}</span>`).join('<i aria-hidden="true">›</i>')}</nav>` : '';
    const lead = s.lead ? s.lead() : '';
    body.innerHTML = `<button type="button" class="set-back" data-mback>‹ Ayarlar</button>${crumb}<h2>${esc(s.label)}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}<div id="setHead">${s.head ? s.head(c) : ''}</div>${rows ? `<div class="card">${rows}</div>` : ''}${direct}${adv}<div id="setCustom">${custom}</div>${s.foot ? `<p class="note">${s.foot()}</p>` : ''}`;
    body.scrollTop = top;
    for (const f of ST.errs ? Object.keys(ST.errs) : []) setErr(f, ST.errs[f]);
    const af = body.querySelector('[data-autofocus]'); if (af) af.focus();
    if (s.id === 'whatsapp' && $('#waSearch') && !WA_CHATS) {
      api('/api/whatsapp/chats').then((r) => { WA_CHATS = r; if (ST.sec === 'whatsapp') renderWaRows(); }).catch((e) => { WA_CHATS = { chats: [] }; toastErr(e); });
    }
    if (s.id === 'veri') api('/api/yedekler').then((r) => { YEDEKLER = r.yedekler; const el = $('#setCustom'); if (el && ST.sec === 'veri') el.innerHTML = yedekHtml(); }).catch(toastErr);
    if (s.id === 'misafirler') api('/api/misafirler').then((r) => { MISAFIR = r; const el = $('#setCustom'); if (el && ST.sec === 'misafirler') el.innerHTML = misafirHtml(); }).catch(toastErr);
    if (s.id === 'whatsapp') api('/api/kapi').then((r) => { KAPI = r; const el = $('#kapiRapor'); if (el) el.textContent = kapiText(); }).catch(() => { /* rapor yoksa not eksik kalir */ });
    if (s.id === 'oturum' && typeof window.renderArchivedSessions === 'function') { try { window.renderArchivedSessions($('#setArchivedSessions')); } catch { /* liste baska hattin isi */ } }
  }
  function renderWaRows() { const el = $('#waChatRows'); if (el) el.innerHTML = waRows(); }
  function applyMob() { dlg.dataset.mview = SettingsNav.mobView({ mobile: isMob(), sec: ST.mobList ? null : ST.sec }); }
  function renderAll() { applyMob(); renderNav(); renderBody(); }

  ST.errs = {};
  function setErr(key, msg) {
    if (msg) ST.errs[key] = msg; else delete ST.errs[key];
    const row = document.getElementById(`setting-field-${key}`) || document.querySelector(`#setBody [data-k="${key}"]`)?.closest('.sf');
    const el = row?.querySelector('.sf-err');
    if (el) el.textContent = msg || '';
    row?.classList.toggle('has-err', Boolean(msg));
    return Boolean(el);
  }
  function showTip(text, kind = '') {
    const t = $('#setTip');
    t.textContent = text; t.className = `set-tip show ${kind}`;
    clearTimeout(ST.tipT);
    if (kind !== 'busy') ST.tipT = setTimeout(() => { t.className = 'set-tip'; }, kind === 'err' ? 4000 : 1800);
  }

  // ---------- otomatik kayit ----------
  const resetElevenSafe = () => { try { resetEleven(); } catch { /* app.js henuz yuklenmedi */ } };
  const inField = () => Boolean(document.activeElement?.matches?.('#setBody input, #setBody textarea, #setBody select'));
  // Model ve ses kodu metin alanlari yazarken degil, alandan cikinca ya da Enter'da kaydolur
  const commitOnBlur = (f) => f?.type === 'text' && /^(llm|voice)\./.test(f.key);
  function diff() {
    const patch = {};
    for (const f of FIELDS.values()) {
      if (f.type === 'secret' || locked(f.key)) continue;
      const cur = getv(ST.CUR, f.key); const base = getv(ST.BASE, f.key);
      if (same(cur, base)) continue;
      if (ST.failed[f.key] !== undefined && same(ST.failed[f.key], cur)) continue; // ayni hatali deger tekrar tekrar denenmesin
      patch[f.key] = cur;
    }
    for (const [k, v] of Object.entries(ST.pendSecret)) if (!locked(k)) patch[k] = v;
    return patch;
  }
  // Toplu patch; olmazsa hangi alanin hatali oldugunu bulmak icin tek tek dener
  async function sendPatch(patch) {
    const keys = Object.keys(patch);
    const ok = []; const errs = {}; let resp = null;
    try { resp = await api('/api/settings', patch); ok.push(...keys); } catch (e) {
      if (keys.length === 1) errs[keys[0]] = e.message;
      else for (const k of keys) { try { resp = await api('/api/settings', { [k]: patch[k] }); ok.push(k); } catch (e2) { errs[k] = e2.message; } }
    }
    return { ok, errs, resp };
  }
  async function doSave() {
    const patch = diff();
    if (!Object.keys(patch).length) return;
    showTip('Kaydediliyor…', 'busy');
    const { ok, errs, resp } = await sendPatch(patch);
    for (const k of ok) {
      if (SECRET_KEYS.includes(k)) {
        if (ST.pendSecret[k] === patch[k]) delete ST.pendSecret[k];
        const nv = getv(resp.settings, k);
        setv(ST.CFG.settings, k, nv); setv(ST.CUR, k, clone(nv)); setv(ST.BASE, k, clone(nv));
        setErr(k, '');
        const row = document.getElementById(`setting-field-${k}`);
        if (row) row.outerHTML = renderField(FIELDS.get(k), ST.CUR);
        continue;
      }
      const norm = getv(resp.settings, k);
      setv(ST.BASE, k, clone(norm));
      if (same(getv(ST.CUR, k), patch[k])) { setv(ST.CUR, k, clone(norm)); syncDom(k); } // sunucu duzeltmis olabilir (ornek: sinira cekme)
      delete ST.failed[k];
      setErr(k, '');
    }
    if (ok.length) ST.CFG.settings.locked = resp.settings.locked;
    let loose = false;
    for (const [k, msg] of Object.entries(errs)) {
      if (SECRET_KEYS.includes(k)) { delete ST.pendSecret[k]; ST.editing = k; } else ST.failed[k] = patch[k];
      if (!setErr(k, msg)) loose = true;
      if (SECRET_KEYS.includes(k)) { const row = document.getElementById(`setting-field-${k}`); if (row) row.outerHTML = renderField(FIELDS.get(k), ST.CUR); const el = document.getElementById(`setting-field-${k}`)?.querySelector('[data-secret]'); if (el) el.focus(); setErr(k, msg); }
    }
    const nerr = Object.keys(errs).length;
    if (nerr) { showTip('Kaydedilemedi', 'err'); toast(saveErrText(errs), true); } else showTip('Kaydedildi ✓');
    if (ok.length) afterSaved(ok, patch);
  }
  // Hangi ayarin neden kaydedilemedigi: "'Sessiz saat' kaydedilemedi: ..." (birden fazlaysa sayi ve ilk hata)
  function saveErrText(errs) {
    const ks = Object.keys(errs);
    const first = `'${lbl(ks[0])}' kaydedilemedi: ${errs[ks[0]]}`;
    return ks.length > 1 ? `${ks.length} ayar kaydedilemedi. ${first}` : first;
  }
  function afterSaved(ok, patch) {
    const hit = (re) => ok.some((k) => re.test(k));
    if (hit(/^voice\./)) { resetElevenSafe(); ST.voiceRefresh = true; if (!inField()) { ST.voiceRefresh = false; if (ST.sec.startsWith('ses')) renderBody(); } }
    if (hit(/^llm\./)) {
      api('/api/settings/test-model', {}).then((r) => { toast(r.ok ? 'Model bağlantısı tamam' : `Model: ${r.error}`, !r.ok); return refreshStatus(); }).catch(toastErr);
    }
    if (hit(/^(telegram|discord)\./)) { toast('Kaydedildi, bağlanıyor…'); setTimeout(refreshStatus, 2500); }
    if (ok.includes('calendar.icalUrl') && patch['calendar.icalUrl']) {
      api('/api/calendar/sync', {}).catch((e) => ({ ok: false, error: e.message })).then((r) => { toast(r.ok ? `Takvim bağlandı · ${r.count ?? 0} etkinlik` : `Eşitlenemedi: ${r.error}`, !r.ok); return refreshStatus(); });
    }
    if (ok.includes('email.enabled') && patch['email.enabled'] && !ST.skipMailHook) {
      api('/api/email/check', {}).catch((e) => ({ ok: false, error: e.message })).then((r) => { toast(r.ok ? `E-posta bağlandı · ${r.yeni ?? 0} yeni posta` : `E-posta bağlanamadı: ${r.error}`, !r.ok); return refreshStatus(); });
    }
    refreshStatus();
  }
  const flush = () => (ST.chain = ST.chain.then(doSave, doSave).catch((e) => { showTip('Kaydedilemedi', 'err'); toast(`Ayarlar kaydedilemedi: ${Yardim.hataMetni(e)}`, true); }));
  const flushNow = () => { clearTimeout(ST.timer); return flush(); };
  function scheduleSave() { clearTimeout(ST.timer); ST.timer = setTimeout(flush, 550); }

  // Bir alan degisti: hata temizle, kaydi planla
  function touch(key) { delete ST.failed[key]; setErr(key, ''); scheduleSave(); }

  // CUR'daki degeri ekrandaki kontrole yaz (odakta degilse)
  function syncDom(key, force) {
    const row = document.getElementById(`setting-field-${key}`) || document.querySelector(`#setBody [data-k="${key}"]`)?.closest('.sf');
    const f = FIELDS.get(key);
    if (!row || !f) return;
    const el = row.querySelector(`[data-k="${key}"]`);
    if (!el || (!force && document.activeElement === el)) return;
    const v = getv(ST.CUR, key);
    if (f.type === 'toggle') { el.classList.toggle('on', Boolean(v)); el.setAttribute('aria-checked', String(Boolean(v))); }
    else if (f.type === 'select' && f.seg) row.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('sel', b.dataset.v === v));
    else el.value = fmtVal(f, v);
  }

  async function reloadCfg() {
    ST.CFG = await api('/api/settings');
    ST.CUR = clone(ST.CFG.settings); ST.BASE = clone(ST.CFG.settings);
    ST.pendSecret = {}; ST.failed = {}; ST.errs = {};
  }
  // Durum degisti (model/kanal baglantisi): oturum durumunu tazele, menu noktalarini ve ustteki durum satirini yenile
  async function refreshStatus() {
    try { await load(); } catch { /* sunucu kapali */ }
    if (!dlg.open || !ST.CFG) return;
    try { const cfg = await api('/api/settings'); ST.CFG.autostart = cfg.autostart; ST.CFG.perms = cfg.perms; ST.CFG.settings.whatsapp = cfg.settings.whatsapp; } catch { /* onemsiz */ }
    if (!ST.q.trim()) renderNav();
    renderHead();
  }
  // Eylem sonrasi: bekleyen kaydi bitir, her seyi sunucudan yeniden al, ekrani bastan ciz
  async function reopen() { await flushNow(); await load(); await reloadCfg(); renderAll(); }

  // ---------- acma ----------
  async function openSettings(which) {
    const r = SettingsNav.resolve(navTree(), which);
    if (r) ST.sec = r;
    ST.mobList = isMob() && !r;
    const tp = SettingsNav.topOf(navTree(), ST.sec);
    if (tp && !tp.flat && !(tp.id in navState)) setFold(tp.id, true);
    try {
      await flushNow();
      const [cfg, look] = await Promise.all([api('/api/settings'), api('/api/gorunum').catch(() => null)]);
      ST.CFG = cfg; LOOK = look;
      ST.CUR = clone(cfg.settings); ST.BASE = clone(cfg.settings);
      ST.pendSecret = {}; ST.failed = {}; ST.errs = {}; ST.editing = null;
    } catch (e) { console.error(e); toast(`Ayarlar açılamadı: ${Yardim.hataMetni(e)}`, true); return; }
    setHash();
    setQuery('');
    renderAll();
    if (!dlg.open) dlg.showModal();
  }
  window.openSettings = openSettings;
  window.renderSettings = () => { if (dlg.open && ST.CFG) renderAll(); };
  window.catchOpinion = catchOpinion;
  window.settingsOnLook = () => { if (dlg.open && ST.sec === 'gorunum-karakter' && !lookDraft) renderBody(); };
  // WebSocket/akis 'status' olayi: odaktaki alani bozmadan yalnizca durum parcalarini yenile
  window.settingsOnStatus = () => {
    if (!dlg.open || !ST.CFG) return;
    if (!ST.q.trim()) renderNav();
    renderHead();
    if (ST.sec === 'whatsapp') {
      const w = S?.status?.whatsapp || {};
      const need = Boolean(w.ok) === !$('#waSearch');
      if (need && document.activeElement?.id !== 'waSearch') { const el = $('#setCustom'); if (el) el.innerHTML = waChatsHtml(); if ($('#waSearch') && !WA_CHATS) api('/api/whatsapp/chats').then((r) => { WA_CHATS = r; renderWaRows(); }).catch(() => { WA_CHATS = { chats: [] }; }); }
    }
  };

  // ---------- disa/ice aktar, varsayilana don ----------
  const known = () => new Map(flat(ST.CFG.defaults || {}));
  // Toplu islem (varsayilana don / ice aktar) yalnizca semadaki sade ayarlara dokunur. Baglanti, hesap, acma-kapama ve gizliler bunun disindadir.
  const NEVER = (k) => /^whatsapp\./.test(k) || /\.enabled$/.test(k) || /^email\.(user|imapHost|imapPort|smtpHost|smtpPort)$/.test(k) || k === 'calendar.icalUrl' || SECRET_KEYS.includes(k);
  const bulkOk = (k) => FIELDS.has(k) && !NEVER(k) && !locked(k);
  const labelList = (keys) => keys.slice(0, 12).map((k) => `• ${FIELDS.get(k)?.label || k}`).join('\n') + (keys.length > 12 ? `\n… ve ${keys.length - 12} tane daha` : '');
  async function applyBulk(patch, doneText) {
    await flushNow();
    const { ok, errs } = await sendPatch(patch);
    const bad = Object.keys(errs);
    toast(bad.length ? `${ok.length} ayar uygulandı, ${bad.length} ayar uygulanamadı: ${bad.map((k) => FIELDS.get(k)?.label || k).join(', ')} (${errs[bad[0]]})` : doneText(ok.length), bad.length > 0);
    if (ok.some((k) => /^voice\./.test(k))) resetElevenSafe();
    await reopen();
  }
  function exportSettings() {
    const o = clone(ST.BASE);
    for (const k of SECRET_KEYS) delv(o, k);
    delete o.locked;
    const blob = new Blob([JSON.stringify({ seneschalAyarlari: 1, surum: S?.version || '', ayarlar: o }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'seneschal-ayarlar.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Ayarlar indirildi (anahtarlar ve şifreler dahil değil)');
  }
  async function importSettings(file) {
    let j;
    try { j = JSON.parse(await file.text()); } catch { return toast('Dosya okunamadı: geçerli bir JSON değil', true); }
    await flushNow();
    const src = j && typeof j === 'object' ? (j.ayarlar && typeof j.ayarlar === 'object' ? j.ayarlar : j.settings && typeof j.settings === 'object' ? j.settings : j) : {};
    const kn = known();
    const patch = {};
    for (const [k, v] of flat(src)) {
      if (!kn.has(k) || !bulkOk(k)) continue;
      const d = kn.get(k);
      if (Array.isArray(d) !== Array.isArray(v) || typeof d !== typeof v) continue;
      if (!same(getv(ST.BASE, k), v)) patch[k] = v;
    }
    const keys = Object.keys(patch);
    if (!keys.length) return toast('İçe aktarılacak yeni bir ayar yok');
    const names = labelList(keys);
    if (!await confirmDialog({ baslik: `${keys.length} ayar değişecek`, govde: `${names}\nAnahtarlar, şifreler, hesap ve kanal bağlantıları ile yetkiler etkilenmez.`, onay: 'İçe aktar' })) return;
    await applyBulk(patch, (n) => `${n} ayar içe aktarıldı`);
  }
  async function resetDefaults() {
    if (!ST.CFG.defaults) return toast('Sunucu varsayılanları vermedi');
    await flushNow();
    const patch = {};
    for (const [k, v] of flat(ST.CFG.defaults)) if (bulkOk(k) && !same(getv(ST.BASE, k), v)) patch[k] = v;
    const keys = Object.keys(patch);
    if (!keys.length) return toast('Zaten varsayılan');
    if (!await confirmDialog({ baslik: `${keys.length} ayar varsayılana dönecek`, govde: `${labelList(keys)}\nAnahtarlar, şifreler, hesap ve kanal bağlantıları ile yetkiler olduğu gibi kalır.`, onay: 'Varsayılana dön', tehlikeli: true })) return;
    await applyBulk(patch, (n) => `${n} ayar varsayılana döndü`);
  }

  // ---------- olaylar ----------
  const body = $('#setBody');
  const errToast = (e) => toastErr(e);
  const lbl = (key) => FIELDS.get(key)?.label || key;

  const ACT = {
    saglayiciSec: async (b) => { setv(ST.CUR, 'llm.provider', b.dataset.p); touch('llm.provider'); await flushNow(); await reopen(); },
    testModel: async (b) => { b.disabled = true; b.textContent = 'Deneniyor…'; await flushNow(); const r = await api('/api/settings/test-model', {}); toast(r.ok ? 'Bağlantı tamam' : String(r.error || 'Model yanıt vermedi'), !r.ok); await reopen(); },
    restartCh: async (b) => { b.disabled = true; await window.restartChannels(); await reopen(); },
    gnDenetle: async (b) => { b.disabled = true; try { await api('/api/guncelleme/denetle', {}); } catch (e) { toastErr(e); } await reopen(); },
    adDegistir: async (b) => {
      const ad = ($('#fAd')?.value || '').trim();
      if (!ad) return;
      b.disabled = true;
      try { const r = await api('/api/kimlik/ad', { ad }); toast(`Adı artık ${r.yeni}.`); await reopen(); } catch (e) { toastErr(e); b.disabled = false; }
    },
    gnKur: async (b) => { b.disabled = true; try { await api('/api/guncelleme/kur', {}); toast('Kuruluyor; Seneschal birazdan yeniden açılır.'); } catch (e) { toastErr(e); b.disabled = false; } },
    oaBasla: async (b) => { b.disabled = true; try { await api('/api/oauth/basla', { p: b.dataset.p }); } catch (e) { toastErr(e); } await reopen(); },
    oaVazgec: async (b) => { await api('/api/oauth/vazgec', { p: b.dataset.p }); await reopen(); },
    oaCikis: async (b) => { const a = OAUTH[b.dataset.p]?.ad || b.dataset.p; if (!await confirmDialog({ baslik: `${a} çıkışı yapılsın mı?`, govde: 'İzin bu bilgisayardan silinir.', onay: 'Çıkış yap', tehlikeli: true })) return; await api('/api/oauth/cikis', { p: b.dataset.p }); await reopen(); },
    oaKopya: async (b) => { try { await navigator.clipboard.writeText(b.dataset.kod); toast('Kopyalandı'); } catch { /* */ } },
    waStart: async () => { await api('/api/settings', { whatsapp: { enabled: true } }); await reopen(); },
    waCancel: async () => { await api('/api/settings', { whatsapp: { enabled: false } }); await reopen(); },
    waLogout: async () => { if (!await confirmDialog({ baslik: 'WhatsApp bağlantısı kaldırılsın mı?', govde: 'Bu bilgisayarın WhatsApp cihaz bağlantısı kapanır. Tekrar bağlamak için QR kodu yeniden okutman gerekir.', onay: 'Kaldır', tehlikeli: true })) return; await api('/api/whatsapp/logout', {}); await reopen(); },
    mailTest: async (b) => {
      b.disabled = true; b.textContent = 'Bağlanıyor…';
      if (!getv(ST.CUR, 'email.enabled')) setv(ST.CUR, 'email.enabled', true);
      ST.skipMailHook = true;
      try { await flushNow(); } finally { ST.skipMailHook = false; }
      const r = await api('/api/email/check', {}).catch((e) => ({ ok: false, error: e.message }));
      toast(r.ok ? `Bağlandı · ${r.yeni ?? 0} yeni posta` : `Bağlanamadı: ${r.error}`, !r.ok);
      await reopen();
    },
    calSync: async (b) => { b.disabled = true; await flushNow(); const r = await api('/api/calendar/sync', {}).catch((e) => ({ ok: false, error: e.message })); toast(r.ok ? `${r.count ?? 0} etkinlik` : String(r.error || 'Eşitlenemedi'), !r.ok); await reopen(); },
    speak: () => { setSpeak(!speak); renderBody(); },
    baglantiKur: async (b) => {
      const kutu = b.closest('[data-bkart]');
      const degerler = Object.fromEntries([...kutu.querySelectorAll('[data-bdeg]')].map((i) => [i.dataset.bdeg, i.value]));
      b.disabled = true;
      try { await api('/api/baglanti/kur', { id: b.dataset.id, degerler }); toast('Kuruldu; bağlanıyor'); await reopen(); } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); }
    },
    baglantiKaldir: async (b) => {
      b.disabled = true;
      try { await api('/api/baglanti/kaldir', { id: b.dataset.id }); toast('Kaldırıldı'); await reopen(); } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); }
    },
    aramaDene: async (b) => { b.disabled = true; await flushNow(); try { const r = await api('/api/arama/dene', {}); toast(r.ok ? 'Arıyorum…' : `Olmadı: ${r.hata}`, !r.ok); } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); } b.disabled = false; },
    uyanmaOgret: () => kalibreAc(),
    uyanmaIndir: async (b) => { b.disabled = true; try { await api('/api/uyanma/indir', {}); toast('Ses modeli iniyor'); } catch (e) { b.disabled = false; toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); } },
    elevenTest: async (b) => { b.disabled = true; await flushNow(); try { await playEleven('Merhaba, artık bu sesle konuşacağım.'); } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); } b.disabled = false; },
    autostart: async (b) => { const on = !b.classList.contains('on'); const r = await api('/api/autostart', { on }); ST.CFG.autostart.on = r.on; toast(r.on ? 'Windows açılınca başlayacak' : 'Otomatik başlatma kapandı'); renderBody(); },
    // Butun veri disari: sahibi AKTAR yazar (sifirlamadaki desen); sunucu POST + onay metni ister
    doExport: async () => {
      if (!Yardim.onayUygun($('#fExport').value, 'AKTAR')) return toast('İndirmek için AKTAR yaz', true);
      const sifre = $('#fExportSifre')?.value || '';
      if (sifre && sifre.length < 8) return toast('Şifre en az 8 karakter olmalı', true);
      try {
        const veri = await api('/api/export', { onay: 'AKTAR', ...(sifre ? { sifre } : {}) });
        const blob = new Blob([JSON.stringify(veri, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = `${S?.kimlik?.ad || 'seneschal'}-${new Date().toISOString().slice(0, 10)}${sifre ? '-sifreli' : ''}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        $('#fExport').value = ''; if ($('#fExportSifre')) $('#fExportSifre').value = '';
        toast(sifre ? 'Şifreli olarak indirildi' : 'Veriler indirildi');
      } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); }
    },
    doReset: async () => {
      if (!Yardim.sifirlaUygun($('#fReset').value)) return toast('Devam etmek için SIFIRLA yaz', true);
      await api('/api/reset', { onay: 'SIFIRLA' });
      toast('Sıfırlandı; eski veri yedekte'); dlg.close(); store.set('setupHidden', ''); load();
    },
    yedekGeri: async (b) => {
      const y = (YEDEKLER || []).find((x) => x.id === b.dataset.id);
      if (!y) return;
      if (!await confirmDialog({ baslik: `${yedekZamani(y.ts)} yedeğine dönülsün mü?`, govde: 'Hafıza ve sohbetler o ana döner. Şu anki hali de yedeklenir.\nAyarlar ve yetkiler değişmez.', onay: 'Geri yükle', tehlikeli: true })) return;
      b.disabled = true;
      try { await api('/api/yedekler/geri', { id: y.id }); toast('Geri yüklendi'); dlg.close(); load(); } catch (e) { b.disabled = false; toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); }
    },
    doSil: async () => {
      if (!Yardim.onayUygun($('#fSil').value, 'SIL')) return toast('Silmek için SIL yaz', true);
      if (!await confirmDialog({ baslik: 'Her şey silinsin mi?', govde: 'Hafıza, konuşmalar ve bütün yedekler silinir.\nAyarlar ve bağlantılar kalır.', onay: 'Kalıcı sil', tehlikeli: true })) return;
      await api('/api/reset', { onay: 'SIL', kalici: true });
      toast('Silindi'); dlg.close(); store.set('setupHidden', ''); load();
    },
    kilitKur: async () => {
      const varMi = Boolean(ST.CFG?.kilit?.var);
      const sor = (baslik, govde) => onayDlgAc({ baslik, govde, onay: 'Devam', girdi: { etiket: baslik, sifre: true } }).then((r) => (r.ok ? r.deger : null));
      const eski = varMi ? await sor('Şu anki şifre', '') : '';
      if (varMi && !eski) return;
      const yeni = await sor('Yeni şifre', 'En az 6 karakter.');
      if (!yeni) return;
      if (await sor('Yeni şifre (tekrar)', '') !== yeni) return toast('Şifreler aynı değil', true);
      try {
        const { token } = await Yardim.apiCagri((u, i) => fetch(u, i), '/api/kilit/kur', { sifre: yeni, ...(varMi ? { eski } : {}) });
        Yardim.kilit.anahtar = token || '';
        ST.CFG.kilit = { var: true }; renderBody(); toast(varMi ? 'Şifre değişti' : 'Ayar kilidi kuruldu');
      } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); }
    },
    kilitKaldir: async () => {
      const sifre = await onayDlgAc({ baslik: 'Ayar kilidi kaldırılsın mı?', govde: 'Onaylamak için şifreni gir.', onay: 'Kaldır', tehlikeli: true, girdi: { etiket: 'Şifre', sifre: true } }).then((r) => (r.ok ? r.deger : null));
      if (!sifre) return;
      try {
        await Yardim.apiCagri((u, i) => fetch(u, i), '/api/kilit/kaldir', { sifre });
        Yardim.kilit.anahtar = '';
        ST.CFG.kilit = { var: false }; renderBody(); toast('Ayar kilidi kaldırıldı');
      } catch (e) { toast(`Olmadı: ${Yardim.hataMetni(e)}`, true); }
    },
    exportSettings, importSettings: () => $('#setImportFile').click(), defaults: resetDefaults,
    secretEdit: (b) => { ST.editing = b.dataset.key; refreshRow(b.dataset.key); },
    secretClear: async (b) => { const k = b.dataset.key; if (!await confirmDialog({ baslik: `${lbl(k)} kaldırılsın mı?`, govde: 'Kayıtlı anahtar bu bilgisayardan silinir; ilgili özellik yeni bir anahtar girene kadar çalışmaz.', onay: 'Kaldır', tehlikeli: true })) return; ST.pendSecret[k] = ''; await flushNow(); },
    // gorunum
    lookChoose: () => api('/api/say', { text: 'Bugün ne giymek istersin? Kendin seç.' }).then(() => toast(`${S?.kimlik?.ad || 'Seneschal'} seçiyor…`)),
    lookAuto: () => setLook({ otomatik: !LOOK.otomatik }),
    lookFx: () => { const off = !fxOff(); try { localStorage.setItem('seneschal-efekt', off ? 'kapali' : 'acik'); } catch { /* gizli pencere */ } fx(); renderBody(); },
    lookGender: () => setLook({ cinsiyet: LOOK.cinsiyet === 'kadin' ? 'erkek' : 'kadin' }),
    lookReset: () => { lookDraft = null; renderBody(); },
    lookWear: async () => {
      const since = Date.now() - 1000;
      const { tilsim, ...giy } = lookDraft;
      const b = {};
      if (tilsim !== LOOK.tilsim) b.tilsim = tilsim;
      if (JSON.stringify(giy) !== JSON.stringify(LOOK.giyili)) b.giy = giy;
      await setLook(b);
      applyTilsim(LOOK);
      lookOpinion = { since, wait: true };
      renderBody();
    },
  };
  async function setLook(b) { LOOK = await api('/api/gorunum', b); lookDraft = null; renderBody(); }
  // Adımı öğret: pet mikrofonu dinler, duyduklarini sunucuya yazar; bu pencere kisa aralikla durumu sorar
  async function kalibreAc() {
    const ad = S?.uyanma?.ad || 'adım';
    const d = document.createElement('dialog');
    d.className = 'onay-dlg';
    d.innerHTML = `<div class="onay"><h3>Adını öğret</h3><div class="onay-govde" id="kalMetin"></div><ul id="kalListe" style="margin:8px 0 0;padding-left:18px;max-height:180px;overflow:auto"></ul><div class="acts"><button type="button" class="btn" data-k="vazgec">Vazgeç</button><button type="button" class="btn primary" data-k="ileri"></button></div></div>`;
    document.body.append(d);
    let zaman = null;
    let asama = 'ad';
    const kapat = async (vazgec) => { clearInterval(zaman); if (vazgec) await api('/api/uyanma/kalibre', { islem: 'vazgec' }).catch(() => {}); d.close(); d.remove(); };
    const ciz = (durum) => {
      asama = durum?.asama || asama;
      const liste = asama === 'ad' ? (durum?.adlar || []).map((a) => a.vosk + (a.yazi ? ` → ${a.yazi}` : '')) : (durum?.cumleler || []);
      d.querySelector('#kalMetin').textContent = asama === 'ad' ? `“${ad}” de, 5-6 kez, arada birer saniye bekleyerek. Bir kez de biraz uzaktan.` : 'Şimdi adın geçmeyen 3-4 cümle söyle; ne olursa.';
      d.querySelector('#kalListe').innerHTML = liste.length ? liste.map((x) => `<li>${esc(x)}</li>`).join('') : '<li style="list-style:none;opacity:.6">Dinliyor…</li>';
      const ileri = d.querySelector('[data-k="ileri"]');
      ileri.textContent = asama === 'ad' ? 'Devam' : 'Bitir';
      ileri.disabled = !liste.length;
    };
    d.addEventListener('cancel', (e) => { e.preventDefault(); kapat(true); });
    d.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k;
      if (k === 'vazgec') return kapat(true);
      if (k !== 'ileri') return;
      try {
        if (asama === 'ad') { ciz((await api('/api/uyanma/kalibre', { islem: 'cumle' })).durum); return; }
        const r = await api('/api/uyanma/kalibre', { islem: 'bitir' });
        await kapat(false);
        toast(r.bicim.length + r.yazi.length ? `${r.bicim.length + r.yazi.length} biçim öğrendi` : 'Yeni bir şey öğrenmedi; zaten tanıyordu');
        refreshStatus();
      } catch (er) { toast(`Olmadı: ${Yardim.hataMetni(er)}`, true); }
    });
    try { ciz((await api('/api/uyanma/kalibre', { islem: 'basla' })).durum); } catch (er) { d.remove(); toast(`Olmadı: ${Yardim.hataMetni(er)}`, true); return; }
    d.showModal();
    zaman = setInterval(async () => {
      try { const r = await api('/api/uyanma/kalibre'); if (!r.durum) return kapat(false); ciz(r.durum); } catch { /* sonra */ }
    }, 800);
  }
  function refreshRow(key) {
    const row = document.getElementById(`setting-field-${key}`);
    if (row) row.outerHTML = renderField(FIELDS.get(key), ST.CUR);
    const el = document.getElementById(`setting-field-${key}`)?.querySelector('[data-secret]');
    if (el) el.focus();
    if (ST.errs[key]) setErr(key, ST.errs[key]);
  }
  const lookPick = (v) => { lookDraft = { ...(lookDraft || lookBase()), [lookTab]: v }; lookOpinion = null; renderBody(); };

  body.addEventListener('click', async (e) => {
    const t = e.target;
    try {
      const sm = t.closest('details[data-advsec] > summary');
      if (sm) { advUser = sm.parentElement; return; } // acilma toggle olayinda islenir
      if (t.closest('[data-mback]')) { ST.mobList = true; applyMob(); return; }
      const kg = t.closest('[data-keygo]');
      if (kg) { const k = kg.dataset.keygo; const f = FIELDS.get(k); if (f) { if (!(f.show && !f.show(ST.CUR))) ST.editing = k; go(f.sec, k); } return; }
      const act = t.closest('[data-act]');
      if (act && ACT[act.dataset.act]) {
        const eski = act.textContent; // hata olursa dugme 'Deneniyor...'da kilitli kalmasin
        try { await ACT[act.dataset.act](act); } finally { if (act.isConnected) { act.disabled = false; act.textContent = eski; } }
        return;
      }
      const kEl = t.closest('[data-k]');
      if (kEl && !kEl.disabled) {
        const f = FIELDS.get(kEl.dataset.k);
        if (f?.type === 'toggle') { const v = !kEl.classList.contains('on'); setv(ST.CUR, f.key, v); syncDom(f.key, true); touch(f.key); if (f.key === 'notifications.enabled') renderBody(); return; }
        if (f?.type === 'select' && kEl.dataset.v !== undefined) { setv(ST.CUR, f.key, kEl.dataset.v); touch(f.key); renderBody(); return; }
      }
      const th = t.closest('[data-theme]');
      if (th) { store.set('theme', th.dataset.theme); applyTheme(); renderBody(); return; }
      const pr = t.closest('[data-preset]');
      if (pr) {
        const p = EMAIL_PRESETS[pr.dataset.preset];
        for (const k of ['imapHost', 'imapPort', 'smtpHost', 'smtpPort']) { setv(ST.CUR, `email.${k}`, p[k]); syncDom(`email.${k}`, true); touch(`email.${k}`); }
        body.querySelectorAll('[data-preset]').forEach((x) => x.classList.toggle('sel', x === pr));
        const small = document.querySelector('#setting-field-email-preset small'); if (small) small.textContent = p.hint;
        return;
      }
      const bs = t.closest('[data-becerisil]');
      if (bs) {
        if (!await confirmDialog({ baslik: 'Beceri silinsin mi?', govde: `"${bs.dataset.becerisil}" becerisi silinecek. Gerekirse yeniden yazar, sen yine onaylarsın.`, onay: 'Sil', tehlikeli: true })) return;
        await api('/api/beceri/sil', { ad: bs.dataset.becerisil });
        ST.CFG.beceriler = (ST.CFG.beceriler || []).filter((b) => b.ad !== bs.dataset.becerisil); renderBody(); toast('Beceri silindi'); return;
      }
      const pm = t.closest('[data-perm]');
      if (pm) {
        if (pm.dataset.mode === 'izinli' && !await confirmDialog({ baslik: 'Sormadan yapabilsin mi?', govde: 'Bu işlemi bundan sonra sana sormadan yapacak. Dilediğin zaman geri alabilirsin.', onay: 'İzin ver', tehlikeli: true })) return;
        ST.CFG.perms = (await api('/api/perms', { tool: pm.dataset.perm, mode: pm.dataset.mode })).perms; renderBody(); toast('Yetki güncellendi'); return;
      }
      const ms = t.closest('[data-misafir]');
      if (ms) { await api('/api/misafir', { anahtar: ms.dataset.misafir, seviye: ms.dataset.seviye }); renderBody(); toast('Seviye güncellendi'); return; }
      const me = t.closest('[data-misafirengel]');
      if (me) { const on = !me.classList.contains('on'); await api('/api/misafir', { anahtar: me.dataset.misafirengel, engel: on }); renderBody(); toast(on ? 'Engellendi' : 'Engel kalktı'); return; }
      const wb = t.closest('[data-wablock]');
      if (wb) {
        const on = !wb.classList.contains('on');
        await api('/api/whatsapp/block', { id: wb.dataset.wablock, name: wb.dataset.waname, on });
        const c = WA_CHATS?.chats?.find((x) => x.id === wb.dataset.wablock); if (c) c.blocked = on;
        toast(on ? `${wb.dataset.waname || 'Sohbet'} artık okunmayacak` : `${wb.dataset.waname || 'Sohbet'} yeniden okunacak`);
        await reopen(); return;
      }
      const lt = t.closest('[data-looktab]'); if (lt) { lookTab = lt.dataset.looktab; renderBody(); return; }
      const lg = t.closest('[data-gender]'); if (lg) { await setLook({ cinsiyet: lg.dataset.gender }); return; }
      const lp = t.closest('[data-pick]'); if (lp) { lookPick(lp.dataset.pick); return; }
    } catch (err) { errToast(err); }
  });

  // Gelismis bolum: durum hatirlanir; kullanici actiginda govdenin altinda kalmasin diye gorunur yere kaydirilir
  let advUser = null;
  body.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d?.matches?.('details[data-advsec]')) return;
    advSet(d.dataset.advsec, d.open);
    if (d.open && advUser === d) { advUser = null; revealAdv(d); }
  }, true);
  function revealAdv(d) {
    try {
      d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const r = d.getBoundingClientRect(); const b = body.getBoundingClientRect();
      if (r.height > b.height) d.scrollIntoView({ block: 'start', behavior: 'smooth' }); // govdeden uzunsa baslik gorunsun
    } catch { /* onemsiz */ }
  }

  body.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'waSearch') { waQuery = el.value; renderWaRows(); return; }
    if (el.matches('[data-custom]')) {
      lookDraft = { ...(lookDraft || lookBase()), [lookTab]: el.value.toLowerCase() };
      const big = $('.lookbig'); if (big) big.outerHTML = fig(lookDraft, LOOK.cinsiyet, 'lookbig'); // tum ekrani cizmek renk seciciyi kapatir
      return;
    }
    const key = el.dataset?.k;
    const f = key && FIELDS.get(key);
    if (!f || el.disabled) return;
    if (f.type === 'number') {
      const raw = el.value.trim();
      if (raw === '') return;
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      if (f.strict && (n < f.min || n > f.max || (f.int && !Number.isInteger(n)))) { setErr(key, `${f.min} ile ${f.max} arasında${f.int ? ' bir tam sayı' : ''} olmalı`); return; }
      setv(ST.CUR, key, n);
    } else if (f.type === 'list') setv(ST.CUR, key, el.value.split(f.multiline ? /[\n;]/ : /[,;\n]/).map((s) => s.trim()).filter(Boolean));
    else if (f.type === 'textarea') { setv(ST.CUR, key, el.value); const cn = el.closest('.sf')?.querySelector('.sf-count'); if (cn) cn.textContent = `${el.value.length}/${f.counter || ''}`; }
    else if (f.type === 'time') return;
    else if (f.type === 'text') { setv(ST.CUR, key, el.value.trim()); if (commitOnBlur(f)) return; }
    else return;
    touch(key);
  });
  body.addEventListener('change', (e) => {
    const el = e.target;
    if (el.matches('[data-custom]')) { lookPick(el.value.toLowerCase()); return; }
    const key = el.dataset?.k; const f = key && FIELDS.get(key);
    if (f?.type === 'select' && !f.seg) {
      setv(ST.CUR, key, el.value); touch(key);
      // Saglayici degisince o saglayicinin alanlari (anahtar ya da giris dugmesi) hemen gorunsun
      if (key === 'llm.provider') reopen().catch(errToast);
    }
    else if (f?.type === 'time' || f?.type === 'timepair') { setv(ST.CUR, key, el.value); touch(key); }
    else if (commitOnBlur(f)) { setv(ST.CUR, key, el.value.trim()); touch(key); flushNow(); }
  });
  // Odak cikinca ekrandaki deger gecerli son degere donsun (bos birakilmis sayi vb.)
  body.addEventListener('focusout', (e) => {
    const el = e.target;
    if (ST.voiceRefresh) setTimeout(() => { if (ST.voiceRefresh && !inField()) { ST.voiceRefresh = false; if (ST.sec.startsWith('ses')) renderBody(); } }, 700);
    if (el.dataset?.k) { const f = FIELDS.get(el.dataset.k); if (f && f.type !== 'toggle' && f.type !== 'select') { setTimeout(() => syncDom(el.dataset.k, true), 0); } return; }
    if (el.dataset?.secret) commitSecret(el);
  });
  function commitSecret(el) {
    const key = el.dataset.secret;
    if (el.dataset.done) return;
    const v = el.value.trim();
    el.dataset.done = '1';
    ST.editing = null;
    if (!v) { refreshRow(key); const r = document.getElementById(`setting-field-${key}`); r?.querySelector('[data-secret]')?.blur(); return; }
    ST.pendSecret[key] = v;
    delete ST.failed[key]; setErr(key, '');
    flushNow();
  }
  body.addEventListener('keydown', (e) => {
    const el = e.target;
    if (el.dataset?.secret) {
      if (e.key === 'Enter') { e.preventDefault(); commitSecret(el); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); el.dataset.done = '1'; ST.editing = null; refreshRow(el.dataset.secret); }
    }
  });
  // Esc, odaktaki gizli alani iptal ederken dialog'u kapatmasin
  dlg.addEventListener('cancel', (e) => {
    if (ST.q) { e.preventDefault(); setQuery(''); return; }
    if (ST.editing) { e.preventDefault(); const k = ST.editing; ST.editing = null; refreshRow(k); }
  });

  // menu: bolum, arama sonucu
  $('#setNav').addEventListener('click', (e) => {
    const r = e.target.closest('[data-go]');
    if (r) { go(r.dataset.go, r.dataset.gof || null); return; }
    const fl = e.target.closest('[data-fold]');
    if (fl) { const id = fl.dataset.fold; setFold(id, !SettingsNav.isOpen(navState, id, SettingsNav.topOf(navTree(), ST.sec)?.id)); renderNav(); return; }
    const tp = e.target.closest('[data-top]');
    if (tp && tp.matches('button')) {
      const id = tp.dataset.top; const cur = SettingsNav.topOf(navTree(), ST.sec)?.id;
      if (id === cur) { setFold(id, !SettingsNav.isOpen(navState, id, cur)); renderNav(); } // zaten icindeyken baslik katlar/acar
      else go(tp.dataset.first);
      return;
    }
    const b = e.target.closest('[data-sec]');
    if (b) go(b.dataset.sec);
  });
  const search = $('#setSearch');
  search.addEventListener('input', () => setQuery(search.value));
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (ST.q) setQuery(''); else dlg.close(); }
    else if (e.key === 'Enter') { const r = $('#setNav .set-res'); if (r) { e.preventDefault(); r.click(); } }
    else if (e.key === 'ArrowDown') { const r = $('#setNav .set-res'); if (r) { e.preventDefault(); r.focus(); } }
  });
  $('#setNav').addEventListener('keydown', (e) => {
    if (!e.target.matches('.set-res')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = e.key === 'ArrowDown' ? e.target.nextElementSibling : e.target.previousElementSibling; if (n?.matches('.set-res')) n.focus(); else if (e.key === 'ArrowUp') search.focus(); }
  });
  // Yazarken arama: bir alana odakli degilken yazilabilir bir tusa basilirsa arama kutusuna gecer
  document.addEventListener('keydown', (e) => {
    if (!dlg.open || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.key.length !== 1 || document.querySelector('#onayDlg[open]')) return;
    const a = document.activeElement;
    if (a && (a.matches('input, textarea, select, [contenteditable]') || (a.tagName === 'BUTTON' && e.key === ' '))) return;
    if (e.key === ' ' && !ST.q) return;
    e.preventDefault();
    search.focus();
    setQuery(search.value + e.key);
  });

  $('#setImportFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importSettings(f).catch(errToast); });

  // Panel kapanirken bekleyen kayit bitirilir; kaydedilemeyen ayar varsa sessizce kaybolmasin
  dlg.addEventListener('close', async () => {
    clearHash(); setQuery('');
    await flushNow();
    const bad = [...new Set([...Object.keys(ST.failed), ...Object.keys(ST.errs || {}).filter((k) => ST.errs[k])])];
    if (bad.length) toast(`Kaydedilemeyen ayar var: ${bad.slice(0, 3).map(lbl).join(', ')}${bad.length > 3 ? ` ve ${bad.length - 3} tane daha` : ''}. Değişiklik uygulanmadı.`, true);
  });

  // Derin baglanti: #ayarlar/<bolum>
  function onHash() {
    const m = /^#ayarlar(?:\/([\w-]+))?$/.exec(location.hash);
    if (!m) return;
    const id = SettingsNav.resolve(navTree(), m[1]) || ST.sec;
    if (!dlg.open || id !== ST.sec) openSettings(id);
  }
  window.addEventListener('hashchange', onHash);
  onHash();
})();
