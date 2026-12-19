const { contextBridge, ipcRenderer } = require('electron');

const on = ch => cb => { const h = (e, d) => cb(d); ipcRenderer.on(ch, h); return () => ipcRenderer.removeListener(ch, h); };

contextBridge.exposeInMainWorld('glow', {
  getAll: () => ipcRenderer.invoke('get-all'),
  set: (path, value) => ipcRenderer.send('settings:set', path, value),
  patch: patch => ipcRenderer.send('settings:patch', patch),
  reset: () => ipcRenderer.send('settings:reset'),
  media: cmd => ipcRenderer.send('media', cmd),
  openStage: demoTime => ipcRenderer.send('stage:open', demoTime),
  closeStage: () => ipcRenderer.send('stage:close'),
  sendAudio: frame => ipcRenderer.send('audio', frame),
  audioStatus: s => ipcRenderer.send('audio:status', s),
  reloadLyrics: () => ipcRenderer.send('lyrics:reload'),
  pickLyrics: () => ipcRenderer.invoke('lyrics:pick'),
  pickFolder: () => ipcRenderer.invoke('lyrics:folder'),
  openExternal: url => ipcRenderer.send('open-external', url),
  onSettings: on('settings'),
  onNowPlaying: on('np'),
  onArt: on('art'),
  onLyrics: on('lyrics'),
  onAudio: on('audio'),
  onStatus: on('status')
});
