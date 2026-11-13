// Gorunum durumu: cinsiyeti sahibi secer; kiyafeti her sabah Seneschal kendisi secer (kiyafet_sec).
// Sahibi begenmezse o parca "begenilmeyen" olur ve Seneschal onu bir daha kendiliginden giymez.
// Sahibi elle de giydirebilir. Gecmis (son 14 gun) tekrari onlemek icin modele gosterilir.
import { normalize, renderFigure, VARSAYILAN, hoods, UST, AKSESUAR, RENK, isColor, isHex, TILSIM_VARSAYILAN } from './wardrobe.js';
import { TZ } from '../core/zaman.js';

const day = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ() });
const PARTS = [['kapuson', 'kapuson'], ['kapusonRenk', 'renk'], ['ust', 'ust'], ['ustRenk', 'renk'], ['aksesuar', 'aksesuar']];

export function lookState(store) {
  const s = store.get('gorunum', null) || {};
  return { cinsiyet: s.cinsiyet || null, tilsim: isHex(s.tilsim) ? s.tilsim : TILSIM_VARSAYILAN, otomatik: s.otomatik !== false, bugun: s.bugun || null, gecmis: s.gecmis || [], begenilmeyen: s.begenilmeyen || [] };
}
const save = (store, patch) => store.set('gorunum', { ...lookState(store), ...patch });

export const currentOutfit = (store) => { const s = lookState(store); return normalize(s.bugun || VARSAYILAN, s.cinsiyet || 'erkek'); };
// Cizim icin: kiyafet + tilsim (tilsim gunluk kiyafetten bagimsiz, sahibinin secimi)
const dressed = (store) => ({ ...currentOutfit(store), tilsim: lookState(store).tilsim });

export function lookView(store) {
  const s = lookState(store);
  const giyili = currentOutfit(store);
  return { ...s, giyili, svg: renderFigure(dressed(store), s.cinsiyet || 'erkek'), bugunSecildi: s.bugun?.gun === day(store.now()) };
}

// Sabah secimi gerekli mi: sahibi cinsiyeti secmis, otomatik acik, bugun henuz secilmemis
export const needsChoice = (store) => { const s = lookState(store); return Boolean(s.cinsiyet && s.otomatik && s.bugun?.gun !== day(store.now())); };

const label = (kind, id) => {
  if (kind === 'renk') return RENK[id]?.ad || (isHex(id) ? `özel renk ${id}` : id);
  const list = kind === 'kapuson' ? [...hoods('erkek'), ...hoods('kadin')] : kind === 'ust' ? UST : AKSESUAR;
  return list.find((x) => x.id === id)?.ad || id;
};
export const outfitText = (o) => `${label('kapuson', o.kapuson)} kapüşon (${label('renk', o.kapusonRenk)}), ${label('ust', o.ust)} (${label('renk', o.ustRenk)})${o.aksesuar && o.aksesuar !== 'yok' ? `, ${label('aksesuar', o.aksesuar)}` : ''}`;

// picks: { kapuson, kapusonRenk, ust, ustRenk, aksesuar } (verilmeyen ayni kalir). kim: 'kendisi' | 'sahip'
export function wear(store, picks = {}, { kim = 'kendisi', neden = '' } = {}) {
  const s = lookState(store);
  const g = s.cinsiyet || 'erkek';
  const o = { ...currentOutfit(store) };
  for (const [key, kind] of PARTS) {
    const v = picks[key];
    if (v == null || v === '') continue;
    const ok = kind === 'renk' ? isColor(v) : kind === 'kapuson' ? hoods(g).some((x) => x.id === v) : (kind === 'ust' ? UST : AKSESUAR).some((x) => x.id === v);
    if (!ok) throw new Error(`"${v}" ${kind === 'kapuson' && g === 'kadin' ? 'kadın ' : ''}${kind} seçeneklerinde yok.`);
    if (kim === 'kendisi' && s.begenilmeyen.includes(`${kind}:${v}`)) throw new Error(`Sahibin ${label(kind, v)} (${kind}) beğenmemişti; başka bir şey seç.`);
    o[key] = v;
  }
  if (kim === 'kendisi' && s.begenilmeyen.includes(comboKey(normalize(o, g)))) throw new Error('Sahibin tam bu kombini beğenmemişti; en az bir parçayı değiştir.');
  const rec = { ...normalize(o, g), gun: day(store.now()), kim, neden: String(neden || '').slice(0, 200) };
  save(store, { bugun: rec, gecmis: [rec, ...s.gecmis.filter((x) => x.gun !== rec.gun)].slice(0, 14) });
  return rec;
}

// Butun kombin (kapuson+renkleri+ust): sahibi "begenmedim" deyip parca soylemezse bu kaydedilir,
// tek tek parcalari tahminle yasaklamamak icin
export const comboKey = (o) => `kombin:${[o.kapuson, o.kapusonRenk, o.ust, o.ustRenk].join('.')}`;

// ids: ['ust:kazak', 'renk:pembe', 'kombin', ...]; 'kombin' su anki kombine cevrilir
export function dislike(store, ids = []) {
  const s = lookState(store);
  const cur = currentOutfit(store);
  const clean = ids.map(String).map((x) => (x === 'kombin' ? comboKey(cur) : x)).filter((x) => /^(kapuson|ust|aksesuar):[\w-]+$|^renk:(\w+|#[0-9a-f]{6})$|^kombin:[\w.#-]+$/i.test(x));
  save(store, { begenilmeyen: [...new Set([...s.begenilmeyen, ...clean])].slice(-60) });
  return clean;
}

export function setPrefs(store, { cinsiyet, otomatik, tilsim } = {}) {
  const patch = {};
  if (tilsim !== undefined) {
    if (!isHex(tilsim)) throw new Error('Tılsım rengi #rrggbb biçiminde olmalı.');
    patch.tilsim = tilsim.toLowerCase();
  }
  if (cinsiyet !== undefined) {
    if (!['erkek', 'kadin'].includes(cinsiyet)) throw new Error('Cinsiyet erkek ya da kadin olmalı.');
    patch.cinsiyet = cinsiyet;
  }
  if (otomatik !== undefined) patch.otomatik = Boolean(otomatik);
  save(store, patch);
  // Cinsiyet degisince kapuson o cinsiyetin setinden olmali
  if (patch.cinsiyet) { const s = lookState(store); if (s.bugun) save(store, { bugun: { ...s.bugun, ...normalize(s.bugun, patch.cinsiyet) } }); }
  return lookState(store);
}

// Muhakemeye: bugun ne giyiyor, secmesi gerekiyor mu, neyi begenmedi
export function lookText(store) {
  const s = lookState(store);
  if (!s.cinsiyet) return '';
  const lines = [`Görünümün: ${s.cinsiyet === 'kadin' ? 'kadın' : 'erkek'} figür. Bugün giydiğin: ${outfitText(currentOutfit(store))}${s.bugun?.kim === 'sahip' ? ' (sahibin seçti)' : ''}.`];
  if (needsChoice(store)) {
    lines.push(`Bugünün kıyafetini henüz seçmedin: güne başlarken (ya da şimdi) kiyafet_sec ile kendin seç. Havana, gününe ve kendine göre; son günlerde giydiklerini tekrarlama.${s.gecmis.length ? ` Son giydiklerin: ${s.gecmis.slice(0, 5).map((g) => `${g.gun}: ${outfitText(g)}`).join(' | ')}.` : ''}`);
  }
  const badText = (x) => {
    const [k, v] = x.split(':');
    if (k !== 'kombin') return `${label(k, v)} (${k})`;
    const [kapuson, kapusonRenk, ust, ustRenk] = v.split('.');
    return `şu kombin: ${outfitText({ kapuson, kapusonRenk, ust, ustRenk })}`;
  };
  const zevk = store.allMemories().filter((m) => /görünüm|kıyafet|zevk/i.test(`${m.subject} ${m.kind}`)).slice(0, 6);
  if (zevk.length) lines.push(`Kendi zevkin hakkında notların: ${zevk.map((m) => m.text).join(' · ')}`);
  if (s.begenilmeyen.length) lines.push(`Sahibinin beğenmediği (bir daha kendiliğinden giyme): ${s.begenilmeyen.map(badText).join('; ')}.`);
  return lines.join('\n');
}
