'use strict';
// Arayuzun saf mantik parcalari: DOM'a bagli degil, test/arayuz-akis.test.js'te sinanir.
// Klasik script olarak ilk yuklenir; window.Yardim altinda toplanir (app.js ve digerleri oradan kullanir).
(function (root) {
  const AG_HATASI = "Seneschal'a ulaşılamıyor. Açık mı?";
  const HTTP = {
    400: 'Geçersiz istek',
    401: 'Bu işlem için yetkin yok',
    403: 'Bu işlem için yetkin yok',
    404: 'Bulunamadı',
    409: 'Çakışma: aynı şey başka yerden değişmiş olabilir',
    413: 'Gönderilen veri çok büyük',
    429: 'Çok sık denendi, biraz bekle',
  };

  // Sunucu {error} verdiyse o, yoksa duruma gore Turkce metin
  function httpMesaji(status, sunucu) {
    if (typeof sunucu === 'string' && sunucu.trim()) return sunucu.trim();
    if (HTTP[status]) return HTTP[status];
    if (status >= 500) return `Sunucu hatası (${status})`;
    return `İstek başarısız (HTTP ${status})`;
  }

  // fetch + ag hatasi/HTTP hatasi cevirisi. Basariliysa Response doner. Hatada Error: .ag (ag koptu) ya da .status
  async function istek(fetchFn, u, init) {
    let r;
    try { r = await fetchFn(u, init); } catch (e) { throw Object.assign(new Error(AG_HATASI), { ag: true, neden: e }); }
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw Object.assign(new Error(httpMesaji(r.status, j?.error)), { status: r.status });
    }
    return r;
  }
  // Ayar kilidi anahtari: sekme kapaninca unutulur (sessionStorage); sunucu 15 dk sonra zaten gecersiz sayar
  const kilit = {
    get anahtar() { try { return sessionStorage.getItem('seneschal-kilit') || ''; } catch { return ''; } },
    set anahtar(v) { try { if (v) sessionStorage.setItem('seneschal-kilit', v); else sessionStorage.removeItem('seneschal-kilit'); } catch { /* gizli pencere */ } },
  };
  async function apiCagri(fetchFn, u, body) {
    const k = kilit.anahtar;
    const ek = k ? { 'X-Seneschal-Kilit': k } : {};
    const init = body === undefined ? { headers: ek } : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1', ...ek }, body: JSON.stringify(body) };
    const r = await istek(fetchFn, u, init);
    return r.json().catch(() => ({}));
  }

  // Toast suresi: metin uzadikca uzar; en az 2.8 sn, hatada en az 5 sn, en cok 12 sn
  function toastSuresi(text, hata) {
    const taban = hata ? 5000 : 2800;
    return Math.min(12000, Math.max(taban, 1500 + String(text ?? '').length * 60));
  }

  // "SIFIRLA": buyuk/kucuk harf ve Turkce i/ı ayrimi onemsiz (sifirla, sıfırla, SIFIRLA)
  function onayUygun(v, kelime) {
    return String(v ?? '').trim().toLocaleUpperCase('en-US').replace(/İ/g, 'I') === kelime;
  }
  function sifirlaUygun(v) { return onayUygun(v, 'SIFIRLA'); }

  // Tarayici konusma tanima hata kodu -> kullaniciya metin (null: sessiz gec)
  function micHata(kod) {
    if (kod === 'no-speech' || kod === 'aborted') return null;
    if (kod === 'audio-capture') return 'Mikrofon bulunamadı';
    if (kod === 'not-allowed' || kod === 'service-not-allowed') return 'Mikrofon izni yok';
    if (kod === 'network') return 'Ses tanıma servisine ulaşılamadı';
    return 'Ses tanıma durdu';
  }

  const agMesaji = (e) => e?.name === 'TypeError' && /failed to fetch|network|load failed/i.test(e.message);
  const agHatasi = (e) => Boolean(e?.ag) || agMesaji(e);
  const yuklemeDurumu = (e) => (agHatasi(e) ? 'Seneschal kapalı' : 'Ekran çizilemedi');
  function hataMetni(e) {
    if (agMesaji(e)) return AG_HATASI;
    const m = typeof e === 'string' ? e : e?.message;
    return m && String(m).trim() ? String(m) : 'Beklenmeyen bir hata oldu';
  }
  const kisalt = (s, n) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

  // Mesaj gonderimi: girdi hemen temizlenir (hizli his), gonderim basarisizsa geri yuklenir; surerken ikinci gonderim yok sayilir.
  // oku(): { text, imgs } | null; gonder(v): Promise<boolean>. Doner: true / false / null (bos ya da kilitli)
  function gonderici({ oku, temizle, geriYukle, gonder, basarisiz }) {
    let kilit = false;
    return async function () {
      if (kilit) return null;
      const v = oku();
      if (!v) return null;
      kilit = true;
      temizle();
      let ok = false;
      try { ok = (await gonder(v)) === true; } catch { ok = false; } finally { kilit = false; }
      if (!ok) { geriYukle(v); basarisiz?.(v); }
      return ok;
    };
  }

  // Dugme koruyucusu: islem boyunca disabled (istege bagli metin), hata -> bildir, finally geri ac
  async function guard(btn, fn, bildir, { metin } = {}) {
    if (btn?.disabled) return undefined;
    const eski = btn?.textContent;
    if (btn) { btn.disabled = true; if (metin) btn.textContent = metin; }
    try { return await fn(); } catch (e) { bildir?.(e); return undefined; } finally {
      if (btn && btn.isConnected !== false) { btn.disabled = false; if (metin) btn.textContent = eski; }
    }
  }

  // Odak tuzagi: n odaklanabilir oge, i su an odakta olan (-1: katman icinde degil). Doner: odaklanacak indeks | null (tarayici sussun) | -1 (oge yok)
  function odakDongusu(n, i, shift) {
    if (n === 0) return -1;
    if (i < 0) return shift ? n - 1 : 0;
    if (shift && i === 0) return n - 1;
    if (!shift && i === n - 1) return 0;
    return null;
  }

  // Ustteki "yeni surum hazir" seridi: kurulu uygulamada pet indirmeyi bitirdiyse ve sahibi bu surumu "Sonra" ile gecmediyse
  function guncellemeSerit(g, gecilen) {
    const s = g && g.paket && g.pet && g.pet.durum === 'hazir' ? (g.pet.surum || g.son || '') : null;
    if (s == null || (s && s === gecilen)) return null;
    return { surum: s, metin: `Yeni sürüm hazır${s ? ` (${s})` : ''}. Kurulsun mu? Seneschal kapanıp yeniden açılır.` };
  }
  root.Yardim = { guncellemeSerit, AG_HATASI, httpMesaji, istek, apiCagri, kilit, toastSuresi, onayUygun, sifirlaUygun, micHata, agHatasi, yuklemeDurumu, hataMetni, kisalt, gonderici, guard, odakDongusu };
})(typeof window !== 'undefined' ? window : globalThis);
