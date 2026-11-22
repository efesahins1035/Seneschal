// Telefon aramasi (SENESCHAL.md 2 ve 4: "acil bir sey olunca telefonu arar"; saglayici Twilio).
// Bagimliliksiz: Twilio REST API (Calls.json) + TwiML <Say>. Hesabi ve numaralari sahibi Ayarlar'da girer.
//   - Yalniz SAHIBINI arar ("to" numarasi sahibinin). Baskasini arayan bir yol yok; acil servis hic yok.
//   - Kendiliginden aramaz: kademeli ulasmanin bir adimidir (channels/ulasma.js), muhakeme dogrudan arayamaz.
//   - Arama para tutar: gunluk sinir (varsayilan 3). Icerik varsayilan soylenmez (telefonu baskasi acabilir).
import { ayar } from '../core/ayar.js';
import { identity } from '../core/identity.js';

const xml = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NUMARA = /^\+[1-9]\d{6,14}$/; // E.164

export function hazirMi() {
  const sid = String(ayar('arama.sid') || '');
  return /^AC[0-9a-f]{32}$/i.test(sid) && Boolean(ayar('arama.token')) && NUMARA.test(String(ayar('arama.from') || '')) && NUMARA.test(String(ayar('arama.to') || ''));
}

// Okunacak metin: icerik ayari kapaliysa yalniz "acil bir sey var"
export function aramaMetni(store, metin) {
  const ad = identity(store).ad;
  const sahip = identity(store).sahip?.ad;
  const bas = `${sahip ? `${sahip}, ` : ''}${ad ? `ben ${ad}. ` : ''}`;
  if (ayar('arama.icerik') && metin) return `${bas}Sana acil bir mesajım var. ${String(metin).replace(/\s+/g, ' ').slice(0, 300)}`;
  return `${bas}Sana acil bir mesajım var. Telefonundaki Telegram'a ya da bilgisayarına bak.`;
}

export function twiml(metin) {
  // Iki kez okunur: acan kisi ilkini kacirabilir
  const say = `<Say language="tr-TR" voice="Polly.Filiz">${xml(metin)}</Say>`;
  return `<Response>${say}<Pause length="1"/>${say}</Response>`;
}

export class Arama {
  constructor({ ref, fetchFn = fetch }) { Object.assign(this, { ref, fetchFn }); }
  get store() { return this.ref.store; }

  bugunku() {
    const d = new Date(this.store.now()).toISOString().slice(0, 10);
    const k = this.store.get('arama_sayac', { gun: null, n: 0 });
    return k.gun === d ? k.n : 0;
  }

  // { ok, sid?, hata? }
  async ara(metin, { deneme = false } = {}) {
    if (!hazirMi()) return { ok: false, hata: 'Telefon araması kurulu değil (Ayarlar → Kanallar → Telefon).' };
    const sinir = Number(ayar('arama.gunluk')) || 0;
    const n = this.bugunku();
    if (n >= sinir) return { ok: false, hata: `Günlük arama sınırı doldu (${sinir}).` };
    const sid = String(ayar('arama.sid'));
    const body = new URLSearchParams({ To: String(ayar('arama.to')), From: String(ayar('arama.from')), Twiml: twiml(deneme ? metin : aramaMetni(this.store, metin)) });
    let r;
    try {
      r = await this.fetchFn(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${Buffer.from(`${sid}:${ayar('arama.token')}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body, signal: AbortSignal.timeout(20000),
      });
    } catch (e) { return { ok: false, hata: `Twilio'ya ulaşılamadı: ${e.message}` }; }
    let j = {};
    try { j = await r.json(); } catch { /* govde yok */ }
    if (!r.ok) return { ok: false, hata: `Twilio: ${String(j.message || r.status).slice(0, 200)}` };
    this.store.set('arama_sayac', { gun: new Date(this.store.now()).toISOString().slice(0, 10), n: n + 1 });
    return { ok: true, sid: j.sid || null };
  }
}
