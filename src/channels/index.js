// sahibine ulasma: tek bir "soyle" fonksiyonu, kanal secimi aciliyete gore.
//   cevap  -> sahibinin yazdigi kanala (web/telegram)
//   sessiz -> sadece akisa not
//   normal -> akis + Windows bildirimi + Telegram
//   acil   -> akis + sesli bildirim + Telegram; gorulmezse kademeli ulasma (channels/ulasma.js)
import { D } from '../core/dil.js';
import { toast, speakAloud } from '../hands/system.js';
import { hasVoiceTags, stripVoiceTags } from './voice-tags.js';
import { identity } from '../core/identity.js';
import { ayar } from '../core/ayar.js';
import { olc } from '../core/olcum.js';
import { politika, gizliBildirim } from '../senses/gorunmezlik.js';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Kod bloklu (```) izin metni Telegram'da <pre> olarak gider; digerleri duz metin
function tgHtml(t) {
  if (!/```[\s\S]*?```/.test(t)) return null;
  return t.split(/```\n?([\s\S]*?)\n?```/).map((p, i) => (i % 2 ? `<pre>${esc(p)}</pre>` : esc(p))).join('');
}

// Sesli cevap bir soruyla mi bitiyor (sonda emoji, tirnak, parantez olabilir)
export function sesliSoru(text) {
  return /\?[\s"'”’)\]\p{Extended_Pictographic}️]*$/u.test(String(text || '').trim());
}

// sesliUygun(): kendiliginden sesli soylemek icin { ok, neden } (sahibi basinda mi, sessiz saat mi); app.js verir
export function createSay({ store: initial, ref = null, bus, telegram = null, discord = null, notify = toast, speak = speakAloud, speakUrgent = () => false, ulasma = null, ortam = () => 'normal', sesliCevap = null, sesliUygun = () => ({ ok: false, neden: 'bilinmiyor' }) }) {
  // ref verilirse depo her cagrida ondan okunur (sifirlamadan sonra yeni depo)
  return async function say(raw, { urgency = 'normal', channel = null, kind = 'mesaj', actionId = null, widgets = [], oturum = null, zorunlu = false, olay = null, sesli = false, olcum = null, yol = 'yaz', sessizOku = false } = {}) {
    const store = ref?.store || initial;
    // Ses etiketleri yalniz sesi etkiler: ekranda, kayitta, Telegram'da ve bildirimde gorunmez
    const ses = hasVoiceTags(raw) ? String(raw) : null;
    const text = ses ? stripVoiceTags(raw) : raw;
    // Sessiz bir izin sorusu ya da golge rapor yine de kendi kanalinda kalir: arayuz dugmeleri ona gore cizer
    const ch = urgency === 'cevap' ? (channel || 'web') : urgency === 'sessiz' && !['rapor', 'onay'].includes(kind) ? 'sessiz' : kind;
    const msg = store.addMessage({ role: 'seneschal', text, channel: ch, urgency, oturum });
    // Kart (takvim...) mesaja baglanir; arayuz veriyi canli ceker, model listeyi yazmaz
    if (ses) store.setMessageMeta(msg.id, { ses });
    // Metinde "#N" yok: arayuz Evet/Hayir/Yap dugmesini bu alandan cizer
    if (actionId != null && ['onay', 'rapor'].includes(kind)) store.setMessageMeta(msg.id, { actionId });
    if (widgets?.length) store.setMessageMeta(msg.id, { widgets: widgets.slice(0, 3) });
    if (olay) store.setMessageMeta(msg.id, { olay });
    // Sahibin bilgisayarda sesli sorusuna cevap: hoparlorden okunur (arayuz ayrica okumaz)
    // sessizOku: durum mesajlari (ornegin 'modele ulasamiyorum') hicbir yoldan sesli okunmaz
    const hoparlor = urgency === 'cevap' && sesli && !sessizOku && !['telegram', 'discord'].includes(channel);
    // Kendiliginden sesli soyleme (zihin yol: 'sesli' secti): yalniz sahibi basindayken ve ortam uygunken
    let sesliYol = null;
    if (yol === 'sesli' && ['normal', 'acil'].includes(urgency) && kind === 'mesaj') {
      let u = { ok: false, neden: 'bilinmiyor' };
      try { u = sesliUygun() || u; } catch { /* olculemedi */ }
      let pol = { sesYok: false };
      try { pol = politika(ortam?.() || 'normal'); } catch { /* normal */ }
      if (pol.sesYok) u = { ok: false, neden: 'ekranı başkaları görebilir ya da toplantıdasın' };
      // Siklik siniri (4.1/7): kendiliginden sesli soyleme saatte en fazla ses.saatteSesli (acil haric); fazlasi yazili
      if (u.ok && urgency !== 'acil') {
        const sinir = Number(ayar('ses.saatteSesli') ?? 4);
        const son = store.db.prepare("SELECT COUNT(*) n FROM messages WHERE role = 'seneschal' AND ts >= ? AND meta LIKE '%\"yol\":\"sesli\"%'").get(store.now() - 3600e3).n;
        if (son >= sinir) u = { ok: false, neden: sinir ? `bu saat ${son} kez sesli söyledin (sınır ${sinir})` : 'sesli söyleme kapalı' };
      }
      sesliYol = u;
    }
    if (sesliYol?.ok) store.setMessageMeta(msg.id, { yol: 'sesli' });
    if (hoparlor) store.setMessageMeta(msg.id, { sesli: true });
    // Kademeli ulasma: kendiliginden acil mesaj gorulmezse sirayla bir sonraki yol (channels/ulasma.js)
    let zincir = null;
    if (urgency === 'acil' && ulasma) { try { zincir = ulasma().baslat({ mesajId: msg.id, metin: text, zorunlu }); } catch { zincir = null; } }
    if (zincir) store.setMessageMeta(msg.id, { ulasma: zincir });
    bus.ui({ type: 'message', role: 'seneschal', text, channel: ch, urgency, actionId, id: msg.id, ...(ses ? { ses } : {}), ...(hoparlor ? { sesli: true } : {}) });
    // Izin sorusu Evet/Hayir, golge rapor Yap dugmesiyle gider (yazili cevap da calisir)
    const buttons = actionId == null ? null : kind === 'onay'
      ? [[{ text: D('Evet', 'Yes'), callback_data: `k:evet:${actionId}` }, { text: D('Hayır', 'No'), callback_data: `k:hayir:${actionId}` }]]
      : kind === 'rapor' ? [[{ text: D('Yap', 'Do it'), callback_data: `k:yap:${actionId}` }]] : null;
    // Kendiliginden bildirim: tek tikla tepki (ise yaradi / gereksiz); acilde ayrica "Gordum"
    const tepkiSatiri = kind === 'mesaj' && ['normal', 'acil'].includes(urgency) ? [{ text: D('👍 İşe yaradı', '👍 Useful'), callback_data: `b:iyi:${msg.id}` }, { text: D('Gereksiz', 'Unnecessary'), callback_data: `b:gereksiz:${msg.id}` }] : null;
    const gordum = zincir ? [[{ text: D('Gördüm', 'Seen'), callback_data: `u:gordum:${zincir}` }], ...(tepkiSatiri ? [tepkiSatiri] : [])] : null;
    const tgSend = (t) => {
      const html = ['onay', 'rapor'].includes(kind) && t === text ? tgHtml(t) : null;
      if (html) return telegram.send(html, { ...(buttons ? { buttons } : {}), html: true, duz: t });
      return buttons ? telegram.send(t, { buttons }) : telegram.send(t);
    };
    // Discord'da dugme yok: izin sorusu ve golge rapora yazili onay yolu eklenir (mind CMD.karar)
    const dcMetin = (t) => (actionId != null && kind === 'onay' ? `${t}\n\n${D(`(Onay: "evet #${actionId}" ya da "hayır #${actionId}")`, `(Reply "yes #${actionId}" or "no #${actionId}")`)}` : actionId != null && kind === 'rapor' ? `${t}\n\n${D(`(Yapmamı istersen: "yap #${actionId}")`, `(To have me do it: "do #${actionId}")`)}` : t);
    const tasks = [];
    if (urgency === 'cevap') {
      // Sahibi Telegram'a sesli yazdiysa cevap da sesli: ses balonu + altinda metin. Olmazsa duz metin.
      if (channel === 'telegram' && telegram) {
        const uret = sesliCevap?.() || null; // ayar her seferinde okunur
        const sesli = !sessizOku && uret && telegram.sesliCevapMi?.() ? uret : null;
        tasks.push(sesli
          ? sesli(ses || text).then((buf) => (text.length <= 1024 ? telegram.sendVoice(buf, { caption: text }) : telegram.sendVoice(buf).then(() => tgSend(text)))).catch(() => tgSend(text))
          : tgSend(text));
      }
      // Discord'dan yazdiysa cevap da Discord'a (duz metin; onay icin "yap #N" yazilir)
      if (channel === 'discord' && discord) tasks.push(discord.send(dcMetin(text)));
      // Telefondaki son kanal: kendiliginden bildirim ikisine birden gitmez (Persona 17: her bildirim telefona iki kez dustu)
      if (channel === 'telegram' || channel === 'discord') store.set('telefon_kanali', channel);
      // Gorunmezlik: sunum/toplanti/yayinda yuksek sesle konusmaz (cevap ekranda durur)
      if (hoparlor) {
        let sesYok = false;
        try { sesYok = politika(ortam?.() || 'normal').sesYok; } catch { /* olculemedi: normal */ }
        // beklenmez: konusma surerken siradaki mesaj cevaplanabilsin. Soruyla bittiyse okuma bitince pet cevabi dinler
        // (sohbet surer, tusa yeniden basmak gerekmez); ses.sohbetDevam kapatir.
        const soru = sesliSoru(text) && ayar('ses.sohbetDevam') !== false;
        if (olcum?.yaziBitti) olc('ses.dusunme', Date.now() - olcum.yaziBitti);
        if (!sesYok) Promise.resolve().then(() => speak(ses || text, { olcum })).then((caldi) => { if (soru && caldi === true) bus.ui({ type: 'dinle-devam', id: msg.id }); }).catch(() => {});
      }
    } else if (sesliYol?.ok && urgency === 'normal') {
      // Basindaki sahibine sesli: bildirim ve Telegram yok (yaninda biri soyler gibi); yazili hali panelde
      Promise.resolve().then(() => speak(ses || text)).catch(() => {});
    } else if (urgency !== 'sessiz') {
      // Gorunmezlik: ekrani baskalari gorebilirken (sunum, paylasim, yayin, tam ekran) bildirimde icerik olmaz,
      // yuksek sesle konusulmaz; tam icerik Telegram'a (sahibin telefonu) gider. Tehlike alarmi (zorunlu) haric.
      let pol = { icerikGizle: false, sesYok: false };
      try { pol = zorunlu ? pol : politika(ortam?.() || 'normal'); } catch { /* olculemedi: normal */ }
      // Windows bildirimi ayari yalniz normal mesajlari susturur; acil her zaman bildirir
      if (urgency === 'acil' || zorunlu || ayar('bildirim.windows')) {
        tasks.push(pol.icerikGizle
          ? notify(identity(store).ad || 'Seneschal', gizliBildirim(urgency), { loud: false })
          : notify(identity(store).ad || 'Seneschal', text, { loud: urgency === 'acil' }));
      }
      // Telegram: bildirim.telegram en dusuk onemi belirler ('cevap' etkilenmez); zorunlu (tehlike alarmi) hicbir filtreye takilmaz
      // Tehlike alarmi metni zaten 🚨 ile baslar: telefona iki kez dusmesin (Persona 17)
      const alarmli = (t) => (t.startsWith('🚨') ? t : `🚨 ${t}`);
      const tg = ayar('bildirim.telegram');
      const dc = ayar('bildirim.discord');
      const dcUygun = Boolean(discord?.bagli?.()) && (zorunlu || dc === 'normal' || (dc === 'acil' && urgency === 'acil'));
      let tgOk = zorunlu || tg === 'normal' || (tg === 'acil' && urgency === 'acil');
      let dcOk = Boolean(discord) && (zorunlu || dc === 'normal' || (dc === 'acil' && urgency === 'acil'));
      // Ikisi de uygunsa acil olmayan bildirim yalniz sahibinin telefonda son yazdigi kanala gider (varsayilan Telegram);
      // acil ve tehlike alarmi ikisine de
      if (tgOk && dcUygun && telegram?.bagli?.() && urgency !== 'acil' && !zorunlu) {
        if (store.get('telefon_kanali', 'telegram') === 'discord') tgOk = false; else dcOk = false;
      }
      if (telegram && tgOk) {
        if (gordum) tasks.push(telegram.send(alarmli(text), { buttons: gordum }));
        else if (sesliYol && !sesliYol.ok && urgency === 'normal' && sesliCevap?.()) {
          // Sesli soylemek istedi ama sahibi masada degil: telefonuna sesli mesaj (metni altinda, tepki dugmeleriyle)
          const uret = sesliCevap();
          const dugme = tepkiSatiri ? [tepkiSatiri] : null;
          tasks.push(uret(ses || text).then((buf) => telegram.sendVoice(buf, { caption: text, buttons: dugme }).then(() => store.setMessageMeta(msg.id, { yol: 'telegram-sesli' })))
            .catch(() => telegram.send(text, dugme ? { buttons: dugme } : {})));
        } else if (tepkiSatiri && !buttons) tasks.push(telegram.send(urgency === 'acil' ? alarmli(text) : text, { buttons: [tepkiSatiri] }));
        else tasks.push(tgSend(urgency === 'acil' ? alarmli(text) : text));
      }
      // Discord: bildirim.discord en dusuk onemi belirler (Telegram gibi); dugme yok, onay icin numara yazilir
      if (dcOk) tasks.push(discord.send(dcMetin(urgency === 'acil' ? alarmli(text) : text)));
      if (urgency === 'acil' && speakUrgent() && !pol.sesYok && !sesliYol?.ok) tasks.push(speak(ses || text));
    }
    // acil + sesli: her zamanki yollar (bildirim, Telegram, ulasma) da isler; ayrica hemen sesli
    if (sesliYol?.ok && urgency === 'acil') tasks.push(speak(ses || text).catch(() => {}));
    await Promise.allSettled(tasks);
    return { id: msg.id, yol: sesliYol?.ok ? 'sesli' : 'yaz', ...(sesliYol && !sesliYol.ok ? { neden: sesliYol.neden } : {}) };
  };
}
