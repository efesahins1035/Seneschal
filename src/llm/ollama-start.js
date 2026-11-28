// Ollama kapaliysa Seneschal onu kendisi baslatir: "her zaman acik beyin" kendi kanini kendisi pompalasin.
// Sadece yerel adreste ve kurulu bir Ollama varsa; pencere acmaz (alt surecleri de), Seneschal kapansa da calismaya devam eder.
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

export function findOllama(env = process.env) {
  const candidates = [
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'Ollama', 'ollama.exe'),
    env.ProgramFiles && path.join(env.ProgramFiles, 'Ollama', 'ollama.exe'),
    '/usr/local/bin/ollama', '/usr/bin/ollama', '/opt/homebrew/bin/ollama',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

// Sadece yerel ve Ollama'nin kendi portu: baska bir porta "ollama serve" baslatmak ise yaramaz
export const isLocalUrl = (u) => {
  try {
    const x = new URL(u);
    return ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(x.hostname) && (x.port || '80') === '11434';
  } catch { return false; }
};

export function startOllama({ exe = findOllama(), spawnImpl = spawn, platform = process.platform } = {}) {
  if (!exe) return false;
  // Windows: Ollama konsolsuz (CREATE_NO_WINDOW) baslatilirsa, acip kapattigi alt surecler (llama-server,
  // gpu-discover...) her biri yeni bir konsol penceresi alir; varsayilan konsol Windows Terminal ise ekranda
  // 20+ pencere yanip soner. Bunun yerine GIZLI bir konsolla baslatilir (Start-Process -WindowStyle Hidden):
  // alt surecler o gizli konsolu paylasir, hic pencere acilmaz. Yol ortam degiskeniyle gecer (komuta gomulmez).
  if (platform === 'win32') {
    const ps = spawnImpl('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Start-Process -FilePath $env:SEN_OLLAMA -ArgumentList serve -WindowStyle Hidden -WorkingDirectory $env:USERPROFILE'],
      // Ev klasoru: Ollama Seneschal'in program klasorunu calisma klasoru olarak tutmasin (kurulu uygulama guncellenemez, kaldirilamaz)
      { stdio: 'ignore', windowsHide: true, cwd: os.homedir(), env: { ...process.env, SEN_OLLAMA: exe } }); // detached degil: konsolsuz ve bagimsiz PowerShell hic calismadan cikiyor; baslattigi Ollama zaten bagimsiz
    ps.on?.('error', () => {});
    ps.unref?.();
    return true;
  }
  const child = spawnImpl(exe, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true, cwd: os.homedir() });
  child.on?.('error', () => {});
  child.unref?.();
  return true;
}
