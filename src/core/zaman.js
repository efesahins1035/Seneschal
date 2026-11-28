// Saat dilimi: tek kaynak (Ayarlar > Genel > Saat dilimi). 'Europe/Istanbul' sabitleri bunu kullanmali.
import { ayar } from './ayar.js';

export const TZ = () => ayar('genel.saatDilimi') || 'Europe/Istanbul';

// Verilen anin secili saat dilimindeki saat ve dakikasi
export function saatDakika(ts = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { saat: Number(p.hour), dakika: Number(p.minute) };
}

// Saati bilinmeyen tarih: gunun son saniyesi (23:59:59) olarak saklanir; boylece gun bitmeden "gecmis" sayilmaz
// ve hicbir yerde uydurma bir saat (eskiden 09:00) gosterilmez.
export const tarihYalnizMi = (s) => /^\s*(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./]\d{1,2}[./]\d{4})\s*$/.test(String(s || ''));
export const saatsizYap = (s) => (/^\s*\d{4}/.test(String(s)) ? `${String(s).trim()}T23:59:59` : `${String(s).trim()} 23:59:59`);
export function saatsizMi(ts) {
  if (ts == null) return false;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return p.hour === '23' && p.minute === '59' && p.second === '59';
}

// 'SS:DD' -> gun icindeki dakika
export const dk = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };

// Su an [bas, bit) araliginda mi? Gece yarisini asan araliklari da destekler (23:00-07:00). bas==bit ise kapali.
export function aralikta(bas, bit, ts = Date.now()) {
  const { saat, dakika } = saatDakika(ts);
  const n = saat * 60 + dakika; const a = dk(bas); const b = dk(bit);
  if (a === b) return false;
  return a < b ? n >= a && n < b : n >= a || n < b;
}
