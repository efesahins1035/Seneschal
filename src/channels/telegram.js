// Telegram kanali (resmi Bot API, uzun yoklama). Sadece sahibiyle konusur.
// Sahiplik: ilk yazan sohbet "aday" olur; Sahip web arayuzunden onaylamadan hicbir mesaj islenmez.
import fs from 'node:fs';
import path from 'node:path';

export class Telegram {
  constructor({ token, store, bus, onMessage, inbox = null }) {
    Object.assign(this, { token, store, bus, onMessage, inbox });
    this.api = `https://api.telegram.org/bot${token}`;
    this.offset = store.get('telegram_offset', 0);
    this.running = false;
  }

  get owner() { return this.store.get('telegram_owner', null); }

  async call(method, body) {
    const r = await fetch(`${this.api}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
      signal: AbortSignal.timeout(method === 'getUpdates' ? 65000 : 20000),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
    return j.result;
  }

  async send(text, chatId = this.owner) {
    if (!chatId) return;
    for (let i = 0; i < text.length; i += 3900) await this.call('sendMessage', { chat_id: chatId, text: text.slice(i, i + 3900) });
  }

  // expectedId: arayuzde gosterilen adayin sohbet kimligi. Aday arada degistiyse (baskasi yazdiysa)
  // sahibi gormedigi birini onaylamis olmasin.
  approveClaim(expectedId) {
    const c = this.store.get('telegram_claim', null);
    if (!c) return false;
    if (expectedId !== undefined && Number(expectedId) !== c.id) return false;
    this.store.set('telegram_owner', c.id);
    this.store.set('telegram_claim', null);
    this.send('Tamam, artık buradan da konuşabiliriz.').catch(() => {});
    return true;
  }

  async start() {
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
        this.onStatus?.({ ok: false, error: `Bağlanılamadı (${e.message}); ${Math.round(wait / 1000)} sn sonra yeniden denenecek.`, bot: null });
        await new Promise((r) => { this.retryTimer = setTimeout(r, wait); this.retryTimer.unref?.(); });
      }
    }
    if (!this.running) return;
    while (this.running) {
      try {
        const ups = await this.call('getUpdates', { offset: this.offset, timeout: 50, allowed_updates: ['message'] });
        for (const u of ups) {
          this.offset = u.update_id + 1;
          this.store.set('telegram_offset', this.offset);
          await this.handle(u.message);
          this.onStatus?.({ ok: true, error: null, bot: this.me.username });
        }
      } catch (e) {
        if (!this.running) break;
        this.onStatus?.({ ok: false, error: `Bağlantı sorunu: ${e.message}`, bot: this.me?.username });
        await new Promise((r) => setTimeout(r, 10000));
      }
    }
  }

  stop() { this.running = false; clearTimeout(this.retryTimer); }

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
      await this.send('Merhaba. Ben sadece sahibimle konuşurum; bu sohbeti onaylamak için bilgisayardaki arayüze bak.', id);
      return;
    }
    if (id !== this.owner) return; // yabancilar yok sayilir
    if (m.text) return this.onMessage(m.text);
    const file = m.document || m.photo?.at(-1) || m.voice || m.audio || m.video;
    if (file) {
      const kind = m.document ? 'dosya' : m.photo ? 'fotoğraf' : m.voice ? 'sesli mesaj' : m.audio ? 'ses dosyası' : 'video';
      let where = '';
      try { where = await this.download(file, m); } catch (e) { where = `(indirilemedi: ${e.message})`; }
      const note = m.voice ? ' Sesli mesajı yazıya çeviremiyorsun; içeriğini bilmediğini söyle.' : '';
      return this.onMessage(`[Telegram'dan ${kind} gönderdi${m.document ? `: ${m.document.file_name}` : ''}${m.caption ? `. Notu: "${m.caption}"` : ''}. Kaydedildi: ${where}.${note}]`);
    }
  }
}
