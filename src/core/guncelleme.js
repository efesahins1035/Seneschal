// Uygulama ici guncelleme: GitHub Releases'teki son surume bakar.
//   Kurulu uygulama (Seneschal-Setup.exe): indirme ve kurma petin isi (electron-updater); pet durumunu buraya bildirir,
//     sahibi "simdi kur" deyince sunucu petten kurmasini ister ve duzgun kapanir.
//   Betikle ya da git ile kurulan: yalniz "yeni surum var" ve surum sayfasinin baglantisi.
// Denetim GitHub'a tek bir istek gonderir (surum sayfasi); sahibi hakkinda bir sey gitmez. Ayarlar > Hakkinda'dan kapatilir.

export const DEPO = 'efesahins1035/Seneschal';
const GUN = 86400e3;

// "v0.4.10" > "0.4.9"; on surum etiketi (0.5.0-beta) yeni sayilmaz
export function yeniMi(son, simdiki) {
  const p = (v) => String(v || '').replace(/^v/i, '').split('-')[0].split('.').map((x) => Number(x) || 0);
  if (/-/.test(String(son || ''))) return false;
  const [a, b] = [p(son), p(simdiki)];
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}

export function guncellemeKur({ surum, acik = () => true, paket = false, depo = DEPO, fetchImpl = (...a) => fetch(...a), onDegisti = () => {}, now = Date.now } = {}) {
  let d = { durum: 'bilinmiyor', simdiki: surum, son: null, notlar: '', url: null, denendi: null, hata: null };
  let pet = null; // kurulu uygulamada petin indirme durumu: { durum: 'indiriliyor'|'hazir'|'hata', surum, yuzde, hata }
  let zaman = null;
  const degis = (y) => { d = { ...d, ...y }; onDegisti(durum()); };

  const durum = () => ({ ...d, paket, ...(pet ? { pet } : {}), acik: acik() });

  async function kontrol() {
    if (!acik()) { degis({ durum: 'kapali' }); return durum(); }
    try {
      const r = await fetchImpl(`https://api.github.com/repos/${depo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Seneschal-guncelleme' }, signal: AbortSignal.timeout(15e3),
      });
      // Surum yok ya da depo herkese acik degil: hata degil, bakacak bir sey yok
      if (r.status === 404) { degis({ durum: 'yok', denendi: now(), hata: null }); return durum(); }
      if (!r.ok) throw new Error(`GitHub HTTP ${r.status}`);
      const j = await r.json();
      const son = String(j.tag_name || '').replace(/^v/i, '');
      degis({ durum: yeniMi(son, surum) ? 'var' : 'guncel', son, notlar: String(j.body || '').slice(0, 2000), url: j.html_url || null, denendi: now(), hata: null });
    } catch (e) {
      degis({ durum: 'hata', denendi: now(), hata: e.message || String(e) });
    }
    return durum();
  }

  return {
    durum,
    kontrol,
    // Acilistan bir dakika sonra, sonra gunde bir
    baslat({ ilkMs = 60e3, aralikMs = GUN } = {}) {
      clearTimeout(zaman);
      const tur = async () => { await kontrol(); zaman = setTimeout(tur, aralikMs); zaman.unref?.(); };
      zaman = setTimeout(tur, ilkMs);
      zaman.unref?.();
    },
    dur() { clearTimeout(zaman); },
    petBildir(p = {}) {
      const izinli = ['indiriliyor', 'hazir', 'hata', 'yok'];
      pet = izinli.includes(p.durum) ? { durum: p.durum, surum: p.surum ? String(p.surum).slice(0, 40) : null, yuzde: Number.isFinite(Number(p.yuzde)) ? Math.round(Number(p.yuzde)) : null, hata: p.hata ? String(p.hata).slice(0, 300) : null } : null;
      onDegisti(durum());
      return durum();
    },
    // Kurulabilir mi: kurulu uygulamada pet guncellemeyi indirmis olmali
    kurulabilir: () => paket && pet?.durum === 'hazir',
  };
}
