import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings, checkRule } from '../src/core/settings.js';

test('ayarlar: bozuk dosya sessizce ezilmez, gizliler yedekte kalır; yazma atomik', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ayar-'));
  try {
    const file = path.join(dir, 'ayarlar.json');
    const a = new Settings({ file, secure: false, env: {} });
    a.update({ telegram: { token: 'TOK123' } });
    assert.ok(!fs.existsSync(file + '.tmp'), 'geçici dosya kalmamalı');
    const raw = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, raw.slice(0, -5)); // bozuk
    const b = new Settings({ file, secure: false, env: {} });
    b.update({ pulseMinutes: 60 });
    const others = fs.readdirSync(dir).filter((f) => f !== 'ayarlar.json');
    assert.ok(others.some((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('TOK123')), `yedek yok: ${others}`);
    assert.ok(!others.includes('ayarlar.json.tmp'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('ayarlar: ElevenLabs anahtarı gizli saklanır, arayüze maskeli gider, .env kilitler', () => {
  const s = new Settings({ secure: false, env: {} });
  s.update({ voice: { elevenKey: ' sk_deneme1234567890 ' } });
  assert.equal(s.get().voice.elevenKey, 'sk_deneme1234567890');
  const v = s.view().voice.elevenKey;
  assert.equal(v.set, true);
  assert.ok(!JSON.stringify(s.view()).includes('sk_deneme1234567890'), 'tam anahtar arayüze gitmemeli');
  const e = new Settings({ secure: false, env: { ELEVENLABS_API_KEY: 'sk_env' } });
  assert.equal(e.get().voice.elevenKey, 'sk_env');
  assert.ok(e.view().locked.includes('voice.elevenKey'));
});

test('ayarlar: oturum.otoArsivGun varsayılan 0, 0-365 tam sayı dışı reddedilir', async () => {
  const { DEFAULTS } = await import('../src/core/settings.js');
  assert.equal(DEFAULTS.oturum.otoArsivGun, 0);
  const s = new Settings({ secure: false, env: {} });
  assert.equal(s.get().oturum.otoArsivGun, 0);
  s.update({ oturum: { otoArsivGun: 30 } });
  assert.equal(s.get().oturum.otoArsivGun, 30);
  s.update({ 'oturum.otoArsivGun': '365' });
  assert.equal(s.get().oturum.otoArsivGun, 365);
  s.update({ 'oturum.otoArsivGun': 0 });
  assert.equal(s.get().oturum.otoArsivGun, 0);
  for (const bad of [-1, 366, 1.5, 'abc', null, NaN]) {
    assert.throws(() => s.update({ 'oturum.otoArsivGun': bad }), /arşiv/i, `reddedilmeli: ${bad}`);
  }
  assert.equal(s.get().oturum.otoArsivGun, 0, 'hatalı değer kaydedilmemeli');
});

test('ayarlar: publicDefaults gizli alan içermez, DEFAULTS nesnesini paylaşmaz', async () => {
  const { publicDefaults, DEFAULTS } = await import('../src/core/settings.js');
  const d = publicDefaults();
  for (const k of ['llm.anthropicKey', 'llm.openaiKey', 'llm.geminiKey', 'telegram.token', 'email.password', 'calendar.icalUrl', 'voice.elevenKey']) {
    const [a, b] = k.split('.');
    assert.ok(!(b in (d[a] || {})), `${k} gizli, varsayılanlarda olmamalı`);
  }
  assert.equal(d.llm.provider, 'ollama');
  assert.equal(d.oturum.otoArsivGun, 0);
  assert.equal(d.pulseMinutes, DEFAULTS.pulseMinutes);
  d.llm.provider = 'x';
  assert.equal(DEFAULTS.llm.provider, 'ollama', 'kopya olmalı');
  assert.ok('elevenKey' in DEFAULTS.voice, 'DEFAULTS bozulmamalı');
});

test('ayarlar: update atomik; biri hatalıysa hiçbiri uygulanmaz', () => {
  const s = new Settings({ secure: false, env: {} });
  const before = JSON.stringify(s.get());
  let n = 0; s.on('change', () => n++);
  assert.throws(() => s.update({ pulseMinutes: 77, llm: { provider: 'bilinmeyen' } }), /sağlayıcı/);
  assert.equal(JSON.stringify(s.get()), before);
  assert.equal(n, 0);
  assert.throws(() => s.update({ telegram: { token: 'TOKX' }, voice: { elevenModel: 'yok' } }));
  assert.equal(s.get().telegram.token, '');
  s.update({ pulseMinutes: 77 });
  assert.equal(s.get().pulseMinutes, 77);
});

test('ayarlar: publicDefaults whatsapp.blocked içermez', async () => {
  const { publicDefaults } = await import('../src/core/settings.js');
  assert.ok(!('blocked' in publicDefaults().whatsapp));
});

test('ayarlar: eski kanal.telegramGonder=false, bildirim.telegram=hic olarak göç eder; alan artık yok', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ayar-'));
  try {
    const file = path.join(dir, 'ayarlar.json');
    fs.writeFileSync(file, JSON.stringify({ kanal: { telegramGonder: false, dosyaSinirMb: 30 } }));
    const s = new Settings({ file, secure: false, env: {} });
    assert.equal(s.get().bildirim.telegram, 'hic');
    assert.equal(s.get().kanal.dosyaSinirMb, 30);
    assert.equal('telegramGonder' in s.get().kanal, false);
    assert.equal('ozetUzunlugu' in s.get().hafiza, false);
    fs.writeFileSync(file, JSON.stringify({ kanal: { telegramGonder: true } }));
    assert.equal(new Settings({ file, secure: false, env: {} }).get().bildirim.telegram, 'normal');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('ayarlar: elle bozulmuş ayarlar.json değerleri varsayılana döner; bool "true" dizgesi kabul', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ayar-'));
  try {
    const file = path.join(dir, 'ayarlar.json');
    fs.writeFileSync(file, JSON.stringify({ bildirim: { sessizBas: '25:99', telegram: 'xx', saatteEnFazla: 'cok', acilSessizde: 'evet' }, hafiza: { baglamAnisi: -5, gecmisMesaj: 30 }, genel: { saatDilimi: 'Yok/Yer' } }));
    const g = new Settings({ file, secure: false, env: {} }).get();
    assert.equal(g.bildirim.sessizBas, '00:00');
    assert.equal(g.bildirim.telegram, 'normal');
    assert.equal(g.bildirim.saatteEnFazla, 4);
    assert.equal(g.bildirim.acilSessizde, true, 'bozuk bool varsayılana');
    assert.equal(g.hafiza.baglamAnisi, 12);
    assert.equal(g.hafiza.gecmisMesaj, 30, 'geçerli değer korunur');
    assert.equal(g.genel.saatDilimi, 'Europe/Istanbul');
    assert.equal(checkRule('bildirim.windows', 'true'), true);
    assert.equal(checkRule('bildirim.windows', true), true);
    assert.equal(checkRule('bildirim.windows', false), false);
    assert.equal(checkRule('bildirim.windows', 'false'), false);
    assert.throws(() => checkRule('bildirim.windows', 'yes'));
    assert.throws(() => checkRule('bildirim.windows', 1));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
