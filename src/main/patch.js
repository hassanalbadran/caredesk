'use strict';
// Light updates: when only the app code changed (same Electron/installer "shell"), download just app.asar (a few MB) instead of the whole installer.
// The release carries an asset  CareDesk-<ver>-patch-<shell8>.asar ; <shell8> must equal this build's config/shell.json (see scripts/make-shell.js).
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const NAME = /^CareDesk-(\d+\.\d+\.\d+)-patch-([0-9a-f]{8})\.asar$/;
function pickPatch(assets, shell) { // -> {url,size,digest,version} | null (needs the sha256 that GitHub publishes for the asset)
  const a = (assets || []).find((x) => NAME.test(x.name || '')); if (!a || !shell) return null; const m = a.name.match(NAME);
  const digest = String(a.digest || '').replace(/^sha256:/, ''); if (m[2] !== shell || !/^[0-9a-f]{64}$/.test(digest) || !(a.size > 1e5)) return null;
  return { url: a.browser_download_url, size: a.size, digest, version: m[1] };
}
function verifyAsar(buf, want) { // header sanity (asar starts with a 4-byte pickle size = 4) + exact size + sha256
  if (!buf || buf.length < 1e5 || buf.readUInt32LE(0) !== 4) return false; if (want.size && buf.length !== want.size) return false;
  return crypto.createHash('sha256').update(buf).digest('hex') === want.digest;
}
function bumpManifest(text, version, asarSize) { // keep CareDesk Doctor's install-manifest in step with the new app.asar
  try { const m = JSON.parse(text); m.version = version; for (const f of m.files || []) if (/^resources\/app\.asar$/i.test(f.p)) f.s = asarSize; return JSON.stringify(m); } catch { return null; }
}
const q = (p) => { if (/["\r\n]/.test(p)) throw new Error('BAD_PATH'); return '"' + String(p).replace(/%/g, '%%') + '"'; };
// Windows cannot overwrite a running app.asar, so a tiny script waits for the app to exit, keeps app.asar.bak, swaps the files and (optionally) restarts.
function makeScript({ src, target, manSrc, manTarget, exe, run }) {
  return ['@echo off', 'set n=0', ':retry', `copy /y ${q(target)} ${q(target + '.bak')} >nul 2>&1`, `move /y ${q(src)} ${q(target)} >nul 2>&1`, 'if not errorlevel 1 goto done', 'set /a n+=1', 'if %n% GEQ 60 goto fail', 'ping -n 2 127.0.0.1 >nul', 'goto retry', ':done',
    manSrc ? `move /y ${q(manSrc)} ${q(manTarget)} >nul 2>&1` : 'rem no manifest', run ? `start "" ${q(exe)}` : 'rem no restart', ':fail', '(goto) 2>nul & del "%~f0"', ''].join('\r\n');
}
const writable = (dir) => { try { fs.accessSync(dir, fs.constants.W_OK); return true; } catch { return false; } };
module.exports = { pickPatch, verifyAsar, bumpManifest, makeScript, writable, NAME };
