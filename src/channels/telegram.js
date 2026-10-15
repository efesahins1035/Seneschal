// Telegram kanali (resmi Bot API, uzun yoklama). Sadece sahibiyle konusur.
// Sahiplik: ilk yazan sohbet "aday" olur; Sahip web arayuzunden onaylamadan hicbir mesaj islenmez.
export class Telegram {
  constructor({ token, store, bus, onMessage }) {
    Object.assign(this, { token, store, bus, onMessage });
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

  approveClaim() {
    const c = this.store.get('telegram_claim', null);
    if (!c) return false;
    this.store.set('telegram_owner', c.id);
    this.store.set('telegram_claim', null);
    this.send('Tamam, artık buradan da konuşabiliriz.').catch(() => {});
    return true;
  }

  async start() {
    this.running = true;
    try {
      this.me = await this.call('getMe');
      this.onStatus?.({ ok: true, error: null, bot: this.me.username });
    } catch (e) {
      this.onStatus?.({ ok: false, error: /401|Unauthorized/.test(e.message) ? 'Telegram token geçersiz.' : e.message, bot: null });
      this.running = false;
      return;
    }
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

  stop() { this.running = false; }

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
    if (m.document || m.photo || m.voice) {
      const what = m.document ? `dosya: ${m.document.file_name}` : m.photo ? 'fotoğraf' : 'sesli mesaj';
      return this.onMessage(`[Telegram'dan ${what} gönderdi${m.caption ? `, not: ${m.caption}` : ''}. Dosya alma henüz kurulu değil.]`);
    }
  }
}
