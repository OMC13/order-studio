// Order Studio desktop app: runs the local server inside Electron and shows the UI in a window.
const { app, BrowserWindow, shell, nativeTheme, Menu, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const PORT = 47815; // fixed, so the app keeps the same origin (and its saved preferences)

app.setAppUserModelId('com.omar.orderstudio');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// Data in %APPDATA%\Order Studio\data — survives updates and reinstalls
const DATA_DIR = path.join(app.getPath('userData'), 'data');
process.env.ORDER_STUDIO_DATA = DATA_DIR;
process.env.ORDER_STUDIO_UI = path.join(ROOT, 'client', 'dist');
process.env.ORDER_STUDIO_VERSION = app.getVersion();
process.env.ORDER_STUDIO_EXE = process.execPath;
process.env.ORDER_STUDIO_MCP_SCRIPT = app.isPackaged
  ? path.join(process.resourcesPath, 'mcp', 'order-studio-mcp.cjs')
  : path.join(ROOT, 'mcp', 'server.js');

// Leave GPU choices to Chromium (forcing zero-copy / GPU raster made windows flicker on hybrid laptops).
// Memory: cap the JS heaps and allow the page to free memory when it is hidden.
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=384 --expose-gc');
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('renderer-process-limit', '2');

let win = null;
let server = null;
const stateFile = path.join(app.getPath('userData'), 'window.json');
const readState = () => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; } };
const saveState = () => {
  if (!win) return;
  const s = { ...win.getNormalBounds(), maximized: win.isMaximized() };
  try { fs.writeFileSync(stateFile, JSON.stringify(s)); } catch { /* ignore */ }
};

async function startServer() {
  const { start } = require(path.join(ROOT, 'server', 'index.js'));
  for (let p = PORT; p < PORT + 10; p++) {
    try { server = await start(p, '127.0.0.1'); return p; } catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
  }
  throw new Error('No free port for the local server');
}

function createWindow(port) {
  const st = readState();
  const dark = nativeTheme.shouldUseDarkColors;
  win = new BrowserWindow({
    width: st.width || 1440,
    height: st.height || 900,
    x: st.x, y: st.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Order Studio',
    icon: path.join(ROOT, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    backgroundColor: dark ? '#0a0e14' : '#faf8ff',
    autoHideMenuBar: true,
    frame: false, // custom title bar drawn by the app (see TitleBar.jsx)
    thickFrame: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false, // the spell-check dictionaries cost ~30 MB
      backgroundThrottling: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  Menu.setApplicationMenu(null);
  if (st.maximized) win.maximize();

  win.loadURL(`http://127.0.0.1:${port}/`);
  win.once('ready-to-show', () => win.show());

  // links that open a new tab → the default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !url.startsWith(`http://127.0.0.1:${port}`)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) { e.preventDefault(); shell.openExternal(url); }
  });
  // DevTools with Ctrl+Shift+I, reload with Ctrl+R / F5, zoom with Ctrl +/-/0
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const ctrl = input.control || input.meta;
    if (ctrl && input.shift && input.key.toLowerCase() === 'i') win.webContents.toggleDevTools();
    if ((ctrl && input.key.toLowerCase() === 'r') || input.key === 'F5') win.webContents.reload();
    if (ctrl && (input.key === '=' || input.key === '+')) win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5);
    if (ctrl && input.key === '-') win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5);
    if (ctrl && input.key === '0') win.webContents.setZoomLevel(0);
  });
  const sendMax = () => win?.webContents.send('win:state', { maximized: win.isMaximized(), fullscreen: win.isFullScreen() });
  win.on('maximize', sendMax); win.on('unmaximize', sendMax); win.on('enter-full-screen', sendMax); win.on('leave-full-screen', sendMax);
  win.on('focus', () => win?.webContents.send('win:focus', true));
  // free memory when the window is minimized / hidden
  const trim = () => { try { win?.webContents.session.clearCache(); win?.webContents.executeJavaScript('window.gc && window.gc()', true); } catch { /* ignore */ } };
  win.on('minimize', trim);
  win.on('hide', trim);
  win.on('blur', () => win?.webContents.send('win:focus', false));
  win.on('close', saveState);
  win.on('closed', () => { win = null; });
}

ipcMain.handle('os:pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

// Window controls for the custom title bar
ipcMain.on('win:minimize', () => win?.minimize());
ipcMain.on('win:toggle-max', () => { if (!win) return; win.isMaximized() ? win.unmaximize() : win.maximize(); });
ipcMain.on('win:close', () => win?.close());
ipcMain.handle('win:is-max', () => !!win?.isMaximized());

// Save a page (e.g. an invoice print view) as an A4 PDF
ipcMain.handle('os:save-pdf', async (e, { url, filename }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: filename || 'document.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const pdfWin = new BrowserWindow({ show: false, width: 900, height: 1270, webPreferences: { sandbox: true, contextIsolation: true } });
  try {
    await pdfWin.loadURL(url);
    // wait for fonts + images, and for the page to say it's ready
    await pdfWin.webContents.executeJavaScript(`new Promise((ok) => {
      const done = () => document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => setTimeout(ok, 150));
      const t0 = Date.now(); (function wait() { if (document.querySelector('[data-print-ready]') || Date.now() - t0 > 8000) done(); else setTimeout(wait, 80); })();
    })`);
    const pdf = await pdfWin.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' }, preferCSSPageSize: true });
    fs.writeFileSync(r.filePath, pdf);
    shell.showItemInFolder(r.filePath);
    return r.filePath;
  } finally { pdfWin.destroy(); }
});

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

app.whenReady().then(async () => {
  try {
    const port = await startServer();
    createWindow(port);
    require('./updater').setup(() => win, () => { saveState(); try { server?.close(); require(path.join(ROOT, 'server', 'database', 'db.js')).close(); } catch { /* ignore */ } });
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(port); });
  } catch (e) {
    dialog.showErrorBox('Order Studio could not start', String(e?.stack || e));
    app.quit();
  }
});

app.on('window-all-closed', () => {
  try { server?.close(); require(path.join(ROOT, 'server', 'database', 'db.js')).close(); } catch { /* ignore */ }
  app.quit();
});
