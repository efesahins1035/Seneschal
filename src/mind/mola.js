// "Ne zaman" (SENESCHAL.md 3.2): acil olmayan bir seyi odaklanmis sahibine hemen soylemek onu boler.
// Zihin sahibine_soyle'da ne_zaman: 'mola' secerse soz burada bekler; sahibi ilk arasini verince (uygulama degistirir,
// kisa ara verir, bilgisayardan kalkar) ya da en gec suresi dolunca soylenir. Odaklanmamissa hemen soylenir.
// Odak: ayni uygulama en az ODAK_DK dakikadir onde ve sahibi basinda. Pencere basligi, icerik bilinmez.
export const ODAK_DK = 20;
export const EN_GEC_DK = 120;
const ANAHTAR = 'mola_bekleyen';

// Saf: onceki odak + simdiki olcum -> yeni odak ve "mola mi" (odaktan cikis)
export function odakAdim(onceki = null, { now, idle, app }) {
  const basinda = idle != null && idle < 120;
  if (!basinda || !app) return { odak: null, mola: Boolean(onceki && onceki.app && now - onceki.since >= ODAK_DK * 60e3) };
  if (onceki?.app === app) return { odak: onceki, mola: false };
  return { odak: { app, since: now }, mola: Boolean(onceki?.app && now - onceki.since >= ODAK_DK * 60e3) };
}

export const odaktaMi = (odak, now) => Boolean(odak?.app && now - odak.since >= ODAK_DK * 60e3);

export function bekleyenler(store) { return store.get(ANAHTAR, []) || []; }

export function birak(store, { mesaj, yol = 'yaz', olay = null, enGecDk = EN_GEC_DK }) {
  const now = store.now();
  const dk = Math.max(10, Math.min(8 * 60, Number(enGecDk) || EN_GEC_DK));
  const liste = [...bekleyenler(store), { mesaj: String(mesaj).slice(0, 2000), yol, olay, ts: now, son: now + dk * 60e3 }].slice(-20);
  store.set(ANAHTAR, liste);
  return liste.length;
}

// Teslim edilecekler: mola geldiyse hepsi, gelmediyse yalniz suresi dolanlar. Kalanlar saklanir.
export function teslimAl(store, { mola = false, now = store.now() } = {}) {
  const liste = bekleyenler(store);
  if (!liste.length) return [];
  const al = liste.filter((b) => mola || b.son <= now);
  if (!al.length) return [];
  store.set(ANAHTAR, liste.filter((b) => !al.includes(b)));
  return al;
}

// Molada birden cok soz birikmisse tek mesaj (art arda bildirim yagmasin). Hepsi sesliyse sesli; tek kaynak varsa o.
export function birlestir(al = []) {
  if (al.length <= 1) return al[0] || null;
  const kaynaklar = new Set(al.map((b) => b.olay?.source || null));
  return {
    mesaj: ['Sen çalışırken birkaç şey birikti:', ...al.map((b) => `• ${b.mesaj}`)].join('\n'),
    yol: al.every((b) => b.yol === 'sesli') ? 'sesli' : 'yaz',
    olay: kaynaklar.size === 1 ? al[0].olay : null,
  };
}

// Bekleyen soz yetki kapisini atlamaz: "sus"ta ve sessiz saatte soylenmez, bekler (suresi dolsa da)
export const tutulsunMu = (gate) => Boolean(gate?.muted || gate?.inQuietHours?.());
