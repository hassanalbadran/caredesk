'use strict';
// Writes config/shell.json = fingerprint of everything an asar-only patch CANNOT change (Electron version, packaging config, installer script, Doctor, dependencies).
// Same fingerprint on the installed app and on the new release => the small patch is allowed, otherwise the full installer is used.
const fs = require('fs'), path = require('path'), crypto = require('crypto'); const root = path.join(__dirname, '..'); const pkg = require('../package.json');
const h = crypto.createHash('sha256'); h.update(String(pkg.devDependencies && pkg.devDependencies.electron)); h.update(JSON.stringify(pkg.build)); h.update(JSON.stringify(pkg.dependencies));
for (const f of ['build/installer.nsh', 'build/icon.ico', 'scripts/after-pack.js']) { try { h.update(fs.readFileSync(path.join(root, f))); } catch { /* optional */ } }
(function walk(d) { let es = []; try { es = fs.readdirSync(path.join(root, d), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)); } catch { return; } for (const e of es) { const rel = d + '/' + e.name; if (e.isDirectory()) walk(rel); else h.update(rel).update(fs.readFileSync(path.join(root, rel))); } })('doctor');
const shell = h.digest('hex').slice(0, 8); fs.writeFileSync(path.join(root, 'config/shell.json'), JSON.stringify({ shell })); console.log('shell', shell);
