// Gorunmezlik (SENESCHAL.md 2: "kimse bilmez, sadece sahibi hisseder"). Ekrani baskalari da gorebilecekken
// (sunum, ekran paylasimi/toplanti, yayin/kayit, tam ekran) Seneschal ekrana icerik koymaz, yuksek sesle konusmaz.
// Olcum ritim duyusunda (dakikada bir, ayni PowerShell): Windows'un bildirim durumu (SHQueryUserNotificationState),
// ondeki uygulamanin sureç adi ve OBS'in acik olup olmadigi. Pencere basligi, icerik gorulmez.
//   ortam: normal | sunum | tamekran | toplanti | yayin
// Telefon (Telegram) sahibine ozeldir: oraya her zaman tam icerik gider.

// SHQueryUserNotificationState: 2 BUSY (tam ekran uygulama / sunum), 3 D3D tam ekran (oyun), 4 sunum modu, 7 tam ekran Store uygulamasi
const QUNS = { 2: 'tamekran', 3: 'tamekran', 4: 'sunum', 7: 'tamekran' };
// Ekran paylasimi yapilabilen toplanti uygulamalari (ondeyken): Zoom, Teams, Webex, Discord yayini
const TOPLANTI = /^(zoom|ms-teams|teams|webex|webexmta|ciscocollabhost|atmgr)$/i;

export function ortamOf({ quns = 0, proc = '', obs = false } = {}) {
  if (QUNS[quns] === 'sunum') return 'sunum';
  if (obs) return 'yayin';
  if (TOPLANTI.test(String(proc || ''))) return 'toplanti';
  if (QUNS[quns]) return 'tamekran';
  return 'normal';
}

const ETIKET = { sunum: 'sunum yapıyorsun', tamekran: 'tam ekrandasın', toplanti: 'toplantı uygulaması önde', yayin: 'OBS açık (kayıt/yayın olabilir)' };
export const ortamMetni = (o) => ETIKET[o] || '';

// Politika: ekrana icerik (bildirim metni) | yuksek ses | pet gorunsun mu
export function politika(ortam = 'normal') {
  return {
    icerikGizle: ortam !== 'normal',
    sesYok: ['sunum', 'toplanti', 'yayin'].includes(ortam),
    petGizle: ['sunum', 'tamekran'].includes(ortam), // paylasim/kayitta pet zaten yakalanmaz (setContentProtection)
  };
}

// Bildirimde gorunecek metin: gizliyken icerik yok
export const gizliBildirim = (urgency) => (urgency === 'acil' ? 'Acil bir şey var. Telefonuna bak.' : 'Sana bir şey yazdım.');
