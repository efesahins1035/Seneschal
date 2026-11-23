// Sifreli paket: disa aktarilan verinin sifreyle korunmus hali (AES-256-GCM, anahtar scrypt ile sifreden turetilir).
// Paket kendini tarif eder; cozmek icin yalniz sifre gerekir (scripts/coz.js).
import crypto from 'node:crypto';

const KDF = { N: 2 ** 15, r: 8, p: 1 };
const MAXMEM = 64 * 1024 * 1024;
export const SIFRE_EN_AZ = 8;

const anahtar = (sifre, tuz, k) => crypto.scryptSync(String(sifre).normalize('NFC'), tuz, 32, { ...k, maxmem: MAXMEM });

export function sifrele(veri, sifre) {
  if (typeof sifre !== 'string' || sifre.length < SIFRE_EN_AZ) throw Object.assign(new Error(`Şifre en az ${SIFRE_EN_AZ} karakter olmalı.`), { code: 400 });
  const tuz = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', anahtar(sifre, tuz, KDF), iv);
  const govde = Buffer.concat([c.update(JSON.stringify(veri), 'utf8'), c.final()]);
  return {
    seneschalSifreli: 1, alg: 'aes-256-gcm', kdf: { ad: 'scrypt', ...KDF },
    tuz: tuz.toString('base64'), iv: iv.toString('base64'), etiket: c.getAuthTag().toString('base64'), veri: govde.toString('base64'),
  };
}

export function coz(paket, sifre) {
  if (!paket || paket.seneschalSifreli !== 1 || paket.alg !== 'aes-256-gcm' || paket.kdf?.ad !== 'scrypt') throw new Error('Bu dosya Seneschal şifreli paketi değil.');
  const { N, r, p } = paket.kdf;
  if (![N, r, p].every(Number.isInteger) || N > 2 ** 20 || r > 16 || p > 4) throw new Error('Paketin şifre ayarları geçersiz.');
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', anahtar(sifre, Buffer.from(paket.tuz, 'base64'), { N, r, p }), Buffer.from(paket.iv, 'base64'));
    d.setAuthTag(Buffer.from(paket.etiket, 'base64'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(paket.veri, 'base64')), d.final()]).toString('utf8'));
  } catch { throw new Error('Şifre yanlış ya da dosya bozuk.'); }
}
