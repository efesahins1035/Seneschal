'use strict';
// Liste filtreleri: ortak, kompakt bir cubuk (metin arama + cok secimli cipler + zaman) ve yerel suzme.
// Durum gorunum basina localStorage'da. Veri/cizim app.js'te; burasi yalniz suzgec ve cubuk.
// Sunucu aramasi (GET /api/ara) filtre aktifken eski kayitlari da bulmak icin: Flt.remote(view).
// Hafiza ve eylem gorunumu icin saf yardimcilar (DOM yok; test/arayuz-hafiza.test.js vm icinde calistirir)
const HafizaGor = (() => {
  const GUN = 86400e3;
  const KAYNAK = { sahip_acik: 'Sen söyledin', sahip_sohbet: 'Sohbetten', cikarim: 'Çıkarım', sistem: 'Sistem' };
  const durumEtiketi = (m) => (m.core ? 'Temel' : m.durum === 'yerlesik' ? 'Yerleşik' : 'Geçici');
  const kaynakEtiketi = (k) => (!k ? '' : String(k).startsWith('olay:') ? 'Olaydan' : KAYNAK[k] || '');
  const gunMetni = (n) => (Number(n) > 0 ? `${Number(n)} günde anıldı` : '');
  function sonGorulme(ts, now = Date.now()) {
    if (!Number.isFinite(Number(ts)) || ts === null) return '';
    const ms = Math.max(0, now - ts);
    if (ms < 60e3) return 'az önce';
    const g = Math.floor(ms / GUN);
    if (g < 1) return 'bugün';
    if (g < 30) return `${g} gün önce`;
    if (g < 365) return `${Math.floor(g / 30)} ay önce`;
    return `${Math.floor(g / 365)} yıl önce`;
  }
  const yuzde = (c) => Math.round(Math.min(1, Math.max(0, Number(c) || 0)) * 100);
  // suzgec anahtarlari: yerlesik | gecici | sonuyor (sonuyor, durumla birlikte tasinabilir)
  const etiketler = (m) => [m.core || m.durum === 'yerlesik' ? 'yerlesik' : 'gecici', ...(m.sonuyor ? ['sonuyor'] : [])];
  const suz = (liste, anahtar) => (anahtar && anahtar !== 'tumu' ? liste.filter((m) => etiketler(m).includes(anahtar)) : liste);
  // ~4 satir ya da 300 karakter; fazlasi "Tamamini goster" ile acilir
  function kisalt(metin, satir = 4, enCok = 300) {
    const t = String(metin ?? '');
    let kisa = t.split('\n').slice(0, satir).join('\n');
    if (kisa.length > enCok) kisa = kisa.slice(0, enCok);
    return { kisa, uzun: kisa !== t };
  }
  // Eylem argumanlari okunur bicimde: komut varsa basta ve oldugu gibi, diger alanlar 'alan: deger' satirlari
  const argsMetni = (a) => {
    if (a == null) return '';
    if (typeof a !== 'object') return String(a);
    const yaz = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
    const ana = a.komut ?? a.kod ?? null;
    const diger = Object.entries(a).filter(([k, v]) => k !== 'komut' && k !== 'kod' && v != null && v !== '').map(([k, v]) => `${k}: ${yaz(v)}`);
    return [ana != null ? yaz(ana) : null, ...diger].filter(Boolean).join('\n');
  };
  return { durumEtiketi, kaynakEtiketi, gunMetni, sonGorulme, yuzde, etiketler, suz, kisalt, argsMetni };
})();

// Ana panel saf mantigi (DOM yok; test/arayuz-panel.test.js vm icinde calistirir)
const PanelGor = (() => {
  const SA = 3600e3;
  const nearBottom = (sh, st, ch, esik = 140) => sh - st - ch < esik;
  const rozetler = (S, now = Date.now()) => ({
    akis: (S.events || []).filter((e) => e.status === 'yeni').length,
    eylem: (S.actions || []).filter((a) => ['golge', 'onay_bekliyor'].includes(a.status) && !a.feedback).length,
    hafiza: (S.memories || []).filter((m) => Number(m.ts) > now - 24 * SA).length,
    not: (S.agenda || []).filter((a) => a.status === 'acik').length,
  });
  const IC = new Set(['unut', 'kendime_not', 'hatirla', 'hafizayi_guncelle', 'hafizada_ara', 'tepki_kaydet', 'sahibimin_adi', 'adimi_koy', 'sistem_durumu', 'gundem_guncelle']);
  const eylemIc = (a) => (typeof a.ic === 'boolean' ? a.ic : IC.has(a.tool));
  const KISA = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
  const INSAN = {
    unut: 'Bir bilgiyi unuttu', kendime_not: 'Kendine not aldı', hatirla: 'Hafızasına yazdı', hafizayi_guncelle: 'Bir anıyı düzeltti', hafizada_ara: 'Hafızasına baktı',
    komut_calistir: 'Komut çalıştırdı', web_ara: 'İnternette aradı', sayfa_oku: 'Bir sayfa okudu', dosya_oku: 'Bir dosya okudu', klasor_listele: 'Bir klasöre baktı', dosyala: 'Bir dosyayı yerleştirdi',
    gundem_ekle: 'Gündeme ekledi', gundem_guncelle: 'Gündemi güncelledi', sahibine_soyle: 'Sana yazdı', baskasina_mesaj: 'Birine mesaj hazırladı', eposta_gonder: 'E-posta hazırladı',
    whatsapp_oku: "WhatsApp'a baktı", ekrana_bak: 'Ekranına baktı', tepki_kaydet: 'Bir ders çıkardı', onayla: 'Kararını uyguladı',
  };
  // Durum bitmemisse gecmis zaman yalan olur: "Komut calistirdi: X" -> "Izin bekliyor: X" vb.
  const KIP = { onay_bekliyor: 'İzin bekliyor', golge: 'Gölgede kaldı', reddedildi: 'Sen reddettin', engellendi: 'Engellendi', hata: 'Yapamadı', ertelendi: 'Ertelendi' };
  function eylemInsan(a) {
    const ham = eylemInsanHam(a);
    const k = KIP[a.status];
    if (!k) return ham;
    const i = ham.indexOf(': ');
    return i > 0 ? `${k}: ${ham.slice(i + 2)}` : `${k}: ${ham}`;
  }
  function eylemInsanHam(a) {
    if (a.insan) return String(a.insan);
    const baz = INSAN[a.tool] || 'Bir iş yaptı';
    const g = a.args && typeof a.args === 'object' ? a.args : {};
    const det = [g.metin, g.text, g.komut, g.baslik, g.konu, g.sorgu, g.q, g.ad].find((v) => typeof v === 'string' && v.trim());
    return det ? `${baz}: ${KISA(det, 80)}` : baz;
  }
  const eylemTier = (a) => (a.status === 'golge' ? 'gölgede' : a.status === 'onay_bekliyor' || (a.tier === 'sorarak' && a.status === 'yapildi') ? 'senin onayınla' : '');
  const senDili = (t) => String(t ?? '').replace(/\bSahibin\b/g, 'Senin').replace(/\bsahibin\b/g, 'senin').replace(/\bSahibine\b/g, 'Sana').replace(/\bsahibine\b/g, 'sana')
    .replace(/\bSahibi\b/g, 'Sen').replace(/\bsahibi\b/g, 'sen').replace(/\bSahip\b/g, 'Sen').replace(/\bsahip\b/g, 'sen');
  // Niyet/gundem: ozet varsa o (soluk tek satir), yoksa metnin ilk cumlesi; tam metin tiklayinca
  function ozetSatiri(it, alan = 'text') {
    const ham = String(it?.[alan] ?? it?.text ?? it?.note ?? '');
    const tam = senDili(ham).trim();
    const ilk = (tam.match(/^.*?[.!?](?=\s|$)/s) || [tam])[0].trim();
    const ozet = it?.ozet ? String(it.ozet) : KISA(ilk, 100);
    return { ozet, tam, farkli: Boolean(tam) && tam !== ozet };
  }
  const KANAL = { web: 'Panel', telegram: 'Telegram', whatsapp: 'WhatsApp', email: 'E-posta', ses: 'Ses' };
  const kanalEtiketi = (c) => KANAL[c] || '';
  const ONES = ['a', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a']; // sifir bir iki uc dort bes alti yedi sekiz dokuz
  const TENS = { 1: 'a', 2: 'ye', 3: 'a', 4: 'a', 5: 'ye' }; // on yirmi otuz kirk elli
  function susBitisMetni(bitis) {
    if (!Number.isFinite(Number(bitis)) || !bitis) return '';
    const d = new Date(bitis); const h = d.getHours(); const m = d.getMinutes();
    const ek = m % 10 ? ONES[m % 10] : m ? TENS[m / 10] : 'a';
    const ek2 = ek === 'ye' ? 'ye' : ek;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}'${ek2} kadar susuyor`;
  }
  function susDakika(secim, now = Date.now()) {
    if (secim === 'saat') return 60;
    if (secim === 'sabah') {
      const d = new Date(now); d.setHours(8, 0, 0, 0);
      if (d.getTime() <= now) d.setDate(d.getDate() + 1);
      return Math.max(1, Math.round((d.getTime() - now) / 60e3));
    }
    return 0;
  }
  const zihinCipleri = (counts, turler) => Object.entries(turler).filter(([k]) => (counts[k] || 0) > 0).map(([k, t]) => [k, t, counts[k]]);
  // nodes: oncelik sirasina dizili [{n,i}]; ayni etiket bir kez, en cok N
  function etiketSec(nodes, metin, n = 8) {
    const gorulen = new Set(); const out = [];
    for (const x of nodes) {
      const t = String(metin(x.n) || '').trim().toLocaleLowerCase('tr');
      if (!t || gorulen.has(t)) continue;
      gorulen.add(t); out.push(x);
      if (out.length >= n) break;
    }
    return out;
  }
  return { nearBottom, rozetler, eylemIc, eylemInsan, eylemTier, senDili, ozetSatiri, kanalEtiketi, susBitisMetni, susDakika, zihinCipleri, etiketSec, KISA };
})();

const Flt = (() => {
  const trl = (s) => String(s ?? '').toLocaleLowerCase('tr-TR');
  const ZAMAN = [['tumu', 'Tümü'], ['bugun', 'Bugün'], ['7gun', '7 gün']];
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const L = () => (typeof S !== 'undefined' && S ? S : {});
  const stat = (v) => (typeof statusName === 'function' ? statusName(v) : v);

  // ---------- ekran tanimlari ----------
  // tur: sunucu aramasi turu (yoksa yalniz yerel); hay: aranacak metin; ts: zaman damgasi;
  // groups: { key, label, param (sunucuya durum|kaynak olarak gider), opts(), pick(oge) }
  const SPEC = {
    ic: { ph: 'Aklından geçenlerde ara…', tur: 'ic', hay: (m) => m.text, ts: (m) => m.ts, groups: [] },
    akis: {
      ph: 'Gördüklerinde ara…', tur: 'olay', hay: (e) => `${e.text} ${e.source} ${e.why || ''}`, ts: (e) => e.ts,
      groups: [
        { key: 'kaynak', label: 'Kaynak', param: 'kaynak', pick: (e) => e.source, opts: () => uniq(['dosya', 'eposta', 'takvim', 'bildirim', 'whatsapp', 'ritim', ...(L().events || []).map((e) => e.source)]).map((v) => [v, v]) },
        { key: 'durum', label: 'Durum', param: 'durum', pick: (e) => e.status, opts: () => ['yeni', 'not_edildi', 'dusunuldu', 'hata'].map((v) => [v, stat(v)]) },
      ],
    },
    eylem: {
      ph: 'Yaptıklarında ara…', tur: 'eylem', hay: (a) => `${a.tool} ${JSON.stringify(a.args ?? '')} ${a.result || ''} ${a.reason || ''}`, ts: (a) => a.ts,
      groups: [
        { key: 'durum', label: 'Durum', param: 'durum', pick: (a) => a.status, opts: () => ['yapildi', 'golge', 'onay_bekliyor', 'ertelendi', 'reddedildi', 'engellendi', 'hata'].map((v) => [v, stat(v)]) },
        { key: 'arac', label: 'Araç', param: 'kaynak', pick: (a) => a.tool, opts: () => uniq((L().actions || []).map((a) => a.tool)).sort().map((v) => [v, v]) },
        // "Iç isler" varsayilan gizli; secilince listeye eklenir (suzgec degil, gorunurluk: app.js paintList)
        { key: 'ic', label: 'Göster', pick: () => 'ic', opts: () => ((L().actions || []).some((a) => PanelGor.eylemIc(a)) ? [['ic', 'İç işler']] : []) },
      ],
    },
    hafiza: {
      ph: 'Hafızada ara…', tur: 'hafiza', hay: (m) => `${m.subject} ${m.text} ${m.kind}`, ts: (m) => m.updated || m.ts,
      groups: [
        { key: 'tur', label: 'Tür', param: 'durum', pick: (m) => m.kind, opts: () => Object.entries(typeof KIND !== 'undefined' ? KIND : {}).map(([k, v]) => [k, v]) },
        { key: 'durum', label: 'Durum', pick: HafizaGor.etiketler, opts: () => [['yerlesik', 'Yerleşik'], ['gecici', 'Geçici'], ['sonuyor', 'Sönüyor']] },
        { key: 'cekirdek', label: 'Önem', param: 'kaynak', pick: (m) => (m.core ? 'cekirdek' : 'normal'), opts: () => [['cekirdek', 'temel'], ['normal', 'normal']] },
      ],
    },
    not: {
      ph: 'Gündem ve notlarda ara…', tur: 'gundem', hay: (a) => `${a.title} ${a.note || ''}`, ts: (a) => a.updated || a.ts,
      groups: [{ key: 'durum', label: 'Durum', param: 'durum', pick: (a) => a.status, opts: () => [['acik', 'açık'], ['bitti', 'bitti'], ['iptal', 'iptal']] }],
    },
    wards: {
      ph: "Ward'larda ara…", tur: null, hay: (w) => `${w.ad} ${w.aciklama || ''}`, ts: (w) => w.updated,
      groups: [{ key: 'kayit', label: 'Tür', pick: (w) => (w.kayitli ? 'kayitli' : 'gecici'), opts: () => [['kayitli', 'kayıtlı'], ['gecici', 'geçici']] }],
    },
    takvim: { ph: 'Başlık, yer ya da notta ara…', tur: null, hay: (i) => `${i.baslik} ${i.yer || ''} ${i.takvim || ''} ${i.not || ''} ${i.aciklama || ''}`, ts: null, groups: [] },
    sohbet: {
      ph: 'Bu sohbette ara…', tur: null, hay: (m) => m.text, ts: (m) => m.ts,
      groups: [{ key: 'kimden', label: 'Kimden', pick: (m) => (m.role === 'sahip' ? 'sahip' : 'seneschal'), opts: () => [['sahip', 'Sen'], ['seneschal', 'Seneschal']] }],
    },
  };
  const LISTS = ['ic', 'akis', 'eylem', 'hafiza', 'not'];

  // ---------- durum ----------
  const ST = {};
  const blank = () => ({ q: '', chips: {}, zaman: 'tumu' });
  function get(view) {
    if (ST[view]) return ST[view];
    let st = blank();
    try { const j = JSON.parse(localStorage.getItem(`flt:${view}`) || 'null'); if (j && typeof j === 'object') st = { ...blank(), ...j, chips: j.chips && typeof j.chips === 'object' ? j.chips : {} }; } catch { /* gizli pencere */ }
    return (ST[view] = st);
  }
  function save(view) { try { localStorage.setItem(`flt:${view}`, JSON.stringify(ST[view])); } catch { /* onemsiz */ } }
  function active(view) {
    const st = get(view);
    return (st.q.trim() ? 1 : 0) + Object.values(st.chips).reduce((n, a) => n + a.length, 0) + (st.zaman !== 'tumu' ? 1 : 0);
  }
  function cutoff(zaman) {
    if (zaman === 'bugun') { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
    if (zaman === '7gun') return Date.now() - 7 * 864e5;
    return 0;
  }

  // ---------- suzme ----------
  function timeOk(spec, st, it) {
    if (st.zaman === 'tumu' || !spec.ts) return true;
    const t = spec.ts(it);
    return t == null || t >= cutoff(st.zaman);
  }
  function apply(view, arr, { text = true } = {}) {
    const spec = SPEC[view], st = get(view);
    if (!spec || !arr) return arr || [];
    const q = trl(st.q.trim());
    return arr.filter((it) => {
      if (text && q && !trl(spec.hay(it)).includes(q)) return false;
      for (const g of spec.groups) { const sel = st.chips[g.key]; if (sel?.length && ![].concat(g.pick(it)).some((v) => sel.includes(v))) return false; }
      return timeOk(spec, st, it);
    });
  }
  // Gundem ekraninda "kendine notlar": durum cipi secilmisse gizlenir, metin ve zaman suzulur
  function notes(arr) {
    const st = get('not');
    if (st.chips.durum?.length) return [];
    const q = trl(st.q.trim());
    return (arr || []).filter((n) => (!q || trl(`${n.sahibine || ''} ${n.text}`).includes(q)) && (st.zaman === 'tumu' || n.ts >= cutoff(st.zaman) || n.due >= cutoff(st.zaman)));
  }
  const chat = (msgs) => apply('sohbet', msgs);

  // Sunucu aramasi: filtre aktifken; yerel sonuclarla birlestirilir (Turkce buyuk/kucuk harf farki icin)
  let remoteSeq = 0;
  function remote(view, local) {
    const spec = SPEC[view];
    if (!spec?.tur || !active(view)) return null;
    const st = get(view);
    const p = new URLSearchParams({ tur: spec.tur, limit: '200' });
    if (st.q.trim()) p.set('q', st.q.trim());
    for (const g of spec.groups) if (g.param && st.chips[g.key]?.length) p.set(g.param, [...(p.get(g.param) ? [p.get(g.param)] : []), ...st.chips[g.key]].join(','));
    if (st.zaman === 'bugun') p.set('gun', '1'); else if (st.zaman === '7gun') p.set('gun', '7');
    const my = ++remoteSeq;
    return api(`/api/ara?${p}`).then((r) => {
      if (my !== remoteSeq) return null; // daha yeni bir arama basladi
      const seen = new Set();
      const out = [];
      for (const it of [...r.sonuc, ...local]) { const k = it.id ?? JSON.stringify(it); if (!seen.has(k)) { seen.add(k); out.push(it); } }
      return out.filter((it) => timeOk(spec, st, it) && spec.groups.every((g) => g.param || !st.chips[g.key]?.length || [].concat(g.pick(it)).some((v) => st.chips[g.key].includes(v)))); // "Bugun" sunucuda 24 saat; burada gece yarisindan
    }).catch(() => null);
  }

  // ---------- cubuk ----------
  const rl = () => renderList();
  const handlers = { ic: rl, akis: rl, eylem: rl, hafiza: rl, not: rl, wards: () => renderWards(), takvim: () => renderTakvim(), sohbet: () => renderMessages() };
  const open = {}; // sohbet cubugu acik mi
  function on(view, fn) { handlers[view] = fn; }
  const fire = (view) => handlers[view]?.();

  function chipsHtml(view) {
    const spec = SPEC[view], st = get(view);
    const groups = spec.groups.map((g) => {
      const opts = g.opts();
      for (const v of st.chips[g.key] || []) if (!opts.some(([k]) => k === v)) opts.push([v, v]); // secili ama veride artik yoksa da gorunsun
      if (!opts.length) return '';
      return `<div class="fb-g"><span class="fb-gl">${esc(g.label)}</span>${opts.map(([k, l]) => `<button type="button" class="fb-chip${(st.chips[g.key] || []).includes(k) ? ' on' : ''}" data-fg="${g.key}" data-fv="${esc(k)}" aria-pressed="${(st.chips[g.key] || []).includes(k)}">${esc(l)}</button>`).join('')}</div>`;
    });
    if (spec.ts) groups.push(`<div class="fb-g"><span class="fb-gl">Zaman</span>${ZAMAN.map(([k, l]) => `<button type="button" class="fb-chip${st.zaman === k ? ' on' : ''}" data-fg="zaman" data-fv="${k}" aria-pressed="${st.zaman === k}">${l}</button>`).join('')}</div>`);
    return groups.join('');
  }
  // host icinde, before'dan once cubugu kurar/gunceller; metin kutusu yeniden cizimde yerinde kalir
  function bar(view, host, before) {
    const spec = SPEC[view];
    if (!spec || !host) return null;
    const id = LISTS.includes(view) ? 'fb-list' : `fb-${view}`;
    let el = document.getElementById(id);
    if (el && el.dataset.v !== view) { el.remove(); el = null; }
    const st = get(view);
    if (!el) {
      el = document.createElement('div');
      el.id = id; el.className = 'fbar'; el.dataset.v = view;
      el.innerHTML = `<div class="fb-row"><input type="search" class="fb-q" placeholder="${esc(spec.ph)}" autocomplete="off" spellcheck="false" aria-label="${esc(spec.ph)}">
        <span class="fb-badge" hidden></span><button type="button" class="fb-clear" hidden>Temizle</button><span class="fb-count" aria-live="polite"></span></div><div class="fb-chips"></div>`;
      host.insertBefore(el, before || null);
      el.querySelector('.fb-q').value = st.q;
    } else if (before && el.nextElementSibling !== before && el.parentNode === host) host.insertBefore(el, before);
    const q = el.querySelector('.fb-q');
    if (document.activeElement !== q && q.value !== st.q) q.value = st.q;
    el.querySelector('.fb-chips').innerHTML = chipsHtml(view);
    const n = active(view);
    el.querySelector('.fb-badge').hidden = !n;
    el.querySelector('.fb-badge').textContent = n;
    el.querySelector('.fb-clear').hidden = !n;
    el.classList.toggle('on', n > 0);
    if (view === 'sohbet') el.hidden = !(n > 0 || open.sohbet);
    return el;
  }
  function count(view, shown, total) {
    const el = document.getElementById(LISTS.includes(view) ? 'fb-list' : `fb-${view}`);
    const c = el?.querySelector('.fb-count');
    if (c) c.textContent = !active(view) ? '' : total != null ? `${shown} / ${total}` : `${shown} sonuç`;
  }
  function hide(view, yes) {
    const el = document.getElementById(LISTS.includes(view) ? 'fb-list' : `fb-${view}`);
    if (el) el.hidden = Boolean(yes);
  }

  // Eslesen metni vurgula (sohbet ve listeler)
  function highlight(root, q, sel) {
    const needle = trl(String(q || '').trim());
    if (!root || !needle) return;
    for (const scope of sel ? root.querySelectorAll(sel) : [root]) {
      const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('button, summary, pre.raw, details.thought, mark, time, .meta') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      const nodes = [];
      for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
      for (const n of nodes) {
        const txt = n.nodeValue, low = trl(txt);
        if (low.length !== txt.length || !low.includes(needle)) continue;
        const frag = document.createDocumentFragment();
        let at = 0;
        for (let i = low.indexOf(needle); i !== -1; i = low.indexOf(needle, at)) {
          frag.append(txt.slice(at, i));
          const m = document.createElement('mark'); m.textContent = txt.slice(i, i + needle.length); frag.append(m);
          at = i + needle.length;
        }
        frag.append(txt.slice(at));
        n.replaceWith(frag);
      }
    }
  }

  // Sohbet basligindaki arama dugmesi (cubuk yalniz isteyince ya da filtre varken gorunur)
  function chatToggle() {
    const slot = document.querySelector('#chatTitle .ct-slot');
    if (!slot || slot.querySelector('.ct-search')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'icon-btn ct-search'; b.title = 'Bu sohbette ara'; b.setAttribute('aria-label', 'Bu sohbette ara');
    b.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    b.onclick = () => {
      open.sohbet = !open.sohbet;
      const el = bar('sohbet', document.getElementById('v-sohbet'), document.getElementById('msgs'));
      if (el && open.sohbet) el.querySelector('.fb-q').focus();
      if (!open.sohbet && active('sohbet')) { ST.sohbet = blank(); save('sohbet'); bar('sohbet', document.getElementById('v-sohbet'), document.getElementById('msgs')); fire('sohbet'); }
    };
    slot.appendChild(b);
  }

  // ---------- olaylar ----------
  let qTimer = 0;
  document.addEventListener('input', (e) => {
    const inp = e.target.closest?.('.fb-q');
    if (!inp) return;
    const view = inp.closest('.fbar').dataset.v;
    get(view).q = inp.value; save(view);
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { refreshBar(view); fire(view); }, 200);
  });
  document.addEventListener('click', (e) => {
    const barEl = e.target.closest?.('.fbar');
    if (!barEl) return;
    const view = barEl.dataset.v;
    const st = get(view);
    const chip = e.target.closest('.fb-chip');
    if (chip) {
      const g = chip.dataset.fg, v = chip.dataset.fv;
      if (g === 'zaman') st.zaman = v;
      else { const a = st.chips[g] || (st.chips[g] = []); const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); if (!a.length) delete st.chips[g]; }
    } else if (e.target.closest('.fb-clear')) { ST[view] = blank(); barEl.querySelector('.fb-q').value = ''; }
    else return;
    save(view);
    refreshBar(view);
    fire(view);
  });
  function refreshBar(view) {
    const el = document.getElementById(LISTS.includes(view) ? 'fb-list' : `fb-${view}`);
    if (!el) return;
    const st = get(view), n = active(view);
    el.querySelector('.fb-chips').innerHTML = chipsHtml(view);
    el.querySelector('.fb-badge').hidden = !n; el.querySelector('.fb-badge').textContent = n;
    el.querySelector('.fb-clear').hidden = !n;
    el.classList.toggle('on', n > 0);
    const q = el.querySelector('.fb-q'); if (document.activeElement !== q) q.value = st.q;
  }

  return { SPEC, get, active, apply, notes, chat, remote, bar, count, hide, on, highlight, chatToggle, LISTS };
})();
