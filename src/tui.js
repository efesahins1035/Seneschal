#!/usr/bin/env node
// Terminal arayuzu: ayni Seneschal'a terminalden baglanir. Calismiyorsa arka planda baslatir.
// Komutlar icin /yardim.
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './core/ortam.js';
import { bannerYaz } from './core/banner.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
loadEnv();
const PORT = Number(process.env.PORT || 7900);
const BASE = `http://127.0.0.1:${PORT}`;
const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const gold = c('38;5;215'); const dim = c('2'); const bold = c('1'); const red = c('38;5;167'); const green = c('38;5;72'); const blue = c('38;5;153');

const api = async (p, body) => {
  const r = await fetch(BASE + p, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
};

async function ensureRunning() {
  try { await api('/api/health'); return; } catch { /* kapali */ }
  process.stdout.write(dim('Seneschal arka planda başlatılıyor…\n'));
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src', 'main.js')], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try { await api('/api/health'); return; } catch { /* bekle */ }
  }
  throw new Error('Seneschal başlatılamadı (data/logs/seneschal.log dosyasına bak).');
}

// Basit markdown → terminal
const render = (t) => String(t)
  .replace(/```\w*\n?([\s\S]*?)```/g, (_, code) => dim(code.trim()))
  .replace(/\*\*([^*\n]+)\*\*/g, (_, s) => bold(s))
  .replace(/`([^`\n]+)`/g, (_, s) => blue(s));
const hm = (ts) => new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

let S = null;
let name = 'Seneschal';
let streaming = '';
let lastSent = null;
const seen = new Set();
let rl;

// Imlec hareketleri sadece gercek terminalde
const clear = () => { if (tty) { readline.clearLine(process.stdout, 0); readline.cursorTo(process.stdout, 0); } };

function above(text) {
  // Kullanici yazarken gelen mesaji istemin ustune bas, yazdigi kaybolmasin
  clear();
  process.stdout.write(`${text}\n`);
  rl?.prompt(true);
}

function line(m) {
  if (m.role === 'sahip') return `${dim(hm(m.ts))} ${blue('sen')} ${render(m.text)}`;
  const tag = m.urgency === 'cevap' ? '' : m.channel === 'sessiz' ? dim(' · sessiz not') : m.urgency === 'acil' ? red(' · ACİL') : gold(' · kendiliğinden');
  const who = m.urgency === 'acil' ? red(bold(name)) : gold(bold(name));
  return `${dim(hm(m.ts))} ${who}${tag} ${render(m.text)}`;
}

function header() {
  const st = S.status.model;
  const dot = st.ok ? green('●') : st.ok === false ? red('●') : dim('●');
  const born = S.kimlik.ad ? `${gold(bold(S.kimlik.ad))} ${dim('· bir Seneschal')}` : `${gold(bold('SENESCHAL'))} ${dim('· henüz doğmadı')}`;
  return `\n  ${born}   ${dot} ${dim(st.ok ? st.name : st.error || 'model kontrol ediliyor')}${S.sus ? `   ${red('susuyor')}` : ''}\n${dim('  ─'.padEnd(60, '─'))}`;
}

const HELP = `${bold('Komutlar')}
  ${gold('/durum')}          bağlantı ve kimlik
  ${gold('/sus')} ${gold('/devam')}     bildirim ve dışa dönük eylemleri durdur / aç
  ${gold('/onay')} <no>     izin sorusunu onayla         ${gold('/red')} <no>  reddet
  ${gold('/yap')} <no>      gölge raporu gerçekten yap
  ${gold('/hafiza')} [ara]  hatırladıkları
  ${gold('/gundem')}        peşinde olduğu şeyler
  ${gold('/notlar')}        kendine bıraktığı notlar
  ${gold('/eylemler')}      son yaptıkları
  ${gold('/gordukleri')}    son gördükleri
  ${gold('/nabiz')}         şimdi etrafa baksın
  ${gold('/dusun')}         hafızasını şimdi düzenlesin
  ${gold('/temizle')}       ekranı temizle
  ${gold('/cikis')}         terminalden çık (Seneschal çalışmaya devam eder)`;

async function command(input) {
  const [cmd, ...rest] = input.slice(1).trim().split(/\s+/);
  const arg = rest.join(' ');
  S = await api('/api/state');
  switch (cmd) {
    case 'yardim': case 'help': case '?': return HELP;
    case 'durum': return `${header()}\n  Sürüm ${S.version} · Telegram: ${S.telegram.configured ? (S.telegram.owner ? 'bağlı' : 'sahip onayı bekliyor') : 'kapalı'} · izlenen: ${S.dirs.map((d) => path.basename(d)).join(', ')}`;
    case 'sus': await api('/api/sus', { on: true }); return red('Susuyor.');
    case 'devam': await api('/api/sus', { on: false }); return green('Konuşabilir.');
    case 'onay': case 'red': case 'yap': {
      if (!/^\d+$/.test(arg)) return `Kullanım: /${cmd} 12`;
      const r = await api(`/api/action/${arg}`, { karar: { onay: 'evet', red: 'hayir', yap: 'yap' }[cmd] });
      return r.text;
    }
    case 'hafiza': {
      const q = arg.toLocaleLowerCase('tr-TR');
      const list = S.memories.filter((m) => !q || `${m.subject} ${m.text}`.toLocaleLowerCase('tr-TR').includes(q));
      return [S.ozet ? `${bold('Özet')} ${S.ozet}\n` : '', ...list.map((m) => `  ${gold(m.subject || m.kind)} ${dim(`[${m.kind}]`)} ${m.text}`)].join('\n') || 'Hafıza boş.';
    }
    case 'gundem': return (S.agenda || []).filter((a) => a.status === 'acik').map((a) => `  ${gold(a.title)}${a.due ? dim(` · ${new Date(a.due).toLocaleString('tr-TR')}`) : ''}${a.note ? ` ${a.note}` : ''}`).join('\n') || 'Gündem boş.';
    case 'notlar': return S.intentions.map((i) => `  ${gold(new Date(i.due).toLocaleString('tr-TR'))} ${i.text}`).join('\n') || 'Not yok.';
    case 'eylemler': return S.actions.slice(0, 15).map((a) => `  ${dim(`#${a.id}`)} ${gold(a.tool)} ${a.status === 'yapildi' ? green(a.status) : a.status === 'golge' || a.status === 'onay_bekliyor' ? gold(a.status) : red(a.status)} ${dim(JSON.stringify(a.args).slice(0, 90))}`).join('\n') || 'Henüz bir şey yapmadı.';
    case 'gordukleri': return S.events.slice(0, 15).map((e) => `  ${dim(hm(e.ts))} ${gold(e.source)} ${e.text.slice(0, 90)}${e.why ? dim(` → ${e.why.slice(0, 70)}`) : ''}`).join('\n') || 'Henüz bir şey görmedi.';
    case 'nabiz': await api('/api/pulse', {}); return dim('Etrafa bakıyor…');
    case 'dusun': { process.stdout.write(dim('Düşünüyor…\n')); const r = await api('/api/reflect', {}); return r.ozet ? `${bold('Özet')} ${r.ozet}` : 'Düşündü.'; }
    case 'temizle': console.clear(); return header();
    case 'cikis': case 'q': process.exit(0);
    default: return `Bilinmeyen komut. ${dim('/yardim')}`;
  }
}

function stream() {
  const ctrl = new AbortController();
  fetch(`${BASE}/api/stream`, { signal: ctrl.signal }).then(async (r) => {
    const rd = r.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await rd.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = chunk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('');
        if (data) onEvent(JSON.parse(data));
      }
    }
    throw new Error('akış bitti');
  }).catch(() => { setTimeout(stream, 2000); });
}

function onEvent(p) {
  if (p.type === 'partial') {
    if (p.reset) { if (streaming) { process.stdout.write(dim(' …\n')); streaming = ''; } return; }
    if (!streaming) { clear(); process.stdout.write(`${dim(hm(Date.now()))} ${gold(bold(name))} `); }
    streaming += p.delta;
    process.stdout.write(p.delta);
    return;
  }
  if (p.type === 'message' && p.role === 'seneschal') {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    if (streaming && p.urgency === 'cevap' && streaming.trim() === p.text.trim()) { process.stdout.write('\n'); streaming = ''; rl.prompt(true); return; }
    if (streaming) { process.stdout.write('\n'); streaming = ''; }
    above(line({ ...p, ts: Date.now() }));
    return;
  }
  if (p.type === 'message' && p.role === 'sahip' && p.text !== lastSent) { above(line({ ...p, ts: Date.now() })); return; }
  if (p.type === 'thinking' && !p.on && streaming) { process.stdout.write('\n'); streaming = ''; rl.prompt(true); }
  if (p.type === 'refresh' || p.type === 'event') api('/api/state').then((s) => { const was = name; S = s; name = s.kimlik.ad || 'Seneschal'; if (was !== name && s.kimlik.ad) rl.setPrompt(`${blue('›')} `); }).catch(() => {});
}

async function main() {
  await ensureRunning();
  S = await api('/api/state');
  name = S.kimlik.ad || 'Seneschal';
  bannerYaz();
  console.log(header());
  for (const m of S.messages.slice(-12)) { seen.add(m.id); console.log(line(m)); }
  if (!S.kimlik.ad) console.log(`\n  ${gold('Yeni doğdu, henüz bir adı yok.')} Başlamak için ${bold('Enter')}'a bas ya da ${bold('Adın ne olmalı?')} yaz.`);
  console.log(dim('  /yardim ile komutlar · Ctrl+C çıkış\n'));
  rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: `${blue('›')} `, historySize: 200 });
  stream();
  rl.prompt();
  rl.on('line', async (input) => {
    let text = input.trim();
    if (!text && !S.kimlik.ad) text = 'Adın ne olmalı?';
    if (!text) return rl.prompt();
    try {
      if (text.startsWith('/')) console.log(await command(text));
      else {
        lastSent = text;
        // yazilan satiri 'sen' satirina cevir
        if (tty) { readline.moveCursor(process.stdout, 0, -1); readline.clearLine(process.stdout, 0); }
        console.log(line({ role: 'sahip', text, ts: Date.now() }));
        await api('/api/say', { text });
        return;
      }
    } catch (e) { console.log(red(e.message)); }
    rl.prompt();
  });
  rl.on('close', () => process.exit(0));
}

main().catch((e) => { console.error(red(e.message)); process.exit(1); });
