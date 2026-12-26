// Seneschal'in tek kalici deposu: olaylar, hafiza, eylemler, niyetler, konusma, durum.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { ayar } from './ayar.js';
import { TZ } from './zaman.js';
import { vitality, promote } from '../memory/index.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL,
  text TEXT NOT NULL, data TEXT, salience REAL, why TEXT,
  status TEXT NOT NULL DEFAULT 'yeni'            -- yeni | not_edildi | dusunuldu | hata | sus_bekliyor
);
CREATE INDEX IF NOT EXISTS events_status ON events(status, ts);

CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL,
  kind TEXT NOT NULL,                            -- gercek | kisi | iliski | aliskanlik | tercih | tepki | olay
  subject TEXT NOT NULL DEFAULT '', text TEXT NOT NULL,
  weight REAL NOT NULL DEFAULT 1, core INTEGER NOT NULL DEFAULT 0
);
CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(subject, text, content='memories', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER IF NOT EXISTS mem_ai AFTER INSERT ON memories BEGIN
  INSERT INTO memories_fts(rowid, subject, text) VALUES (new.id, new.subject, new.text); END;
CREATE TRIGGER IF NOT EXISTS mem_ad AFTER DELETE ON memories BEGIN
  INSERT INTO memories_fts(memories_fts, rowid, subject, text) VALUES ('delete', old.id, old.subject, old.text); END;
CREATE TRIGGER IF NOT EXISTS mem_au AFTER UPDATE ON memories BEGIN
  INSERT INTO memories_fts(memories_fts, rowid, subject, text) VALUES ('delete', old.id, old.subject, old.text);
  INSERT INTO memories_fts(rowid, subject, text) VALUES (new.id, new.subject, new.text); END;

CREATE TABLE IF NOT EXISTS actions (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, event_id INTEGER, tool TEXT NOT NULL, args TEXT NOT NULL,
  tier TEXT NOT NULL, status TEXT NOT NULL,      -- yapildi | golge | onay_bekliyor | reddedildi | engellendi | hata
  reason TEXT, result TEXT, feedback TEXT
);
CREATE INDEX IF NOT EXISTS actions_ts ON actions(ts);

CREATE TABLE IF NOT EXISTS intentions (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, due INTEGER NOT NULL, text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0
);

-- Gundem: Seneschal'in pesinde oldugu acik donguler (sinav, teslim, beklenen cevap...)
CREATE TABLE IF NOT EXISTS agenda (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL,
  title TEXT NOT NULL, due INTEGER, note TEXT,
  status TEXT NOT NULL DEFAULT 'acik'            -- acik | bitti | iptal
);
CREATE INDEX IF NOT EXISTS agenda_open ON agenda(status, due);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'web', urgency TEXT
);

-- Aklindan gecenler: kimse konusmazken kendi ic sesi (bildirim degil)
CREATE TABLE IF NOT EXISTS musings (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, text TEXT NOT NULL);

-- Konusmalar: sahibiyle konusmanin zamana gore bolumleri ve kendi ozetleri (bkz. mind/sessions.js)
CREATE TABLE IF NOT EXISTS konusmalar (id INTEGER PRIMARY KEY, start INTEGER NOT NULL, "end" INTEGER NOT NULL, n INTEGER NOT NULL, ozet TEXT NOT NULL);

-- Sohbet oturumlari: arayuzdeki sohbet listesi + gecmis penceresi. Uzun hafiza (memories, konusmalar, ozet) oturumlara bolunmez.
CREATE TABLE IF NOT EXISTS oturumlar (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, updated INTEGER NOT NULL,
  baslik TEXT, baslik_kaynak TEXT NOT NULL DEFAULT 'oto',   -- oto | sahip
  arsiv INTEGER NOT NULL DEFAULT 0, sabit INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT);

-- Wards: Seneschal'in kurdugu ekranlarin tarifleri (bkz. docs/WARD.md). kayitli=0 gecici (sohbette), 1 Wards sekmesinde.
CREATE TABLE IF NOT EXISTS wards (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL,
  ad TEXT NOT NULL, tarif TEXT NOT NULL, kayitli INTEGER NOT NULL DEFAULT 0,
  kaynak TEXT NOT NULL DEFAULT 'seneschal',      -- seneschal | paylasilan
  silindi INTEGER                                -- Seneschal sildiyse zaman (7 gun sonra temizlenir)
);
`;

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // Bozuk dosyada tutamac acik kalmasin: Windows'ta kurtarma dosyayi tasiyamaz (bkz. core/yedek.js)
  try { return hazirla(db); } catch (e) { try { db.close(); } catch { /* zaten kapali */ } throw e; }
}

function hazirla(db) {
  // Turkce arama katlamasi: SQLite LIKE yalniz ASCII harfleri esler (I/i/İ/ı farki)
  db.function('tr_sade', { deterministic: true }, (v) => (v == null ? null : trSade(v)));
  db.function('tr_fold', { deterministic: true }, (v) => (v == null ? null : trFold(v)));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  // Sonradan eklenen sutunlar (eski veritabanlari icin)
  try { db.exec('ALTER TABLE messages ADD COLUMN meta TEXT'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE messages ADD COLUMN oturum INTEGER'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE oturumlar ADD COLUMN kanal TEXT'); } catch { /* zaten var; NULL = panel */ }
  // Hafiza sonumu (bkz. memory/index.js): ilk/son gorulme, tekrar, farkli gun sayisi, yerlesme durumu
  for (const c of ['ilk_ts INTEGER', 'son_gorulme INTEGER', 'tekrar INTEGER DEFAULT 1', 'gun_sayisi INTEGER DEFAULT 1', 'son_gun TEXT',
    "durum TEXT DEFAULT 'gecici'", 'kaynak TEXT', 'cekirdek_aday INTEGER DEFAULT 0']) {
    try { db.exec('ALTER TABLE memories ADD COLUMN ' + c); } catch { /* zaten var */ }
  }
  // Sahibine gorunen kisa ozet ("sen" dilinde); yoksa sunucu metnin ilk cumlesinden uretir
  try { db.exec('ALTER TABLE intentions ADD COLUMN ozet TEXT'); } catch { /* zaten var */ }
  // Sahibin istedigi hatirlatma: o saatte metin modelsiz gider (sahibine), istenirse tekrar eder (gunluk | haftalik)
  try { db.exec('ALTER TABLE intentions ADD COLUMN sahibine TEXT'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE intentions ADD COLUMN tekrar TEXT'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE intentions ADD COLUMN bitis INTEGER'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE agenda ADD COLUMN ozet TEXT'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE musings ADD COLUMN konu TEXT'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE musings ADD COLUMN ani_ids TEXT'); } catch { /* zaten var */ }
  // Katlanmis arama sutunlari: LIKE her satirda JS cagirmasin (bkz. trFold)
  try { db.exec('ALTER TABLE messages ADD COLUMN text_fold TEXT'); } catch { /* zaten var */ }
  try { db.exec('ALTER TABLE oturumlar ADD COLUMN baslik_fold TEXT'); } catch { /* zaten var */ }
  // Proje: sohbetin ait oldugu is/konu (kenar cubugunda gruplanir). Kaynak 'oto' (Seneschal) | 'sahip' (sahibi tasidi)
  try { db.exec('ALTER TABLE oturumlar ADD COLUMN proje TEXT'); } catch { /* zaten var */ }
  try { db.exec("ALTER TABLE oturumlar ADD COLUMN proje_kaynak TEXT NOT NULL DEFAULT 'oto'"); } catch { /* zaten var */ }
  migrateFold(db);
  migrateMemories(db);
  // Eski dersler baslik olarak yalniz yonunu tasiyordu ("olumsuz"); okunur bir baslik olur
  try { db.exec("UPDATE memories SET subject = CASE subject WHEN 'olumsuz' THEN 'düzeltme' ELSE 'beğeni' END WHERE kind = 'tepki' AND subject IN ('olumsuz', 'olumlu')"); } catch { /* arama dizini sonra esitlenir */ }
  db.exec('CREATE INDEX IF NOT EXISTS messages_oturum ON messages(oturum, id)');
  // Son olaylar ve mesajlar her dusuncede ve panelde okunur: dizinsiz butun gecmis taraniyordu (120 bin olayda 100 ms)
  db.exec('CREATE INDEX IF NOT EXISTS events_ts ON events(ts); CREATE INDEX IF NOT EXISTS messages_ts ON messages(ts)');
  const store = new Store(db);
  store.migrateSessions();
  return store;
}

// Katlanmis sutunu bos olan eski satirlar bir kez doldurulur (idempotent: dolu satira dokunmaz)
function migrateFold(db) {
  const doldur = (tablo, kaynak, hedef) => {
    const bos = db.prepare(`SELECT id, ${kaynak} AS v FROM ${tablo} WHERE ${hedef} IS NULL AND ${kaynak} IS NOT NULL`).all();
    if (!bos.length) return;
    const up = db.prepare(`UPDATE ${tablo} SET ${hedef} = ? WHERE id = ?`);
    db.exec('BEGIN');
    try { for (const r of bos) up.run(trFold(r.v), r.id); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  doldur('messages', 'text', 'text_fold');
  doldur('oturumlar', 'baslik', 'baslik_fold');
}

// Eski kayitlar: ilk_ts bos olanlar bir kez goc eder. Cekirdek ve tepki dersleri yerlesik, digerleri gecici baslar.
function migrateMemories(db) {
  const eski = db.prepare('SELECT id, ts, updated, core, kind FROM memories WHERE ilk_ts IS NULL').all();
  if (!eski.length) return;
  const goc = Date.now(); // non-core eski kayitlar: son_gorulme = goc ani (yumusak inis; ilk_ts gercek kalir)
  const up = db.prepare('UPDATE memories SET ilk_ts = ?, son_gorulme = ?, tekrar = 1, gun_sayisi = 1, son_gun = ?, durum = ? WHERE id = ?');
  const calis = () => {
    db.exec('BEGIN');
    try {
      for (const m of eski) {
        const yerlesik = m.core || m.kind === 'tepki';
        const son = yerlesik ? (m.updated || m.ts) : Math.max(m.updated || m.ts, goc);
        up.run(m.ts, son, gunStr(son), yerlesik ? 'yerlesik' : 'gecici', m.id);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  try { calis(); } catch {
    // arama dizini eski kayitlarla uyumsuzsa bir kez yeniden kurulur
    db.exec("INSERT INTO memories_fts(memories_fts) VALUES ('rebuild')");
    calis();
  }
}

// Saat dilimindeki takvim gunu (YYYY-MM-DD)
export const gunStr = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));

const GUN_MS = 86400e3;
const HEMEN_YERLESIK = ['sahip_acik', 'sistem'];
const KAYNAK_RUTBE = { sahip_acik: 4, sistem: 4, sahip_sohbet: 3, cikarim: 2 };
const STOP = new Set(['icin', 'gibi', 'daha', 'cok', 'ama', 'fakat', 'sonra', 'once', 'bunu', 'sunu', 'onu', 'olan', 'oldu', 'diye', 'kadar', 'hala',
  'bugun', 'yarin', 'simdi', 'tamam', 'evet', 'hayir', 'hafta', 'saat', 'nasil', 'neden', 'bence', 'galiba', 'belki', 'sadece', 'biraz',
  'olarak', 'gece', 'sabah', 'aksam', 'ogle', 'dun', 'gun', 'zaman', 'var', 'yok', 'nasilsin', 'merhaba', 'lutfen', 'sey', 'ile', 'veya']);
const sade = (s) => trFold(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const kelimeler = (s, min = 3) => [...new Set((sade(s || '').match(/[\p{L}\p{N}]+/gu) || []).filter((w) => (w.length >= min || /^\d+$/.test(w)) && !STOP.has(w)))];
const sayilar = (s) => (sade(s || '').match(/\d+/g) || []).sort().join(',');
const kok = (w) => w.slice(0, 5);
const benzerlik = (a, b) => {
  if (sayilar(a) !== sayilar(b)) return 0; // farkli sayi/tarih = farkli bilgi
  const A = new Set(kelimeler(a).map(kok)); const B = new Set(kelimeler(b).map(kok));
  if (!A.size || !B.size) return 0;
  let k = 0; for (const x of A) if (B.has(x)) k++;
  return k / (A.size + B.size - k);
};
// Kisa kayit uzun olanin icinde mi: yeni metnin kelimelerinin kaci eskide var ("X adini pek sevmiyor" / "X, asistanin adini sevmiyor ve degismesini istiyor")
const icerilme = (eski, yeni) => {
  if (sayilar(eski) !== sayilar(yeni)) return 0;
  const A = new Set(kelimeler(eski).map(kok)); const B = new Set(kelimeler(yeni).map(kok));
  if (B.size < 3) return 0;
  let k = 0; for (const x of B) if (A.has(x)) k++;
  return k / B.size;
};

// Oturum basligi: kontrol / sifir genislik / bidi karakterleri atilir, bosluklar daralir
export function cleanTitle(s, max = 80) {
  return String(s ?? '').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}
// Ilk sahip mesajindan otomatik baslik: en fazla 60 karakter, kelime sinirinda
// Kurulumun kendi cumlesi sahibin sozu degil: baslik "Tanışma" olur
const DOGUM_BAS = [[/^(Adın ne olmalı\? Adını|Adını ben koydum:)/, 'Tanışma'], [/^(What should your name be\? Pick|I named you:)/, 'First meeting']];
export function autoTitle(text) {
  const ilk = DOGUM_BAS.find(([re]) => re.test(String(text || '')));
  if (ilk) return ilk[1];
  let t = cleanTitle(text, 80);
  if (t.length > 60) {
    t = t.slice(0, 60);
    const sp = t.lastIndexOf(' ');
    if (sp >= 20) t = t.slice(0, sp);
  }
  return t.replace(/[\s,;:.\-–—]+$/u, '');
}

// Bildirimden baslik: ilk anlamli parca, en cok 40 harf ("Hatırlatma: ..." oneki ve virgulden sonrasi atilir; 42.000 ve 17:00 bolunmez)
export function bildirimBasligi(text) {
  const t = cleanTitle(text, 200).replace(/^(hatırlatma|reminder)\s*[:–—-]\s*/iu, '');
  const parca = t.match(/^.{8,}?(?=[,.;:!?]\s|\s[–—-]\s|$)/u)?.[0] || t;
  if (parca.length <= 40) return autoTitle(parca);
  const kes = parca.slice(0, 40), sp = kes.lastIndexOf(' ');
  return `${(sp >= 15 ? kes.slice(0, sp) : kes).replace(/[\s,;:.\-–—]+$/u, '')}…`;
}

// Proje adi: tek satir, en cok 40 harf
export const projeAdi = (s) => cleanTitle(s, 40);
// Metinde bilinen bir projenin adi kelime olarak geciyor mu (en uzun eslesen; 3 harften kisa adlar sayilmaz)
export function projeBul(metin, adlar) {
  const m = ` ${trFold(String(metin || '')).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const aday = adlar.filter((a) => trFold(a).length >= 3).sort((a, b) => b.length - a.length);
  return aday.find((a) => m.includes(` ${trFold(a).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `)) || null;
}

// I/İ/ı/i hepsi i; kalan harfler Turkce kurala gore kucultulur
export const trFold = (s) => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i');
// Arama kutusu icin: "cagri" yazinca "Çağrı" da bulunur
const trSade = (s) => trFold(s).normalize('NFD').replace(/[\u0300-\u036f'’]/g, '');
// Bir metnin kaybedilmemesi gereken ayrintilari: sayilar ve cumle ortasindaki ozel adlar (Sema Hanım, 18.500, Odunpazarı).
// Ekler atilir (Odunpazarı’nın → odunpazarı); yeni metinde kokuyle gecmeyenler "duser". Persona 15: arka plan
// hafiza duzeltmesi ev sahibinin adini ve kirayi kirpti.
export function dusenAyrintilar(eski, yeni) {
  const y = trFold(String(yeni || ''));
  const yRakam = String(yeni || '').replace(/[.,:\s]/g, ''); // 06:00 ile 06:00’da ayni saat
  const out = [];
  for (const cumle of String(eski || '').split(/(?<=[.!?;:])\s+/)) {
    cumle.split(/\s+/).forEach((k, i) => {
      const kok = k.split(/[’'`]/)[0].replace(/[^\p{L}\p{N}.,]/gu, '').replace(/[.,]+$/, '');
      if (!kok || /^(19|20)\d\d$/.test(kok)) return; // yil tek basina ayrinti sayilmaz (gun ve ay kalir)
      if (/^\d[\d.,]*$/.test(kok)) { if (!yRakam.includes(kok.replace(/[.,]/g, ''))) out.push(kok); return; }
      if (i > 0 && /^\p{Lu}/u.test(kok) && kok.length >= 3 && !y.includes(trFold(kok).slice(0, Math.max(3, kok.length - 2)))) out.push(kok);
    });
  }
  return [...new Set(out)];
}

const J = (v) => (v == null ? null : JSON.stringify(v));
const P = (s) => { try { return s == null ? null : JSON.parse(s); } catch { return s; } };

export class Store {
  constructor(db) { this.db = db; this.now = () => Date.now(); }

  // ---------- durum ----------
  get(key, def = null) {
    const r = this.db.prepare('SELECT value FROM state WHERE key = ?').get(key);
    return r ? P(r.value) : def;
  }
  set(key, value) {
    this.db.prepare('INSERT INTO state(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, J(value));
  }

  // ---------- olaylar ----------
  addEvent({ source, kind, text, data = null, ts = this.now() }) {
    const r = this.db.prepare('INSERT INTO events(ts, source, kind, text, data) VALUES (?, ?, ?, ?, ?)').run(ts, source, kind, text, J(data));
    return this.event(Number(r.lastInsertRowid));
  }
  event(id) { return rowEvent(this.db.prepare('SELECT * FROM events WHERE id = ?').get(id)); }
  pendingEvents(limit = 30) {
    return this.db.prepare("SELECT * FROM events WHERE status = 'yeni' ORDER BY ts LIMIT ?").all(limit).map(rowEvent);
  }
  markEvent(id, { status, salience, why }) {
    this.db.prepare('UPDATE events SET status = ?, salience = COALESCE(?, salience), why = COALESCE(?, why) WHERE id = ?')
      .run(status, salience ?? null, why ?? null, id);
  }
  recentEvents(limit = 20) {
    return this.db.prepare('SELECT * FROM events ORDER BY ts DESC, id DESC LIMIT ?').all(limit).map(rowEvent);
  }

  // ---------- hafiza ----------
  // kaynak: 'sahip_acik' (sahibi acikca "bunu hatirla" dedi) | 'sahip_sohbet' | 'olay:<kaynak>' | 'cikarim' | 'sistem' (tohum)
  // Ayni konu+metin ya da cok benzer kayit varsa yenisini yazmaz, mevcut olani pekistirir. core: cekirdek ISTEGI
  // (acik sahip istegi hemen core=1; digerleri aday olur, yerlesince core=1 olur).
  remember(o) { return this.rememberDetay(o).id; }
  // Ayrintili: {id, birlesti, eski}. Bulanik eslesmede yeni bilgi kazanir: metin yeni olanla degisir (istatistikler korunur).
  rememberDetay({ kind = 'gercek', subject = '', text, weight = 1, core = false, kaynak = 'cikarim', ayriTut = null }) {
    const t = this.now();
    const hemen = HEMEN_YERLESIK.includes(kaynak);
    let dup = this.db.prepare('SELECT id, text FROM memories WHERE kind = ? AND subject = ? AND text = ?').get(kind, subject, text);
    if (!dup) {
      // Tepki dersi baska baslikla da gelebilir ("cevap uzunlugu" / "uzun cevaplar"): butun derslerde, ayni konuda daha gevsek esik
      const adaylar = kind === 'tepki'
        ? this.db.prepare("SELECT id, text, subject FROM memories WHERE kind = 'tepki' ORDER BY id DESC LIMIT 200").all()
        : this.db.prepare('SELECT id, text FROM memories WHERE kind = ? AND subject = ? ORDER BY id DESC LIMIT 200').all(kind, subject);
      let en = 0;
      for (const c of adaylar) {
        const esik = kind === 'tepki' ? (c.subject === subject || benzerlik(c.subject, subject) >= 0.5 ? 0.3 : 0.45) : 0.6;
        const sk = benzerlik(c.text, text); if (sk >= esik && sk > en) { en = sk; dup = c; }
      }
      // Ayni baslikta biri digerinin kisa tekrariysa ikinci kayit acilmaz; ayrintili olan metin kalir
      if (!dup && kind !== 'tepki' && subject) {
        const kisa = adaylar.find((c) => icerilme(c.text, text) >= 0.8);
        dup = kisa ? { ...kisa, altKume: true } : adaylar.find((c) => icerilme(text, c.text) >= 0.8) || null;
      }
      if (!dup && kind !== 'tepki') { const [ayni] = this.ayniMetin(kind, subject, text); if (ayni) dup = { ...ayni, altKume: true }; }
    }
    if (dup && ayriTut?.(dup.text)) dup = null; // sahibin kurali: yeni bilgi ustune yazilmaz, ayri kayit olur
    if (dup) {
      // metin farkliysa (olumsuzluk/zitlik dahil) eski metin kalmaz: yeni bilgi kazanir
      // Sahip disindan (olay, ic dusunce) gelen birlesme eski metnin ozel adini ya da sayisini dusuremez: eski metin kalir
      const koru = !String(kaynak).startsWith('sahip') && dup.text !== text && dusenAyrintilar(dup.text, text).length > 0;
      const eski = dup.text !== text && !koru && !dup.altKume ? dup.text : null;
      if (eski !== null) this.db.prepare('UPDATE memories SET text = ?, updated = ? WHERE id = ?').run(text, t, dup.id);
      this.db.prepare('UPDATE memories SET weight = MIN(3, MAX(weight, ?) + 0.2) WHERE id = ?').run(weight, dup.id);
      if (core) this.db.prepare(hemen ? 'UPDATE memories SET core = 1 WHERE id = ?' : 'UPDATE memories SET cekirdek_aday = 1 WHERE id = ?').run(dup.id);
      this.reinforce(dup.id, { now: t, kaynak });
      return { id: dup.id, birlesti: true, eski };
    }
    // Tepki dersi de aday baslar: tek seferlik bir duzeltme kalici kural olmasin; tekrar ederse yerlesir (promote)
    const yerlesik = hemen;
    const r = this.db.prepare(`INSERT INTO memories(ts, updated, kind, subject, text, weight, core, ilk_ts, son_gorulme, tekrar, gun_sayisi, son_gun, durum, kaynak, cekirdek_aday)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?)`)
      .run(t, t, kind, subject, text, weight, core && hemen ? 1 : 0, t, t, gunStr(t), yerlesik ? 'yerlesik' : 'gecici', kaynak, core && !hemen ? 1 : 0);
    return { id: Number(r.lastInsertRowid), birlesti: false, eski: null };
  }
  // Aniyi pekistir: tekrar+1, son_gorulme=simdi, gun degistiyse farkli gun+1; sonra yerlesme karari
  reinforce(id, { now = this.now(), kaynak = null } = {}) {
    const m = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
    if (!m) return false;
    const gun = gunStr(now);
    const yeniGun = gun !== m.son_gun;
    const k = (KAYNAK_RUTBE[kaynak] ?? 0) > (KAYNAK_RUTBE[m.kaynak] ?? 1) ? kaynak : m.kaynak;
    const n = { ...m, tekrar: (m.tekrar ?? 1) + 1, gun_sayisi: (m.gun_sayisi ?? 1) + (yeniGun ? 1 : 0), son_gun: yeniGun ? gun : m.son_gun,
      son_gorulme: Math.max(m.son_gorulme ?? 0, now), kaynak: k };
    const p = promote(n);
    this.db.prepare('UPDATE memories SET tekrar = ?, gun_sayisi = ?, son_gun = ?, son_gorulme = ?, kaynak = ?, durum = ?, core = ?, updated = ? WHERE id = ?')
      .run(n.tekrar, n.gun_sayisi, n.son_gun, n.son_gorulme, n.kaynak ?? null, p.durum, p.core, Math.max(m.updated ?? 0, now), id);
    return true;
  }
  // Sahibin mesajiyla guclu eslesen (en az 2 ortak anlamli kelime ya da konu adi gecen) en cok 'limit' ani pekistirilir. Doner: id listesi
  reinforceFromText(text, { now = this.now(), kaynak = 'sahip_sohbet', limit = 3 } = {}) {
    const words = kelimeler(text, 3).slice(0, 24);
    if (!words.length) return [];
    let rows = [];
    try {
      rows = this.db.prepare(`SELECT m.id, m.kind, m.subject, m.text FROM memories_fts JOIN memories m ON m.id = memories_fts.rowid
        WHERE memories_fts MATCH ? LIMIT 40`).all(words.map((w) => `"${w}"*`).join(' OR '));
    } catch { return []; }
    const sahipKok = new Set(kelimeler(this.get('kimlik', null)?.sahip?.ad || '', 2).map(kok)); // sahibin adi tek basina eslesme sayilmaz
    const kokler = new Set(words.map(kok));
    const uzunKokler = new Set(words.filter((w) => w.length >= 4).map(kok));
    const puanli = [];
    for (const r of rows) {
      if (r.kind === 'tepki') continue;
      const ortak = new Set(kelimeler(`${r.subject} ${r.text}`, 4).map(kok).filter((x) => uzunKokler.has(x) && !sahipKok.has(x)));
      const konu = kelimeler(r.subject, 3).map(kok).filter((x) => !sahipKok.has(x));
      const konuGecti = konu.length > 0 && konu.every((x) => kokler.has(x));
      if (ortak.size >= 2 || konuGecti) puanli.push({ id: r.id, p: ortak.size + (konuGecti ? 2 : 0) });
    }
    puanli.sort((a, b) => b.p - a.p || a.id - b.id);
    const ids = puanli.slice(0, limit).map((x) => x.id);
    for (const id of ids) this.reinforce(id, { now, kaynak });
    return ids;
  }
  // Reflect birlestirmesi: silinen benzer kayitlarin gecmisi 'keepId' kaydina eklenir
  mergeMemoryStats(keepId, others) {
    const k = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(keepId);
    if (!k || !others.length) return false;
    const all = [k, ...others];
    const ilk = Math.min(...all.map((x) => x.ilk_ts ?? x.ts));
    const sonRow = all.reduce((a, x) => ((x.son_gorulme ?? 0) > (a.son_gorulme ?? 0) ? x : a), k);
    const son = sonRow.son_gorulme ?? k.son_gorulme;
    const tekrar = all.reduce((t, x) => t + (x.tekrar ?? 1), 0);
    const gun = Math.max(k.gun_sayisi ?? 1, Math.min(all.reduce((t, x) => t + (x.gun_sayisi ?? 1), 0), Math.ceil((son - ilk) / GUN_MS) + 1));
    const n = { ...k, ilk_ts: ilk, son_gorulme: son, tekrar, gun_sayisi: gun, son_gun: sonRow.son_gun ?? k.son_gun,
      weight: Math.max(...all.map((x) => x.weight ?? 1)), cekirdek_aday: all.some((x) => x.cekirdek_aday) ? 1 : 0,
      durum: all.some((x) => x.durum === 'yerlesik') ? 'yerlesik' : 'gecici' };
    const p = promote(n);
    this.db.prepare('UPDATE memories SET ilk_ts = ?, son_gorulme = ?, tekrar = ?, gun_sayisi = ?, son_gun = ?, weight = ?, cekirdek_aday = ?, durum = ?, core = ? WHERE id = ?')
      .run(n.ilk_ts, n.son_gorulme, n.tekrar, n.gun_sayisi, n.son_gun, n.weight, n.cekirdek_aday, p.durum, p.core, keepId);
    return true;
  }
  // Metni duzeltir; ilk_ts ve son_gorulme'ye dokunmaz (duzeltmek "gormek" degildir)
  // Duzeltilen metin baska bir kaydin aynisi olduysa kopya kalmaz: gecmisi bu kayda eklenir, digeri silinir
  updateMemory(id, text) {
    this.db.prepare('UPDATE memories SET text = ?, updated = ? WHERE id = ?').run(text, this.now(), id);
    const m = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
    if (!m) return;
    const ayni = this.ayniMetin(m.kind, m.subject, text, id);
    if (!ayni.length) return;
    const rutbe = (x) => KAYNAK_RUTBE[x.kaynak] ?? 0;
    const kaynak = ayni.reduce((a, x) => (rutbe(x) > rutbe(a) ? x : a), m).kaynak;
    if (kaynak !== m.kaynak) this.db.prepare('UPDATE memories SET kaynak = ? WHERE id = ?').run(kaynak, id);
    this.mergeMemoryStats(id, ayni);
    for (const x of ayni) this.forget(x.id);
  }
  // Ayni turde, yazim farki disinda ayni metni tasiyan kayitlar. Baslik ilgili olmali ("Ali" / "Ali - isi"):
  // "Doğum günü 5 Mart" iki ayri kisinin kaydi olabilir
  ayniMetin(kind, subject, text, haric = 0) {
    const duz = (x) => (sade(x || '').match(/[\p{L}\p{N}]+/gu) || []);
    const t = duz(text).join(' '); const k = duz(subject);
    if (!t) return [];
    const ilgili = (b) => k.every((w) => b.includes(w)) || b.every((w) => k.includes(w));
    return this.db.prepare('SELECT * FROM memories WHERE kind = ? AND id != ? ORDER BY id').all(kind, haric)
      .filter((x) => duz(x.text).join(' ') === t && ilgili(duz(x.subject)));
  }
  forget(id) { return this.db.prepare('DELETE FROM memories WHERE id = ?').run(id).changes > 0; }
  // Her muhakemeye giren temel bilgiler: yalniz YERLESMIS cekirdek kayitlar; en onemli ve guncel 25 tanesi
  coreMemories(limit = 25) { return this.db.prepare("SELECT * FROM (SELECT * FROM memories WHERE core = 1 AND durum = 'yerlesik' ORDER BY weight DESC, updated DESC LIMIT ?) ORDER BY id").all(limit); }
  memoriesByKind(kind, limit = 20) {
    return this.db.prepare('SELECT * FROM memories WHERE kind = ? ORDER BY updated DESC LIMIT ?').all(kind, limit);
  }
  allMemories() { return this.db.prepare('SELECT * FROM memories ORDER BY core DESC, updated DESC').all(); }
  // Son 'gun' gunde gorulen gecici (henuz yerlesmemis) anilar
  recentTransient({ now = this.now(), gun = 7, limit = 20 } = {}) {
    return this.db.prepare("SELECT * FROM memories WHERE durum = 'gecici' AND core = 0 AND kind != 'tepki' AND son_gorulme >= ? ORDER BY son_gorulme DESC LIMIT ?").all(now - gun * GUN_MS, limit);
  }
  // Serbest metinle hafiza arama: kelimeler OR ile; bm25 x (0.3 + canlilik) ile siralanir.
  // hepsi=false iken canliligi esigin altindaki (unutulmaya yuz tutmus) anilar elenir. 2. arguman sayi ya da {limit, hepsi, now}.
  searchMemory(query, opt = 12) {
    const { limit = 12, hepsi = false, now = this.now() } = typeof opt === 'number' ? { limit: opt } : opt;
    const words = String(query || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
    if (!words.length) return [];
    const q = [...new Set(words)].slice(0, 24).map((w) => `"${w}"*`).join(' OR ');
    let rows;
    try {
      rows = this.db.prepare(`SELECT m.*, bm25(memories_fts) AS score FROM memories_fts JOIN memories m ON m.id = memories_fts.rowid
        WHERE memories_fts MATCH ? ORDER BY score LIMIT ?`).all(q, limit * 3);
    } catch { return []; }
    const esik = ayar('hafiza.esikCanlilik');
    const yo = ayar('hafiza.yariOmurGun');
    return rows.map((m) => ({ m, v: vitality(m, now, { yariOmurGun: yo }) }))
      .filter((x) => hepsi || x.v >= esik)
      .map((x) => ({ ...x, k: Math.max(-x.m.score, 0.01) * (0.3 + x.v) }))
      .sort((a, b) => b.k - a.k).slice(0, limit).map((x) => x.m);
  }

  // ---------- eylemler ----------
  addAction({ event_id = null, tool, args, tier, status, reason = null, result = null }) {
    const r = this.db.prepare('INSERT INTO actions(ts, event_id, tool, args, tier, status, reason, result) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(this.now(), event_id, tool, J(args), tier, status, reason, result == null ? null : String(result));
    return Number(r.lastInsertRowid);
  }
  action(id) { return rowAction(this.db.prepare('SELECT * FROM actions WHERE id = ?').get(id)); }
  updateAction(id, fields) {
    const keys = Object.keys(fields);
    this.db.prepare(`UPDATE actions SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .run(...keys.map((k) => (fields[k] == null ? null : String(fields[k]))), id);
  }
  // Uygulama kapanirken 'yapiliyor' kalan eylemler sonsuza dek oyle gorunmesin: acilista 'hata' olur
  yaridaKalanlariKapat() {
    return Number(this.db.prepare("UPDATE actions SET status = 'hata', result = ? WHERE status = 'yapiliyor'").run('yarıda kaldı (uygulama kapandı)').changes);
  }
  recentActions(limit = 30) { return this.db.prepare('SELECT * FROM actions ORDER BY id DESC LIMIT ?').all(limit).map(rowAction); }
  // Son 24 saatin cevapsiz izin sorulari ve golge raporlari; eskiler bekleyen sayilmaz (sahibi isterse yine "yap #id" der)
  openActions() {
    return this.db.prepare("SELECT * FROM actions WHERE status IN ('onay_bekliyor', 'golge') AND feedback IS NULL AND ts >= ? ORDER BY id DESC LIMIT 20").all(this.now() - 86400e3).map(rowAction);
  }
  countActions({ tool, since, statuses = ['yapildi'] }) {
    const q = `SELECT COUNT(*) AS n FROM actions WHERE ts >= ? AND status IN (${statuses.map(() => '?').join(',')})${tool ? ' AND tool = ?' : ''}`;
    return this.db.prepare(q).get(since, ...statuses, ...(tool ? [tool] : [])).n;
  }

  // ---------- niyetler (kendine not: "su zaman bunu tekrar dusun") ----------
  addIntention({ due, text, ozet = null, sahibine = null, tekrar = null, bitis = null }) {
    const oz = ozet ? String(ozet).replace(/\s+/g, ' ').trim().slice(0, 140) : null;
    const sb = sahibine ? String(sahibine).trim().slice(0, 500) : null;
    const tk = ['gunluk', 'haftalik', 'iki_haftalik', 'yillik'].includes(tekrar) || /^(aylik(:\d{1,2})?|gunler:[0-6](,[0-6])*)$/.test(String(tekrar || '')) ? tekrar : null;
    return Number(this.db.prepare('INSERT INTO intentions(ts, due, text, ozet, sahibine, tekrar, bitis) VALUES (?, ?, ?, ?, ?, ?, ?)').run(this.now(), due, text, oz || null, sb, tk, tk && bitis ? Number(bitis) : null).lastInsertRowid);
  }
  // Vakti gelmis sahibine hatirlatmalari (modelsiz gonderilir)
  dueReminders(at = this.now()) { return this.db.prepare('SELECT * FROM intentions WHERE done = 0 AND sahibine IS NOT NULL AND due <= ? ORDER BY due').all(at); }
  dueIntentions(at = this.now()) { return this.db.prepare('SELECT * FROM intentions WHERE done = 0 AND due <= ? ORDER BY due').all(at); }
  openIntentions() { return this.db.prepare('SELECT * FROM intentions WHERE done = 0 ORDER BY due LIMIT 30').all(); }
  finishIntention(id) { this.db.prepare('UPDATE intentions SET done = 1 WHERE id = ?').run(id); }

  // ---------- gundem ----------
  // Ayni baslikta acik bir kalem varsa yenisi acilmaz, o guncellenir
  // ayri: sahibi elle ekliyorsa ayni adli ama baska zamanli kalem ayri durur (oncekinin tarihi ezilmez)
  addAgenda({ title, due = null, note = null, ozet = null, ayri = false }) {
    const t = this.now();
    const clean = String(title || '').trim().slice(0, 200);
    if (!clean) throw new Error('Başlık boş olamaz');
    const dup = this.db.prepare("SELECT id FROM agenda WHERE status = 'acik' AND lower(title) = lower(?) AND (? = 0 OR due IS ?)").get(clean, ayri ? 1 : 0, due);
    const oz = ozet ? String(ozet).replace(/\s+/g, ' ').trim().slice(0, 140) : null;
    if (dup) { this.updateAgenda(dup.id, { due, note }); if (oz) this.db.prepare('UPDATE agenda SET ozet = ? WHERE id = ?').run(oz, dup.id); return dup.id; }
    return Number(this.db.prepare('INSERT INTO agenda(ts, updated, title, due, note, ozet) VALUES (?, ?, ?, ?, ?, ?)').run(t, t, clean, due, note, oz || null).lastInsertRowid);
  }
  updateAgenda(id, { status, due, note, title, ozet } = {}) {
    const cur = this.db.prepare('SELECT * FROM agenda WHERE id = ?').get(id);
    if (!cur) return false;
    if (status && !['acik', 'bitti', 'iptal'].includes(status)) throw new Error('Durum: acik | bitti | iptal');
    // Zamani ya da adi degisen kalemin eski ozeti yanlis kalir ("09:00 dişçidesin"): yenisi verilmediyse dusurulur
    const degisti = (due != null && due !== cur.due) || (title && title !== cur.title);
    const yeniOzet = ozet ? String(ozet).replace(/\s+/g, ' ').trim().slice(0, 140) : degisti ? null : cur.ozet;
    this.db.prepare('UPDATE agenda SET status = ?, due = ?, note = ?, title = ?, ozet = ?, updated = ? WHERE id = ?')
      .run(status || cur.status, due ?? cur.due, note ?? cur.note, title || cur.title, yeniOzet, this.now(), id);
    return true;
  }
  // Acik olanlar: tarihi yakin olan once, tarihsizler sonda
  openAgenda(limit = 30) {
    return this.db.prepare("SELECT * FROM agenda WHERE status = 'acik' ORDER BY due IS NULL, due, id LIMIT ?").all(limit);
  }
  // konu: aklindan gecenin kisa basligi; ani_ids: dayandigi hafiza kayitlari (ayni konunun tekrar tekrar dusunulmesini izlemek icin)
  addMusing(text, { konu = null, ani_ids = null } = {}) {
    const ids = Array.isArray(ani_ids) ? ani_ids.map(Number).filter(Number.isFinite) : null;
    return Number(this.db.prepare('INSERT INTO musings(ts, text, konu, ani_ids) VALUES (?, ?, ?, ?)')
      .run(this.now(), String(text).slice(0, 600), konu ? String(konu).slice(0, 80) : null, ids ? JSON.stringify(ids) : null).lastInsertRowid);
  }
  // Son saatlerde ustune dusunulen konular ve dayanilan anilar
  recentMusingTopics(saat = 48) {
    const rows = this.db.prepare('SELECT konu, ani_ids FROM musings WHERE ts >= ? ORDER BY id').all(this.now() - saat * 3600e3);
    const konular = [...new Set(rows.map((r) => r.konu).filter(Boolean))];
    const aniIds = [...new Set(rows.flatMap((r) => { try { return JSON.parse(r.ani_ids || '[]'); } catch { return []; } }))];
    return { konular, aniIds };
  }
  recentMusings(limit = 20) { return this.db.prepare('SELECT * FROM musings ORDER BY id DESC LIMIT ?').all(limit); }
  recentAgenda(days = 7) {
    return this.db.prepare("SELECT * FROM agenda WHERE status = 'acik' OR updated >= ? ORDER BY status = 'acik' DESC, due IS NULL, due, id DESC LIMIT 60").all(this.now() - days * 86400e3);
  }

  // ---------- wards ----------
  addWard({ ad, tarif, kaynak = 'seneschal', kayitli = false }) {
    const t = this.now();
    // Kaydedilmemis gecici ward'lar ve silineli 7 gun olanlar temizlenir
    this.db.prepare('DELETE FROM wards WHERE (kayitli = 0 AND updated < ?) OR (silindi IS NOT NULL AND silindi < ?)').run(t - 7 * 86400e3, t - 7 * 86400e3);
    return Number(this.db.prepare('INSERT INTO wards(ts, updated, ad, tarif, kayitli, kaynak) VALUES (?, ?, ?, ?, ?, ?)').run(t, t, ad, J(tarif), kayitli ? 1 : 0, kaynak).lastInsertRowid);
  }
  getWard(id) { const r = this.db.prepare('SELECT * FROM wards WHERE id = ? AND silindi IS NULL').get(Number(id)); return r ? { ...r, tarif: P(r.tarif), kayitli: Boolean(r.kayitli) } : null; }
  updateWard(id, { ad, tarif, kayitli } = {}) {
    const cur = this.getWard(id);
    if (!cur) return false;
    this.db.prepare('UPDATE wards SET ad = ?, tarif = ?, kayitli = ?, updated = ? WHERE id = ?')
      .run(ad ?? cur.ad, J(tarif ?? cur.tarif), (kayitli ?? cur.kayitli) ? 1 : 0, this.now(), cur.id);
    return true;
  }
  listWards({ kayitli = true } = {}) {
    return this.db.prepare('SELECT * FROM wards WHERE silindi IS NULL AND kayitli >= ? ORDER BY updated DESC LIMIT 100').all(kayitli ? 1 : 0)
      .map((r) => ({ ...r, tarif: P(r.tarif), kayitli: Boolean(r.kayitli) }));
  }
  findWard(ad) {
    const q = String(ad || '').toLocaleLowerCase('tr').trim();
    return this.listWards({ kayitli: false }).find((w) => w.ad.toLocaleLowerCase('tr') === q)
      || this.listWards({ kayitli: false }).find((w) => w.ad.toLocaleLowerCase('tr').includes(q)) || null;
  }
  // Sahibi arayuzden siler: kalici. Seneschal silerse (sahibi isteyince) once copa: 7 gun sonra temizlenir.
  deleteWard(id, { soft = false } = {}) {
    return soft
      ? this.db.prepare('UPDATE wards SET silindi = ? WHERE id = ? AND silindi IS NULL').run(this.now(), Number(id)).changes > 0
      : this.db.prepare('DELETE FROM wards WHERE id = ?').run(Number(id)).changes > 0;
  }

  // ---------- liste aramasi (arayuz filtreleri) ----------
  // Tablo/sutun adlari yalniz SEARCH beyaz listesinden gelir; kullanici girdisi (q, durum, kaynak, gun, limit) yalniz bagli parametredir.
  search({ tur, q = '', durum = '', kaynak = '', gun = 0, limit = 200 } = {}) {
    if (typeof tur !== 'string' || !Object.hasOwn(SEARCH, tur)) throw Object.assign(new Error('Bilinmeyen liste türü'), { code: 400 });
    const T = SEARCH[tur];
    const where = [];
    const args = [];
    const list = (v) => [...new Set(String(v || '').split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 20);
    const needle = String(q || '').trim().slice(0, 200);
    // Her kelime ayri aranir: "Ayşe doğum", "Ayşe'nin doğum günü"nu bulur
    for (const kelime of trSade(needle).split(/\s+/).filter(Boolean).slice(0, 8)) {
      const like = `%${kelime.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      where.push(`(${T.text.map((c) => `tr_sade(${c}) LIKE ? ESCAPE '\\'`).join(' OR ')})`);
      args.push(...T.text.map(() => like));
    }
    const d = list(durum);
    if (d.length && T.durum) { where.push(`${T.durum} IN (${d.map(() => '?').join(',')})`); args.push(...d); }
    const k = list(kaynak);
    if (k.length && T.kaynak) { where.push(`${T.kaynak} IN (${k.map(() => '?').join(',')})`); args.push(...k); }
    if (k.length && tur === 'hafiza') {
      const core = k.map((x) => (x === 'cekirdek' ? 1 : x === 'normal' ? 0 : null)).filter((x) => x != null);
      where.push(core.length ? `core IN (${core.map(() => '?').join(',')})` : '0');
      args.push(...core);
    }
    const days = Math.floor(Number(gun));
    if (days > 0) { where.push(`${T.ts} >= ?`); args.push(this.now() - Math.min(days, 3650) * 86400e3); }
    const lim = Math.min(500, Math.max(1, Math.floor(Number(limit)) || 200));
    const sql = `SELECT * FROM ${T.table}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${T.order} LIMIT ?`;
    return this.db.prepare(sql).all(...args, lim).map(T.row || ((r) => r));
  }

  // ---------- konusma ----------
  // Tum sohbet mesajlari (web, telegram, Seneschal'in ciktilari, sessiz notlar) aktif oturuma yazilir
  addMessage({ role, text, channel = 'web', urgency = null, oturum = null }) {
    const t = this.now();
    // Oturum verildiyse (cevap, sorunun sorulduğu oturuma) ve hala varsa oraya; silinmişse aktif oturuma düşer.
    // Sahibin kendi mesaji (oturum verilmeden) 3 saatten eski aktif oturuma degil, yeni oturuma yazilir.
    let sid = oturum != null && this.getSession(oturum) ? Number(oturum) : null;
    // Sahip, panel disi bir kanaldan (Telegram, WhatsApp, ses) yazdiysa o kanalin kendi sohbeti; aktif panel oturumu degismez
    if (sid == null && role === 'sahip' && KANAL_ADI[channel]) sid = this.channelSession(channel).id;
    // Kendiliginden mesaj da (cevap degil) uzun aradan sonra yeni konusma acar: 6 gun sonraki durtme eski sohbete
    // yazilip sahibin cevabi da oraya yapismisti (Efe'nin kurulumu, 2026-12-11)
    const kendiliginden = sid == null && role === 'seneschal' && urgency !== 'cevap';
    if (sid == null) { if (role === 'sahip' || kendiliginden) this.#autoOpen(t, { kendiliginden }); sid = this.#ensureActive().id; }
    const r = this.db.prepare('INSERT INTO messages(ts, role, text, text_fold, channel, urgency, oturum) VALUES (?, ?, ?, ?, ?, ?, ?)').run(t, role, text, trFold(text ?? ''), channel, urgency, sid);
    this.db.prepare('UPDATE oturumlar SET updated = ? WHERE id = ?').run(t, sid);
    // Sahibinin henuz yazmadigi sohbetin adi son bildirimdir ("Yeni sohbet" yigilmaz)
    const sahipYazdi = () => Boolean(this.db.prepare("SELECT 1 FROM messages WHERE oturum = ? AND role = 'sahip' AND id != ? LIMIT 1").get(sid, Number(r.lastInsertRowid)));
    if (kendiliginden && urgency && !sahipYazdi()) {
      const b = bildirimBasligi(text);
      if (b) this.db.prepare("UPDATE oturumlar SET baslik = ?, baslik_fold = ? WHERE id = ? AND baslik_kaynak = 'oto'").run(b, trFold(b), sid);
    }
    if (role === 'sahip') {
      const b = autoTitle(text);
      // Bildirimden gelen ad, sahibi anlamli bir sey yazinca onun sozune doner; "tamam" gibi kisa cevapta kalir
      const degis = (text ?? '').trim().split(/\s+/).length >= 3 && !sahipYazdi() ? 1 : 0;
      if (b) this.db.prepare("UPDATE oturumlar SET baslik = ?, baslik_fold = ? WHERE id = ? AND baslik_kaynak = 'oto' AND (baslik IS NULL OR baslik = '' OR ?)").run(b, trFold(b), sid, degis);
      // Projesi yoksa ve mesajda bilinen bir projenin adi geciyorsa oraya oturur (model cagrilmadan)
      const o = this.getSession(sid);
      if (o && !o.proje) { const p = projeBul(text, this.projects().map((x) => x.ad)); if (p) this.setSessionProject(sid, p, { kaynak: 'oto' }); }
    }
    return { id: Number(r.lastInsertRowid), ts: t, role, text, channel, urgency, oturum: sid };
  }
  // Aktif oturumun son mesajlari (eskiden yeniye)
  recentMessages(limit = 20) {
    const a = this.activeSession();
    return a ? this.sessionMessages(a.id, limit) : [];
  }
  // Oturumdan bagimsiz, tum sohbetin son mesajlari (nabiz gibi sayimlar icin)
  recentMessagesAll(limit = 20) { return this.db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT ?').all(limit).reverse().map((m) => ({ ...m, meta: P(m.meta) })); }
  sessionMessages(id, limit = 200) {
    return this.db.prepare('SELECT * FROM messages WHERE oturum = ? ORDER BY id DESC LIMIT ?').all(Number(id), limit).reverse().map((m) => ({ ...m, meta: P(m.meta) }));
  }

  // ---------- oturumlar ----------
  #open() {
    const t = this.now();
    const id = Number(this.db.prepare('INSERT INTO oturumlar(ts, updated) VALUES (?, ?)').run(t, t).lastInsertRowid);
    this.set('oturum_aktif', id);
    this.set('oturum_secildi_ts', 0);
    return this.getSession(id);
  }
  // Aktif oturumun son mesaji 3 saatten eskiyse ve son 3 saatte elle oturum secilmediyse yeni oturum acar
  // Kendiliginden mesaj, icinde yalniz bildirim olan sohbete eklenir: her hatirlatma ayri sohbet acmaz
  #autoOpen(t, { kendiliginden = false } = {}) {
    const a = this.activeSession();
    if (!a) return;
    if (kendiliginden && !this.db.prepare("SELECT 1 FROM messages WHERE oturum = ? AND role = 'sahip' LIMIT 1").get(a.id)) return;
    const sel = this.get('oturum_secildi_ts', 0);
    if (sel && t >= sel && t - sel < sessionGap()) return;
    const last = this.db.prepare('SELECT MAX(ts) AS ts FROM messages WHERE oturum = ?').get(a.id).ts;
    if (last != null && t - last >= sessionGap()) this.#open();
  }
  // Kanalin (telegram...) kendi sohbeti: o kanalin en son guncellenen, arsivde olmayan oturumu; yoksa ya da son mesaji
  // araSaat'ten eskiyse yenisi. 'oturum_aktif' (panelin acik sohbeti) DEGISMEZ.
  // olustur: false -> yalniz bakar (gecerli oturum yoksa null; okumak yeni oturum acmaz)
  channelSession(kanal, { olustur = true } = {}) {
    const t = this.now();
    const o = this.db.prepare('SELECT * FROM oturumlar WHERE kanal = ? AND arsiv = 0 ORDER BY updated DESC, id DESC LIMIT 1').get(kanal);
    if (o) {
      const last = this.db.prepare('SELECT MAX(ts) AS ts FROM messages WHERE oturum = ?').get(o.id).ts;
      if (last == null || t - last < sessionGap()) return o;
    }
    if (!olustur) return null;
    const id = Number(this.db.prepare('INSERT INTO oturumlar(ts, updated, kanal) VALUES (?, ?, ?)').run(t, t, kanal).lastInsertRowid);
    return this.getSession(id);
  }
  // Mesajsiz, sahibin adlandirmadigi, sabit olmayan oturumu siler (bos "Yeni sohbet" yigilmaz)
  #dropIfEmpty(id) {
    if (id == null) return false;
    const o = this.getSession(id);
    if (!o || o.sabit || (o.baslik && o.baslik_kaynak !== 'oto')) return false;
    if (this.db.prepare('SELECT 1 FROM messages WHERE oturum = ? LIMIT 1').get(o.id)) return false;
    return this.db.prepare('DELETE FROM oturumlar WHERE id = ?').run(o.id).changes > 0;
  }
  #ensureActive() { return this.activeSession() || this.#open(); }
  getSession(id) { return this.db.prepare('SELECT * FROM oturumlar WHERE id = ?').get(Number(id)) || null; }
  // Aktif oturum yoksa (bos veritabani) null; ilk mesajda kendiliginden acilir
  activeSession() {
    const id = this.get('oturum_aktif', null);
    return id == null ? null : this.getSession(id);
  }
  // Aktif oturum bossa yenisi acilmaz (bos oturum yigilmaz)
  newSession() {
    const a = this.activeSession();
    if (a && !this.db.prepare('SELECT 1 FROM messages WHERE oturum = ? LIMIT 1').get(a.id)) { this.set('oturum_secildi_ts', 0); return a; }
    const eski = a?.id;
    const yeni = this.#open();
    this.#dropIfEmpty(eski);
    return yeni;
  }
  // Sahibi eski bir oturumu acar: 3 saat boyunca bosluk kurali o oturum icin uygulanmaz (bkz. mind/sessions.js)
  selectSession(id) {
    const o = this.getSession(id);
    if (!o) return null;
    if (o.arsiv) this.db.prepare('UPDATE oturumlar SET arsiv = 0 WHERE id = ?').run(o.id);
    const eski = this.get('oturum_aktif', null);
    this.set('oturum_aktif', o.id);
    if (eski != null && eski !== o.id) this.#dropIfEmpty(eski);
    this.set('oturum_secildi_ts', this.now());
    return this.getSession(o.id);
  }
  // Kendiliginden konan ad (mind/proje-sec.js): sahibinin verdigi ad ya da bu arada degisen baslik ezilmez
  autoRename(id, baslik, onceki) {
    const b = cleanTitle(baslik, 40);
    return b ? this.db.prepare("UPDATE oturumlar SET baslik = ?, baslik_fold = ? WHERE id = ? AND baslik_kaynak = 'oto' AND baslik IS ?").run(b, trFold(b), Number(id), onceki ?? null).changes > 0 : false;
  }
  renameSession(id, baslik) {
    const b = cleanTitle(baslik);
    // Bos ad: otomatik basliga donus (sonraki sahip mesajinda yeniden turetilir)
    return this.db.prepare('UPDATE oturumlar SET baslik = ?, baslik_fold = ?, baslik_kaynak = ? WHERE id = ?').run(b || null, b ? trFold(b) : null, b ? 'sahip' : 'oto', Number(id)).changes > 0;
  }
  archiveSession(id, on = true) {
    const ok = this.db.prepare('UPDATE oturumlar SET arsiv = ? WHERE id = ?').run(on ? 1 : 0, Number(id)).changes > 0;
    if (ok && on && this.get('oturum_aktif') === Number(id)) { this.#open(); this.#dropIfEmpty(Number(id)); } // arsivlenen oturum aktif kalmaz
    return ok;
  }
  // Proje: sahibinin tasidigi (kaynak 'sahip') Seneschal'in tahminiyle degismez. Bos ad projeden cikarir.
  setSessionProject(id, proje, { kaynak = 'oto' } = {}) {
    const o = this.getSession(id);
    if (!o) return false;
    if (kaynak === 'oto' && o.proje_kaynak === 'sahip') return false;
    const ad = projeAdi(proje);
    // Ayni proje farkli yazilmissa (buyuk/kucuk harf) mevcut ad kullanilir
    const var_ = ad ? this.projects({ arsiv: true }).find((x) => trFold(x.ad) === trFold(ad)) : null;
    return this.db.prepare('UPDATE oturumlar SET proje = ?, proje_kaynak = ? WHERE id = ?').run(var_?.ad || ad || null, kaynak, o.id).changes > 0;
  }
  // Projeyi butun sohbetleriyle yeniden adlandirir (kaynaklari degismez). Yeni ad baska bir projeyse ikisi birlesir.
  renameProject(eski, yeni) {
    const ad = projeAdi(yeni);
    if (!ad || !String(eski || '').trim()) return 0;
    const var_ = this.projects({ arsiv: true }).find((x) => trFold(x.ad) === trFold(ad));
    const hedef = var_?.ad || ad;
    const ids = this.db.prepare('SELECT id, proje FROM oturumlar WHERE proje IS NOT NULL').all().filter((o) => trFold(o.proje) === trFold(eski)).map((o) => o.id);
    for (const id of ids) this.db.prepare('UPDATE oturumlar SET proje = ? WHERE id = ?').run(hedef, id);
    return ids.length;
  }
  // Arsivde olmayan sohbetlerin projeleri: [{ ad, n, updated }] (son kullanilan once)
  // arsiv: arsivdeki sohbetlerin projeleri de (Persona 16: tez sohbetleri arsivlenince "Tez" bilinmez oldu, yeni ad uyduruldu)
  projects({ arsiv = false } = {}) {
    return this.db.prepare(`SELECT proje AS ad, COUNT(*) AS n, MAX(updated) AS updated FROM oturumlar WHERE proje IS NOT NULL AND proje != '' ${arsiv ? '' : 'AND arsiv = 0'} GROUP BY proje ORDER BY MAX(updated) DESC`).all();
  }
  pinSession(id, on = true) { return this.db.prepare('UPDATE oturumlar SET sabit = ? WHERE id = ?').run(on ? 1 : 0, Number(id)).changes > 0; }
  // Oturumu ve mesajlarini siler; hafizaya (memories, konusmalar, ozet) dokunmaz
  deleteSession(id) {
    id = Number(id);
    if (!this.getSession(id)) return false;
    this.db.prepare('DELETE FROM messages WHERE oturum = ?').run(id);
    this.db.prepare('DELETE FROM oturumlar WHERE id = ?').run(id);
    if (this.get('oturum_aktif') === id) { this.set('oturum_aktif', null); this.#open(); }
    return true;
  }
  listSessions({ q = '', arsiv = false, limit = 100 } = {}) {
    const needle = String(q || '').trim();
    const like = `%${trFold(needle).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const match = needle ? " AND (COALESCE(o.baslik_fold, tr_fold(o.baslik)) LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM messages m WHERE m.oturum = o.id AND COALESCE(m.text_fold, tr_fold(m.text)) LIKE ? ESCAPE '\\'))" : '';
    const rows = this.db.prepare(`SELECT o.*, (SELECT COUNT(*) FROM messages WHERE oturum = o.id) AS n,
        (SELECT text FROM messages WHERE oturum = o.id ORDER BY id DESC LIMIT 1) AS son
      FROM oturumlar o WHERE o.arsiv = ? AND (o.id = ? OR EXISTS (SELECT 1 FROM messages WHERE oturum = o.id))${match}
      ORDER BY o.sabit DESC, o.updated DESC, o.id DESC LIMIT ?`).all(arsiv ? 1 : 0, this.get('oturum_aktif', -1) ?? -1, ...(needle ? [like, like] : []), limit);
    return rows.map(({ son, ...o }) => {
      const r = { ...o, baslik: o.baslik || KANAL_ADI[o.kanal] || 'Yeni sohbet', onizleme: String(son || '').replace(/\s+/g, ' ').trim().slice(0, 120), snippet: null };
      if (needle) {
        const m = this.db.prepare("SELECT text FROM messages WHERE oturum = ? AND COALESCE(text_fold, tr_fold(text)) LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT 1").get(o.id, like);
        if (m) {
          const t = m.text.replace(/\s+/g, ' ');
          const i = Math.max(0, t.toLocaleLowerCase('tr').indexOf(needle.toLocaleLowerCase('tr')));
          const a = Math.max(0, i - 40);
          const e = i + needle.length + 60;
          r.snippet = `${a ? '…' : ''}${t.slice(a, e)}${e < t.length ? '…' : ''}`;
        }
      }
      return r;
    });
  }
  exportSession(id) {
    const o = this.getSession(id);
    if (!o) return null;
    const dt = (ts) => new Date(ts).toLocaleString('tr-TR', { timeZone: TZ() });
    const lines = this.db.prepare('SELECT role, text FROM messages WHERE oturum = ? ORDER BY id').all(o.id)
      .map((m) => `**${m.role === 'sahip' ? 'Sen' : 'Seneschal'}:** ${m.text}`);
    return `# ${o.baslik || 'Yeni sohbet'}\n\n_${dt(o.ts)}_\n\n${lines.join('\n\n')}\n`;
  }
  // Gunluk bakim icin: sabit olmayan, `days` gundur sessiz kalan oturumlari arsivler (aktif oturum haric)
  archiveIdle(days) {
    const d = Number(days);
    if (!(d > 0)) return 0;
    return Number(this.db.prepare('UPDATE oturumlar SET arsiv = 1 WHERE arsiv = 0 AND sabit = 0 AND updated < ? AND id != ?')
      .run(this.now() - d * 86400e3, this.get('oturum_aktif', -1) ?? -1).changes);
  }
  // Tek seferlik: oturumsuz eski mesajlar "Onceki konusmalar" oturumuna baglanir (idempotent)
  migrateSessions() {
    const r = this.db.prepare('SELECT MIN(ts) AS a, MAX(ts) AS b, COUNT(*) AS n FROM messages WHERE oturum IS NULL').get();
    if (!r.n) return;
    const id = Number(this.db.prepare("INSERT INTO oturumlar(ts, updated, baslik, baslik_fold, baslik_kaynak) VALUES (?, ?, 'Önceki konuşmalar', ?, 'sahip')").run(r.a, r.b, trFold('Önceki konuşmalar')).lastInsertRowid);
    this.db.prepare('UPDATE messages SET oturum = ? WHERE oturum IS NULL').run(id);
    this.set('oturum_aktif', id);
    this.set('oturum_secildi_ts', 0);
  }
  // Izin/golge mesajina eylemin sonradan aldigi sonucu ekler. Persona 15 #7: onayla giden e-postanin "Gölge: ...gönderirdim"
  // satiri gecmiste oldugu gibi kaldi; model ona bakip gunlerce "gonderildigini goremiyorum" dedi.
  eylemSonucuIsle(actionId, ek) {
    const ms = this.db.prepare("SELECT id, text, meta FROM messages WHERE role = 'seneschal' AND meta LIKE ? ORDER BY id DESC LIMIT 5").all(`%"actionId":${Number(actionId)}%`)
      .filter((m) => Number(P(m.meta)?.actionId) === Number(actionId));
    for (const m of ms) {
      if (String(m.text).includes(ek)) continue;
      const text = `${m.text}\n${ek}`;
      this.db.prepare('UPDATE messages SET text = ?, text_fold = ? WHERE id = ?').run(text, trFold(text), m.id);
    }
    return ms.length;
  }
  lastMessageId() { return this.db.prepare('SELECT MAX(id) AS n FROM messages').get().n || 0; }
  // Sahibi "unut bunu / soylemedim say" dedi: bu mesajdan onceki son sahip mesaji ve araya giren cevaplar silinir
  // (metin yerine not kalir). Hafizada_ara, donem ozeti ve sohbet dokumu sohbet gecmisini de okur (Persona 18 B5:
  // "unut" denen sir uc ay sonra ozette yeniden anildi). Doner: unutulan mesaj sayisi.
  unutMesaj(unutId, { pencereMs = 30 * 60e3 } = {}) {
    const u = this.db.prepare('SELECT id, ts, oturum FROM messages WHERE id = ?').get(Number(unutId));
    if (!u) return 0;
    const onceki = this.db.prepare("SELECT id, ts FROM messages WHERE role = 'sahip' AND id < ? AND oturum IS ? ORDER BY id DESC LIMIT 1").get(u.id, u.oturum);
    if (!onceki || u.ts - onceki.ts > pencereMs) return 0;
    const NOT = '[Sahibin bunu unutmamı istedi.]';
    const r = this.db.prepare('UPDATE messages SET text = ?, text_fold = ?, meta = NULL WHERE id >= ? AND id < ? AND oturum IS ?').run(NOT, trFold(NOT), onceki.id, u.id, u.oturum);
    // Otomatik sohbet basligi unutulan mesajdan alinmis olabilir (oyun alani P18: sir basliktan geri geldi):
    // unutulanlar ve unut komutu disindaki ilk sahip mesajindan yeniden kurulur, yoksa bos kalir
    if (u.oturum != null && r.changes) {
      const kalan = this.db.prepare("SELECT text FROM messages WHERE oturum = ? AND role = 'sahip' AND (id < ? OR id > ?) ORDER BY id LIMIT 1").get(u.oturum, onceki.id, u.id);
      const b = kalan ? autoTitle(kalan.text) : null;
      this.db.prepare("UPDATE oturumlar SET baslik = ?, baslik_fold = ? WHERE id = ? AND baslik_kaynak = 'oto'").run(b || null, b ? trFold(b) : null, u.oturum);
    }
    return r.changes;
  }
  // Sahibinin mesajina verilen cevabin dusuncesi ve adimlari (arayuzde "Dusundu" kutusu)
  setMessageMeta(id, meta) {
    const old = P(this.db.prepare('SELECT meta FROM messages WHERE id = ?').get(id)?.meta) || {};
    this.db.prepare('UPDATE messages SET meta = ? WHERE id = ?').run(J({ ...old, ...meta }), id);
  }
}

const KANAL_ADI = { telegram: 'Telegram', discord: 'Discord', whatsapp: 'WhatsApp', ses: 'Ses', senecharm: 'Senecharm' }; // panel disi sahip kanallari (panel/web: NULL)
const sessionGap = () => ayar('oturum.araSaat') * 3600e3; // cagri aninda okunur

// Aranabilir listeler: tablo, metin sutunlari, durum ve kaynak sutunu (yoksa null), zaman sutunu, siralama
const SEARCH = {
  olay: { table: 'events', text: ['text', 'source', 'why'], durum: 'status', kaynak: 'source', ts: 'ts', order: 'ts DESC, id DESC', row: (r) => rowEvent(r) },
  eylem: { table: 'actions', text: ['tool', 'args', 'result', 'reason'], durum: 'status', kaynak: 'tool', ts: 'ts', order: 'id DESC', row: (r) => rowAction(r) },
  ic: { table: 'musings', text: ['text'], durum: null, kaynak: null, ts: 'ts', order: 'id DESC' },
  gundem: { table: 'agenda', text: ['title', 'note'], durum: 'status', kaynak: null, ts: 'updated', order: "status = 'acik' DESC, updated DESC, id DESC" },
  not: { table: 'intentions', text: ['text'], durum: null, kaynak: null, ts: 'ts', order: 'due DESC, id DESC' },
  hafiza: { table: 'memories', text: ['subject', 'text', 'kind'], durum: 'kind', kaynak: null, ts: 'updated', order: 'core DESC, updated DESC, id DESC' },
};

function rowEvent(r) { return r ? { ...r, data: P(r.data) } : null; }
function rowAction(r) { return r ? { ...r, args: P(r.args) } : null; }
