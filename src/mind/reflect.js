// Ic dusunce: kimse yokken (insanin uykuda hafizasini duzenlemesi gibi) yasadiklarini gozden gecirir.
// Tekrarlari birlestirir, eskiyeni siler, kaliplari fark eder ve sahibiyle iliskisinin kisa ozetini tutar.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toolSpecs, tools } from '../hands/tools.js';
import { identity, identityText } from '../core/identity.js';
import { nowText } from './context.js';

const PERSONA = fs.readFileSync(fileURLToPath(new URL('./persona.md', import.meta.url)), 'utf8');
const ALLOWED = ['hatirla', 'hafizayi_guncelle', 'unut', 'hafizada_ara', 'kendime_not', 'gundem_guncelle'];
const MAX_STEPS = 12;

const MODE = `Şu an kimse seninle konuşmuyor; kendi kendine düşünüyorsun. İnsanın uykuda yaşadıklarını yerleştirmesi gibi hafızanı düzenle:
- Aynı şeyi söyleyen kayıtları birleştir (birini hafizayi_guncelle ile toparla, diğerlerini unut).
- Artık geçersiz ya da yanlış olduğu anlaşılan kayıtları unut. Geçmiş tarihli, bitmiş geçici şeyleri (geçmiş bir sınav gibi) unut; gündemde tarihi geçmiş ve artık anlamı kalmamış kalemleri kapat.
- Son konuşma ve olaylardan, sahibin hakkında yeni ve kalıcı bir şey çıkarıyorsan (alışkanlık, tercih, ilişki) yaz. Tek bir olaydan genelleme yapma; emin değilsen yazma.
- Sahibine bir şey söyleme; bu senin iç dünyan.
Bitirince son mesajın SADECE şu olsun: sahibinin kim olduğu, hayatındaki önemli insanlar ve şeyler, ilişkiniz ve son konuşmalarınızdan akılda kalması gerekenler; en fazla 8 cümle, kendi notun olarak.
Ne yaptığını, hangi kaydı neden değiştirdiğini anlatma; o özet sonraki konuşmalarda senin bağlamın olacak.`;

// Temel bilgiler ve sahibinin tepkilerinden cikan dersler uykuda silinmez ya da degistirilmez;
// bunlari sadece sahibi (arayuzden) ya da sahibiyle konusurken Seneschal degistirir.
function isProtected(store, call) {
  if (!['unut', 'hafizayi_guncelle'].includes(call.name)) return false;
  const m = store.db.prepare('SELECT core, kind FROM memories WHERE id = ?').get(Number(call.args?.id));
  return Boolean(m && (m.core || m.kind === 'tepki'));
}

export function shouldReflect(store, now = Date.now()) {
  const last = store.get('reflect_at', 0);
  if (last && now - last < 6 * 3600e3) return false;
  // Hic dusunmediyse baslangic dogum ani: yeni dogmus biri ilk mesajdan hemen sonra "uykuya" dalmasin
  const since = last || identity(store).dogum || 0;
  const fresh = store.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE ts >= ? AND role = 'sahip'").get(since).n;
  return fresh >= 20 || (fresh > 0 && now - since >= 24 * 3600e3);
}

export async function reflect({ llm, store, gate }) {
  const last = store.get('reflect_at', 0);
  const msgs = store.db.prepare('SELECT * FROM messages WHERE ts > ? ORDER BY id DESC LIMIT 80').all(last).reverse();
  const evs = store.db.prepare("SELECT * FROM events WHERE ts > ? AND status = 'dusunuldu' ORDER BY id DESC LIMIT 40").all(last).reverse();
  const mems = store.allMemories().slice(0, 120);
  const prev = store.get('ozet', '');
  const fmtM = (m) => `${m.role === 'sahip' ? 'Sahibin' : 'Sen'}: ${m.text.slice(0, 400)}`;
  const content = [
    prev ? `Önceki özetin:\n${prev}` : 'Henüz bir özetin yok.',
    `Hafızan (${mems.length} kayıt):\n${mems.map((m) => `#${m.id} [${m.kind}/${m.subject}]${m.core ? ' (çekirdek)' : ''} ${m.text}`).join('\n')}`,
    msgs.length ? `Son düşünceden beri konuşmalar:\n${msgs.map(fmtM).join('\n')}` : 'Son düşünceden beri konuşma yok.',
    evs.length ? `Üzerinde düşündüğün olaylar:\n${evs.map((e) => `- ${e.text.slice(0, 200)} → ${(e.why || '').slice(0, 160)}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');

  const system = [PERSONA, identityText(store), MODE, nowText()].join('\n\n---\n\n');
  const messages = [{ role: 'user', content }];
  const specs = toolSpecs(tools.filter((t) => ALLOWED.includes(t.name)));
  const used = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const final = step === MAX_STEPS - 1;
    if (final) messages.push({ role: 'user', content: '[Sistem: Yeter; şimdi sadece özeti yaz (ne yaptığını değil, sahibin ve ilişkiniz hakkında bildiklerini).]' });
    const res = await llm.chat({ system, messages, tools: final ? [] : specs, deep: true, role: 'arka' });
    if (!res.toolCalls.length) {
      const ozet = res.content.trim();
      if (ozet) store.set('ozet', ozet.slice(0, 2000));
      store.set('reflect_at', store.now());
      return { ozet, used };
    }
    messages.push({ role: 'assistant', content: res.content, toolCalls: res.toolCalls });
    for (const call of res.toolCalls) {
      const out = !ALLOWED.includes(call.name) ? { ok: false, text: 'Kendi kendine düşünürken bu yetenek kullanılmaz.' }
        : isProtected(store, call) ? { ok: false, text: 'Bu kayıt korunuyor (temel bilgi ya da sahibinin tepkisinden ders); kendi kendine değiştirilmez.' }
        : await gate.execute(call.name, call.args, { trigger: 'icsel' });
      used.push(call.name);
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: out.text });
    }
  }
  store.set('reflect_at', store.now());
  return { ozet: '', used };
}
