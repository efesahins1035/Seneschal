// Ward tarifi: Seneschal'in kurdugu ekranin JSON tanimi (bkz. docs/WARD.md).
// Guvenlik: tarif beyaz listeden gecer. Bilinmeyen alan, blok, kaynak ya da skill varsa REDDEDILIR
// (sessizce duzeltilmez). Tarifte kod, HTML, baglanti ya da gorsel adresi yoktur; metinler cizilirken kacislanir.

export const VERSION = 1;
export const MAX_BYTES = 16 * 1024;
export const MAX_BLOCKS = 20;

// Kaynaklar: ne okunabilir, hangi parametrelerle. Kalemlerde sablonlarda kullanilabilecek alanlar.
export const SOURCES = {
  takvim: { label: 'takviminizi', params: { gun_sonra: ['int', -30, 365], gun: ['int', 1, 31] }, fields: ['id', 'tur', 'baslik', 'bas', 'bit', 'yer', 'takvim', 'not'] },
  gundem: { label: 'gündeminizi', params: { durum: ['enum', 'acik', 'bitti', 'hepsi'], gun: ['int', 1, 365] }, fields: ['id', 'baslik', 'bas', 'not', 'durum'] },
  hatirlatmalar: { label: 'hatırlatmalarınızı', params: {}, fields: ['id', 'baslik', 'bas'] },
  hafiza: { label: 'hafızasındaki bilgileri', params: { konu: ['str', 60], ara: ['str', 60], adet: ['int', 1, 30] }, fields: ['id', 'baslik', 'konu'] },
};

// Ward'dan cagrilabilen skill'ler: yalnizca sahibine donuk ve geri alinabilir olanlar.
// Her biri yine yetki kapisindan (gate.execute) gecer. Disa donuk skill'ler (mesaj, e-posta, komut, dosya) burada YOK.
export const SKILLS = {
  gundem_ekle: { label: 'gündeme yazar', args: ['baslik', 'ne_zaman', 'not'] },
  gundem_guncelle: { label: 'gündemi günceller', args: ['id', 'durum', 'ne_zaman', 'not'] },
  kendime_not: { label: 'hatırlatma kurar', args: ['ne_zaman', 'dusunce'] },
  hatirla: { label: 'hafızaya yazar', args: ['konu', 'bilgi', 'tur'] },
};

const FORM_TYPES = ['metin', 'zaman', 'sayi'];
const TABLE_COLS = ['baslik', 'bas', 'bit', 'yer', 'not', 'durum', 'konu', 'takvim'];

class WardError extends Error {}
const fail = (path, msg) => { throw new WardError(`Ward tarifi geçersiz (${path}): ${msg}`); };

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function only(obj, keys, path) {
  if (!isObj(obj)) fail(path, 'nesne olmalı');
  for (const k of Object.keys(obj)) if (!keys.includes(k)) fail(path, `bilinmeyen alan "${k}"`);
}
function str(v, max, path, { required = true } = {}) {
  if (v == null || v === '') { if (required) fail(path, 'boş olamaz'); return undefined; }
  if (typeof v !== 'string') fail(path, 'yazı olmalı');
  // Kontrol karakterleri yok (satir sonu ve sekme haric)
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) fail(path, 'kontrol karakteri içeremez');
  if (v.length > max) fail(path, `en fazla ${max} karakter`);
  return v;
}

function source(src, path) {
  const def = isObj(src) && Object.hasOwn(SOURCES, src.ad) ? SOURCES[src.ad] : null;
  only(src, ['ad', ...Object.keys(def?.params || {})], path);
  if (!def) fail(`${path}.ad`, `bilinmeyen kaynak "${src.ad}"`);
  const out = { ad: src.ad };
  for (const [k, spec] of Object.entries(def.params)) {
    const v = src[k];
    if (v == null) continue;
    if (spec[0] === 'int') {
      if (!Number.isInteger(v) || v < spec[1] || v > spec[2]) fail(`${path}.${k}`, `${spec[1]}-${spec[2]} arası tam sayı olmalı`);
    } else if (spec[0] === 'enum') {
      if (!spec.slice(1).includes(v)) fail(`${path}.${k}`, `${spec.slice(1).join(' | ')} olmalı`);
    } else str(v, spec[1], `${path}.${k}`);
    out[k] = v;
  }
  return out;
}

// Sablon degeri: sabit (yazi/sayi/mantiksal) ya da "$oge.alan" / "$form.alan"
function template(v, path, { fields = [], formFields = [] }) {
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = str(v, 300, path);
  if (s.startsWith('$')) {
    const m = s.match(/^\$(oge|form)\.([a-z_]{1,20})$/);
    if (!m) fail(path, 'yer tutucu "$oge.alan" ya da "$form.alan" olmalı');
    if (m[1] === 'oge' && !fields.includes(m[2])) fail(path, `bu kaynakta "${m[2]}" alanı yok`);
    if (m[1] === 'form' && !formFields.includes(m[2])) fail(path, `formda "${m[2]}" alanı yok`);
  }
  return s;
}

function action(a, path, ctx) {
  only(a, ['etiket', 'skill', 'girdi'], path);
  const def = Object.hasOwn(SKILLS, a.skill) ? SKILLS[a.skill] : null;
  if (!def) fail(`${path}.skill`, `"${a.skill}" ward'dan çağrılamaz (izinli: ${Object.keys(SKILLS).join(', ')})`);
  const girdi = {};
  if (a.girdi != null) {
    only(a.girdi, def.args, `${path}.girdi`);
    for (const [k, v] of Object.entries(a.girdi)) girdi[k] = template(v, `${path}.girdi.${k}`, ctx);
  }
  return { etiket: str(a.etiket, 40, `${path}.etiket`), skill: a.skill, girdi };
}

const BLOCKS = {
  baslik: (b, p) => (only(b, ['tip', 'metin'], p), { tip: 'baslik', metin: str(b.metin, 120, `${p}.metin`) }),
  metin: (b, p) => (only(b, ['tip', 'metin'], p), { tip: 'metin', metin: str(b.metin, 1000, `${p}.metin`) }),
  zaman: (b, p) => {
    only(b, ['tip', 'baslik', 'kaynak'], p);
    if (b.kaynak?.ad !== 'takvim') fail(`${p}.kaynak`, 'zaman bloğu yalnızca takvim kaynağını kullanır');
    return { tip: 'zaman', baslik: str(b.baslik, 120, `${p}.baslik`, { required: false }), kaynak: source(b.kaynak, `${p}.kaynak`) };
  },
  liste: (b, p) => {
    only(b, ['tip', 'baslik', 'kaynak', 'bos', 'eylemler'], p);
    const kaynak = source(b.kaynak, `${p}.kaynak`);
    const eylemler = b.eylemler == null ? [] : Array.isArray(b.eylemler) ? b.eylemler : fail(`${p}.eylemler`, 'liste olmalı');
    if (eylemler.length > 3) fail(`${p}.eylemler`, 'en fazla 3 eylem');
    const fields = SOURCES[kaynak.ad].fields;
    return { tip: 'liste', baslik: str(b.baslik, 120, `${p}.baslik`, { required: false }), kaynak, bos: str(b.bos, 120, `${p}.bos`, { required: false }),
      eylemler: eylemler.map((a, i) => action(a, `${p}.eylemler[${i}]`, { fields })) };
  },
  onay: (b, p) => {
    only(b, ['tip', 'baslik', 'kaynak', 'isaretle'], p);
    const kaynak = source(b.kaynak, `${p}.kaynak`);
    return { tip: 'onay', baslik: str(b.baslik, 120, `${p}.baslik`, { required: false }), kaynak, isaretle: action(b.isaretle, `${p}.isaretle`, { fields: SOURCES[kaynak.ad].fields }) };
  },
  tablo: (b, p) => {
    only(b, ['tip', 'baslik', 'kaynak', 'sutunlar'], p);
    const kaynak = source(b.kaynak, `${p}.kaynak`);
    if (!Array.isArray(b.sutunlar) || !b.sutunlar.length || b.sutunlar.length > 5) fail(`${p}.sutunlar`, '1-5 sütun olmalı');
    for (const [i, c] of b.sutunlar.entries()) if (!TABLE_COLS.includes(c) || !SOURCES[kaynak.ad].fields.includes(c)) fail(`${p}.sutunlar[${i}]`, `bu kaynakta "${c}" sütunu yok`);
    return { tip: 'tablo', baslik: str(b.baslik, 120, `${p}.baslik`, { required: false }), kaynak, sutunlar: [...b.sutunlar] };
  },
  sayi: (b, p) => (only(b, ['tip', 'etiket', 'kaynak'], p), { tip: 'sayi', etiket: str(b.etiket, 60, `${p}.etiket`), kaynak: source(b.kaynak, `${p}.kaynak`) }),
  dugme: (b, p) => {
    only(b, ['tip', 'eylem'], p);
    const a = action(b.eylem, `${p}.eylem`, {});
    return { tip: 'dugme', eylem: a };
  },
  form: (b, p) => {
    only(b, ['tip', 'baslik', 'alanlar', 'gonder'], p);
    if (!Array.isArray(b.alanlar) || !b.alanlar.length || b.alanlar.length > 5) fail(`${p}.alanlar`, '1-5 alan olmalı');
    const alanlar = b.alanlar.map((f, i) => {
      only(f, ['ad', 'etiket', 'tur'], `${p}.alanlar[${i}]`);
      if (typeof f.ad !== 'string' || !/^[a-z_]{1,20}$/.test(f.ad)) fail(`${p}.alanlar[${i}].ad`, 'küçük harf ve alt çizgi, en fazla 20');
      if (!FORM_TYPES.includes(f.tur)) fail(`${p}.alanlar[${i}].tur`, `${FORM_TYPES.join(' | ')} olmalı`);
      return { ad: f.ad, etiket: str(f.etiket, 40, `${p}.alanlar[${i}].etiket`), tur: f.tur };
    });
    if (new Set(alanlar.map((f) => f.ad)).size !== alanlar.length) fail(`${p}.alanlar`, 'alan adları tekrar edemez');
    return { tip: 'form', baslik: str(b.baslik, 120, `${p}.baslik`, { required: false }), alanlar, gonder: action(b.gonder, `${p}.gonder`, { formFields: alanlar.map((f) => f.ad) }) };
  },
};

// Tarifi dogrular ve temiz bir kopyasini dondurur. Gecersizse WardError firlatir.
export function validateWard(input) {
  let spec = input;
  if (typeof spec === 'string') {
    if (spec.length > MAX_BYTES) fail('tarif', `en fazla ${MAX_BYTES / 1024} KB`);
    try { spec = JSON.parse(spec); } catch { fail('tarif', 'JSON okunamadı'); }
  }
  if (Buffer.byteLength(JSON.stringify(spec ?? null)) > MAX_BYTES) fail('tarif', `en fazla ${MAX_BYTES / 1024} KB`);
  only(spec, ['v', 'ad', 'aciklama', 'bloklar'], 'tarif');
  if (spec.v !== VERSION) fail('v', `sürüm ${VERSION} olmalı`);
  if (!Array.isArray(spec.bloklar) || !spec.bloklar.length) fail('bloklar', 'en az bir blok olmalı');
  if (spec.bloklar.length > MAX_BLOCKS) fail('bloklar', `en fazla ${MAX_BLOCKS} blok`);
  return {
    v: VERSION,
    ad: str(spec.ad, 60, 'ad'),
    aciklama: str(spec.aciklama, 200, 'aciklama', { required: false }),
    bloklar: spec.bloklar.map((b, i) => {
      if (isObj(b) && b.tip == null) fail(`bloklar[${i}]`, `her blokta "tip" alanı olmalı (${Object.keys(BLOCKS).join(', ')})`);
      if (!isObj(b) || !Object.hasOwn(BLOCKS, b.tip)) fail(`bloklar[${i}].tip`, `bilinmeyen blok "${b?.tip}" (izinli: ${Object.keys(BLOCKS).join(', ')})`);
      return BLOCKS[b.tip](b, `bloklar[${i}]`);
    }),
  };
}

// Kurulmadan once gosterilecek izin ozeti: neyi okur, neyi yapar
export function permissions(spec) {
  const okur = new Set();
  const yapar = new Set();
  for (const b of spec.bloklar) {
    if (b.kaynak) okur.add(b.kaynak.ad);
    for (const a of [...(b.eylemler || []), b.isaretle, b.eylem, b.gonder].filter(Boolean)) yapar.add(a.skill);
  }
  return {
    okur: [...okur], yapar: [...yapar],
    metin: [
      okur.size ? `${[...okur].map((k) => SOURCES[k].label).join(', ')} okur` : null,
      yapar.size ? [...yapar].map((k) => SKILLS[k].label).join(', ') : null,
    ].filter(Boolean).join('; ') || 'yalnızca sabit yazı gösterir',
  };
}

export { WardError };
