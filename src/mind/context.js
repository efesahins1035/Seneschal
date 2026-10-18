// Muhakemeye verilen "su anki dunya" metni.
import { focusText } from '../senses/rhythm.js';
import { lookText } from '../look/index.js';
import { sessionText } from './sessions.js';

export function nowText(d = new Date()) {
  return `Şu an: ${d.toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })} (Türkiye saati).`;
}

const TZ = 'Europe/Istanbul';
export const whenText = (t) => new Date(t).toLocaleString('tr-TR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
// Takvim etkinligi insan diliyle
export const calTimeText = (it) => (it.allDay ? `${new Date(it.start).toLocaleDateString('tr-TR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })} (tüm gün)` : whenText(it.start));
export const calItemText = (it) => `${it.title} — ${calTimeText(it)}${it.location ? ` · ${it.location}` : ''}${it.calendar ? ` [${it.calendar}]` : ''}`;

// Onumuzdeki gunlerin takvimi (Google Takvim'den; salt okunur)
export function calendarText(store, days = 7, max = 15) {
  const cal = store.get('takvim', null);
  if (!cal?.items) return null;
  const now = store.now();
  const items = cal.items.filter((i) => i.end >= now && i.start <= now + days * 86400e3);
  if (!items.length) return `Takvim (önümüzdeki ${days} gün): boş.`;
  const more = items.length > max ? `\n(+${items.length - max} etkinlik daha; takvim_oku ile bak)` : '';
  return `Takvim (önümüzdeki ${days} gün; sahibinin Google Takvimi, salt okunur):\n${items.slice(0, max).map((i) => `- ${calItemText(i)} (${relText(i.start, now)})`).join('\n')}${more}`;
}

const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });

// "3 gün sonra", "yarın", "bugün, 5 saat sonra", "2 gün önce geçti"
export function relText(due, now = Date.now()) {
  const diff = due - now;
  const days = Math.round((Date.parse(dayKey(due)) - Date.parse(dayKey(now))) / 86400e3);
  if (diff < 0) {
    const h = Math.round(-diff / 3600e3);
    return h < 24 ? `geçti, ${Math.max(1, h)} saat önce` : `geçti, ${Math.round(-diff / 86400e3)} gün önce`;
  }
  if (days === 0) { const h = Math.round(diff / 3600e3); return h < 1 ? 'bugün, bir saatten az kaldı' : `bugün, ${h} saat sonra`; }
  if (days === 1) return 'yarın';
  return `${days} gün sonra`;
}

// Hangi kanallar gercekten bagli: bilmezse "WhatsApp'ini goremem" der ya da baska yollara sapar
export function channelsText(services = {}) {
  const wa = services.whatsapp?.state;
  const tg = services.telegram;
  const lines = [
    wa?.ok ? `- WhatsApp: bağlı${wa.me ? ` (${wa.me} hesabı)` : ''}. Bağlandığından beri gelen mesajlar sana olay olarak gelir (belgeler gelen/whatsapp klasörüne iner). Sahibin isterse whatsapp_oku ile bir sohbetin son mesajlarını ya da son sohbetleri okuyabilirsin. Göndermek baskasina_mesaj ile, yetki kapısından.`
      : wa ? '- WhatsApp: bağlanıyor ya da bağlantı kesik (Ayarlar → WhatsApp).'
        : '- WhatsApp: bağlı değil; sahibin Ayarlar → WhatsApp → Bağla ile QR okutarak bağlar.',
    tg?.owner ? '- Telegram: bağlı; sahibinle oradan da konuşursun.' : '- Telegram: bağlı değil (Ayarlar → Telegram).',
    services.email?.ready ? `- E-posta: bağlı${services.email.cfg?.user ? ` (${services.email.cfg.user})` : ''}. Yeni postalar birkaç dakika içinde sana olay olarak gelir. Sahibin isterse eposta_oku ile kutudaki son postalara ya da bir postanın metnine bakabilirsin (salt okunur). Göndermek eposta_gonder ile, yetki kapısından.`
      : '- E-posta: bağlı değil; sahibin Ayarlar → E-posta\'dan uygulama şifresiyle bağlar.',
    services.calendar?.ready && services.calendar.state?.ok === false ? `- Takvim: adres girilmiş ama okunamıyor: ${services.calendar.state.error} Beklemek bunu düzeltmez; sahibine nedenini ve ne yapması gerektiğini söyle.`
      : services.calendar?.ready ? '- Takvim: bağlı (Google Takvim, salt okunur). Yaklaşanlar aşağıda; daha ileri tarihler için takvim_oku. Takvime yazamazsın: eklenmesi gereken bir şey varsa gündemine ekle ve sahibine "takvimine de ekle" de.'
      : '- Takvim: bağlı değil (sahibin Ayarlar → Takvim\'e gizli iCal adresini yapıştırarak bağlar).',
  ];
  return `Bağlantıların (bunları başka yoldan, örneğin tarayıcı dosyalarını karıştırarak aramazsın):\n${lines.join('\n')}`;
}

// recent: su anki konusmanin son kac mesaji (sahibiyle konusurken 0: mesajlar zaten gecmiste)
export function situation(store, services = null, { recent = 4 } = {}) {
  const parts = [];
  const konusma = sessionText(store, store.now(), { recent });
  if (konusma) parts.push(konusma);
  if (services) parts.push(channelsText(services));
  const look = lookText(store);
  if (look) parts.push(look);
  const odak = focusText(store.get('odak', null), store.now());
  if (odak) parts.push(`Sahibin bilgisayarda (sadece uygulama adları ve süreler; ne yaptığını içerikten bilmiyorsun):
${odak}`);
  const ozet = store.get('ozet', '');
  if (ozet) parts.push(`Sahibinle ilişkinizin ve son konuşmalarınızın özeti (kendi notun):
${ozet}`);
  const takvim = calendarText(store);
  if (takvim) parts.push(takvim);
  // Gundem: kendi kendine dusunmenin konusu. Kalan sure insan diliyle; gecmisler isaretli.
  const agenda = store.openAgenda(15);
  if (agenda.length) {
    const now = store.now();
    parts.push(`Gündemin (peşinde olduğun şeyler; zaman geçtikçe bak, gerekirse doğru anda hatırlat, bitenleri kapat):\n${agenda.map((a) => `- #${a.id} ${a.title}${a.due ? ` — ${whenText(a.due)} (${relText(a.due, now)})` : ''}${a.note ? ` · not: ${a.note.slice(0, 120)}` : ''}`).join('\n')}`);
  }
  const muse = store.recentMusings(3).reverse();
  if (muse.length) parts.push(`Son aklından geçenler (kendi iç sesin; sahibin isterse görür):
${muse.map((m) => `- ${new Date(m.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })} ${m.text.slice(0, 200)}`).join('\n')}`);
  const intents = store.openIntentions().slice(0, 12); // en yakin 12 not
  if (intents.length) parts.push(`Kendine bıraktığın notlar:\n${intents.map((i) => `- #${i.id} ${new Date(i.due).toLocaleString('tr-TR')}: ${i.text}`).join('\n')}`);
  const open = store.openActions();
  if (open.length) {
    parts.push(`Bekleyen eylemlerin (sahibi isterse "yap" der; ısrar etme):\n${open.map((a) => `- #${a.id} [${a.status}] ${a.tool} ${JSON.stringify(a.args).slice(0, 200)}`).join('\n')}`);
  }
  const ev = store.recentEvents(12).filter((e) => e.status !== 'yeni').reverse();
  if (ev.length) parts.push(`Son olaylar:\n${ev.map((e) => `- ${new Date(e.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} [${e.source}] ${e.text.slice(0, 160)}${e.why ? ` → ${e.why.slice(0, 120)}` : ''}`).join('\n')}`);
  if (store.get('sus', false)) parts.push("DİKKAT: Sahibin 'sus' dedi. Proaktif bildirim ve dışa dönük eylem yok; sadece sessiz not.");
  return parts.join('\n\n');
}
