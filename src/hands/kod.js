// Kod isi: sahibinin sectigi kodlama araci (Claude Code, Codex) arka planda calisir. Konusan zihin beklemez:
// is hemen numara alir, adimlar arayuze akar, bitince fark (diff) gosterilir ve sonuc olay olarak zihne gelir.
// Yalniz izinli klasorlerde (Ayarlar: kod.alanlar); git deposundaysa ayri dalda ve ayri calisma kopyasinda (worktree),
// ana dala dokunmaz, gondermez (push yok). Araclarin anahtarlarina dokunulmaz: her arac kendi girisini kullanir.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../core/log.js';

// Gorev metni komut satirina hic girmez, standart girdiden verilir: Windows'ta .cmd kabuk gerektirir ve
// kabuga giden metin enjeksiyona acik olurdu. Argumanlar sabit.
export const ARACLAR = {
  claude: { ad: 'Claude Code', komut: 'claude', args: ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits'] },
  codex: { ad: 'Codex', komut: 'codex', args: ['exec', '--full-auto', '-'] },
};
const ZAMAN_ASIMI = 30 * 60e3;
const FARK_SINIRI = 60000;

// Bu bilgisayarda kurulu kodlama araclari (PATH'te)
export function kurulular(spawnSyncFn = spawnSync) {
  const bul = process.platform === 'win32' ? 'where' : 'which';
  return Object.keys(ARACLAR).filter((k) => { try { return spawnSyncFn(bul, [ARACLAR[k].komut], { windowsHide: true }).status === 0; } catch { return false; } });
}

// Secili arac: ayar bos ise kurulu olan ilki; 'kendi' devretmez
export function secili(ayar = {}, kurulu = null) {
  if (ayar.arac === 'kendi') return null;
  if (ayar.arac && ARACLAR[ayar.arac]) return ayar.arac;
  return (kurulu || kurulular())[0] || null;
}

const kok = (p) => path.resolve(String(p || '')).toLowerCase().replace(/[\\/]+$/, '');
// Klasor izinli alanlardan birinin icinde mi (alanin kendisi dahil)
export function alanIcinde(klasor, alanlar = []) {
  if (!klasor) return false;
  const k = kok(klasor);
  return alanlar.some((a) => { const r = kok(a); return r && (k === r || k.startsWith(r + path.sep)); });
}

const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, maxBuffer: 20e6 });
const gitMi = (klasor) => git(klasor, ['rev-parse', '--is-inside-work-tree']).stdout?.trim() === 'true';

// Claude Code stream-json satirindan arayuz adimi (ve gerekiyorsa pencere)
export function claudeSatiri(satir) {
  let j; try { j = JSON.parse(satir); } catch { return null; }
  if (j.type === 'result') return { sonuc: String(j.result || '').trim(), hata: j.is_error ? (j.result || 'hata') : null };
  if (j.type !== 'assistant') return null;
  const adimlar = [];
  for (const c of j.message?.content || []) {
    if (c.type === 'text' && c.text?.trim()) adimlar.push({ yazi: c.text.trim().slice(0, 300) });
    if (c.type !== 'tool_use') continue;
    const g = c.input || {};
    const dosya = g.file_path || g.path || '';
    const adim = { yazi: `${c.name}${dosya ? ` ${path.basename(dosya)}` : g.command ? `: ${String(g.command).slice(0, 120)}` : ''}` };
    if (c.name === 'Write' && g.content != null) adim.pencere = { tur: 'kod', baslik: dosya, dil: path.extname(dosya).slice(1).toLowerCase(), icerik: String(g.content).slice(0, 20000) };
    if (c.name === 'Edit' && g.old_string != null) {
      const sat = (t, on) => String(t).split('\n').map((x) => on + x).join('\n');
      adim.pencere = { tur: 'fark', baslik: dosya, dil: 'diff', icerik: `--- a/${dosya}\n+++ b/${dosya}\n@@ -1 +1 @@\n${sat(g.old_string, '-')}\n${sat(g.new_string ?? '', '+')}`.slice(0, 20000) };
    }
    adimlar.push(adim);
  }
  return { adimlar };
}

let sayac = 0;
export const isler = new Map(); // id -> { id, klasor, dal, arac, durum, proc, baslangic }

// Isi baslatir; hemen { id, ... } doner. ui(p): arayuze olay; bitti(ozet): zihne olay.
export function isBaslat({ arac, klasor, gorev, dataDir, ui = () => {}, bitti = () => {}, spawnFn = spawn }) {
  const A = ARACLAR[arac];
  if (!A) throw new Error('Kodlama aracı seçili değil.');
  if (!fs.existsSync(klasor) || !fs.statSync(klasor).isDirectory()) throw new Error(`Klasör yok: ${klasor}`);
  const id = `${Date.now().toString(36)}${(++sayac).toString(36)}`;
  let cwd = klasor;
  let dal = null;
  if (gitMi(klasor)) {
    dal = `seneschal/kod-${id}`;
    const wt = path.join(dataDir, 'kod', id);
    fs.mkdirSync(path.dirname(wt), { recursive: true });
    const r = git(klasor, ['worktree', 'add', '-b', dal, wt]);
    if (r.status !== 0) throw new Error(`Ayrı dal açılamadı: ${(r.stderr || '').trim().slice(0, 200)}`);
    cwd = wt;
  }
  const is = { id, klasor, dal, cwd, arac, durum: 'calisiyor', baslangic: Date.now() };
  isler.set(id, is);
  ui({ type: 'kod', id, durum: 'basladi', arac: A.ad, klasor, dal, gorev: gorev.slice(0, 300) });
  // Windows'ta .cmd/.exe kabuktan bulunur; komut tek satir (argumanlar sabit, gorev stdin'den)
  const win = process.platform === 'win32';
  const proc = win ? spawnFn([A.komut, ...A.args].join(' '), [], { cwd, windowsHide: true, shell: true, env: process.env })
    : spawnFn(A.komut, A.args, { cwd, windowsHide: true, env: process.env });
  is.proc = proc;
  proc.stdin?.on('error', () => {});
  proc.stdin?.end(gorev);
  let tampon = '';
  let sonuc = '';
  let hata = null;
  const satirIsle = (s) => {
    if (!s.trim()) return;
    if (arac === 'claude') {
      const r = claudeSatiri(s);
      if (!r) return;
      if (r.sonuc != null) { sonuc = r.sonuc; hata = r.hata; return; }
      for (const a of r.adimlar) ui({ type: 'kod', id, durum: 'adim', yazi: a.yazi, ...(a.pencere ? { pencere: a.pencere } : {}) });
    } else { sonuc = `${sonuc}\n${s}`.slice(-4000); ui({ type: 'kod', id, durum: 'adim', yazi: s.slice(0, 300) }); }
  };
  proc.stdout?.on('data', (d) => { tampon += d; let i; while ((i = tampon.indexOf('\n')) >= 0) { satirIsle(tampon.slice(0, i)); tampon = tampon.slice(i + 1); } });
  let hataMetni = '';
  proc.stderr?.on('data', (d) => { hataMetni = `${hataMetni}${d}`.slice(-2000); });
  const zaman = setTimeout(() => { hata = 'Zaman aşımı (30 dk)'; try { proc.kill(); } catch { /* */ } }, ZAMAN_ASIMI);
  zaman.unref?.();
  proc.on('error', (e) => { hata = e.code === 'ENOENT' ? `${A.ad} bulunamadı` : e.message; });
  proc.on('close', (code) => {
    clearTimeout(zaman);
    if (tampon) satirIsle(tampon);
    if (code !== 0 && !hata) hata = (hataMetni.trim() || `çıkış ${code}`).slice(0, 400);
    let fark = '';
    let dosyalar = [];
    if (dal) {
      git(cwd, ['add', '-A']);
      fark = git(cwd, ['diff', '--cached']).stdout || '';
      dosyalar = (git(cwd, ['diff', '--cached', '--name-only']).stdout || '').split('\n').filter(Boolean);
      if (dosyalar.length) git(cwd, ['-c', 'user.name=Seneschal', '-c', 'user.email=seneschal@localhost', 'commit', '-q', '-m', `Seneschal kod işi ${id}: ${gorev.slice(0, 60)}`]);
    }
    is.durum = hata ? 'hata' : 'bitti';
    is.proc = null;
    if (fark) ui({ type: 'kod', id, durum: 'fark', pencere: { tur: 'fark', baslik: `${dal} · ${dosyalar.length} dosya`, dil: 'diff', icerik: fark.slice(0, FARK_SINIRI) } });
    ui({ type: 'kod', id, durum: is.durum, hata, ozet: sonuc.trim().slice(0, 600), dosyalar });
    log.info(`Kod işi ${id} ${is.durum}${hata ? `: ${hata}` : ''} (${dosyalar.length} dosya)`);
    bitti({ id, durum: is.durum, hata, ozet: sonuc.trim().slice(0, 1500), dosyalar, dal, klasor, calismaKopyasi: dal ? cwd : null });
  });
  return { id, dal, cwd };
}

export function isDurdur(id) {
  const is = isler.get(id);
  if (!is?.proc) return false;
  try { is.proc.kill(); } catch { /* */ }
  return true;
}
