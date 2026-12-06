// صفحة الاستبيان /f/<slug>: تُحقن فيها بيانات المعاينة (العنوان والوصف والشعار) لتظهر عند مشاركة الرابط، وتُضمَّن بيانات الفورم لسرعة الفتح
import { gas, SLUG } from '../_lib.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const page = (html, status, extra = {}) => new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=30', ...extra } });

// Pages يحوّل /form.html إلى /form (308)؛ نتبع التحويل يدوياً لأن ASSETS.fetch لا يتبعه
async function template(env, url) {
  let r = await env.ASSETS.fetch(new URL('/form.html', url));
  for (let i = 0; i < 2 && r.status >= 300 && r.status < 400 && r.headers.get('location'); i++) r = await env.ASSETS.fetch(new URL(r.headers.get('location'), url));
  return r.text();
}

export async function onRequest({ request, env, params }) {
  const slug = String(params.slug || '').toLowerCase(), url = new URL(request.url);
  const tpl = await template(env, url);
  let form = null, site = { name: 'الرازي ميد', ver: '0' }, boot = {};
  if (SLUG.test(slug)) {
    try { const [f, s] = await Promise.all([gas(env, { op: 'form', slug }), gas(env, { op: 'site' }).catch(() => null)]); form = f.form; if (s) site = s; }
    catch (e) { boot.error = e.message; }
  }
  const title = form ? form.title : (boot.error ? 'الرازي ميد' : 'الرابط غير متاح'), caption = form ? form.caption : '';
  const img = `${url.origin}/api/logo?v=${encodeURIComponent(site.ver || '0')}`;
  const head = `<title>${esc(title)}</title><meta name="description" content="${esc(caption || site.name)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(site.name)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(caption)}">
<meta property="og:url" content="${esc(url.origin + '/f/' + slug)}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="512"><meta property="og:image:height" content="512"><meta property="og:locale" content="ar_IQ">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(caption)}"><meta name="twitter:image" content="${esc(img)}">
<link rel="icon" href="/api/logo?v=${encodeURIComponent(site.ver || '0')}">`;
  boot.form = form; boot.ver = site.ver || '0'; boot.slug = slug;
  const data = JSON.stringify(boot).replace(/</g, '\\u003c');
  const html = tpl.replace('<!--HEAD-->', () => head).replace('<!--BOOT-->', () => data);
  return page(html, form || boot.error ? 200 : 404, form || boot.error ? {} : { 'cache-control': 'no-store' });
}
