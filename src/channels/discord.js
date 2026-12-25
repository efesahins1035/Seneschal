// Discord kanali (resmi Bot API: gateway WebSocket + REST, ek kutuphane yok). Yalniz sahibiyle DM'den konusur.
// Sahip: botun uygulamasinin sahibi (Developer Portal'da botu acan hesap; takim uygulamasinda takim sahibi).
// Onay adimi yok: botu acan kisi zaten sahibidir. Sunucu (guild) mesajlari dinlenmez; yabanci DM'e cevap verilmez.
import { D } from '../core/dil.js';
import { parcala } from '../core/parcala.js';
import fs from 'node:fs';
import path from 'node:path';
import { YABANCI_ISTEK, hassasIstekMetni, gundeBir } from './telegram.js';
import { gitmedi, kuyrugaKoy, kuyrukBosalt } from './kuyruk.js';
import { log } from '../core/log.js';

const API = 'https://discord.com/api/v10';
// DIRECT_MESSAGES (1<<12) + MESSAGE_CONTENT (1<<15): yalniz DM'ler ve icerikleri
export const INTENTS = (1 << 12) | (1 << 15);
const DISCORD_CAGI = 1420070400000; // mesaj numarasindaki zamanin baslangici
const PARCA = 1900; // Discord mesaj siniri 2000 karakter
const EN_BUYUK_EK = 25 * 1024 * 1024;

// Ag hatasi degil, ayar hatasi: yeniden denemek ise yaramaz
const KAPANIS = {
  4004: 'Discord token geçersiz.',
  4013: 'Discord: istenen intent geçersiz.',
  4014: 'Discord: Message Content Intent kapalı (Developer Portal → Bot).',
};

export class Discord {
  // fetchImpl, WS: testte sahte Discord icin
  constructor({ token, store, bus, onMessage, onGuest = null, inbox = null, transcribe = null, fetchImpl = globalThis.fetch, WS = globalThis.WebSocket, retryMs = 5000 }) {
    Object.assign(this, { token, store, bus, onMessage, onGuest, inbox, transcribe, fetchImpl, WS, retryMs });
    this.running = false;
    this.seq = null;
    this.oturum = null; // { id, url }: kopunca kaldigi yerden (resume)
    this.dmKanal = null;
  }

  get owner() { return this.store.get('discord_owner', null); }

  async call(method, yol, body) {
    for (let deneme = 0; deneme < 3; deneme++) {
      const r = await this.fetchImpl(`${API}${yol}`, {
        method, headers: { Authorization: `Bot ${this.token}`, 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000),
      });
      if (r.status === 429) { // hiz siniri: Discord'un soyledigi kadar bekle
        const j = await r.json().catch(() => ({}));
        await new Promise((ok) => setTimeout(ok, Math.min(10000, (Number(j.retry_after) || 1) * 1000)));
        continue;
      }
      const j = r.status === 204 ? null : await r.json().catch(() => null);
      if (!r.ok) throw new Error(`Discord ${method} ${yol}: ${r.status} ${j?.message || ''}`.trim());
      return j;
    }
    throw new Error(`Discord ${method} ${yol}: hız sınırı`);
  }

  // Sahibine (ya da verilen kullaniciya) DM; uzun metin parcalanir
  async send(text, kime = this.owner) {
    if (!kime || !text) return;
    try { await this.yolla(text, kime); } catch (e) {
      if (kime === this.owner && gitmedi(e)) kuyrugaKoy(this.store, 'discord_kuyruk', { text: String(e.kalan || text) });
      throw e;
    }
  }

  async yolla(text, kime) {
    let kanal = kime === this.owner ? this.dmKanal : null;
    if (!kanal) {
      kanal = (await this.call('POST', '/users/@me/channels', { recipient_id: String(kime) })).id;
      if (kime === this.owner) this.dmKanal = kanal;
    }
    const t = String(text);
    const parcalar = parcala(t, PARCA);
    for (const [i, p] of parcalar.entries()) {
      try { await this.call('POST', `/channels/${kanal}/messages`, { content: p, allowed_mentions: { parse: [] } }); } catch (e) {
        throw Object.assign(e, { kalan: parcalar.slice(i).join('\n') });
      }
    }
  }

  async start() {
    // Sik karisan: Genel Bilgiler'deki Public Key (64 hex) ya da Client Secret (32 karakter) token degildir
    const yanlis = /^[0-9a-f]{64}$/i.test(this.token) ? 'Bu Genel Bilgiler\'deki Public Key; bot anahtarı Bot sekmesinde (Tokeni Sıfırla).'
      : /^[\w-]{32}$/.test(this.token) ? 'Bu OAuth2\'deki Client Secret olabilir; bot anahtarı Bot sekmesinde (Tokeni Sıfırla).' : null;
    if (yanlis) { this.durum({ ok: false, error: yanlis }); return; }
    this.running = true;
    for (let wait = this.retryMs; this.running; wait = Math.min(wait * 2, 5 * 60e3)) {
      try {
        this.me = await this.call('GET', '/users/@me');
        const app = await this.call('GET', '/oauth2/applications/@me');
        const sahip = app?.team?.owner_user_id || app?.owner?.id || null;
        if (sahip && sahip !== this.owner) { this.store.set('discord_owner', sahip); this.dmKanal = null; }
        break;
      } catch (e) {
        if (/ 401 /.test(e.message)) { this.durum({ ok: false, error: 'Discord token geçersiz.' }); this.running = false; return; }
        if (!this.running) return;
        this.durum({ ok: false, error: `Bağlanılamadı (${e.message}); ${Math.round(wait / 1000)} sn sonra yeniden denenecek.` });
        await new Promise((r) => { this.retryTimer = setTimeout(r, wait); this.retryTimer.unref?.(); });
      }
    }
    if (this.running) this.baglan();
  }

  durum(s) { this.onStatus?.({ bot: this.me?.username || null, ...s }); }

  async baglan() {
    if (!this.running) return;
    let url = this.oturum?.url;
    if (!url) {
      try { url = (await this.call('GET', '/gateway/bot')).url; } catch (e) { return this.yenidenBaglan(`Ağ geçidi alınamadı: ${e.message}`); }
    }
    const ws = new this.WS(`${url}/?v=10&encoding=json`);
    this.ws = ws;
    ws.onmessage = (ev) => { try { this.paket(JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString())); } catch { /* bozuk paket */ } };
    ws.onclose = (ev) => {
      clearInterval(this.kalpTimer);
      if (ws !== this.ws || !this.running) return;
      const sabit = KAPANIS[ev?.code];
      if (sabit) { this.durum({ ok: false, error: sabit }); this.running = false; return; }
      this.yenidenBaglan(`Bağlantı koptu (${ev?.code ?? '?'})`);
    };
    ws.onerror = () => {}; // onclose ardindan gelir
  }

  yenidenBaglan(neden) {
    if (!this.running) return;
    this.durum({ ok: false, error: `${neden}; yeniden bağlanıyor.` });
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.baglan(), this.retryMs);
    this.retryTimer.unref?.();
  }

  gonder(p) { try { this.ws?.send(JSON.stringify(p)); } catch { /* kapanmis */ } }

  // Onceki atisa cevap gelmediyse baglanti olmustur (uyku, Wi-Fi degisimi): kapanmasini beklemeden yeniden baglan
  kalp() {
    if (this.kalpBekliyor) {
      const ws = this.ws;
      this.ws = null; // eski soketin gec gelen onclose'u ikinci kez baglanmasin
      clearInterval(this.kalpTimer);
      try { ws?.close(4000); } catch { /* olu soket */ }
      this.yenidenBaglan('Bağlantı cevap vermiyor');
      return;
    }
    this.kalpBekliyor = true;
    this.gonder({ op: 1, d: this.seq });
  }

  // Son islenen mesaj (kanal basina). Daha once islendiyse false: ayni mesaj iki kez cevaplanmaz.
  yeniMi(m) {
    if (!/^\d{15,21}$/.test(String(m.id || '')) || !m.channel_id) return true;
    const son = this.store.get('discord_son', {}) || {};
    if (son[m.channel_id] && BigInt(m.id) <= BigInt(son[m.channel_id])) return false;
    const { [m.channel_id]: _, ...diger } = son;
    this.store.set('discord_son', Object.fromEntries([...Object.entries(diger).slice(-19), [m.channel_id, String(m.id)]]));
    return true;
  }

  async kuyrukGonder() {
    if (!this.owner || this.bosaltiyor) return;
    this.bosaltiyor = true;
    try { await kuyrukBosalt(this.store, 'discord_kuyruk', (metin) => this.yolla(metin, this.owner)); } catch (e) { log.warn('Discord bekleyen mesajlar:', e.message); } finally { this.bosaltiyor = false; }
  }

  // Bilgisayar kapaliyken yazilanlar: yeni oturumda Discord bunlari yollamaz, son islenenden sonrasi okunur (en cok bir gunluk)
  async kacanlar() {
    if (!this.owner) return;
    const dm = await this.call('POST', '/users/@me/channels', { recipient_id: String(this.owner) });
    if (!dm?.id) return;
    this.dmKanal = dm.id;
    const son = { ...(this.store.get('discord_son', {}) || {}) };
    if (!son[dm.id]) { // ilk kurulum: gecmis sohbet islenmez
      if (dm.last_message_id) this.store.set('discord_son', { ...son, [dm.id]: String(dm.last_message_id) });
      return;
    }
    for (const [kanal, id] of Object.entries(son)) {
      let l;
      try { l = await this.call('GET', `/channels/${kanal}/messages?after=${id}&limit=20`); } catch (e) { log.warn('Discord kaçan mesajlar:', e.message); continue; }
      const taze = (Array.isArray(l) ? l : []).filter((m) => Number(BigInt(m.id) >> 22n) + DISCORD_CAGI > this.store.now() - 86400e3).sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
      for (const m of taze) { if (!this.running) return; await this.handle({ channel_id: kanal, ...m }); }
    }
  }

  paket(p) {
    if (p.s != null) this.seq = p.s;
    if (p.op === 10) { // Hello: kalp atisi + kimlik (ya da kaldigi yerden devam)
      clearInterval(this.kalpTimer);
      this.kalpBekliyor = false;
      this.kalpTimer = setInterval(() => this.kalp(), p.d.heartbeat_interval);
      this.kalpTimer.unref?.();
      if (this.oturum?.id && this.seq != null) this.gonder({ op: 6, d: { token: this.token, session_id: this.oturum.id, seq: this.seq } });
      else this.gonder({ op: 2, d: { token: this.token, intents: INTENTS, properties: { os: process.platform, browser: 'seneschal', device: 'seneschal' } } });
    } else if (p.op === 11) this.kalpBekliyor = false;
    else if (p.op === 1) this.gonder({ op: 1, d: this.seq });
    else if (p.op === 7) this.ws?.close(4000); // sunucu yeniden baglan diyor: oturum korunur
    else if (p.op === 9) { // gecersiz oturum: bastan kimlik
      if (!p.d) { this.oturum = null; this.seq = null; }
      this.ws?.close(4000);
    } else if (p.op === 0) {
      if (p.t === 'READY') {
        this.oturum = { id: p.d.session_id, url: p.d.resume_gateway_url };
        this.durum({ ok: true, error: null });
        this.kacanlar().catch((e) => log.warn('Discord kaçan mesajlar:', e.message));
        this.kuyrukGonder();
      } else if (p.t === 'RESUMED') { this.durum({ ok: true, error: null }); this.kuyrukGonder(); }
      else if (p.t === 'MESSAGE_CREATE') this.handle(p.d).catch(() => {});
    }
  }

  stop() {
    this.running = false;
    clearTimeout(this.retryTimer);
    clearInterval(this.kalpTimer);
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(1000); } catch { /* */ }
  }

  async download(ek) {
    if (!this.inbox) throw new Error('gelen klasörü yok');
    if (ek.size > EN_BUYUK_EK) throw new Error('25 MB sınırını aşıyor');
    const r = await this.fetchImpl(ek.url, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const base = String(ek.filename || 'dosya').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120);
    const day = new Date().toISOString().slice(0, 10);
    fs.mkdirSync(path.join(this.inbox, day), { recursive: true });
    let dest = path.join(this.inbox, day, base);
    if (fs.existsSync(dest)) dest = path.join(this.inbox, day, `${Date.now().toString(36)}-${base}`);
    fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    return dest;
  }

  async handle(m) {
    // Yalniz DM: sunucu mesajlari, botlar ve kendi mesajlari yok sayilir
    if (!m || m.guild_id || m.author?.bot || (this.me && m.author?.id === this.me.id)) return;
    if (!this.yeniMi(m)) return;
    const owner = this.owner;
    if (!owner || m.author?.id !== owner) {
      const id = m.author?.id;
      if (!id || !owner) return;
      const kim = m.author.global_name || m.author.username || '?';
      // Misafir sohbeti (mind/misafir.js): Seneschal kahya gibi cevap verir, sahibinin bilgisini seviyesi kadar bilir
      const r = this.onGuest && m.content ? await this.onGuest({ id, ad: kim, kullanici: m.author.username || null, metin: String(m.content).slice(0, 2000) }).catch((e) => { log.warn('Discord misafir:', e.message); return null; }) : { kapali: true };
      if (!r?.kapali) {
        if (r?.cevap) await this.send(r.cevap, id).catch((e) => log.warn('Discord misafir cevabı:', e.message));
        if (YABANCI_ISTEK.test(String(m.content || '')) && gundeBir(this.store, 'discord_hassas', id) && !r?.hassasBildirildi) await this.send(hassasIstekMetni('Discord', kim, m.content)).catch(() => {});
        return;
      }
      // Misafir kapali: yabanciya cevap yok; sahibi bilir (kisi basina gunde bir kez, model cagrilmadan)
      const kayit = this.store.get('discord_yabanci', {}) || {};
      const simdi = Date.now();
      if (kayit[id] > simdi - 86400e3) return;
      this.store.set('discord_yabanci', { ...Object.fromEntries(Object.entries(kayit).filter(([, t]) => t > simdi - 7 * 86400e3)), [id]: simdi });
      const kul = m.author.username && m.author.username !== kim ? ` (@${m.author.username})` : '';
      const ne = m.content ? `: "${String(m.content).replace(/\s+/g, ' ').slice(0, 140)}"` : '';
      const hassas = YABANCI_ISTEK.test(String(m.content || '')) ? D(' Şifre, kimlik ya da ödeme bilgisi istiyor: dolandırıcılık olabilir, paylaşma.', ' They are asking for a password, ID or payment details: this may be a scam, don\'t share.') : '';
      await this.send(D(`Discord'da tanımadığım biri, ${kim}${kul}, bana yazdı${ne}. Cevap vermedim, hiçbir şey paylaşmadım.`, `Someone I don't know, ${kim}${kul}, wrote to me on Discord${ne}. I didn't reply or share anything.`) + hassas).catch(() => {});
      return;
    }
    if (this.dmKanal == null && m.channel_id) this.dmKanal = m.channel_id;
    const ekler = m.attachments || [];
    if (m.content && !ekler.length) return this.onMessage(m.content);
    for (const ek of ekler.slice(0, 10)) {
      const sesli = Boolean(ek.duration_secs) || ((m.flags ?? 0) & 8192) !== 0;
      let where = '';
      try { where = await this.download(ek); } catch (e) { where = `(indirilemedi: ${e.message})`; }
      if (sesli && this.transcribe && !where.startsWith('(')) {
        let yazi = null;
        try { yazi = await this.transcribe(where); } catch { yazi = null; }
        if (yazi) { await this.onMessage(`🎤 ${yazi}`); continue; }
      }
      const tur = sesli ? 'sesli mesaj' : /^image\//.test(ek.content_type || '') ? 'fotoğraf' : 'dosya';
      const not = sesli ? ' Sesli mesajı yazıya çeviremiyorsun; içeriğini bilmediğini söyle.' : '';
      await this.onMessage(`[Discord'dan ${tur} gönderdi: ${ek.filename || '?'}${m.content ? `. Notu: "${m.content}"` : ''}. Kaydedildi: ${where}.${not}]`);
    }
  }
}
