// Baglanti katalogu: hazir MCP baglantilarini tek tikla kurmanin altyapisi. Bir kart; sunucu komutunu (ya da uzak
// adresi), sahibinden istenecek anahtarlarin adlarini ve istege bagli izlenecek salt okunur araclari tasir. Kurmak =
// Ayarlar'daki uc listeye (sunucular, anahtarlar, izle) satir eklemek; yeni kod yok (SENESCHAL.md 3.3).
//   - Yerlesik kart yok: Seneschal kimseyi bir servise baglamaya yonlendirmez. Kartlar sahibinin veri klasorundeki
//     baglantilar/*.json dosyalarindan okunur (bir dosyada bir kart ya da kart dizisi).
//   - Kart komutu mcp_kur ile ayni kurallardan gecer (tek program, zincir yok, gomulu anahtar yok).
//   - Kurulum yalniz arayuzden (sahibinin eli) yapilir; zihin katalogdan kendi kendine kurmaz.
import fs from 'node:fs';
import path from 'node:path';
import { kurulumSatiri, satirlariCoz } from './mcp.js';
import { anahtarlariCoz } from './mcp-anahtar.js';
import { izlemeleriCoz, EN_COK_IZLEME } from '../senses/mcp-izle.js';

const DEGISKEN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

// Ham kart -> dogrulanmis kart ya da hata
export function kartDogrula(k) {
  if (!k || typeof k !== 'object') throw new Error('Kart bir nesne olmalı.');
  const id = String(k.id || '').trim();
  if (!/^[\p{L}\p{N}_-]{1,32}$/u.test(id)) throw new Error('Kart kimliği (id) kısa olmalı: harf, rakam, - ve _.');
  const ad = String(k.ad || id).trim().slice(0, 60);
  const sunucu = String(k.sunucu || '').trim();
  kurulumSatiri({ ad: id, komut: sunucu }, []); // komut kurallari
  const anahtarlar = (Array.isArray(k.anahtarlar) ? k.anahtarlar : []).slice(0, 8).map((a) => {
    const degisken = String(a?.degisken || '').trim();
    if (!DEGISKEN.test(degisken)) throw new Error(`Anahtar değişken adı geçersiz: ${degisken || '(boş)'}`);
    return { degisken, etiket: String(a?.etiket || degisken).slice(0, 80), ipucu: String(a?.ipucu || '').slice(0, 160) };
  });
  const izle = (Array.isArray(k.izle) ? k.izle : []).slice(0, 4).map((x) => String(x || '').trim()).filter(Boolean);
  for (const x of izle) if (!izlemeleriCoz([`${id}.${x}`]).length) throw new Error(`İzleme satırı geçersiz: ${x}`);
  // Logo: kartla ayni klasorde yerel bir gorsel dosyasi (internetten cekilmez); yalniz dosya adi
  const logo = k.logo == null ? null : String(k.logo).trim();
  if (logo && !LOGO.test(logo)) throw new Error('Logo, baglantilar/ klasöründeki bir görselin yalnız dosya adı olmalı (png, svg, jpg, webp).');
  return { id, ad, aciklama: String(k.aciklama || '').slice(0, 200), sunucu, anahtarlar, izle, logo: logo || null };
}
const LOGO = /^[\w.-]{1,64}\.(png|svg|jpe?g|webp)$/i;

// Kartin logo dosyasinin yolu (yoksa null); klasor disina cikamaz
export function logoYolu(dataDir, kart) {
  if (!kart?.logo || !LOGO.test(kart.logo) || kart.logo.includes('..')) return null;
  const klasor = path.join(dataDir, 'baglantilar');
  const f = path.join(klasor, kart.logo);
  return path.dirname(f) === klasor && fs.existsSync(f) ? f : null;
}

// Veri klasorundeki kartlar; bozuk dosya atlanir (hata listesiyle)
export function katalogOku(dataDir) {
  const klasor = path.join(dataDir, 'baglantilar');
  const kartlar = [];
  const hatalar = [];
  let dosyalar = [];
  try { dosyalar = fs.readdirSync(klasor).filter((f) => f.toLowerCase().endsWith('.json')).sort(); } catch { return { kartlar, hatalar }; }
  for (const f of dosyalar.slice(0, 50)) {
    try {
      const ham = JSON.parse(fs.readFileSync(path.join(klasor, f), 'utf8'));
      for (const k of (Array.isArray(ham) ? ham : [ham])) {
        const kart = kartDogrula(k);
        if (!kartlar.some((x) => x.id === kart.id)) kartlar.push(kart);
      }
    } catch (e) { hatalar.push(`${f}: ${e.message}`); }
  }
  return { kartlar, hatalar };
}

// Kartin kurulu olup olmadigi (ayni adla sunucu satiri var mi)
export const kuruluMu = (kart, mcpAyar) => satirlariCoz(mcpAyar?.sunucular || []).some((t) => t.ad === kart.id);

// Kurulum yamasi: settings.update'e gidecek { mcp: { sunucular, anahtarlar, izle } }. degerler: { DEGISKEN: deger }
export function kurulumYamasi(kart, degerler = {}, mcpAyar = {}) {
  const { satir } = kurulumSatiri({ ad: kart.id, komut: kart.sunucu }, mcpAyar.sunucular || []);
  const eksik = kart.anahtarlar.filter((a) => !String(degerler[a.degisken] ?? '').trim()).map((a) => a.etiket);
  if (eksik.length) throw new Error(`Eksik: ${eksik.join(', ')}`);
  const yeniAnahtar = kart.anahtarlar.map((a) => `${kart.id}.${a.degisken}=${String(degerler[a.degisken]).trim().replace(/;/g, '\\;')}`);
  const eskiAnahtar = String(mcpAyar.anahtarlar || '').trim();
  const anahtarlar = [eskiAnahtar, ...yeniAnahtar].filter(Boolean).join(';');
  anahtarlariCoz(anahtarlar, { kati: true });
  const izle = [...(mcpAyar.izle || [])];
  for (const x of kart.izle) { const s = `${kart.id}.${x}`; if (!izle.includes(s) && izle.length < EN_COK_IZLEME) izle.push(s); }
  return { mcp: { sunucular: [...(mcpAyar.sunucular || []), satir], ...(yeniAnahtar.length ? { anahtarlar } : {}), izle } };
}

// Kaldirma yamasi: kartin sunucu satiri, anahtarlari ve izlemeleri cikar
export function kaldirmaYamasi(kart, mcpAyar = {}) {
  const sunucular = (mcpAyar.sunucular || []).filter((s) => satirlariCoz([s])[0]?.ad !== kart.id);
  const izle = (mcpAyar.izle || []).filter((s) => !String(s).startsWith(`${kart.id}.`));
  const parcalar = String(mcpAyar.anahtarlar || '').split(/(?<!\\);/).map((p) => p.trim()).filter(Boolean);
  const anahtarlar = parcalar.filter((p) => !p.startsWith(`${kart.id}.`)).join(';');
  return { mcp: { sunucular, izle, anahtarlar } };
}
