// Anahtar saklama: Windows'ta DPAPI (sadece bu kullanici hesabi cozebilir), digerlerinde duz metin.
// Bicim: "dpapi:<base64>" ya da duz deger.
import { execFileSync } from 'node:child_process';

const PS = (script, input) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `Add-Type -AssemblyName System.Security; ${script}`], { env: { ...process.env, SEN_IN: input }, windowsHide: true, timeout: 15000 }).toString().trim();

export function protect(plain) {
  if (!plain) return '';
  if (process.platform !== 'win32') return plain;
  try {
    return `dpapi:${PS("[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($env:SEN_IN), $null, 'CurrentUser'))", plain)}`;
  } catch { return plain; }
}

export function unprotect(stored) {
  if (!stored || !String(stored).startsWith('dpapi:')) return stored || '';
  try {
    return PS("[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($env:SEN_IN), $null, 'CurrentUser'))", stored.slice(6));
  } catch { return ''; }
}

// Arayuzde tanimak icin ipucu: degerin en fazla dortte biri gorunur (16 haneli uygulama sifresinde 4 hane)
export function mask(s) {
  if (!s) return '';
  if (s.length < 8) return '••••';
  const n = Math.floor(s.length / 4);
  const head = Math.min(6, Math.ceil(n / 2));
  const tail = Math.min(4, n - head);
  return `${s.slice(0, head)}…${tail > 0 ? s.slice(-tail) : ''}`;
}
