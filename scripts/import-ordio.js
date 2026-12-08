// Copies your existing Ordio data (database + uploaded images/files) into Order Studio.
// Usage:  npm run import-ordio                → looks for ../Ordio
//         npm run import-ordio -- "D:\path\to\Ordio" --force
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const force = args.includes('--force');
const given = args.find(a => !a.startsWith('--'));
// Looks next to Order Studio (../Ordio) or in the parent folder (if Order Studio sits inside Ordio)
const candidates = given ? [given] : [path.join(__dirname, '..', '..', 'Ordio'), path.join(__dirname, '..', '..')];
const source = path.resolve(candidates.find(c => fs.existsSync(path.join(c, 'server', 'database', 'ordio.db'))) || candidates[0]);
const root = path.join(__dirname, '..');

const srcDb = path.join(source, 'server', 'database', 'ordio.db');
const srcUploads = path.join(source, 'server', 'uploads');
const { DATA_DIR: dstDir, DB_PATH: dstDb, UPLOADS_DIR: dstUploads } = require('../server/paths');

if (!fs.existsSync(srcDb)) {
  console.error(`✗ Could not find the Ordio database at:\n  ${srcDb}\nPass the Ordio folder path:  npm run import-ordio -- "D:\\path\\to\\Ordio"`);
  process.exit(1);
}
if (fs.existsSync(dstDb) && !force) {
  console.error('✗ Order Studio already has a database. Re-run with --force to replace it (a backup is kept).');
  process.exit(1);
}
fs.mkdirSync(dstDir, { recursive: true });
if (fs.existsSync(dstDb)) fs.copyFileSync(dstDb, dstDb + '.backup-' + Date.now());
fs.copyFileSync(srcDb, dstDb);
console.log('✓ Database imported');

if (fs.existsSync(srcUploads)) {
  fs.cpSync(srcUploads, dstUploads, { recursive: true, force: true });
  console.log('✓ Uploads (client photos, project covers, files) imported');
}
console.log('\nDone. Start the app with:  npm start');
