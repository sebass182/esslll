// Two patterns with one cell per song: the cracks of the face, and the lead lines of the window.
import { rng, lerp } from './util.js';

function clip(poly, nx, ny, c) { // keep the side where nx*x + ny*y <= c
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function centroid(p) {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length], k = x0 * y1 - x1 * y0; a += k; x += (x0 + x1) * k; y += (y0 + y1) * k; }
  return Math.abs(a) < 1e-12 ? p[0].slice() : [x / (3 * a), y / (3 * a)];
}
function voronoi(sites, frame) {
  return sites.map((s, i) => {
    let p = frame;
    const near = sites.map((q, j) => [(q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2, j]).filter((e) => e[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, 26);
    for (const [, j] of near) { const q = sites[j], nx = q[0] - s[0], ny = q[1] - s[1]; p = clip(p, nx, ny, (q[0] ** 2 + q[1] ** 2 - s[0] ** 2 - s[1] ** 2) / 2); if (p.length < 3) break; }
    return p;
  });
}
function relax(sites, frame, n) { let c = voronoi(sites, frame); for (let k = 0; k < n; k++) { sites = c.map((p, i) => (p.length > 2 ? centroid(p) : sites[i])); c = voronoi(sites, frame); } return { sites, cells: c }; }

export const WIN = { w: 1.9, h: 7.7 };
export function lancet(w = WIN.w, h = WIN.h, pad = 0) { // pointed arch, origin at the middle of the sill
  const r = w, rise = r * Math.sin(Math.PI / 3), y0 = h - rise, p = [[-w / 2 - pad, -pad], [w / 2 + pad, -pad]], n = 9;
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 3); p.push([-w / 2 + (r + pad) * Math.cos(a), y0 + (r + pad) * Math.sin(a)]); }
  for (let i = n - 1; i >= 0; i--) { const a = (i / n) * (Math.PI / 3); p.push([w / 2 - (r + pad) * Math.cos(a), y0 + (r + pad) * Math.sin(a)]); }
  return p;
}

export function faceCells(n) { // photo coordinates; smaller pieces near the eyes
  const r = rng(77), fr = [[.06, -.04], [.86, -.04], [.86, .78], [.06, .78]], s = [];
  while (s.length < n) { const x = lerp(.06, .86, r()), y = lerp(-.04, .78, r()), d = Math.hypot((x - .46) * 1.34, y - .36); if (r() < .22 + .9 * Math.exp(-d * d * 14)) s.push([x * 1.339, y]); }
  const f = fr.map(([x, y]) => [x * 1.339, y]), { sites, cells } = relax(s, f, 1);
  const un = ([x, y]) => [x / 1.339, y];
  return sites.map((c, i) => ({ c: un(cells[i].length > 2 ? centroid(cells[i]) : c), p: cells[i].map(un) }));
}
export function windowCells(n) { // oldest song at the sill, newest at the tip of the arch
  const r = rng(2024), f = lancet(), s = [], inside = ([x, y]) => f.every((a, i) => { const b = f[(i + 1) % f.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
  while (s.length < n - 1) { const q = [lerp(-WIN.w / 2, WIN.w / 2, r()), lerp(0, WIN.h - .5, r())]; if (inside(q)) s.push(q); }
  s.push([0, WIN.h - .34]);
  const { sites, cells } = relax(s, f, 7);
  const list = sites.map((q, i) => ({ s: q, c: centroid(cells[i]), p: cells[i] }));
  return list.sort((a, b) => a.c[1] - b.c[1]); // index = song index
}
// Same number of corners for both shapes so one can turn into the other.
export function matchCorners(p, c, k) {
  let q = p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-5; });
  while (q.length > k) { let m = 0, best = 1e9; q.forEach((a, i) => { const b = q[(i + 1) % q.length], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < best) { best = d; m = i; } }); q.splice(m, 1); }
  while (q.length < k) { let m = 0, best = -1; q.forEach((a, i) => { const b = q[(i + 1) % q.length], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > best) { best = d; m = i; } }); const a = q[m], b = q[(m + 1) % q.length]; q.splice(m + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
  let st = 0, bx = -1e9; q.forEach((a, i) => { const v = a[0] - c[0]; if (v > bx) { bx = v; st = i; } });
  return q.map((_, i) => q[(i + st) % k]);
}
