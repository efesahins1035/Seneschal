// Sohbet oturumlari: arayuz listesi + gecmis penceresi. Uzun hafiza (memories, konusmalar ozetleri) ortak kalir.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { currentSession } from '../src/mind/sessions.js';

const H = 3600e3;
const D = 86400e3;
const T0 = Date.parse('2026-10-17T23:00:00+03:00');
function world(script = []) {
  const store = openDb(':memory:');
  seedMemory(store);
  let now = T0;
  store.now = () => now;
  nameSelf(store, 'Timur', 'test');
  const calls = [];
  const llm = { name: 'sahte', calls, async chat(req) { calls.push(req); const n = script.shift(); return n ? { content: '', toolCalls: [], ...n } : { content: 'tamam', toolCalls: [] }; } };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency, oturum: o.oturum });
  const gate = new Gate({ store, say });
  const mind = new Mind({ store, bus: new Bus(store), llm, gate, say, tickMs: 1e9 });
  const at = (ms) => { now = T0 + ms; };
  return { store, llm, calls, mind, at, msg: (role, text, channel = 'web') => store.addMessage({ role, text, channel }) };
}

test('oturum: eski (oturumsuz) mesajlar tek "Önceki konuşmalar" oturumuna göçer, tekrar açınca değişmez', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-'));
  const file = path.join(dir, 'x.db');
  const raw = new DatabaseSync(file);
  raw.exec("CREATE TABLE messages (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'web', urgency TEXT)");
  raw.prepare("INSERT INTO messages(ts, role, text) VALUES (1000, 'sahip', 'eski bir mesaj'), (2000, 'seneschal', 'eski cevap')").run();
  raw.close();
  let s = openDb(file);
  const l = s.listSessions();
  assert.equal(l.length, 1);
  assert.equal(l[0].baslik, 'Önceki konuşmalar');
  assert.equal(l[0].baslik_kaynak, 'sahip');
  assert.equal(l[0].n, 2);
  assert.equal(s.activeSession().id, l[0].id);
  assert.equal(s.recentMessages(10).length, 2);
  s.db.close();
  s = openDb(file);
  assert.equal(s.listSessions().length, 1, 'idempotent');
  assert.equal(s.recentMessages(10).length, 2);
  s.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('oturum: boş veritabanında ilk mesajda otomatik oturum açılır; başlık ilk sahip mesajından gelir', () => {
  const w = world();
  assert.equal(w.store.activeSession(), null);
  assert.deepEqual(w.store.recentMessages(10), []);
  w.msg('seneschal', 'merhaba');
  assert.equal(w.store.listSessions().length, 1);
  assert.equal(w.store.activeSession().baslik, null);
  w.msg('sahip', '  Yarınki   diferansiyel vizesi için​ çalışma planı hazırlar mısın lütfen, ayrıca sorular da lazım  ');
  const b = w.store.activeSession().baslik;
  assert.ok(b.length <= 60, b);
  assert.match(b, /^Yarınki diferansiyel vizesi için çalışma planı/);
  assert.ok(!/​/.test(b));
  assert.equal(w.store.activeSession().baslik_kaynak, 'oto');
  w.msg('sahip', 'başka şey');
  assert.equal(w.store.activeSession().baslik, b, 'ilk başlık kalır');
});

test('oturum: sahibin verdiği ad otomatik başlıkla ezilmez; başlık temizlenir', () => {
  const w = world();
  w.msg('seneschal', 'selam');
  const id = w.store.activeSession().id;
  w.store.renameSession(id, '  Vize‮   hazırlığı\u0007  ');
  w.msg('sahip', 'merhaba başka bir konu');
  const s = w.store.activeSession();
  assert.equal(s.baslik, 'Vize hazırlığı');
  assert.equal(s.baslik_kaynak, 'sahip');
  w.store.renameSession(id, 'x'.repeat(200));
  assert.equal(w.store.activeSession().baslik.length, 80);
});

test('oturum: yeni oturum geçmiş penceresini sıfırlar, özetler bağlamda kalır; telegram kendi oturumunu açar (aktif panel oturumuna düşmez)', async () => {
  const w = world();
  w.msg('sahip', 'ilk konu');
  w.at(60e3); w.msg('seneschal', 'cevap');
  const eski = w.store.activeSession().id;
  w.store.db.prepare('INSERT INTO konusmalar(start, "end", n, ozet) VALUES (1, 2, 2, ?)').run('Önceki özet burada');
  const yeni = w.store.newSession();
  assert.notEqual(yeni.id, eski);
  assert.equal(w.store.activeSession().id, yeni.id);
  assert.equal(currentSession(w.store).messages.length, 0);
  await w.mind.hear('yeni konuya geçtim', 'telegram');
  const users = w.calls.at(-1).messages.filter((m) => m.role === 'user').map((m) => m.content);
  assert.equal(users.length, 1, 'geçmiş boş: eski oturumun mesajı yok');
  assert.match(w.calls.at(-1).system, /Önceki özet burada/);
  assert.equal(w.store.activeSession().id, yeni.id, 'panelin aktif oturumu değişmedi');
  assert.ok(!w.store.sessionMessages(yeni.id, 50).some((x) => x.channel === 'telegram'), 'telegram panel oturumuna düşmedi');
  const tg = w.store.listSessions().find((o) => o.kanal === 'telegram');
  assert.ok(tg && w.store.sessionMessages(tg.id, 50).some((x) => x.channel === 'telegram' && x.role === 'sahip'), 'telegram kendi oturumunda');
  assert.equal(w.store.listSessions().length, 3, 'eski + aktif (boş) panel oturumu + telegram');
  assert.equal(w.store.sessionMessages(eski, 50).length, 2);
});

test('oturum: boş aktif oturum varken yeni oturum yenisini yığmaz', () => {
  const w = world();
  w.msg('sahip', 'a');
  const a = w.store.newSession();
  const b = w.store.newSession();
  assert.equal(a.id, b.id);
  assert.equal(w.store.listSessions().length, 2);
});

test('oturum: eski oturum seçilince 3 saat boşluk kuralı o oturum için uygulanmaz', () => {
  const w = world();
  w.msg('sahip', 'eski konu');
  w.at(60e3); w.msg('seneschal', 'eski cevap');
  const eski = w.store.activeSession().id;
  w.at(10 * H);
  w.store.newSession();
  w.msg('sahip', 'yeni konu');
  w.at(11 * H);
  w.store.selectSession(eski);
  assert.equal(w.store.activeSession().id, eski);
  assert.deepEqual(currentSession(w.store).messages.map((m) => m.text), ['eski konu', 'eski cevap']);
  w.at(15 * H); // seçimden 3 saatten fazla sonra normal kural
  assert.equal(currentSession(w.store).messages.length, 0);
});

test('oturum: silme hafızaya dokunmaz; aktif silinirse yeni boş oturum açılır', () => {
  const w = world();
  w.store.remember({ kind: 'gercek', subject: 'x', text: 'bu kalmalı' });
  const before = w.store.allMemories().length;
  w.msg('sahip', 'merhaba');
  const a = w.store.activeSession().id;
  w.store.newSession(); w.msg('sahip', 'ikinci');
  const b = w.store.activeSession().id;
  assert.equal(w.store.deleteSession(b), true);
  assert.equal(w.store.allMemories().length, before);
  const act = w.store.activeSession();
  assert.ok(act && act.id !== b && act.id !== a, 'yeni boş oturum');
  assert.equal(w.store.sessionMessages(act.id, 10).length, 0);
  assert.equal(w.store.db.prepare('SELECT COUNT(*) n FROM messages WHERE oturum = ?').get(b).n, 0);
  assert.equal(w.store.deleteSession(9999), false);
  assert.equal(w.store.sessionMessages(a, 10).length, 1, 'diğer oturum durur');
});

test('oturum: arama başlıkta ve mesaj içinde bulur; sabitler önce; arşiv ayrı; önizleme ve sayı', () => {
  const w = world();
  w.msg('sahip', 'birinci konu: lineer cebir');
  const a = w.store.activeSession().id;
  w.at(H); w.store.newSession(); w.msg('sahip', 'ikinci'); w.msg('seneschal', 'Bu cevapta kuantum fiziği geçiyor ve bunu uzun uzun anlatıyorum '.repeat(5));
  const b = w.store.activeSession().id;
  const l = w.store.listSessions();
  assert.deepEqual(l.map((x) => x.id), [b, a]);
  assert.equal(l[0].n, 2);
  assert.ok(l[0].onizleme.length <= 120);
  const r = w.store.listSessions({ q: 'kuantum' });
  assert.deepEqual(r.map((x) => x.id), [b]);
  assert.match(r[0].snippet, /kuantum/);
  assert.deepEqual(w.store.listSessions({ q: 'lineer' }).map((x) => x.id), [a]);
  assert.equal(w.store.listSessions({ q: 'yokyokyok' }).length, 0);
  assert.equal(w.store.listSessions({ q: '100%' }).length, 0, 'joker karakter kaçar');
  w.store.pinSession(a, true);
  assert.deepEqual(w.store.listSessions().map((x) => x.id), [a, b]);
  w.store.archiveSession(a, true);
  assert.deepEqual(w.store.listSessions().map((x) => x.id), [b]);
  assert.deepEqual(w.store.listSessions({ arsiv: true }).map((x) => x.id), [a]);
});

test('oturum: archiveIdle sabit ve aktif oturumu atlar; gün 0 hiçbir şey yapmaz', () => {
  const w = world();
  w.msg('sahip', 'eski bir'); const a = w.store.activeSession().id;
  w.store.newSession(); w.msg('sahip', 'eski iki (sabit)'); const b = w.store.activeSession().id;
  w.store.newSession(); w.msg('sahip', 'eski üç'); const c = w.store.activeSession().id;
  w.store.pinSession(b, true);
  w.at(40 * D);
  w.store.newSession(); w.msg('sahip', 'taze'); const d = w.store.activeSession().id;
  assert.equal(w.store.archiveIdle(0), 0);
  assert.equal(w.store.archiveIdle(30), 2, 'a ve c');
  assert.deepEqual(w.store.listSessions({ arsiv: true }).map((x) => x.id).sort(), [a, c].sort());
  assert.deepEqual(w.store.listSessions().map((x) => x.id).sort(), [b, d].sort());
  w.at(100 * D);
  assert.equal(w.store.archiveIdle(30), 0, 'b sabit, d aktif');
});

test('oturum: dışa aktarma Markdown verir', () => {
  const w = world();
  w.msg('sahip', 'selam');
  w.msg('seneschal', 'merhaba Efe');
  const id = w.store.activeSession().id;
  w.store.renameSession(id, 'Deneme');
  const md = w.store.exportSession(id);
  assert.match(md, /^# Deneme/);
  assert.match(md, /\*\*Sen:\*\* selam/);
  assert.match(md, /\*\*Seneschal:\*\* merhaba Efe/);
  assert.equal(w.store.exportSession(9999), null);
});

test('oturum: web rotaları (liste, yeni, seç, ad, arşiv, sabit, dışa; sil onaysız 400)', async () => {
  const { startWeb } = await import('../src/channels/web.js');
  const w = world();
  w.msg('sahip', 'merhaba dünya');
  const a = w.store.activeSession().id;
  const port = await bosPort();
  const app = {
    store: w.store, bus: new Bus(w.store), gate: { muted: false, permList: () => [] }, mind: w.mind, version: 't', llm: { name: 'x' },
    settings: { get: () => ({ museMinutes: 0 }), view: () => ({}) }, status: { startedAt: Date.now() }, watchedDirs: () => [], dataDir: os.tmpdir(),
  };
  const server = await startWeb({ port, app });
  const call = async (method, p, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'x-seneschal': '1', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { code: r.status, type: r.headers.get('content-type'), text: await r.text() };
  };
  try {
    let r = await call('GET', '/api/oturumlar');
    const list = JSON.parse(r.text);
    assert.equal(list.aktif, a);
    assert.equal(list.oturumlar.length, 1);
    r = await call('POST', '/api/oturum/yeni', {});
    const yeni = JSON.parse(r.text).id;
    assert.notEqual(yeni, a);
    const st = JSON.parse((await call('GET', '/api/state')).text);
    assert.equal(st.oturum.id, yeni);
    assert.deepEqual(st.messages, []);
    await call('POST', '/api/oturum/sec', { id: a });
    assert.equal(JSON.parse((await call('GET', '/api/state')).text).messages.length, 1);
    await call('POST', '/api/oturum/ad', { id: a, baslik: 'Adım' });
    await call('POST', '/api/oturum/sabit', { id: a, on: true });
    r = await call('GET', '/api/oturumlar?q=merhaba');
    const o = JSON.parse(r.text).oturumlar;
    assert.equal(o[0].baslik, 'Adım');
    assert.equal(o[0].sabit, 1);
    r = await call('GET', `/api/oturum/disa?id=${a}`);
    assert.match(r.type, /text\/markdown/);
    assert.match(r.text, /# Adım/);
    r = await call('POST', '/api/oturum/sil', { id: a });
    assert.equal(r.code, 400);
    assert.ok(w.store.listSessions().some((x) => x.id === a), 'onaysız silinmedi');
    r = await call('POST', '/api/oturum/arsiv', { id: a, on: true });
    assert.equal(r.code, 200);
    r = await call('POST', '/api/oturum/sil', { id: a, onay: true });
    assert.equal(r.code, 200);
    assert.ok(!w.store.listSessions({ arsiv: true }).some((x) => x.id === a));
  } finally { server.close(); }
});

test('K2: cevap, sorunun sorulduğu oturuma yazılır (model düşünürken oturum değişse de)', async () => {
  const w = world();
  w.msg('seneschal', 'selam'); // oturum A
  const A = w.store.activeSession().id;
  w.llm.chat = async () => { w.store.newSession(); return { content: 'A cevabı', toolCalls: [] }; };
  await w.mind.hear('A sorusu');
  const B = w.store.activeSession().id;
  assert.notEqual(A, B);
  assert.ok(w.store.sessionMessages(A, 50).some((m) => m.role === 'seneschal' && m.text === 'A cevabı'), 'cevap A oturumunda');
  assert.ok(!w.store.sessionMessages(B, 50).some((m) => m.text === 'A cevabı'), 'B oturumuna düşmedi');
});

test('K2: model kapalıyken kuyruğa giren soru dönünce kendi oturumuna cevaplanır, bağlam o oturumdan kurulur', async () => {
  const w = world();
  w.msg('seneschal', 'selam');
  const A = w.store.activeSession().id;
  w.llm.chat = async () => { throw new Error('fetch failed'); };
  await w.mind.hear('A sorusu');
  w.store.newSession();
  w.msg('sahip', 'B konusu gizli');
  const B = w.store.activeSession().id;
  assert.notEqual(A, B);
  const seen = [];
  w.llm.chat = async (req) => { seen.push(req); return { content: 'geç cevap', toolCalls: [] }; };
  w.mind.tick = async () => {};
  await w.mind.resume();
  assert.ok(w.store.sessionMessages(A, 50).some((m) => m.text === 'geç cevap'), 'cevap A oturumunda');
  assert.ok(!w.store.sessionMessages(B, 50).some((m) => m.text === 'geç cevap'));
  assert.ok(!JSON.stringify(seen[0].messages).includes('B konusu gizli'), 'bağlam B den değil');
  assert.ok(JSON.stringify(seen[0].messages).includes('A sorusu'));
});

test('K2: soru oturumu silinmişse cevap aktif oturuma düşer', async () => {
  const w = world();
  w.msg('seneschal', 'selam');
  const A = w.store.activeSession().id;
  w.llm.chat = async () => { w.store.newSession(); w.store.deleteSession(A); return { content: 'cevap', toolCalls: [] }; };
  await w.mind.hear('soru');
  const act = w.store.activeSession().id;
  assert.ok(w.store.sessionMessages(act, 50).some((m) => m.text === 'cevap'));
});

test('K5: aktiften ayrılırken boş oturum silinir; listede boş pasif oturum görünmez', () => {
  const w = world();
  w.msg('sahip', 'a'); const A = w.store.activeSession().id;
  const B = w.store.newSession().id;
  w.store.selectSession(A);
  assert.equal(w.store.getSession(B), null, 'boş B silindi');
  const C = w.store.newSession().id;
  w.store.renameSession(C, 'Elle adlı');
  w.store.selectSession(A);
  assert.ok(w.store.getSession(C), 'elle adlı boş oturum silinmez');
  assert.ok(!w.store.listSessions().some((x) => x.id === C), 'ama pasif boş oturum listelenmez');
  const D = w.store.newSession().id;
  w.store.pinSession(D, true);
  w.store.selectSession(A);
  assert.ok(w.store.getSession(D), 'sabit silinmez');
});

test('K5: arşivleme/seçme döngüleri boş oturum biriktirmez', () => {
  const w = world();
  w.msg('sahip', 'a');
  for (let i = 0; i < 5; i++) {
    const cur = w.store.activeSession().id;
    w.store.archiveSession(cur, true);
    w.store.newSession();
    w.store.selectSession(cur);
  }
  const n = w.store.db.prepare('SELECT COUNT(*) n FROM oturumlar').get().n;
  assert.equal(n, 1, 'yalnız a kaldı');
});

// 2026-12-11: eskiden kendiliginden mesaj yeni oturum acmiyordu; 6 gun sonraki durtme eski sohbete yazildi ve
// sahibin cevabi oraya yapisti. Artik acar (cevap acmaz; bkz. asagidaki test)
test('U1: 3 saatten eski aktif oturumda sahibin mesajı yeni oturum açar; kendiliğinden mesaj da açar', () => {
  const w = world();
  w.msg('sahip', 'ilk'); const A = w.store.activeSession().id;
  w.at(4 * H);
  w.msg('seneschal', 'proaktif not');
  assert.notEqual(w.store.activeSession().id, A, 'kendiliğinden mesaj yeni oturumda');
  w.at(8 * H);
  const m = w.msg('sahip', 'yeni gün', 'web'); // panel (telegram artık kendi oturumunu açar)
  const B = w.store.activeSession().id;
  assert.notEqual(A, B);
  assert.equal(m.oturum, B);
  w.at(8 * H + 3600e3);
  w.msg('sahip', 'devam');
  assert.equal(w.store.activeSession().id, B, '3 saatten yeni: aynı oturum');
});

test('U1: elle seçimden sonraki 3 saatte otomatik yeni oturum açılmaz, sonra açılır', () => {
  const w = world();
  w.msg('sahip', 'eski'); const A = w.store.activeSession().id;
  w.at(1 * H); w.store.newSession(); w.msg('sahip', 'b');
  w.at(10 * H); w.store.selectSession(A);
  w.at(12 * H); w.msg('sahip', 'hala A');
  assert.equal(w.store.activeSession().id, A);
  w.at(16 * H); w.msg('sahip', 'artık yeni');
  assert.notEqual(w.store.activeSession().id, A);
});

test('P-60: seçilmiş eski oturumda bağlama en fazla 60 mesaj girer', () => {
  const w = world();
  for (let i = 0; i < 100; i++) w.msg(i % 2 ? 'seneschal' : 'sahip', `m${i}`);
  const A = w.store.activeSession().id;
  w.at(10 * H); w.store.newSession(); w.msg('sahip', 'x');
  w.at(11 * H); w.store.selectSession(A);
  const ms = currentSession(w.store).messages;
  assert.equal(ms.length, 60);
  assert.equal(ms.at(-1).text, 'm99');
});

// Efe'nin kurulumu (2026-12-11): 6 gun sonraki kendiliginden durtme eski sohbete yazildi, sahibin cevabi da oraya yapisti
test('kendiliginden mesaj uzun aradan sonra yeni sohbet acar; cevap ve secili sohbet acmaz', () => {
  const store = openDb(':memory:');
  let now = T0;
  store.now = () => now;
  const eski = store.addMessage({ role: 'sahip', text: 'merhaba', channel: 'web' }).oturum;
  now += 6 * D;
  const durtme = store.addMessage({ role: 'seneschal', text: 'hatırlatma', channel: 'mesaj', urgency: 'normal' }).oturum;
  assert.notEqual(durtme, eski, 'durtme yeni sohbette');
  now += 2 * 60e3;
  assert.equal(store.addMessage({ role: 'sahip', text: 'tamam', channel: 'web' }).oturum, durtme, 'cevap durtmenin sohbetinde');
  now += 5 * H;
  assert.equal(store.addMessage({ role: 'seneschal', text: 'geç cevap', channel: 'web', urgency: 'cevap' }).oturum, durtme, 'cevap acmaz');
  store.selectSession(eski);
  now += 60e3;
  assert.equal(store.addMessage({ role: 'seneschal', text: 'not', channel: 'mesaj', urgency: 'normal' }).oturum, eski, 'sahibin sectigi sohbet bolunmez');
});
