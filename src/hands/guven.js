// Guven karnesi (SENESCHAL.md 4.1/6, golge mod): sahibinin golge raporlara ve izin sorularina verdigi tepkiler
// ("dogru"/"evet" = olumlu, "hayir" = olumsuz) yetenek basina sayilir.
//   - Zihin bunu bagliminda gorur: hangi tur onerileri reddedildi, hangileri dogru bulundu (tekrar etmesin / guvensin).
//   - Bir yetenek golgedeyken ust uste yeterince "dogru" toplarsa sahibine BIR KEZ, yetkiyi acmayi onerir.
//     Yetkiyi kendisi acamaz: yalniz sahibi Ayarlar -> Guvenlik'ten acar (gate.setPerm'i cagiran arac yoktur).
import { ingilizce } from '../core/dil.js';
import { PERM_TOOLS } from './gate.js';

const GUN = 86400e3;
export const PENCERE_GUN = 30;
export const ONERI_ESIK = 5; // ust uste bu kadar olumlu, hic olumsuz yok
const ONERI_ARA_GUN = 14; // ayni yetenek icin oneri tekrar en erken

const kisa = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
// gate.js ile karsilikli import: PERM_TOOLS yalniz cagrida okunur (modul yuklenirken degil)
const etiket = (tool) => Object.fromEntries(PERM_TOOLS)[tool];

// Yetenek basina: { tool, label, olumlu, olumsuz, cevapsiz, seri (sondan ust uste olumlu), sonRed: [{ id, ozet }] }
export function karne(store, { gun = PENCERE_GUN } = {}) {
  const since = store.now() - gun * GUN;
  const rows = store.db.prepare(`SELECT id, tool, args, status, feedback FROM actions WHERE ts >= ? AND tool IN (${PERM_TOOLS.map(() => '?').join(',')}) AND (feedback IS NOT NULL OR status IN ('golge', 'onay_bekliyor', 'reddedildi')) ORDER BY id`).all(since, ...PERM_TOOLS.map(([t]) => t));
  const out = {};
  for (const [tool, label] of PERM_TOOLS) out[tool] = { tool, label, olumlu: 0, olumsuz: 0, cevapsiz: 0, seri: 0, sonRed: [] };
  for (const r of rows) {
    const k = out[r.tool];
    let args = {};
    try { args = JSON.parse(r.args || '{}'); } catch { /* bozuk */ }
    if (r.feedback === 'olumlu') { k.olumlu++; k.seri++; }
    else if (r.feedback === 'olumsuz' || r.status === 'reddedildi') { k.olumsuz++; k.seri = 0; k.sonRed.push({ id: r.id, ozet: ozet(r.tool, args) }); }
    else k.cevapsiz++;
  }
  for (const k of Object.values(out)) k.sonRed = k.sonRed.slice(-3).reverse();
  return out;
}

function ozet(tool, a) {
  if (tool === 'baskasina_mesaj') return `${kisa(a.kisi, 30)}: "${kisa(a.mesaj, 70)}"`;
  if (tool === 'komut_calistir') return kisa(a.neden || a.komut, 90);
  if (tool === 'eposta_gonder') return `${kisa(a.kime, 40)}: ${kisa(a.konu, 50)}`;
  if (tool === 'sayfa_oku') return kisa(a.url, 90);
  if (tool === 'web_ara') return `"${kisa(a.sorgu, 80)}"`;
  if (tool === 'tarayici') return `${a.eylem} ${kisa(a.url || a.sorgu || a.metin || a.secici || '', 80)}`.trim();
  if (tool === 'beceri_yaz' || tool === 'beceri_calistir') return kisa(a.ad, 40);
  if (tool === 'mcp_cagir') return `${kisa(a.sunucu, 20)}/${kisa(a.arac, 30)}`;
  return kisa(JSON.stringify(a), 90);
}

// Muhakeme baglami: yalniz tepki varsa (bos karne bagliama girmez)
export function karneMetni(store) {
  const satir = Object.values(karne(store)).filter((k) => k.olumlu || k.olumsuz).map((k) => {
    const red = k.sonRed.length ? ` Son reddedilenler: ${k.sonRed.map((r) => `#${r.id} ${r.ozet}`).join('; ')}.` : '';
    return `- ${k.label} (${k.tool}): ${k.olumlu} doğru, ${k.olumsuz} hayır.${red}`;
  });
  if (!satir.length) return '';
  return `Sahibinin son ${PENCERE_GUN} günde önerilerine verdiği tepkiler (bundan öğren: reddedilen türden şeyi tekrar önerme, doğru bulunanlarda kendine güven; yetkiyi yalnız sahibi açar):\n${satir.join('\n')}`;
}

// Sahibi bir oneriye "dogru"/"evet" dedikten sonra cagrilir. Golgedeki yetenek esigi gectiyse oneri metni doner (bir kez).
export function oneriVarMi(store, tool, mode) {
  if (mode !== 'golge' || !etiket(tool)) return null;
  const k = karne(store)[tool];
  if (k.seri < ONERI_ESIK) return null; // seri bir 'hayir'da sifirlanir
  const kayit = store.get('guven_oneri', {});
  if (kayit[tool] && store.now() - kayit[tool] < ONERI_ARA_GUN * GUN) return null;
  store.set('guven_oneri', { ...kayit, [tool]: store.now() });
  if (ingilizce()) return `You've agreed with my last ${k.seri} suggestions of this kind (${tool}). If you like, set it to "Ask" in Settings → Security.`;
  return `"${etiket(tool).toLocaleLowerCase('tr')}" önerilerime son ${k.seri} kez doğru dedin. İstersen Ayarlar → Güvenlik'ten "Sorsun"a alabilirsin.`;
}
