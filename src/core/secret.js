// Anahtar saklama: Windows'ta DPAPI (sadece bu kullanici hesabi cozebilir), digerlerinde duz metin.
// Bicim: "dpapi:<base64>" ya da duz deger.
import { execFileSync } from 'node:child_process';

// Soguk acilista PowerShell sureyi asabiliyor (ikinci acilis hizli): yalniz zaman asiminda bir kez daha denenir
export function zamanAsimindaTekrar(calis) {
  try { return calis(); } catch (e) { if (e?.code !== 'ETIMEDOUT') throw e; return calis(); }
}

const PS = (script, input) => zamanAsimindaTekrar(() => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false; Add-Type -AssemblyName System.Security; ${script}`], { env: { ...process.env, SEN_IN: input }, windowsHide: true, timeout: 15000 }).toString().trim());

// Windows'ta sifreleme basarisizsa duz metne DUSMEZ: hata firlatir, kayit reddedilir.
export function protect(plain, ps = PS) {
  if (!plain) return '';
  if (process.platform !== 'win32') return plain;
  try {
    return `dpapi:${ps("[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($env:SEN_IN), $null, 'CurrentUser'))", plain)}`;
  } catch { throw new Error('Gizli bilgi şifrelenemedi, kaydedilmedi.'); }
}

export function unprotect(stored) {
  if (!stored || !String(stored).startsWith('dpapi:')) return stored || '';
  try {
    return PS("[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($env:SEN_IN), $null, 'CurrentUser'))", stored.slice(6));
  } catch { return ''; }
}

// Birden fazla degeri TEK PowerShell cagrisinda cozer. Her PowerShell acilisi 1-3 sn surer ve beklerken
// Seneschal'i kilitler; eskiden acilista her gizli deger icin ayri ayri acildigindan acilis 30 sn surebiliyordu.
export function unprotectMany(list, ps = PS) {
  const out = list.map((v) => (!v || !String(v).startsWith('dpapi:') ? v || '' : null));
  const todo = list.map((v, i) => [v, i]).filter(([, i]) => out[i] === null);
  if (!todo.length) return out;
  try {
    const json = ps("$in = $env:SEN_IN | ConvertFrom-Json; $r = @(foreach ($s in $in) { try { [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($s), $null, 'CurrentUser')) } catch { '' } }); ConvertTo-Json -Compress -InputObject $r",
      JSON.stringify(todo.map(([v]) => String(v).slice(6))));
    const plain = JSON.parse(json || '[]');
    todo.forEach(([, i], k) => { out[i] = typeof plain[k] === 'string' ? plain[k] : ''; });
  } catch { todo.forEach(([v, i]) => { out[i] = unprotect(v); }); }
  return out;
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
