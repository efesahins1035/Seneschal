'use strict';
// Beklentiler ve Iliskiler ekranlari. app.js'in yardimcilarini (api, esc, dt, toast, guard, confirmDialog, adSor) kullanir.
(() => {
  const BK = { veri: null };
  const IL = { veri: null, q: '', acik: new Set() };
  const KISI_T = new Set(['kisi', 'ajan', 'sahip']);
  const TUR = { kisi: 'kişi', ajan: 'ajan', isyeri: 'iş yeri', kurum: 'kurum', yer: 'yer', sey: 'şey', sahip: 'sen' };
  const KANAL = { whatsapp: 'WhatsApp', eposta: 'E-posta', telegram: 'Telegram', bildirim: 'Bildirim', telefon: 'Telefon' };
  const DURUM = { bekliyor: 'bekliyor', geldi: 'geldi', gelmedi: 'gelmedi', iptal: 'iptal', soldu: 'düzen bitti' };
  const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const kaynakIsareti = (k) => (String(k || '').startsWith('olay') ? '<span class="chip" title="Bir olaydan (mesaj, e-posta) kendisi çıkardı">olaydan</span>' : '');

  function kalan(ts, now) {
    const d = ts - now;
    const s = Math.round(Math.abs(d) / 36e5);
    const t = s >= 48 ? `${Math.round(s / 24)} gün` : s >= 1 ? `${s} saat` : 'az';
    return d >= 0 ? `${t} kaldı` : `${t} geçti`;
  }
  const tarif = (b) => [b.kimden && `kimden: ${b.kimden}`, b.kaynak && `kaynak: ${b.kaynak}`, b.anahtar && `kelime: ${b.anahtar}`].filter(Boolean).join(' · ');

  // ---------- beklentiler ----------
  async function renderBeklenti() {
    const page = $('#beklentiPage');
    if (!BK.veri) page.innerHTML = '<div class="empty">Yükleniyor…</div>';
    try { BK.veri = await api('/api/beklentiler'); } catch (e) { toastErr(e); return; }
    const { bekleyen, kapanan, now } = BK.veri;
    $('#n-beklenti').textContent = bekleyen.length || '';
    const soz = bekleyen.filter((b) => b.tur !== 'duzen');
    const duzen = bekleyen.filter((b) => b.tur === 'duzen');
    const satir = (b, acik) => `<div class="row${acik ? '' : ' done'}"><div class="h"><b>${esc(b.ne)}</b><span>${dt(b.son)}</span>${acik ? `<span class="chip gold">${kalan(b.son, now)}</span>` : `<span class="chip t-${esc(b.durum)}">${esc(DURUM[b.durum] || b.durum)}</span>`}</div>
      ${tarif(b) ? `<div class="why">${esc(tarif(b))}</div>` : '<div class="why">Tanıma tarifi yok: gelse de anlayamaz, sadece süre dolunca hatırlar.</div>'}
      ${acik ? `<div class="acts"><button class="btn mini" data-bgeldi="${b.id}">Geldi</button><button class="btn mini" data-biptal="${b.id}" data-bduzen="${b.tur === 'duzen' ? 1 : ''}">${b.tur === 'duzen' ? 'Takip etme' : 'Bekleme'}</button></div>` : ''}</div>`;
    page.innerHTML = `<div class="wards-head"><div><h2>Beklentiler</h2><p>Olması gereken ama henüz olmamış şeyler. Gelince kendiliğinden kapanır; gelmezse fark eder ve ne yapacağına kendisi karar verir.</p></div></div>
      ${soz.length ? `<div class="list-sub">Sözler (biri bir şey göndereceğini, yapacağını söyledi)</div>${soz.map((b) => satir(b, true)).join('')}` : ''}
      ${duzen.length ? `<div class="list-sub">Fark ettiği düzenler (geçmişten kendisi öğrendi)</div>${duzen.map((b) => satir(b, true)).join('')}` : ''}
      ${!bekleyen.length ? '<div class="empty">Şu an beklediği bir şey yok. Biri "yarın gönderirim" dediğinde ya da bir şey düzenli gelmeye başladığında burada görünür.</div>' : ''}
      ${kapanan.length ? `<div class="list-sub">Son 30 gün</div>${kapanan.map((b) => satir(b, false)).join('')}` : ''}`;
  }

  // ---------- iliskiler ----------
  function eslesir(v, q) {
    if (!q) return true;
    const n = norm(q);
    return [v.ad, ...v.adlar, ...(v.etiketler || []), ...v.kimlikler.map((k) => k.deger), ...v.bilgiler.map((b) => b.bilgi), ...v.baglar.map((g) => `${g.a_ad} ${g.tur} ${g.b_ad}`)].some((x) => norm(x).includes(n));
  }
  function bagSatiri(g, id) {
    const metin = g.a === id
      ? `${esc(g.tur)} → <a href="#" data-ilgit="${g.b}">${esc(g.b_ad)}</a>`
      : `<a href="#" data-ilgit="${g.a}">${esc(g.a_ad)}</a> → ${esc(g.tur)} → bu`;
    return `<li>${metin}${g.notu ? ` <span class="why">(${esc(g.notu)})</span>` : ''} ${kaynakIsareti(g.kaynak)}<button class="x" title="Bu bağı sil" data-ilsil="bag" data-id="${g.id}">✕</button></li>`;
  }
  function kart(v) {
    const ac = IL.acik.has(v.id);
    // Kapaliyken: anahtar kelimeler ve baglar. Anahtar kelime yoksa son bilgi (tam haliyle; ayrinti acinca)
    const et = v.etiketler || [];
    const ozet = [...v.baglar.slice(0, 2).map((g) => (g.a === v.id ? `${g.tur} → ${g.b_ad}` : `${g.a_ad} → ${g.tur} → bu`)), ...(et.length ? [] : v.bilgiler.slice(-1).map((b) => b.bilgi))].join(' · ');
    return `<div class="row iliski${ac ? ' acik' : ''}" id="varlik-${v.id}">
      <div class="h" data-iltoggle="${v.id}" style="cursor:pointer"><b>${esc(v.ad)}</b><span class="chip">${esc(TUR[v.tur] || v.tur)}</span>${et.map((t) => `<span class="chip il-etiket">${esc(t)}</span>`).join('')}${v.adlar.map((a) => `<span class="chip">${esc(a)}</span>`).join('')}${v.kimlikler.map((k) => `<span class="chip gold" title="${esc(KANAL[k.kanal] || k.kanal)} kimliği">${esc(KANAL[k.kanal] || k.kanal)}: ${esc(k.deger)}</span>`).join('')}<span class="spacer"></span><span>${v.baglar.length} bağ · ${v.bilgiler.length} bilgi</span></div>
      ${ac ? `
        ${v.kimlikler.length ? `<div class="list-sub">Kimlikleri</div><ul class="il-list">${v.kimlikler.map((k) => `<li>${esc(KANAL[k.kanal] || k.kanal)}: ${esc(k.deger)}<button class="x" title="Bu kimlik bu kişi değil" data-ilsil="kimlik" data-id="${v.id}" data-deger="${esc(k.deger)}">✕</button></li>`).join('')}</ul>` : ''}
        ${v.baglar.length ? `<div class="list-sub">Bağları</div><ul class="il-list">${v.baglar.map((g) => bagSatiri(g, v.id)).join('')}</ul>` : ''}
        ${v.bilgiler.length ? (() => { const li = (b) => `<li>${esc(b.bilgi)} ${kaynakIsareti(b.kaynak)}<button class="x" title="Bu bilgiyi sil" data-ilsil="bilgi" data-id="${b.id}">✕</button></li>`; const son = v.bilgiler.slice(-5); const eski = v.bilgiler.slice(0, -5); return `<div class="list-sub">Bildikleri</div><ul class="il-list">${son.map(li).join('')}</ul>${eski.length ? `<details class="il-eski"><summary>+${eski.length} eski bilgi</summary><ul class="il-list">${eski.map(li).join('')}</ul></details>` : ''}`; })() : ''}
        <div class="acts"><button class="btn mini" data-ilbilgi="${v.id}">Bilgi ekle</button><button class="btn mini" data-ilbirles="${v.id}">${KISI_T.has(v.tur) ? 'Başka biriyle aynı kişi…' : 'Başka bir kayıtla aynı…'}</button>${v.tur === 'sahip' ? '' : `<button class="btn mini danger" data-ilsil="varlik" data-id="${v.id}">Sil</button>`}</div>`
      : ozet ? `<div class="why">${esc(ozet)}</div>` : ''}
    </div>`;
  }
  async function renderIliski({ yukle = true } = {}) {
    const page = $('#iliskiPage');
    if (yukle || !IL.veri) {
      if (!IL.veri) page.innerHTML = '<div class="empty">Yükleniyor…</div>';
      try { IL.veri = (await api('/api/iliskiler')).varliklar; } catch (e) { toastErr(e); return; }
    }
    const list = IL.veri;
    // Kisiler (gercek insanlar ve kisilik atfedilenler) ayri; kurum, hizmet ve yerler altta, kapali
    const KISI = new Set(['kisi', 'ajan', 'sahip']);
    const zayifMi = (v) => v.tur === 'kisi' && !v.baglar.length && !v.kimlikler.length && v.bilgiler.length > 0 && v.bilgiler.every((b) => String(b.kaynak).startsWith('olay'));
    $('#n-iliski').textContent = list.filter((v) => (v.tur === 'kisi' || v.tur === 'ajan') && !zayifMi(v)).length || '';
    const sirali = list.filter((v) => eslesir(v, IL.q)).sort((a, b) => (a.tur === 'sahip' ? -1 : b.tur === 'sahip' ? 1 : b.updated - a.updated));
    // Yalniz disaridan (grup mesaji, e-posta) bir kez gorulen, sahibine hicbir bagi ve kanal kimligi olmayan kisiler
    // tanidik sayilmaz: altta, kapali durur (eski kayitlar; yenileri artik boyle acilmaz)
    const zayif = zayifMi;
    const shown = sirali.filter((v) => KISI.has(v.tur) && !zayif(v));
    const gorulen = sirali.filter((v) => KISI.has(v.tur) && zayif(v));
    const diger = sirali.filter((v) => !KISI.has(v.tur));
    const odak = document.activeElement?.id === 'ilq';
    page.innerHTML = `<div class="wards-head"><div><h2>İlişkiler</h2><p>Kim kimdir, kimin nesi, neyin sahibi. Konuştukça ve gördükçe öğrenir; bir kişinin WhatsApp'ını bir kez tanıyınca ondan gelen her mesajda kim olduğunu bilir. Yanlışı sil, eksiği ekle.</p></div></div>
      <input id="ilq" type="search" placeholder="Kişi, iş yeri, bilgi ara…" value="${esc(IL.q)}" style="width:100%;margin-bottom:12px;padding:9px 12px;border:1px solid var(--line-2);border-radius:9px;background:var(--panel);font-size:var(--fs-md)">
      ${shown.map(kart).join('') || `<div class="empty">${IL.q ? 'Eşleşen kişi yok.' : 'Henüz kimseyi tanımıyor. Ona insanlarından bahsettikçe ya da mesajlarından anladıkça burada bir ağ oluşur.'}</div>`}
      ${gorulen.length ? `<details class="il-diger"${IL.q ? ' open' : ''}><summary>Yalnız gruplarda görülenler (${gorulen.length})</summary>${gorulen.map(kart).join('')}</details>` : ''}
      ${diger.length ? `<details class="il-diger"${IL.q ? ' open' : ''}><summary>Kurumlar, hizmetler ve yerler (${diger.length})</summary>${diger.map(kart).join('')}</details>` : ''}`;
    if (odak) { const i = $('#ilq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }

  document.addEventListener('input', (e) => { if (e.target.id === 'ilq') { IL.q = e.target.value; renderIliski({ yukle: false }); } });
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-bgeldi],[data-biptal],[data-iltoggle],[data-ilgit],[data-ilsil],[data-ilbilgi],[data-ilbirles]');
    if (!t) return;
    if (t.dataset.bgeldi) return guard(t, async () => { await api('/api/beklenti/durum', { id: Number(t.dataset.bgeldi), durum: 'geldi' }); toast('Geldi olarak işaretlendi'); await renderBeklenti(); });
    if (t.dataset.biptal) {
      if (t.dataset.bduzen && !(await confirmDialog({ baslik: 'Bu düzeni takip etmesin mi?', govde: 'Bir daha bu düzeni öğrenmeye çalışmaz.', onay: 'Takip etme' }))) return;
      return guard(t, async () => { await api('/api/beklenti/durum', { id: Number(t.dataset.biptal), durum: 'iptal' }); toast('Artık beklemiyor'); await renderBeklenti(); });
    }
    if (t.dataset.iltoggle) { const id = Number(t.dataset.iltoggle); if (IL.acik.has(id)) IL.acik.delete(id); else IL.acik.add(id); return renderIliski({ yukle: false }); }
    if (t.dataset.ilgit) {
      e.preventDefault();
      const id = Number(t.dataset.ilgit);
      IL.acik.add(id); IL.q = '';
      await renderIliski({ yukle: false });
      $(`#varlik-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (t.dataset.ilsil) {
      const tur = t.dataset.ilsil;
      if (tur === 'varlik' && !(await confirmDialog({ baslik: 'Bu kaydı sil?', govde: 'Bütün bilgileri, kimlikleri ve bağlarıyla birlikte silinir.', onay: 'Sil', tehlikeli: true }))) return;
      return guard(t, async () => { await api('/api/iliski/sil', { tur, id: Number(t.dataset.id), deger: t.dataset.deger }); toast('Silindi'); await renderIliski(); });
    }
    if (t.dataset.ilbilgi) {
      const bilgi = await adSor({ baslik: 'Ne biliyorsun?', etiket: 'Bilgi', ipucu: 'ör. Salı günleri dükkanı kapalı' });
      if (bilgi) await guard(t, async () => { await api('/api/iliski/bilgi', { id: Number(t.dataset.ilbilgi), bilgi }); toast('Eklendi'); await renderIliski(); });
      return;
    }
    if (t.dataset.ilbirles) {
      const id = Number(t.dataset.ilbirles);
      const diger = (IL.veri || []).filter((v) => v.id !== id);
      const ad = await adSor({ baslik: 'Hangisiyle aynı kişi?', govde: 'Adını yaz; ikisi tek kayıtta birleşir (adları, kimlikleri, bilgileri ve bağları).', etiket: 'Ad', ipucu: diger.slice(0, 3).map((v) => v.ad).join(', ') });
      if (!ad) return;
      const n = norm(ad);
      const aday = diger.filter((v) => norm(v.ad) === n || v.adlar.some((x) => norm(x) === n));
      const hedef = aday.length === 1 ? aday[0] : diger.filter((v) => norm(v.ad).includes(n)).length === 1 ? diger.find((v) => norm(v.ad).includes(n)) : null;
      if (!hedef) { toast(aday.length > 1 ? 'Birden fazla kayıt eşleşti; tam adını yaz.' : 'Böyle bir kayıt yok.', true); return; }
      return guard(t, async () => { await api('/api/iliski/birlestir', { kalan: id, katilan: hedef.id }); toast(`${hedef.ad} bu kayda katıldı`); await renderIliski(); });
    }
  });

  window.renderBeklenti = renderBeklenti;
  window.renderIliski = renderIliski;
})();
