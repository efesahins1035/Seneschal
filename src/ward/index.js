// Ward calisma zamani: veri cozme ve eylem calistirma SUNUCUDA olur (bkz. docs/WARD.md "Guvenlik modeli").
// Istemci yalnizca "su blogun su dugmesi, su kalem, form degerleri" der; hangi skill'in hangi girdiyle
// cagrilacagi kayitli tariften okunur. Kalem, sunucunun o an cozdugu veride yoksa eylem reddedilir.
import { validateWard, SOURCES } from './schema.js';
import { calendarItems, dayRange } from '../senses/calendar.js';

// Kaynagi okur: yalnizca beyaz listedeki kaynaklar, yalnizca tarifteki parametrelerle
export function readSource(store, src) {
  const now = store.now();
  if (src.ad === 'takvim') {
    const { from, to } = dayRange(now, src.gun_sonra ?? 0, src.gun ?? 1);
    return { from, to, items: calendarItems(store, from, to, now) };
  }
  if (src.ad === 'gundem') {
    const durum = src.durum || 'acik';
    const rows = durum === 'hepsi'
      ? store.db.prepare("SELECT * FROM agenda WHERE status = 'acik' OR updated >= ? ORDER BY status = 'acik' DESC, due IS NULL, due LIMIT 50").all(now - 7 * 86400e3)
      : store.db.prepare('SELECT * FROM agenda WHERE status = ? ORDER BY due IS NULL, due, id LIMIT 50').all(durum);
    const until = src.gun ? now + src.gun * 86400e3 : Infinity;
    return { items: rows.filter((a) => !src.gun || (a.due && a.due <= until)).map((a) => ({ id: a.id, baslik: a.title, bas: a.due, not: a.note, durum: a.status })) };
  }
  if (src.ad === 'hatirlatmalar') return { items: store.openIntentions().map((n) => ({ id: n.id, baslik: n.text, bas: n.due })) };
  if (src.ad === 'hafiza') {
    const konu = src.konu?.toLocaleLowerCase('tr');
    const ara = src.ara?.toLocaleLowerCase('tr');
    const items = store.allMemories()
      .filter((m) => (!konu || String(m.subject || '').toLocaleLowerCase('tr').includes(konu)) && (!ara || String(m.text).toLocaleLowerCase('tr').includes(ara)))
      .slice(0, src.adet || 10)
      .map((m) => ({ id: m.id, baslik: m.text, konu: m.subject }));
    return { items };
  }
  throw new Error(`Bilinmeyen kaynak: ${src.ad}`);
}

// Ward'in butun bloklarinin verisi (sabit bloklar null). Yalnizca kaynagin izinli alanlari gider.
export function resolveWard(store, spec) {
  return spec.bloklar.map((b) => {
    if (!b.kaynak) return null;
    const data = readSource(store, b.kaynak);
    const fields = SOURCES[b.kaynak.ad].fields.concat(b.kaynak.ad === 'takvim' ? ['tumGun', 'aciklama', 'tekrar'] : []);
    const pick = (it) => Object.fromEntries(fields.filter((f) => it[f] !== undefined).map((f) => [f, it[f]]));
    return { ...data, items: data.items.map(pick) };
  });
}

// Sablonu doldur: "$oge.alan" sunucunun cozdugu kalemden, "$form.alan" istemcinin gonderdigi form degerinden
function fill(girdi, { oge, form }) {
  const out = {};
  for (const [k, v] of Object.entries(girdi)) {
    if (typeof v === 'string' && v.startsWith('$oge.')) out[k] = oge?.[v.slice(5)];
    else if (typeof v === 'string' && v.startsWith('$form.')) out[k] = form?.[v.slice(6)];
    else out[k] = v;
  }
  for (const [k, v] of Object.entries(out)) if (v == null || v === '') delete out[k];
  return out;
}

// Ard arda tiklama ya da bir donguyle eylem yagdirmaya karsi: dakikada en fazla 30 ward eylemi
const recent = [];
function rateLimit(now = Date.now()) {
  while (recent.length && now - recent[0] > 60e3) recent.shift();
  if (recent.length >= 30) throw new Error('Çok fazla işlem; biraz bekle.');
  recent.push(now);
}

// istek: { blok, eylem, oge, form } — istemciden gelir, hicbirine guvenilmez
export async function runWardAction({ store, gate, ward, istek = {} }) {
  // Kayitli tarif de yeniden dogrulanir (veritabani elle degistirilmis olabilir)
  const spec = validateWard(ward.tarif);
  const bi = Number(istek.blok);
  const b = Number.isInteger(bi) ? spec.bloklar[bi] : null;
  if (!b) throw new Error('Böyle bir blok yok');
  let action = null;
  if (b.tip === 'liste') action = b.eylemler[Number(istek.eylem)];
  else if (b.tip === 'onay') action = b.isaretle;
  else if (b.tip === 'dugme') action = b.eylem;
  else if (b.tip === 'form') action = b.gonder;
  if (!action) throw new Error('Bu blokta böyle bir eylem yok');

  let oge = null;
  if (Object.values(action.girdi).some((v) => typeof v === 'string' && v.startsWith('$oge.'))) {
    const { items } = readSource(store, b.kaynak);
    oge = items.find((it) => it.id != null && String(it.id) === String(istek.oge));
    if (!oge) throw new Error('Bu kalem artık yok ya da bu işleme uygun değil');
  }
  let form = null;
  if (b.tip === 'form') {
    form = {};
    for (const f of b.alanlar) {
      const raw = istek.form?.[f.ad];
      if (raw == null || raw === '') continue;
      if (typeof raw !== 'string' && typeof raw !== 'number') throw new Error(`${f.etiket}: geçersiz değer`);
      const v = String(raw).slice(0, 500);
      if (f.tur === 'sayi' && !Number.isFinite(Number(v))) throw new Error(`${f.etiket}: sayı olmalı`);
      form[f.ad] = f.tur === 'sayi' ? Number(v) : v;
    }
  }
  rateLimit();
  const args = fill(action.girdi, { oge, form });
  // Yetki kapisindan gecer: kademe, golge mod, "sus" ve kayit ward icin de gecerli
  return gate.execute(action.skill, args, { trigger: 'sahip', channel: 'ward', event: null });
}
