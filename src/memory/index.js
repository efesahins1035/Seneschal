// Hafiza: sahibini taniyan baglam. Cekirdek bilgiler her zaman, digerleri olaya gore aranir.
// sahibinin tepkileri ("evet", "sacmalama") 'tepki' olarak yazilir ve her muhakemede ders olarak okunur.

// Her yeni Seneschal'a ayni gelen, kisiye ozel olmayan baslangic tercihleri. Sahibi hakkindaki her sey yasayarak ogrenilir.
const SEED = [
  ['tercih', 'iletisim', 'Gereksiz bildirim rahatsız eder. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle.'],
  ['tercih', 'yetki', 'Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce sahibine sorulur.'],
];
const SEED_EN = ['Unneeded notifications are annoying. If it is not important, note it silently; if it really matters, say it short and clear.', 'Outward-facing or irreversible actions such as messaging others, calls, money, accounts, publishing and deleting are asked first.'];

export function seedMemory(store) {
  if (store.get('seeded')) return;
  for (const [kind, subject, text] of SEED) store.remember({ kind, subject, text, core: true, weight: 2, kaynak: 'sistem' });
  store.set('seeded', true);
}

// Panel dili degisince kurulum kayitlari da o dile gecer; sahibinin duzelttigi kayda dokunulmaz
export function tohumDili(store, dil) {
  for (const [i, [, , tr]] of SEED.entries()) {
    const [eski, yeni] = dil === 'en' ? [tr, SEED_EN[i]] : [SEED_EN[i], tr];
    store.db.prepare("UPDATE memories SET text = ? WHERE kaynak = 'sistem' AND text = ?").run(yeni, eski);
  }
}

import { ayar } from '../core/ayar.js';

const GUN = 86400e3;
const UZUN_OMUR = { gercek: 30, tercih: 30, aliskanlik: 30, kisi: 90, iliski: 90, tepki: 30 }; // olay/gecici ilgi: ayar('hafiza.yariOmurGun')
const HEMEN_YERLESIK = ['sahip_acik', 'sistem'];

// ---- saf fonksiyonlar: insan hafizasi gibi (tazelik sonumu + tekrar/gun yayilimi pekistirir) ----
export function vitality(m, now = Date.now(), { yariOmurGun = ayar('hafiza.yariOmurGun') } = {}) {
  const w = Number(m.weight ?? 1);
  const onem = Number.isFinite(w) ? Math.max(0, w) : 1;
  const pekisme = 1 + 0.5 * Math.log(Math.max(1, Number(m.gun_sayisi ?? 1)));
  // yerlesik tepki dersleri ve yerlesik cekirdek bilgiler sonmez; aday ders tercih gibi soner
  if ((m.kind === 'tepki' || m.core) && m.durum !== 'gecici') return onem * pekisme;
  const yarim = UZUN_OMUR[m.kind] ?? yariOmurGun;
  const gec = Math.max(0, now - (m.son_gorulme ?? m.updated ?? m.ts ?? now)) / GUN;
  return onem * Math.pow(0.5, gec / yarim) * pekisme;
}

// Yerlesme karari: {durum, core}. Cekirdek yalniz yerlesince (aday ise) olur.
export function promote(m, { odakGun = ayar('hafiza.odakGun') } = {}) {
  let durum = m.durum === 'yerlesik' ? 'yerlesik' : 'gecici';
  if (durum === 'gecici') {
    if (HEMEN_YERLESIK.includes(m.kaynak)) durum = 'yerlesik';
    else if (m.kind === 'tepki' && (m.tekrar ?? 1) >= 2) durum = 'yerlesik'; // ayni ders ikinci kez cikti
    else if ((m.gun_sayisi ?? 1) >= odakGun && ((m.son_gorulme ?? 0) - (m.ilk_ts ?? 0)) >= 2 * GUN) durum = 'yerlesik';
  }
  const core = m.core || (durum === 'yerlesik' && m.cekirdek_aday) ? 1 : 0;
  return { durum, core };
}

// ---- goreli zaman (Turkce) ----
function onceText(ms) {
  const d = Math.floor(ms / GUN);
  if (d < 1) return 'bugün';
  if (d === 1) return 'dün';
  if (d < 14) return `${d} gün önce`;
  if (d < 60) return `${Math.floor(d / 7)} hafta önce`;
  if (d < 730) return `${Math.floor(d / 30)} ay önce`;
  return `${Math.floor(d / 365)} yıl önce`;
}
function sureText(ms) {
  const d = Math.floor(ms / GUN);
  if (d < 1) return '';
  if (d < 14) return `${d} gündür`;
  if (d < 60) return `${Math.floor(d / 7)} haftadır`;
  if (d < 730) return `${Math.floor(d / 30)} aydır`;
  return `${Math.floor(d / 365)} yıldır`;
}

// '#12 [gercek/X] metin (10 gün önce, bir kez · geçici)' | '(3 haftadır, 5 farklı gün · yerleşik)'
export function fmtMemory(m, now = Date.now()) {
  const base = `#${m.id} [${m.kind}${m.subject ? `/${m.subject}` : ''}] ${m.text}`;
  // Tohum kayit sahibinden gelmedi: "senin istedigin" diye ona atfedilmesin (Persona 15 #8: "Hakkimda bildiklerin"
  // cevabinda sistem varsayilani "onaysiz is yapmamami istiyorsun" diye sahibine mal edildi)
  if (m.kaynak === 'sistem') return `${base} (kurulumdan gelen varsayılan; sahibin söylemedi)`;
  if (!m.durum) return base; // eski bicimli satir
  const gun = m.gun_sayisi ?? 1;
  const tekrar = m.tekrar ?? 1;
  const son = m.son_gorulme ?? m.updated ?? m.ts ?? now;
  const say = gun > 1 ? `${gun} farklı gün` : tekrar > 1 ? `${tekrar} kez, tek gün` : 'bir kez';
  if (m.durum === 'yerlesik') {
    const sure = sureText(now - (m.ilk_ts ?? son));
    const parts = [sure, gun > 1 ? say : ''].filter(Boolean);
    return `${base} (${parts.length ? parts.join(', ') + ' · ' : ''}yerleşik)`;
  }
  return `${base} (${onceText(now - son)}, ${say} · geçici)`;
}

// query: o anki olay(lar)in metni. Doner: modele verilecek hafiza metni
export function memoryContext(store, query, { limit = ayar('hafiza.baglamAnisi') } = {}) {
  const now = store.now();
  const f = (m) => fmtMemory(m, now);
  // ayar 0: yalniz ilgili/gecici ani aramasi kapanir; cekirdek bilgiler ve dersler (guvenlik notu dahil) her zaman girer
  const core = store.coreMemories();
  const seen = new Set(core.map((m) => m.id));
  // Gecici ve yari omrunden eski anilar baglama girmez (yalniz hafizada_ara / hepsi:true ile bulunur)
  // Sinir turune gore: kisi/gercek uzun omurlu (UZUN_OMUR), olay/gecici ilgi yariOmurGun
  const yo = ayar('hafiza.yariOmurGun');
  const bayat = (m) => m.durum === 'gecici' && (m.son_gorulme ?? m.updated ?? m.ts) < now - (UZUN_OMUR[m.kind] ?? yo) * GUN;
  const related = (limit > 0 ? store.searchMemory(query, { limit, now }) : []).filter((m) => !seen.has(m.id) && !bayat(m));
  related.forEach((m) => seen.add(m.id));
  const recent = limit - related.length > 0 ? store.recentTransient({ now, gun: ayar('hafiza.yariOmurGun') })
    .filter((m) => !seen.has(m.id))
    .map((m) => ({ m, v: vitality(m, now) })).sort((a, b) => b.v - a.v).slice(0, Math.min(3, limit - related.length)).map((x) => x.m) : [];
  recent.forEach((m) => seen.add(m.id));
  const lessons = store.memoriesByKind('tepki', 8).filter((m) => !seen.has(m.id) && !bayat(m));
  const parts = [];
  parts.push(`Temel bilgiler:\n${core.map(f).join('\n') || '-'}`);
  if (related.length) parts.push(`Bu durumla ilgili hatırladıkların:\n${related.map(f).join('\n')}`);
  if (recent.length) parts.push(`Son günlerde geçen, geçici:\n${recent.map(f).join('\n')}`);
  if (lessons.length) parts.push(`Sahibinin önceki tepkilerinden dersler:\n${lessons.map(f).join('\n')}`);
  return parts.join('\n\n');
}
