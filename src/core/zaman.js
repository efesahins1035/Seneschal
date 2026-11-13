// Saat dilimi: tek kaynak (Ayarlar > Genel > Saat dilimi). 'Europe/Istanbul' sabitleri bunu kullanmali.
import { ayar } from './ayar.js';

export const TZ = () => ayar('genel.saatDilimi') || 'Europe/Istanbul';

// Verilen anin secili saat dilimindeki saat ve dakikasi
export function saatDakika(ts = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { saat: Number(p.hour), dakika: Number(p.minute) };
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
