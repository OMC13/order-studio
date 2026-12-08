// Bundles the MCP server (and its dependencies) into one file that runs with OrderStudio.exe in Node mode.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const esbuild = createRequire(path.join(root, 'client', 'package.json'))('esbuild');
await esbuild.build({
  entryPoints: [path.join(root, 'mcp', 'server.js')],
  outfile: path.join(root, 'mcp', 'dist', 'order-studio-mcp.cjs'),
  bundle: true, platform: 'node', target: 'node20', format: 'cjs', logLevel: 'warning',
});
console.log('MCP bundled → mcp/dist/order-studio-mcp.cjs');
