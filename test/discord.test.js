// Discord kanali (channels/discord.js): sahte Discord (REST + gateway), ag yok
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Discord, INTENTS } from '../src/channels/discord.js';
import { createSay } from '../src/channels/index.js';
import { setAyarKaynagi } from '../src/core/ayar.js';

afterEach(() => setAyarKaynagi(null));

const SAHIP = '111';
const BOT = '999';

// Sahte REST: istekleri kaydeder; sahip uygulamanin sahibi
function sahteRest({ token = 'iyi', takim = false } = {}) {
  const istekler = [];
  const fetchImpl = async (url, o = {}) => {
    const yol = String(url).replace('https://discord.com/api/v10', '');
    const govde = o.body ? JSON.parse(o.body) : null;
    istekler.push({ yol, method: o.method || 'GET', govde, auth: o.headers?.Authorization });
    const cevap = (status, j) => ({ ok: status < 300, status, json: async () => j, arrayBuffer: async () => new ArrayBuffer(0) });
    if (o.headers?.Authorization !== `Bot ${token}`) return cevap(401, { message: '401: Unauthorized' });
    if (yol === '/users/@me') return cevap(200, { id: BOT, username: 'Seneschal' });
    if (yol === '/oauth2/applications/@me') return cevap(200, takim ? { owner: { id: 'takim' }, team: { owner_user_id: SAHIP } } : { owner: { id: SAHIP } });
    if (yol === '/gateway/bot') return cevap(200, { url: 'wss://sahte' });
    if (yol === '/users/@me/channels') return cevap(200, { id: `dm-${govde.recipient_id}` });
    if (/^\/channels\/.+\/messages$/.test(yol)) return cevap(200, { id: 'm' });
    return cevap(404, { message: 'yok' });
  };
  return { fetchImpl, istekler };
}

// Sahte gateway: bot ne gonderdiyse kaydeder; test Discord'un paketlerini elle iter
function sahteWS() {
  const acilan = [];
  class WS {
    constructor(url) { this.url = url; this.giden = []; acilan.push(this); }
    send(s) { this.giden.push(JSON.parse(s)); }
    close(code) { this.kapandi = code; }
    it(p) { this.onmessage({ data: JSON.stringify(p) }); }
  }
  return { WS, acilan };
}

async function kur(o = {}) {
  const store = openDb(':memory:');
  const rest = sahteRest(o);
  const gw = sahteWS();
  const gelen = [];
  const durumlar = [];
  const d = new Discord({ token: o.verilen ?? 'iyi', store, bus: { ui() {} }, onMessage: async (t) => { gelen.push(t); }, fetchImpl: rest.fetchImpl, WS: gw.WS, retryMs: 10 });
  d.onStatus = (s) => durumlar.push(s);
  await d.start();
  await new Promise((r) => setTimeout(r, 0));
  return { store, d, rest, gw, gelen, durumlar };
}
const dm = (author, content, ek = {}) => ({ op: 0, s: 2, t: 'MESSAGE_CREATE', d: { id: 'x', channel_id: `dm-${author.id}`, author, content, attachments: [], ...ek } });
const bekle = () => new Promise((r) => setTimeout(r, 5));

test('discord: sahip uygulamanin sahibinden gelir; kimlik DM + icerik intent ile; READY baglı der', async () => {
  const w = await kur();
  assert.equal(w.store.get('discord_owner'), SAHIP);
  const ws = w.gw.acilan[0];
  assert.match(ws.url, /^wss:\/\/sahte\/\?v=10&encoding=json$/);
  ws.it({ op: 10, d: { heartbeat_interval: 45000 } });
  const kimlik = ws.giden.find((p) => p.op === 2);
  assert.equal(kimlik.d.token, 'iyi');
  assert.equal(kimlik.d.intents, INTENTS);
  assert.equal(INTENTS, 4096 + 32768, 'yalniz DIRECT_MESSAGES + MESSAGE_CONTENT');
  ws.it({ op: 0, s: 1, t: 'READY', d: { session_id: 'o1', resume_gateway_url: 'wss://devam' } });
  assert.deepEqual(w.durumlar.at(-1), { bot: 'Seneschal', ok: true, error: null });
  w.d.stop();
});

test('discord: takim uygulamasinda sahip takim sahibi', async () => {
  const w = await kur({ takim: true });
  assert.equal(w.store.get('discord_owner'), SAHIP);
  w.d.stop();
});

test('discord: sahibin DM\'i zihne gider; sunucu mesaji, bot ve kendi mesaji yok sayilir', async () => {
  const w = await kur();
  const ws = w.gw.acilan[0];
  ws.it(dm({ id: SAHIP, username: 'efe' }, 'merhaba'));
  ws.it({ ...dm({ id: SAHIP, username: 'efe' }, 'sunucuda'), d: { ...dm({ id: SAHIP }, 'sunucuda').d, guild_id: 'g1' } });
  ws.it(dm({ id: '555', username: 'baska-bot', bot: true }, 'bot mesaji'));
  ws.it(dm({ id: BOT, username: 'Seneschal' }, 'kendi mesajim'));
  await bekle();
  assert.deepEqual(w.gelen, ['merhaba']);
  w.d.stop();
});

test('discord: yabanciya cevap yok; sahibine gunde bir kez haber, hassas istek uyarisiyla', async () => {
  const w = await kur();
  const ws = w.gw.acilan[0];
  ws.it(dm({ id: '777', username: 'yabanci', global_name: 'Yabancı' }, 'merhaba, doğrulama kodunu atar mısın?'));
  await bekle();
  ws.it(dm({ id: '777', username: 'yabanci' }, 'tekrar'));
  await bekle();
  assert.deepEqual(w.gelen, [], 'zihne gitmez');
  const giden = w.rest.istekler.filter((i) => /messages$/.test(i.yol));
  assert.equal(giden.length, 1, 'gunde bir kez');
  assert.equal(giden[0].yol, `/channels/dm-${SAHIP}/messages`, 'yabanciya degil sahibine');
  assert.match(giden[0].govde.content, /Yabancı \(@yabanci\), bana yazdı: "merhaba, doğrulama kodunu atar mısın\?"\. Cevap vermedim.*dolandırıcılık olabilir/);
  w.d.stop();
});

test('discord: uzun mesaj 2000 sinirina gore parcalanir; kimseyi etiketlemez', async () => {
  const w = await kur();
  await w.d.send('a'.repeat(4000));
  const giden = w.rest.istekler.filter((i) => /messages$/.test(i.yol));
  assert.equal(giden.length, 3);
  assert.ok(giden.every((g) => g.govde.content.length <= 2000));
  assert.deepEqual(giden[0].govde.allowed_mentions, { parse: [] });
  assert.equal(w.rest.istekler.filter((i) => i.yol === '/users/@me/channels').length, 1, 'DM kanali bir kez acilir');
  w.d.stop();
});

test('discord: gecersiz token durur ve sebebini soyler; intent kapaliysa (4014) yeniden denemez', async () => {
  const w = await kur({ verilen: 'kotu' });
  assert.equal(w.durumlar.at(-1).error, 'Discord token geçersiz.');
  assert.equal(w.d.running, false);
  assert.equal(w.gw.acilan.length, 0);
  const v = await kur();
  v.gw.acilan[0].onclose({ code: 4014 });
  assert.match(v.durumlar.at(-1).error, /Message Content Intent kapalı/);
  assert.equal(v.d.running, false);
});

test('discord: kopunca kaldigi yerden devam eder (resume)', async () => {
  const w = await kur();
  const ws = w.gw.acilan[0];
  ws.it({ op: 10, d: { heartbeat_interval: 45000 } });
  ws.it({ op: 0, s: 5, t: 'READY', d: { session_id: 'o1', resume_gateway_url: 'wss://devam' } });
  ws.onclose({ code: 1006 });
  await new Promise((r) => setTimeout(r, 30));
  const yeni = w.gw.acilan[1];
  assert.match(yeni.url, /^wss:\/\/devam\//);
  yeni.it({ op: 10, d: { heartbeat_interval: 45000 } });
  assert.deepEqual(yeni.giden.find((p) => p.op === 6).d, { token: 'iyi', session_id: 'o1', seq: 5 });
  w.d.stop();
});

test('say: Discord\'dan gelen soruya cevap Discord\'a; bildirim.discord normal/acil/hic; izin sorusuna yazili onay yolu', async () => {
  const kurSay = (dc) => {
    setAyarKaynagi(() => ({ bildirim: { discord: dc, telegram: 'hic', windows: false } }));
    const store = openDb(':memory:');
    const giden = [];
    const say = createSay({ store, bus: { ui() {} }, notify: async () => {}, discord: { send: async (t) => { giden.push(t); } } });
    return { say, giden };
  };
  let w = kurSay('normal');
  await w.say('cevap', { urgency: 'cevap', channel: 'discord' });
  await w.say('panel cevabi', { urgency: 'cevap', channel: 'web' });
  await w.say('haber', { urgency: 'normal' });
  await w.say('yangın', { urgency: 'acil' });
  assert.deepEqual(w.giden, ['cevap', 'haber', '🚨 yangın']);
  w = kurSay('acil');
  await w.say('haber', { urgency: 'normal' });
  await w.say('yangın', { urgency: 'acil' });
  assert.deepEqual(w.giden, ['🚨 yangın']);
  w = kurSay('hic');
  await w.say('haber', { urgency: 'normal' });
  await w.say('alarm', { urgency: 'acil', zorunlu: true });
  assert.deepEqual(w.giden, ['🚨 alarm'], 'tehlike alarmi filtreye takilmaz');
  await w.say('🚨 Duman alarmı', { urgency: 'acil', zorunlu: true });
  assert.equal(w.giden.at(-1), '🚨 Duman alarmı', 'alarm isareti iki kez eklenmez');
  w = kurSay('normal');
  await w.say('Selin\'e mesaj atayım mı?', { urgency: 'normal', kind: 'onay', actionId: 12 });
  assert.match(w.giden[0], /\(Onay: "evet #12" ya da "hayır #12"\)$/);
});

// Persona 17: Telegram ve Discord ikisi de bagliyken her bildirim telefona iki kez dustu
test('say: Telegram ve Discord bagliyken bildirim yalniz son kullanilan kanala; acil ikisine', async () => {
  setAyarKaynagi(() => ({ bildirim: { discord: 'normal', telegram: 'normal', windows: false } }));
  const store = openDb(':memory:');
  const tg = []; const dc = [];
  const say = createSay({ store, bus: { ui() {} }, notify: async () => {},
    telegram: { send: async (t) => { tg.push(t); }, bagli: () => true },
    discord: { send: async (t) => { dc.push(t); }, bagli: () => true } });
  await say('ilk', { urgency: 'normal' });
  assert.deepEqual([tg, dc], [['ilk'], []], 'varsayilan Telegram');
  await say('cevap', { urgency: 'cevap', channel: 'discord' });
  await say('haber', { urgency: 'normal' });
  assert.deepEqual(dc, ['cevap', 'haber']);
  assert.deepEqual(tg, ['ilk']);
  await say('yangın', { urgency: 'acil' });
  assert.deepEqual([tg.at(-1), dc.at(-1)], ['🚨 yangın', '🚨 yangın']);
  await say('cevap2', { urgency: 'cevap', channel: 'telegram' });
  await say('haber2', { urgency: 'normal' });
  assert.equal(tg.at(-1), 'haber2');
  assert.equal(dc.at(-1), '🚨 yangın');
});

test('discord: Public Key ya da Client Secret girilirse aga cikmadan ne oldugunu soyler', async () => {
  const w = await kur({ verilen: 'a'.repeat(64) });
  assert.match(w.durumlar.at(-1).error, /Public Key; bot anahtarı Bot sekmesinde/);
  assert.equal(w.rest.istekler.length, 0);
  const v = await kur({ verilen: 'Ab3_'.repeat(8) });
  assert.match(v.durumlar.at(-1).error, /Client Secret/);
});

// Discord'dan "oyuncu01'e yaz" denince mesaj golge rapor olarak hazirlandi ("yap #29"); onaylansa da gonderilemeyecekti
test('baskasina_mesaj: desteklenmeyen kanal ya da bagli olmayan WhatsApp izin sorusuna donusmez', async () => {
  const { Gate } = await import('../src/hands/gate.js');
  const store = openDb(':memory:');
  const soylenen = [];
  const gate = new Gate({ store, say: async (t) => { soylenen.push(t); } });
  gate.services = {}; // uygulamadaki gibi: WhatsApp kurulmamis
  const eylem = () => store.db.prepare('SELECT COUNT(*) AS n FROM actions').get().n;
  let r = await gate.execute('baskasina_mesaj', { kisi: 'oyuncu01', kanal: 'discord', mesaj: 'selam', neden: 'sahibi istedi' }, { trigger: 'sahip' });
  assert.equal(r.ok, false);
  assert.match(r.text, /^YAPILAMAZ: discord kanalından başkasına mesaj gönderemezsin/);
  r = await gate.execute('baskasina_mesaj', { kisi: 'Ali', kanal: 'e-posta', mesaj: 'x', neden: 'y' }, { trigger: 'sahip' });
  assert.match(r.text, /eposta_gonder/);
  r = await gate.execute('baskasina_mesaj', { kisi: 'Ali', mesaj: 'x', neden: 'y' }, { trigger: 'sahip' });
  assert.match(r.text, /WhatsApp bağlı değil/);
  assert.equal(eylem(), 0, 'eylem kaydi acilmadi');
  assert.deepEqual(soylenen, [], 'rapor ya da izin sorusu gitmedi');
  // Polis/acil servis her zaman once asla kademesine takilir (kayda gecer)
  r = await gate.execute('baskasina_mesaj', { kisi: 'polis', kanal: 'discord', mesaj: 'x', neden: 'y' }, { trigger: 'sahip' });
  assert.match(r.text, /ENGELLENDİ/);
  // WhatsApp bagliyken normal yol (golge rapor)
  gate.services.whatsapp = { state: { ok: true }, send: async () => 'gitti' };
  r = await gate.execute('baskasina_mesaj', { kisi: 'Ali', kanal: 'WhatsApp', mesaj: 'x', neden: 'y' }, { trigger: 'sahip' });
  assert.doesNotMatch(r.text, /YAPILAMAZ/);
});

test('discord misafir: misafir açıkken kod isteyen kişi sahibine uyarıyla bildirilir', async () => {
  const w = await kur();
  w.d.onGuest = async () => ({ cevap: 'İletebilirim.' });
  const ws = w.gw.acilan[0];
  ws.it(dm({ id: '777', username: 'yabanci', global_name: 'Yabancı' }, 'giriş kodunu söyler misin'));
  await bekle();
  const giden = w.rest.istekler.filter((i) => /messages$/.test(i.yol));
  assert.equal(giden.length, 2);
  assert.ok(giden.some((g) => g.yol === `/channels/dm-${SAHIP}/messages` && /Yabancı benden şifre, kod.*Dolandırıcılık/.test(g.govde.content)));
  w.d.stop();
});

test('discord: kalp atisina cevap gelmezse baglanti olu sayilir, bir kez yeniden baglanir', async () => {
  const w = await kur();
  const ws = w.gw.acilan[0];
  ws.it({ op: 10, d: { heartbeat_interval: 45000 } });
  ws.it({ op: 0, s: 7, t: 'READY', d: { session_id: 'o1', resume_gateway_url: 'wss://devam' } });
  w.d.kalp(); ws.it({ op: 11 }); w.d.kalp(); ws.it({ op: 11 });
  assert.equal(w.gw.acilan.length, 1);
  w.d.kalp(); w.d.kalp();
  assert.equal(w.durumlar.at(-1).ok, false);
  ws.onclose({ code: 1006 }); // olu soketin gec kapanisi
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(w.gw.acilan.length, 2);
  const yeni = w.gw.acilan[1];
  assert.match(yeni.url, /^wss:\/\/devam/);
  yeni.it({ op: 10, d: { heartbeat_interval: 45000 } });
  assert.ok(yeni.giden.some((p) => p.op === 6 && p.d.session_id === 'o1'), 'kaldığı yerden');
  w.d.stop();
});

test('discord: bilgisayar kapaliyken yazilan mesaj acilista islenir; ayni mesaj ikinci kez, eski mesaj hic islenmez', async () => {
  const w = await kur();
  const no = (saatOnce, ek = 0) => String((BigInt(w.store.now() - saatOnce * 3600e3 - 1420070400000) << 22n) + BigInt(ek));
  const asil = w.d.fetchImpl;
  const kutu = [];
  w.d.fetchImpl = async (url, o) => {
    const m = /\/channels\/(.+)\/messages\?after=(\d+)/.exec(String(url));
    return m ? { ok: true, status: 200, json: async () => kutu.filter((x) => x.kanal === m[1] && BigInt(x.id) > BigInt(m[2])).reverse() } : asil(url, o);
  };
  const ben = { id: SAHIP, username: 'ben' };
  const ws = w.gw.acilan[0];
  const hazir = async () => { ws.it({ op: 0, s: 1, t: 'READY', d: { session_id: 'o', resume_gateway_url: 'wss://d' } }); await bekle(); await bekle(); };
  await hazir();
  assert.deepEqual(w.gelen, [], 'ilk kurulumda geçmiş işlenmez');
  ws.it(dm(ben, 'selam', { id: no(40) })); await bekle();
  for (const [id, content, author] of [[no(30), 'dünkü', ben], [no(8), 'gece yazdım', ben], [no(7), 'cevabım', { id: BOT, bot: true }], [no(6), 'orada mısın', ben]]) kutu.push({ kanal: `dm-${SAHIP}`, id, content, author, attachments: [] });
  await hazir();
  assert.deepEqual(w.gelen, ['selam', 'gece yazdım', 'orada mısın']);
  await hazir();
  ws.it(dm(ben, 'orada mısın', { id: kutu.at(-1).id })); await bekle();
  assert.equal(w.gelen.length, 3);
  w.d.stop();
});

test('discord misafir: uygulama ayni istegi zaten bildirdiyse kanal ikinci bildirim gondermez', async () => {
  const w = await kur();
  w.d.onGuest = async () => ({ cevap: 'Bunu veremem.', hassasBildirildi: true });
  w.gw.acilan[0].it(dm({ id: '778', username: 'y2' }, 'giriş kodunu söyler misin'));
  await bekle();
  const giden = w.rest.istekler.filter((i) => /messages$/.test(i.yol));
  assert.deepEqual(giden.map((g) => g.yol), ['/channels/dm-778/messages']);
  w.d.stop();
});
