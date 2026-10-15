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

export const mask = (s) => (s ? `${s.slice(0, 6)}…${s.slice(-4)}` : '');
