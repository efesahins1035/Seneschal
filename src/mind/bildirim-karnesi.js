// "Ne zaman sus, ne zaman soyle" ogrenimi (SENESCHAL.md 3.2 ve 5: en kritik kisim).
// Sahibi kendiliginden gelen her bildirime tek tikla tepki verir: "Ise yaradi" ya da "Gereksiz" (panel, Telegram).
// Tepki mesajin meta'sina yazilir; bildirim hangi olaydan dogduysa kaynagi da orada (olay: { id, source, kind }).
// Karne hem dikkat katmanina (ucuz ilk bakis) hem derin muhakemeye girer: model kural degil, ornek ve sayi gorur.
const GUN = 86400e3;
export const PENCERE_GUN = 30;
export const TEPKILER = ['iyi', 'gereksiz'];
const KAYNAK_ADI = { whatsapp: 'WhatsApp', eposta: 'e-posta', email: 'e-posta', telegram: 'Telegram', dosya: 'dosya', takvim: 'takvim', bildirim: 'uygulama bildirimi', ritim: 'günün ritmi', saat: 'nabız', beklenti: 'beklenti' };

const kisa = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const P = (s) => { try { return JSON.parse(s || 'null'); } catch { return null; } };

// Kendiliginden bildirim mi: sahibine cevap, izin sorusu, golge rapor ve sessiz not degil
export const kendiliginden = (m) => m && m.role === 'seneschal' && ['normal', 'acil'].includes(m.urgency) && !['onay', 'rapor', 'sessiz'].includes(m.channel);

export function kaydet(store, mesajId, tepki) {
  if (!TEPKILER.includes(tepki)) throw new Error('Tepki "iyi" ya da "gereksiz" olmalı');
  const m = store.db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(mesajId));
  if (!m) throw new Error('Mesaj yok');
  if (!kendiliginden(m)) throw new Error('Yalnız kendiliğinden gelen bildirimlere tepki verilir');
  store.setMessageMeta(m.id, { tepki, tepkiTs: store.now() });
  return { id: m.id, tepki, ulasma: P(m.meta)?.ulasma ?? null };
}

export function karne(store, { gun = PENCERE_GUN } = {}) {
  const rows = store.db.prepare("SELECT id, ts, text, urgency, channel, meta FROM messages WHERE role = 'seneschal' AND ts >= ? AND meta LIKE '%\"tepki\"%' ORDER BY id").all(store.now() - gun * GUN);
  const out = { iyi: 0, gereksiz: 0, kaynak: {}, yol: {}, gereksizler: [], iyiler: [] };
  for (const r of rows) {
    const meta = P(r.meta) || {};
    if (!TEPKILER.includes(meta.tepki)) continue;
    out[meta.tepki]++;
    const k = meta.olay?.source || 'kendi';
    out.kaynak[k] ||= { iyi: 0, gereksiz: 0 };
    out.kaynak[k][meta.tepki]++;
    // Yola gore (yazili / sesli): sesli soylemenin ne zaman hosa gittigini ogrenmek icin
    const y = meta.yol === 'sesli' ? 'sesli' : 'yaz';
    out.yol[y] ||= { iyi: 0, gereksiz: 0 };
    out.yol[y][meta.tepki]++;
    const satir = { id: r.id, kaynak: k, acil: r.urgency === 'acil', sesli: meta.yol === 'sesli', metin: kisa(r.text, 110) };
    (meta.tepki === 'gereksiz' ? out.gereksizler : out.iyiler).push(satir);
  }
  out.gereksizler = out.gereksizler.slice(-5).reverse();
  out.iyiler = out.iyiler.slice(-3).reverse();
  return out;
}

// Baglam metni (tepki yoksa bos)
export function karneMetni(store) {
  const k = karne(store);
  if (!k.iyi && !k.gereksiz) return '';
  const kaynak = Object.entries(k.kaynak).map(([s, v]) => `${KAYNAK_ADI[s] || (s === 'kendi' ? 'kendi kendine' : s)}: ${v.iyi} işe yaradı, ${v.gereksiz} gereksiz`).join('; ');
  const satir = (x) => `- ${x.acil ? '[acil] ' : ''}${x.sesli ? '[sesli] ' : ''}(${KAYNAK_ADI[x.kaynak] || (x.kaynak === 'kendi' ? 'kendi kendine' : x.kaynak)}) "${x.metin}"`;
  const s = k.yol.sesli;
  return [
    `Kendiliğinden bildirimlerine sahibinin tepkileri (son ${PENCERE_GUN} gün): ${k.iyi} işe yaradı, ${k.gereksiz} gereksiz. Kaynağa göre: ${kaynak}.`,
    s ? `Sesli söylediklerin: ${s.iyi} işe yaradı, ${s.gereksiz} gereksiz.${s.gereksiz > s.iyi ? ' Sesli söylemeyi azalt; yazmak yeter.' : ''}` : '',
    k.gereksizler.length ? `Gereksiz bulduğu son bildirimler (benzerini bildirme; sessiz not yeter):\n${k.gereksizler.map(satir).join('\n')}` : '',
    k.iyiler.length ? `İşine yarayan son bildirimler (benzerinde söylemekten çekinme):\n${k.iyiler.map(satir).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

// Dogal tepki: kendiliginden SESLI soyledigi bir seyden hemen sonra (20 sn) sahibi "sus" derse o soz gereksiz
// sayilir (dugmeye basmasina gerek yok). Yalniz tepki verilmemis, en son sesli kendiliginden mesaj.
export const SUS_PENCERE_MS = 20e3;
export function susTepkisi(store, now = store.now()) {
  const m = store.db.prepare("SELECT * FROM messages WHERE role = 'seneschal' AND ts >= ? ORDER BY id DESC LIMIT 1").get(now - SUS_PENCERE_MS);
  if (!m || !kendiliginden(m)) return null;
  const meta = P(m.meta) || {};
  if (meta.yol !== 'sesli' || meta.tepki) return null;
  store.setMessageMeta(m.id, { tepki: 'gereksiz', tepkiTs: now, tepkiKaynak: 'sus' });
  return m.id;
}
