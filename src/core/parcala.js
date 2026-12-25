// Uzun mesaj kanalin sinirina gore bolunur: once satir sonu, sonra bosluk; ikisi de yoksa emoji ortadan kesilmez.
export function parcala(metin, sinir) {
  const out = [];
  let t = String(metin);
  while (t.length > sinir) {
    const pencere = t.slice(0, sinir + 1);
    let k = pencere.lastIndexOf('\n');
    if (k < sinir / 2) k = Math.max(k, pencere.lastIndexOf(' '));
    if (k < sinir / 2) { k = sinir; if (/[\uD800-\uDBFF]/.test(t[k - 1])) k--; out.push(t.slice(0, k)); t = t.slice(k); continue; }
    out.push(t.slice(0, k));
    t = t.slice(k + 1);
  }
  if (t.trim() || !out.length) out.push(t);
  return out;
}
