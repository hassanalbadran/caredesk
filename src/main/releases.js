'use strict';
// Which GitHub release should this PC get? 'stable' never sees pre-releases; 'all' takes the newest of everything.
function cmpVer(a, b) { const sp = (v) => { const [core, pre] = String(v).replace(/^v/, '').split('-'); return { c: core.split('.').map(Number), p: pre ? pre.split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x)) : null }; }; const A = sp(a), B = sp(b); for (let i = 0; i < 3; i++) { const d = (A.c[i] || 0) - (B.c[i] || 0); if (d) return d > 0 ? 1 : -1; } if (!A.p && !B.p) return 0; if (!A.p) return 1; if (!B.p) return -1; for (let i = 0; i < Math.max(A.p.length, B.p.length); i++) { const x = A.p[i], y = B.p[i]; if (x === y) continue; if (x === undefined) return -1; if (y === undefined) return 1; if (typeof x === 'number' && typeof y === 'number') return x > y ? 1 : -1; return String(x) > String(y) ? 1 : -1; } return 0; }

const isPre = (v) => String(v).includes('-');
// desktop releases only: a "v1.2.3[-x]" tag that ships an installer (the Android apps publish their own releases in the same repo)
function pickRelease(list, channel) {
  const ok = (list || []).filter((r) => r && !r.draft && /^v\d+\.\d+\.\d+(-[\w.]+)?$/.test(r.tag_name || '') && (r.assets || []).some((a) => /\.exe$/i.test(a.name))
    && (channel === 'all' || (!r.prerelease && !isPre(r.tag_name))));
  return ok.sort((x, y) => cmpVer(y.tag_name, x.tag_name))[0] || null;
}
module.exports = { cmpVer, pickRelease, isPre };
