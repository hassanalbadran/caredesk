'use strict';
// electron-builder afterPack hook: writes Doctor/install-manifest.json = every file of the packed app with its size, so CareDesk Doctor can detect a
// missing/truncated file exactly (instead of guessing which Electron runtime files exist in a given Electron version).
const fs = require('fs'); const path = require('path');
const SKIP = [/^Doctor[\\/]/i, /^data[\\/]/i, /^Uninstall/i];
function walk(dir, base, out) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); const rel = path.relative(base, p).replace(/\\/g, '/'); if (SKIP.some((r) => r.test(rel))) continue; if (e.isDirectory()) walk(p, base, out); else out.push({ p: rel, s: fs.statSync(p).size }); } return out; }
exports.default = async function afterPack(context) {
  const dir = context.appOutDir; const files = walk(dir, dir, []).filter((f) => f.s > 0);
  const dest = path.join(dir, 'Doctor'); fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, 'install-manifest.json'), JSON.stringify({ version: context.packager.appInfo.version, files }));
  console.log('Doctor install-manifest.json:', files.length, 'files');
};
