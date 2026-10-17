// Ollama kapaliysa Seneschal onu kendisi baslatir: "her zaman acik beyin" kendi kanini kendisi pompalasin.
// Sadece yerel adreste ve kurulu bir Ollama varsa; pencere acmaz, Seneschal kapansa da calismaya devam eder.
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

export function startOllama({ exe = findOllama(), spawnImpl = spawn } = {}) {
  if (!exe) return false;
  const child = spawnImpl(exe, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true });
  child.on?.('error', () => {});
  child.unref?.();
  return true;
}
