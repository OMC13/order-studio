const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const db = require('../database/db');
const { DATA_DIR, UPLOADS_DIR } = require('../paths');

const openInOS = (target) => {
  const cmd = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const child = spawn(cmd, [target], { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
};

// Open a local folder in Explorer / Finder (browsers block file:/// links)
router.post('/open-folder', (req, res) => {
  const folder = String(req.body?.path || '').trim().replace(/^"|"$/g, '');
  if (!folder) return res.status(400).json({ error: 'No folder path given' });
  if (!fs.existsSync(folder)) return res.status(404).json({ error: 'Folder not found on this computer' });
  try { openInOS(folder); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/info', (req, res) => res.json({ dataDir: DATA_DIR, dbPath: db.currentPath(), version: process.env.ORDER_STUDIO_VERSION || 'dev' }));

router.post('/open-data-folder', (req, res) => { openInOS(DATA_DIR); res.json({ ok: true }); });

// Import an old Ordio installation (its database + uploaded images/files)
router.post('/import-ordio', async (req, res) => {
  try {
    const DB_PATH = db.currentPath(); // import into the active workspace
    let src = String(req.body?.path || '').trim().replace(/^"|"$/g, '');
    if (!src) return res.status(400).json({ error: 'No folder path given' });
    // accept an Ordio folder, an Order Studio (web version) folder, their server/data folders, or a .db file
    const candidates = [src,
      path.join(src, 'ordio.db'), path.join(src, 'database', 'ordio.db'), path.join(src, 'server', 'database', 'ordio.db'),
      path.join(src, 'order-studio.db'), path.join(src, 'data', 'order-studio.db'), path.join(src, 'server', 'data', 'order-studio.db')];
    const dbFile = candidates.find((c) => c.endsWith('.db') && fs.existsSync(c) && fs.statSync(c).isFile());
    if (!dbFile) return res.status(404).json({ error: 'No ordio.db / order-studio.db found in that folder' });
    if (path.resolve(dbFile) === path.resolve(DB_PATH)) return res.status(400).json({ error: 'That is the database already in use' });
    const dbDir = path.dirname(dbFile);
    const uploadDirs = [path.join(dbDir, 'uploads'), path.join(path.dirname(dbDir), 'uploads')].filter((d) => fs.existsSync(d));

    // keep a backup of the current database
    db.close();
    for (const ext of ['', '-wal', '-shm']) {
      if (fs.existsSync(DB_PATH + ext)) fs.renameSync(DB_PATH + ext, `${DB_PATH}.backup-${Date.now()}${ext}`);
    }
    fs.copyFileSync(dbFile, DB_PATH);
    for (const ext of ['-wal', '-shm']) if (fs.existsSync(dbFile + ext)) fs.copyFileSync(dbFile + ext, DB_PATH + ext);
    let files = 0;
    for (const dir of uploadDirs) {
      fs.cpSync(dir, UPLOADS_DIR, { recursive: true, force: true });
      files += fs.readdirSync(dir, { recursive: true }).length;
    }
    await db.reopen();
    const count = (await db.get('SELECT COUNT(*) AS c FROM projects')).c;
    res.json({ ok: true, projects: count, files });
  } catch (e) {
    try { await db.reopen(); } catch { /* ignore */ }
    res.status(500).json({ error: e.message });
  }
});

/* ── Claude Desktop (MCP) connection ─────────────────────── */
const os = require('os');
const claudeConfigPath = () => {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Claude', 'claude_desktop_config.json');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  return path.join(os.homedir(), '.config', 'Claude', 'claude_desktop_config.json');
};
const mcpEntry = () => {
  const { DATA_DIR } = require('../paths');
  const script = process.env.ORDER_STUDIO_MCP_SCRIPT || path.join(__dirname, '..', '..', 'mcp', 'server.js');
  const exe = process.env.ORDER_STUDIO_EXE;
  if (exe) return { command: exe, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', ORDER_STUDIO_DATA: DATA_DIR, ORDER_STUDIO_EXE: exe } };
  return { command: 'node', args: [script], env: { ORDER_STUDIO_DATA: DATA_DIR } };
};
const readClaudeConfig = () => { try { return JSON.parse(fs.readFileSync(claudeConfigPath(), 'utf8')); } catch { return null; } };

router.get('/mcp', (req, res) => {
  const file = claudeConfigPath();
  const cfg = readClaudeConfig();
  const entry = mcpEntry();
  const current = cfg?.mcpServers?.['order-studio'];
  res.json({
    configPath: file,
    claudeInstalled: fs.existsSync(path.dirname(file)),
    connected: !!current,
    upToDate: !!current && JSON.stringify(current) === JSON.stringify(entry),
    snippet: { mcpServers: { 'order-studio': entry } },
  });
});

router.post('/mcp/install', (req, res) => {
  try {
    const file = claudeConfigPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let cfg = {};
    if (fs.existsSync(file)) {
      const text = fs.readFileSync(file, 'utf8');
      try { cfg = text.trim() ? JSON.parse(text) : {}; } catch { return res.status(400).json({ error: 'Claude config file is not valid JSON — fix it or add the snippet by hand.' }); }
      fs.copyFileSync(file, file + '.bak');
    }
    cfg.mcpServers = { ...(cfg.mcpServers || {}), 'order-studio': mcpEntry() };
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2));
    res.json({ ok: true, configPath: file });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/mcp/uninstall', (req, res) => {
  try {
    const file = claudeConfigPath();
    const cfg = readClaudeConfig();
    if (cfg?.mcpServers?.['order-studio']) {
      delete cfg.mcpServers['order-studio'];
      fs.writeFileSync(file, JSON.stringify(cfg, null, 2));
    }
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
