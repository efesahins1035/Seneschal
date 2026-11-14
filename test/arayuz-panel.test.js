// Ana panel (Hat A): saf mantik (kaydirma karari, rozetler, insan cumlesi, ozet, kanal, sus, zihin) vm icinde; kaynak sozlesme kontrolleri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const oku = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const ctx = { console, document: { addEventListener() {}, getElementById() { return null; } }, localStorage: { getItem: () => null, setItem() {} }, statusName: (s) => s, esc: (s) => s };
vm.createContext(ctx);
vm.runInContext(oku('filters.js'), ctx);
const P = vm.runInContext('PanelGor', ctx);
const SA = 3600e3;

test('nearBottom: esik icinde en alt sayilir, uzaksa degil', () => {
  assert.equal(P.nearBottom(1000, 860, 100), true);   // 40 px kaldi
  assert.equal(P.nearBottom(1000, 400, 100), false);
  assert.equal(P.nearBottom(1000, 760, 100), false);  // 140 sinir (dahil degil)
  assert.equal(P.nearBottom(100, 0, 100), true);
});

test('rozetler: yalniz bekleyen/yeni sayisi', () => {
  const now = Date.parse('2026-11-14T12:00:00');
  const S = {
    events: [{ status: 'yeni' }, { status: 'dusunuldu' }, { status: 'yeni' }],
    actions: [{ status: 'onay_bekliyor' }, { status: 'golge' }, { status: 'golge', feedback: 'x' }, { status: 'yapildi' }],
    memories: [{ ts: now - 2 * SA }, { ts: now - 30 * SA }],
    agenda: [{ status: 'acik' }, { status: 'bitti' }],
  };
  const r = P.rozetler(S, now);
  assert.equal(r.akis, 2);
  assert.equal(r.eylem, 2);
  assert.equal(r.hafiza, 1);
  assert.equal(r.not, 1);
  assert.equal(JSON.stringify(P.rozetler({ events: [], actions: [{ status: 'yapildi' }], memories: [], agenda: [] }, now)), JSON.stringify({ akis: 0, eylem: 0, hafiza: 0, not: 0 }));
});

test('eylemInsan: sunucu cumlesi oncelikli, yoksa arac adindan insan cumlesi; ham ad sizmaz', () => {
  assert.equal(P.eylemInsan({ tool: 'unut', insan: 'Bir bilgiyi unuttu: kahve' }), 'Bir bilgiyi unuttu: kahve');
  const s = P.eylemInsan({ tool: 'kendime_not', args: { metin: 'yarin sunumu sor' } });
  assert.match(s, /Kendine not aldı/);
  assert.match(s, /yarin sunumu sor/);
  assert.doesNotMatch(P.eylemInsan({ tool: 'unut', args: { id: 5 } }), /unut\b.*id|id: 5/);
  assert.match(P.eylemInsan({ tool: 'bilinmeyen_arac', args: {} }), /Bir iş yaptı/);
});

test('eylemIc: ic alani oncelikli, yoksa bakim araclari', () => {
  assert.equal(P.eylemIc({ tool: 'komut_calistir', ic: true }), true);
  assert.equal(P.eylemIc({ tool: 'unut', ic: false }), false);
  assert.equal(P.eylemIc({ tool: 'unut' }), true);
  assert.equal(P.eylemIc({ tool: 'kendime_not' }), true);
  assert.equal(P.eylemIc({ tool: 'komut_calistir' }), false);
});

test('eylemTier: yalniz golge / onay anlamli; serbest gosterilmez', () => {
  assert.equal(P.eylemTier({ tier: 'sorarak', status: 'golge' }), 'gölgede');
  assert.equal(P.eylemTier({ tier: 'sorarak', status: 'onay_bekliyor' }), 'senin onayınla');
  assert.equal(P.eylemTier({ tier: 'sorarak', status: 'yapildi' }), 'senin onayınla');
  assert.equal(P.eylemTier({ tier: 'serbest', status: 'yapildi' }), '');
});

test('ozetSatiri: ozet varsa o; yoksa ilk cumle kisaltilir ve sen diline cevrilir; ham Sahibin gorunmez', () => {
  const a = P.ozetSatiri({ ozet: "13:00'te sana dünkü sunumu soracak", text: 'Sahibin dünkü sunumu hakkında hiçbir şey yazmadıysa saat 13:00te sor.' });
  assert.equal(a.ozet, "13:00'te sana dünkü sunumu soracak");
  assert.match(a.tam, /Senin dünkü/);
  const b = P.ozetSatiri({ text: 'Sahibin bugün hâlâ yazmadıysa nazikçe hatırlat. Sonra da dosyayı kontrol et.' });
  assert.doesNotMatch(b.ozet, /Sahibin/);
  assert.match(b.ozet, /^Senin bugün hâlâ yazmadıysa nazikçe hatırlat\.?$/);
  assert.equal(P.ozetSatiri({ text: 'x'.repeat(300) }).ozet.length <= 100, true);
  assert.equal(P.ozetSatiri({ text: '' }).ozet, '');
});

test('kanalEtiketi: bilinen kanallar, bilinmeyen bos', () => {
  assert.equal(P.kanalEtiketi('web'), 'Panel');
  assert.equal(P.kanalEtiketi('telegram'), 'Telegram');
  assert.equal(P.kanalEtiketi('whatsapp'), 'WhatsApp');
  assert.equal(P.kanalEtiketi('rapor'), '');
  assert.equal(P.kanalEtiketi(undefined), '');
});

test('susBitisMetni: saat ve Turkce ek; bitis yoksa bos', () => {
  const at = (h, m) => new Date(2026, 10, 14, h, m).getTime();
  assert.equal(P.susBitisMetni(at(13, 40)), "13:40'a kadar susuyor");
  assert.equal(P.susBitisMetni(at(13, 45)), "13:45'e kadar susuyor");
  assert.equal(P.susBitisMetni(at(8, 0)), "08:00'a kadar susuyor");
  assert.equal(P.susBitisMetni(at(9, 52)), "09:52'ye kadar susuyor");
  assert.equal(P.susBitisMetni(null), '');
});

test('susDakika: 1 saat = 60; sabah = yarin 08:00; suresiz = 0', () => {
  const now = new Date(2026, 10, 14, 22, 0).getTime();
  assert.equal(P.susDakika('saat', now), 60);
  assert.equal(P.susDakika('sabah', now), 10 * 60);
  const sabahOnce = new Date(2026, 10, 14, 6, 30).getTime();
  assert.equal(P.susDakika('sabah', sabahOnce), 90); // ayni gun 08:00
  assert.equal(P.susDakika('suresiz', now), 0);
});

test('zihinCipleri: 0 sayili cipler gizli', () => {
  const r = P.zihinCipleri({ ani: 4, olay: 0, konusma: 2 }, { ani: 'Anılar', olay: 'Olaylar', konusma: 'Konuşmalar', gundem: 'Gündem' });
  assert.equal(r.map((x) => x[0]).join(','), 'ani,konusma');
});

test('etiketSec: en cok 8, ayni metin iki kez etiketlenmez', () => {
  const nodes = Array.from({ length: 20 }, (_, i) => ({ n: { tur: 'ani', baslik: i < 3 ? 'iletişim' : `k${i}`, ts: i }, i }));
  const sec = P.etiketSec(nodes, (n) => n.baslik, 8);
  assert.equal(sec.length, 8);
  assert.equal(new Set(sec.map((x) => x.n.baslik)).size, 8);
});

test('kaynak sozlesmesi: index.html (#bugun, bugun.css/js, palet.js) ve app.js baglantilari', () => {
  const html = oku('index.html');
  assert.match(html, /<div id="bugun"><\/div>/);
  assert.ok(html.indexOf('id="bugun"') < html.indexOf('id="msgs"'));
  assert.match(html, /href="bugun\.css"/);
  assert.match(html, /src="bugun\.js"/);
  assert.match(html, /src="palet\.js"/);
  assert.ok(html.indexOf('src="app.js"') < html.indexOf('src="bugun.js"'));
  const app = oku('app.js');
  for (const s of ['Bugun?.render', 'Bugun?.kararKarti', 'Palet?.ac', 'Palet?.kur', '/api/durdur', '/api/hatirla', '/duzelt']) assert.ok(app.includes(s), s);
});

test('kenar cubugu: tasma yok (foot sabit, sohbet listesi kendi icinde kayar)', () => {
  const ses = oku('sessions.css');
  assert.doesNotMatch(ses, /#sidebar\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(ses, /#sessions\s*\{[^}]*min-height:\s*0|#sessions\s*\{[^}]*flex:\s*1 1/);
  assert.match(oku('app.css'), /\.foot\s*\{[^}]*flex:\s*none/);
});
