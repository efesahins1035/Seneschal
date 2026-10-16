// Komut risk siniflandirmasi (Tulpar'dan). Uc seviye:
//  safe    -> sormadan calisir (salt okuma)
//  confirm -> kullanici onayi ister ("bu oturumda hep izin ver" secilebilir)
//  danger  -> her seferinde kirmizi uyariyla onay ister, otomatik onaylanamaz

const DANGER = [
  /\b(Remove-Item|rm|ri|del|erase|rmdir|rd)\b[^|;\n]*(-Recurse|-r\b|\/s\b|-rf|-fr)/i,
  /\brm\s+-[a-z]*r[a-z]*f/i,
  /\bFormat-(Volume|Disk)\b|\bformat\s+[a-z]:/i,
  /\b(diskpart|bcdedit|vssadmin|cipher\s+\/w|takeown|icacls)\b/i,
  /\b(Clear-RecycleBin|Clear-Disk|Initialize-Disk|Remove-Partition)\b/i,
  /\breg(\.exe)?\s+(delete|add)\b|\bRemove-ItemProperty\b|\bSet-ItemProperty\b[^|;\n]*HK(LM|CU)/i,
  /\b(Stop-Computer|Restart-Computer|shutdown(\.exe)?)\b/i,
  /\bSet-ExecutionPolicy\b|\bSet-MpPreference\b|\bAdd-MpPreference\b|\bDisable-/i,
  /\bnet\s+(user|localgroup)\b|\b(New|Remove|Set)-LocalUser\b/i,
  /\b(Invoke-Expression|iex)\b|DownloadString|\bInvoke-WebRequest\b[^|;\n]*\|\s*(iex|Invoke-Expression)/i,
  /\bschtasks(\.exe)?\s+\/(create|delete|change)\b|\b(Register|Unregister)-ScheduledTask\b/i,
  /\bStop-Process\b[^|;\n]*-Name\s+(explorer|winlogon|csrss|lsass|svchost)\b/i,
  /[a-z]:\\(windows|program files|programdata)\\/i,
];

// Bastan sona salt-okuma olan komutlar: her parca bu fiillerden biriyle baslamali
const SAFE_VERBS = /^(Get-[A-Za-z]+|Test-Path|Test-Connection|Select-Object|Select-String|Where-Object|Sort-Object|Measure-Object|Format-(Table|List|Wide)|Out-String|ConvertTo-Json|ConvertFrom-Json|Group-Object|ForEach-Object|Resolve-Path|Split-Path|Join-Path|dir|ls|gci|cat|type|gc|echo|Write-Output|whoami|hostname|ipconfig|systeminfo|tasklist|where(\.exe)?|nslookup|ping|tree|ver|date|\$PSVersionTable)\b/i;
const WRITE_HINT = /\b(Set-|New-|Remove-|Add-|Clear-|Move-|Copy-|Rename-|Start-|Stop-|Restart-|Install-|Uninstall-|Out-File|Export-|Invoke-)|>>?|\bdel\b|\bcopy\b|\bmove\b/i;

// Salt okuma fiilleriyle baslayan bir komut da nesne uzerinden is yapabilir:
// (Get-Item x).Delete(), $_.Kill(), & $_.FullName, . betik.ps1, ForEach-Object Kill
const READ_METHODS = new Set(['tostring', 'toupper', 'tolower', 'toupperinvariant', 'tolowerinvariant', 'trim', 'trimstart', 'trimend', 'split', 'substring', 'replace', 'contains', 'startswith', 'endswith', 'indexof', 'lastindexof', 'padleft', 'padright', 'gettype', 'equals', 'compareto', 'getvalue', 'getenvironmentvariable', 'adddays', 'addhours', 'addminutes', 'tolocaltime', 'touniversaltime']);
function objectActions(c) {
  for (const m of c.matchAll(/\.\s*([A-Za-z_]\w*)\s*\(/g)) if (!READ_METHODS.has(m[1].toLowerCase())) return `nesne metodu: ${m[1]}()`;
  if (/(^|[\s;|{(])&\s*[^&\s]/.test(c)) return 'çağrı operatörü (&)';
  if (/(^|[;|{(])\s*\.\s+[^\s.]/.test(c)) return 'betik yükleme (.)';
  if (/\b(ForEach-Object|foreach|%)\s+(-MemberName\s+)?[A-Za-z_]/i.test(c)) return 'ForEach-Object ile üye çağrısı';
  return null;
}

const SECRET_HINT = /\.(ssh|gnupg|aws|azure|kube)\b|\bid_(rsa|dsa|ecdsa|ed25519)\b|Login Data|\bCookies\b|Web Data|key[34]\.db|logins\.json|cookies\.sqlite|\.(kdbx|pem|pfx|p12)\b|\.env\b(?!\.(example|sample|template))|Seneschal[\\/]data|ConvertFrom-SecureString|Get-Credential|cmdkey|vaultcmd|\bdpapi\b/i;

export function classifyCommand(cmd) {
  const c = String(cmd || '').trim();
  if (!c) return { level: 'safe', reason: 'boş' };
  for (const re of DANGER) if (re.test(c)) return { level: 'danger', reason: `riskli kalıp: ${re.source.slice(0, 40)}` };
  // ForEach-Object icinde yazma yapilabilir; o yuzden yazma ipucu varsa onay iste
  if (WRITE_HINT.test(c)) return { level: 'confirm', reason: 'değişiklik yapabilir' };
  const obj = objectActions(c);
  if (obj) return { level: 'confirm', reason: `değişiklik yapabilir (${obj})` };
  // Salt okuma da olsa gizli dosyalara dokunan komut sorulur (dosya_oku'nun hassas dosya korumasi atlatilmasin)
  if (SECRET_HINT.test(c)) return { level: 'confirm', reason: 'hassas dosya (anahtar, şifre ya da oturum bilgisi)' };
  const parts = splitPipeline(c);
  if (parts.every((p) => SAFE_VERBS.test(p.replace(/^\(+/, '')))) return { level: 'safe', reason: 'salt okuma' };
  return { level: 'confirm', reason: 'bilinmeyen komut' };
}

// Komutu | ; && || ile parcalara ayirir; tirnak, {} ve () icindekileri bolmez
// (or. Select-Object @{N='x';E={...}} tek parca kalir)
export function splitPipeline(cmd) {
  const parts = [];
  let cur = '';
  let depth = 0;
  let quote = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '{' || ch === '(') depth++;
    if ((ch === '}' || ch === ')') && depth > 0) depth--;
    if (depth === 0 && (ch === '|' || ch === ';' || (ch === '&' && cmd[i + 1] === '&'))) {
      if (cmd[i + 1] === ch) i++;
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

// Dosya yazma: sistem klasorleri ve proje disi kritik yerler tehlikeli
export function classifyPath(p) {
  const s = String(p || '').replace(/\//g, '\\').toLowerCase();
  if (/^[a-z]:\\(windows|program files|program files \(x86\)|programdata)(\\|$)/.test(s)) return 'danger';
  if (/\\appdata\\roaming\\microsoft\\windows\\start menu\\programs\\startup/.test(s)) return 'danger';
  if (/\.(exe|dll|sys|bat|cmd|ps1|vbs|reg|lnk)$/.test(s)) return 'danger';
  return 'confirm';
}
