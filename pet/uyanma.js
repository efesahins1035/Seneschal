// Sesli uyanma (docs/SES.md): gizli pencerede surekli, yalniz bu bilgisayarda calisan konusma tanima (Vosk).
// Cumle sahibinin adiyla basliyor gibiyse (AdEsle.aday) o cumlenin sesi Seneschal'a gider; orada iyi yaziyla
// dogrulanir (AdEsle.dogrula), adla baslamiyorsa atilir. Aday olmayan ses hicbir yere gitmez, kaydedilmez:
// yalniz son 15 sn bellekte doner, ustune yazilir.
const api = window.uyanmaApi;
const ORAN = 16000;
const HALKA = ORAN * 15;

let ayar = { ad: null, model: null };
let model = null;
let rec = null;
let akis = null;
let ctx = null;
let duraklat = true;
let calisiyor = false;
const halka = new Float32Array(HALKA);
let toplam = 0; // simdiye kadar gelen ornek
let cumleBas = 0; // su anki cumlenin basladigi ornek (onceki sonuctan beri)
let adayGosterildi = false;

function yaz(parca) {
  for (let i = 0; i < parca.length; i++) halka[(toplam + i) % HALKA] = parca[i];
  toplam += parca.length;
}
function kes(bas, son) {
  bas = Math.max(bas, son - HALKA, 0);
  const out = new Float32Array(son - bas);
  for (let i = 0; i < out.length; i++) out[i] = halka[(bas + i) % HALKA];
  return out;
}
// 16 bit PCM WAV
function wav(ornek) {
  const b = new DataView(new ArrayBuffer(44 + ornek.length * 2));
  const s = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); b.setUint32(4, 36 + ornek.length * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, ORAN, true);
  b.setUint32(28, ORAN * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, ornek.length * 2, true);
  for (let i = 0; i < ornek.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, ornek[i])) * 0x7fff, true);
  let ikili = '';
  const u = new Uint8Array(b.buffer);
  for (let i = 0; i < u.length; i += 0x8000) ikili += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(ikili);
}

function yeniTanima() {
  try { rec?.remove(); } catch { /* */ }
  rec = new model.KaldiRecognizer(ORAN);
  cumleBas = toplam;
  adayGosterildi = false;
  rec.on('partialresult', (m) => {
    const t = m.result?.partial || '';
    if (!adayGosterildi && t && AdEsle.aday(t, ayar.ad).aday) { adayGosterildi = true; api.aday(); }
  });
  rec.on('result', (m) => {
    const t = m.result?.text || '';
    const bas = cumleBas;
    cumleBas = toplam;
    const a = t ? AdEsle.aday(t, ayar.ad) : { aday: false };
    const gosterildi = adayGosterildi;
    adayGosterildi = false;
    if (!a.aday || duraklat) { if (gosterildi) api.vazgec(); return; }
    // Yalniz ad: buluta hicbir sey gitmez, pet dinlemeye gecer
    if (a.sadeceAd) { api.sadeceAd(); return; }
    // Cumlenin sesi (baslangicindan 0,3 sn once, en cok 15 sn)
    api.ses(wav(kes(bas - ORAN * 0.3, toplam)));
  });
}

async function baslat() {
  if (calisiyor || !ayar.ad || !ayar.model) return;
  calisiyor = true;
  try {
    api.durum({ yukleniyor: true });
    model ||= await Vosk.createModel(ayar.model, -1);
    akis = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    ctx = new AudioContext({ sampleRate: ORAN });
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const kaynak = ctx.createMediaStreamSource(akis);
    const isleyici = ctx.createScriptProcessor(4096, 1, 1);
    isleyici.onaudioprocess = (e) => {
      if (duraklat) return;
      const parca = new Float32Array(e.inputBuffer.getChannelData(0));
      yaz(parca);
      try { rec.acceptWaveformFloat(parca, ORAN); } catch { /* model hazir degil */ }
    };
    kaynak.connect(isleyici);
    isleyici.connect(ctx.destination);
    yeniTanima();
    api.durum({ acik: true });
  } catch (e) {
    calisiyor = false;
    durdur();
    api.durum({ acik: false, hata: e?.name === 'NotAllowedError' ? 'Mikrofon izni yok' : (e?.message || 'Uyanma başlatılamadı') });
  }
}

function durdur() {
  for (const t of akis?.getTracks() || []) t.stop();
  akis = null;
  ctx?.close().catch(() => {});
  ctx = null;
  calisiyor = false;
}

api.onAyar((p) => {
  const degisti = p.ad !== ayar.ad || p.model !== ayar.model;
  ayar = p;
  if (degisti && calisiyor) { durdur(); }
  baslat();
});
// Duraklatma (Seneschal konusurken, sahibi bas-konus ile konusurken, "sus"ta, sunum/toplantida):
// ses tanimaya gitmez; donunce yarim kalan cumle unutulur
api.onDuraklat((on) => {
  const once = duraklat;
  duraklat = Boolean(on);
  if (once && !duraklat && model && calisiyor) yeniTanima();
});
