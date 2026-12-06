// كل واجهات الموقع: عامة (form/submit/logo/site/health) وإدارية (login + admin/*)
import { json, gas, makeSession, checkSession, passwordOk, cookie, sameOrigin, SLUG } from '../_lib.js';

const ADMIN_OPS = { forms: 1, formGet: 1, formSave: 1, formDelete: 1, results: 1, respDelete: 1, mirror: 1, settingsGet: 1, settingsSave: 1 };
const ERR_STATUS = { AUTH: 502, NOT_FOUND: 404, SLUG_TAKEN: 409, CLOSED: 403 };

export async function onRequest({ request, env, params }) {
  const path = [].concat(params.path || []).join('/'), method = request.method, url = new URL(request.url);
  const secure = url.protocol === 'https:';
  try {
    // ---------- عامة ----------
    if (path === 'health') {
      const r = { configured: !!(env.GAS_URL && env.GAS_KEY), admin: !!(env.ADMIN_PASSWORD && env.SESSION_SECRET), gas: 'unknown' };
      if (r.configured) { try { await gas(env, { op: 'site' }); r.gas = 'ok'; } catch (e) { r.gas = e.message; } }
      return json(r);
    }
    if (path === 'site' && method === 'GET') { const s = await gas(env, { op: 'site' }); return json({ name: s.name, hasLogo: s.hasLogo, ver: s.ver }, 200, { 'cache-control': 'public, max-age=60' }); }
    if (path === 'logo' && method === 'GET') {
      const s = await gas(env, { op: 'logo' }); const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(s.data || '');
      if (!m) return Response.redirect(url.origin + '/assets/mark.svg', 302);
      const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      return new Response(bin, { headers: { 'content-type': m[1], 'cache-control': url.searchParams.get('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=300' } });
    }
    if (path === 'form' && method === 'GET') {
      const slug = url.searchParams.get('slug') || ''; if (!SLUG.test(slug)) return json({ err: 'NOT_FOUND' }, 404);
      const r = await gas(env, { op: 'form', slug }); return r.form ? json({ form: r.form }) : json({ err: 'NOT_FOUND' }, 404);
    }
    if (path === 'submit' && method === 'POST') {
      const raw = await request.text(); if (raw.length > 60000) return json({ ok: false, err: 'TOO_BIG' }, 413);
      let b; try { b = JSON.parse(raw); } catch (e) { return json({ ok: false, err: 'BAD_JSON' }, 400); }
      if (!SLUG.test(String(b.slug || ''))) return json({ ok: false, err: 'NOT_FOUND' }, 404);
      if (b.hp) return json({ ok: true, msg: 'تم' }); // فخ للروبوتات
      try { const r = await gas(env, { op: 'submit', slug: b.slug, a: b.a && typeof b.a === 'object' ? b.a : {} }); return json({ ok: true, msg: r.msg }); }
      catch (e) { if (e.extra && e.extra.q !== undefined || ['CLOSED', 'NOT_FOUND', 'TOO_BIG'].includes(e.message)) return json({ ok: false, err: e.message, q: e.extra && e.extra.q }, 200); throw e; }
    }

    // ---------- الدخول ----------
    if (path === 'login' && method === 'POST') {
      if (!sameOrigin(request)) return json({ ok: false, err: 'ORIGIN' }, 403);
      let b = {}; try { b = await request.json(); } catch (e) { /* empty */ }
      if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return json({ ok: false, err: 'NOT_CONFIGURED' }, 500);
      if (!(await passwordOk(env, b.password))) { await new Promise((r) => setTimeout(r, 700)); return json({ ok: false, err: 'BAD' }, 401); }
      return json({ ok: true }, 200, { 'set-cookie': cookie(await makeSession(env), 14 * 86400, secure) });
    }
    if (path === 'logout') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0, secure) });
    if (path === 'me') return json({ ok: await checkSession(env, request) });

    // ---------- الإدارة (كوكي صالح + نفس الأصل) ----------
    if (path.startsWith('admin/')) {
      const op = path.slice(6); if (!ADMIN_OPS[op]) return json({ ok: false, err: 'BAD_OP' }, 404);
      if (!(await checkSession(env, request))) return json({ ok: false, err: 'LOGIN' }, 401);
      if (method !== 'GET' && !sameOrigin(request)) return json({ ok: false, err: 'ORIGIN' }, 403);
      let b = {}; if (method === 'POST') { const raw = await request.text(); if (raw.length > 400000) return json({ ok: false, err: 'TOO_BIG' }, 413); try { b = JSON.parse(raw); } catch (e) { return json({ ok: false, err: 'BAD_JSON' }, 400); } }
      else for (const [k, v] of url.searchParams) b[k] = v;
      delete b.k; delete b.op;
      const r = await gas(env, { ...b, op }); delete r.ok; return json({ ok: true, ...r });
    }
    return json({ ok: false, err: 'NOT_FOUND' }, 404);
  } catch (e) {
    const m = String(e.message || e);
    return json({ ok: false, err: m }, ERR_STATUS[m] || (m === 'NOT_CONFIGURED' || m === 'GAS_BAD_RESPONSE' ? 503 : 500));
  }
}
