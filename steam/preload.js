const { contextBridge, ipcRenderer } = require('electron');

const info = ipcRenderer.sendSync('desktop:info-sync') || { isSteam: false, platform: 'web' };

contextBridge.exposeInMainWorld('pelagicDesktop', {
  isSteam: Boolean(info.isSteam),
  platform: String(info.platform),
  fullscreen(enabled) {
    void ipcRenderer.invoke('desktop:fullscreen', enabled);
  },
  getCloud(key) {
    return ipcRenderer.invoke('desktop:cloud-read', key);
  },
  getCloudSync(key) {
    return ipcRenderer.sendSync('desktop:cloud-read-sync', key);
  },
  async setCloud(key, value) {
    return ipcRenderer.invoke('desktop:cloud-write', key, value);
  },
  setAchievement(id) {
    void ipcRenderer.invoke('desktop:achievement', id);
  },
  onFullscreenChange(listener) {
    ipcRenderer.on('desktop:fullscreen-change', (_event, enabled) => listener(Boolean(enabled)));
  },
  getFullscreenSync() {
    return Boolean(ipcRenderer.sendSync('desktop:fullscreen-sync'));
  },
  quit() {
    void ipcRenderer.invoke('desktop:quit');
  },
});
