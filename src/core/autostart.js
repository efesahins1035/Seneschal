// Windows acilisinda baslatma: Baslangic klasorune pencere acmayan bir kisayol koyar/kaldirir.
// Sadece sahibi arayuzden acip kapatir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { powershell } from '../hands/system.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ICO = path.join(ROOT, 'pet', 'icon.ico');
const LINK = process.env.SENESCHAL_STARTUP_LINK || path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Seneschal.lnk');

export const supported = () => process.platform === 'win32';
export const isEnabled = () => supported() && fs.existsSync(LINK);

export async function setEnabled(on) {
  if (!supported()) throw new Error('Sadece Windows’ta destekleniyor');
  if (!on) { if (fs.existsSync(LINK)) fs.unlinkSync(LINK); return false; }
  // Kurulu uygulama: kisayol exe'yi acar (pet sunucuyu kendisi baslatir); ikon exe'nin kendisinden
  const paket = process.env.SENESCHAL_PAKET_EXE;
  if (paket && fs.existsSync(paket)) {
    const p = await powershell(`$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK)
    $s.TargetPath = $env:EXE; $s.Arguments = '--arka'; $s.WorkingDirectory = (Split-Path $env:EXE); $s.Description = 'Seneschal'; $s.IconLocation = $env:EXE + ',0'
    $s.Save()`, { env: { LNK: LINK, EXE: paket } });
    if (p.code !== 0 || !fs.existsSync(LINK)) throw new Error(`Kısayol oluşturulamadı: ${p.stderr.slice(0, 200)}`);
    return true;
  }
  const r = await powershell(`$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK)
    $s.TargetPath = "$env:WINDIR\\System32\\wscript.exe"; $s.Arguments = '"' + $env:VBS + '"'
    $s.WorkingDirectory = $env:ROOTDIR; $s.Description = 'Seneschal'
    if ($env:ICO -and (Test-Path $env:ICO)) { $s.IconLocation = $env:ICO + ',0' }
    $s.Save()`,
  { env: { LNK: LINK, VBS: path.join(ROOT, 'Seneschal-arka.vbs'), ROOTDIR: ROOT, ICO } });
  if (r.code !== 0 || !fs.existsSync(LINK)) throw new Error(`Kısayol oluşturulamadı: ${r.stderr.slice(0, 200)}`);
  return true;
}
