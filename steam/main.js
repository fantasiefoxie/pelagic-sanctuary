const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const steam = require('./steam');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#123b47',
    autoHideMenuBar: true,
    title: 'Pelagic Sanctuary',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  const packaged = path.join(__dirname, 'dist', 'index.html');
  const dev = path.join(__dirname, '..', 'dist', 'index.html');
  mainWindow.loadFile(fs.existsSync(packaged) ? packaged : dev);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') void shell.openExternal(parsed.toString());
    } catch {
      void 0;
    }
    return { action: 'deny' };
  });

  mainWindow.on('enter-full-screen', () => mainWindow?.webContents.send('desktop:fullscreen-change', true));
  mainWindow.on('leave-full-screen', () => mainWindow?.webContents.send('desktop:fullscreen-change', false));
  if (process.env.PELAGIC_STEAM_DECK === '1') mainWindow.setFullScreen(true);
  steam.richPresence('Drifting in the open ocean');
}

ipcMain.handle('desktop:info', () => steam.info());
ipcMain.on('desktop:info-sync', (event) => { event.returnValue = steam.info(); });
ipcMain.on('desktop:cloud-read-sync', (event, key) => { event.returnValue = steam.cloudRead(String(key)); });
ipcMain.on('desktop:fullscreen-sync', (event) => { event.returnValue = Boolean(mainWindow?.isFullScreen()); });
ipcMain.handle('desktop:fullscreen', (_event, enabled) => {
  if (mainWindow) mainWindow.setFullScreen(Boolean(enabled));
});
ipcMain.handle('desktop:cloud-read', (_event, key) => steam.cloudRead(String(key)));
ipcMain.handle('desktop:cloud-write', (_event, key, value) => steam.cloudWrite(String(key), String(value)));
ipcMain.handle('desktop:achievement', (_event, id) => steam.setAchievement(String(id)));
ipcMain.handle('desktop:quit', () => app.quit());

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  steam.shutdown();
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
app.on('before-quit', () => steam.shutdown());
