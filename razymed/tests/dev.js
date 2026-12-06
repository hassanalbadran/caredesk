// خادم تطوير: يحاكي Cloudflare Pages (static + Functions) ويحاكي Google Apps Script بتشغيل gas/Code.gs الحقيقي على جداول في الذاكرة.
// التشغيل: node tests/dev.js [port]   — متغيرات الاختبار: كلمة المرور = test-pass
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), PORT = Number(process.argv[2] || 8788), BASE = 'http://localhost:' + PORT;

// ---------- Google stubs ----------
function makeSheet(name, id) {
  const s = { name, id, rows: [], rtl: false };
  const grow = (r, c) => { while (s.rows.length < r) s.rows.push([]); s.rows.forEach((x) => { while (x.length < c) x.push(''); }); };
  s.getLastRow = () => s.rows.length;
  s.getRange = (r, c, n = 1, m = 1) => { const R = { getValues: () => { grow(r + n - 1, c + m - 1); return s.rows.slice(r - 1, r - 1 + n).map((x) => x.slice(c - 1, c - 1 + m)); }, setValues: (v) => { grow(r + n - 1, c + m - 1); v.forEach((row, i) => row.forEach((val, j) => { s.rows[r - 1 + i][c - 1 + j] = val; })); return R; }, getValue: () => { grow(r, c); return s.rows[r - 1][c - 1]; }, setValue: (v) => { grow(r, c); s.rows[r - 1][c - 1] = v; return R; }, setFontWeight: () => R, setNumberFormat: () => R }; return R; };
  s.appendRow = (a) => { s.rows.push(a.slice()); }; s.deleteRow = (r) => { s.rows.splice(r - 1, 1); }; s.clear = () => { s.rows = []; };
  s.getMaxRows = () => 1000; s.setFrozenRows = () => {}; s.setRightToLeft = (v) => { s.rtl = v; }; s.getSheetId = () => id; return s;
}
const book = { sheets: [], getSheetByName: (n) => book.sheets.find((x) => x.name === n) || null, insertSheet: (n) => { const s = makeSheet(n, book.sheets.length + 1); book.sheets.push(s); return s; }, getUrl: () => 'https://docs.google.com/spreadsheets/d/TEST/edit' };
const props = {};
const sandbox = { console, Logger: { log: (m) => console.log('[GAS]', m) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  SpreadsheetApp: { openById: () => book },
  Utilities: { getUuid: () => crypto.randomUUID(), formatDate: () => new Date().toISOString().slice(0, 16).replace('T', ' ') },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
  ScriptApp: { getService: () => ({ getUrl: () => BASE + '/gas' }) } };
vm.createContext(sandbox); vm.runInContext(fs.readFileSync(path.join(ROOT, 'gas/Code.gs'), 'utf8') + ';this.doPost=doPost;this.doGet=doGet;this.setup=setup;', sandbox);
sandbox.setup();

// ---------- Pages emulation ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
async function assets(req) {
  let p = new URL(req.url).pathname; if (p.endsWith('/')) p += 'index.html';
  if (p.endsWith('.html') && !p.endsWith('/index.html')) return new Response(null, { status: 308, headers: { location: p.slice(0, -5) } }); // سلوك Pages: روابط نظيفة
  if (!path.extname(p) && fs.existsSync(path.join(PUB, p + '.html'))) p += '.html';
  let f = path.join(PUB, p); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) return new Response('not found', { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' } });
}
const env = { GAS_URL: BASE + '/gas', ADMIN_PASSWORD: 'test-pass', SESSION_SECRET: 'sess-secret-for-tests', ASSETS: { fetch: (r) => assets(r instanceof Request ? r : new Request(String(r.href || r))) } };
const mods = {}; const load = async (f) => mods[f] || (mods[f] = await import(pathToFileURL(path.join(ROOT, 'functions', f)).href + '?t=' + Date.now()));
http.createServer(async (rq, rs) => {
  const chunks = []; for await (const c of rq) chunks.push(c); const body = Buffer.concat(chunks), url = new URL(rq.url, BASE);
  const send = async (resp) => { const h = {}; resp.headers.forEach((v, k) => { h[k] = v; }); const sc = resp.headers.getSetCookie ? resp.headers.getSetCookie() : []; if (sc.length) h['set-cookie'] = sc; rs.writeHead(resp.status, h); rs.end(Buffer.from(await resp.arrayBuffer())); };
  try {
    if (url.pathname === '/gas') { // GAS web app
      if (rq.method === 'GET') return rs.end(sandbox.doGet().t);
      const out = sandbox.doPost({ postData: { contents: body.toString('utf8') } }); rs.writeHead(200, { 'content-type': 'application/json' }); return rs.end(out.t);
    }
    const req = new Request(url.href, { method: rq.method, headers: rq.headers, body: ['GET', 'HEAD'].includes(rq.method) ? undefined : body });
    const ctx = { request: req, env: { ...env, ...(process.env.NOKEY ? {} : { GAS_KEY: props.API_KEY }) }, params: {} };
    if (url.pathname.startsWith('/api/')) { const m = await load('api/[[path]].js'); ctx.params.path = url.pathname.slice(5).split('/'); return send(await m.onRequest(ctx)); }
    if (url.pathname.startsWith('/f/')) { const m = await load('f/[slug].js'); ctx.params.slug = url.pathname.slice(3); return send(await m.onRequest(ctx)); }
    return send(await assets(req));
  } catch (e) { console.error(e); rs.writeHead(500); rs.end(String(e.stack)); }
}).listen(PORT, () => console.log('dev on', BASE));
module.exports = { props, book };
