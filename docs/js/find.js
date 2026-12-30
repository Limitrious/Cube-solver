/* Finds a cube side anywhere in a camera picture, at any size, tilted or seen at an angle.
   1. Flat patches of one colour that are about as wide as they are high might be squares.
   2. Patches that sit in even rows and columns give a grid, and the grid gives the perspective.
   A cube side stops after n squares. A keyboard or a tiled wall goes on, which counts against it.
   3. Each possible n by n grid is judged on the picture itself: flat squares, visible seams, an outer edge.
   find(img, n, last) -> {quad: [top left, top right, bottom right, bottom left], score} or null
   score is 0 to 1. Above Find.SURE the side is really there. last is the previous quad, to keep hold of it.
   Pictures are {data, width, height} as from getImageData. */
(function (root) {
  'use strict';
  const SURE = 0.8, LONG = 400;

  // Smaller and slightly blurred copy: noise goes, squares stay.
  function shrink(img) {
    const k = Math.max(1, Math.max(img.width, img.height) / LONG), w = Math.floor(img.width / k), h = Math.floor(img.height / k), px = new Float32Array(w * h * 3), d = img.data, s = Math.max(2, Math.round(k));
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 3) {
      const X = Math.min(img.width - s, Math.floor(x * k)), Y = Math.min(img.height - s, Math.floor(y * k)); let r = 0, g = 0, b = 0;
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const q = ((Y + j) * img.width + X + i) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2]; }
      const c = s * s; px[o] = r / c; px[o + 1] = g / c; px[o + 2] = b / c;
    }
    return { px, w, h, k };
  }

  // Patches of one colour that are roughly square, whichever way they are turned.
  function patches({ px, w, h }, limit) {
    const flat = new Uint8Array(w * h), far = (a, b) => Math.max(Math.abs(px[a] - px[b]), Math.abs(px[a + 1] - px[b + 1]), Math.abs(px[a + 2] - px[b + 2]));
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; flat[i] = far((i - 1) * 3, (i + 1) * 3) < limit && far((i - w) * 3, (i + w) * 3) < limit ? 1 : 0; }
    const out = [], stack = new Int32Array(w * h), most = w * h / 9;
    for (let s = 0; s < w * h; s++) {
      if (flat[s] !== 1) continue; let top = 0, n = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0; stack[top++] = s; flat[s] = 2;
      while (top) {
        const i = stack[--top], x = i % w, y = (i - x) / w; n++; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y;
        for (const j of [i - 1, i + 1, i - w, i + w]) if (flat[j] === 1 && far(i * 3, j * 3) < limit) { flat[j] = 2; stack[top++] = j; }
      }
      if (n < 9 || n > most) continue;
      const mx = sx / n, my = sy / n, a = xx / n - mx * mx + 1 / 12, b = yy / n - my * my + 1 / 12, c = xy / n - mx * my, mean = (a + b) / 2, off = Math.hypot((a - b) / 2, c), big = mean + off, small = mean - off, fill = n / (12 * Math.sqrt(Math.max(big * small, 1e-6)));
      if (fill > 0.72 && fill < 1.2 && big / small < 5) out.push({ x: mx, y: my, side: Math.sqrt(n), n });
    }
    return out;
  }

  // The perspective that takes grid positions to picture positions, by least squares.
  function solve(A, b) {
    const n = b.length; for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; if (Math.abs(A[p][c]) < 1e-9) return null;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) { for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } }
    }
    return b.map((v, i) => v / A[i][i]);
  }
  function fit(pairs, slant) { // pairs: [u, v, x, y]. Without slant: no perspective, for when there is little to go on.
    const m = slant ? 8 : 6, A = Array.from({ length: m }, () => Array(m).fill(0)), b = Array(m).fill(0), s = pairs.reduce((a, p) => Math.max(a, Math.abs(p[2]), Math.abs(p[3])), 1);
    for (const [u, v, X, Y] of pairs) for (const [row, t] of [[[u, v, 1, 0, 0, 0, -u * X / s, -v * X / s], X / s], [[0, 0, 0, u, v, 1, -u * Y / s, -v * Y / s], Y / s]]) for (let i = 0; i < m; i++) { b[i] += row[i] * t; for (let j = 0; j < m; j++) A[i][j] += row[i] * row[j]; }
    if (slant) for (const i of [6, 7]) A[i][i] += 1e-3 * pairs.length; // only as much slant as the squares ask for
    const g = solve(A, b); return g && [g[0] * s, g[1] * s, g[2] * s, g[3] * s, g[4] * s, g[5] * s, g[6] || 0, g[7] || 0];
  }
  const at = (g, u, v) => { const d = g[6] * u + g[7] * v + 1; return [(g[0] * u + g[1] * v + g[2]) / d, (g[3] * u + g[4] * v + g[5]) / d]; };
  const fromQuad = (q, n) => fit([[0, 0, ...q[0]], [n, 0, ...q[1]], [n, n, ...q[2]], [0, n, ...q[3]]], true);

  // Walk from patch to patch in even steps. Gives each patch a column and a row.
  function lattices(list) {
    const out = [], used = new Set(), done = new Map(); // two good grids through a patch are enough
    for (const s of list.slice().sort((a, b) => b.n - a.n).slice(0, 160)) {
      if (done.get(s) > 1) continue;
      const near = list.filter(p => p !== s && p.side > s.side * 0.6 && p.side < s.side * 1.7).map(p => ({ p, dx: p.x - s.x, dy: p.y - s.y, d: Math.hypot(p.x - s.x, p.y - s.y) })).filter(q => q.d > s.side * 0.85 && q.d < s.side * 2.4).sort((a, b) => a.d - b.d).slice(0, 8);
      const rights = near.filter(q => Math.abs(q.dy) <= Math.abs(q.dx) * 1.2).slice(0, 4), downs = near.filter(q => Math.abs(q.dx) <= Math.abs(q.dy) * 1.2).slice(0, 4);
      for (const a of rights) for (const b of downs) {
        const ux = Math.sign(a.dx) * a.dx, uy = Math.sign(a.dx) * a.dy, vx = Math.sign(b.dy) * b.dx, vy = Math.sign(b.dy) * b.dy, cross = ux * vy - uy * vx, ratio = a.d / b.d;
        if (cross < a.d * b.d * 0.8 || ratio > 1.8 || ratio < 0.55 || Math.max(a.d, b.d) > near[0].d * (near[0].d > s.side ? 1.38 : 2)) // a longer step would be a diagonal
          continue;
        const cells = new Map([['0,0', { p: s, u: 0, v: 0, U: [ux, uy], V: [vx, vy] }]]), taken = new Set([s]), queue = [cells.get('0,0')];
        while (queue.length) {
          const c = queue.shift();
          for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const u = c.u + i, v = c.v + j, key = u + ',' + v; if (cells.has(key) || Math.abs(u) > 5 || Math.abs(v) > 5) continue;
            const X = c.p.x + i * c.U[0] + j * c.V[0], Y = c.p.y + i * c.U[1] + j * c.V[1], step = Math.min(Math.hypot(...c.U), Math.hypot(...c.V)); let best = null, bd = step * 0.27;
            for (const p of list) { if (taken.has(p) || p.side < c.p.side * 0.55 || p.side > c.p.side * 1.8) continue; const d = Math.hypot(p.x - X, p.y - Y); if (d < bd) { bd = d; best = p; } }
            if (!best) continue; const mix = (o, n) => o.map((x, k) => x * 0.6 + n[k] * 0.4), move = [(best.x - c.p.x) * (i + j), (best.y - c.p.y) * (i + j)];
            const cell = { p: best, u, v, U: i ? mix(c.U, move) : c.U, V: j ? mix(c.V, move) : c.V }; cells.set(key, cell); taken.add(best); queue.push(cell);
          }
        }
        if (cells.size < 4) continue; const all = [...cells.values()], id = all.map(c => Math.round(c.p.x) + '.' + Math.round(c.p.y)).sort().join(); if (used.has(id)) continue; used.add(id); out.push(all); if (all.length > 8) for (const c of all) done.set(c.p, (done.get(c.p) || 0) + 1);
      }
    }
    return out.sort((a, b) => b.length - a.length).slice(0, 10);
  }

  // How well an n by n grid under this perspective matches the picture, 0 to 1.
  function judge(im, g, n) {
    const { px, w, h } = im, get = (u, v) => { const [x, y] = at(g, u, v), X = Math.round(x), Y = Math.round(y); return X < 0 || Y < 0 || X >= w || Y >= h ? -1 : (Y * w + X) * 3; };
    const far = (a, b) => a < 0 || b < 0 ? 0 : Math.max(Math.abs(px[a] - px[b]), Math.abs(px[a + 1] - px[b + 1]), Math.abs(px[a + 2] - px[b + 2]));
    const mids = []; let flat = 0; const bad = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const m = get(c + 0.5, r + 0.5); mids.push(m); let worst = m < 0 ? 99 : 0; for (const [a, b] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) worst = Math.max(worst, far(m, get(c + a, r + b))); if (worst < 34) flat++; else bad.push(r * n + c); }
    // A seam shows as a line unlike the square beside it, or as two unlike squares.
    const seam = (u, v, du, dv, outer) => { let yes = 0; for (const t of [0.25, 0.5, 0.75]) { const U = u + (du ? 0 : t), V = v + (dv ? 0 : t), a = get(U - du * 0.28, V - dv * 0.28), b = get(U + du * 0.28, V + dv * 0.28), inside = outer < 0 ? b : a; let d = outer ? far(a, b) : Math.max(0, far(a, b)); for (const o of [-0.09, 0, 0.09]) { const m = get(U + du * o, V + dv * o); d = Math.max(d, outer ? far(m, inside) : Math.min(far(a, m), far(b, m))); } if (d > 13) yes++; } return yes / 3; };
    let inner = 0, edge = [0, 0, 0, 0];
    for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) { const o = i === 0 ? -1 : i === n ? 1 : 0, a = seam(i, j, 1, 0, o), b = seam(j, i, 0, 1, o); if (o) { edge[o < 0 ? 0 : 1] += a / n; edge[o < 0 ? 2 : 3] += b / n; } else inner += a + b; }
    // The lines between the squares are all the same plastic, so they should look alike.
    const lines = []; for (let i = 1; i < n; i++) for (let j = 0; j < n; j++) for (const turn of [0, 1]) { let dark = -1, low = 1e9; for (const o of [-0.09, 0, 0.09]) { const m = turn ? get(j + 0.5, i + o) : get(i + o, j + 0.5); if (m < 0) continue; const sum = px[m] + px[m + 1] + px[m + 2]; if (sum < low) { low = sum; dark = m; } } lines.push(dark); }
    const usual = [0, 1, 2].map(k => lines.map(m => m < 0 ? 0 : px[m + k]).sort((a, b) => a - b)[lines.length >> 1]), alike = lines.filter(m => m >= 0 && [0, 1, 2].every(k => Math.abs(px[m + k] - usual[k]) < 32)).length / lines.length;
    inner /= 2 * n * (n - 1); const outer = edge.reduce((a, b) => a + b) / 4;
    return { score: Math.sqrt(flat / (n * n)) * (inner * 0.65 + outer * 0.35) * (0.8 + 0.2 * alike), bad, mids };
  }
  const area = q => Math.abs(q.reduce((a, p, i) => { const r = q[(i + 1) % 4]; return a + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2;
  const sane = (q, w, h) => { // convex, not too slanted, all in view
    const side = i => Math.hypot(q[i][0] - q[(i + 1) % 4][0], q[i][1] - q[(i + 1) % 4][1]), s = [0, 1, 2, 3].map(side), lo = Math.min(...s), hi = Math.max(...s);
    if (hi > lo * 2.1 || q.some(p => p[0] < -3 || p[1] < -3 || p[0] > w + 3 || p[1] > h + 3)) return false;
    return [0, 1, 2, 3].every(i => { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], x = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); return x > s[i] * s[(i + 1) % 4] * 0.8; });
  };

  // Dark and without any colour, like keys on a keyboard. A cube has no squares like that.
  const dull = ({ px }, mids) => mids.filter(m => { if (m < 0) return true; const hi = Math.max(px[m], px[m + 1], px[m + 2]), lo = Math.min(px[m], px[m + 1], px[m + 2]); return hi < 90 && hi - lo < 14 + hi * 0.15; }).length > mids.length * 0.4;

  function find(img, n, last) {
    const im = shrink(img), tries = [];
    const consider = (g, bonus = 0, beyond = 0) => { const q = [[0, 0], [n, 0], [n, n], [0, n]].map(([u, v]) => at(g, u, v)); if (!sane(q, im.w, im.h)) return; const j = judge(im, g, n); const trust = (1 - Math.min(0.4, beyond * 0.09)) * (dull(im, j.mids) ? 0.7 : 1); j.score *= trust; tries.push({ quad: q, trust, score: j.score, rank: j.score * (0.93 + 0.07 * Math.min(1, Math.sqrt(area(q)) / im.h)) + bonus, bad: j.bad, g }); };
    if (last) { const g = fromQuad(last.map(p => p.map(v => v / im.k)), n); if (g) consider(g, 0.02); }
    for (const limit of [11, 20, 34]) {
      for (const cells of lattices(patches(im, limit))) {
        const us = cells.map(c => c.u), vs = cells.map(c => c.v), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
        if (cells.length < Math.min(n + 1, 5) || u1 - u0 < 1 || v1 - v0 < 1) continue;
        // The n by n window that these squares belong to. Some may be hidden, and some may be clutter.
        for (let a = Math.min(u0, u1 - n + 1); a <= Math.max(u0, u1 - n + 1); a++) for (let b = Math.min(v0, v1 - n + 1); b <= Math.max(v0, v1 - n + 1); b++) {
          const mine = cells.filter(c => c.u >= a && c.u < a + n && c.v >= b && c.v < b + n); if (mine.length < 4 || mine.length < n * n * 0.3) continue;
          const pairs = mine.map(c => [c.u - a + 0.5, c.v - b + 0.5, c.p.x, c.p.y]), g = fit(pairs, mine.length > 5); if (g) consider(g, 0, cells.length - mine.length);
        }
      }
      if (tries.some(t => t.score > 0.93)) break;
    }
    if (!tries.length) return null; let best = tries.reduce((a, b) => b.rank > a.rank ? b : a);
    if (best.score < 0.35) return null; best = polish(im, best, n);
    return { quad: best.quad.map(p => p.map(v => v * im.k)), score: best.score, bad: best.bad };
  }
  // Nudge the corners while the match keeps improving.
  function polish(im, t, n) {
    let best = t; if (t.score > 0.97) return t;
    for (const step of [2, 1]) for (let i = 0; i < 4; i++) for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) { const q = best.quad.map((p, k) => k === i ? [p[0] + dx, p[1] + dy] : p); if (!sane(q, im.w, im.h)) continue; const g = fromQuad(q, n); if (!g) continue; const j = judge(im, g, n); j.score *= t.trust; if (j.score > best.score + 0.004) best = { ...t, quad: q, score: j.score, bad: j.bad, g }; }
    return best;
  }

  // The side seen straight on, as a square picture.
  function straighten(img, quad, size) {
    const g = fromQuad(quad, size), out = new Uint8ClampedArray(size * size * 4), d = img.data, W = img.width, H = img.height;
    for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++, o += 4) {
      const z = g[6] * (x + 0.5) + g[7] * (y + 0.5) + 1, X = Math.min(W - 1.001, Math.max(0, (g[0] * (x + 0.5) + g[1] * (y + 0.5) + g[2]) / z - 0.5)), Y = Math.min(H - 1.001, Math.max(0, (g[3] * (x + 0.5) + g[4] * (y + 0.5) + g[5]) / z - 0.5)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, p = (j * W + i) * 4, q = p + W * 4;
      for (let k = 0; k < 3; k++) out[o + k] = (d[p + k] * (1 - a) + d[p + 4 + k] * a) * (1 - b) + (d[q + k] * (1 - a) + d[q + 4 + k] * a) * b; out[o + 3] = 255;
    }
    return { data: out, width: size, height: size };
  }
  root.Find = { find, straighten, fromQuad, at, SURE };
  if (typeof module !== 'undefined') module.exports = root.Find;
})(typeof self !== 'undefined' ? self : globalThis);
