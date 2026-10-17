// sahibine ulasma: tek bir "soyle" fonksiyonu, kanal secimi aciliyete gore.
//   cevap  -> sahibinin yazdigi kanala (web/telegram)
//   sessiz -> sadece akisa not
//   normal -> akis + Windows bildirimi + Telegram
//   acil   -> akis + sesli bildirim + Telegram (telefon aramasi kanali ileride)
import { toast, speakAloud } from '../hands/system.js';
import { identity } from '../core/identity.js';

export function createSay({ store: initial, ref = null, bus, telegram = null, notify = toast, speak = speakAloud, speakUrgent = () => false }) {
  // ref verilirse depo her cagrida ondan okunur (sifirlamadan sonra yeni depo)
  return async function say(text, { urgency = 'normal', channel = null, kind = 'mesaj', actionId = null } = {}) {
    const store = ref?.store || initial;
    // Sessiz bir izin sorusu ya da golge rapor yine de kendi kanalinda kalir: arayuz dugmeleri ona gore cizer
    const ch = urgency === 'cevap' ? (channel || 'web') : urgency === 'sessiz' && !['rapor', 'onay'].includes(kind) ? 'sessiz' : kind;
    const msg = store.addMessage({ role: 'seneschal', text, channel: ch, urgency });
    bus.ui({ type: 'message', role: 'seneschal', text, channel: ch, urgency, actionId, id: msg.id });
    const tasks = [];
    if (urgency === 'cevap') {
      if (channel === 'telegram' && telegram) tasks.push(telegram.send(text));
    } else if (urgency !== 'sessiz') {
      tasks.push(notify(identity(store).ad || 'Seneschal', text, { loud: urgency === 'acil' }));
      if (telegram) tasks.push(telegram.send(urgency === 'acil' ? `🚨 ${text}` : text));
      if (urgency === 'acil' && speakUrgent()) tasks.push(speak(text));
    }
    await Promise.allSettled(tasks);
  };
}
