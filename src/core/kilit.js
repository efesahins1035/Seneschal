// Ayar kilidi: istege bagli sifre. Kuruluysa hassas degisiklikler (ayar, yetki, disa aktarma, sifirlama...) once kilidi acmayi ister.
// Sifre saklanmaz: data/kilit.json'da yalniz scrypt ozeti ve tuz durur. Acilan kilit kisa sureli bir anahtar (token) verir.
// Kaba kuvvete karsi: ust uste 5 yanlis denemeden sonra her yeni deneme artan sure bekletilir (en cok 5 dk).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const KILIT_SURE_MS = 15 * 60e3;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const EN_AZ = 6;

const ozet = (sifre, tuz) => crypto.scryptSync(String(sifre).normalize('NFC'), tuz, 32, SCRYPT);

export function kilitKur(dataDir, { now = Date.now } = {}) {
  const file = path.join(dataDir, 'kilit.json');
  let kayit = null;
  try { kayit = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { kayit = null; }
  const tokenlar = new Map(); // token -> bitis
  let yanlis = 0; let bekleBitis = 0;

  const yaz = (k) => {
    kayit = k;
    if (!k) { fs.rmSync(file, { force: true }); return; }
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(k));
    fs.renameSync(tmp, file);
  };
  const dogru = (sifre) => {
    if (!kayit) return true;
    const t = now();
    if (t < bekleBitis) throw Object.assign(new Error(`Çok fazla yanlış deneme. ${Math.ceil((bekleBitis - t) / 1000)} sn sonra tekrar dene.`), { code: 429 });
    const ok = typeof sifre === 'string' && crypto.timingSafeEqual(ozet(sifre, Buffer.from(kayit.tuz, 'base64')), Buffer.from(kayit.ozet, 'base64'));
    if (ok) { yanlis = 0; return true; }
    yanlis += 1;
    if (yanlis >= 5) bekleBitis = t + Math.min(300e3, 30e3 * 2 ** (yanlis - 5));
    return false;
  };
  const yeniToken = () => {
    const tok = crypto.randomBytes(24).toString('base64url');
    tokenlar.set(tok, now() + KILIT_SURE_MS);
    return tok;
  };

  return {
    var: () => Boolean(kayit),
    durum: (tok) => ({ var: Boolean(kayit), acik: !kayit || gecerli(tok) }),
    // Kilit yoksa her istek gecer; varsa gecerli ve suresi dolmamis anahtar gerekir
    gecerli,
    ac(sifre) {
      if (!kayit) return { token: null };
      if (!dogru(sifre)) throw Object.assign(new Error('Şifre yanlış.'), { code: 403 });
      return { token: yeniToken(), sure: KILIT_SURE_MS };
    },
    kur(sifre, eski) {
      if (typeof sifre !== 'string' || sifre.length < EN_AZ) throw Object.assign(new Error(`Şifre en az ${EN_AZ} karakter olmalı.`), { code: 400 });
      if (kayit && !dogru(eski)) throw Object.assign(new Error('Eski şifre yanlış.'), { code: 403 });
      const tuz = crypto.randomBytes(16);
      yaz({ v: 1, tuz: tuz.toString('base64'), ozet: ozet(sifre, tuz).toString('base64') });
      tokenlar.clear();
      return { token: yeniToken(), sure: KILIT_SURE_MS };
    },
    kaldir(sifre) {
      if (!kayit) return;
      if (!dogru(sifre)) throw Object.assign(new Error('Şifre yanlış.'), { code: 403 });
      yaz(null);
      tokenlar.clear();
    },
    kilitle(tok) { tokenlar.delete(tok); },
  };

  function gecerli(tok) {
    if (!kayit) return true;
    const bitis = tok && tokenlar.get(tok);
    if (!bitis) return false;
    if (bitis < now()) { tokenlar.delete(tok); return false; }
    return true;
  }
}
