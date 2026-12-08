// In-app updates from GitHub Releases (OMC13/order-studio).
// Checks the latest release, downloads its "…Setup….exe" asset and runs it silently; the installer restarts the app.
const { app, net, ipcMain, shell, Notification } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const REPO = 'OMC13/order-studio';
const CHECK_EVERY = 6 * 60 * 60 * 1000;

const parse = (v) => String(v || '').replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
const newer = (a, b) => { const x = parse(a); const y = parse(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

let latest = null; // { version, notes, url, size, name, page }
let downloaded = null; // path of the downloaded installer
let busy = false;
let notified = null;

async function check() {
  const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'OrderStudio' } });
  if (r.status === 404) return { available: false, current: app.getVersion() }; // no release yet
  if (!r.ok) throw new Error(`GitHub: ${r.status}`);
  const rel = await r.json();
  const assets = (rel.assets || []).filter((a) => /setup.*\.exe$/i.test(a.name));
  const asset = assets.find((a) => /\d+\.\d+\.\d+/.test(a.name)) || assets[0];
  const version = String(rel.tag_name || rel.name || '').replace(/^v/i, '');
  latest = { version, notes: rel.body || '', url: asset?.browser_download_url, size: asset?.size || 0, name: asset?.name, page: rel.html_url, date: rel.published_at };
  return { available: !!asset && newer(version, app.getVersion()), current: app.getVersion(), ...latest };
}

function download(win) {
  return new Promise((resolve, reject) => {
    if (!latest?.url) return reject(new Error('No installer in the latest release'));
    const file = path.join(os.tmpdir(), latest.name || `OrderStudio-Setup-${latest.version}.exe`);
    const out = fs.createWriteStream(file);
    let got = 0;
    const req = net.request({ url: latest.url, redirect: 'follow' });
    req.setHeader('User-Agent', 'OrderStudio');
    req.on('response', (res) => {
      if (res.statusCode >= 400) { out.destroy(); return reject(new Error(`Download failed (${res.statusCode})`)); }
      const total = Number(res.headers['content-length']) || latest.size || 0;
      res.on('data', (chunk) => {
        out.write(chunk); got += chunk.length;
        win?.webContents.send('update:progress', { got, total, pct: total ? Math.round((got / total) * 100) : 0 });
      });
      res.on('end', () => out.end(() => { downloaded = file; resolve(file); }));
      res.on('error', (e) => { out.destroy(); reject(e); });
    });
    req.on('error', (e) => { out.destroy(); reject(e); });
    req.end();
  });
}

function install(beforeQuit) {
  if (!downloaded || !fs.existsSync(downloaded)) throw new Error('Download the update first');
  beforeQuit?.();
  // silent install into the same folder; the installer starts Order Studio again when it finishes
  spawn(downloaded, ['/S'], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 300);
}

function setup(getWin, beforeQuit) {
  ipcMain.handle('update:check', async () => { try { return await check(); } catch (e) { return { error: e.message, current: app.getVersion() }; } });
  ipcMain.handle('update:download', async () => {
    if (busy) return { busy: true };
    busy = true;
    try { await download(getWin()); return { ok: true }; } catch (e) { return { error: e.message }; } finally { busy = false; }
  });
  ipcMain.handle('update:install', () => { try { install(beforeQuit); return { ok: true }; } catch (e) { return { error: e.message }; } });
  ipcMain.handle('update:open-page', () => shell.openExternal(latest?.page || `https://github.com/${REPO}/releases`));
  ipcMain.handle('app:version', () => app.getVersion());

  if (!app.isPackaged) return; // no background checks while developing
  const auto = async () => {
    try {
      const info = await check();
      if (info.available) {
        getWin()?.webContents.send('update:available', info);
        // a Windows notification too (once per version)
        if (Notification.isSupported() && notified !== info.version) {
          notified = info.version;
          const n = new Notification({ title: `Order Studio ${info.version}`, body: 'A new version is available. Click to update.', silent: false });
          n.on('click', () => { const w = getWin(); if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); w.webContents.send('update:open'); } });
          n.show();
        }
      }
    } catch { /* offline */ }
  };
  setTimeout(auto, 8000);
  setInterval(auto, CHECK_EVERY);
}

module.exports = { setup };
