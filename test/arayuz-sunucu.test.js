// Arayuz dalgasi, sunucu tarafi: /api/state bugun + insan cumleleri, kendine not ozeti, yeni uclar, sus suresi.
import { setAyarKaynagi } from '../src/core/ayar.js';
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { tools, insanCumlesi, insanEksik, kararBilgisi, kisaOzet } from '../src/hands/tools.js';

async function kur() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-arsun-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const base = `http://127.0.0.1:${port}`;
  const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b ?? {}) }); return { status: r.status, j: await r.json() }; };
  const state = async () => (await fetch(`${base}/api/state`)).json();
  const bitir = async () => { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { app, post, state, bitir, base };
}

const IC_ADLAR = tools.map((t) => t.name);

test('state: bugun nesnesi (kararlar, gordukleri, niyetler, sus)', async () => {
  const { app, state, bitir } = await kur();
  try {
    const s = await state();
    assert.ok(s.bugun, 'bugun yok');
    assert.deepEqual(Object.keys(s.bugun).sort(), ['arada', 'gordukleri', 'kararlar', 'niyetler', 'odak', 'sus']);
    assert.ok(Array.isArray(s.bugun.kararlar) && Array.isArray(s.bugun.gordukleri) && Array.isArray(s.bugun.niyetler));
    assert.deepEqual(s.bugun.sus, { acik: false, bitis: null });

    // onay bekleyen komut -> bugun.kararlar'da yapisal
    const id = app.store.addAction({ tool: 'komut_calistir', args: { komut: 'Remove-Item C:\\Users\\x\\Downloads\\a.zip', neden: 'Eski zip dosyalarını temizlemek' }, tier: 'sorarak', status: 'onay_bekliyor', reason: 'dosya siler' });
    // onemli olay (salience>=6) ve onemsiz olay
    const e1 = app.store.addEvent({ source: 'eposta', kind: 'yeni_eposta', text: 'Hocadan: vize tarihi değişti' });
    app.store.markEvent(e1.id ?? e1, { status: 'dusunuldu', salience: 8, why: 'önemli' });
    const e2 = app.store.addEvent({ source: 'dosya', kind: 'dosya', text: 'önemsiz' });
    app.store.markEvent(e2.id ?? e2, { status: 'dusunuldu', salience: 2, why: '' });
    app.store.addIntention({ due: Date.now() + 3600e3, text: 'Sahibin sunumu hâlâ yazmadıysa ona dünkü sunumu sor.', ozet: "13:00'te sana dünkü sunumu soracağım" });

    const t = await state();
    assert.equal(t.bugun.kararlar.length, 1);
    const k = t.bugun.kararlar[0];
    assert.equal(k.id, id);
    assert.ok(k.baslik && k.hedef && k.neden);
    assert.equal(k.geriAlinir, false);
    assert.ok('kanal' in k && 'ts' in k);
    assert.equal(t.bugun.gordukleri.length, 1);
    assert.match(t.bugun.gordukleri[0].metin, /vize/);
    assert.equal(t.bugun.niyetler.length, 1);
    assert.equal(t.bugun.niyetler[0].ozet, "13:00'te sana dünkü sunumu soracağım");
    assert.ok(t.bugun.niyetler[0].due > 0);
  } finally { await bitir(); }
});

test('state: actions insan/ic/karar alanlari', async () => {
  const { app, state, bitir } = await kur();
  try {
    app.store.addAction({ tool: 'unut', args: { id: 5 }, tier: 'serbest', status: 'yapildi', result: '#5 unutuldu.' });
    app.store.addAction({ tool: 'sahibine_soyle', args: { mesaj: 'selam' }, tier: 'serbest', status: 'yapildi' });
    const bid = app.store.addAction({ tool: 'komut_calistir', args: { komut: 'Get-ChildItem' }, tier: 'sorarak', status: 'onay_bekliyor' });
    const s = await state();
    const by = (tool) => s.actions.find((a) => a.tool === tool);
    assert.match(by('unut').insan, /^Bir bilgiyi unuttu/);
    assert.equal(by('unut').ic, true);
    assert.equal(by('sahibine_soyle').insan, 'Sana yazdı');
    assert.equal(by('sahibine_soyle').ic, false);
    const bekleyen = s.actions.find((a) => a.id === bid);
    assert.ok(bekleyen.karar && bekleyen.karar.baslik);
    assert.equal(by('unut').karar, undefined);
  } finally { await bitir(); }
});

test('insanCumlesi: her arac icin Turkce cumle, ic arac adi gecmez', () => {
  for (const t of tools) {
    const args = { komut: 'Get-Date', neden: 'saate bakmak', id: 3, konu: 'Okul', bilgi: 'Vize 5 Kasım', dusunce: 'Sunumu sor', ne_zaman: '+1h', mesaj: 'selam', kisi: 'Ali', baslik: 'Vize', yol: 'C:\\x', kaynak: 'C:\\a.pdf', hedef_klasor: 'C:\\b', ad: 'Pano', url: 'https://a.b', sorgu: 'hava', kime: 'a@b.c', konu2: 'k', ad2: 'x' };
    const c = insanCumlesi(t.name, args);
    assert.ok(typeof c === 'string' && c.length > 3, `${t.name}: bos`);
    for (const ad of IC_ADLAR) assert.ok(!new RegExp(`(^|[^\\p{L}_])${ad}($|[^\\p{L}_])`, 'u').test(c), `${t.name}: ic arac adi sizdi (${ad}) -> ${c}`);
    assert.ok(!/_/.test(c.replace(/https?:\/\/\S+/, '')), `${t.name}: alt cizgili ad -> ${c}`);
  }
  assert.equal(insanCumlesi('komut_calistir', { komut: 'dir', neden: 'klasöre bakmak' }), 'Komut çalıştırdı: klasöre bakmak');
  assert.match(insanCumlesi('komut_calistir', { komut: 'Get-Process | Sort CPU' }), /^Komut çalıştırdı: Get-Process/);
  assert.equal(insanCumlesi('kendime_not', { dusunce: 'Sunumu sor', ozet: 'Sunumu soracak' }), 'Kendine not aldı: Sunumu soracak');
  assert.match(insanCumlesi('hatirla', { konu: 'Okul', bilgi: 'x' }), /^Hafızasına yazdı: Okul/);
  assert.match(insanCumlesi('baskasina_mesaj', { kisi: 'Ali', mesaj: 'Geliyorum' }), /^Ali'ye mesaj: /);
  // bilinmeyen arac bile ham ad sizdirmaz
  assert.ok(!/bilinmeyen_arac/.test(insanCumlesi('bilinmeyen_arac', {})));
});

test('kararBilgisi: hedef komut parcasi degil gercek yer olur', () => {
  const h = (komut) => kararBilgisi('komut_calistir', { komut }).hedef;
  assert.equal(h("Set-Content -Path (Join-Path $env:USERPROFILE 'Desktop\\x' ) -Value milk; 'liste.txt'"), 'liste.txt');
  assert.equal(h("Set-Content -Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'shopping.txt') -Value 'milk'"), 'shopping.txt');
  assert.equal(h('Remove-Item "C:\\Program Files\\Eski Uygulama" -Recurse'), 'C:\\Program Files\\Eski Uygulama');
  assert.equal(h('Stop-Service foo'), 'foo');
});

test('Eylem cumleleri ve karar karti sahibinin dilinde; her cumlenin Ingilizcesi var', () => {
  assert.deepEqual(insanEksik(), []);
  setAyarKaynagi(() => ({ genel: { dil: 'en' } }));
  try {
    assert.equal(insanCumlesi('web_ara', { sorgu: 'tea' }), 'Searched the web: tea');
    assert.equal(kararBilgisi('baskasina_mesaj', { kisi: 'Mia' }).baslik, 'Send a message to Mia');
  } finally { setAyarKaynagi(null); }
});

test('kararBilgisi: yikici komut geri alinamaz, okuma/yazma ayrimi', () => {
  const sil = kararBilgisi('komut_calistir', { komut: 'Remove-Item C:\\Users\\Efe\\Downloads\\*.zip', neden: 'Eski zipleri silmek' });
  assert.equal(sil.geriAlinir, false);
  assert.match(sil.baslik, /^[A-ZÇĞİÖŞÜ]/);
  assert.ok(sil.hedef.length <= 80);
  assert.equal(sil.neden, 'Eski zipleri silmek');
  assert.equal(kararBilgisi('komut_calistir', { komut: 'rm -rf x' }).geriAlinir, false);
  assert.equal(kararBilgisi('komut_calistir', { komut: 'Set-Content a.txt hi' }).geriAlinir, false);
  assert.equal(kararBilgisi('komut_calistir', { komut: 'New-Item a.txt' }).geriAlinir, null);
  assert.equal(kararBilgisi('komut_calistir', { komut: 'bilinmeyen-komut x' }).geriAlinir, null);
  assert.equal(kararBilgisi('komut_calistir', { komut: 'Stop-Service foo' }).baslik, 'Stop-Service çalıştır');
  const m = kararBilgisi('baskasina_mesaj', { kisi: 'Ali', mesaj: 'Geliyorum', neden: 'haber vermek' });
  assert.equal(m.hedef, 'Ali');
  assert.equal(m.geriAlinir, false);
  const e = kararBilgisi('eposta_gonder', { kime: 'a@b.c', konu: 'Merhaba', metin: 'x', neden: 'cevap' });
  assert.equal(e.hedef, 'a@b.c');
  assert.equal(e.geriAlinir, false);
  assert.equal(kararBilgisi('web_ara', { sorgu: 'hava' }).geriAlinir, true);
});

test('kisaOzet: ilk cumle, en fazla 90 karakter, donusum yok', () => {
  assert.equal(kisaOzet('Sahibine dünkü sunumu sor. Sonra bak.'), 'Sahibine dünkü sunumu sor.');
  const uzun = 'a'.repeat(200);
  assert.ok(kisaOzet(uzun).length <= 90);
  assert.equal(kisaOzet(''), '');
  assert.equal(kisaOzet('Sahibin yazmadıysa'), 'Sahibin yazmadıysa');
});

test('kendime_not: ozet parametresi saklanir; yoksa ilk cumleden uretilir', async () => {
  const { app, state, bitir } = await kur();
  try {
    const t = tools.find((x) => x.name === 'kendime_not');
    assert.ok(t.parameters.properties.ozet, 'ozet parametresi yok');
    const g = app.gate;
    await g.execute('kendime_not', { ne_zaman: '+1h', dusunce: 'Sunumu sor. Gerekirse hatırlat.', ozet: 'Sana sunumu soracağım' }, { trigger: 'sahip' });
    await g.execute('kendime_not', { ne_zaman: '+2h', dusunce: 'İkinci not burada. Devamı var.' }, { trigger: 'sahip' });
    const s = await state();
    const o = s.intentions.map((i) => i.ozet);
    assert.ok(o.includes('Sana sunumu soracağım'));
    assert.ok(o.includes('İkinci not burada.'));
    assert.ok(s.agenda.every((a) => typeof a.ozet === 'string'));
    app.store.addAgenda({ title: 'Diferansiyel vizesi', due: null });
    const s2 = await state();
    assert.equal(s2.agenda.find((a) => a.title === 'Diferansiyel vizesi').ozet, 'Diferansiyel vizesi');
  } finally { await bitir(); }
});

test('POST /api/hatirla: mesaji sahip_acik cekirdek olarak yazar', async () => {
  const { app, post, bitir } = await kur();
  try {
    const m = app.store.addMessage({ role: 'seneschal', text: 'Teknofest teslimi 12 Aralık.', channel: 'web' });
    const r = await post('/api/hatirla', { mesajId: m.id });
    assert.equal(r.j.ok, true);
    const row = app.store.db.prepare('SELECT * FROM memories WHERE id = ?').get(r.j.id);
    assert.match(row.text, /Teknofest teslimi/);
    assert.equal(row.kaynak, 'sahip_acik');
    assert.equal(row.core, 1);
    const yok = await post('/api/hatirla', { mesajId: 99999 });
    assert.equal(yok.status, 404);
  } finally { await bitir(); }
});

test('POST /api/memory/:id/duzelt: metni degistirir', async () => {
  const { app, post, bitir } = await kur();
  try {
    const id = app.store.remember({ kind: 'gercek', subject: 'okul', text: 'Vize 5 Kasım' });
    const r = await post(`/api/memory/${id}/duzelt`, { metin: 'Vize 6 Kasım' });
    assert.equal(r.j.ok, true);
    assert.equal(app.store.db.prepare('SELECT text FROM memories WHERE id = ?').get(id).text, 'Vize 6 Kasım');
    const bos = await post(`/api/memory/${id}/duzelt`, { metin: '  ' });
    assert.equal(bos.status, 400);
    const yok = await post('/api/memory/99999/duzelt', { metin: 'x' });
    assert.equal(yok.status, 404);
  } finally { await bitir(); }
});

test('POST /api/sus: dakika, kapat (null), suresiz; sure dolunca kalkar; eski on uclari calisir', async () => {
  const { app, post, state, bitir } = await kur();
  try {
    let t = 1_700_000_000_000;
    app.store.now = () => t;
    let r = await post('/api/sus', { dakika: 60 });
    assert.equal(r.j.ok, true);
    assert.equal(r.j.bitis, t + 3600e3);
    let s = await state();
    assert.equal(s.sus, true);
    assert.deepEqual(s.bugun.sus, { acik: true, bitis: t + 3600e3 });
    t += 59 * 60e3;
    assert.equal(app.gate.muted, true);
    t += 2 * 60e3;
    assert.equal(app.gate.muted, false, 'sure dolunca sus kalkmali');
    s = await state();
    assert.equal(s.sus, false);
    assert.deepEqual(s.bugun.sus, { acik: false, bitis: null });
    // null kapatir
    await post('/api/sus', { dakika: 30 });
    r = await post('/api/sus', { dakika: null });
    assert.equal(r.j.ok, true);
    assert.equal(app.gate.muted, false);
    // 0 / yok: suresiz
    r = await post('/api/sus', { dakika: 0 });
    assert.equal(r.j.bitis, null);
    assert.equal(app.gate.muted, true);
    t += 999 * 3600e3;
    assert.equal(app.gate.muted, true);
    // eski uclar bozulmadi
    r = await post('/api/sus', { on: false });
    assert.equal(r.j.ok, true);
    assert.equal(app.gate.muted, false);
    r = await post('/api/sus', { on: true });
    assert.equal(app.gate.muted, true);
    // gecersiz dakika
    assert.equal((await post('/api/sus', { dakika: -5 })).status, 400);
  } finally { await bitir(); }
});

test('POST /api/durdur: calisan tur yoksa 404 degil, ok:true durdu:false; calisan tur iptal edilir', async () => {
  const { app, post, bitir } = await kur();
  try {
    let r = await post('/api/durdur');
    assert.equal(r.status, 200);
    assert.equal(r.j.ok, true);
    assert.equal(r.j.durdu, false);
    const ac = new AbortController();
    app.mind.current = { ac };
    r = await post('/api/durdur');
    assert.equal(r.j.ok, true);
    assert.equal(r.j.durdu, true);
    assert.equal(ac.signal.aborted, true);
    assert.equal(ac.signal.reason.durdur, true);
  } finally { await bitir(); }
});

test('persona: kendine not ozeti ve sen dili yonergesi', async () => {
  const { app, bitir } = await kur();
  try {
    const { personaText } = await import('../src/mind/context.js');
    const p = personaText(app.store);
    assert.match(p, /ozet/);
    assert.match(p, /'sen' diye hitap/);
    assert.match(p, /dını bilmiyorsan/);
  } finally { await bitir(); }
});

test('vendor: three.module.js ve (r171+) ayri cekirdek dosyasi three.core.js sunulur; modulun yukledigi her yerel dosya erisilebilir', async () => {
  const { bitir, base } = await kur();
  try {
    const m = await fetch(`${base}/vendor/three.module.js`);
    assert.equal(m.status, 200);
    const govde = await m.text();
    for (const [, dosya] of govde.matchAll(/from '\.\/([\w.-]+\.js)'/g)) {
      assert.equal((await fetch(`${base}/vendor/${dosya}`)).status, 200, dosya);
    }
  } finally { await bitir(); }
});

test('Kurulum cumlesi sohbet basligi olmaz', async () => {
  const { autoTitle } = await import('../src/core/db.js');
  assert.equal(autoTitle('Adın ne olmalı? Adını koyup kendini kısaca tanıttıktan sonra bana ilk sorunu sor.'), 'Tanışma');
  assert.equal(autoTitle('I named you: Enzo. Introduce yourself briefly, then ask me your first question.'), 'First meeting');
  assert.equal(autoTitle('Yarınki sınavı konuşalım'), 'Yarınki sınavı konuşalım');
});

test('Uzun yapistirma kaybolmaz: 8000 karakterden uzunu tam gider, sinirin ustu soylenerek kesilir', async () => {
  const { app, post, bitir } = await kur();
  try {
    for (const yol of ['/api/say', '/api/event']) for (const text of [{}, ['a'], ' ']) assert.equal((await post(yol, { text })).status, 400, `${yol} ${JSON.stringify(text)}`);
    await post('/api/say', { text: 'a'.repeat(12000) });
    await post('/api/say', { text: 'b'.repeat(25000) });
    const m = app.store.db.prepare("SELECT text FROM messages WHERE role = 'sahip' ORDER BY id").all().map((x) => x.text);
    assert.equal(m[0].length, 12000);
    assert.match(m[1], /b\n\n\[Mesaj çok uzun: son 1000 karakter kesildi\]$/);
  } finally { await bitir(); }
});

test('hatirlatma: panele tekrar adiyla gider, panelden silinir; olmayan silinemez', async () => {
  const { app, post, state, bitir } = await kur();
  try {
    const id = app.store.addIntention({ due: Date.now() + 86400e3, text: 'iç', sahibine: 'Spor var.', tekrar: 'gunler:1,3' });
    const h = (await state()).intentions.find((i) => i.id === id);
    assert.equal(h.tekrarAdi, 'her pzt, çar');
    assert.equal((await post('/api/hatirlatma/sil', { id })).status, 200);
    assert.ok(!(await state()).intentions.some((i) => i.id === id));
    assert.notEqual((await post('/api/hatirlatma/sil', { id })).status, 200);
  } finally { await bitir(); }
});

test('panel uclari bozuk girdiyle cokmez: 500 ve ham hata metni donmez', async () => {
  const { post, bitir, base } = await kur();
  const HAM = /is not a function|Cannot read|not iterable|is not defined|cannot be bound|SQLite/i;
  const G = [{}, { id: 'x' }, { id: -1 }, { id: { a: 1 } }, { id: 1, text: {} }, { id: 1, ad: null }, [], 'metin', null];
  try {
    for (const y of ['beceri/sil', 'oturum/ad', 'oturum/proje', 'proje/ad', 'oturum/sabit', 'oturum/arsiv', 'oturum/sil', 'gorunum', 'ward/kaydet', 'ward/adlandir', 'ward/sil', 'ward/eylem', 'ward/onizle', 'ward/ice', 'beklenti/durum',
      'iliski/foto', 'iliski/halka', 'iliski/sil', 'iliski/birlestir', 'iliski/bilgi', 'gundem', 'gundem/durum', 'hatirlatma/sil', 'mesaj/tepki', 'ulasma/gordum', 'misafir', 'baglanti/kaldir']) {
      for (const g of G) {
        const r = await post(`/api/${y}`, g);
        assert.ok(r.status < 500 && !HAM.test(JSON.stringify(r.j)), `${y} ${JSON.stringify(g)} -> ${r.status} ${JSON.stringify(r.j).slice(0, 120)}`);
      }
    }
    for (const y of ['health', 'gorunum', 'zihin', 'olcum', 'gosterge', 'takvim', 'wards', 'ward', 'ward/disa', 'ara', 'beklentiler', 'iliskiler', 'ulasma', 'kapi', 'misafirler', 'kilit', 'sistem']) {
      for (const q of ['', '?id=x', '?gun=abc', '?tur=olay&limit=-5&q=%25%27']) {
        const r = await fetch(`${base}/api/${y}${q}`);
        assert.ok(r.status < 500 && !HAM.test(await r.text()), `${y}${q} -> ${r.status}`);
      }
    }
  } finally { await bitir(); }
});
