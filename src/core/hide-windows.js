// Windows'ta Seneschal arka planda (konsolsuz) calisir. Bu durumda bir konsol programi (powershell, cmd,
// WhatsApp'in chrome-headless-shell'i...) gizli pencere istenmeden baslatilirsa her biri ekranda bir cmd
// penceresi acar. Kutuphaneler (or. Puppeteer) bu ayari vermedigi icin varsayilani burada degistiriyoruz:
// windowsHide belirtilmemisse true olur. Bilerek gorunur acilanlar (windowsHide: false) etkilenmez.
// main.js'in ILK importu olmali: sonra yuklenen her modul (CJS ya da ESM) yamali fonksiyonlari gorur.
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const isOpts = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Secenek nesnesinin yeri: spawn/execFile(dosya, [argumanlar], secenekler, cb) ya da exec(komut, secenekler, cb)
function withHidden(args, hasArgList) {
  const out = [...args];
  let i = 1;
  if (hasArgList && Array.isArray(out[1])) i = 2;
  if (isOpts(out[i])) {
    if (out[i].windowsHide === undefined) out[i] = { ...out[i], windowsHide: true };
  } else {
    out.splice(i, 0, { windowsHide: true });
  }
  return out;
}

export function installHiddenWindows(mod = cp) {
  if (mod.__seneschalHidden) return;
  const table = { spawn: true, spawnSync: true, execFile: true, execFileSync: true, exec: false, execSync: false };
  for (const [name, hasArgList] of Object.entries(table)) {
    const orig = mod[name];
    if (typeof orig !== 'function') continue;
    const patched = function (...args) { return orig.apply(this, withHidden(args, hasArgList)); };
    // util.promisify(exec/execFile) gibi kullanimlar bozulmasin
    for (const sym of Object.getOwnPropertySymbols(orig)) patched[sym] = orig[sym];
    mod[name] = patched;
  }
  Object.defineProperty(mod, '__seneschalHidden', { value: true });
  syncBuiltinESMExports();
}

if (process.platform === 'win32') installHiddenWindows();

export { withHidden };
