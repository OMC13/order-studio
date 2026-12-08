// Where Order Studio keeps its data. The desktop app sets ORDER_STUDIO_DATA to the
// user's AppData folder; in development it defaults to server/data.
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.ORDER_STUDIO_DATA || path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'order-studio.db');

for (const d of [DATA_DIR, UPLOADS_DIR, path.join(UPLOADS_DIR, 'project-files')]) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

// '/uploads/project-files/x.png' → absolute path inside UPLOADS_DIR (never outside it)
const uploadPath = (url = '') => {
  const rel = String(url).replace(/^\/?uploads\/?/, '');
  const abs = path.resolve(UPLOADS_DIR, rel);
  return abs.startsWith(path.resolve(UPLOADS_DIR)) ? abs : null;
};

module.exports = { DATA_DIR, UPLOADS_DIR, DB_PATH, uploadPath };
