import { app, BrowserWindow, ipcMain, shell, Menu, dialog } from 'electron';
import path from 'node:path';

const DIR = import.meta.dirname;
const ROOT = path.resolve(DIR, '..');

// Tek kopya çalışsın: ikinci kez açılırsa mevcut pencere öne gelir
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

app.setAppUserModelId('com.vuslatgsm.app');
// Canlı veri yerel klasörde (OneDrive eşitlemesi veritabanını bozmasın), yedekler Belgeler'e de kopyalanır
process.env.VUSLAT_DATA_DIR ||= path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Vuslat GSM');
process.env.VUSLAT_EXTRA_BACKUP_DIR ||= path.join(app.getPath('documents'), 'Vuslat GSM Yedekler');

let win = null;
let serverInfo = null;

async function createWindow() {
  const { startServer } = await import('../server/index.js');
  serverInfo = await startServer({ quiet: true });

  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    frame: false,
    backgroundColor: '#000000',
    show: false,
    title: 'Vuslat GSM',
    icon: path.join(ROOT, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(DIR, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: true,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  Menu.setApplicationMenu(null);

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });
  win.on('maximize', () => win.webContents.send('win:max', true));
  win.on('unmaximize', () => win.webContents.send('win:max', false));
  win.on('enter-full-screen', () => win.webContents.send('win:max', true));
  win.on('leave-full-screen', () => win.webContents.send('win:max', win.isMaximized()));

  // WhatsApp, telefon vb. bağlantılar varsayılan uygulamada açılır
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|tel|mailto|whatsapp):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(serverInfo.local)) {
      e.preventDefault();
      if (/^(https?|tel|mailto|whatsapp):/i.test(url)) shell.openExternal(url);
    }
  });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F5' || (input.control && input.key.toLowerCase() === 'r')) { win.webContents.reload(); e.preventDefault(); }
    if (input.control && input.shift && input.key.toLowerCase() === 'i') win.webContents.toggleDevTools();
  });

  await win.loadURL(serverInfo.local);
}

ipcMain.handle('win:minimize', () => win?.minimize());
ipcMain.handle('win:toggleMax', () => {
  if (!win) return;
  if (win.isFullScreen()) win.setFullScreen(false);
  else if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.handle('win:close', () => win?.close());
ipcMain.handle('win:isMax', () => !!win?.isMaximized());
ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  dataDir: process.env.VUSLAT_DATA_DIR,
  local: serverInfo?.local,
  lan: serverInfo?.lan || [],
}));
ipcMain.handle('app:openDataDir', () => shell.openPath(process.env.VUSLAT_DATA_DIR));

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});

app.whenReady()
  .then(createWindow)
  .catch((e) => {
    dialog.showErrorBox('Vuslat GSM başlatılamadı', String(e?.stack || e));
    app.quit();
  });

app.on('window-all-closed', () => app.quit());
