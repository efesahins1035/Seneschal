'use strict';
// Konusma kaydi: mikrofonu acar, sahibi susunca kendiliginden durur. Panel (public/app.js) ve pet (pet/pet.js) ortak kullanir.
// Ses diske yazilmaz; kayit bitince mikrofon hemen kapanir. Klasik script: window.Kayit
(function (root) {
  // Saf karar (test/kayit.test.js): kayit surerken her olcumde ne yapilacagi.
  // t: baslangictan beri ms; sonSes: son konusma duyulan an (ms, hic yoksa null)
  function karar(t, sonSes, { sessizMs = 1700, ilkBekleMs = 7000, enUzunMs = 30000 } = {}) {
    if (t >= enUzunMs) return 'bitir';
    if (sonSes == null) return t >= ilkBekleMs ? 'iptal' : 'devam';
    return t - sonSes >= sessizMs ? 'bitir' : 'devam';
  }

  // Ortam gurultusunun ustunde mi: esik tabanin birkac kati (en az 0.015)
  function esikOf(taban) { return Math.max(0.015, (taban || 0) * 3); }
  // Taban: ilk olcumlerin en sessiz beste biri, ustu 0.02. Tusa basip hemen konusulursa ortalama konusmayi
  // taban sanar ve esik konusmanin ustune cikardi (kayit "duymadim" diye iptal oluyordu).
  function tabanOf(olcumler) {
    if (!olcumler.length) return 0;
    const s = [...olcumler].sort((a, b) => a - b);
    return Math.min(0.02, s[Math.floor((s.length - 1) * 0.2)]);
  }

  function rms(buf) {
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  // Doner: { durdur(), sonuc: Promise<{ blob, mime, konustu, ms }> }. durdur() kaydi o anda bitirir (sonuc yine gelir).
  async function dinle({ onSeviye = null, ...secenek } = {}) {
    // Gurultu bastirma kapali: konusmayi da kirpiyordu (kelime sonlari, ozel adlar); Scribe gurultuyu kendisi kaldiriyor.
    // Yanki giderme acik kalir (hoparlorden gelen cevap kayda girmesin), tek kanal.
    const akis = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
    const kayit = new MediaRecorder(akis, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 96000 });
    const ctx = new AudioContext();
    // Kullanici hareketi olmadan (pet: genel kisayol) baglam askida baslayabilir; askidaysa olcum hep sifir olur
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const analiz = ctx.createAnalyser();
    analiz.fftSize = 1024;
    ctx.createMediaStreamSource(akis).connect(analiz);
    const ornek = new Float32Array(analiz.fftSize);
    const parcalar = [];
    const t0 = Date.now();
    let sonSes = null;
    let taban = null;
    const tabanlar = [];
    let bitti = false;
    let iptal = false;
    let zaman = null;

    const kapat = () => {
      clearInterval(zaman);
      for (const tr of akis.getTracks()) tr.stop();
      ctx.close().catch(() => {});
    };
    const sonuc = new Promise((resolve, reject) => {
      kayit.ondataavailable = (e) => { if (e.data?.size) parcalar.push(e.data); };
      kayit.onerror = (e) => { kapat(); reject(e.error || new Error('Kayıt durdu')); };
      kayit.onstop = () => {
        kapat();
        const tur = kayit.mimeType || mime || 'audio/webm';
        const ham = iptal ? null : new Blob(parcalar, { type: tur });
        const sonucVer = (blob, m) => resolve({ blob, mime: m, konustu: !iptal && sonSes != null, ms: Date.now() - t0 });
        // 16 kHz tek kanal WAV: yerel Whisper dogrudan okur (ElevenLabs de kabul eder). Cevrilemezse kayit oldugu gibi gider.
        if (!ham) return sonucVer(null, tur);
        wav16(ham).then((w) => sonucVer(w, 'audio/wav')).catch(() => sonucVer(ham, tur));
      };
    });
    const durdur = (neden = 'bitir') => {
      if (bitti) return;
      bitti = true;
      if (neden === 'iptal') iptal = true;
      try { kayit.stop(); } catch { kapat(); }
    };
    kayit.start(250);
    // requestAnimationFrame gizli pencerede durur: olcum zamanlayiciyla
    zaman = setInterval(() => {
      analiz.getFloatTimeDomainData(ornek);
      const r = rms(ornek);
      const t = Date.now() - t0;
      if (taban == null) {
        tabanlar.push(r);
        if (t >= 300) {
          taban = tabanOf(tabanlar);
          // Olcum sirasinda zaten konusuyorduysa o da sayilir
          if (tabanlar.some((x) => x > esikOf(taban))) sonSes = t;
        }
      } else if (r > esikOf(taban)) sonSes = t;
      onSeviye?.(r);
      const k = karar(t, sonSes, secenek);
      if (k !== 'devam') durdur(k);
    }, 50);
    return { durdur: () => durdur('bitir'), iptal: () => durdur('iptal'), sonuc };
  }

  // Kayit (webm/opus) -> 16 kHz, tek kanal, 16 bit PCM WAV
  async function wav16(blob) {
    const ctx = new AudioContext();
    let ses;
    try { ses = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { ctx.close().catch(() => {}); }
    const oran = 16000;
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(ses.duration * oran)), oran);
    const kaynak = off.createBufferSource();
    kaynak.buffer = ses;
    kaynak.connect(off.destination);
    kaynak.start();
    const o = (await off.startRendering()).getChannelData(0);
    const b = new DataView(new ArrayBuffer(44 + o.length * 2));
    const s = (i, t) => { for (let j = 0; j < t.length; j++) b.setUint8(i + j, t.charCodeAt(j)); };
    s(0, 'RIFF'); b.setUint32(4, 36 + o.length * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
    b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, oran, true);
    b.setUint32(28, oran * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, o.length * 2, true);
    for (let i = 0; i < o.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, o[i])) * 0x7fff, true);
    return new Blob([b.buffer], { type: 'audio/wav' });
  }

  // Blob -> base64 (data: oneki olmadan)
  function base64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  const destek = () => Boolean(root.navigator?.mediaDevices?.getUserMedia && root.MediaRecorder && (root.AudioContext));
  root.Kayit = { karar, esikOf, tabanOf, rms, dinle, base64, destek, wav16 };
})(typeof window !== 'undefined' ? window : globalThis);
