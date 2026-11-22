// Isletim sistemi yardimcilari: PowerShell, Windows bildirimi, metin temizleme.
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { stripVoiceTags } from '../channels/voice-tags.js';
import { ortamOf } from '../senses/gorunmezlik.js';

// Alt sürece gizli anahtar/jeton geçmesin (model komutla `echo $env:...` ile okuyamasın)
export function cleanEnv(src = process.env) {
  const out = {};
  for (const [k, v] of Object.entries(src)) if (!/(^|_)(KEY|TOKEN|SECRET|PASSWORD|PASSWD)$|^(ANTHROPIC|OPENAI|GEMINI)_/i.test(k)) out[k] = v;
  return out;
}

export function powershell(command, { timeoutMs = 60000, env = {}, stripSecrets = false } = {}) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ProgressPreference='SilentlyContinue'; ${command}`],
    { timeout: timeoutMs, windowsHide: true, maxBuffer: 10 * 1024 * 1024, env: { ...(stripSecrets ? cleanEnv(process.env) : process.env), ...env }, cwd: os.homedir() },
    (err, stdout, stderr) => resolve({ code: err ? (err.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr) }));
  });
}

// Sahibi kac saniyedir klavye/fareye dokunmadi (GetLastInputInfo) ve ondeki pencere hangi uygulamanin.
// Pencere basligi okunmaz (belge adi, sohbet, site gibi ozel seyler tasir); sadece uygulamanin adi.
// Windows disinda ya da okunamazsa { idle: null, app: null }.
const NOT_APPS = new Set(['explorer', 'ApplicationFrameHost', 'LockApp', 'SearchHost', 'ShellExperienceHost', 'StartMenuExperienceHost', 'Idle']);
export async function presence() {
  if (process.platform !== 'win32') return { idle: null, app: null, ortam: 'normal' };
  const r = await powershell(`Add-Type @'
using System; using System.Runtime.InteropServices;
public class SenIdle { [StructLayout(LayoutKind.Sequential)] struct L { public uint s; public uint t; }
[DllImport("user32.dll")] static extern bool GetLastInputInfo(ref L l);
[DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
public static uint Ms() { L l = new L(); l.s = 8; GetLastInputInfo(ref l); return (uint)Environment.TickCount - l.t; }
public static uint Pid() { uint p; GetWindowThreadProcessId(GetForegroundWindow(), out p); return p; }
[DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
public static int Q() { int s; return SHQueryUserNotificationState(out s) == 0 ? s : 0; } }
'@
$p = Get-Process -Id ([SenIdle]::Pid()) -ErrorAction SilentlyContinue
$d = ''; try { $d = $p.MainModule.FileVersionInfo.FileDescription } catch {}
$obs = [bool](Get-Process -Name obs64, obs32 -ErrorAction SilentlyContinue)
@{ ms = [SenIdle]::Ms(); name = "$($p.ProcessName)"; desc = "$d"; q = [SenIdle]::Q(); obs = $obs } | ConvertTo-Json -Compress`, { timeoutMs: 15000 });
  try {
    const o = JSON.parse(r.stdout.trim().split('\n').pop());
    const name = String(o.name || '');
    const app = !name || NOT_APPS.has(name) ? null : String(o.desc || '').trim().slice(0, 60) || name;
    // Gorunmezlik: baskalari ekrani gorebilir mi (senses/gorunmezlik.js)
    const ortam = ortamOf({ quns: Number(o.q) || 0, proc: name, obs: Boolean(o.obs) });
    return { idle: Number.isFinite(o.ms) ? Math.round(o.ms / 1000) : null, app, ortam };
  } catch { return { idle: null, app: null, ortam: 'normal' }; }
}
export const idleSeconds = async () => (await presence()).idle;

export async function toast(title, message, { loud = false } = {}) {
  if (process.platform !== 'win32') return;
  const audio = loud ? 'ms-winsoundevent:Notification.Looping.Alarm2' : 'ms-winsoundevent:Notification.Default';
  await powershell(`
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null
    $x = New-Object Windows.Data.Xml.Dom.XmlDocument
    $x.LoadXml('<toast><visual><binding template="ToastGeneric"><text></text><text></text></binding></visual><audio src="${audio}"/></toast>')
    $t = $x.GetElementsByTagName('text'); $t.Item(0).InnerText = $env:TT; $t.Item(1).InnerText = $env:TM
    $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($x))`,
  { env: { TT: String(title).slice(0, 120), TM: String(message).slice(0, 400) }, timeoutMs: 15000 });
}

// Sesli okunacak metin: isaretler, baglantilar ve emojiler atilir ("dişlerini göstererek gülen yüz" demesin)
// Kod bloklarinin icerigi okunmaz (kredi ve zaman yer): " kod bloğu " denir; satir ici kod kisaysa metni kalir
export const speakable = (text, { keepTags = false } = {}) => (keepTags ? String(text) : stripVoiceTags(text)).replace(/```[\s\S]*?(```|$)/g, ' kod bloğu ')
  .replace(/`([^`\n]{1,40})`/g, '$1').replace(/`[^`\n]*`/g, ' kod parçası ').replace(/[*_`#>]/g, '').replace(/https?:\/\/\S+/g, 'bağlantı')
  .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, '').replace(/\s{2,}/g, ' ').trim();

// Bilgisayardan sesli soyleme: Windows'un yeni ses motoru (OneCore; Turkce "Tolga" gibi sesler burada).
// Turkce ses yoksa sistemin varsayilan sesi kullanilir.
// wav: istege bagli, onceden uretilmis ses (ElevenLabs). Verilirse Windows motoru yerine o calinir.
// Sira: ayni anda tek ses calar (ust uste binmez). stopSpeaking() calani keser ve siradakileri iptal eder.
let speakQueue = Promise.resolve();
let speakEpoch = 0;
let speakChild = null;
// Calici: hazir bir WAV'i PowerShell acmadan calan dis oynatici (pet; channels/web.js baglar).
// Olculdu: her PowerShell calmasi sesin kendi suresine ~500 ms ekliyor. { hazir(), cal(wav) -> Promise<bool>, dur() }
let calici = null;
export function caliciAyarla(c) { const once = calici; calici = c; return once; }
export const caliciVar = () => Boolean(calici?.hazir?.());
export function stopSpeaking() {
  speakEpoch++;
  try { calici?.dur?.(); } catch { /* */ }
  const c = speakChild;
  speakChild = null;
  if (c && c.exitCode === null) { try { c.kill(); } catch { /* zaten bitti */ } }
}
function playPs(command, env, timeoutMs, epoch) {
  return new Promise((resolve, reject) => {
    if (epoch !== speakEpoch) return resolve();
    const child = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ProgressPreference='SilentlyContinue'; ${command}`],
    { timeout: timeoutMs, windowsHide: true, env: { ...cleanEnv(process.env), ...env }, cwd: os.homedir() },
    (err) => { if (speakChild === child) speakChild = null; return err && epoch === speakEpoch ? reject(err) : resolve(); });
    speakChild = child;
  });
}
// onBasla: ses gercekten calmaya basladiginda (olcum icin)
export function speakAloud(text, { wav = null, onBasla = null } = {}) {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const epoch = speakEpoch;
  // Doner: gercekten sonuna kadar calindiysa true (arada susturulduysa false)
  const job = speakQueue.then(() => speakNow(text, wav, epoch, onBasla)).then(() => epoch === speakEpoch);
  speakQueue = job.catch(() => {});
  return job;
}
async function speakNow(text, wav, epoch, onBasla = null) {
  if (epoch !== speakEpoch) return;
  if (wav && calici?.hazir?.()) {
    // Calamazsa (cevap yok, hata) PowerShell'e duser; susturulduysa dusmez
    try { await calici.cal(wav, { onBasla }); return; } catch { if (epoch !== speakEpoch) return; }
  }
  if (wav) {
    const fs = await import('node:fs');
    const f = path.join(os.tmpdir(), `seneschal-${process.pid}-${Date.now()}.wav`);
    fs.writeFileSync(f, wav);
    try {
      onBasla?.(); // yaklasik: PowerShell acilisi (~500 ms) bunun ustune eklenir
      await playPs('(New-Object System.Media.SoundPlayer $env:WF).PlaySync()', { WF: f }, 90000, epoch);
    } finally { fs.rmSync(f, { force: true }); }
    return;
  }
  await playPs(`Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
    function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
    $null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
    $synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
    $v = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | ? { $_.Language -like 'tr*' } | Select -First 1
    if ($v) { $synth.Voice = $v }
    $stream = Await ($synth.SynthesizeTextToStreamAsync($env:TM)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
    $reader = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
    $f = Join-Path $env:TEMP ('seneschal-' + [guid]::NewGuid() + '.wav'); $fs = [IO.File]::Create($f); $reader.CopyTo($fs); $fs.Close()
    try { (New-Object System.Media.SoundPlayer $f).PlaySync() } finally { Remove-Item $f -ErrorAction SilentlyContinue }`,
  { TM: speakable(text).slice(0, 400) }, 90000, epoch);
}

export function expandPath(p) {
  let s = String(p || '').trim().replace(/^["']|["']$/g, '');
  const home = os.homedir();
  const alias = { masaustu: 'Desktop', 'masaüstü': 'Desktop', desktop: 'Desktop', indirilenler: 'Downloads', downloads: 'Downloads', belgeler: 'Documents', documents: 'Documents' };
  const first = s.split(/[\\/]/)[0].toLowerCase();
  if (alias[first]) s = path.join(home, alias[first], s.slice(first.length));
  if (s.startsWith('~')) s = path.join(home, s.slice(1));
  return path.resolve(home, s);
}

export function htmlToText(html) {
  return String(html)
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

export const clip = (s, n) => (s.length > n ? `${s.slice(0, n)}\n…(kısaltıldı)` : s);

export function fmtSize(n) {
  if (n == null) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
}
