const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./database/db');

const clientsRouter = require('./routes/clients');
const projectsRouter = require('./routes/projects');
const tasksRouter = require('./routes/tasks');
const financeRouter = require('./routes/finance');
const dashboardRouter = require('./routes/dashboard');
const uploadRouter = require('./routes/upload');
const projectLinksRouter = require('./routes/projectLinks');
const projectFilesRouter = require('./routes/projectFiles');
const customSortsRouter = require('./routes/customSorts');
const clientCustomSortsRouter = require('./routes/clientCustomSorts');
const toolbarConfigsRouter = require('./routes/toolbarConfigs');
const systemRouter = require('./routes/system');
const notesRouter = require('./routes/notes');
const boardsRouter = require('./routes/boards');
const invoicesRouter = require('./routes/invoices');
const settingsRouter = require('./routes/settings');
const workspacesRouter = require('./routes/workspaces');
const modulesRouter = require('./routes/modules');
const events = require('./events');
const { UPLOADS_DIR } = require('./paths');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Any successful write → tell open windows to refresh (MCP / other windows stay in sync)
app.get('/api/events', events.subscribe);
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET') res.on('finish', () => { if (res.statusCode < 400) events.changed(req.get('x-order-studio-source') || 'app'); });
  next();
});

// Uploaded files
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

// API
app.use('/api/clients', clientsRouter.router);
app.use('/api/projects', projectsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/finance', financeRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/project-links', projectLinksRouter);
app.use('/api/project-files', projectFilesRouter);
app.use('/api/custom-sorts', customSortsRouter);
app.use('/api/client-custom-sorts', clientCustomSortsRouter);
app.use('/api/toolbar-configs', toolbarConfigsRouter);
app.use('/api/system', systemRouter);
app.use('/api/notes', notesRouter);
app.use('/api/boards', boardsRouter);
app.use('/api/invoices', invoicesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/workspaces', workspacesRouter);
app.use('/api', modulesRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Order Studio API is running' });
});

// Serve the built interface (npm start) so the whole app runs on one port
const distDir = process.env.ORDER_STUDIO_UI || path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }));
  app.use(express.static(distDir));
  app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

// Start the server. Used by `npm start` and by the desktop app (electron/main.js).
function start(port = PORT, host = '127.0.0.1') {
  const workspaces = require('./workspaces');
  db.setPath(workspaces.dbPathOf(workspaces.read().active));
  return db.initialize().then(() => new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => {
      // let the MCP server (and other tools) find us
      try { require('fs').writeFileSync(require('path').join(require('./paths').DATA_DIR, 'runtime.json'), JSON.stringify({ port, pid: process.pid, at: Date.now() })); } catch { /* ignore */ }
      resolve(server);
    });
    server.on('error', reject);
  }));
}

if (require.main === module) {
  start(PORT, process.env.HOST || '127.0.0.1')
    .then(() => console.log(`\n  ◆ Order Studio is running → http://localhost:${PORT}\n`))
    .catch((err) => { console.error('Failed to start:', err); process.exit(1); });
}

module.exports = { app, start };
