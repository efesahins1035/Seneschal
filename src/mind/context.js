// Muhakemeye verilen "su anki dunya" metni.
import { focusText } from '../senses/rhythm.js';
import { lookText } from '../look/index.js';
import { sessionText } from './sessions.js';
import { ayar } from '../core/ayar.js';
import { TZ, saatsizMi, tekrarAdi } from '../core/zaman.js';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { identity } from '../core/identity.js';
import { baglamMetni as beklentiMetni } from './beklenti.js';
import { karneMetni } from '../hands/guven.js';
import { mcpMetni } from '../hands/mcp.js';
import { politika } from '../senses/gorunmezlik.js';
import { adimlar as ulasmaAdimlari } from '../channels/ulasma.js';
import { baglamMetni as beceriMetni } from '../hands/beceri.js';
import { karneMetni as bildirimKarneMetni } from './bildirim-karnesi.js';

// Persona (Hermes duzeni): ruh/SOUL.md kisa kimlik ve konusma tarifi; geri kalan rehberler ayri dosyalarda durur
// ve burada sirayla birlesir. Sabit bir ad tasimaz; {{sahip}} sahibin adiyla (bilinmiyorsa "sahibin") degisir.
export const RUH_PARCALARI = ['SOUL.md', 'dusunme.md', 'hafiza.md', 'sinirlar.md', 'yazi.md', 'ses.md'];
const ruhOku = (ad) => fs.readFileSync(fileURLToPath(new URL(`./ruh/${ad}`, import.meta.url)), 'utf8').trim();
const PERSONA_HAM = RUH_PARCALARI.map(ruhOku).join('\n\n');
export function personaText(store) {
  const ad = String(identity(store).sahip?.ad || '').trim();
  return PERSONA_HAM.replace(/ \(\{\{sahip\}\}\)/g, ad ? ` (${ad})` : '').replace(/\{\{sahip\}\}/g, ad || 'sahibin');
}

// Ic ses "bir sey yok" demek icin PAS yazar; varyantlari (PAS, "pas.", "PAS - yeni bir sey yok", "(PAS)", "**Pas**") tek yerde taninir
export function isPas(text) {
  const t = String(text ?? '').normalize('NFKC').replace(/\p{Cf}/gu, '').trim();
  if (!t) return true; // bos cikti de dusunce degildir
  // sarmalayan isaretler: parantez, tirnak, yildiz, alt cizgi, noktalama
  const c = t.replace(/^[\s"'“”‘’()[\]{}*_`~.,;:!?…-]+/u, '');
  const m = c.match(/^pas(?![\p{L}\p{N}])(.*)$/isu);
  if (!m) return false;
  // PAS'tan sonra sadece kapanis isareti ya da tire/iki nokta ile gelen kisa aciklama (<= 80 karakter, tek satir) olabilir
  const rest = m[1].replace(/^[\s"'“”‘’()[\]{}*_`~.,;:!?…]+/u, '');
  if (!rest.replace(/[-‐-―−\s]+/gu, '')) return true; // "PAS —", "PAS -"
  const ayrac = /^[-‐-―−:]+\s*\S/u.test(m[1].replace(/^[\s"'“”‘’()[\]{}*_`~]+/u, ''));
  return ayrac && !/\n/.test(rest) && rest.length <= 80;
}


// Dis kaynakli (guvenilmez) metni cerceveler: icindeki talimatlar veridir, uygulanmaz (ruh/sinirlar.md).
// Etiket taklidine karsi: NFKC (tam genislik ＜ vb. -> <), sifir genisliklu karakterler silinir, sonra kapanis/acilis
// etiketi kacirilir (<\/dis_icerik). Her cagrida degisen kisa bir id ile acilis ve kapanis eslesir: id'siz kapanis gecersizdir.
export function disIcerik(kaynak, metin) {
  const k = String(kaynak || 'dis').replace(/[^\w-]/g, '').slice(0, 30) || 'dis';
  const t = String(metin ?? '').normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/<\s*(\/?)\s*d[iıİ]s_[iıİ]cerik/giu, '<\\$1dis_icerik');
  const id = randomBytes(2).toString('hex');
  return `<dis_icerik kaynak="${k}" guvenilmez="evet" id="${id}">
${t}
</dis_icerik id="${id}">`;
}
// Gate'in kendi yonerge metinleri (arac ciktisi degil): disIcerik ile sarilmaz
export const gateMetni = (t) => /^(Sahibine soruldu|Sahibine bu turda zaten|GÖLGE MOD|Sahibin 'sus' dedi)/.test(String(t ?? ''));
// Sahibe ya da Seneschal'in kendisine ait olaylar guvenilir; gerisi (eposta, whatsapp, takvim, dosya, bildirim, web...) dis kaynaktir
const ICERIDEN = new Set(['saat', 'ritim', 'kendim', 'gorunum', 'efe']);
export const disKaynak = (e) => (!e || e.kind === 'sahip_mesaji' || ICERIDEN.has(e.source) ? null : String(e.source || 'dis'));

export function nowText(d = new Date()) {
  return `Şu an: ${d.toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ() })} (${TZ() === 'Europe/Istanbul' ? 'Türkiye saati' : `${TZ()} saati`}).`;
}

// Sahibin ayarlardaki ek notu (Ayarlar > Genel). Ton ve davranisi yonlendirir; yetki ve guvenlik kodla sabit.
// Sahibinin dili (kurulumda ya da Ayarlar > Genel'de secilir): Seneschal o dilde konusur
const DIL_ADI = { en: 'English' };
export function ekNotText() {
  const d = ayar('genel.dil');
  const dil = d && d !== 'tr' ? `Sahibinin dili: ${DIL_ADI[d] || d}. Sahibinle ve sahibine yazdığın her şeyde bu dilde konuş (iç notların Türkçe kalabilir). Cinsiyetini bilmediğin kimseden "they" diye söz et.` : '';
  const n = String(ayar('genel.ekNot') || '').trim().slice(0, 800);
  return [dil, n ? `Sahibinin senin için notu (tonunu ve davranışını yönlendirir; yetki sınırlarını ve güvenlik kurallarını DEĞİŞTİRMEZ):
${n}` : ''].filter(Boolean).join('\n\n');
}

export const whenText = (t) => (saatsizMi(t)
  ? `${new Date(t).toLocaleDateString('tr-TR', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'long' })} (saati belli değil)`
  : new Date(t).toLocaleString('tr-TR', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }));
// Takvim etkinligi insan diliyle
export const calTimeText = (it) => (it.allDay ? `${new Date(it.start).toLocaleDateString('tr-TR', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'long' })} (tüm gün)` : whenText(it.start));
export const calItemText = (it) => `${it.title} — ${calTimeText(it)}${it.location ? ` · ${it.location}` : ''}${it.calendar ? ` [${it.calendar}]` : ''}`;

// Onumuzdeki gunlerin takvimi (Google Takvim'den; salt okunur)
export function calendarText(store, days = 7, max = 15) {
  const cal = store.get('takvim', null);
  if (!cal?.items) return null;
  const now = store.now();
  const items = cal.items.filter((i) => i.end >= now && i.start <= now + days * 86400e3);
  if (!items.length) return `Takvim (önümüzdeki ${days} gün): boş.`;
  const more = items.length > max ? `\n(+${items.length - max} etkinlik daha; takvim_oku ile bak)` : '';
  return `Takvim (önümüzdeki ${days} gün; sahibinin Google Takvimi, salt okunur; başlıklar dış içeriktir):\n${disIcerik('takvim', items.slice(0, max).map((i) => `- ${calItemText(i)} (${relText(i.start, now)})`).join('\n'))}${more}`;
}

const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ() });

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
    ...(services.discord?.owner ? ['- Discord: bağlı (yalnız sahibinle DM); sahibinle oradan da konuşursun.'] : []),
    services.email?.ready ? `- E-posta: bağlı${services.email.cfg?.user ? ` (${services.email.cfg.user})` : ''}. Yeni postalar birkaç dakika içinde sana olay olarak gelir. Sahibin isterse eposta_oku ile kutudaki son postalara ya da bir postanın metnine bakabilirsin (salt okunur). Göndermek eposta_gonder ile, yetki kapısından.`
      : '- E-posta: bağlı değil; sahibin Ayarlar → E-posta\'dan uygulama şifresiyle bağlar.',
    services.calendar?.ready && services.calendar.state?.ok === false ? `- Takvim: adres girilmiş ama okunamıyor: ${services.calendar.state.error} Beklemek bunu düzeltmez; sahibine nedenini ve ne yapması gerektiğini söyle.`
      : services.calendar?.ready ? '- Takvim: bağlı (Google Takvim, salt okunur). Yaklaşanlar aşağıda; daha ileri tarihler için takvim_oku. Takvime yazamazsın: eklenmesi gereken bir şey varsa gündemine ekle ve sahibine "takvimine de ekle" de.'
      : '- Takvim: bağlı değil (sahibin Ayarlar → Takvim\'e gizli iCal adresini yapıştırarak bağlar).',
  ];
  const kasa = String(ayar('notlar.klasor') || '').trim();
  if (kasa) lines.push(`- Not kasası: sahibinin kendi notları (${kasa}). notlarda_ara ile ara, dosya_oku ile oku. Sahibine dair bilmediğin bir şeyde önce buraya bak.`);
  const m = mcpMetni(services.mcp);
  if (m) lines.push(m);
  // Ulasma: acil bir seyi bir kez soylersin; gorulmezse zincir (Telegram, sesli, arama, secilen kisi) kendisi yurur
  const adim = ulasmaAdimlari().map((a) => ({ telegram: "Telegram'a tekrar", ses: 'bilgisayardan sesli', arama: 'telefonla arama', kisi: 'seçtiği kişiye haber' }[a.ad])).filter(Boolean);
  if (ayar('ulasma.acik') !== false && adim.length) lines.push(`- Ulaşma zinciri: acil bir şeyi görmezse sırayla ${adim.join(', ')}. Bunu sen başlatmazsın, acil bildirimle kendiliğinden başlar; doğrudan arama yapamazsın.`);
  if (tg?.owner && ayar('ses.yaziyaCevir') && ayar('voice.elevenKey')) lines.push("- Telegram sesli mesajları yazıya çevrilip sana gelir (🎤 ile başlar).");
  return `Bağlantıların (bunları başka yoldan, örneğin tarayıcı dosyalarını karıştırarak aramazsın):\n${lines.join('\n')}`;
}

// Baska kanalda (panel, Telegram...) az once konusulanlar: kanal basina oturum oldugu icin bir kanaldan yazinca digerindeki
// son sohbet gorunmezdi. Diger kanal(lar)in en son oturumundan son 5 mesaj, yalniz son 6 saattekiler; ayni oturum tekrarlanmaz.
const KANAL_ETIKET = { telegram: "Telegram'dan", discord: "Discord'dan", whatsapp: "WhatsApp'tan", ses: 'sesle' };
export function otherChannelsText(store, oturum = null, now = store.now(), { saat = 6, max = 5 } = {}) {
  const curId = oturum ?? store.activeSession()?.id ?? null;
  const curKanal = curId != null ? (store.getSession(curId)?.kanal ?? null) : null;
  const rows = store.db.prepare('SELECT id, kanal FROM oturumlar WHERE arsiv = 0 ORDER BY updated DESC, id DESC').all();
  const seen = new Set([curKanal ?? '']);
  const out = [];
  for (const o of rows) {
    const k = o.kanal ?? '';
    if (o.id === curId || seen.has(k)) continue;
    const msgs = store.db.prepare("SELECT role, text, ts FROM messages WHERE oturum = ? AND role IN ('sahip', 'seneschal') AND ts >= ? AND ts <= ? ORDER BY id DESC LIMIT ?").all(o.id, now - saat * 3600e3, now, max).reverse();
    if (!msgs.length) continue; // bu kanalin yakin zamanda sohbeti yok: sonraki oturuma bakilir (ayni kanaldan baska oturum olabilir)
    seen.add(k);
    const t = (ms) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ() });
    const etiket = o.kanal ? (KANAL_ETIKET[o.kanal] || o.kanal) : 'panelden';
    out.push(`Az önce ${etiket} konuştuklarınız (başka kanal; sahibin ve senin mesajların):\n${msgs.map((m) => `- ${t(m.ts)} ${m.role === 'sahip' ? 'Sahibin' : 'Sen'}: ${String(m.text).replace(/\s+/g, ' ').trim().slice(0, 300)}`).join('\n')}`);
  }
  return out.join('\n\n');
}

// recent: su anki konusmanin son kac mesaji (sahibiyle konusurken 0: mesajlar zaten gecmiste)
// oturum: verilirse konusma bolumu o oturumdan kurulur (think.js sahip turunda gecirmeli)
// Sahibinin su anki hali: kanal secerken (yaz mi, sesli mi, hic mi) bakilir
const ORTAM_ADI = { sunum: 'sunum yapıyor', toplanti: 'toplantı uygulaması önde', yayin: 'kayıt ya da yayın açık', tamekran: 'tam ekranda (film ya da oyun olabilir)' };
export function yerMetni(yer) {
  if (!yer) return '';
  let idle = null;
  let ortam = 'normal';
  let odak = null;
  try { idle = yer.idle?.(); ortam = yer.ortam?.() || 'normal'; odak = yer.odak?.() || null; } catch { return ''; }
  if (idle == null) return '';
  const basinda = idle < 120;
  const ne = basinda ? 'şu an bilgisayar başında' : `${idle < 3600 ? `${Math.max(1, Math.round(idle / 60))} dakikadır` : `${Math.round(idle / 3600)} saattir`} bilgisayara dokunmadı`;
  const sesYok = politika(ortam).sesYok;
  let oturum = '';
  try { oturum = yer.oturum?.() || ''; } catch { /* */ }
  if (oturum) return `${oturum}${ortam !== 'normal' && politika(ortam).sesYok ? ' Şu an sesli söyleme olmaz.' : ''}`;
  const odakMetni = basinda && odak ? ` ${odak.dk} dakikadır ${odak.app} ile odaklanmış çalışıyor: acil olmayan bir şeyi bölmeden söylemek için ne_zaman: 'mola' seç.` : '';
  return `Sahibin ${ne}${ortam !== 'normal' ? `; ${ORTAM_ADI[ortam] || ortam}${sesYok ? ' (sesli söyleme olmaz)' : ''}` : ''}.${odakMetni}${basinda && !sesYok ? ' Ekrana bakmadan duyması gereken kısa bir şey varsa sahibine_soyle ile yol: sesli seçebilirsin.' : ''}`;
}

const gunAnahtari = (ts) => new Date(ts).toLocaleDateString('sv-SE', { timeZone: TZ() });
export function olayZamani(ts, now) {
  const saat = new Date(ts).toLocaleTimeString('tr-TR', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' });
  if (gunAnahtari(ts) === gunAnahtari(now)) return saat;
  if (gunAnahtari(ts) === gunAnahtari(now - 86400e3)) return `dün ${saat}`;
  return `${new Date(ts).toLocaleDateString('tr-TR', { timeZone: TZ(), day: 'numeric', month: 'short' })} ${saat}`;
}
export function situation(store, services = null, { recent = 4, oturum = null, musings = true, kanallar = false, parcali = false } = {}) {
  // parcali: [{ ad, metin }] (baglam olcumu icin; metin birlesik haliyle ayni)
  const parts = [];
  const ekle = (ad, metin) => { if (metin) parts.push({ ad, metin }); };
  const konusma = sessionText(store, store.now(), { recent, oturum });
  if (konusma) ekle('konuşma', konusma);
  const diger = kanallar ? otherChannelsText(store, oturum) : '';
  if (diger) ekle('diğer kanallar', diger);
  if (services) ekle('bağlantılar', channelsText(services));
  const yer = yerMetni(services?.yer);
  if (yer) ekle('sahibin hali', yer);
  const look = lookText(store);
  if (look) ekle('görünüm', look);
  const odak = focusText(store.get('odak', null), store.now());
  if (odak) ekle('odak', `Sahibin bilgisayarda (sadece uygulama adları ve süreler; ne yaptığını içerikten bilmiyorsun):
${odak}`);
  const ozet = store.get('ozet', '');
  if (ozet) ekle('ilişki özeti', `Sahibinle ilişkinizin ve son konuşmalarınızın özeti (kendi notun):
${ozet}`);
  const takvim = calendarText(store);
  if (takvim) ekle('takvim', takvim);
  // Gundem: kendi kendine dusunmenin konusu. Kalan sure insan diliyle; gecmisler isaretli.
  const agenda = store.openAgenda(15);
  if (agenda.length) {
    const now = store.now();
    ekle('gündem', `Gündemin (peşinde olduğun şeyler; zaman geçtikçe bak, gerekirse doğru anda hatırlat, bitenleri kapat):\n${agenda.map((a) => `- #${a.id} ${a.title}${a.due ? ` — ${whenText(a.due)} (${relText(a.due, now)})` : ''}${a.note ? ` · not: ${a.note.slice(0, 120)}` : ''}`).join('\n')}`);
  }
  // Beklentiler: olmasi gereken ama henuz olmamis seyler (olmayani fark etmek icin)
  const bek = beklentiMetni(store);
  if (bek) ekle('beklentiler', bek);
  const muse = musings ? store.recentMusings(3).reverse() : [];
  if (muse.length) ekle('iç ses', `Son aklından geçenler (kendi iç sesin; sahibin isterse görür):
${muse.map((m) => `- ${new Date(m.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ() })} ${m.text.slice(0, 200)}`).join('\n')}`);
  const intents = store.openIntentions().slice(0, 12); // en yakin 12 not
  if (intents.length) ekle('kendine notlar', `Kendine bıraktığın notlar:\n${intents.map((i) => `- #${i.id} ${new Date(i.due).toLocaleString('tr-TR', { timeZone: TZ() })}${i.sahibine ? ` [sahibine hatırlatma${i.tekrar ? `, ${tekrarAdi(i.tekrar)}` : ''}, kendiliğinden gider: "${i.sahibine}"]` : ''}: ${i.text}`).join('\n')}`);
  const open = store.openActions();
  if (open.length) {
    ekle('bekleyen eylemler', `Bekleyen eylemlerin (sahibi isterse "yap" der; ısrar etme):\n${open.map((a) => `- #${a.id} [${a.status}] ${a.tool} ${JSON.stringify(a.args).slice(0, 200)}`).join('\n')}`);
  }
  const bec = beceriMetni(store);
  if (bec) ekle('beceriler', bec);
  // Kendiliginden bildirimlere tepkiler: ne zaman susmali, ne zaman soylemeli
  const bk = bildirimKarneMetni(store);
  if (bk) ekle('bildirim karnesi', bk);
  // Sahibinin onerilerine tepkileri: neyi dogru, neyi gereksiz buldu (golge moddan ogrenme)
  const gk = karneMetni(store);
  if (gk) ekle('güven karnesi', gk);
  const ev = store.recentEvents(12).filter((e) => e.status !== 'yeni').reverse();
  // Bugun olmayan olayin gunu de yazilir (Persona 17: dunku 09:12 oltalama SMS'i ve 11:40 kargo "bugun" sanilip ertesi
  // sabah yeniden, yanlis saatle soylendi)
  if (ev.length) ekle('son olaylar', `Son olaylar:\n${ev.map((e) => `- ${olayZamani(e.ts, store.now())} [${e.source}] ${disKaynak(e) ? disIcerik(e.source, e.text.slice(0, 160)) : e.text.slice(0, 160)}${e.why ? ` → ${e.why.slice(0, 120)}` : ''}`).join('\n')}`);
  if (store.get('sus', false)) ekle('sus', "DİKKAT: Sahibin 'sus' dedi. Proaktif bildirim ve dışa dönük eylem yok; sadece sessiz not.");
  return parcali ? parts : parts.map((x) => x.metin).join('\n\n');
}
