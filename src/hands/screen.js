// Ekrani gormek: Seneschal ekran goruntusunu kendisi almaz; masaustundeki pet (Electron) alir.
// Akis: ekrana_bak -> bus 'ekran-iste' (canli akis) -> pet desktopCapturer ile imlecin oldugu ekrani yakalar
// -> POST /api/ekran (sadece yerel adres, ozel baslik) -> bekleyen istek cozulur. Goruntu diske yazilmaz.
// Sadece sahibi acikca istediginde (ekrana_bak sahipOnly).
import crypto from 'node:crypto';

export class ScreenBridge {
  constructor(bus, { timeoutMs = 12000 } = {}) {
    this.bus = bus;
    this.timeoutMs = timeoutMs;
    this.pending = new Map();
  }

  request() {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Ekranı görmem için masaüstündeki petin açık olması lazım (Seneschal-Pet.cmd). Ya da Win+Shift+S ile alıp sohbete yapıştır.'));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, t });
      this.bus.ui({ type: 'ekran-iste', id });
    });
  }

  // Pet'ten gelen goruntu
  deliver({ id, mime, data, error } = {}) {
    const p = this.pending.get(id);
    if (!p) return false; // istenmemis ya da zaman asimi: kabul edilmez
    this.pending.delete(id);
    clearTimeout(p.t);
    if (error) p.reject(new Error(`Ekran görüntüsü alınamadı: ${String(error).slice(0, 160)}`));
    else if (mime !== 'image/jpeg' || !/^[A-Za-z0-9+/=]{1000,}$/.test(String(data || ''))) p.reject(new Error('Ekran görüntüsü bozuk geldi.'));
    else p.resolve({ mime, data });
    return true;
  }
}
