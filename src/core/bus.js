// Olay akisi: her duyu buraya "su oldu" der. Olay kaydedilir, dinleyiciler (zihin, arayuz) uyandirilir.
import { EventEmitter } from 'node:events';

export class Bus extends EventEmitter {
  constructor(store) {
    super();
    this.store = store;
    this.setMaxListeners(50);
  }

  // source: duyu adi (dosya, saat, efe, telegram...), kind: olay turu, text: insan diliyle ne oldu
  publish({ source, kind, text, data = null, urgent = false }) {
    const ev = this.store.addEvent({ source, kind, text, data });
    this.emit('event', ev, { urgent });
    this.emit('ui', { type: 'event', event: ev });
    return ev;
  }

  // Arayuze canli bilgi (eylem, mesaj, durum degisikligi)
  ui(payload) { this.emit('ui', payload); }
}
