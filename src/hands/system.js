// Isletim sistemi yardimcilari: PowerShell, Windows bildirimi, metin temizleme.
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export function powershell(command, { timeoutMs = 60000, env = {} } = {}) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ProgressPreference='SilentlyContinue'; ${command}`],
    { timeout: timeoutMs, windowsHide: true, maxBuffer: 10 * 1024 * 1024, env: { ...process.env, ...env }, cwd: os.homedir() },
    (err, stdout, stderr) => resolve({ code: err ? (err.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr) }));
  });
}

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
