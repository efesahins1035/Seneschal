// Seneschal peti: masaustunde seffaf, her zaman ustte, suruklenebilir kucuk bir pencere.
// Seneschal'in canli akisina (/api/stream) baglanir; ne yaptigini ve dusundugunu balonla gosterir.
// Seneschal calismiyorsa arka planda baslatir. Ctrl+Alt+S ile aninda gizlenir/gorunur.
const { app, BrowserWindow, ipcMain, screen, Menu, Tray, globalShortcut, nativeImage, shell, desktopCapturer, Notification } = require('electron');
const path = require('node:path');
const { ortuyor, kenarYeri } = require('./kenar.js');
const PetDil = require('./dil.js');
const T = PetDil.cevir;
const fs = require('node:fs');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');

// Kurulu uygulama (Seneschal-Setup.exe): sunucu kodu resources/seneschal altinda, veri %LOCALAPPDATA%Seneschaldata
// (Kur.cmd ile kurulanla ayni yer: gecerken veri kaybolmaz). Gelistirmede depo kokunden calisir.
const PAKET = app.isPackaged;
const ROOT = PAKET ? path.join(process.resourcesPath, 'seneschal') : path.join(__dirname, '..');
const PAKET_VERI = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Seneschal', 'data');
// Kurucunun .env'e yazdigi PORT (ve digerleri); ortamda tanimliysa ezilmez (src/core/ortam.js ile ayni kural)
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* .env yok */ }
const PORT = Number(process.env.PORT || 7900);
const BASE = `http://127.0.0.1:${PORT}`;
// Ic sesin tamami okunabilsin diye pencere uzun: saydam kisim tiklamayi alttaki pencereye gecirir
// Pet ekrana oranli: taban boyut ~1080p ekran icin; buyuk ekranda pencere ve icerik birlikte buyur (Efe, 2026-12-11)
const TABAN_W = 300;
const TABAN_H = 420;
const BOYUT = { kucuk: 0.8, orta: 1, buyuk: 1.3 };
let W = TABAN_W;
let H = TABAN_H;
let oran = 1;
function oranHesapla() {
  const h = screen.getPrimaryDisplay().workAreaSize.height;
  oran = Math.min(3, Math.max(0.8, Math.round((h / 1040) * (BOYUT[cfg.boyut] || 1) * 20) / 20));
  W = Math.round(TABAN_W * oran);
  H = Math.round(TABAN_H * oran);
}
const HOTKEY = 'Control+Alt+S';
const KONUS = 'Control+Alt+Space'; // bas-konus: pet dinler, susunca durur

// Tek kopya: ikinci kez acilirsa (or. Seneschal.cmd --panel ile) mevcut kopya paneli one getirir
// Ayri profil (prova/deneme): tek kopya kilidi ve pet.json bu klasore gecer; gercek pet ile karismaz
if (process.env.SENESCHAL_PET_PROFIL) app.setPath('userData', process.env.SENESCHAL_PET_PROFIL);
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_e, argv) => { if (argv.includes('--panel')) openPanel(); else if (alive() && !win.isVisible()) toggle(); });

let win = null;
let tray = null;
let cfgFile = null;
// paylasimGizli: pet ve panel ekran paylasiminda, kayitta ve ekran goruntusunde gorunmez (setContentProtection)
let cfg = { x: null, y: null, wander: true, detailed: false, paylasimGizli: true };
const live = { thinking: false, sus: false, sleepy: false, connected: false };

function loadCfg() {
  cfgFile = path.join(app.getPath('userData'), 'pet.json');
  try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')) }; } catch { /* ilk acilis */ }
  oranHesapla();
  // Pencere boyutu degistiyse kayitli konumu uyarla: pet (pencerenin alt ortasi) ayni yerde kalsin
  if (cfg.x != null && (cfg.w !== W || cfg.h !== H)) {
    cfg.x -= (W - (cfg.w || 260)) / 2;
    cfg.y -= H - (cfg.h || 220);
  }
  cfg.w = W;
  cfg.h = H;
}
function saveCfg() {
  if (!alive()) return;
  const [x, y] = kenarda ? [kenarda.x, kenarda.y] : win.getPosition(); // kenara cekildiyse asil yeri kalir
  cfg.x = x; cfg.y = y;
  try { fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2)); } catch { /* onemsiz */ }
}

// Pencere yasiyor mu: kapanirken (tepsiden 'Peti kapat') win degiskeni yok edilmis pencereyi gosterebilir;
// zamanlayicilar ve olaylar ona dokunursa "Object has been destroyed" hatasi cikar
const alive = () => Boolean(win && !win.isDestroyed());
let quitting = false;
const send = (p) => alive() && win.webContents.send('event', p);

// ---------- ekrani gormek ----------
// Seneschal sahibi "ekranima bak" deyince istek gonderir; pet imlecin oldugu ekrani Electron'un kendi ekran
// yakalama ozelligiyle (desktopCapturer) alir ve sadece yerel Seneschal'a yollar. Diske yazilmaz.
const post = (p, body) => fetch(`${BASE}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify(body) }).catch(() => {});
async function captureScreen(id) {
  try {
    const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const w = Math.round(d.size.width * d.scaleFactor);
    const h = Math.round(d.size.height * d.scaleFactor);
    const k = Math.min(1, 1600 / w);
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(w * k), height: Math.round(h * k) } });
    const src = sources.find((x) => x.display_id === String(d.id)) || sources[0];
    if (!src || src.thumbnail.isEmpty()) throw new Error('ekran kaynağı yok');
    await post('/api/ekran', { id, mime: 'image/jpeg', data: src.thumbnail.toJPEG(80).toString('base64') });
    send({ type: 'peek', text: 'Ekranına baktım.' });
  } catch (e) { await post('/api/ekran', { id, error: e.message }); }
}

// ---------- panel: Seneschal'in arayuzu kendi penceresinde (adresle ugrasmadan) ----------
// Tek pencere; boyutu ve yeri hatirlanir. Seneschal henuz acilmadiysa baslatip yuklenene kadar tekrar dener.
// Seneschal disindaki baglantilar normal tarayicida acilir.
let panel = null;
let panelOdakta = false;
// Imlec Seneschal penceresinin ustundeyken petin sistem geneli fare kancasi (forward) kapali. Aciksa panelde metin
// secip birakinca odak kayiyor, acilir listeler (dil secimi gibi) fare birakilinca kapaniyordu. Odak olayi yetmedi:
// acilir listenin secenekleri ayri bir pencerede acilip paneli "odak disi" yapiyor. Imlec panelden cikinca geri acilir.
setInterval(() => {
  let ustunde = false;
  try {
    if (panel && !panel.isDestroyed() && panel.isVisible() && !panel.isMinimized()) {
      const c = screen.getCursorScreenPoint();
      const b = panel.getBounds();
      ustunde = c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height;
    }
  } catch { /* ekran olculemedi */ }
  if (ustunde !== panelOdakta) { panelOdakta = ustunde; petFare(); }
}, 150).unref?.();
// Petin fare durumu: gizliyken ya da panel ondeyken iletim (forward) kapali
function petFare(etkilesim = false) {
  if (!alive()) return;
  if (!win.isVisible() || panelOdakta) win.setIgnoreMouseEvents(true);
  else win.setIgnoreMouseEvents(!etkilesim, { forward: true });
}
const isLocal = (u) => { try { return new URL(u).origin === new URL(BASE).origin; } catch { return false; } };
// Sahibine ozel sayfa: tam ekran, cercevesiz pencere (sayfa kendi kapatir: window.close)
const ozelPencereler = new Map();
function ozelAc(ad) {
  const var_ = ozelPencereler.get(ad);
  if (var_ && !var_.isDestroyed()) { var_.show(); var_.focus(); return; }
  const w = new BrowserWindow({
    fullscreen: true, frame: false, backgroundColor: '#02060c', title: ad, icon: appIcon(), autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  w.setContentProtection(cfg.paylasimGizli !== false);
  w.once('ready-to-show', () => w.show());
  w.webContents.setWindowOpenHandler(({ url }) => { if (!isLocal(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e, url) => { if (!isLocal(url)) { e.preventDefault(); shell.openExternal(url); } });
  w.on('closed', () => ozelPencereler.delete(ad));
  ozelPencereler.set(ad, w);
  w.loadURL(`${BASE}/${encodeURIComponent(ad)}`).catch(() => {});
}

function openPanel() {
  if (panel && !panel.isDestroyed()) {
    if (panel.isMinimized()) panel.restore();
    panel.show();
    panel.focus();
    return;
  }
  const b = cfg.panel || {};
  panel = new BrowserWindow({
    width: b.w || 1200, height: b.h || 800, x: b.x ?? undefined, y: b.y ?? undefined, minWidth: 420, minHeight: 520,
    title: 'Seneschal', icon: appIcon(), backgroundColor: '#0d0612', autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  panel.setContentProtection(cfg.paylasimGizli !== false);
  if (b.max) panel.maximize();
  panel.once('ready-to-show', () => panel.show());
  panel.webContents.setWindowOpenHandler(({ url }) => { if (!isLocal(url)) shell.openExternal(url); return { action: 'deny' }; });
  panel.webContents.on('will-navigate', (e, url) => { if (!isLocal(url)) { e.preventDefault(); shell.openExternal(url); } });
  // Sag tik menusu: Electron varsayilan olarak hic gostermez; kes/kopyala/yapistir ve baglanti kopyalama
  panel.webContents.on('context-menu', (_e, p) => {
    const f = p.editFlags || {};
    const items = [];
    if (p.linkURL) items.push({ label: T('Bağlantıyı kopyala'), click: () => require('electron').clipboard.writeText(p.linkURL) }, { type: 'separator' });
    if (p.isEditable) items.push({ label: T('Kes'), role: 'cut', enabled: f.canCut }, { label: T('Kopyala'), role: 'copy', enabled: f.canCopy }, { label: T('Yapıştır'), role: 'paste', enabled: f.canPaste }, { type: 'separator' }, { label: T('Tümünü seç'), role: 'selectAll' });
    else if (p.selectionText) items.push({ label: T('Kopyala'), role: 'copy' });
    if (!items.length) items.push({ label: T('Yenile'), click: () => panel.webContents.reload() });
    Menu.buildFromTemplate(items).popup({ window: panel });
  });
  panel.webContents.on('did-fail-load', (_e, code) => {
    if (code === -3) return; // iptal edilen yukleme
    startCore();
    setTimeout(() => { if (panel && !panel.isDestroyed()) panel.loadURL(BASE).catch(() => {}); }, 1500);
  });
  panel.on('close', () => {
    const max = panel.isMaximized();
    const [x, y] = panel.getPosition();
    const [w, h] = panel.getSize();
    cfg.panel = max ? { ...(cfg.panel || {}), max: true } : { x, y, w, h, max: false };
    saveCfg();
  });
  panel.on('closed', () => { panel = null; panelOdakta = false; petFare(); });

  panel.loadURL(BASE).catch(() => {});
}

// setPosition, Windows'ta %100 olmayan olceklemede her cagrida boyutu yuvarlama yuzunden kaydirir;
// yururken saniyede 25 kez cagrilinca pencere dakikalar icinde ekrandan tasacak kadar buyuyordu.
// Konumla birlikte boyut da her seferinde sabitlenir.
function moveTo(x, y) {
  if (win && !win.isDestroyed()) win.setBounds({ x: Math.round(x), y: Math.round(y), width: W, height: H });
}
// Boyut degisince pet (pencerenin alt ortasi) yerinde kalir
function boyutAyarla(b) {
  if (!alive()) return;
  cfg.boyut = b;
  const [x, y] = win.getPosition();
  const ow = W; const oh = H;
  oranHesapla();
  cfg.w = W; cfg.h = H;
  win.setMinimumSize(W, H); win.setMaximumSize(W, H);
  moveTo(x - (W - ow) / 2, y - (H - oh));
  win.webContents.setZoomFactor(oran);
  saveCfg(); buildTray();
}
const workArea = () => screen.getDisplayMatching(win.getBounds()).workArea;

function corner() {
  const wa = screen.getPrimaryDisplay().workArea;
  return [wa.x + wa.width - W - 24, wa.y + wa.height - H];
}

function createWindow() {
  // Kayitli konum artik bir ekranda degilse (ekran sokuldu) kose
  let [x, y] = [cfg.x, cfg.y];
  const visible = x != null && screen.getAllDisplays().some((d) => x >= d.bounds.x - W / 2 && x < d.bounds.x + d.bounds.width - W / 2 && y >= d.bounds.y && y < d.bounds.y + d.bounds.height);
  if (!visible) [x, y] = corner();

  win = new BrowserWindow({
    width: W, height: H, x, y, minWidth: W, maxWidth: W, minHeight: H, maxHeight: H,
    transparent: true, frame: false, resizable: false, movable: true,
    skipTaskbar: true, alwaysOnTop: true, icon: appIcon(), hasShadow: false, focusable: false, show: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // 'floating' kenarliksiz tam ekran uygulamalarin (oyun, Football Manager) altinda kaliyordu (Efe, 2026-12-11)
  win.setAlwaysOnTop(true, 'screen-saver');
  // Gorunmezlik: ekran paylasimi/kayit/ekran goruntusu peti yakalamaz (Windows: WDA_EXCLUDEFROMCAPTURE)
  win.setContentProtection(cfg.paylasimGizli !== false);
  win.setIgnoreMouseEvents(true, { forward: true });
  // Gizliyken fare iletimi (Windows'ta sistem geneli fare kancasi) kapali: acik kalinca Seneschal penceresindeki
  // metin kutulari tiklamayla odak tutmuyordu (fare basili tutulmadikca yazilamiyordu). Gorununce geri acilir.
  win.on('hide', () => petFare());
  win.on('show', () => { petFare(); if (alive()) win.moveTop(); });
  win.on('closed', () => { win = null; });
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(oran));
  win.loadFile(path.join(__dirname, 'pet.html'));
  // Saydam pencerede ready-to-show bazen gelmiyor: pet acilista gorunmez kalmasin
  setTimeout(() => { if (alive() && !win.isVisible() && !gizlendi) win.showInactive(); }, 4000);
  win.once('ready-to-show', () => {
    win.showInactive();
    send({ type: 'settings', detailed: cfg.detailed, dil: PetDil.dil });
    send({ type: 'conn', ok: live.connected });
    setTimeout(() => send({ type: 'peek', text: 'Buradayım.' }), 600);
  });
}

// ---------- surukleme ve tiklanabilirlik ----------
let drag = null;
let pauseUntil = Date.now() + 8000;
ipcMain.on('interactive', (_e, on) => petFare(on));
ipcMain.on('drag', (_e, phase, sx, sy) => {
  if (!alive()) return;
  if (phase === 'start') {
    const [x, y] = win.getPosition();
    drag = { dx: sx - x, dy: sy - y };
    stopWalk();
  } else if (phase === 'move' && drag) {
    moveTo(sx - drag.dx, sy - drag.dy);
  } else if (phase === 'end') {
    drag = null;
    kenarda = null; elleBirakildi = Date.now(); // sahibin biraktigi yer gecerli
    pauseUntil = Date.now() + 30000; // birakildigi yerde biraz dursun
    saveCfg();
  }
});

// ---------- dolasma: bulundugu satirda yavasca yurur, arada durur ----------
let walk = null; // { to, dir }
function stopWalk() { if (walk) { walk = null; send({ type: 'walk', on: false }); } }
const walkTimer = setInterval(() => {
  if (quitting || !alive() || !win.isVisible()) return;
  const busy = drag || kenarda || live.thinking || live.sleepy || !live.connected || !cfg.wander;
  if (busy) return stopWalk();
  const now = Date.now();
  if (!walk) {
    if (now < pauseUntil) return;
    const wa = workArea();
    const [x] = win.getPosition();
    const span = Math.min(260, wa.width / 3);
    const to = Math.round(Math.max(wa.x, Math.min(wa.x + wa.width - W, x + (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * span))));
    if (Math.abs(to - x) < 20) { pauseUntil = now + 5000; return; }
    walk = { to, dir: Math.sign(to - x) };
    send({ type: 'walk', on: true, dir: walk.dir });
    return;
  }
  const [x, y] = win.getPosition();
  const nx = x + walk.dir * 1.5;
  if ((walk.dir > 0 && nx >= walk.to) || (walk.dir < 0 && nx <= walk.to)) {
    moveTo(walk.to, y);
    stopWalk();
    pauseUntil = now + 8000 + Math.random() * 20000;
    saveCfg();
  } else moveTo(nx, y);
}, 40);

// ---------- panel buyuyunce pet kenara cekilir (Efe, 2026-12-14) ----------
// Panel petin ustune gelirse (buyutuldu, tasindi) pet panelin yanindaki bosluga gecer; yer yoksa (tam ekran)
// panel onde kaldikca saklanir. Panel kuculunce, kapaninca, arkaya gecince ya da simge durumuna inince eski yerine doner.
// Sahibin gizlemesine ve sunum gizlemesine dokunmaz; elle birakildiktan sonraki dakikada karismaz.
let kenarda = null; // { x, y, gizli }
let elleBirakildi = 0;
let panelOdakZamani = 0;
function panelKenar() {
  if (quitting || !alive() || drag || gizlendi || otoGizli || gecici || Date.now() - elleBirakildi < 60000) return;
  // Panel yalniz ondeyken sayilir (arkada kalan tam ekran panel peti saklatmaz); acilir liste gibi kisa odak
  // kayiplarinda pet gidip gelmesin diye odak 2 sn daha surmus sayilir
  const acik = panel && !panel.isDestroyed() && panel.isVisible() && !panel.isMinimized();
  if (acik && panel.isFocused()) panelOdakZamani = Date.now();
  const pb = acik && Date.now() - panelOdakZamani < 2000 ? panel.getBounds() : null;
  const [x, y] = kenarda ? [kenarda.x, kenarda.y] : win.getPosition();
  if (!ortuyor({ x, y, width: W, height: H }, pb)) {
    if (kenarda) { const k = kenarda; kenarda = null; moveTo(k.x, k.y); if (k.gizli) win.showInactive(); }
    return;
  }
  if (kenarda) return;
  stopWalk();
  kenarda = { x, y, gizli: false };
  const yeni = kenarYeri({ x, y, width: W, height: H }, pb, workArea());
  if (yeni) moveTo(yeni.x, yeni.y);
  else { kenarda.gizli = true; win.hide(); }
}
setInterval(panelKenar, 500).unref?.();

// ---------- gece ve "sus": uyur ----------
function updateSleepy() {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Istanbul' }));
  const on = live.sus || h < 7;
  if (on !== live.sleepy) { live.sleepy = on; send({ type: 'sleepy', on }); }
}
const sleepyTimer = setInterval(updateSleepy, 60e3);

// ---------- Seneschal'a baglanti ----------
// ---------- uygulama ici guncelleme (yalniz kurulu uygulamada; bkz. src/core/guncelleme.js) ----------
// Pet yeni surumu arka planda indirir ve durumunu sunucuya bildirir. Sahibi "simdi kur" deyince sunucu
// 'guncelleme-kur' yollar ve duzgun kapanir; pet kapanmasini bekler, kurucuyu sessiz calistirir, uygulama yeniden acilir.
let guncelleyici = null;
let guncelleniyor = false;
let guncellemeZaman = null;
let bildirilenSurum = null;
const bildirGuncelleme = (b) => fetch(`${BASE}/api/guncelleme/pet`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify(b), signal: AbortSignal.timeout(5000) }).catch(() => {});
function guncellemeHazirla() {
  if (!PAKET || guncelleyici) return;
  try { guncelleyici = require('electron-updater').autoUpdater; } catch { return; }
  guncelleyici.autoDownload = true;
  // Kendiliginden kurulmaz: sunucu ayri bir surec, once onun kapanmasi gerekir
  guncelleyici.autoInstallOnAppQuit = false;
  guncelleyici.logger = null;
  guncelleyici.on('update-not-available', () => bildirGuncelleme({ durum: 'yok' }));
  guncelleyici.on('download-progress', (p) => bildirGuncelleme({ durum: 'indiriliyor', yuzde: p.percent }));
  guncelleyici.on('update-downloaded', (i) => {
    bildirGuncelleme({ durum: 'hazir', surum: i.version });
    // Kendiliginden kurulmaz; sahibi panelin ustundeki "Kur" ile onaylar. Panel kapaliysa haberi bu bildirimden alir (surum basina bir kez)
    if (bildirilenSurum === i.version || !Notification.isSupported()) return;
    bildirilenSurum = i.version;
    const n = new Notification({ title: 'Seneschal', body: `${T('Yeni sürüm hazır')} (${i.version}). ${T('Kurmak için paneli aç.')}`, silent: true });
    n.on('click', () => openPanel());
    n.show();
  });
  guncelleyici.on('error', (e) => bildirGuncelleme({ durum: 'hata', hata: e?.message || String(e) }));
}
function guncellemeDenetle(acik) {
  if (!PAKET) return;
  clearInterval(guncellemeZaman);
  if (!acik) return;
  guncellemeHazirla();
  if (!guncelleyici) return;
  const bak = () => guncelleyici.checkForUpdates().catch((e) => bildirGuncelleme({ durum: 'hata', hata: e?.message || String(e) }));
  bak();
  guncellemeZaman = setInterval(bak, 6 * 3600e3);
}
async function guncellemeyiKur() {
  if (!PAKET || !guncelleyici || guncelleniyor) return;
  guncelleniyor = true;
  // Sunucu kapanana kadar bekle (en cok 20 sn); yoksa kurucu acik dosyalari degistiremez
  for (let i = 0; i < 40; i++) {
    try { await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(800) }); } catch { break; }
    await new Promise((r) => setTimeout(r, 500));
  }
  quitting = true;
  guncelleyici.quitAndInstall(true, true);
}

let coreStarted = false;
function startCore() {
  if (coreStarted || guncelleniyor) return;
  coreStarted = true;
  try {
    // Kurulu uygulamada ayri Node gerekmez: Electron'un kendi Node'u (ELECTRON_RUN_AS_NODE) sunucuyu calistirir
    const child = PAKET
      // cwd veri klasorunun ustu: sunucunun alt surecleri (WhatsApp tarayicisi, Ollama) program klasorunu kilitlemesin
      ? spawn(process.execPath, [path.join(ROOT, 'src', 'main.js')], { cwd: (fs.mkdirSync(path.dirname(PAKET_VERI), { recursive: true }), path.dirname(PAKET_VERI)), detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_NO_WARNINGS: '1', SENESCHAL_DATA: process.env.SENESCHAL_DATA || PAKET_VERI, SENESCHAL_PAKET_EXE: process.execPath } })
      : spawn(process.env.SENESCHAL_NODE || 'node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src', 'main.js')], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
  } catch { /* node yoksa pet yine de bekler */ }
}

function setConnected(ok) {
  if (ok === live.connected) return;
  live.connected = ok;
  send({ type: 'conn', ok });
}

async function connect() {
  for (;;) {
    try {
      const st = await (await fetch(`${BASE}/api/pet`, { signal: AbortSignal.timeout(4000) })).json();
      live.sus = Boolean(st.sus);
      updateSleepy();
      // Gorunmezlik: baglanmadan once baslamis bir sunumu da bilsin (degisimler akistan gelir)
      if (st.gorunmez) gorunmezlik(st.gorunmez);
      if (!guncellemeZaman && !guncelleniyor) guncellemeDenetle(st.guncelleme !== false);
      uyanmaKur(st);
      const res = await fetch(`${BASE}/api/stream?calici=1`); // calici: Seneschal'in sesini pet calar
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setConnected(true);
      // Gunun kiyafeti: baglaninca guncel cizim; sonra degisince akistan "look" gelir
      fetch(`${BASE}/api/gorunum`).then((r) => r.json()).then((l) => send({ type: 'look', svg: l.svg })).catch(() => {});
      const rd = res.body.getReader();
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
          if (!data) continue;
          let p;
          try { p = JSON.parse(data); } catch { continue; }
          if (p.type === 'ekran-iste') { captureScreen(p.id); continue; }
          if (p.type === 'guncelleme-kur') { guncellemeyiKur(); continue; }
          if (p.type === 'guncelleme') continue;
          if (p.type === 'gorunmez') { gorunmezlik(p); uyanmaOrtam = p.ortam || 'normal'; uyanmaDuraklat(); continue; }
          // Ayar degisti: uyanma acildi/kapandi ya da ad degisti olabilir
          if (p.type === 'refresh') { uyanmaYenile(); continue; }
          if (p.type === 'konusma') { live.konusuyor = Boolean(p.on); uyanmaDuraklat(); }
          // Sesli sorusunun cevabini dinlemek: "sus"ta ya da pet kapali/gizliyken mikrofon kendiliginden acilmaz
          if (p.type === 'dinle-devam' && (live.sus || !alive() || !win.isVisible())) continue;
          if (['partial', 'think', 'step', 'status', 'refresh'].includes(p.type)) continue;
          // Ayni anda iki is olabilir (sahibine cevap + arka plan); hangisi surerse dusunuyor gorunur
          if (p.type === 'thinking') { live.modes = { ...(live.modes || {}), [p.mode || 'cevap']: p.on }; if (!p.on && !p.mode) live.modes = {}; live.thinking = Object.values(live.modes).some(Boolean); p = { ...p, on: live.thinking }; }
          if (p.type === 'state' && 'sus' in p) { live.sus = p.sus; updateSleepy(); uyanmaDuraklat(); }
          if (p.type === 'thinking' && p.on) stopWalk();
          send(p);
        }
      }
    } catch {
      startCore();
    }
    setConnected(false);
    live.thinking = false;
    uyanmaKapat(); // Seneschal yokken dinlemenin anlami yok: mikrofon kapanir
    await new Promise((r) => setTimeout(r, 3000));
  }
}

// ---------- menu, tepsi, kisayol ----------
let gizlendi = false; // sahip gizlediyse acilis yedegi geri gostermesin
// Sunum ya da tam ekranda (yansitilan ekrani baskalari gorur) pet kendiliginden cekilir, bitince doner.
// Sahibin kendi gizlemesine dokunmaz: sahip gizlediyse geri getirmez.
let otoGizli = false;
function gorunmezlik(p) {
  if (!alive()) return;
  if (p.petGizle && win.isVisible() && !gizlendi) { otoGizli = true; win.hide(); buildTray(); }
  else if (!p.petGizle && otoGizli) { otoGizli = false; if (!gizlendi) win.showInactive(); buildTray(); }
}
function korumaUygula() {
  const on = cfg.paylasimGizli !== false;
  if (alive()) win.setContentProtection(on);
  if (panel && !panel.isDestroyed()) panel.setContentProtection(on);
}
function toggle() {
  if (!alive()) return;
  if (win.isVisible()) { win.hide(); gizlendi = true; } else { win.showInactive(); gizlendi = false; }
  otoGizli = false; // sahibin elle karari otomatik gizlemenin onune gecer
  buildTray();
}
function menuTemplate() {
  return [
    { label: T('Seneschal\'ı aç'), click: openPanel },
    { label: T('Tarayıcıda aç'), click: () => shell.openExternal(BASE) },
    ...ozelSon.map((o) => ({ label: o.baslik, click: () => ozelAc(o.ad) })),
    { label: T('Ekranıma bak'), click: () => post('/api/say', { text: T('Ekranıma bak, ne görüyorsun?') }) },
    { label: T('Konuş (Ctrl+Alt+Boşluk)'), click: konus },
    { label: odakSon.aktif ? `${T('Odak')}: ${odakSon.aktif.mod}` : T('Odaklan'), submenu: odakSon.aktif
      ? [{ label: T('Odağı bitir'), click: () => post('/api/odak', { bitir: true }).then(uyanmaYenile) }]
      : (odakSon.modlar.length ? odakSon.modlar : ['Odak']).flatMap((m) => [60, 120].map((dk) => ({ label: `${T(m)} · ${dk / 60} ${T('saat')}`, click: () => post('/api/odak', { mod: m, dakika: dk }).then(uyanmaYenile) }))) },
    { label: T('Adımı duyunca dinlesin'), type: 'checkbox', checked: Boolean(uyanmaAyar), click: (m) => uyanmaAyarla(m.checked) },
    { type: 'separator' },
    { label: T('Dolaşsın'), type: 'checkbox', checked: cfg.wander, click: (m) => { cfg.wander = m.checked; saveCfg(); } },
    { label: T('Ne düşündüğünü yazsın (ayrıntılı)'), type: 'checkbox', checked: cfg.detailed, click: (m) => { cfg.detailed = m.checked; saveCfg(); send({ type: 'settings', detailed: cfg.detailed }); } },
    { label: T('Ekran paylaşımında ve kayıtta görünmesin'), type: 'checkbox', checked: cfg.paylasimGizli !== false, click: (m) => { cfg.paylasimGizli = m.checked; saveCfg(); korumaUygula(); post('/api/settings', { gizlilik: { paylasimGizli: m.checked } }); } },
    { label: T('Boyut'), submenu: [['kucuk', 'Küçük'], ['orta', 'Orta'], ['buyuk', 'Büyük']].map(([b, ad]) => ({ label: T(ad), type: 'radio', checked: (cfg.boyut || 'orta') === b, click: () => boyutAyarla(b) })) },
    { label: T('Köşeye dön'), click: () => { stopWalk(); moveTo(...corner()); pauseUntil = Date.now() + 30000; saveCfg(); } },
    { type: 'separator' },
    { label: alive() && win.isVisible() ? `${T('Gizle')} (${HOTKEY.replace('Control', 'Ctrl')})` : T('Göster'), click: toggle },
    { label: T('Peti kapat'), click: () => app.quit() },
  ];
}
ipcMain.on('menu', () => Menu.buildFromTemplate(menuTemplate()).popup({ window: win }));
ipcMain.on('open', openPanel);
// Acil balona tiklamak "gordum" demektir: ulasma zinciri (Telegram, sesli, arama) tirmanmaz
ipcMain.on('gordum', () => post('/api/ulasma/gordum', {}));
ipcMain.on('ses-cal', (_e, id, durum) => post('/api/ses/calici', { id, durum }));
// Konusma: pet kaydi yollar, burada yerel Seneschal'a iletilir (yaziya cevirme ve cevap orada)
ipcMain.handle('ses', async (_e, data, mime) => {
  try {
    const r = await fetch(`${BASE}/api/ses`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify({ data, mime, gonder: true }), signal: AbortSignal.timeout(70000) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { text: j.text || '' } : { error: j.error || 'Sesi yazıya çeviremedim.' };
  } catch { return { error: "Seneschal'a ulaşamıyorum." }; }
});
// Dinlerken pet gizliyse gecici gorunur (mikrofon acikken isaret gorunsun); sunumda (otoGizli) gizli kalir
let gecici = false;
ipcMain.on('ses-basladi', () => {
  post('/api/ses/dur', {}); // soz kesme: konusmaya baslayinca calan ses susar
  stopWalk();
  if (alive() && !win.isVisible() && !otoGizli) { gecici = true; win.showInactive(); }
});
ipcMain.on('ses-bitti', () => { if (gecici && alive()) { gecici = false; if (gizlendi) win.hide(); } });
// Kisayol: once yaziya cevirmenin kurulu oldugu sorulur (yoksa konusma bosa gitmesin); dinlerken ikinci basis durdurur
let dinliyor = false;
ipcMain.on('ses-basladi', () => { dinliyor = true; uyanmaDuraklat(); });
ipcMain.on('ses-bitti', () => { dinliyor = false; uyanmaDuraklat(); });

// ---------- sesli uyanma: "Hey <ad>" (pet/uyanma.js, docs/SES.md) ----------
// Gizli bir pencere mikrofonu dinler ve sesi yalniz bu bilgisayarda tanir. Cumle adla basliyor gibiyse o cumle
// Seneschal'a gider; orada dogrulanir. Ayar kapaliyken, Seneschal'a ulasilamazken pencere yoktur (mikrofon kapali).
// Duraklar: Seneschal konusurken (kendi sesine uyanmasin), bas-konus surerken, "sus"ta, sunum/toplanti/yayinda.
let uyanma = null; // gizli pencere
let uyanmaAyar = null;
let uyanmaOrtam = 'normal';
let uyanmaAcik = false; // mikrofon gercekten acik (pencere bildirdi)
let sonDuraklat = null; // pencereye son gonderilen duraklatma
const uyanmaVar = () => Boolean(uyanma && !uyanma.isDestroyed());
// Gorunmezlik ayari Seneschal'dan (Ayarlar -> Veri ve gizlilik); pet menusu de oraya yazar
let odakSon = { aktif: null, modlar: [] }; // pet menusundeki Odak alt menusu icin
let ozelSon = []; // sahibine ozel tam ekran sayfalar (ozel/*.html)
function paylasimAyari(st) {
  if (st?.dil && st.dil !== PetDil.dil) { PetDil.dil = st.dil; send({ type: 'settings', detailed: cfg.detailed, dil: st.dil }); buildTray(); }
  if (st?.odak) odakSon = st.odak;
  if (Array.isArray(st?.ozel) && JSON.stringify(st.ozel) !== JSON.stringify(ozelSon)) { ozelSon = st.ozel; buildTray(); }
  if (typeof st?.paylasimGizli !== 'boolean' || st.paylasimGizli === (cfg.paylasimGizli !== false)) return;
  cfg.paylasimGizli = st.paylasimGizli;
  saveCfg();
  korumaUygula();
  buildTray();
}
function uyanmaKur(st) {
  paylasimAyari(st);
  const u = st?.uyanma || {};
  // Kalibrasyonda ("Adımı öğret") uyanma kapali olsa da dinler; duyulan yalniz sunucuya ornek olarak gider
  const iste = Boolean(u.hazir && u.ad && ((u.acik && st.sesYazi) || u.kalibre));
  if (!iste) return uyanmaKapat();
  const ayar = { ad: u.ad, model: `${BASE}${u.model}`, bicim: u.bicim || [], kalibre: u.kalibre || null };
  if (!uyanmaVar()) {
    sonDuraklat = null; // yeni pencere duraklatilmis baslar: durum mutlaka gonderilsin
    uyanma = new BrowserWindow({ show: false, width: 200, height: 100, skipTaskbar: true, focusable: false,
      webPreferences: { preload: path.join(__dirname, 'uyanma-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
    uyanma.on('closed', () => { uyanma = null; uyanmaAcik = false; isaret(); });
    // SENESCHAL_UYANMA_IZ=1: duyulan cumleler konsola (--enable-logging ile dosyaya) yazilir; teshis icin
    uyanma.loadFile(path.join(__dirname, 'uyanma.html'), process.env.SENESCHAL_UYANMA_IZ === '1' ? { hash: 'iz' } : {});
    uyanma.webContents.once('did-finish-load', () => { uyanmaAyar = null; sonDuraklat = null; uyanmaGonder(ayar); }); // yuklenmeden gidenler kayboldu: hepsi yeniden
    return;
  }
  uyanmaGonder(ayar);
}
function uyanmaGonder(ayar) {
  if (!uyanmaVar()) return;
  if (JSON.stringify(ayar) !== JSON.stringify(uyanmaAyar)) { uyanmaAyar = ayar; uyanma.webContents.send('ayar', ayar); }
  uyanmaDuraklat();
}
function uyanmaKapat() {
  if (uyanmaVar()) uyanma.destroy();
  uyanma = null;
  uyanmaAyar = null;
  uyanmaAcik = false;
  sonDuraklat = null;
  isaret();
}
function uyanmaDuraklat() {
  if (!uyanmaVar()) return;
  const on = Boolean(live.sus || live.konusuyor || dinliyor || uyanmaOrtam !== 'normal');
  if (on !== sonDuraklat) { sonDuraklat = on; uyanma.webContents.send('duraklat', on); }
  isaret();
}
let yenileZaman = null;
function uyanmaYenile() {
  clearTimeout(yenileZaman);
  yenileZaman = setTimeout(async () => {
    try { uyanmaKur(await (await fetch(`${BASE}/api/pet`, { signal: AbortSignal.timeout(4000) })).json()); } catch { /* sonra */ }
  }, 400);
}
// Pette gorunur isaret: mikrofon acik ve dinliyorken (duraklamada degil)
function isaret() { send({ type: 'kulak', on: uyanmaAcik && !sonDuraklat }); buildTray(); }
ipcMain.on('uyanma-durum', (_e, d) => {
  if ('acik' in d) uyanmaAcik = Boolean(d.acik);
  if (d.hata) send({ type: 'peek', text: `Uyanma: ${d.hata}`, force: true });
  isaret();
});
// Cumle adla basliyor gibi: pet dinliyor gorunur (henuz dogrulanmadi)
ipcMain.on('uyanma-aday', () => { stopWalk(); send({ type: 'uyaniyor', on: true }); });
ipcMain.on('uyanma-vazgec', () => send({ type: 'uyaniyor', on: false }));
// Yalniz ad soylendi: bulut yok, pet dinlemeye gecer (konusmazsa sessizce kapanir)
ipcMain.on('uyanma-sadece-ad', () => { send({ type: 'uyaniyor', on: false }); post('/api/ses/dur', {}); send({ type: 'zil' }); send({ type: 'peek', text: 'Efendim?', force: true }); send({ type: 'dinle-devam' }); });
ipcMain.on('uyanma-kalibre', (_e, d) => { post('/api/uyanma/kalibre/ornek', { vosk: String(d?.vosk || ''), data: d?.data || null }); });
ipcMain.on('uyanma-ses', async (_e, data) => {
  try {
    const r = await fetch(`${BASE}/api/ses`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify({ data, mime: 'audio/wav', gonder: true, uyanma: true }), signal: AbortSignal.timeout(70000) });
    const j = await r.json().catch(() => ({}));
    send({ type: 'uyaniyor', on: false });
    if (!r.ok || !j.uyandi) return; // adla baslamiyormus: sessizce birak
    send({ type: 'zil' });
    // "Hey Nüra" dedi, devamini bekliyor. Cumleyle geldiyse ayrica "Duydum." yok: zil caldi, cevap geliyor
    if (!j.text) { send({ type: 'peek', text: 'Efendim?', force: true }); send({ type: 'dinle-devam' }); }
  } catch { send({ type: 'uyaniyor', on: false }); }
});
// Tepsiden ac/kapat (ayar Seneschal'da: Ayarlar -> Ses)
const uyanmaAyarla = (on) => post('/api/settings', { ses: { uyanma: Boolean(on) } }).then(uyanmaYenile);
async function konus() {
  if (dinliyor) return send({ type: 'dinle' });
  try {
    const st = await (await fetch(`${BASE}/api/pet`, { signal: AbortSignal.timeout(3000) })).json();
    if (!st.sesYazi) return send({ type: 'peek', text: 'Konuşmak için Ayarlar → Ses → ElevenLabs’te anahtar ve “Konuştuklarımı yazıya çevirsin” gerekli.', force: true });
  } catch { return send({ type: 'peek', text: "Seneschal'a ulaşamıyorum.", force: true }); }
  send({ type: 'dinle' });
}

function buildTray() {
  if (!tray) {
    tray = new Tray(trayImage());
    tray.on('click', toggle);
  }
  tray.setToolTip(uyanmaAcik && !sonDuraklat ? T('Seneschal · adını dinliyor') : 'Seneschal');
  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate()));
}

// Dosya simgeleri (pet/icon.ico, pet/icon.png); yoksa asagidaki kodla cizilene duser
function appIcon() {
  for (const f of ['icon.ico', 'icon.png']) {
    try { const img = nativeImage.createFromPath(path.join(__dirname, f)); if (!img.isEmpty()) return img; } catch {}
  }
  return trayIcon();
}
function trayImage() {
  try {
    const img = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
    if (!img.isEmpty()) return img.resize({ width: 32, height: 32, quality: 'best' });
  } catch {}
  return trayIcon();
}

// Eski tepsi simgesi (yedek): bagimlilik olmadan 32x32 PNG (kukuleta ve kor)
function trayIcon() {
  const S = 32;
  const px = Buffer.alloc(S * S * 4);
  const put = (x, y, [r, g, b, a]) => { const i = (y * S + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a; };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const cx = x - 15.5;
      const hood = (y < 16 && cx * cx + (y - 15) ** 2 < 12.5 ** 2) || (y >= 15 && y < 30 && Math.abs(cx) < 9 + (y - 15) * 0.25);
      const face = cx * cx / 25 + (y - 13) ** 2 / 42 < 1;
      const ember = cx * cx + (y - 23) ** 2 < 6;
      if (ember) put(x, y, [240, 163, 94, 255]);
      else if (hood && !face) put(x, y, [169, 188, 226, 255]);
    }
  }
  return nativeImage.createFromBuffer(png(S, S, px));
}
function png(w, h, rgba) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

app.setAppUserModelId('Seneschal');
app.whenReady().then(() => {
  loadCfg();
  createWindow();
  buildTray();
  globalShortcut.register(HOTKEY, toggle);
  try { globalShortcut.register(KONUS, konus); } catch { /* baska uygulama aldiysa menuden */ }
  updateSleepy();
  connect();
  if (process.argv.includes('--panel')) openPanel();
});
app.on('before-quit', () => { uyanmaKapat(); saveCfg(); quitting = true; clearInterval(walkTimer); clearInterval(sleepyTimer); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
