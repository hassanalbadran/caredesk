'use strict';
const test = require('node:test'); const assert = require('node:assert'); const crypto = require('crypto'); const fs = require('fs'); const os = require('os'); const path = require('path');
const P = require('../src/main/patch');
const asar = (n = 2e5) => { const b = Buffer.alloc(n, 7); b.writeUInt32LE(4, 0); return b; };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

test('pickPatch: only a matching shell, a published sha256 and a sane size are accepted', () => {
  const b = asar(); const a = { name: 'CareDesk-1.2.1-patch-68ccf48f.asar', browser_download_url: 'https://github.com/x/y/releases/download/v1.2.1/p.asar', size: b.length, digest: 'sha256:' + sha(b) };
  assert.deepStrictEqual(P.pickPatch([{ name: 'CareDesk-Setup-1.2.1.exe' }, a], '68ccf48f'), { url: a.browser_download_url, size: b.length, digest: sha(b), version: '1.2.1' });
  assert.strictEqual(P.pickPatch([a], 'deadbeef'), null); assert.strictEqual(P.pickPatch([a], ''), null); assert.strictEqual(P.pickPatch([{ ...a, digest: '' }], '68ccf48f'), null);
  assert.strictEqual(P.pickPatch([{ ...a, name: 'evil.asar' }], '68ccf48f'), null); assert.strictEqual(P.pickPatch([{ ...a, size: 10 }], '68ccf48f'), null); assert.strictEqual(P.pickPatch(undefined, '68ccf48f'), null);
});

test('verifyAsar: size, header and hash must all match', () => {
  const b = asar(); const want = { size: b.length, digest: sha(b) }; assert.ok(P.verifyAsar(b, want));
  const t = Buffer.from(b); t[500] ^= 1; assert.ok(!P.verifyAsar(t, want)); assert.ok(!P.verifyAsar(b, { ...want, size: 5 })); assert.ok(!P.verifyAsar(Buffer.alloc(2e5), { size: 2e5, digest: sha(Buffer.alloc(2e5)) }) ); assert.ok(!P.verifyAsar(Buffer.from('<html>login wall</html>'), want));
});

test('bumpManifest updates version and the app.asar size only', () => {
  const m = JSON.stringify({ version: '1.2.0', files: [{ p: 'resources/app.asar', s: 10 }, { p: 'CareDesk.exe', s: 99 }] });
  assert.deepStrictEqual(JSON.parse(P.bumpManifest(m, '1.2.1', 555)), { version: '1.2.1', files: [{ p: 'resources/app.asar', s: 555 }, { p: 'CareDesk.exe', s: 99 }] }); assert.strictEqual(P.bumpManifest('nope', '1', 1), null);
});

test('makeScript: waits and retries the swap, keeps a .bak, quotes paths, restarts only when asked, rejects quotes', () => {
  const s = P.makeScript({ src: 'C:\\Temp\\CareDesk-patch.asar', target: 'C:\\Users\\A B\\AppData\\Local\\Programs\\CareDesk\\resources\\app.asar', manSrc: 'C:\\Temp\\m.json', manTarget: 'C:\\x\\Doctor\\install-manifest.json', exe: 'C:\\x\\CareDesk.exe', run: true });
  assert.match(s, /copy \/y "C:\\Users\\A B\\.*app\.asar" ".*app\.asar\.bak"/); assert.match(s, /move \/y "C:\\Temp\\CareDesk-patch\.asar" ".*app\.asar"/); assert.match(s, /goto retry/); assert.match(s, /start "" "C:\\x\\CareDesk\.exe"/); assert.ok(s.indexOf('move /y "C:\\Temp\\m.json"') > s.indexOf(':done'));
  assert.ok(!/start ""/.test(P.makeScript({ src: 'a', target: 'b', exe: 'c', run: false }))); assert.match(P.makeScript({ src: 'a%b', target: 'b', exe: 'c' }), /a%%b/);
  assert.throws(() => P.makeScript({ src: 'a"b', target: 'b', exe: 'c' }), /BAD_PATH/);
});

test('writable: true for a temp dir, false for a missing one', () => { assert.ok(P.writable(os.tmpdir())); assert.ok(!P.writable(path.join(os.tmpdir(), 'nope-' + Date.now()))); });
