'use strict';
// electron-builder, plus: test (pre-release) versions get the purple icon everywhere Windows shows one
const { version } = require('../package.json');
const args = ['--win', '--x64', '--publish', 'never'];
if (version.includes('-')) for (const k of ['win.icon', 'nsis.installerIcon', 'nsis.uninstallerIcon', 'nsis.installerHeaderIcon']) args.push(`-c.${k}=build/nightly/icon.ico`);
const r = require('child_process').spawnSync(process.execPath, [require.resolve('electron-builder/cli.js'), ...args], { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);
