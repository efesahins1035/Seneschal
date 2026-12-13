// Calisma modlari + odak oturumu (Efe, 2026-11-23): sahibi modlarini tanimlar (Ayarlar: "Ders: hocalar ve sinavlar
// onemli; gerisi bekleyebilir"). Bir modla sureli oturum baslatir ("2 saat Ders"): o surede acil disinda hicbir sey
// bolmez (mind/mola.js'e birakilir, en gec oturum sonu), bitince biriken tek mesajla gelir. Mod notu muhakemenin
// girdisidir; kural motoru degildir.
import { ayar } from '../core/ayar.js';

const ANAHTAR = 'odak_oturumu';

// "Ad: not" satirlari -> [{ ad, not }]
export function modlar(liste = ayar('odak.modlar') || []) {
  const out = [];
  for (const raw of Array.isArray(liste) ? liste : String(liste).split(/\r?\n/)) {
    const s = String(raw || '').trim();
    if (!s) continue;
    const m = /^([^:]{1,30})(?::\s*(.*))?$/.exec(s);
    if (!m) continue;
    const ad = m[1].trim();
    if (out.some((x) => x.ad.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'))) continue;
    out.push({ ad, not: String(m[2] || '').trim().slice(0, 300) });
  }
  return out;
}

export function aktif(store, now = store.now()) {
  const o = store.get(ANAHTAR, null);
  return o && o.bitis > now ? o : null;
}

// Biten ama kapanisi yapilmamis oturum (ozet icin bir kez doner)
export function bitmis(store, now = store.now()) {
  const o = store.get(ANAHTAR, null);
  return o && o.bitis <= now && !o.kapandi ? o : null;
}

export function baslat(store, { mod, dakika = 60 } = {}) {
  const ad = String(mod || '').trim();
  if (!ad) throw new Error('Hangi mod? (Ayarlar → Çalışma modları)');
  const tanim = modlar().find((m) => m.ad.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'));
  const dk = Math.max(5, Math.min(8 * 60, Math.round(Number(dakika) || 60)));
  const now = store.now();
  const o = { mod: tanim?.ad || ad.slice(0, 30), not: tanim?.not || '', baslangic: now, bitis: now + dk * 60e3 };
  store.set(ANAHTAR, o);
  return o;
}

export function bitir(store, now = store.now()) {
  const o = store.get(ANAHTAR, null);
  if (!o || o.kapandi) return null;
  const kapali = { ...o, bitis: Math.min(o.bitis, now), kapandi: true };
  store.set(ANAHTAR, kapali);
  return kapali;
}

const dkMetni = (ms) => { const d = Math.max(1, Math.round(ms / 60e3)); return d >= 60 ? `${Math.floor(d / 60)} sa${d % 60 ? ` ${d % 60} dk` : ''}` : `${d} dk`; };

// Muhakemeye: oturum varsa (yerMetni'ne eklenir)
export function oturumMetni(store, now = store.now()) {
  const o = aktif(store, now);
  if (!o) return '';
  return `Sahibin "${o.mod}" odak oturumunda (${dkMetni(o.bitis - now)} kaldı)${o.not ? `; bu modda önemli olan: ${o.not}` : ''}. Acil olmayan her şey oturum sonuna kalır; sahibine_soyle normal mesajları kendiliğinden bekletir, sen ayrıca ısrar etme.${o.not ? ' Modun notuna uyan bir şeyi söylerken odak_notuna_uyar: true ver; o bekletilmez.' : ''}`;
}

export const kalanMetni = (o, now) => dkMetni(o.bitis - now);
