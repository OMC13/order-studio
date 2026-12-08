// Workspaces: separate spaces (Freelance, Content creator, Small business, custom…).
// Each workspace has its own database file, so their data never mixes. The registry lives in data/workspaces.json.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, DB_PATH } = require('./paths');

const FILE = path.join(DATA_DIR, 'workspaces.json');
const DIR = path.join(DATA_DIR, 'workspaces');

const DEFAULT = { active: 'main', list: [{ id: 'main', name: 'Freelance', template: 'freelance', icon: 'briefcase', color: 'indigo', modules: null, labels: {} }] };

const read = () => {
  try {
    const r = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!Array.isArray(r.list) || !r.list.length) return structuredClone(DEFAULT);
    if (!r.list.some((w) => w.id === r.active)) r.active = r.list[0].id;
    return r;
  } catch { return structuredClone(DEFAULT); }
};
const write = (r) => fs.writeFileSync(FILE, JSON.stringify(r, null, 2));
const dbPathOf = (id) => (id === 'main' ? DB_PATH : path.join(DIR, `${id}.db`));
const active = () => { const r = read(); return r.list.find((w) => w.id === r.active); };

function create(data) {
  const r = read();
  fs.mkdirSync(DIR, { recursive: true });
  const ws = {
    id: crypto.randomBytes(5).toString('hex'), name: String(data.name || 'Workspace').slice(0, 60), template: data.template || 'custom',
    icon: data.icon || 'layers', color: data.color || 'indigo', modules: Array.isArray(data.modules) ? data.modules : null, labels: data.labels || {},
  };
  r.list.push(ws);
  write(r);
  return ws;
}
function update(id, data) {
  const r = read();
  const ws = r.list.find((w) => w.id === id);
  if (!ws) throw Object.assign(new Error('Workspace not found'), { status: 404 });
  for (const k of ['name', 'icon', 'color', 'modules', 'labels', 'template']) if (data[k] !== undefined) ws[k] = data[k];
  write(r);
  return ws;
}
function remove(id) {
  const r = read();
  if (id === 'main') throw Object.assign(new Error('The first workspace cannot be deleted'), { status: 400 });
  r.list = r.list.filter((w) => w.id !== id);
  if (r.active === id) r.active = 'main';
  write(r);
  // keep the database file as a backup (renamed), never delete user data silently
  const f = dbPathOf(id);
  for (const ext of ['', '-wal', '-shm']) if (fs.existsSync(f + ext)) fs.renameSync(f + ext, `${f}.deleted-${Date.now()}${ext}`);
  return r;
}
function reorder(ids) {
  const r = read();
  r.list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  write(r);
  return r;
}
function setActive(id) {
  const r = read();
  if (!r.list.some((w) => w.id === id)) throw Object.assign(new Error('Workspace not found'), { status: 404 });
  r.active = id;
  write(r);
  return r;
}

module.exports = { read, write, create, update, remove, reorder, setActive, active, dbPathOf };
