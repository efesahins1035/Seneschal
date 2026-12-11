// Uyanma penceresinin kopru: ayar ve duraklat al; aday, yalniz ad ve kayit gonder.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('uyanmaApi', {
  onAyar: (cb) => ipcRenderer.on('ayar', (_e, p) => cb(p)),
  onDuraklat: (cb) => ipcRenderer.on('duraklat', (_e, on) => cb(on)),
  aday: () => ipcRenderer.send('uyanma-aday'),
  vazgec: () => ipcRenderer.send('uyanma-vazgec'),
  sadeceAd: () => ipcRenderer.send('uyanma-sadece-ad'),
  ses: (data) => ipcRenderer.send('uyanma-ses', data),
  durum: (d) => ipcRenderer.send('uyanma-durum', d),
  kalibre: (d) => ipcRenderer.send('uyanma-kalibre', d),
});
