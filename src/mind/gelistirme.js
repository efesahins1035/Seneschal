// Gelistirme araclarinin (Claude, Codex...) bildirimleri (Efe, 2026-12-11): sahibi bilgisayar basindaysa bildirimi zaten
// gordu; Seneschal yalniz kaydeder, dusunmez, iletmez, gorus eklemez (tek satirdan baska bilgisi yok). Sahibi uzaktaysa
// ve 15 dk gecmisse tek kisa hatirlatma: "Claude seni bekliyor." Ayni bekleme icin tekrar etmez; sahibi donunce sifirlanir.
export const BEKLE_MS = 15 * 60e3;
const ANAHTAR = 'gelistirme_bekliyor';

// basinda: sahibi son 2 dakikada klavye/fareye dokundu mu (bilinmiyorsa basinda sayilir: hatirlatma yok)
export const basindaMi = (idle) => idle == null || idle < 120;

export function gelistirmeBildirimi(store, ev, { basinda }) {
  store.markEvent(ev.id, { status: 'not_edildi', why: basinda ? 'geliştirme aracı; sahibi başında' : 'geliştirme aracı; sahibi uzakta' });
  if (basinda) { store.set(ANAHTAR, null); return; }
  if (!store.get(ANAHTAR, null)) store.set(ANAHTAR, { ts: store.now(), uygulama: ev.data?.uygulama || 'Geliştirme aracı', hatirlatildi: false });
}

export async function gelistirmeHatirlat(store, { basinda, say }) {
  const b = store.get(ANAHTAR, null);
  if (!b) return null;
  if (basinda) { store.set(ANAHTAR, null); return null; }
  if (b.hatirlatildi || store.now() - b.ts < BEKLE_MS) return null;
  store.set(ANAHTAR, { ...b, hatirlatildi: true });
  const metin = `${b.uygulama} seni bekliyor.`;
  await say(metin, { urgency: 'normal' });
  return metin;
}
