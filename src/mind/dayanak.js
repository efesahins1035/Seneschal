// Dayanak denetimi: kendiliginden yazilan mesajdaki tutar ya da uzun numara hicbir kayitta gecmiyorsa model bir kez uyarilir.
// Yalniz isaretler (tutar, telefon, kod gibi en az 3-4 haneli sayilar); saat, tarih ve yil karisik ve hesaplanabilir: bakilmaz.
// Ayni mesaj ikinci kez gelirse gecer: model kaynagina bakip arkasinda durmus demektir (hesapladigi toplam gibi).
const TUTAR = /(?:[₺$€]\s*(\d[\d.,]*)|(\d[\d.,]*)\s*(?:₺|\$|€|tl\b|lira|dolar|euro|avro))/giu;
const NUMARA = /(?<![\d.,:/-])\+?\d(?:[\s()-]?\d){6,}(?![\d:/])/gu;
const HESAP = /toplam|yaklaşık|fark|ortalama|kalan|yarısı|kişi başı|\b(total|approx\w*|average|difference|remaining|half|per person)\b/iu;
const rakam = (s) => String(s).replace(/[.,]\d{2}(?!\d)/, '').replace(/\D/g, '').replace(/^0+/, '');
// "12 500", "12.500", "0532 000 00 00" ayni bicime; "12,5 bin" de 12500 olarak eklenir
function samanlik(metinler) {
  const t = metinler.join('\n');
  const bin = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(bin|milyon)/giu)].map((m) => Math.round(Number(m[1].replace(',', '.')) * (/bin/i.test(m[2]) ? 1e3 : 1e6)));
  return `${t.replace(/(\d)[.,\s()-]+(?=\d)/g, '$1')}\n${bin.join('\n')}`;
}

export function sayilar(mesaj) {
  const m = String(mesaj || '');
  if (HESAP.test(m)) return [];
  const out = new Set();
  for (const x of m.matchAll(TUTAR)) { const r = rakam(x[1] || x[2]); if (r.length >= 3) out.add(r); }
  for (const x of m.matchAll(NUMARA)) { const r = x[0].replace(/\D/g, '').replace(/^(?:90|0)+/, ''); if (r.length >= 7) out.add(r); }
  return [...out];
}

export function dayanaksizSayilar(store, mesaj, ek = []) {
  const s = sayilar(mesaj);
  if (!s.length) return [];
  const al = (sql, ...a) => store.db.prepare(sql).all(...a).map((r) => Object.values(r).filter(Boolean).join(' '));
  const once = store.now() - 45 * 86400e3;
  const kaynak = samanlik([
    ...ek.map((x) => String(x || '')),
    ...al('SELECT subject, text FROM memories'),
    ...al('SELECT title, note FROM agenda'),
    ...al('SELECT text FROM intentions'),
    ...al('SELECT text, data FROM events WHERE ts >= ? ORDER BY id DESC LIMIT 4000', once),
    ...al('SELECT text FROM messages WHERE ts >= ? ORDER BY id DESC LIMIT 4000', once),
  ]);
  return s.filter((r) => !kaynak.includes(r));
}
