// Markdown aynasi: iliskiler ve beklentiler sahibinin okuyup duzenleyebilecegi duz dosyalar olarak da durur.
// Motor veritabanidir (model cagirmadan tanima, kapi, sayaclar ona dayanir); MD sahibinin yuzu:
//   data/iliskiler/<Ad>.md : her varlik icin bir dosya. Baglar [[Ad]] baglantisi (Obsidian'da ag kendiliginden cizilir).
//   data/beklentiler.md    : bekleyenler ve son kapananlar (salt okunur ayna).
// Geri okuma: bir iliski dosyasi benim son yazdigimdan farkliysa sahibi duzenlemistir; once o degisiklik
// veritabanina islenir (adlar, kimlikler, bildikleri, giden baglar, ad ve tur), sonra dosyalar yeniden yazilir.
// Sahibinin eklediği bilgi ve baglar "sahip" kaynaklidir. Elle silinen dosya varligi silmez (yeniden yazilir);
// silmek icin ekrandaki Sil ya da dosyaya "sil: evet" yazmak.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as I from './iliski.js';
import * as B from '../mind/beklenti.js';
import { TZ } from '../core/zaman.js';
import { log } from '../core/log.js';

const TUR_ADI = { kisi: 'kişi', isyeri: 'iş yeri', kurum: 'kurum', yer: 'yer', sey: 'şey', sahip: 'sahibin kendisi' };
const TUR_GERI = Object.fromEntries(Object.entries(TUR_ADI).map(([k, v]) => [I.norm(v), k]).concat(Object.keys(TUR_ADI).map((k) => [k, k])));
const KANAL_ADI = { whatsapp: 'WhatsApp', eposta: 'E-posta', telegram: 'Telegram', discord: 'Discord', bildirim: 'Bildirim', telefon: 'Telefon' };
const KANAL_GERI = Object.fromEntries(Object.entries(KANAL_ADI).map(([k, v]) => [I.norm(v), k]).concat([['e posta', 'eposta'], ['mail', 'eposta'], ['numara', 'telefon']]));
const OLAYDAN = ' _(olaydan)_';
const ozet = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');
const zaman = (ts) => new Date(ts).toLocaleString('tr-TR', { timeZone: TZ(), day: 'numeric', month: 'long', weekday: 'long', hour: '2-digit', minute: '2-digit' });

// Windows'ta gecerli dosya adi
export const dosyaAdi = (ad) => String(ad || 'adsız').replace(/[<>:"/\\|?*\u0000-\u001f[\]#^]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80) || 'adsız';

// Her varliga benzersiz bir dosya adi (ayni ad iki kez varsa ikincisine #id eklenir)
function adlar(liste) {
  const kullanilan = new Map();
  const out = new Map();
  for (const v of [...liste].sort((a, b) => a.id - b.id)) {
    let n = dosyaAdi(v.ad);
    if (kullanilan.has(I.norm(n))) n = `${n} (${v.id})`;
    kullanilan.set(I.norm(n), v.id);
    out.set(v.id, n);
  }
  return out;
}

// Bir varligin MD metni
export function varlikMd(v, dosya) {
  const ln = (id) => `[[${dosya.get(id) || id}]]`;
  const sat = [
    '---', `id: ${v.id}`, `tur: ${TUR_ADI[v.tur] || v.tur}`, '---', '', `# ${v.ad}`, '',
    `Anahtar kelimeler: ${(v.etiketler || []).join(', ')}`,
    `Diğer adları: ${v.adlar.join(', ')}`,
    `Kimlikleri: ${v.kimlikler.map((k) => `${KANAL_ADI[k.kanal] || k.kanal}: ${k.deger}`).join(' · ')}`,
    '', '## Bağları',
    ...v.baglar.filter((g) => g.a === v.id).map((g) => `- ${g.tur} → ${ln(g.b)}${g.notu ? ` (${g.notu})` : ''}${g.kaynak.startsWith('olay') ? OLAYDAN : ''}`),
    ...v.baglar.filter((g) => g.b === v.id).map((g) => `- ${ln(g.a)} → ${g.tur} → bu${g.kaynak.startsWith('olay') ? OLAYDAN : ''}`),
    '', '## Bildikleri',
    ...v.bilgiler.map((b) => `- ${b.bilgi}${b.kaynak.startsWith('olay') ? OLAYDAN : ''}`),
    '',
    '<!-- Düzenleyebilirsin: anahtar kelimeler, adlar, kimlikler (Kanal: değer, · ile ayır), giden bağlar (- tür → [[Ad]]), bildikleri. "→ bu" ile biten satırları o kişinin dosyasında düzenle. Silmek için en üste "sil: evet" yaz. -->',
    '',
  ];
  return sat.join('\n');
}

// MD metnini oku: { id, sil, tur, ad, adlar, kimlikler, baglar:[{tur, hedef}], bilgiler:[metin] }
export function varlikOku(md) {
  const r = { id: null, sil: false, tur: null, ad: null, adlar: [], kimlikler: [], baglar: [], bilgiler: [], etiketler: null };
  let bolum = null;
  for (const satir of String(md).replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    const l = satir.trim();
    let m;
    if ((m = l.match(/^id:\s*(\d+)/i))) r.id = Number(m[1]);
    else if (/^sil:\s*(evet|e|yes)\s*$/i.test(l)) r.sil = true;
    else if ((m = l.match(/^tur:\s*(.+)$/i))) r.tur = TUR_GERI[I.norm(m[1])] || null;
    else if ((m = l.match(/^#\s+(.+)$/))) r.ad = m[1].trim();
    else if ((m = l.match(/^##\s+(.+)$/))) bolum = I.norm(m[1]).startsWith('bag') ? 'bag' : I.norm(m[1]).startsWith('bild') ? 'bilgi' : null;
    else if ((m = l.match(/^Anahtar kelimeler:\s*(.*)$/i))) r.etiketler = I.etiketAyir(m[1]);
    else if ((m = l.match(/^diger adlari:\s*(.*)$/i)) || (m = l.match(/^Diğer adları:\s*(.*)$/))) r.adlar = m[1].split(',').map((x) => x.trim()).filter(Boolean);
    else if ((m = l.match(/^Kimlikleri:\s*(.*)$/i))) {
      for (const p of m[1].split(/[·;]/)) {
        const k = p.match(/^\s*([^:]+):\s*(.+?)\s*$/);
        const kanal = k && KANAL_GERI[I.norm(k[1])];
        if (kanal) r.kimlikler.push({ kanal, deger: k[2] });
      }
    } else if (l.startsWith('- ') && bolum) {
      const govde = l.slice(2).replace(/\s*_\(olaydan\)_\s*$/, '').trim();
      if (bolum === 'bilgi') { if (govde) r.bilgiler.push(govde); continue; }
      if (/→\s*bu\s*$/.test(govde)) continue; // gelen bag: karsi tarafin dosyasinda duzenlenir
      const b = govde.match(/^(.+?)\s*(?:→|->)\s*\[\[([^\]|]+)(?:\|[^\]]*)?\]\](?:\s*\((.+)\))?\s*$/);
      if (b) r.baglar.push({ tur: b[1].trim(), hedef: b[2].trim(), notu: b[3]?.trim() || null });
    }
  }
  return r;
}

// Sahibinin dosyada yaptigi degisiklikleri veritabanina isle
function uygula(store, md, stemToId) {
  const r = varlikOku(md);
  const hedefId = (stem) => stemToId.get(I.norm(stem)) ?? (I.bul(store, stem)[0]?.id ?? null);
  let v = r.id ? I.getir(store, r.id) : null;
  if (r.sil) { if (v) I.sil(store, { tur: 'varlik', id: v.id }); return; }
  if (!v) {
    if (!r.ad) return;
    v = I.tani(store, { ad: r.ad, tur: r.tur || 'kisi' }); // yeni dosya: yeni varlik
  }
  I.ayarla(store, v.id, { ad: r.ad, tur: r.tur, adlar: r.adlar, kimlikler: r.kimlikler, ...(r.etiketler ? { etiketler: r.etiketler } : {}) });
  const cur = I.liste(store).find((x) => x.id === v.id);
  // Bildikleri: dosyada olmayan silinir, yeni olan sahip kaynakli eklenir
  const istenen = new Set(r.bilgiler.map(I.norm));
  for (const b of cur.bilgiler) if (!istenen.has(I.norm(b.bilgi))) I.sil(store, { tur: 'bilgi', id: b.id });
  const olan = new Set(cur.bilgiler.map((b) => I.norm(b.bilgi)));
  for (const b of r.bilgiler) if (!olan.has(I.norm(b))) I.bilgiEkle(store, v.id, b, 'sahip');
  // Giden baglar
  const anahtar = (tur, id) => `${I.norm(tur)}|${id}`;
  const istenenBag = new Map();
  for (const g of r.baglar) { const id = hedefId(g.hedef); istenenBag.set(anahtar(g.tur, id ?? `yeni:${g.hedef}`), g); }
  for (const g of cur.baglar.filter((x) => x.a === v.id)) if (!istenenBag.has(anahtar(g.tur, g.b))) I.sil(store, { tur: 'bag', id: g.id });
  const olanBag = new Set(cur.baglar.filter((x) => x.a === v.id).map((x) => anahtar(x.tur, x.b)));
  for (const [k, g] of istenenBag) {
    if (olanBag.has(k)) continue;
    const id = hedefId(g.hedef);
    try { I.bagla(store, { a: `#${v.id}`, tur: g.tur, b: id ? `#${id}` : g.hedef, notu: g.notu, kaynak: 'sahip' }); } catch (e) { log.warn(`İlişki dosyası (${r.ad}): ${e.message}`); }
  }
}

// Iliskiler klasorunu esitle: once sahibinin degisiklikleri, sonra yeniden yaz. Doner: { okunan, yazilan, silinen }
export function iliskileriEsitle(store, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const kayit = store.get('ayna.iliski', {}) || {}; // dosya adi -> son yazdigim ozet
  const once = I.liste(store);
  const stemToId = new Map([...adlar(once)].map(([id, n]) => [I.norm(n), id]));
  for (const v of once) stemToId.set(I.norm(v.ad), stemToId.get(I.norm(v.ad)) ?? v.id);
  let okunan = 0;
  const sahibinDosyalari = []; // sahibinin elle actigi (id'siz) dosyalar: iceri alininca kendi adiyla yeniden yazilir
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md'))) {
    let md;
    try { md = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { continue; }
    if (kayit[f] === ozet(md)) continue;
    try { uygula(store, md, stemToId); okunan++; if (varlikOku(md).id == null) sahibinDosyalari.push(f); } catch (e) { log.warn(`İlişki dosyası okunamadı (${f}): ${e.message}`); }
  }
  // Yaz
  const liste = I.liste(store);
  const dosya = adlar(liste);
  const yeni = {};
  let yazilan = 0;
  for (const v of liste) {
    const f = `${dosya.get(v.id)}.md`;
    const md = varlikMd(v, dosya);
    yeni[f] = ozet(md);
    let eski = null;
    try { eski = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { /* yok */ }
    if (eski !== md) { fs.writeFileSync(path.join(dir, f), md); yazilan++; }
  }
  // Benim yazdigim ama artik karsiligi olmayan dosyalar (varlik silindi ya da adi degisti)
  let silinen = 0;
  for (const f of Object.keys(kayit)) {
    if (yeni[f]) continue;
    try {
      const md = fs.readFileSync(path.join(dir, f), 'utf8');
      // Sadece benim yazdigim ve sahibinin sonra dokunmadigi ya da okunmus dosya silinir
      if (varlikOku(md).id != null) { fs.unlinkSync(path.join(dir, f)); silinen++; }
    } catch { /* zaten yok */ }
  }
  for (const f of sahibinDosyalari) if (!yeni[f]) { try { fs.unlinkSync(path.join(dir, f)); silinen++; } catch { /* yok */ } }
  store.set('ayna.iliski', yeni);
  return { okunan, yazilan, silinen };
}

// beklentiler.md: bekleyenler ve son 30 gun (salt okunur ayna)
export function beklentiMd(store) {
  const now = store.now();
  const bek = B.bekleyenler(store, 200);
  const kap = B.hepsi(store).filter((b) => b.durum !== 'bekliyor' && b.updated >= now - 30 * 864e5).sort((a, b) => b.updated - a.updated);
  const tarif = (b) => [b.kimden && `kimden: ${b.kimden}`, b.kaynak && `kaynak: ${b.kaynak}`, b.anahtar && `kelime: ${b.anahtar}`].filter(Boolean).join(' · ');
  const sat = (b) => `- **${b.ne}** — ${zaman(b.son)}${tarif(b) ? ` · ${tarif(b)}` : ''}`;
  const DURUM = { geldi: 'geldi', gelmedi: 'gelmedi', iptal: 'iptal', soldu: 'düzen bitti' };
  return ['# Beklentiler', '', '_Olması gereken ama henüz olmamış şeyler. Bu dosya bir aynadır; değiştirmek için Seneschal\'a söyle ya da Beklentiler ekranını kullan._', '',
    '## Sözler', ...(bek.filter((b) => b.tur !== 'duzen').map(sat)), '',
    '## Fark ettiği düzenler', ...(bek.filter((b) => b.tur === 'duzen').map(sat)), '',
    '## Son 30 gün', ...kap.map((b) => `- ${b.ne}: ${DURUM[b.durum] || b.durum}`), ''].join('\n');
}

export function esitle(store, dataDir) {
  const r = iliskileriEsitle(store, path.join(dataDir, 'iliskiler'));
  const f = path.join(dataDir, 'beklentiler.md');
  const md = beklentiMd(store);
  let eski = null;
  try { eski = fs.readFileSync(f, 'utf8'); } catch { /* yok */ }
  if (eski !== md) fs.writeFileSync(f, md);
  return r;
}

// Uygulamada: degisiklikten kisa sure sonra ve dakikada bir (sahibinin elle duzenlemesi icin) esitler
export function baslat({ app, dataDir, bus, gecikmeMs = 3000, aralikMs = 60e3 }) {
  let t = null;
  const calis = () => {
    t = null;
    try { const r = esitle(app.store, dataDir); if (r.okunan) { log.info(`İlişki dosyalarından ${r.okunan} değişiklik okundu.`); bus.ui({ type: 'refresh' }); } } catch (e) { log.warn('MD aynası:', e.message); }
  };
  const tetik = () => { if (!t) { t = setTimeout(calis, gecikmeMs); t.unref?.(); } };
  const dinle = () => tetik(); // her degisiklik bir arayuz bildirimi uretir; esitleme kisa beklemeyle toplanir
  bus.on('ui', dinle);
  const iv = setInterval(calis, aralikMs);
  iv.unref?.();
  tetik();
  return { stop: () => { clearTimeout(t); clearInterval(iv); bus.off('ui', dinle); }, simdi: calis };
}
