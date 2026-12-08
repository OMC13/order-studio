// Packages Order Studio for Windows x64 → dist/Order Studio/OrderStudio.exe
// Works from Windows, Linux or macOS (icon & version info are written with resedit, no Wine needed).
import { packager } from '@electron/packager';
import * as ResEdit from 'resedit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const out = path.join(root, 'dist');
fs.rmSync(path.join(out, 'Order Studio'), { recursive: true, force: true });

const keep = [/^\/package\.json$/, /^\/electron(\/|$)/, /^\/server(\/|$)/, /^\/assets(\/|$)/, /^\/client$/, /^\/client\/dist(\/|$)/, /^\/node_modules(\/|$)/];
const [dir] = await packager({
  dir: root,
  out,
  platform: 'win32',
  arch: 'x64',
  name: 'Order Studio',
  executableName: 'OrderStudio',
  appVersion: pkg.version,
  overwrite: true,
  prune: true,
  asar: { unpackDir: '{node_modules/multer}' },
  ignore: (p) => p !== '' && !keep.some((r) => r.test(p)) || /^\/server\/data(\/|$)/.test(p),
  win32metadata: { CompanyName: 'Omar Chereef', ProductName: 'Order Studio', FileDescription: 'Order Studio' },
});

// Only a few Chromium UI languages are needed (saves ~45 MB)
const loc = path.join(dir, 'locales');
for (const f of fs.readdirSync(loc)) if (!/^(en-US|en-GB|ar|fr)\.pak$/.test(f)) fs.rmSync(path.join(loc, f));

// Icon + version info inside the .exe
const exePath = path.join(dir, 'OrderStudio.exe');
const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);
const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(root, 'assets', 'icon.ico')));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const groupId = groups.length ? groups[0].id : 1;
const lang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map((i) => i.data));
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
const [a, b, c] = pkg.version.split('.').map(Number);
vi.setFileVersion(a, b, c, 0, 1033);
vi.setProductVersion(a, b, c, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  ProductName: 'Order Studio', FileDescription: 'Order Studio', CompanyName: 'Omar Chereef',
  LegalCopyright: `© ${new Date().getFullYear()} Omar Chereef`, OriginalFilename: 'OrderStudio.exe', InternalName: 'OrderStudio',
});
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));

const final = path.join(out, 'Order Studio');
if (dir !== final) fs.renameSync(dir, final);

// MCP server for Claude Desktop — a single bundled file, outside app.asar
const mcpOut = path.join(final, 'resources', 'mcp');
fs.mkdirSync(mcpOut, { recursive: true });
fs.copyFileSync(path.join(root, 'mcp', 'dist', 'order-studio-mcp.cjs'), path.join(mcpOut, 'order-studio-mcp.cjs'));
console.log('Packaged →', final);
