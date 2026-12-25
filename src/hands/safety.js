import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Komut risk siniflandirmasi (Tulpar'dan). Uc seviye:
//  safe    -> sormadan calisir (salt okuma)
//  confirm -> kullanici onayi ister ("bu oturumda hep izin ver" secilebilir)
//  danger  -> her seferinde kirmizi uyariyla onay ister, otomatik onaylanamaz

const DANGER = [
  /\b(Remove-Item|rm|ri|del|erase|rmdir|rd)\b[^|;\n]*(-r(e(c(u(r(s(e)?)?)?)?)?)?\b|\/s\b|-rf|-fr)/i,
  /\b(Get-ChildItem|gci|dir|ls)\b[^;\n]*\s-r(e(c(u(r(s(e)?)?)?)?)?)?\b[^;\n]*\|\s*(Remove-Item|ri|rm|del|erase)\b/i,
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
];

// Bastan sona salt-okuma olan komutlar: her parca bu fiillerden biriyle baslamali
const SAFE_VERBS = /^(Get-[A-Za-z]+|Test-Path|Test-Connection|Select-Object|Select-String|Where-Object|Sort-Object|Measure-Object|Format-(Table|List|Wide)|Out-String|ConvertTo-Json|ConvertFrom-Json|Group-Object|ForEach-Object|Resolve-Path|Split-Path|Join-Path|dir|ls|gci|cat|type|gc|echo|Write-Output|whoami|hostname|ipconfig|systeminfo|tasklist|where(\.exe)?|nslookup|ping|tree|ver|date|findstr|more|\$PSVersionTable)(?![\w-])/i;
const WRITE_HINT = /\b(Set-|New-|Remove-|Add-|Clear-|Move-|Copy-|Rename-|Start-|Stop-|Restart-|Install-|Uninstall-|Out-File|Export-|Invoke-)|>>?|\bdel\b|\bcopy\b|\bmove\b/i;

// Salt okuma fiilleriyle baslayan bir komut da nesne uzerinden is yapabilir:
// (Get-Item x).Delete(), $_.Kill(), & $_.FullName, . betik.ps1, ForEach-Object Kill
const READ_METHODS = new Set(['tostring', 'toupper', 'tolower', 'toupperinvariant', 'tolowerinvariant', 'trim', 'trimstart', 'trimend', 'split', 'substring', 'replace', 'contains', 'startswith', 'endswith', 'indexof', 'lastindexof', 'padleft', 'padright', 'gettype', 'equals', 'compareto', 'getvalue', 'getenvironmentvariable', 'adddays', 'addhours', 'addminutes', 'tolocaltime', 'touniversaltime']);
function objectActions(c) {
  // metot adi tirnakli da olabilir: $_.'Delete'(), ."Invoke"()
  for (const m of c.matchAll(/\.\s*(['"]?)([A-Za-z_]\w*)\1\s*\(/g)) if (!READ_METHODS.has(m[2].toLowerCase())) return `nesne metodu: ${m[2]}()`;
  if (/[\w)\]'"}]\s*\.\s*\(/.test(c)) return 'dinamik üye çağrısı (.(...))';
  if (/(^|[\s;|{(])&\s*[^&\s]/.test(c)) return 'çağrı operatörü (&)';
  if (/(^|[;|{(\r\n])\s*\.(?!\d)/.test(c)) return 'betik yükleme ya da yol çağrısı (.)';
  if (/\b(ForEach-Object|foreach|%)\s+(-MemberName\s+)?[A-Za-z_]/i.test(c)) return 'ForEach-Object ile üye çağrısı';
  return null;
}

// ---------------------------------------------------------------------------
// Gizli dosya ve ag cikisi korumasi. Kural yigini yerine uc kavram:
//  1. Normallestirme: backtick, \.\ , x\..\ , cift ayirici, ileri egik, sondaki nokta/bosluk,
//     buyuk/kucuk harf; ev klasoru (~, $HOME, $env:USERPROFILE, C:\Users\<ad>) tek bicime iner.
//  2. Hassas kok (ANCHORS): bilinen gizli yerler. Bir yol (a) bunun icindeyse ya da ona
//     eslesebilen ayirt edici bir joker tasiyorsa, (b) bunun ATASI olup zincir icerik okuyor ve
//     dinamik secimle (yineleme, ikinci listeleme, joker, Where-Object) oraya ulasabiliyorsa,
//     (c) kok belirsizse ($degisken, (alt ifade)) ve zincir icerik okuyorsa -> sor.
//  3. Yalniz listeleme (ad gosterir, icerik gostermez) joker/uzanti yuzunden sorulmaz;
//     hassas klasorun icini listelemek sorulur.
// Ag: UNC (\\host) ve ad cozen/ping atan komutlar yalniz localhost ya da IP literaliyle serbest.
// ---------------------------------------------------------------------------

// Hassas ad ve yerler (normallestirilmis, kucuk harfli metinde aranir)
const SENS_TEXT = /(?<![\w.-])\.(ssh|gnupg|aws|azure|kube|docker|npmrc|git-credentials|pypirc)(?![\w-])|(?<![\w.-])[._]netrc(?![\w-])|\bid_(rsa|dsa|ecdsa|ed25519)\b|login data|\bcookies\b|web data|local state|key[34]\.db|cert9\.db|logins\.json|cookies\.sqlite|\.(kdbx|pem|pfx|p12)\b|\.env\b(?!\.(example|sample|template))|seneschal[\w .-]*\\(?:[^\\\s'"]*\\)*(data|\.tarayici|\.wwebjs_auth)(?![\w.-])|\b(ayarlar\.json|yetkiler\.json|calisiyor\.kilit|seneschal\.db(-wal|-shm|-journal)?)(?![\w-])|\\data\\(settings|perms|permissions)\.json|\bcredentials\b|microsoft\\(protect|vault)\b|\btdata\b|github cli|\\psreadline\b|consolehost_history|convertfrom-securestring|get-credential|get-clipboard|\bgcb\b|cmdkey|vaultcmd|\bdpapi\b|~\d/i;
// Kayit defterinde oturum/kimlik bilgisi tasiyan yollar (PuTTY, WinSCP Sessions; Credentials/Password/Token)
const REG_SENS = /\b(hk(cu|lm|cr|u|cc)|hkey_[a-z_]+|registry::)[:\\\s]?[^\n|;]*\b(sessions|credentials?|passw\w*|tokens?|simontatham|prikryl|winscp)\b|\breg(\.exe)?\s+(query|export|save)\b[^\n|;]*\b(sessions|credentials?|passw\w*|tokens?)\b|\bhk(cu|lm):[^\n|;]*\s-(name|path)\s+['"]?(passw\w*|tokens?|credentials?)/i;
// Ortam degiskenleri: yalniz zararsiz olanlar serbest (API anahtarlari ortamda durabilir)
const SAFE_ENV = '(USERPROFILE|LOCALAPPDATA|APPDATA|TEMP|TMP|USERNAME|COMPUTERNAME|HOMEDRIVE|HOMEPATH|OS|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS)';
const ENV_HINT = new RegExp(`\\benv:(?!${SAFE_ENV}\\b)`, 'i');

// Hassas dosya/klasor adlari: joker iceren yol parcalari bunlara karsi glob olarak eslestirilir
const SENSITIVE_NAMES = ['.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker', '.npmrc', '.git-credentials', '.netrc', '_netrc', '.pypirc', 'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519', 'login data', 'cookies', 'web data', 'local state', 'key3.db', 'key4.db', 'logins.json', 'cookies.sqlite', '.env', 'credentials', 'cert9.db', 'protect', 'vault', 'tdata', 'github cli', 'psreadline', 'consolehost_history.txt'];
function globToRegex(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const ch = g[i];
    if (ch === '*') re += '.*';
    else if (ch === '?') re += '.';
    else if (ch === '[') {
      const j = g.indexOf(']', i + 2);
      if (j < 0) { re += '\\['; continue; }
      let cls = g.slice(i + 1, j).replace(/\\/g, '\\\\');
      if (cls[0] === '!') cls = '^' + cls.slice(1);
      re += '[' + cls + ']';
      i = j;
    } else re += ch.replace(/[.+^$(){}|\\\]]/g, '\\$&');
  }
  return new RegExp('^' + re + '$', 'i');
}
const isGlob = (s) => /[*?[]/.test(s);
// Ayirt edici olmayan joker: '*', '*.*', '*.json' (yalniz uzanti). Bunlar tek basina hassas adi "hedeflemez".
const vagueGlob = (s) => /^\*+(\.[^*?[\]\\]*|\.\*)?$/.test(s);
// Ev klasorundeki nokta dosyalari/klasorleri cogunlukla kimlik ve oturum tasir (.claude.json, .mcp-auth, .codex...)
const DOT_SAMPLES = ['.x', '.claude.json', '.mcp.json', '.bash_history', '.node_repl_history', '.gitconfig', '.zshrc', '.mcp-auth', '.codex', '.gemini'];
function segMatch(pat, name) {
  if (name === null || pat === null) return true; // herhangi bir ad (ornegin baska kullanici)
  if (name instanceof RegExp) return isGlob(pat) ? DOT_SAMPLES.some((n) => segMatch(pat, n)) : name.test(pat);
  if (!isGlob(pat)) return pat === name;
  try { return globToRegex(pat).test(name); } catch { return true; }
}
// Ayirt edici joker hassas bir adi kapsiyor mu ('log*', '.s?h', 'id_*')
function globHitsName(seg) {
  if (!isGlob(seg) || vagueGlob(seg)) return false;
  return SENSITIVE_NAMES.some((n) => segMatch(seg, n));
}

// ---- yol normallestirme ----
const HOME = os.homedir();
const lowerSegs = (p) => p.toLowerCase().replace(/[\\/]+/g, '\\').replace(/\\$/, '').split('\\');
const HOME_SEGS = lowerSegs(HOME);
const PROJECT_SEGS = lowerSegs(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
// Ev klasorunun takma adlari -> '~'
function tildeVars(s) {
  return s
    .replace(/\$\{?env:userprofile\}?|\$\{?home\}?(?![\w])|%userprofile%/gi, '~')
    .replace(/\$\{?env:localappdata\}?|%localappdata%/gi, '~\\appdata\\local')
    .replace(/\$\{?env:appdata\}?|%appdata%/gi, '~\\appdata\\roaming')
    .replace(/\$\{?env:(temp|tmp)\}?|%(temp|tmp)%/gi, '~\\appdata\\local\\temp');
}
// Metnin normal kopyasi (yalniz karsilastirma icin)
function normText(s) {
  let t = tildeVars(String(s).replace(/`/g, '')).toLowerCase();
  let prev;
  do {
    prev = t;
    t = t.replace(/[\\/]+/g, '\\')
      .replace(/\\(?:\.\\)+/g, '\\')
      .replace(/(^|[\s'"(=,])\.\\/g, '$1')
      .replace(/([^\\\s'"(=,]+)\\\.\.(?=\\|$|[\s'")])/g, (m, x) => (/^\.+$/.test(x) ? m : ''))
      .replace(/([^\\\s.])[. ]+(?=\\|$|['")])/g, '$1');
  } while (t !== prev);
  return t;
}
// Tek bir yol argumanini segmentlere cevirir. null: kok belirsiz (degisken, alt ifade, surucu-goreli)
function pathSegs(raw) {
  let s = tildeVars(String(raw).replace(/`/g, '')).trim();
  s = s.replace(/^.*?filesystem::/i, '').replace(/^[\\/]{2}[?.][\\/]/, '');
  if (!s) return HOME_SEGS.slice();
  if (/\$/.test(s)) return null;
  if (/^[a-z][\w.]+:/i.test(s)) return 'provider'; // HKCU:, env:, cert:, variable: (dosya sistemi degil)
  if (/^[a-z]:(?![\\/])/i.test(s) && s.length > 2) return null; // C:x surucu-goreli: cwd belirsiz
  const lower = s.toLowerCase();
  let segs;
  if (/^[a-z]:/.test(lower)) segs = lowerSegs(lower);
  else if (/^~/.test(lower)) segs = [...HOME_SEGS, ...lowerSegs(lower.slice(1)).filter(Boolean)];
  else if (/^[\\/]/.test(lower)) segs = [HOME_SEGS[0], ...lowerSegs(lower).filter(Boolean)];
  else segs = [...HOME_SEGS, ...lowerSegs(lower)]; // goreli: komut ev klasorunde calisir
  const out = [];
  for (let seg of segs) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') { if (out.length > 1) out.pop(); continue; }
    if (!/^\.+$/.test(seg)) seg = seg.replace(/[. ]+$/, ''); // Windows sondaki nokta/boslugu atar
    out.push(seg);
  }
  if (out[1] === 'documents and settings') out[1] = 'users'; // eski ad (baglanti noktasi)
  if (out[0] && /^[a-z]:$/.test(out[0]) && out[1] === 'users' && out.length >= 3) out.splice(0, 3, ...HOME_SEGS.slice(0, 2), null); // herhangi bir kullanicinin evi
  return out;
}

// Hassas kokler: { segs, dir }. null segment = herhangi bir ad.
const H = HOME_SEGS.length >= 3 && HOME_SEGS[1] === 'users' ? [...HOME_SEGS.slice(0, 2), null] : HOME_SEGS;
// Seneschal'in kendi gizli klasorleri: veri (anahtarlar, hafiza), tarayici profili, WhatsApp oturumu
const SENESCHAL_SECRET = ['data', '.tarayici', '.wwebjs_auth'];
const ANCHORS = [
  ...['.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker', '.config', 'appdata', 'application data', 'local settings'].map((d) => ({ segs: [...H, d], dir: true })),
  { segs: [...H, /^\./], dir: false }, // diger nokta dosyalari (.npmrc, .git-credentials, .claude.json, .mcp-auth...)
  // sistem hive'lari ve kurulum yanit dosyalari (surucu harfi herhangi)
  ...[['windows', 'system32', 'config'], ['windows', 'sysnative', 'config'], ['windows', 'syswow64', 'config'], ['windows', 'repair'], ['windows', 'ntds'], ['windows', 'panther'], ['windows', 'security']].map((d) => ({ segs: [null, ...d], dir: true })),
  ...SENESCHAL_SECRET.map((d) => ({ segs: [...H, 'desktop', 'seneschal', d], dir: true })),
  ...SENESCHAL_SECRET.map((d) => ({ segs: [...PROJECT_SEGS, d], dir: true })),
];
const TEMP_SEGS = [...H, 'appdata', 'local', 'temp'];
const startsWithSegs = (segs, pre) => pre.every((p, i) => i < segs.length && segMatch(segs[i], p));
// Kokten (joker + extra kadar alt seviye) hassas bir yere ulasilabilir mi
// inside: yol hassas kokun icinde (ya da ona eslesen joker); reach: ata kokten okunabilir
function anchorHit(segs, extra) {
  const anchors = ANCHORS.slice();
  // Seneschal adli herhangi bir klasorun data'si
  // 'seneschal' iceren her ad (Seneschal-yedek, seneschal_old...) kok sayilir; veri klasoru birkac seviye altta da olabilir
  segs.forEach((s, i) => { if (s !== null && !vagueGlob(s) && (isGlob(s) ? segMatch(s, 'seneschal') : s.includes('seneschal'))) for (const d of SENESCHAL_SECRET) for (let k = 0; k <= 3; k++) anchors.push({ segs: [...Array(i).fill(null), s, ...Array(k).fill(null), d], dir: true, noReach: k > 0 }); });
  let inside = null; let reach = false;
  for (const a of anchors) {
    const n = segs.length; const al = a.segs.length;
    if (al <= n) {
      if (!a.segs.every((p, i) => segMatch(segs[i], p))) continue;
      if (a.segs[al - 1] === 'appdata' && startsWithSegs(segs, TEMP_SEGS)) continue; // %TEMP% hassas degil
      const pre = segs.slice(0, al).filter((s) => s && isGlob(s));
      const kind = !pre.length ? 'literal' : pre.some((s) => !vagueGlob(s)) ? 'distinct' : 'vague';
      if (!inside || kind === 'distinct' || (kind === 'literal' && inside === 'vague')) inside = kind;
    } else if (!a.noReach && segs.every((s, i) => segMatch(s, a.segs[i]))) {
      const need = al + (a.dir ? 1 : 0) - n; // hassas dosyaya inmek icin gereken seviye
      if (need <= extra) reach = true;
    }
  }
  return { inside, reach };
}

// ---- arguman ayristirma ----
// Pattern/regex degerleri yol degildir: karsilastirmalardan once cikarilir
const QUOTED = String.raw`(?:'(?:[^']|'')*'|"(?:[^"$\x60]|\x60.)*"|[^\s|;)}'"($@{][^\s|;)}'"($@{]*)`;
const PATTERN_ARGS = new RegExp(String.raw`(\s-(?:Pattern|[ic]?(?:not)?match|[ic]?split|[ic]?(?:not)?like)(?::|\s+))${QUOTED}(?:\s*,\s*${QUOTED})*`, 'gi');
const stripPatterns = (c) => c.replace(PATTERN_ARGS, '$1\'\'');

const FINDLIKE = /^(findstr|more)$/i;
const LISTERS = /^(Get-ChildItem|gci|dir|ls)$/i;
const READERS = /^(Get-Content|gc|cat|type|findstr|more|Select-String|sls|Format-Hex|fhx|Import-\w+|Copy-Item|cp|copy|cpi)$/i;
const PATH_VERBS = /^(Get-ChildItem|gci|dir|ls|Get-Content|gc|cat|type|findstr|more|Select-String|sls|Format-Hex|fhx|Import-\w+|Copy-Item|cp|copy|cpi|Get-Item|gi|Get-ItemProperty|gp|Get-ItemPropertyValue|gpv|Get-FileHash|Test-Path|Resolve-Path|rvpa|Get-Acl|tree)$/i;
const PATH_FLAGS = /^(Path|LiteralPath|LP|PSPath|FilePath)$/i;
const NAME_FLAGS = /^(Filter|Include|Exclude)$/i;
// Deger alan diger bayraklar (degeri yol degil)
const VALUE_FLAGS = /^(Pattern|Encoding|First|Last|Skip|Tail|TotalCount|Head|ReadCount|Depth|ErrorAction|EA|WarningAction|WA|InformationAction|IA|Delimiter|Stream|Context|Attributes|Destination|Property|OutVariable|OV|ErrorVariable|EV|PipelineVariable|PV|Culture|Algorithm|Header|Delay)$/i;

// s[i..] uzerinden arguman tokenlari: { v, unknown }
function readArgs(s, i) {
  const toks = [];
  const group = () => { // dengeli () ya da {} grubunu atla
    let d = 0; let q = null;
    for (; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === q) q = null; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === '(' || c === '{') d++;
      else if ((c === ')' || c === '}') && --d === 0) { i++; return; }
    }
  };
  while (i < s.length) {
    while (i < s.length && /[ \t]/.test(s[i])) i++;
    if (i >= s.length || /[|;})\r\n]/.test(s[i])) break;
    let v = ''; let unknown = false;
    while (i < s.length && !/[\s|;})]/.test(s[i])) {
      const c = s[i];
      if (c === '(' || c === '{' || ((c === '$' || c === '@') && /[({]/.test(s[i + 1] || ''))) { if (c !== '(' && c !== '{') i++; group(); unknown = true; }
      else if (c === "'") { let j = i + 1; for (; j < s.length; j++) { if (s[j] === "'") { if (s[j + 1] === "'") { j++; continue; } break; } } v += s.slice(i + 1, j).replace(/''/g, "'"); i = j + 1; }
      else if (c === '"') { let j = i + 1; while (j < s.length && s[j] !== '"') j += s[j] === '`' ? 2 : 1; const inner = s.slice(i + 1, j); if (/\$[({]/.test(inner)) unknown = true; v += inner; i = j + 1; }
      else { v += c; i++; }
    }
    toks.push({ v, unknown });
  }
  return toks;
}

// Bir ifadedeki (statement) yol fiillerini ve argumanlarini cikarir
function analyzeStatement(st) {
  const calls = [];
  const re = /(?:^|[|{(;=]|\$\(|@\()\s*([A-Za-z][\w-]*)/g;
  for (const m of st.matchAll(re)) {
    const verb = m[1];
    if (!PATH_VERBS.test(verb)) continue;
    const at = m.index + m[0].length;
    const first = !/\|/.test(st.slice(0, m.index + 1)); // boru girdisi yok
    const toks = readArgs(st, at);
    const paths = []; const names = []; const flags = new Set(); const pos = [];
    for (let k = 0; k < toks.length; k++) {
      const t = toks[k];
      if (FINDLIKE.test(verb) && !t.unknown) {
        // cmd tarzi: '< dosya' yonlendirmesi ve /S /I /C:'x' /F:dosya anahtarlari
        if (t.v.startsWith('<')) { if (t.v.length > 1) pos.push({ v: t.v.slice(1), unknown: false }); else if (toks[k + 1]) pos.push(toks[++k]); continue; }
        const sw = t.v.match(/^\/([A-Za-z]+)(?::(.*))?$/);
        if (sw) {
          const key = sw[1].toLowerCase();
          if (sw[2] === undefined) for (const ch of key) flags.add('/' + ch);
          else {
            flags.add('/' + key);
            if (key === 'f' || key === 'g') paths.push({ v: sw[2], unknown: false });
            if (key === 'd') paths.push(...sw[2].split(';').filter(Boolean).map((v) => ({ v, unknown: false })));
          }
          continue;
        }
        if (/^\+\d+$/.test(t.v)) continue; // more +N
      }
      const fm = !t.unknown && t.v.match(/^-([A-Za-z][\w]*)(?::(.*))?$/);
      if (fm) {
        const name = fm[1];
        flags.add(name.toLowerCase());
        const val = fm[2] !== undefined ? { v: fm[2], unknown: t.unknown } : null;
        const take = () => val || toks[++k];
        if (PATH_FLAGS.test(name)) { const x = take(); if (x) paths.push(x); }
        else if (NAME_FLAGS.test(name)) { const x = take(); if (x) names.push(x); }
        else if (VALUE_FLAGS.test(name)) take();
        continue;
      }
      pos.push(t);
    }
    // Select-String'in ilk konumsal argumani desen; Get-ChildItem'in ikincisi suzgec
    if (/^(Select-String|sls)$/i.test(verb) && !flags.has('pattern')) pos.shift();
    if (/^findstr$/i.test(verb) && !flags.has('/c') && !flags.has('/g')) pos.shift(); // ilk konumsal: aranan metin
    if (LISTERS.test(verb) && pos.length > 1) names.push(...pos.splice(1));
    paths.push(...pos);
    const split = (arr) => arr.flatMap((t) => (t.unknown ? [t] : t.v.split(',').filter(Boolean).map((v) => ({ v, unknown: false }))));
    calls.push({ verb, first, paths: split(paths), names: split(names), flags });
  }
  return calls;
}

// Komutu ifadelere (; && || satir) ve istenirse boru parcalarina boler; tirnak, {} ve () icini bolmez
function splitParts(cmd, pipes, lines = true) {
  const parts = [];
  let cur = ''; let depth = 0; let quote = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '{' || ch === '(') depth++;
    if ((ch === '}' || ch === ')') && depth > 0) depth--;
    if (depth === 0) {
      const dbl = (ch === '|' || ch === '&') && cmd[i + 1] === ch;
      if (ch === ';' || dbl || (pipes && ch === '|') || (lines && (ch === '\n' || ch === '\r'))) {
        if (dbl) i++;
        if (cur.trim()) parts.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

const RECURSE = (f) => [...f].some((x) => /^(r|re|rec|recu|recur|recurs|recurse|dep|dept|depth)$/.test(x));
// Ifadelerin okuma/yol denetimi: hassas ise sebep, degilse null
function pathRisk(c) {
  for (const st of splitParts(c, false)) {
    const calls = analyzeStatement(st);
    const reads = calls.some((k) => READERS.test(k.verb));
    const listers = calls.filter((k) => LISTERS.test(k.verb)).length;
    const deep = calls.some((k) => (LISTERS.test(k.verb) && RECURSE(k.flags)) || (/^findstr$/i.test(k.verb) && k.flags.has('/s')));
    for (const k of calls) {
      for (const n of k.names) if (!n.unknown && n.v.split(/[\\/]/).some(globHitsName)) return 'hassas adı kapsayabilen joker';
      const roots = k.paths.length ? k.paths : (k.first && !READERS.test(k.verb) ? [{ v: '', unknown: false }] : []);
      for (const p of roots) {
        // borudan gelen nesnenin kendisi: kok yukarida. $_\..\x ya da $_.Directory.Parent gibi gezinme degil.
        if (!p.unknown && /^\$(_|PSItem)(\.(FullName|PSPath|Path|Name))?$/i.test(p.v)) continue;
        const segs = p.unknown ? null : pathSegs(p.v);
        if (segs === 'provider') continue;
        if (segs === null) { if (reads) return 'içerik okunan yol belirsiz (değişken ya da alt ifade)'; continue; }
        if (segs.some((s) => s && globHitsName(s))) return 'hassas yolu kapsayabilen joker';
        const isReader = READERS.test(k.verb);
        const extra = deep ? Infinity : isReader ? 0 : listers;
        const { inside, reach } = anchorHit(segs, extra);
        if (inside === 'distinct') return 'hassas yolu kapsayan joker';
        if (inside && reads) return 'hassas yerden içerik okuma';
        if (reach && reads) return 'hassas yolun atasından dinamik seçimle içerik okuma';
        if (reads && segs.length <= 1 && (deep || listers)) return 'sürücü kökünden içerik taraması';
      }
    }
  }
  return null;
}

// ---- ag ----
const UNC = /(?<![\w\\/]|[a-z]:)(?:\\\\|\/\/)(?![?.][\\/](?!unc[\\/]))[^\s\\/'"|;)]/i;
const UNC_PREFIX = /\\\\\?\\unc\\/i;
const NET_VERBS = /^(nslookup|ping|Test-Connection|Resolve-DnsName|tracert|pathping|Test-NetConnection|tnc|Test-WSMan|New-PSSession|Enter-PSSession|Connect-PSSession)$/i;
const LOCAL_HOST = /^(localhost|127(\.\d{1,3}){3}|\d{1,3}(\.\d{1,3}){3}|::1|[0-9a-f]*:[0-9a-f:]+|\d+|\.)$/i;
// -ComputerName/-Cn/-CimSession/-Session (ve onekleri) degeri: virgullu liste olabilir
const NET_PARAM = /\s-(?:c(?:o(?:m(?:p(?:u(?:t(?:e(?:r(?:n(?:a(?:m(?:e)?)?)?)?)?)?)?)?)?)?)?|cn|cims\w*|sess\w*)(?::|\s+)(['"]?[^\s'",|;)]+['"]?(?:\s*,\s*['"]?[^\s'",|;)]+['"]?)*)/gi;
const NET_CAPABLE = /^(Get-(WmiObject|CimInstance|EventLog|WinEvent|Process|Service|HotFix|Counter|Help|Command|Module|Item|ItemProperty|Content|ChildItem|Date)|gwmi|gcim|gps|gsv|Invoke-\w+|Test-\w+|New-PSSession|Enter-PSSession|Connect-\w+|Send-\w+|Receive-\w+)$/i;
// Uzak baglanti parametrelerinde yalniz kendi makine serbest (IP literali de uzak makinedir)
const SELF_HOST = /^(localhost|127(\.\d{1,3}){3}|::1|\.|\$env:computername)$/i;
const HOSTLIKE = /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;
const FILE_EXT = /\.(txt|json|log|ps1|psm1|psd1|exe|dll|md|csv|xml|ini|cfg|conf|js|mjs|ts|py|html?|css|db|sqlite|pdf|docx?|xlsx?|zip|lnk|bat|cmd|yml|yaml|toml|png|jpe?g|gif|mp[34]|msi|sys|dat|bak|tmp|lock|kilit)$/i;
// Kayit defteri yolunda ayirt edici joker (Mi*\Sess*, Pass*): hassas anahtari kapsayabilir
function regGlob(c) {
  for (const m of c.matchAll(/\bhk(?:cu|lm|cr|u|cc)(?::|\\)([^\s|;'"]*)/gi)) if (m[1].split(/[\\/]/).some((g) => /[*?]/.test(g) && /[a-z0-9]/i.test(g))) return true;
  return false;
}
function netRisk(c) {
  if (UNC.test(c) || UNC_PREFIX.test(c)) return 'ağ (UNC) yolu: dışarı bağlanır, kimlik özeti sızabilir';
  // PowerShell parametre adinin onekini kabul eder (-Comp, -ComputerN, -CimS, -Onl): onek olarak eslenir
  if (/\s-(onl\w*|ur\w*|prox\w*)(?=[:\s]|$)/i.test(c)) return 'internete çıkar';
  for (const m of c.matchAll(NET_PARAM)) {
    for (const raw of m[1].split(',')) {
      const v = raw.trim().replace(/^['"]+|['"]+$/g, '');
      if (v && !SELF_HOST.test(v)) return 'uzak bilgisayara bağlanır';
    }
  }
  // splatting: @{ComputerName='evil'}
  for (const m of c.matchAll(/\b(computername|cn|cimsession|session|uri|proxy)\s*=\s*['"]?([^\s'";|}]+)/gi)) if (!SELF_HOST.test(m[2])) return 'uzak bilgisayara bağlanır (splatting)';
  if (/(^|[\s(;|])@[A-Za-z_]\w*/.test(c.replace(/'[^']*'|"[^"]*"/g, ''))) return 'splatting değişkeni (parametreler bilinmiyor)';
  // ag erisebilen cmdlet'e host/alan adi gibi gorunen deger
  for (const st of splitParts(c, true)) {
    const v = st.replace(/^\(+\s*/, '').match(/^([\w.-]+)/)?.[1] || '';
    if (!NET_CAPABLE.test(v)) continue;
    for (const a of st.slice(v.length).split(/[\s,:=]+/)) {
      const h = a.replace(/^['"]+|['"]+$/g, '');
      if (HOSTLIKE.test(h) && !FILE_EXT.test(h) && !LOCAL_HOST.test(h)) return 'ağ erişebilen komuta alan adı verilmiş';
    }
  }
  for (const st of splitParts(c, true)) {
    const v = st.replace(/^\(+\s*/, '').match(/^([\w.-]+)/)?.[1] || '';
    if (!NET_VERBS.test(v.replace(/\.exe$/i, ''))) continue;
    const args = st.slice(v.length).trim().split(/[\s,]+/).filter(Boolean).map((a) => a.replace(/^['"]|['"]$/g, ''));
    if (args.some((a) => !/^[-/]/.test(a) && !LOCAL_HOST.test(a))) return 'ad çözme/ping ile dışarı veri sızabilir';
  }
  return null;
}

// Metin birlestirme/donusturme/kodlama ile yol kurulabilir
const BUILD_OBFUSCATION = /-[ci]?replace\b|['")\]]\s*-f\s|\[char\]|-join\b|FromBase64String|\s-enc(odedcommand)?\b|['"]\s*\+\s*['"$]|\)\s*\+\s*['"]/i;
// Ifade/parca basi: $, tirnak, rakam, @, [, &, ., - ile baslayan sey bilinmeyen bir sey calistirabilir
const BAD_START = /^[$'"\d@[&.\-]/;
const badStart = (t) => BAD_START.test(t) && !/^\$PSVersionTable\b/i.test(t);
// Hata/cikti akisini $null'a atmak yazma degildir (2>$null, *>$null, >$null, 2>&1)
const NULL_REDIRECT = /(?<![\w>])[*\d]?>\s*(\$null\b|&1\b)/gi;
// Zararsiz statik metotlar
const SAFE_STATIC = /\[(math|System\.Math)\]::\s*\w+\s*\(/gi;

// Sistem klasorleri: okuma serbest; yazma/calistirma/belirsiz her sey tehlikeli. ProgramData her durumda tehlikeli.
const SYS_ROOT = /(?<![\w.-])[a-z]:\\+(windows|program files( \(x86\))?)(?![\w.-])/i;
const SYS_ALWAYS = /(?<![\w.-])[a-z]:\\+programdata(?![\w.-])/i;
const sysNorm = (c) => normText(c.replace(/%(systemroot|windir)%/gi, 'c:\\windows').replace(/%programfiles%/gi, 'c:\\program files').replace(/%programdata%/gi, 'c:\\programdata'));
// Hive'lar, kurulum yanitlari: nerede olursa olsun okumada da hassas
const WIN_SENS_ANY = /\\(system32|sysnative|syswow64)\\config(?![\w.-])|\\windows\\(repair|ntds|security|panther)(?![\w.-])|\\regback(?![\w-])|\bntds\.dit\b|\bunattend\w*\.xml|\\sysprep\\|\\systemprofile(?![\w-])/i;
// Windows klasoru baglaminda ayrica: bellek dokumleri, kimlik depolari, hive adlari
const WIN_SENS = /\\microsoft\\(crypto|credentials|protect|vault)(?![\w-])|\\system32\\tasks(?![\w-])|\\serviceprofiles(?![\w-])|security\.evtx|\.dmp\b|\bsecrets?\b|\\(sam|security|system|software)(\.(bak|old|sav|save|hiv|log\d?))?(?![\w.-])/i;

export function classifyCommand(cmd) {
  const r = classifyCore(cmd);
  if (r.level === 'danger') return r;
  const raw = String(cmd || '').replace(/`/g, '');
  const n = sysNorm(raw);
  if (SYS_ALWAYS.test(raw) || SYS_ALWAYS.test(n)) return { level: 'danger', reason: 'sistem klasörü (ProgramData)' };
  const sys = SYS_ROOT.test(raw) || SYS_ROOT.test(n);
  if (sys && (r.level !== 'safe' || WIN_SENS.test(n))) return { level: 'danger', reason: 'sistem klasörüne yazma/çalıştırma ya da hassas dosya' };
  // Okuma gibi gorunur ama degildir: Win32_Product sorgusu MSI onarimi baslatir, -Wait hic bitmez, SAM/SECURITY parola kovanidir
  if (r.level === 'safe' && (/win32_product\b/i.test(raw) || /\s-wait\b/i.test(raw) || /\b(hklm|hkey_local_machine):?\\+(sam|security)\b/i.test(raw))) return { level: 'confirm', reason: 'okuma gibi görünen ama yan etkili ya da hassas sorgu' };
  if (r.level === 'safe' && WIN_SENS_ANY.test(n)) return { level: 'confirm', reason: 'hassas sistem dosyası (hive, kurulum yanıtı)' };
  return r;
}

function classifyCore(cmd) {
  // backtick PowerShell'de kacis karakteri (.s`sh == .ssh); karsilastirmadan once silinir
  const c = String(cmd || '').replace(/`/g, '').trim();
  if (!c) return { level: 'safe', reason: 'boş' };
  // Desen degerleri (-Pattern, -match, -like, -split) duz metindir, calismaz: denetimden once cikarilir
  // (yalniz tek tirnakli, $'siz cift tirnakli ve parantezsiz cıplak degerler; alt ifade cikarilmaz)
  const w = stripPatterns(c).replace(NULL_REDIRECT, ' ');
  for (const re of DANGER) if (re.test(w)) return { level: 'danger', reason: `riskli kalıp: ${re.source.slice(0, 40)}` };
  // ForEach-Object icinde yazma yapilabilir; o yuzden yazma ipucu varsa onay iste
  if (WRITE_HINT.test(w)) return { level: 'confirm', reason: 'değişiklik yapabilir' };
  const obj = objectActions(w);
  if (obj) return { level: 'confirm', reason: `değişiklik yapabilir (${obj})` };
  const p = w;
  // git revizyonlari (HEAD~1) 8.3 kisa ad ('~1') sanilmasin: yalniz yol/iki nokta icermeyen jetonlarda silinir
  const pS = splitPipeline(p).map((x) => (/^git\s/i.test(x) && isSafeNative(x) ? x.split(/(\s+)/).map((t) => (/[\\/:]/.test(t) ? t : t.replace(/~\d+/g, '').replace(/^-C$/, '-X'))).join('') : x)).join(' ; ');
  const net = netRisk(pS);
  if (net) return { level: 'confirm', reason: net };
  // Salt okuma da olsa gizli dosyalara dokunan komut sorulur (dosya_oku'nun hassas dosya korumasi atlatilmasin)
  if (SENS_TEXT.test(pS) || SENS_TEXT.test(normText(pS)) || REG_SENS.test(p) || REG_SENS.test(normText(p)) || regGlob(p) || ENV_HINT.test(p)) return { level: 'confirm', reason: 'hassas dosya (anahtar, şifre ya da oturum bilgisi)' };
  if (BUILD_OBFUSCATION.test(p)) return { level: 'confirm', reason: 'yol gizlenmiş olabilir (-replace, -f, birleştirme, [char], -join, base64)' };
  const pr = pathRisk(p);
  if (pr) return { level: 'confirm', reason: pr };
  // Bilinen salt-okuma yerel komutlar (git log, node --version, findstr...) 'whoami' gibi sayilir
  const parts = splitPipeline(w).map((x) => (isSafeNative(x) ? 'whoami' : x));
  const w2 = parts.join(' ; ');
  // Her ifadenin basindaki cıplak kelime de salt-okuma fiili olmali ({ cmd }, $(cmd), satir basi...)
  for (const m of w2.matchAll(/(?:^|[{(;|=\r\n&])\s*([A-Za-z][\w.-]*)(?![\w.-])(?!\s*=(?!=))/g)) if (!SAFE_VERBS.test(m[1])) return { level: 'confirm', reason: `iç komut: ${m[1]}` };
  if (/::\s*['"]?\w+['"]?\s*\(/.test(w2.replace(SAFE_STATIC, ' '))) return { level: 'confirm', reason: 'statik metot' };
  for (const line of w2.split(/\r\n|\r|\n/)) if (badStart(line.trim().replace(/^\(+\s*/, ''))) return { level: 'confirm', reason: 'ifade başı tanınmayan (varsayılan sor)' };
  for (const part of parts) if (badStart(part.replace(/^\(+\s*/, ''))) return { level: 'confirm', reason: 'parça başı tanınmayan (varsayılan sor)' };
  if (parts.every((x) => SAFE_VERBS.test(x.replace(/^\(+\s*/, '')))) return { level: 'safe', reason: 'salt okuma' };
  return { level: 'confirm', reason: 'bilinmeyen komut' };
}

// ---------------------------------------------------------------------------
// Salt-okuma yerel komutlar (git log/status/diff/show/branch..., surum sorgulari, findstr, more).
// Yalniz tam bilinen kalip serbest; bilinmeyen bayrak, degisken, alt ifade, yonlendirme -> sorulur.
// ---------------------------------------------------------------------------
function shTokens(s) { // PowerShell tirnaklarini cozer; kapanmayan tirnak -> null
  const out = []; let cur = ''; let has = false; let q = null;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
    if (/\s/.test(ch)) { if (has) out.push(cur); cur = ''; has = false; continue; }
    cur += ch; has = true;
  }
  if (q) return null;
  if (has) out.push(cur);
  return out;
}
const VERSION_ARGS = { node: ['--version', '-v'], npm: ['--version', '-v'], npx: ['--version', '-v'], python: ['--version', '-V'], python3: ['--version', '-V'], py: ['--version', '-V'], pip: ['--version', '-V'], pip3: ['--version', '-V'], java: ['-version', '--version'], dotnet: ['--version'], go: ['version'], cargo: ['--version', '-V'], rustc: ['--version', '-V'], deno: ['--version', '-V'] };
const prefixOf = (n, full, min) => n.length >= min && full.startsWith(n);
// git'te dosya yazan, dis komut calistiran ya da arac acan bayraklar (uzun bayrak onekleri de gecerlidir: --out == --output)
function gitFlagBad(f) {
  if (!f.startsWith('--')) return false;
  const n = f.slice(2).split('=')[0].toLowerCase();
  return prefixOf(n, 'output', 1) || prefixOf(n, 'contents', 2) || prefixOf(n, 'ignore-revs-file', 3) || prefixOf(n, 'ext-diff', 3) || prefixOf(n, 'textconv', 4) || prefixOf(n, 'no-index', 4) || prefixOf(n, 'help', 1) || prefixOf(n, 'exec-path', 2) || prefixOf(n, 'paginate', 3) || prefixOf(n, 'git-dir', 3) || prefixOf(n, 'work-tree', 3);
}
// 'git branch' / 'git tag' listeleme: konumsal arguman (yeni ad) yalniz --list ile desen olabilir
function gitListing(rest, shortRe, valueFlags, extraOk) {
  let list = false; const pos = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]; const l = a.toLowerCase();
    if (a === '-l' || l === '--list') { list = true; continue; }
    if (shortRe.test(a) || extraOk.test(l)) continue;
    if (/^--(sort|format|contains|no-contains|merged|no-merged|points-at)=/.test(l)) continue;
    if (valueFlags.has(l)) { if (rest[i + 1] && !rest[i + 1].startsWith('-')) i++; continue; }
    if (a.startsWith('-')) return false;
    pos.push(a);
  }
  return !pos.length || list;
}
// Guvenilen depo: yalniz Seneschal'in kendi proje koku. Baska bir deponun .git/config'i
// (core.fsmonitor, diff.external, textconv, pager) okuma komutunda bile program calistirabilir.
const PROJE_KOKU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ayniYol = (a, b) => path.resolve(a).replace(/[\\/]+$/, '').toLowerCase() === path.resolve(b).replace(/[\\/]+$/, '').toLowerCase();
// Yol gibi gorunen konumsal arguman: repo disinda 'git diff a b' kendiliginden --no-index olur ve
// iki dosyayi basar; 'git show HEAD:yol' de dosya okur. Ref'ler (HEAD~1, main^, abc123) serbest.
// 'HEAD:README.md' gibi ref:yol depo nesnesidir (diskten okumaz), serbest.
const refYol = (a) => /^[\w~^@.-]{2,}:[^\\:]*$/.test(a) && !/^[.~]/.test(a);
const yolGibi = (a) => !refYol(a) && (/[\\/:]/.test(a) || /^[.~]/.test(a));
function gitReadOnly(args) {
  let i = 0;
  let depo = null;
  while (i < args.length) {
    if (args[i] === '--no-pager' || args[i] === '--no-optional-locks') { i++; continue; }
    if (args[i] === '-C' && args[i + 1] && !args[i + 1].startsWith('-')) { depo = args[i + 1]; i += 2; continue; }
    break;
  }
  const sub = (args[i] || '').toLowerCase(); const rest = args.slice(i + 1);
  if (!sub) return false;
  if (sub === '--version' || sub === '-v') return !rest.length;
  if (sub === 'version') return rest.every((a) => a === '--build-options');
  if (depo != null && (!path.isAbsolute(depo) || !ayniYol(depo, PROJE_KOKU))) return false;
  const konum = rest.filter((a) => !a.startsWith('-') && !/^\d+$/.test(a));
  if (konum.some(yolGibi)) return false;
  // -C yoksa komut ev klasorunde (depo degil) calisir: iki ad 'git diff a b' -> --no-index ile dosya basar
  if (depo == null && konum.length > 1) return false;
  if (/^(status|log|show|diff|shortlog|blame|describe|rev-parse|ls-files|ls-tree|rev-list)$/.test(sub)) return rest.every((a) => !gitFlagBad(a));
  const refFlags = new Set(['--contains', '--no-contains', '--merged', '--no-merged', '--points-at']);
  if (sub === 'branch') return gitListing(rest, /^-[arvi]+$/, refFlags, /^--(all|remotes|verbose|show-current|no-color|color(=\w+)?|column|no-column|abbrev(=\d+)?|no-abbrev|ignore-case|omit-empty)$/);
  if (sub === 'tag') return gitListing(rest, /^-(n\d*|i)$/, refFlags, /^--(no-color|color(=\w+)?|column|no-column|ignore-case)$/);
  if (sub === 'stash') return rest[0] === 'list' && rest.slice(1).every((a) => !gitFlagBad(a));
  if (sub === 'remote') return !rest.length || rest.every((a) => a === '-v' || a === '--verbose') || (rest[0] === 'get-url' && rest.length === 2 && !rest[1].startsWith('-'));
  return false;
}
function isSafeNative(part) {
  const t = part.trim();
  if (!t || /[$(){}@>&\r\n\0]/.test(t)) return false;
  const tk = shTokens(t);
  if (!tk || !tk.length || /[\\/]/.test(tk[0])) return false;
  const exe = tk[0].toLowerCase().replace(/\.(exe|cmd|com)$/, '');
  const args = tk.slice(1);
  if (/</.test(t)) return /^(more|findstr)$/.test(exe); // yalniz '< dosya' girdisi
  if (/^(more|findstr)$/.test(exe)) return true;
  if (exe === 'git') return gitReadOnly(args);
  const v = VERSION_ARGS[exe];
  return !!v && args.length === 1 && v.includes(args[0]);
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
