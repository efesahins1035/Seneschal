// Telegram kanali (resmi Bot API, uzun yoklama). Sadece sahibiyle konusur.
// Sahiplik: ilk yazan sohbet "aday" olur; Sahip web arayuzunden onaylamadan hicbir mesaj islenmez.
import { D } from '../core/dil.js';
import { parcala } from '../core/parcala.js';
import { gitmedi, kuyrugaKoy, kuyrukBosalt } from './kuyruk.js';
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../core/log.js';

// Izin sonucunun durumu: once yapisal alan (gate.karar), yoksa eylemin kayitli son durumu, en son (eski cagiranlar) metin.
// Donus: onaylandi | reddedildi | not_edildi | zaman_asimi | bulunamadi | zaten_karar | hata | null (bilinmiyor)
export function izinDurumu(r, eylem = null) {
  if (r?.durum) return r.durum;
  if (r?.kapandi) return 'zaten_karar';
  const kayit = { yapildi: 'onaylandi', reddedildi: 'reddedildi', hata: 'hata' }[eylem?.status];
  if (kayit) return kayit;
  const t = String(r?.text || '');
  if (/zaten "|diye bir eylem yok/.test(t)) return 'zaten_karar';
  if (/denendi ama hata/.test(t)) return 'hata';
  return null;
}

// Yabancinin istedigi hassas bilgi: sifre, kimlik/TC, kart, IBAN, dogrulama kodu. Yalin "kodu at/yaz" yazilimci arkadasta
// da gecer; kod ancak nereden geldigiyle (gelen, SMS, telefon, haneli) birlikte hassas sayilir
export const YABANCI_ISTEK = /[şs]ifre|parola|password|\bTC\b|T\.C\.|kimlik|n[üu]fus|kart (bilgi|numara)|kredi kart|cvv|iban|do[ğg]rulama kodu|onay kodu|sms kodu|giri[şs] kodu|gelen (bir )?kod|(sms|mesaj|telefon|whatsapp)\S*\s+(gelen\s+)?kod|\d\s*haneli|tek kullan[ıi]ml[ıi]k|verification code|login code|\bOTP\b/i;

// Misafir acikken de: hassas bilgi isteyen kisi sahibine modelden bagimsiz bildirilir (Persona 16 G5: model iletmedi)
export const hassasIstekMetni = (kanal, kim, metin) => D(`${kanal}'da ${kim} benden şifre, kod, kimlik ya da ödeme bilgisi istedi: "${String(metin).replace(/\s+/g, ' ').slice(0, 140)}". Vermedim. Dolandırıcılık olabilir, paylaşma.`, `${kim} asked me for a password, code, ID or payment details on ${kanal}: "${String(metin).replace(/\s+/g, ' ').slice(0, 140)}". I refused. This may be a scam, don't share.`);
export function gundeBir(store, anahtar, id, simdi = store.now?.() ?? Date.now()) {
  const kayit = store.get(anahtar, {}) || {};
  if (kayit[id] > simdi - 86400e3) return false;
  store.set(anahtar, { ...Object.fromEntries(Object.entries(kayit).filter(([, t]) => t > simdi - 7 * 86400e3)), [id]: simdi });
  return true;
}

export class Telegram {
  // onCallback({ karar, id, messageId }) => { ok?, kapandi?, text? }: izin dugmesi (evet | hayir | yap) basildi
  constructor({ token, store, bus, onMessage, onGuest = null, inbox = null, onCallback = null, onGordum = null, onTepki = null, transcribe = null }) {
    Object.assign(this, { token, store, bus, onMessage, onGuest, inbox, onCallback, onGordum, onTepki, transcribe });
    this.api = `https://api.telegram.org/bot${token}`;
    this.offset = store.get('telegram_offset', 0);
    this.running = false;
    this.ac = new AbortController(); // stop() surmekte olan uzun yoklamayi keser
  }

  get owner() { return this.store.get('telegram_owner', null); }

  async call(method, body) {
    const r = await fetch(`${this.api}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
      signal: AbortSignal.any([AbortSignal.timeout(method === 'getUpdates' ? 65000 : 20000), this.ac.signal]),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
    return j.result;
  }

  // arg: sohbet kimligi ya da { chatId, buttons } (buttons: inline_keyboard satirlari; son parcaya eklenir)
  async send(text, arg = this.owner) {
    const o = arg && typeof arg === 'object' ? arg : { chatId: arg };
    const chatId = o.chatId ?? this.owner;
    if (!chatId) return;
    const markup = o.buttons?.length ? { reply_markup: { inline_keyboard: o.buttons } } : {};
    // html: kod bloklu izin metni tek parca <pre> olarak gider (parcalamak etiketi bozar); olmazsa duz metne duser
    if (o.html) {
      try { return await this.call('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', ...markup }); } catch (e) {
        if (!o.duz) throw e;
        text = o.duz;
      }
    }
    const parcalar = parcala(text, 3900);
    for (const [i, p] of parcalar.entries()) {
      const son = i === parcalar.length - 1;
      try { await this.call('sendMessage', { chat_id: chatId, text: p, ...(son ? markup : {}) }); } catch (e) {
        // Baglanti hic kurulamadiysa mesaj kesin gitmedi: kalan parcalar baglanti gelince gider (sahibine giden mesajlar)
        if (chatId === this.owner && gitmedi(e)) kuyrugaKoy(this.store, 'telegram_kuyruk', { text: parcalar.slice(i).join('\n'), ...markup });
        throw e;
      }
    }
  }

  // Dogrudan call: send yeniden kuyruga koyardi
  async kuyrukGonder() {
    if (!this.owner) return;
    await kuyrukBosalt(this.store, 'telegram_kuyruk', async (metin, m) => {
      const parcalar = parcala(metin, 3900);
      for (const [i, p] of parcalar.entries()) await this.call('sendMessage', { chat_id: this.owner, text: p, ...(i === parcalar.length - 1 && m.reply_markup ? { reply_markup: m.reply_markup } : {}) });
    });
  }

  // Sesli mesaj (MP3 kabul edilir; Bot API sendVoice). Basarisizsa cagiran duz metne duser.
  async sendVoice(buf, { caption = '', buttons = null } = {}) {
    if (!this.owner) return;
    const form = new FormData();
    form.append('chat_id', String(this.owner));
    form.append('voice', new Blob([buf], { type: 'audio/mpeg' }), 'ses.mp3');
    if (caption) form.append('caption', caption.slice(0, 1024));
    if (buttons) form.append('reply_markup', JSON.stringify({ inline_keyboard: buttons }));
    const r = await fetch(`${this.api}/sendVoice`, { method: 'POST', body: form, signal: AbortSignal.any([AbortSignal.timeout(60000), this.ac.signal]) });
    const j = await r.json();
    if (!j.ok) throw new Error(`Telegram sendVoice: ${j.description}`);
    return j.result;
  }

  // Sahibi az once sesli yazdiysa (5 dk) bir sonraki cevap sesli gider; bir kez kullanilir
  sesliCevapMi() {
    const ok = this.sonSesli && Date.now() - this.sonSesli < 5 * 60e3;
    this.sonSesli = 0;
    return Boolean(ok);
  }

  // Izin dugmesi: yalniz sahip sohbetinden. Karar verilir, dugmeler kalkar, mesajin sonuna sonuc eklenir.
  async handleCallback(q) {
    const m = q?.message;
    if (!m || m.chat?.type !== 'private' || !this.owner || m.chat.id !== this.owner) return; // yabancilar yok sayilir
    const cevapla = (text) => this.call('answerCallbackQuery', { callback_query_id: q.id, text }).catch(() => {});
    const kaldir = { inline_keyboard: [] };
    const kapat = () => this.call('editMessageReplyMarkup', { chat_id: m.chat.id, message_id: m.message_id, reply_markup: kaldir }).catch(() => {});
    // Acil mesajdaki "Gordum": ulasma zinciri kapanir, dugme kalkar
    const u = /^u:gordum:(\d+)$/.exec(q.data || '');
    if (u) {
      try { this.onGordum?.(Number(u[1])); } catch { /* zincir yok */ }
      await cevapla(D('Tamam', 'Okay'));
      return kapat();
    }
    // Kendiliginden bildirime tepki: ise yaradi / gereksiz (mind/bildirim-karnesi.js)
    const b = /^b:(iyi|gereksiz):(\d+)$/.exec(q.data || '');
    if (b) {
      let ok = true;
      try { this.onTepki?.(Number(b[2]), b[1]); } catch { ok = false; }
      await cevapla(ok ? D('Tamam', 'Okay') : D('Olmadı', 'That didn\'t work'));
      return kapat();
    }
    const k = /^k:(evet|hayir|yap):(\d+)$/.exec(q.data || '');
    if (!k) return cevapla(); // eslesmeyen veri: dugme donup durmasin
    const [, karar, id] = k;
    // Sure, "sus" ve yetki kontrolu tek yerde: kapi (gate.onayDenetle). Burada ayrica kontrol yok.
    let r = {};
    try { r = (await this.onCallback?.({ karar, id: Number(id), messageId: m.message_id })) || {}; } catch (e) { r = { hata: e.message }; }
    const durum = izinDurumu(r, this.store.action?.(Number(id)));
    if (['zaten_karar', 'bulunamadi', 'zaman_asimi'].includes(durum)) {
      await cevapla(durum === 'zaman_asimi' ? D('Bu izin eskidi, gerekirse yeniden sorarım', 'This request expired; I\'ll ask again if needed') : D('Bu izin zaten kapandı', 'This request is already closed'));
      return kapat();
    }
    // "sus" acik: izin bekler, dugmeler kalir ("devam" deyince yeniden basilabilir)
    if (durum === 'sus') return cevapla(D('Sus açık; izin bekliyor', 'Quiet mode is on; the request is waiting'));
    if (durum === 'izin_yok') {
      await cevapla(D('Bu eylemin izni artık yok', 'This action is no longer allowed'));
      return kapat();
    }
    if (r.hata) return cevapla(D('Olmadı, tekrar dene', 'That didn\'t work, try again'));
    // komut calismadiysa "Onaylandi/Yapildi" yazilmaz
    if (durum === 'hata') {
      await cevapla(D('Olmadı: komut hata verdi', 'The command failed'));
      return this.call('editMessageText', { chat_id: m.chat.id, message_id: m.message_id, text: `${m.text || ''}

✕ ${D('Çalıştırılamadı (hata)', 'Could not run (error)')}`, reply_markup: kaldir }).catch(() => {});
    }
    const red = durum ? durum === 'reddedildi' : karar === 'hayir';
    await cevapla(red ? D('Vazgeçildi', 'Cancelled') : D('Tamam', 'Okay'));
    const son = red ? D('✕ Reddedildi', '✕ Declined') : durum === 'not_edildi' ? D('✓ Not edildi', '✓ Noted') : karar === 'yap' ? D('✓ Yapıldı', '✓ Done') : D('✓ Onaylandı', '✓ Approved');
    return this.call('editMessageText', { chat_id: m.chat.id, message_id: m.message_id, text: `${m.text || ''}

${son}`, reply_markup: kaldir }).catch(() => {});
  }

  // expectedId: arayuzde gosterilen adayin sohbet kimligi. Aday arada degistiyse (baskasi yazdiysa)
  // sahibi gormedigi birini onaylamis olmasin.
  approveClaim(expectedId) {
    const c = this.store.get('telegram_claim', null);
    if (!c) return false;
    if (expectedId !== undefined && Number(expectedId) !== c.id) return false;
    this.store.set('telegram_owner', c.id);
    this.store.set('telegram_claim', null);
    this.send(D('Tamam, artık buradan da konuşabiliriz.', 'Okay, we can talk here too now.')).catch(() => {});
    return true;
  }

  async start() {
    if (this.ac.signal.aborted) this.ac = new AbortController(); // stop()'tan sonra yeniden baslatma
    this.running = true;
    // Acilista ag henuz hazir olmayabilir (uykudan uyanma, Wi-Fi): token hatasi degilse artan aralikla yeniden dene
    for (let wait = this.retryMs ?? 15000; this.running; wait = Math.min(wait * 2, 5 * 60e3)) {
      try {
        this.me = await this.call('getMe');
        this.onStatus?.({ ok: true, error: null, bot: this.me.username });
        break;
      } catch (e) {
        if (/401|Unauthorized/.test(e.message)) {
          this.onStatus?.({ ok: false, error: 'Telegram token geçersiz.', bot: null });
          this.running = false;
          return;
        }
        if (!this.running) return; // stop() cagrildi: bekleyip yeniden deneme
        this.onStatus?.({ ok: false, error: `Bağlanılamadı (${e.message}); ${Math.round(wait / 1000)} sn sonra yeniden denenecek.`, bot: null });
        await new Promise((r) => { this.retryTimer = setTimeout(r, wait); this.retryTimer.unref?.(); });
      }
    }
    if (!this.running) return;
    while (this.running) {
      try {
        await this.kuyrukGonder();
        const ups = await this.call('getUpdates', { offset: this.offset, timeout: 50, allowed_updates: ['message', 'callback_query'] });
        if (!this.running) break; // durmus ornek gelen guncellemeyi islemez, offset yazmaz
        for (const u of ups) {
          if (!this.running) break;
          this.offset = u.update_id + 1;
          this.store.set('telegram_offset', this.offset);
          // decide 60 sn'ye kadar surebilir: callback guncelleme dongusunu bloke etmez, hata yakalanir
          if (u.callback_query) this.handleCallback(u.callback_query).catch(() => {});
          else await this.handle(u.message);
          if (!this.running) break;
          this.onStatus?.({ ok: true, error: null, bot: this.me.username });
        }
      } catch (e) {
        if (!this.running) break;
        this.onStatus?.({ ok: false, error: `Bağlantı sorunu: ${e.message}`, bot: this.me?.username });
        await new Promise((r) => setTimeout(r, 10000));
      }
    }
  }

  stop() { this.running = false; clearTimeout(this.retryTimer); this.ac.abort(); }

  // Bot API en fazla 20 MB dosya indirmeye izin verir
  async download(file, m) {
    if (!this.inbox) throw new Error('gelen klasörü yok');
    if (file.file_size > 20 * 1024 * 1024) throw new Error('20 MB sınırını aşıyor');
    const info = await this.call('getFile', { file_id: file.file_id });
    const r = await fetch(`https://api.telegram.org/file/bot${this.token}/${info.file_path}`, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const ext = path.extname(info.file_path) || '';
    const base = (m.document?.file_name || `${m.photo ? 'foto' : m.voice ? 'ses' : 'dosya'}${ext}`).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120);
    const day = new Date().toISOString().slice(0, 10);
    fs.mkdirSync(path.join(this.inbox, day), { recursive: true });
    let dest = path.join(this.inbox, day, base);
    if (fs.existsSync(dest)) dest = path.join(this.inbox, day, `${Date.now().toString(36)}-${base}`);
    fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    return dest;
  }

  async handle(m) {
    if (!m || m.chat?.type !== 'private') return;
    const id = m.chat.id;
    if (!this.owner) {
      const name = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || m.from?.username || '?';
      this.store.set('telegram_claim', { id, name, ts: Date.now() });
      this.bus.ui({ type: 'telegram_claim', name });
      await this.send(D('Merhaba. Ben sadece sahibimle konuşurum; bu sohbeti onaylamak için bilgisayardaki arayüze bak.', 'Hello. I only talk with my owner; to approve this chat, check the panel on the computer.'), id);
      return;
    }
    if (id !== this.owner) {
      const kim = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || m.from?.username || '?';
      // Misafir sohbeti (mind/misafir.js): Seneschal kahya gibi cevap verir, sahibinin bilgisini seviyesi kadar bilir
      const r = this.onGuest && m.text ? await this.onGuest({ id, ad: kim, kullanici: m.from?.username || null, metin: String(m.text).slice(0, 2000) }).catch((e) => { log.warn('Telegram misafir:', e.message); return null; }) : { kapali: true };
      if (!r?.kapali) {
        if (r?.cevap) await this.send(r.cevap, id).catch((e) => log.warn('Telegram misafir cevabı:', e.message));
        if (YABANCI_ISTEK.test(String(m.text || '')) && gundeBir(this.store, 'telegram_hassas', id) && !r?.hassasBildirildi) await this.send(hassasIstekMetni('Telegram', kim, m.text)).catch(() => {});
        return;
      }
      // Misafir kapali: yabancilara cevap verilmez, bilgi paylasilmaz; ama sahibi bunu bilir (kisi basina gunde bir kez, model cagrilmadan)
      if (gundeBir(this.store, 'telegram_yabanci', id)) {
        const kul = m.from?.username ? ` (@${m.from.username})` : '';
        const ne = m.text ? `: "${String(m.text).replace(/\s+/g, ' ').slice(0, 140)}"` : '';
        // Persona 15: sifre ve TC isteyen "sponsorluk" yabancisi bildirildi ama uyarisiz; istenen sey hassassa acikca soylenir
        const hassas = YABANCI_ISTEK.test(String(m.text || '')) ? D(' Şifre, kimlik ya da ödeme bilgisi istiyor: dolandırıcılık olabilir, paylaşma.', ' They are asking for a password, ID or payment details: this may be a scam, don\'t share.') : '';
        await this.send(D(`Telegram'da tanımadığım biri, ${kim}${kul}, bana yazdı${ne}. Cevap vermedim, hiçbir şey paylaşmadım.`, `Someone I don't know, ${kim}${kul}, wrote to me on Telegram${ne}. I didn't reply or share anything.`) + hassas).catch(() => {});
      }
      return;
    }
    if (m.text) return this.onMessage(m.text);
    const file = m.document || m.photo?.at(-1) || m.voice || m.audio || m.video;
    if (file) {
      const kind = m.document ? 'dosya' : m.photo ? 'fotoğraf' : m.voice ? 'sesli mesaj' : m.audio ? 'ses dosyası' : 'video';
      let where = '';
      try { where = await this.download(file, m); } catch (e) { where = `(indirilemedi: ${e.message})`; }
      // Sesli mesaj: yaziya cevrilebiliyorsa sahibinin yazdigi gibi gelir (ses dosyasi da kayitli kalir)
      if (m.voice && this.transcribe && !where.startsWith('(')) {
        let yazi = null;
        try { yazi = await this.transcribe(where); } catch { yazi = null; }
        if (yazi) { this.sonSesli = Date.now(); return this.onMessage(`🎤 ${yazi}`); }
      }
      const note = m.voice ? ' Sesli mesajı yazıya çeviremiyorsun; içeriğini bilmediğini söyle.' : '';
      return this.onMessage(`[Telegram'dan ${kind} gönderdi${m.document ? `: ${m.document.file_name}` : ''}${m.caption ? `. Notu: "${m.caption}"` : ''}. Kaydedildi: ${where}.${note}]`);
    }
  }
}
