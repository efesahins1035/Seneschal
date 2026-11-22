// Sesli uyanma modeli (Vosk Turkce kucuk, ~35 MB): sahibi Ayarlar -> Ses'te "Indir" deyince iner.
// Resmi kaynaktan zip gelir; pet'teki tanima (vosk-browser) tar.gz ister: Windows'un kendi tar'i (bsdtar) cevirir.
// Kendiliginden indirmez; yalniz sahibinin tiklamasiyla. Yarim kalan dosya birakilmaz.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const MODEL_URL = 'https://alphacephei.com/vosk/models/vosk-model-small-tr-0.3.zip';
const EN_KUCUK = 20e6; // daha kucukse bozuk ya da hata sayfasi
const EN_BUYUK = 80e6;

const tarExe = () => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
const calistir = (exe, args) => new Promise((resolve, reject) => {
  execFile(exe, args, { windowsHide: true, timeout: 120000 }, (e, _o, err) => (e ? reject(new Error(String(err || e.message).trim().slice(0, 300))) : resolve()));
});

// hedef: .ses/vosk-tr.tar.gz. ilerleme(alinan, toplam)
export async function modelIndir({ hedef, url = MODEL_URL, fetchFn = fetch, cevir = null, ilerleme = null } = {}) {
  const dir = path.dirname(hedef);
  fs.mkdirSync(dir, { recursive: true });
  const zip = path.join(dir, 'indiriliyor.zip');
  const ara = `${hedef}.yeni`;
  try {
    const r = await fetchFn(url, { redirect: 'follow', signal: AbortSignal.timeout(15 * 60e3) });
    if (!r.ok) throw new Error(`Model indirilemedi (HTTP ${r.status})`);
    const toplam = Number(r.headers.get('content-length')) || 0;
    if (toplam && (toplam < EN_KUCUK || toplam > EN_BUYUK)) throw new Error('Model dosyasının boyutu beklenmedik');
    let alinan = 0;
    let son = 0;
    const sayac = async function* (kaynak) {
      for await (const p of kaynak) {
        alinan += p.length;
        if (alinan > EN_BUYUK) throw new Error('Model dosyası beklenenden büyük');
        if (ilerleme && Date.now() - son > 500) { son = Date.now(); ilerleme(alinan, toplam); }
        yield p;
      }
    };
    await pipeline(Readable.fromWeb(r.body), sayac, fs.createWriteStream(zip));
    if (alinan < EN_KUCUK) throw new Error('Model dosyası eksik indi');
    // zip -> tar.gz (klasor yapisi korunur: vosk-model-small-tr-0.3/...)
    await (cevir ? cevir(zip, ara) : calistir(tarExe(), ['-czf', ara, `@${zip}`]));
    fs.renameSync(ara, hedef);
    ilerleme?.(alinan, toplam || alinan);
    return { ok: true, boyut: fs.statSync(hedef).size };
  } finally {
    fs.rmSync(zip, { force: true });
    fs.rmSync(ara, { force: true });
  }
}
