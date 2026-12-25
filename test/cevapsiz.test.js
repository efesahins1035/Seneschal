import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import * as B from '../src/mind/beklenti.js';
import { tools, slaytHtml, slaytGorselleri, gorselSkoru } from '../src/hands/tools.js';
import { secAraclar } from '../src/mind/arac-secimi.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';

const SAAT = 3600e3;

function kur(t0 = Date.parse('2026-11-02T09:00:00Z')) {
  const store = openDb(':memory:');
  let t = t0;
  store.now = () => t;
  const bus = new Bus(store);
  const olaylar = [];
  bus.on('event', (ev) => { olaylar.push(ev); B.olayGeldi(store, ev); });
  return { store, bus, olaylar, ileri: (ms) => { t += ms; } };
}

test('cevap beklentisi: sahibi yazmazsa süre dolunca cevapsiz olayı doğar, yapılacak iş metinde', () => {
  const { store, bus, olaylar, ileri } = kur();
  const id = B.cevapBekle(store, { mesaj: 'Giriş slaytları bu akşam teslim, daha başlamadın.', yapacagim: 'giriş slaytlarının taslağını hazırlarım', son: store.now() + 3 * SAAT });
  // Başka bir kaynaktan gelen, aynı kelimeleri taşıyan olay kapatmaz
  bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'slaytları atın', data: { kimden: 'Grup' } });
  assert.equal(B.getir(store, id).durum, 'bekliyor');
  ileri(3 * SAAT + 1);
  B.denetle(store, bus);
  assert.equal(B.getir(store, id).durum, 'gelmedi');
  const ev = olaylar.find((e) => e.source === 'beklenti' && e.kind === 'cevapsiz');
  assert.ok(ev);
  assert.match(ev.text, /taslağını hazırlarım/);
  assert.match(ev.text, /Başkasına dokunan/);
});

test('cevap beklentisi: sahibi herhangi bir kanaldan yazınca kapanır, kendiliğinden iş yapılmaz', () => {
  const { store, bus, olaylar, ileri } = kur();
  const id = B.cevapBekle(store, { mesaj: 'Sunum yarın.', yapacagim: 'taslak hazırlarım', son: store.now() + SAAT });
  bus.publish({ source: 'telegram', kind: 'sahip_mesaji', text: 'tamam bakıyorum' });
  assert.equal(B.getir(store, id).durum, 'geldi');
  ileri(2 * SAAT);
  B.denetle(store, bus);
  assert.equal(olaylar.filter((e) => e.kind === 'cevapsiz').length, 0);
});

test('sahibine_soyle: cevapsizsa verilince beklenti açılır; sahibin turunda açılmaz', async () => {
  const { store } = kur();
  const soyle = tools.find((t) => t.name === 'sahibine_soyle');
  const say = async () => ({});
  const out = await soyle.run({ mesaj: 'Marketing 210 giriş slaytların bu akşam teslim; daha başlamadın.', cevapsizsa: 'giriş slaytlarının taslağını hazırlarım', bekleme: '2 saat' }, { say, trigger: 'olay', event: { source: 'whatsapp', kind: 'mesaj' }, gate: { store }, store });
  assert.match(out, /Cevapsız kalırsa/);
  const acik = B.bekleyenler(store).filter((b) => b.tur === 'cevap');
  assert.equal(acik.length, 1);
  assert.ok(Math.abs(acik[0].son - (store.now() + 2 * SAAT)) < 60e3);
  await soyle.run({ mesaj: 'Tamam.', cevapsizsa: 'bir şey yaparım' }, { say, trigger: 'sahip', gate: { store }, store });
  assert.equal(B.bekleyenler(store).filter((b) => b.tur === 'cevap').length, 1);
});

test('taslak_yaz: sunum Belgeler\\Seneschal altına yeni HTML deste olarak yazılır, üstüne yazmaz', async () => {
  const ev = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-taslak-'));
  const eski = os.homedir;
  os.homedir = () => ev;
  try {
    const t = tools.find((x) => x.name === 'taslak_yaz');
    const icerik = '# Neden kısa video\n- Akışa uyar\n---\n# Örnek\n- Bir reklam <script>';
    const a = await t.run({ ad: 'Intro slides', tur: 'sunum', icerik });
    const b = await t.run({ ad: 'Intro slides', tur: 'sunum', icerik });
    assert.match(a, /2 slayt/);
    const dosyalar = fs.readdirSync(path.join(ev, 'Documents', 'Seneschal'));
    assert.equal(dosyalar.length, 2);
    assert.notEqual(a, b);
    const html = fs.readFileSync(path.join(ev, 'Documents', 'Seneschal', 'Intro slides.html'), 'utf8');
    assert.match(html, /<h1>Neden kısa video<\/h1>/);
    assert.match(html, /<li>Bir reklam &lt;script&gt;<\/li>/);
  } finally { os.homedir = eski; fs.rmSync(ev, { recursive: true, force: true }); }
});

test('slaytHtml: ilk slayt kapak, madde ve kalın yazı, tek cümle büyük, numara başlıktan düşer; boş slayt atlanır', () => {
  const h = slaytHtml('x', '# Kapak\nalt satır\n\n---\n\n---\n# 2. Neden\n- **b** c\n---\n# Özet\nTek cümle.');
  assert.equal((h.match(/<section/g) || []).length, 3);
  assert.match(h, /<section class="kapak">.*<h1>Kapak<\/h1>.*alt satır/s);
  assert.match(h, /<h2>Neden<\/h2>/);
  assert.match(h, /<li><b>b<\/b> c<\/li>/);
  assert.match(h, /<section class="soz">.*<blockquote>Tek cümle.<\/blockquote>/s);
});

test('araç seçimi: cevapsiz olayında taslak_yaz listede', () => {
  const { secili } = secAraclar(tools, { trigger: 'olay', olaylar: [{ source: 'beklenti', kind: 'cevapsiz', text: 'Cevap gelmedi' }] });
  assert.ok(secili.some((t) => t.name === 'taslak_yaz'));
});

test('sahibine_soyle: açık gündem işine bağlı kendiliğinden hatırlatma cevap beklentisi açar; sessiz not ve alakasız mesaj açmaz', async () => {
  const { store } = kur();
  const t0 = store.now();
  store.db.prepare("INSERT INTO agenda(ts, updated, title, due, status) VALUES (?, ?, 'Marketing 210 slaytlarını gönder', ?, 'acik')").run(t0, t0, t0 + 4 * SAAT);
  const soyle = tools.find((t) => t.name === 'sahibine_soyle');
  const ctx = { say: async () => ({}), trigger: 'olay', event: { source: 'whatsapp', kind: 'mesaj' }, gate: { store }, store };
  await soyle.run({ mesaj: 'Kargon yolda, yarın gelir.' }, ctx);
  await soyle.run({ mesaj: 'Marketing 210 slaytları bu akşam gruba gidecek.', aciliyet: 'sessiz' }, ctx);
  assert.equal(B.bekleyenler(store).filter((b) => b.tur === 'cevap').length, 0);
  const out = await soyle.run({ mesaj: 'Marketing 210 slaytlarını bu akşam gruba göndermen gerekiyor; giriş kısmına daha başlamadın.' }, ctx);
  assert.match(out, /Cevapsız kalırsa/);
  const [b] = B.bekleyenler(store).filter((x) => x.tur === 'cevap');
  // İşin vaktine 4 saat var: yarısı (2 saat) beklenir
  assert.ok(Math.abs(b.son - (t0 + 2 * SAAT)) < 60e3);
  // Takip turunda yeni takip açılmaz
  await soyle.run({ mesaj: 'Marketing 210 giriş slaytlarının taslağını hazırladım, Belgeler\\Seneschal içinde.' }, { ...ctx, event: { source: 'beklenti', kind: 'cevapsiz' } });
  assert.equal(B.bekleyenler(store).filter((x) => x.tur === 'cevap').length, 1);
});

test('zihin: cevapsiz olayı dikkatten geçmeden düşünülür; taslağı yazıp söylemeyi unutursa karar metni sahibine gider', async () => {
  const ev = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-taslak-'));
  const eski = os.homedir;
  os.homedir = () => ev;
  try {
    const store = openDb(':memory:');
    seedMemory(store);
    nameSelf(store, 'Atlas', 'test');
    const bus = new Bus(store);
    const said = [];
    const say = async (text, o = {}) => { said.push({ text, ...o }); store.addMessage({ role: 'seneschal', text, channel: 'x', urgency: o.urgency }); };
    const script = [
      { content: '', toolCalls: [{ id: 'c1', name: 'taslak_yaz', args: { ad: 'Intro', tur: 'sunum', icerik: '# Neden kısa video\n- Akışa uyar' } }] },
      { content: 'Giriş slaytlarının taslağını hazırladım: Belgeler\\Seneschal\\Intro.html.', toolCalls: [] },
    ];
    const calls = [];
    const llm = { name: 'sahte', async chat(req) { calls.push(req); return { content: '', toolCalls: [], ...(script.shift() || { content: 'tamam' }) }; } };
    const mind = new Mind({ store, bus, llm, gate: new Gate({ store, say }), say, tickMs: 1e9 });
    const id = B.cevapBekle(store, { mesaj: 'Slaytlar bu akşam teslim.', yapacagim: 'taslak hazırlarım', son: Date.now() - 1000 });
    await mind.tick();
    assert.equal(B.getir(store, id).durum, 'gelmedi');
    assert.ok(!calls.some((c) => /"onem"|dusun/.test(String(c.messages?.[0]?.content || '')) && c.deep === false), 'dikkat modeline gitmedi');
    assert.ok(fs.existsSync(path.join(ev, 'Documents', 'Seneschal', 'Intro.html')));
    assert.ok(said.some((m) => /taslağını hazırladım/.test(m.text)), 'yapılan iş sahibine söylendi');
  } finally { os.homedir = eski; fs.rmSync(ev, { recursive: true, force: true }); }
});

test('slayt görselleri: yerel görsel ve adres gömülür; bulunamayan satır düşer; görselli slayt iki sütun olur', async () => {
  const ev = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-gorsel-'));
  const eski = os.homedir;
  os.homedir = () => ev;
  try {
    const png = path.join(ev, 'a.png');
    fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
    const getir = async (u) => { if (u.includes('yok')) throw new Error('404'); return 'data:image/png;base64,QUJD'; };
    const md = `# Kapak\n---\n# Bir\n- madde\n![yerel](${png})\n---\n# İki\n![uzak](https://ornek.test/a.png)\n---\n# Üç\n![kayıp](https://ornek.test/yok.png)\n- madde`;
    const g = await slaytGorselleri(md, { getir });
    assert.equal(g.bulunan, 2);
    assert.deepEqual(g.bulunamayan, ['kayıp']);
    assert.ok(!g.md.includes('yok.png'));
    const h = slaytHtml('x', g.md);
    assert.match(h, /<section class="iki">.*<img src="data:image\/png;base64,iVBOR/s);
    assert.match(h, /<section class="tam">.*<h2>İki<\/h2>/s);
    // Adres düz metin olarak sızmaz; görsel olmayan dosya gömülmez
    fs.writeFileSync(path.join(ev, 'b.txt'), 'x');
    const t = await slaytGorselleri(`![metin](${path.join(ev, 'b.txt')})`, { getir });
    assert.equal(t.bulunan, 0);
  } finally { os.homedir = eski; fs.rmSync(ev, { recursive: true, force: true }); }
});

test('slaytHtml: kısa maddeler kart, art arda gelen metin slaytı iki sütun; alt çubukta dosya adı değil kapak başlığı', () => {
  const md = '# Kısa Video Neden İşe Yarar\nGiriş\n---\n# Bir\n- kısa bir\n- kısa iki\n---\n# İki\n- üç\n- dört\n---\n# Üç\n- çok uzun bir madde ki kart olamaz '.concat('x'.repeat(120), '\n- ikinci');
  const h = slaytHtml('Dosya_Adi_v2', md);
  assert.match(h, /<section class="kart">.*<h2>Bir<\/h2><ul class="kartlar"><li><span class="kn">01<\/span>kısa bir/s);
  assert.match(h, /<section class="bol">.*<h2>İki<\/h2>/s);
  assert.match(h, /<section class="bol">.*<h2>Üç<\/h2>/s);
  assert.match(h, /<span class="ad">Kısa Video Neden İşe Yarar<\/span>/);
  assert.ok(!h.includes('Dosya_Adi_v2'));
});

test('slayt görseli araması: kısaltılmış sorgudan gelen alakasız fotoğraf seçilmez; uygun yoksa slayt görselsiz kalır', async () => {
  const asker = { url: 'https://ornek.test/asker.jpg', title: '190103-Z-A3538-1001', width: 3000, tags: [{ name: 'army' }, { name: 'ceremony' }] };
  const konser = { url: 'https://ornek.test/konser.jpg', title: 'Fans film concert with smart phones', width: 1024, tags: [{ name: 'smartphone' }, { name: 'video' }, { name: 'recording' }] };
  assert.equal(gorselSkoru('gen z scrolling short video feed', asker), 0);
  assert.ok(gorselSkoru('teenager filming video smartphone', konser) >= 3);
  const eskiFetch = globalThis.fetch;
  const sorgular = [];
  const getir = async (u) => `data:image/jpeg;base64,${Buffer.from(u).toString('base64')}`;
  try {
    // Uzun sorgu boş döner; kısaltılmış sorguda önce yüksek çözünürlüklü alakasız, sonra alakalı sonuç gelir
    globalThis.fetch = async (u) => { const q = new URL(u).searchParams.get('q'); sorgular.push(q); return { json: async () => ({ results: q.split(' ').length > 3 ? [] : [asker, konser] }) }; };
    const g = await slaytGorselleri('![a](ara: teenager filming vertical video smartphone)', { getir });
    assert.equal(g.bulunan, 1);
    assert.ok(g.md.includes(Buffer.from(konser.url).toString('base64')) && !g.md.includes(Buffer.from(asker.url).toString('base64')));
    assert.ok(sorgular.length >= 2 && sorgular.length <= 5);
    globalThis.fetch = async () => ({ json: async () => ({ results: [asker] }) });
    const y = await slaytGorselleri('# Başlık\n![b](ara: gen z scrolling short video feed)', { getir });
    assert.equal(y.bulunan, 0);
    assert.deepEqual(y.bulunamayan, ['b']);
    assert.ok(!y.md.includes('data:'));
  } finally { globalThis.fetch = eskiFetch; }
});

test('gundem_ekle: önce söylenip sonra gündeme eklenen iş de cevap beklentisi açar; ikinci kez açmaz', async () => {
  const { store } = kur();
  store.addMessage({ role: 'seneschal', text: 'Kira ödemesi bu gece yarısına kadar yapılmalı; ev sahibin hatırlattı.', channel: 'x', urgency: 'normal' });
  const ekle = tools.find((t) => t.name === 'gundem_ekle');
  const out = await ekle.run({ baslik: 'Kira ödemesi', ne_zaman: '+6h' }, { store, trigger: 'olay', gate: { store } });
  assert.match(out, /cevapsız kalırsa/);
  assert.equal(B.bekleyenler(store).filter((b) => b.tur === 'cevap').length, 1);
  await ekle.run({ baslik: 'Kira dekontunu sakla', ne_zaman: '+6h' }, { store, trigger: 'olay', gate: { store } });
  assert.equal(B.bekleyenler(store).filter((b) => b.tur === 'cevap').length, 1);
});

test('kesinti: art arda basarisiz denemede mesajin saati, metni ve gorseli korunur', async () => {
  const { openDb } = await import('../src/core/db.js');
  const { Mind } = await import('../src/mind/index.js');
  const { Gate } = await import('../src/hands/gate.js');
  const store = openDb(':memory:');
  let t = Date.now();
  store.now = () => t;
  let acik = false;
  const istek = [];
  const llm = { name: 'sahte', chat: async (r) => { if (!acik) throw new Error('fetch failed'); istek.push(r); return { content: 'Tamam.', toolCalls: [] }; } };
  const said = [];
  const say = async (m, o = {}) => { said.push(m); store.addMessage({ role: 'seneschal', text: m, channel: o.channel || 'web' }); return {}; };
  const gate = new Gate({ store, say });
  const bus = { ui() {}, publish: (e) => ({ id: store.addEvent({ ...e, ts: t })?.id ?? null, ...e }) };
  const mind = new Mind({ llm, store, gate, bus, say });
  mind.tick = async () => {};
  const yazildi = t;
  await mind.hear('bu fişte ne yazıyor', 'web', { ekler: ['sohbet/fis.png'] });
  for (let i = 0; i < 3; i++) { t += 40 * 60e3; await mind.resume(); }
  assert.deepEqual(store.get('cevapsiz').map((m) => [m.text, m.ts, m.ekler]), [['bu fişte ne yazıyor', yazildi, ['sohbet/fis.png']]]);
  acik = true;
  await mind.resume();
  mind.stopped = true; clearTimeout(mind.yenidenDeneZaman);
  assert.deepEqual(store.get('cevapsiz'), []);
  const son = JSON.stringify(istek[0].messages.at(-1).content);
  assert.equal(son.match(/yazmıştı; o sırada/g)?.length, 1);
  assert.equal(said.at(-1), 'Tamam.');
});
