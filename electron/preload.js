// Small bridge for desktop-only features (folder picker, window controls, PDF export)
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('orderStudio', {
  desktop: true,
  platform: process.platform,
  pickFolder: () => ipcRenderer.invoke('os:pick-folder'),
  savePdf: (url, filename) => ipcRenderer.invoke('os:save-pdf', { url, filename }),
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-max'),
  close: () => ipcRenderer.send('win:close'),
  isMaximized: () => ipcRenderer.invoke('win:is-max'),
  onWindowState: (cb) => { const h = (_e, s) => cb(s); ipcRenderer.on('win:state', h); return () => ipcRenderer.removeListener('win:state', h); },
  version: () => ipcRenderer.invoke('app:version'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openReleasePage: () => ipcRenderer.invoke('update:open-page'),
  onUpdateAvailable: (cb) => { const h = (_e, i) => cb(i); ipcRenderer.on('update:available', h); return () => ipcRenderer.removeListener('update:available', h); },
  onUpdateOpen: (cb) => { const h = () => cb(); ipcRenderer.on('update:open', h); return () => ipcRenderer.removeListener('update:open', h); },
  onUpdateProgress: (cb) => { const h = (_e, p) => cb(p); ipcRenderer.on('update:progress', h); return () => ipcRenderer.removeListener('update:progress', h); },
  onFocus: (cb) => { const h = (_e, f) => cb(f); ipcRenderer.on('win:focus', h); return () => ipcRenderer.removeListener('win:focus', h); },
});
