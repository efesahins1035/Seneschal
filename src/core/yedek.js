// Yedekler (data/yedekler):
//   gunluk/seneschal-YYYY-AA-GG.db  her gun bir, son 7 gun; yaninda o gunun ayarlari (ayarlar-*.json, yetkiler-*.json)
//   surum/<eski surum>-YYYY-AA-GG/  yeni surum veriyi ilk kez acmadan once alinir, son 3
//   <zaman>/                        sifirlamada tasinan veri; <zaman>-geri/ geri yuklemede kenara konan veri
// Veritabani dosyasi butun ve tutarlidir (VACUUM INTO). Geri yukleme: Ayarlar > Veri > Yedekler (app.geriYukle).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { TZ } from './zaman.js';

const SAKLA = 7;
const SURUM_SAKLA = 3;
const AD = /^seneschal-(\d{4}-\d{2}-\d{2})\.db$/;
const YAN = /^(?:ayarlar|yetkiler)-(\d{4}-\d{2}-\d{2})\.json$/;
const YAN_DOSYALAR = ['ayarlar', 'yetkiler'];
const kok = (dataDir) => path.join(dataDir, 'yedekler');
const klasor = (dataDir) => path.join(kok(dataDir), 'gunluk');
const surumKlasoru = (dataDir) => path.join(kok(dataDir), 'surum');
const gunAdi = (now) => new Date(now).toLocaleDateString('en-CA', { timeZone: TZ() });
const listele = (dir) => { try { return fs.readdirSync(dir); } catch { return []; } };

// Once gecici ad: yarim kalan yedek tamam sanilmasin ve eskileri silmesin
function kopyala(db, hedef) {
  const gecici = path.join(path.dirname(hedef), 'yarim.tmp');
  fs.rmSync(gecici, { force: true });
  db.prepare('VACUUM INTO ?').run(gecici);
  fs.renameSync(gecici, hedef);
}

// Bugunun yedegi yoksa alir; dosya yolunu, gerek yoksa null doner
export function gunlukYedek(store, dataDir, now = store.now()) {
  const dir = klasor(dataDir);
  const gun = gunAdi(now);
  const hedef = path.join(dir, `seneschal-${gun}.db`);
  if (fs.existsSync(hedef)) return null;
  fs.mkdirSync(dir, { recursive: true });
  kopyala(store.db, hedef);
  for (const ad of YAN_DOSYALAR) {
    const src = path.join(dataDir, `${ad}.json`);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, `${ad}-${gun}.json`));
  }
  const dosyalar = listele(dir);
  const kalan = new Set(dosyalar.map((x) => x.match(AD)?.[1]).filter(Boolean).sort().slice(-SAKLA));
  for (const f of dosyalar) { const g = (f.match(AD) || f.match(YAN))?.[1]; if (g && !kalan.has(g)) fs.rmSync(path.join(dir, f), { force: true }); }
  return hedef;
}

// Sahibi bir seyi unutturunca eski yedeklerde de kalmaz: gunluk ve surum yedeklerinin verisi silinir, guncel halden yenisi alinir
export function yedekleriYenile(store, dataDir) {
  for (const s of listele(surumKlasoru(dataDir))) fs.rmSync(path.join(surumKlasoru(dataDir), s, 'seneschal.db'), { force: true });
  const dir = klasor(dataDir);
  if (!fs.existsSync(dir)) return null;
  for (const f of listele(dir).filter((x) => AD.test(x))) fs.rmSync(path.join(dir, f), { force: true });
  return gunlukYedek(store, dataDir);
}

// Surum degistiyse, yeni kod veriye dokunmadan once eski hali saklanir. Isaret (surum.txt) yalniz yedek alininca yazilir:
// alinamazsa sonraki acilista yeniden denenir. Doner: yedek klasoru ya da null.
export function surumYedegi(dataDir, surum, now = Date.now()) {
  const isaret = path.join(dataDir, 'surum.txt');
  const onceki = fs.existsSync(isaret) ? fs.readFileSync(isaret, 'utf8').trim() : '';
  if (onceki === surum) return null;
  const db = path.join(dataDir, 'seneschal.db');
  let dir = null;
  if (fs.existsSync(db)) {
    const ana = surumKlasoru(dataDir);
    const ad = onceki.replace(/[^0-9A-Za-z.]/g, '') || 'onceki';
    dir = path.join(ana, `${ad}-${gunAdi(now)}`);
    fs.mkdirSync(dir, { recursive: true });
    const d = new DatabaseSync(db);
    try { kopyala(d, path.join(dir, 'seneschal.db')); } finally { d.close(); }
    for (const a of YAN_DOSYALAR) if (fs.existsSync(path.join(dataDir, `${a}.json`))) fs.copyFileSync(path.join(dataDir, `${a}.json`), path.join(dir, `${a}.json`));
    const eski = listele(ana).map((x) => ({ x, t: fs.statSync(path.join(ana, x)).mtimeMs })).sort((a, b) => b.t - a.t).slice(SURUM_SAKLA);
    for (const { x } of eski) fs.rmSync(path.join(ana, x), { recursive: true, force: true });
  }
  fs.writeFileSync(isaret, `${surum}\n`);
  return dir;
}

// Geri yuklenebilen yedekler, yeniden eskiye. id yalniz bu listeden gelir (disaridan yol verilemez).
export function yedekListesi(dataDir) {
  const out = [];
  const ekle = (id, tur, ek = {}) => { try { const s = fs.statSync(path.join(kok(dataDir), id)); if (s.isFile()) out.push({ id, tur, ts: s.mtimeMs, boyut: s.size, ...ek }); } catch { /* yok */ } };
  for (const f of listele(klasor(dataDir))) if (AD.test(f)) ekle(`gunluk/${f}`, 'gunluk');
  for (const s of listele(surumKlasoru(dataDir))) ekle(`surum/${s}/seneschal.db`, 'surum', { surum: s.replace(/-\d{4}-\d{2}-\d{2}$/, '').replace(/^onceki$/, '') });
  for (const k of listele(kok(dataDir))) {
    const m = k.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-\d+Z(-geri|-bozuk)?$/);
    // Klasorun adi tasindigi an; dosyanin tarihi son yazilan andir (o an gosterilir)
    if (m && m[5] !== '-bozuk') ekle(`${k}/seneschal.db`, m[5] ? 'geri' : 'sifirlama', { ts: Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`) });
  }
  return out.sort((a, b) => b.ts - a.ts);
}

export function yedekYolu(dataDir, id) {
  const y = yedekListesi(dataDir).find((x) => x.id === id);
  if (!y) throw Object.assign(new Error('Yedek bulunamadı'), { code: 404 });
  return path.join(kok(dataDir), y.id);
}

// Dosya acilabiliyor ve icinde Seneschal verisi var mi
export function saglamMi(dosya) {
  let d = null;
  try {
    d = new DatabaseSync(dosya, { readOnly: true });
    return d.prepare('PRAGMA quick_check').get().quick_check === 'ok' && Boolean(d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'messages'").get());
  } catch { return false; } finally { try { d?.close(); } catch { /* acilmadi */ } }
}

const BOZUK = /malformed|not a database|disk image/i;
// Veritabani bozulmussa en yeni saglam yedekle degistirir; bozuk dosya silinmez, yedekler/<zaman>-bozuk altina tasinir.
// Yedek yoksa dokunmaz ve null doner (cagiran hatayi oldugu gibi verir).
export function bozuksaKurtar(dataDir, hata, now = Date.now()) {
  if (!BOZUK.test(String(hata?.message))) return null;
  const y = yedekListesi(dataDir).filter((x) => x.tur !== 'sifirlama').find((x) => saglamMi(path.join(kok(dataDir), x.id)));
  if (!y) return null;
  const kenar = path.join(kok(dataDir), `${new Date(now).toISOString().replace(/[:.]/g, '-')}-bozuk`);
  fs.mkdirSync(kenar, { recursive: true });
  for (const f of ['seneschal.db', 'seneschal.db-wal', 'seneschal.db-shm']) if (fs.existsSync(path.join(dataDir, f))) fs.renameSync(path.join(dataDir, f), path.join(kenar, f));
  fs.copyFileSync(path.join(kok(dataDir), y.id), path.join(dataDir, 'seneschal.db'));
  return y;
}

// ayarlar.json okunamiyorsa son gunluk yedekteki hali konur; bozuk dosya .bozuk adiyla kalir
export function ayarlariKurtar(dataDir) {
  const dosya = path.join(dataDir, 'ayarlar.json');
  const okunur = (f) => { try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return Boolean(v && typeof v === 'object'); } catch { return false; } };
  if (!fs.existsSync(dosya) || okunur(dosya)) return null;
  const dir = klasor(dataDir);
  const y = listele(dir).filter((x) => /^ayarlar-/.test(x) && YAN.test(x)).sort().reverse().find((x) => okunur(path.join(dir, x)));
  if (!y) return null;
  fs.copyFileSync(dosya, fs.existsSync(`${dosya}.bozuk`) ? `${dosya}.bozuk-${Date.now()}` : `${dosya}.bozuk`);
  fs.copyFileSync(path.join(dir, y), dosya);
  return y;
}
