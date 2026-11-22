// Olay akisi: her duyu buraya "su oldu" der. Olay kaydedilir, dinleyiciler (zihin, arayuz) uyandirilir.
import { EventEmitter } from 'node:events';

export class Bus extends EventEmitter {
  // kapi: mahremiyet kapisi (core/kapi.js); sahibinin okunmasini istemedigi kisilerin olaylari buradan iceri girmez
  constructor(store, { kapi = null } = {}) {
    super();
    this.store = store;
    this.kapi = kapi;
    this.setMaxListeners(50);
  }

  // source: duyu adi (dosya, saat, efe, telegram...), kind: olay turu, text: insan diliyle ne oldu
  // Kapida atilan olay icin null doner: hicbir yere yazilmaz, kimse uyandirilmaz, sadece sayilir.
  publish({ source, kind, text, data = null, urgent = false }) {
    if (this.kapi && !this.kapi.gecer({ source, kind, data, text })) { this.kapi.say(source); return null; }
    const ev = this.store.addEvent({ source, kind, text, data });
    this.emit('event', ev, { urgent });
    this.emit('ui', { type: 'event', event: ev });
    return ev;
  }

  // Arayuze canli bilgi (eylem, mesaj, durum degisikligi)
  ui(payload) { this.emit('ui', payload); }
}
