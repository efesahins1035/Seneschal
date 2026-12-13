// "Sen yokken": sahibi uzun bir aradan donunce (ritim: donus, gun_basi) zihne verilen kisa ozet.
// Ne yapilacagina zihin karar verir: tek cumleyle karsilamak, sesli soylemek ya da hicbir sey. Burada yalniz sayilar
// ve kisa satirlar var; icerik zaten Seneschal'in kendi yazdiklari ve onemli gordugu olaylar.
const kisa = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const P = (s) => { try { return JSON.parse(s || 'null'); } catch { return null; } };
const KAYNAK = { whatsapp: 'WhatsApp', eposta: 'e-posta', telefon: 'bildirim', bildirim: 'bildirim', takvim: 'takvim', dosya: 'dosya', telegram: 'Telegram', beklenti: 'beklenti' };

export function yokkenOzeti(store, since, now = store.now()) {
  if (!since || now - since < 30 * 60e3) return '';
  const msj = store.db.prepare("SELECT id, text, urgency, meta FROM messages WHERE role = 'seneschal' AND ts >= ? AND urgency IN ('normal', 'acil') AND channel NOT IN ('onay', 'rapor', 'sessiz') ORDER BY id").all(since);
  const olay = store.db.prepare("SELECT source, text, salience FROM events WHERE ts >= ? AND salience >= 6 AND source NOT IN ('ritim', 'saat', 'web', 'telegram', 'discord', 'kendim') ORDER BY salience DESC, id DESC LIMIT 6").all(since);
  const karar = store.openActions().filter((a) => a.status === 'onay_bekliyor').length; // 24 saatten eskisi dusmus sayilir
  const parcalar = [];
  if (msj.length) {
    const gorulmemis = msj.filter((m) => { const meta = P(m.meta) || {}; return !meta.tepki; });
    parcalar.push(`sana ${msj.length} şey söyledin${msj.some((m) => m.urgency === 'acil') ? ' (acil olan var)' : ''}: ${gorulmemis.slice(-3).map((m) => `"${kisa(m.text, 70)}"`).join(', ') || 'hepsine tepki verdi'}`);
  }
  if (olay.length) {
    const say = {};
    for (const e of olay) say[KAYNAK[e.source] || e.source] = (say[KAYNAK[e.source] || e.source] || 0) + 1;
    parcalar.push(`önemli gördüğün ${olay.length} olay oldu (${Object.entries(say).map(([k, n]) => `${n} ${k}`).join(', ')})`);
  }
  if (karar) parcalar.push(`${karar} izin sorun cevap bekliyor`);
  if (!parcalar.length) return 'Sen yokken önemli bir şey olmadı.';
  return `Sahibin yokken: ${parcalar.join('; ')}. Döndüğünde tek ve kısa bir cümleyle haber vermek isteyebilirsin (gerekirse sesli); zaten gördüğü ya da önemsiz şeyleri tekrarlama.`;
}
