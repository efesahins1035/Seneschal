// Kendini genisletme (SENESCHAL.md 3.3, yol haritasi 4): yapamadigi bir isi Seneschal kendi becerisi olarak yazar.
// Beceri = adi, ne yaptigi, parametreleri olan bir PowerShell betigi. Ilke: yazmak serbest degil, KAYDETMEK sahibinin onayiyla.
//   - beceri_yaz yetki kapisindan gecer (varsayilan "sor"): sahibi izin sorusunda betigin TAMAMINI gorur, onaylarsa kaydolur.
//   - Kaydedilen betigin ozeti (sha256) tutulur; depoda degismisse calismaz (onaysiz kod calismaz).
//   - Parametreler betik metnine yapistirilmaz, ortam degiskeni olarak gecer ($env:P_ad): degerden kod enjeksiyonu olmaz.
//   - Calistirmak da kapidan: sahibi isteyince salt okuma betik serbest; gerisi ve olay turundakiler sorulur.
import crypto from 'node:crypto';

const ANAHTAR = 'beceriler';
export const EN_FAZLA = 50;
const AD = /^[a-z][a-z0-9_]{1,39}$/;
const PARAM = /^[A-Za-z][A-Za-z0-9_]{0,30}$/;

// Risk siniflandirmasi icin: parametre okumasi ($env:P_ad) gizli ortam degiskeni okumasi sayilmasin.
// Diger $env: kullanimlari (or. $env:ANTHROPIC_API_KEY) oldugu gibi kalir ve sorulur.
export const siniflanacak = (betik) => String(betik ?? '').replace(/\$env:P_[A-Za-z0-9_]+/g, '$p');

export const ozetle = (betik) => crypto.createHash('sha256').update(String(betik), 'utf8').digest('hex');

export function hepsi(store) { return store.get(ANAHTAR, {}); }
export function getir(store, ad) { return hepsi(store)[String(ad || '')] || null; }

// Arac argumanlarini dogrular, temiz tarif doner (hata: Error)
export function dogrula({ ad, aciklama, parametreler = [], betik } = {}) {
  const a = String(ad || '').trim().toLocaleLowerCase('tr');
  if (!AD.test(a)) throw new Error('Beceri adı küçük harf, rakam ve alt çizgiyle 2-40 karakter olmalı (ör. pdf_birlestir).');
  const ac = String(aciklama || '').replace(/\s+/g, ' ').trim();
  if (ac.length < 5) throw new Error('Becerinin ne yaptığını bir cümleyle yaz (aciklama).');
  const b = String(betik || '').replace(/\r\n?/g, '\n').trim();
  if (!b) throw new Error('Betik boş.');
  if (b.length > 8000) throw new Error('Betik çok uzun (en fazla 8000 karakter).');
  const ps = (Array.isArray(parametreler) ? parametreler : []).slice(0, 10).map((p) => {
    const n = String(p?.ad ?? p ?? '').trim();
    if (!PARAM.test(n)) throw new Error(`Parametre adı geçersiz: "${n}" (harfle başlar, harf/rakam/alt çizgi).`);
    return { ad: n, aciklama: String(p?.aciklama || '').slice(0, 200) };
  });
  if (new Set(ps.map((p) => p.ad.toLowerCase())).size !== ps.length) throw new Error('Aynı parametre iki kez.');
  return { ad: a, aciklama: ac.slice(0, 300), parametreler: ps, betik: b };
}

// Onaydan sonra (gate.karar ya da izinli mod) cagrilir
export function kaydet(store, tarif) {
  const t = dogrula(tarif);
  const list = hepsi(store);
  if (!list[t.ad] && Object.keys(list).length >= EN_FAZLA) throw new Error(`En fazla ${EN_FAZLA} beceri; önce kullanmadığın birini sil.`);
  const eski = list[t.ad];
  list[t.ad] = { ...t, ozet: ozetle(t.betik), ts: store.now(), surum: (eski?.surum || 0) + 1, kullanim: eski?.kullanim || 0 };
  store.set(ANAHTAR, list);
  return list[t.ad];
}

export function sil(store, ad) {
  const list = hepsi(store);
  if (!list[ad]) return false;
  delete list[ad];
  store.set(ANAHTAR, list);
  return true;
}

// Calistirmadan once: kayitli mi, betik onaylandigi gibi mi, degerler temiz mi -> { b, env }
export function hazirla(store, ad, degerler = {}) {
  const b = getir(store, ad);
  if (!b) throw new Error(`"${ad}" diye bir becerin yok. Gerekirse beceri_yaz ile yaz (sahibin onaylar).`);
  if (ozetle(b.betik) !== b.ozet) throw new Error(`"${ad}" becerisinin betiği onaylandığından beri değişmiş; çalıştırılmaz. Yeniden yazıp onay iste.`);
  const env = {};
  for (const p of b.parametreler) {
    const v = degerler?.[p.ad];
    env[`P_${p.ad}`] = v == null ? '' : String(typeof v === 'object' ? JSON.stringify(v) : v).slice(0, 4000);
  }
  return { b, env };
}

export function kullanildi(store, ad) {
  const list = hepsi(store);
  if (!list[ad]) return;
  list[ad].kullanim = (list[ad].kullanim || 0) + 1;
  list[ad].sonKullanim = store.now();
  store.set(ANAHTAR, list);
}

// Muhakeme baglami: kendi becerileri (ad, parametreler, ne yaptigi)
export function baglamMetni(store) {
  const list = Object.values(hepsi(store));
  if (!list.length) return '';
  return `Kendi yazdığın beceriler (sahibin onayladı; beceri_calistir ile kullan, yenisi gerekirse beceri_yaz):\n${list.slice(0, 30).map((b) => `- ${b.ad}(${b.parametreler.map((p) => p.ad).join(', ')}): ${b.aciklama}`).join('\n')}`;
}
