// Pet ekranina sadece gereken kucuk bir kopru: olay al, surukle, tiklanabilirlik, menu.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petApi', {
  onEvent: (cb) => ipcRenderer.on('event', (_e, p) => cb(p)),
  drag: (phase, x, y) => ipcRenderer.send('drag', phase, x, y),
  interactive: (on) => ipcRenderer.send('interactive', on),
  menu: () => ipcRenderer.send('menu'),
  open: () => ipcRenderer.send('open'),
  gordum: () => ipcRenderer.send('gordum'),
});
