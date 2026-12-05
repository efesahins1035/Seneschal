// Yerel yaziya cevirme (whisper.cpp): ses bilgisayardan cikmaz, hesap ve internet gerekmez (bir kez indirildikten sonra).
// Program ve model resmi kaynaklardan iner, SHA-256 ile dogrulanir; dogrulanmayan dosya birakilmaz.
// Kendiliginden indirmez: sahibi dogumda "sesli kullanacagim" der ya da Ayarlar'dan ister.
// Girdi 16 kHz WAV olmali (panel/pet kaydi tarayicida cevirir). Baska bicim (Telegram ogg/opus) ffmpeg varsa cevrilir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const PROGRAM = {
  url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip',
  boyut: 9168428,
  sha256: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b',
};
export const MODELLER = {
  turbo: { ad: 'Doğru (large-v3-turbo)', dosya: 'ggml-large-v3-turbo-q5_0.bin', boyut: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' },
  small: { ad: 'Hafif (small)', dosya: 'ggml-small-q5_1.bin', boyut: 190085487, sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb' },
};
const modelUrl = (dosya) => `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${dosya}`;

const tarExe = () => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
const calistir = (exe, args, { timeout = 120000 } = {}) => new Promise((resolve, reject) => {
  execFile(exe, args, { windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024 }, (e, out, err) => (e ? reject(new Error(String(err || e.message).trim().slice(-300))) : resolve(String(out))));
});

// Klasorde whisper-cli.exe'yi bul (zip icindeki yapi surumden surume degisebilir)
export function programYolu(kok) {
  const bak = (d, derinlik) => {
    let girdiler = [];
    try { girdiler = fs.readdirSync(d, { withFileTypes: true }); } catch { return null; }
    for (const g of girdiler) if (g.isFile() && /^whisper-cli(\.exe)?$/i.test(g.name)) return path.join(d, g.name);
    if (derinlik > 0) for (const g of girdiler) if (g.isDirectory()) { const y = bak(path.join(d, g.name), derinlik - 1); if (y) return y; }
    return null;
  };
  return bak(path.join(kok, 'program'), 3);
}

export function durum(kok, model = 'turbo') {
  const m = MODELLER[model] || MODELLER.turbo;
  const program = programYolu(kok);
  const modelVar = fs.existsSync(path.join(kok, m.dosya));
  return { hazir: Boolean(program && modelVar), program: Boolean(program), model: modelVar ? model : null };
}

// Indir + dogrula. ilerleme(alinan, toplam). Yarim/dogrulanmamis dosya silinir.
async function indirDogrula({ url, hedef, boyut, sha256, fetchFn, ilerleme, onceki = 0, genel = 0 }) {
  const ara = `${hedef}.yeni`;
  try {
    const r = await fetchFn(url, { redirect: 'follow', signal: AbortSignal.timeout(60 * 60e3) });
    if (!r.ok) throw new Error(`İndirilemedi (HTTP ${r.status})`);
    const ozet = crypto.createHash('sha256');
    let alinan = 0; let son = 0;
    const sayac = async function* (kaynak) {
      for await (const p of kaynak) {
        alinan += p.length;
        if (alinan > boyut) throw new Error('Dosya beklenenden büyük');
        ozet.update(p);
        if (ilerleme && Date.now() - son > 500) { son = Date.now(); ilerleme(onceki + alinan, genel); }
        yield p;
      }
    };
    await pipeline(Readable.fromWeb(r.body), sayac, fs.createWriteStream(ara));
    if (alinan !== boyut) throw new Error('Dosya eksik indi');
    if (ozet.digest('hex') !== sha256) throw new Error('Dosya doğrulanamadı (özet tutmuyor)');
    fs.renameSync(ara, hedef);
  } finally { fs.rmSync(ara, { force: true }); }
}

export async function indir({ kok, model = 'turbo', fetchFn = fetch, ac = null, ilerleme = null } = {}) {
  const m = MODELLER[model];
  if (!m) throw new Error('Bilinmeyen model');
  fs.mkdirSync(kok, { recursive: true });
  const programVar = Boolean(programYolu(kok));
  const genel = (programVar ? 0 : PROGRAM.boyut) + m.boyut;
  let onceki = 0;
  if (!programVar) {
    const zip = path.join(kok, 'program.zip');
    try {
      await indirDogrula({ url: PROGRAM.url, hedef: zip, ...PROGRAM, fetchFn, ilerleme, onceki, genel });
      const dir = path.join(kok, 'program');
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      await (ac ? ac(zip, dir) : calistir(tarExe(), ['-xf', zip, '-C', dir]));
      if (!programYolu(kok)) throw new Error('Programda whisper-cli bulunamadı');
    } finally { fs.rmSync(zip, { force: true }); }
    onceki = PROGRAM.boyut;
  }
  const hedef = path.join(kok, m.dosya);
  if (!fs.existsSync(hedef)) await indirDogrula({ url: modelUrl(m.dosya), hedef, boyut: m.boyut, sha256: m.sha256, fetchFn, ilerleme, onceki, genel });
  ilerleme?.(genel, genel);
  return durum(kok, model);
}

// WAV suresi (sn): data parcasinin boyu / bayt hizi. Okunamazsa null.
export function wavSure(buf) {
  if (!buf || buf.length < 44) return null;
  const hiz = buf.readUInt32LE(28);
  let i = 12;
  while (i + 8 <= buf.length) {
    const ad = buf.toString('ascii', i, i + 4);
    const boy = buf.readUInt32LE(i + 4);
    if (ad === 'data') return hiz ? Math.min(boy, buf.length - i - 8) / hiz : null;
    i += 8 + boy + (boy % 2);
  }
  return null;
}
// Ses baglami: saniyede 50 cerceve + pay; en az 384, en cok 1500 (tam pencere). Sure bilinmiyorsa null (varsayilan).
export const audioCtx = (sn) => (sn == null || !Number.isFinite(sn) ? null : Math.min(1500, Math.max(384, Math.ceil(sn * 50) + 128)));

// WAV mi (RIFF....WAVE)?
const wavMi = (buf) => buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE';

// data (Buffer) ya da file -> metin. terimler: ozel adlar (Whisper'a ipucu olarak verilir).
export async function cevir({ kok, model = 'turbo', data = null, file = null, dil = 'tr', terimler = [], calistirFn = calistir } = {}) {
  const m = MODELLER[model] || MODELLER.turbo;
  const program = programYolu(kok);
  const modelYolu = path.join(kok, m.dosya);
  if (!program || !fs.existsSync(modelYolu)) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-whisper-'));
  try {
    let buf = data || fs.readFileSync(file);
    let wav = path.join(tmp, 'ses.wav');
    if (wavMi(buf)) fs.writeFileSync(wav, buf);
    else {
      // Telegram ogg/opus gibi: ffmpeg varsa 16 kHz tek kanala cevrilir; yoksa yerelde cevrilemez
      const girdi = path.join(tmp, 'girdi');
      fs.writeFileSync(girdi, buf);
      try { await calistirFn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', girdi, '-ar', '16000', '-ac', '1', '-y', wav], { timeout: 60000 }); } catch { return null; }
      buf = null;
    }
    const ipucu = terimler.slice(0, 40).join(', ');
    const esler = Math.max(2, Math.min(12, (os.availableParallelism?.() || os.cpus().length) - 1));
    // Kodlayici her sesi 30 sn'ye tamamlar (sure cogunlukla burada gider): kisa seste baglami sesin boyuna indir
    // (olculdu, 3 sn ses, Ryzen 6800H: 10 sn -> 3 sn; metin ayni). 30 sn = 1500 cerceve.
    const ac = audioCtx(wavSure(fs.readFileSync(wav)));
    const args = ['-m', modelYolu, '-f', wav, '-l', dil || 'auto', '-nt', '-np', '-t', String(esler), ...(ac ? ['-ac', String(ac)] : []), ...(ipucu ? ['--prompt', ipucu] : [])];
    const out = await calistirFn(program, args, { timeout: 120000 });
    const metin = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    // Sessizlikte Whisper bazen ipucunu ya da kalip bir cumleyi "duyar": bos say
    if (!metin || (ipucu && metin.replace(/[.,!?\s]/g, '') === ipucu.replace(/[.,!?\s]/g, ''))) return null;
    return metin;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
