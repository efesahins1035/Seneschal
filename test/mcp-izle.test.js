// MCP izleme duyusu ve baglanti katalogu altyapisi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { izlemeleriCoz, ogeleriCikar, McpIzleme } from '../src/senses/mcp-izle.js';
import { kartDogrula, katalogOku, kurulumYamasi, kaldirmaYamasi, kuruluMu, logoYolu } from '../src/hands/mcp-katalog.js';
import { anahtarlariCoz } from '../src/hands/mcp-anahtar.js';

test('izleme satirlari: sunucu.arac ve istege bagli JSON arguman; bozuk satir atlanir', () => {
  const l = izlemeleriCoz(['sohbet.okunmamislar', 'sohbet.kanal_oku {"kanal":"genel"}', 'bozuk satir', 'x.y {bozuk', '# yorum', 'sohbet.okunmamislar']);
  assert.deepEqual(l.map((x) => [x.sunucu, x.arac, x.args]), [['sohbet', 'okunmamislar', {}], ['sohbet', 'kanal_oku', { kanal: 'genel' }]]);
});

test('ogeler: JSON dizi, tek diziyi tasiyan nesne ve duz metin', () => {
  const dizi = ogeleriCikar({ content: [{ type: 'text', text: JSON.stringify([{ id: 'a1', from: 'Ornek Kisi', text: 'Toplantı 15:00' }, { id: 'a2', text: 'Rapor hazır' }]) }] });
  assert.deepEqual(dizi.map((o) => o.anahtar), ['id:a1', 'id:a2']);
  assert.equal(dizi[0].metin, 'Ornek Kisi: Toplantı 15:00');
  const yapili = ogeleriCikar({ structuredContent: { messages: [{ ts: '1', text: 'merhaba' }] } });
  assert.deepEqual(yapili.map((o) => [o.anahtar, o.metin]), [['ts:1', 'merhaba']]);
  const duz = ogeleriCikar({ content: [{ type: 'text', text: 'birinci satır\nikinci satır' }] });
  assert.equal(duz.length, 2);
  assert.deepEqual(ogeleriCikar({ content: [] }), []);
});

function sahteSunucu({ saltOkunur = true, sonuclar }) {
  let i = 0;
  const cagri = [];
  return {
    cagri,
    durum: { ok: true },
    arac: (ad) => (ad === 'okunmamislar' ? { name: ad } : null),
    saltOkunur: () => saltOkunur,
    async cagirHam(ad, args) { cagri.push([ad, args]); return { content: [{ type: 'text', text: JSON.stringify(sonuclar[Math.min(i++, sonuclar.length - 1)]) }] }; },
  };
}
function kur(sunucu, { muted = false } = {}) {
  const kv = new Map();
  const store = { get: (k, d) => (kv.has(k) ? kv.get(k) : d), set: (k, v) => kv.set(k, v) };
  const olaylar = [];
  const bus = { publish: (e) => olaylar.push(e) };
  const iz = new McpIzleme({ bus, store, mcp: { sunucu: (ad) => (ad === 'sohbet' ? sunucu : null) }, liste: () => ['sohbet.okunmamislar'], susuk: () => muted });
  return { iz, olaylar };
}

test('izleme: ilk tur taban cizgisidir; sonra yalniz yeni ogeler olay olur', async () => {
  const s = sahteSunucu({ sonuclar: [[{ id: 1, text: 'eski' }], [{ id: 1, text: 'eski' }, { id: 2, text: 'yeni mesaj' }], [{ id: 1, text: 'eski' }, { id: 2, text: 'yeni mesaj' }]] });
  const { iz, olaylar } = kur(s);
  assert.equal(await iz.tur(), 0);
  assert.equal(olaylar.length, 0, 'eskiler sel gibi akmaz');
  assert.equal(await iz.tur(), 1);
  assert.equal(olaylar.length, 1);
  assert.equal(olaylar[0].source, 'mcp');
  assert.match(olaylar[0].text, /sohbet \(okunmamislar\): yeni mesaj/);
  assert.equal(await iz.tur(), 0, 'aynı öğe ikinci kez gelmez');
});

test('izleme: hep listede duran eski oge, araya yuzlerce yeni oge girse de yeniden haber olmaz', async () => {
  const sabit = { id: 'sabit', text: 'sabitlenmis' };
  const turlar = [[sabit]];
  for (let t = 0; t < 8; t++) turlar.push([sabit, ...Array.from({ length: 100 }, (_, i) => ({ id: `${t}-${i}`, text: 'x' }))]);
  const { iz, olaylar } = kur(sahteSunucu({ sonuclar: turlar }));
  for (const _ of turlar) await iz.tur();
  assert.equal(olaylar.filter((o) => /sabitlenmis/.test(o.text)).length, 0);
});

test('izleme: salt okunur olmayan arac cagrilmaz; sus acikken izleme durur', async () => {
  const yazan = sahteSunucu({ saltOkunur: false, sonuclar: [[]] });
  const k1 = kur(yazan);
  await k1.iz.tur();
  assert.equal(yazan.cagri.length, 0);
  assert.match(k1.iz.durumu()[0].hata, /salt okunur değil/);
  const s = sahteSunucu({ sonuclar: [[]] });
  const k2 = kur(s, { muted: true });
  await k2.iz.tur();
  assert.equal(s.cagri.length, 0);
});

const KART = { id: 'sohbet', ad: 'Örnek Sohbet', sunucu: 'npx -y ornek-sohbet-mcp', anahtarlar: [{ degisken: 'SOHBET_TOKEN', etiket: 'Bot anahtarı' }], izle: ['okunmamislar'], logo: 'sohbet.svg' };

test('katalog: kart dogrulanir; zincirli komut, gomulu anahtar ve klasor disi logo reddedilir', () => {
  assert.equal(kartDogrula(KART).id, 'sohbet');
  assert.throws(() => kartDogrula({ ...KART, sunucu: 'npx a & del x' }), /zincirleme/);
  assert.throws(() => kartDogrula({ ...KART, sunucu: 'npx a --token=abc' }), /anahtar/);
  assert.throws(() => kartDogrula({ ...KART, logo: '../gizli.png' }), /Logo/);
  assert.throws(() => kartDogrula({ ...KART, anahtarlar: [{ degisken: 'BOŞLUK VAR' }] }), /değişken/);
});

test('katalog: kurulum uc listeye satir ekler, eksik anahtari reddeder; kaldirma geri alir', () => {
  const kart = kartDogrula(KART);
  const ayar = { sunucular: ['dosyalar: npx -y ornek-dosya'], anahtarlar: 'dosyalar.YOL=C:\\x', izle: [] };
  assert.throws(() => kurulumYamasi(kart, {}, ayar), /Eksik: Bot anahtarı/);
  const y = kurulumYamasi(kart, { SOHBET_TOKEN: 'deneme-degeri;x' }, ayar).mcp;
  assert.deepEqual(y.sunucular, ['dosyalar: npx -y ornek-dosya', 'sohbet: npx -y ornek-sohbet-mcp']);
  assert.deepEqual(y.izle, ['sohbet.okunmamislar']);
  assert.deepEqual(anahtarlariCoz(y.anahtarlar), { dosyalar: { YOL: 'C:\\x' }, sohbet: { SOHBET_TOKEN: 'deneme-degeri;x' } });
  assert.ok(kuruluMu(kart, y));
  const k = kaldirmaYamasi(kart, y).mcp;
  assert.deepEqual(k.sunucular, ['dosyalar: npx -y ornek-dosya']);
  assert.deepEqual(k.izle, []);
  assert.deepEqual(anahtarlariCoz(k.anahtarlar), { dosyalar: { YOL: 'C:\\x' } });
  assert.throws(() => kurulumYamasi(kart, { SOHBET_TOKEN: 'x' }, y), /zaten var/);
});

test('katalog: veri klasorundeki kartlar okunur, bozuk dosya hataya duser; logo klasor icinde kalir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-katalog-'));
  assert.deepEqual(katalogOku(dir), { kartlar: [], hatalar: [] }, 'klasör yoksa boş, yerleşik kart yok');
  fs.mkdirSync(path.join(dir, 'baglantilar'));
  fs.writeFileSync(path.join(dir, 'baglantilar', 'a.json'), JSON.stringify([KART]));
  fs.writeFileSync(path.join(dir, 'baglantilar', 'b.json'), '{bozuk');
  fs.writeFileSync(path.join(dir, 'baglantilar', 'sohbet.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  const { kartlar, hatalar } = katalogOku(dir);
  assert.equal(kartlar.length, 1);
  assert.equal(hatalar.length, 1);
  assert.equal(logoYolu(dir, kartlar[0]), path.join(dir, 'baglantilar', 'sohbet.svg'));
  assert.equal(logoYolu(dir, { logo: '..\\a.png' }), null);
  assert.equal(logoYolu(dir, { logo: 'yok.png' }), null);
});
