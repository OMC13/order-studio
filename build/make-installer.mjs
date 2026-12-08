// Builds dist/OrderStudio-Setup-<version>-x64.exe with NSIS
// (makensis must be installed — Windows: "choco install nsis" / Linux: "apt install nsis").
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const src = path.join(root, 'dist', 'Order Studio');
const out = path.join(root, 'dist', `OrderStudio-Setup-${pkg.version}-x64.exe`);
const bins = ['makensis', 'C:\\Program Files (x86)\\NSIS\\makensis.exe', 'C:\\Program Files\\NSIS\\makensis.exe'];
const bin = bins.slice(1).find((b) => fs.existsSync(b)) || 'makensis';
execFileSync(bin, ['-V2', `-DVERSION=${pkg.version}`, `-DSRC=${src}`, `-DOUT=${out}`, path.join(root, 'build', 'installer.nsi')], { stdio: 'inherit' });
console.log('Installer →', out);
