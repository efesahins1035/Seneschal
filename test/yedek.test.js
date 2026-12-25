// Yedekler: guncellemeden once alinan kopya, ayarlarin yedegi, panelden geri yukleme, bozuk veritabanindan kurtarma.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp, VERSION } from '../src/app.js';
import { openDb } from '../src/core/db.js';
import { nameSelf } from '../src/core/identity.js';
import { gunlukYedek, yedekleriYenile, surumYedegi, yedekListesi, yedekYolu } from '../src/core/yedek.js';

const gecici = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sen-yedek-'));
const temizle = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
const ac = (dir) => createApp({ dataDir: dir, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', WATCH_DIRS: dir, SENESCHAL_AYNA: '0' }, web: false, notify: () => {} });
const oku = (dosya, sql) => { const d = new DatabaseSync(dosya, { readOnly: true }); try { return d.prepare(sql).all(); } finally { d.close(); } };

test('surum degisince eski veri once saklanir; ayni surumde alinmaz; son 3 kalir', () => {
  const dir = gecici();
  try {
    // Eski surumun dosyasi: yeni sutunlar yok, surum isareti yok
    const eski = new DatabaseSync(path.join(dir, 'seneschal.db'));
    eski.exec("CREATE TABLE messages (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'web', urgency TEXT); INSERT INTO messages(ts, role, text) VALUES (1, 'sahip', 'eski söz')");
    eski.close();
    fs.writeFileSync(path.join(dir, 'ayarlar.json'), '{"a":1}');
    const t = Date.parse('2026-12-08T12:00:00+03:00');
    const y = surumYedegi(dir, '1.0.0', t);
    assert.equal(path.basename(y), 'onceki-2026-12-08');
    assert.equal(fs.readFileSync(path.join(y, 'ayarlar.json'), 'utf8'), '{"a":1}');
    openDb(path.join(dir, 'seneschal.db')).db.close(); // yeni surum tabloyu degistirir
    const sutun = (f) => oku(f, 'PRAGMA table_info(messages)').map((x) => x.name);
    assert.ok(sutun(path.join(dir, 'seneschal.db')).includes('oturum'));
    assert.ok(!sutun(path.join(y, 'seneschal.db')).includes('oturum'), 'yedek eski surumun halidir');
    assert.equal(oku(path.join(y, 'seneschal.db'), 'SELECT text FROM messages')[0].text, 'eski söz');
    assert.equal(surumYedegi(dir, '1.0.0', t), null);
    for (const s of ['1.1.0', '1.2.0', '1.3.0', '1.4.0']) surumYedegi(dir, s, t);
    assert.equal(fs.readdirSync(path.join(dir, 'yedekler', 'surum')).length, 3);
    assert.ok(yedekListesi(dir).some((x) => x.tur === 'surum' && x.surum === '1.3.0'));
  } finally { temizle(dir); }
});

test('ilk kurulumda yedek yok, isaret yazilir', () => {
  const dir = gecici();
  try {
    assert.equal(surumYedegi(dir, '1.0.0'), null);
    assert.equal(fs.readFileSync(path.join(dir, 'surum.txt'), 'utf8').trim(), '1.0.0');
    assert.deepEqual(yedekListesi(dir), []);
  } finally { temizle(dir); }
});

test('gunluk yedek ayarlari da alir; unutulan sey surum yedeginde de kalmaz', () => {
  const dir = gecici();
  const store = openDb(path.join(dir, 'seneschal.db'));
  try {
    fs.writeFileSync(path.join(dir, 'ayarlar.json'), '{"a":1}');
    const t = Date.parse('2026-12-08T12:00:00+03:00');
    for (let g = 0; g <= 8; g++) gunlukYedek(store, dir, t + g * 86400e3);
    const ayar = fs.readdirSync(path.join(dir, 'yedekler', 'gunluk')).filter((x) => x.startsWith('ayarlar-')).sort();
    assert.equal(ayar.length, 7);
    assert.equal(ayar.at(-1), 'ayarlar-2026-12-16.json');
    surumYedegi(dir, '2.0.0', t);
    store.now = () => t + 8 * 86400e3;
    yedekleriYenile(store, dir);
    assert.deepEqual(yedekListesi(dir).map((x) => x.id), ['gunluk/seneschal-2026-12-16.db']);
  } finally { store.db.close(); temizle(dir); }
});

test('geri yukleme: o gune doner, su anki hal kenarda kalir, yetki ve telefon baglantisi degismez, eski isler calismaz', async () => {
  const dir = gecici();
  let app = await ac(dir);
  try {
    nameSelf(app.store, 'Mira', 'test');
    app.store.remember({ kind: 'gercek', subject: 'x', text: 'yedekten önce' });
    const now = Date.now();
    app.store.addIntention({ due: now - 1000, text: 'a', sahibine: 'Suyu kapat.' });
    app.store.addIntention({ due: now - 1000, text: 'b', sahibine: 'İlacını al.', tekrar: 'gunluk' });
    app.store.addIntention({ due: now + 3600e3, text: 'c', sahibine: 'Toplantı.' });
    app.store.addAction({ tool: 'baskasina_mesaj', args: {}, tier: 'onay', status: 'onay_bekliyor' });
    gunlukYedek(app.store, dir);
    app.store.remember({ kind: 'gercek', subject: 'y', text: 'yedekten sonra' });
    app.store.set('telegram_owner', 7);
    app.gate.setPerm('baskasina_mesaj', 'sor');
    const [y] = app.yedekler();
    assert.equal(y.tur, 'gunluk');
    assert.throws(() => app.geriYukle('../seneschal.db'), /bulunamadı/);
    const kenar = app.geriYukle(y.id);
    const metin = () => app.store.allMemories().map((m) => m.text);
    assert.ok(metin().includes('yedekten önce'));
    assert.ok(!metin().includes('yedekten sonra'));
    assert.equal(app.store.get('telegram_owner'), 7);
    assert.equal(app.gate.perms().baskasina_mesaj, 'sor');
    assert.equal(app.store.dueIntentions().length, 0, 'gecmis hatirlatma topluca gitmez');
    assert.deepEqual(app.store.openIntentions().map((i) => i.sahibine).sort(), ['Toplantı.', 'İlacını al.']);
    assert.equal(app.store.db.prepare("SELECT COUNT(*) n FROM actions WHERE status = 'onay_bekliyor'").get().n, 0);
    // Geri yukleme de geri alinabilir
    assert.match(kenar, /-geri$/);
    const once = app.yedekler().find((x) => x.tur === 'geri');
    app.geriYukle(once.id);
    assert.ok(metin().includes('yedekten sonra'));
    assert.ok(!fs.existsSync(path.join(dir, 'yedekler', 'geri.tmp')));
  } finally { await app.stop?.(); temizle(dir); }
});

test('bozuk veritabani: son yedekten acilir ve bozuk dosya saklanir; yedek yoksa hata verir, dosyaya dokunmaz', async () => {
  const dir = gecici();
  let app = null;
  try {
    fs.writeFileSync(path.join(dir, 'seneschal.db'), 'x'.repeat(8192));
    await assert.rejects(ac(dir), /not a database|malformed/i);
    assert.equal(fs.readFileSync(path.join(dir, 'seneschal.db'), 'utf8').length, 8192);
    fs.rmSync(path.join(dir, 'seneschal.db'));
    app = await ac(dir);
    app.store.remember({ kind: 'gercek', subject: 'x', text: 'sağlam anı' });
    const eski = Date.now() - 3 * 3600e3;
    app.store.db.prepare("INSERT INTO intentions (ts, due, text, sahibine) VALUES (?, ?, 'ilaç', 'İlacını al')").run(eski, eski);
    gunlukYedek(app.store, dir);
    await app.stop(); app = null;
    for (const f of ['seneschal.db-wal', 'seneschal.db-shm']) fs.rmSync(path.join(dir, f), { force: true });
    fs.writeFileSync(path.join(dir, 'seneschal.db'), 'x'.repeat(8192));
    app = await ac(dir);
    assert.ok(app.store.allMemories().some((m) => m.text === 'sağlam anı'));
    assert.equal(app.store.dueReminders().length, 0, 'yedekten sonraki günlerin hatırlatmaları topluca çalmaz');
    const bozuk = fs.readdirSync(path.join(dir, 'yedekler')).find((x) => x.endsWith('-bozuk'));
    assert.ok(fs.existsSync(path.join(dir, 'yedekler', bozuk, 'seneschal.db')));
    assert.ok(!app.yedekler().some((x) => x.id.includes('bozuk')), 'bozuk dosya geri yuklenecekler arasinda gorunmez');
  } finally { await app?.stop?.(); temizle(dir); }
});

test('bozuk ayar dosyasi son yedekten doner', async () => {
  const dir = gecici();
  let app = await ac(dir);
  try {
    app.settings.update({ pulseMinutes: 45 });
    gunlukYedek(app.store, dir);
    await app.stop(); app = null;
    fs.writeFileSync(path.join(dir, 'ayarlar.json'), '{"pulseMin');
    app = await ac(dir);
    assert.equal(app.settings.get().pulseMinutes, 45);
    assert.ok(fs.existsSync(path.join(dir, 'ayarlar.json.bozuk')));
    assert.equal(fs.readFileSync(path.join(dir, 'surum.txt'), 'utf8').trim(), VERSION);
  } finally { await app?.stop?.(); temizle(dir); }
});

test('yedek yolu yalniz listeden', () => {
  const dir = gecici();
  try { for (const id of ['', 'gunluk/../../x', 'surum']) assert.throws(() => yedekYolu(dir, id), /bulunamadı/); } finally { temizle(dir); }
});
