// Seneschal'in tek kalici deposu: olaylar, hafiza, eylemler, niyetler, konusma, durum.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL,
  text TEXT NOT NULL, data TEXT, salience REAL, why TEXT,
  status TEXT NOT NULL DEFAULT 'yeni'            -- yeni | not_edildi | dusunuldu | hata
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
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  // Sonradan eklenen sutunlar (eski veritabanlari icin)
  try { db.exec('ALTER TABLE messages ADD COLUMN meta TEXT'); } catch { /* zaten var */ }
  return new Store(db);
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
  remember({ kind = 'gercek', subject = '', text, weight = 1, core = false }) {
    const t = this.now();
    // Ayni konu+metin varsa tekrar yazma, sadece guncelle
    const dup = this.db.prepare('SELECT id FROM memories WHERE kind = ? AND subject = ? AND text = ?').get(kind, subject, text);
    if (dup) { this.db.prepare('UPDATE memories SET updated = ?, weight = weight + 0.2 WHERE id = ?').run(t, dup.id); return dup.id; }
    const r = this.db.prepare('INSERT INTO memories(ts, updated, kind, subject, text, weight, core) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(t, t, kind, subject, text, weight, core ? 1 : 0);
    return Number(r.lastInsertRowid);
  }
  updateMemory(id, text) {
    this.db.prepare('UPDATE memories SET text = ?, updated = ? WHERE id = ?').run(text, this.now(), id);
  }
  forget(id) { return this.db.prepare('DELETE FROM memories WHERE id = ?').run(id).changes > 0; }
  // Her muhakemeye giren temel bilgiler: model bolca "temel" isaretleyebilir; en onemli ve guncel 25 tanesi
  coreMemories(limit = 25) { return this.db.prepare('SELECT * FROM (SELECT * FROM memories WHERE core = 1 ORDER BY weight DESC, updated DESC LIMIT ?) ORDER BY id').all(limit); }
  memoriesByKind(kind, limit = 20) {
    return this.db.prepare('SELECT * FROM memories WHERE kind = ? ORDER BY updated DESC LIMIT ?').all(kind, limit);
  }
  allMemories() { return this.db.prepare('SELECT * FROM memories ORDER BY core DESC, updated DESC').all(); }
  // Serbest metinle hafiza arama: kelimeler OR ile, en alakali + agir olanlar once
  searchMemory(query, limit = 12) {
    const words = String(query || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
    if (!words.length) return [];
    const q = [...new Set(words)].slice(0, 24).map((w) => `"${w}"*`).join(' OR ');
    try {
      return this.db.prepare(`SELECT m.*, bm25(memories_fts) AS score FROM memories_fts JOIN memories m ON m.id = memories_fts.rowid
        WHERE memories_fts MATCH ? ORDER BY score - m.weight * 0.5 LIMIT ?`).all(q, limit);
    } catch { return []; }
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
  addIntention({ due, text }) {
    return Number(this.db.prepare('INSERT INTO intentions(ts, due, text) VALUES (?, ?, ?)').run(this.now(), due, text).lastInsertRowid);
  }
  dueIntentions(at = this.now()) { return this.db.prepare('SELECT * FROM intentions WHERE done = 0 AND due <= ? ORDER BY due').all(at); }
  openIntentions() { return this.db.prepare('SELECT * FROM intentions WHERE done = 0 ORDER BY due LIMIT 30').all(); }
  finishIntention(id) { this.db.prepare('UPDATE intentions SET done = 1 WHERE id = ?').run(id); }

  // ---------- gundem ----------
  // Ayni baslikta acik bir kalem varsa yenisi acilmaz, o guncellenir
  addAgenda({ title, due = null, note = null }) {
    const t = this.now();
    const clean = String(title || '').trim().slice(0, 200);
    if (!clean) throw new Error('Başlık boş olamaz');
    const dup = this.db.prepare("SELECT id FROM agenda WHERE status = 'acik' AND lower(title) = lower(?)").get(clean);
    if (dup) { this.updateAgenda(dup.id, { due, note }); return dup.id; }
    return Number(this.db.prepare('INSERT INTO agenda(ts, updated, title, due, note) VALUES (?, ?, ?, ?, ?)').run(t, t, clean, due, note).lastInsertRowid);
  }
  updateAgenda(id, { status, due, note, title } = {}) {
    const cur = this.db.prepare('SELECT * FROM agenda WHERE id = ?').get(id);
    if (!cur) return false;
    if (status && !['acik', 'bitti', 'iptal'].includes(status)) throw new Error('Durum: acik | bitti | iptal');
    this.db.prepare('UPDATE agenda SET status = ?, due = ?, note = ?, title = ?, updated = ? WHERE id = ?')
      .run(status || cur.status, due ?? cur.due, note ?? cur.note, title || cur.title, this.now(), id);
    return true;
  }
  // Acik olanlar: tarihi yakin olan once, tarihsizler sonda
  openAgenda(limit = 30) {
    return this.db.prepare("SELECT * FROM agenda WHERE status = 'acik' ORDER BY due IS NULL, due, id LIMIT ?").all(limit);
  }
  addMusing(text) { return Number(this.db.prepare('INSERT INTO musings(ts, text) VALUES (?, ?)').run(this.now(), String(text).slice(0, 600)).lastInsertRowid); }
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

  // ---------- konusma ----------
  addMessage({ role, text, channel = 'web', urgency = null }) {
    const r = this.db.prepare('INSERT INTO messages(ts, role, text, channel, urgency) VALUES (?, ?, ?, ?, ?)').run(this.now(), role, text, channel, urgency);
    return { id: Number(r.lastInsertRowid), ts: this.now(), role, text, channel, urgency };
  }
  recentMessages(limit = 20) { return this.db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT ?').all(limit).reverse().map((m) => ({ ...m, meta: P(m.meta) })); }
  // Sahibinin mesajina verilen cevabin dusuncesi ve adimlari (arayuzde "Dusundu" kutusu)
  setMessageMeta(id, meta) {
    const old = P(this.db.prepare('SELECT meta FROM messages WHERE id = ?').get(id)?.meta) || {};
    this.db.prepare('UPDATE messages SET meta = ? WHERE id = ?').run(J({ ...old, ...meta }), id);
  }
}

function rowEvent(r) { return r ? { ...r, data: P(r.data) } : null; }
function rowAction(r) { return r ? { ...r, args: P(r.args) } : null; }
