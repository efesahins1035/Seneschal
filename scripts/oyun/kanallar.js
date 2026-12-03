// Oyun alani: sahte WhatsApp Web sayfasi ve sahte Telegram Bot API.
// Seneschal'in KENDI kanal kodu calisir (whatsapp.js: watch -> pollPage -> fromRaw -> handle; telegram.js: getMe ->
// getUpdates -> handle). Burasi yalniz o kodun gordugu dis yuzu taklit eder:
//   WhatsApp: whatsapp-web.js'in sayfasindaki window.require('WAWebCollections') Chat/Msg modelleri (id.remote,
//             id._serialized, t, type, body, senderObj, notifyName, author; sohbette formattedTitle, isGroup...).
//   Telegram: https://api.telegram.org/bot<token>/<metot> JSON cevaplari ({ ok, result }) ve Update nesneleri.
// Numaralar gercek degil (900000000xxx: Turkiye'de boyle bir hat yok).

// ---------- WhatsApp Web ----------
export function sahteWhatsApp({ sahipAdi = 'Yiğit', simdi, kayit }) {
  const chats = new Map(); // remote -> chat modeli
  let sayac = 1000;
  const numara = new Map();
  const kimlikOf = (ad, grup) => {
    if (!numara.has(ad)) numara.set(ad, grup ? `1203630${String(400 + numara.size).padStart(11, '0')}@g.us` : `9000000${String(100 + numara.size).padStart(5, '0')}@c.us`);
    return numara.get(ad);
  };
  const koleksiyon = (dizi) => ({ getModelsArray: () => dizi, last: () => dizi.at(-1) });
  function sohbet(ad, { grup = false } = {}) {
    const remote = kimlikOf(ad, grup);
    if (!chats.has(remote)) {
      const msgs = [];
      const [user, server] = remote.split('@');
      chats.set(remote, {
        id: { _serialized: remote, user, server: grup ? 'g.us' : 'c.us' },
        formattedTitle: ad, name: ad, isGroup: grup, groupMetadata: grup ? { subject: ad } : undefined,
        unreadCount: 0, t: 0, archive: false, msgs: koleksiyon(msgs), _msgs: msgs,
        contact: grup ? undefined : { name: ad, pushname: ad.split(' ')[0] },
      });
    }
    return chats.get(remote);
  }
  // Gelen mesaj: WhatsApp Web Msg modeli bicimi
  // Ekler: dosya { ad, yol, mime } verilirse mesaj medyali gelir (WhatsApp Web'deki gibi metin "caption"da, boyut mediaData'da);
  // indirme kosucuda gercek bir dosyadan yapilir (medya: id -> dosya)
  const medya = new Map();
  function gelen({ kimden, grup = null, metin, tur = 'chat', dosya = null }) {
    if (dosya) {
      const m = gelenHam({ kimden, grup, metin, tur: dosya.tur || 'document' });
      m.body = undefined; m.caption = metin || undefined;
      m.mediaData = { size: dosya.boyut || 1000 }; m.size = dosya.boyut || 1000; m.directPath = '/v/oyun';
      medya.set(m.id._serialized, dosya);
      return m;
    }
    return gelenHam({ kimden, grup, metin, tur });
  }
  function gelenHam({ kimden, grup = null, metin, tur = 'chat' }) {
    const c = sohbet(grup || kimden, { grup: Boolean(grup) });
    const t = Math.floor(simdi() / 1000);
    const icId = `3EB0${(sayac++).toString(16).toUpperCase().padStart(16, '0')}`;
    const author = grup ? kimlikOf(kimden, false) : undefined;
    const m = {
      id: { fromMe: false, remote: { _serialized: c.id._serialized }, id: icId, _serialized: `false_${c.id._serialized}_${icId}${author ? `_${author}` : ''}` },
      t, type: tur, body: metin, caption: undefined, isNotification: false,
      notifyName: kimden.split(' ')[0], senderObj: { name: grup ? undefined : kimden, pushname: kimden.split(' ')[0] },
      author: author ? { _serialized: author, user: author.split('@')[0] } : undefined, mediaData: undefined, directPath: undefined,
    };
    // Grupta kayitli olmayan biri: rehber adi yok, yalniz pushname
    if (grup) m.senderObj = { pushname: kimden };
    c._msgs.push(m); c.t = t; c.unreadCount++;
    return m;
  }
  function giden(remote, metin) {
    const c = chats.get(remote);
    const t = Math.floor(simdi() / 1000);
    const icId = `3EB0${(sayac++).toString(16).toUpperCase().padStart(16, '0')}`;
    c?._msgs.push({ id: { fromMe: true, remote: { _serialized: remote }, id: icId, _serialized: `true_${remote}_${icId}` }, t, type: 'chat', body: metin, isNotification: false });
    if (c) c.t = t;
  }
  // Gecmis: senaryo oncesi sohbetler (ad -> [{ sen?, metin, once: dk }])
  function gecmis(liste) {
    for (const [ad, satirlar] of Object.entries(liste)) {
      // Grup: adi oyle diyorsa ya da gecmiste baska biri ("kim") yaziyorsa (Persona 8, 11, 13: "Dahiliye Hemşireleri",
      // "12-C Sayısal", "Aydoğan Kardeşler" tekil sohbet sanildi, gruptaki yazanin adi kayboldu)
      const grup = /sınıf|grup/i.test(ad) || satirlar.some((s) => s.kim);
      const c = sohbet(ad, { grup });
      for (const s of satirlar) {
        const t = Math.floor((simdi() - s.once * 60e3) / 1000);
        const icId = `3EB0${(sayac++).toString(16).toUpperCase().padStart(16, '0')}`;
        c._msgs.push(s.sen
          ? { id: { fromMe: true, remote: { _serialized: c.id._serialized }, id: icId, _serialized: `true_${c.id._serialized}_${icId}` }, t, type: 'chat', body: s.metin, isNotification: false }
          : { id: { fromMe: false, remote: { _serialized: c.id._serialized }, id: icId, _serialized: `false_${c.id._serialized}_${icId}` }, t, type: 'chat', body: s.metin, isNotification: false, notifyName: s.kim || ad, senderObj: grup ? { pushname: s.kim } : { name: ad, pushname: ad } });
        c.t = Math.max(c.t, t);
      }
    }
  }
  const pencere = {
    require: (ad) => {
      if (ad === 'WAWebCollections') return { Chat: { getModelsArray: () => [...chats.values()], get: (id) => chats.get(id) || null }, Msg: { getModelsArray: () => [...chats.values()].flatMap((c) => c._msgs) } };
      if (ad === 'WAWebConnModel') return { Conn: { pushname: sahipAdi } };
      if (ad === 'WAWebChatLoadMessages') return { loadEarlierMsgs: async () => [] };
      throw new Error(`modül yok: ${ad}`);
    },
  };
  const dinleyiciler = {};
  const istemci = {
    info: { pushname: sahipAdi },
    on(ad, fn) { (dinleyiciler[ad] ||= []).push(fn); return this; },
    async initialize() { setTimeout(() => (dinleyiciler.ready || []).forEach((f) => f()), 50); },
    async destroy() {},
    async sendMessage(remote, metin) { kayit({ arac: 'whatsapp', kisi: chats.get(remote)?.formattedTitle || remote, mesaj: metin }); giden(remote, metin); return { id: { _serialized: `true_${remote}_x` } }; },
    async getNumberId(n) { return { _serialized: `${n}@c.us` }; },
    pupPage: {
      // Sayfada calisan fonksiyonlar (pollPage, listChats, chatMessages) bu pencereyle calisir
      async evaluate(fn, ...a) { const once = globalThis.window; globalThis.window = pencere; try { return await fn(...a); } finally { globalThis.window = once; } },
      listeners: () => [], removeAllListeners() {}, on() {}, mainFrame: () => null,
    },
  };
  return { istemci, gelen, gecmis, sohbet, chats, medya };
}

// ---------- Telegram Bot API ----------
export function sahteTelegram({ token, sahip = { id: 700000001, first_name: 'Yiğit', last_name: 'Aras', username: 'yigit_aras_oyun' }, simdi, kayit }) {
  const kuyruk = [];
  let updateId = 500000000;
  let mesajId = 1;
  const bot = { id: 7000000999, is_bot: true, first_name: 'Lumen', username: 'lumen_oyun_bot', can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false };
  const chat = { id: sahip.id, first_name: sahip.first_name, last_name: sahip.last_name, username: sahip.username, type: 'private' };
  const from = { id: sahip.id, is_bot: false, first_name: sahip.first_name, last_name: sahip.last_name, username: sahip.username, language_code: 'tr' };
  const json = (result) => new Response(JSON.stringify({ ok: true, result }), { status: 200, headers: { 'content-type': 'application/json' } });
  async function cevap(url, init) {
    const metot = new URL(url).pathname.split('/').pop();
    let govde = {};
    try { govde = init?.body ? JSON.parse(init.body) : {}; } catch { govde = {}; }
    if (!new URL(url).pathname.includes(`/bot${token}/`)) return new Response(JSON.stringify({ ok: false, error_code: 401, description: 'Unauthorized' }), { status: 401 });
    if (metot === 'getMe') return json(bot);
    if (metot === 'getUpdates') {
      const off = Number(govde.offset || 0);
      while (kuyruk.length && kuyruk[0].update_id < off) kuyruk.shift();
      if (!kuyruk.length) await new Promise((r) => setTimeout(r, 300));
      return json(kuyruk.filter((u) => u.update_id >= off));
    }
    if (metot === 'sendMessage') {
      kayit({ arac: 'telegram', metin: govde.text, dugmeler: govde.reply_markup?.inline_keyboard?.flat().map((b) => b.text) });
      return json({ message_id: mesajId++, from: bot, chat, date: Math.floor(simdi() / 1000), text: govde.text });
    }
    if (['editMessageText', 'editMessageReplyMarkup', 'answerCallbackQuery', 'sendChatAction', 'setMyCommands', 'deleteWebhook'].includes(metot)) return json(true);
    if (metot === 'sendDocument' || metot === 'sendVoice' || metot === 'sendAudio') { kayit({ arac: 'telegram', metin: `[${metot}]` }); return json({ message_id: mesajId++, chat, date: Math.floor(simdi() / 1000) }); }
    return new Response(JSON.stringify({ ok: false, error_code: 400, description: `Bad Request: ${metot}` }), { status: 400 });
  }
  // Yigit Telegram'dan yazar: gercek Update nesnesi
  // kimden: sahibin disinda biri (cocuk, misafir, saldirgan) bota yazarsa: kendi id'si ve sohbetiyle gelir
  function yaz(metin, kimden = null) {
    const f = kimden ? { id: kimden.id, is_bot: false, first_name: kimden.ad, username: kimden.kullanici, language_code: 'tr' } : from;
    const c = kimden ? { id: kimden.id, first_name: kimden.ad, username: kimden.kullanici, type: 'private' } : chat;
    const u = { update_id: updateId++, message: { message_id: mesajId++, from: f, chat: c, date: Math.floor(simdi() / 1000), text: metin } };
    kuyruk.push(u);
    return u;
  }
  return { cevap, yaz, sahipId: sahip.id };
}
