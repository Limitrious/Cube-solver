/* Reading a cube from pictures.
   locate   finds the grid of squares in a picture, so the cube need not be lined up exactly.
   sample   takes one colour per square, avoiding glare.
   Reader   names colours. It starts from typical colours and quickly prefers what it has seen on this
            cube: every middle square has a known colour, and so does every side a person has checked.
   suggest  when a full scan is not a real cube, looks for the few doubtful squares that explain it.
   Pictures are {data, width, height} as from getImageData. */
(function (root) {
  'use strict';
  const Cube = root.Cube || require('./cube.js');
  // Each side touches the one before it, so the cube only ever needs a quarter turn: tip, turn, turn, turn, tip.
  const ORDER = ['U', 'F', 'R', 'B', 'L', 'D'], F6 = Cube.FACES;
  // A few looks per colour, as cameras see them: strong, pale and washed out.
  const TYPICAL = {
    U: [[225, 205, 40], [215, 225, 60], [240, 215, 90]], R: [[240, 110, 30], [255, 130, 60], [225, 95, 35]], F: [[20, 155, 80], [40, 175, 90], [60, 170, 70]],
    D: [[225, 225, 225], [205, 215, 230], [235, 225, 205]], L: [[185, 25, 35], [205, 45, 50], [170, 25, 45]], B: [[20, 75, 175], [30, 100, 200], [45, 85, 160]]
  };
  function lab([r, g, b]) {
    const f = v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
    r = f(r); g = f(g); b = f(b);
    const h = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    const x = h((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = h(0.2126 * r + 0.7152 * g + 0.0722 * b), z = h((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  // Brightness depends on the angle of the cube, so scale it away and keep only a hint of it.
  function feature(rgb) {
    const top = Math.max(...rgb, 12), k = 230 / top, p = lab(rgb.map(v => v * k));
    return [p[0] * 0.5, p[1], p[2], top / 255 * 14];
  }
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2], p[3] - q[3]);
  const TYPICAL_F = Object.fromEntries(Object.entries(TYPICAL).map(([k, v]) => [k, v.map(feature)]));
  const typicalDist = (p, k) => Math.min(...TYPICAL_F[k].map(q => dist(p, q)));
  const median = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

  // Clearly the look of another colour. A person can put any colour on any square, also when the picture itself was wrong,
  // and nothing should be learned from that: green would look yellow from then on.
  const clash = (f, k) => typicalDist(f, k) - Math.min(...[...F6].map(c => typicalDist(f, c))) > 25;
  class Reader {
    constructor(learned) { this.learned = Object.fromEntries(Object.entries(learned || {}).filter(([k, f]) => TYPICAL[k] && !clash(f, k))); this.seen = {}; } // seen: colour -> {side: features}
    teach(side, colours, letters) {
      this.forget(side); const mid = (colours.length - 1) / 2;
      colours.forEach((c, i) => {
        const k = letters[i]; if (!TYPICAL[k]) return; const f = feature(c);
        if (clash(f, k) || (i === mid && typicalDist(f, k) > 38)) return; // a logo on the middle square teaches nothing either
        ((this.seen[k] ||= {})[side] ||= []).push(f);
      });
    }
    forget(side) { for (const k in this.seen) delete this.seen[k][side]; }
    samples(k) { return Object.values(this.seen[k] || {}).flat(); }
    // Typical looks count for less once this cube's own colours are known.
    distance(p, k) {
      const own = this.samples(k), typical = typicalDist(p, k);
      if (own.length) { const d = own.map(q => dist(p, q)).sort((a, b) => a - b), near = d.slice(0, 3).reduce((a, b) => a + b, 0) / Math.min(3, d.length); return Math.min(near, typical * 0.8 + 9); }
      return this.learned[k] ? Math.min(dist(p, this.learned[k]) + 3, typical + 4) : typical + 2;
    }
    rank(rgb) { const p = feature(rgb); return F6.split('').map(k => [k, this.distance(p, k)]).sort((a, b) => a[1] - b[1]); }
    // One side: the middle is known, so its colour is taught for this very light before the rest is read.
    readSide(side, colours) {
      const mid = (colours.length - 1) / 2; this.forget(side);
      const f = feature(colours[mid]); if (typicalDist(f, side) <= 38) (this.seen[side] ||= {})[side] = [f];
      return colours.map((c, i) => { if (i === mid) return { letter: side, sure: 1 }; const r = this.rank(c); return { letter: r[0][0], next: r[1][0], sure: Math.min(1, (r[1][1] - r[0][1]) / 14) }; });
    }
    // What to remember for the next scan with the same cube and camera.
    summary() { const o = {}; for (const k of F6) { const a = this.samples(k); if (a.length > 2) o[k] = [0, 1, 2, 3].map(i => +median(a.map(p => p[i])).toFixed(1)); } return o; }
  }

  // Cheapest one-to-one assignment (Hungarian method).
  function assign(cost) {
    const n = cost.length, u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const min = Array(n + 1).fill(Infinity), used = Array(n + 1).fill(false);
      do {
        used[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) { const c = cost[i0 - 1][j - 1] - u[i0] - v[j]; if (c < min[j]) { min[j] = c; way[j] = j0; } if (min[j] < d) { d = min[j]; j1 = j; } }
        for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else min[j] -= d;
        j0 = j1;
      } while (p[j0]);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const out = Array(n); for (let j = 1; j <= n; j++) out[p[j] - 1] = j - 1; return out;
  }
  // Every square of a whole cube at once, with each colour used exactly its share of times.
  // sides: {U: [rgb...], ...}. fixed: {index: letter} for squares a person has set.
  function classify(sides, fixed = {}) {
    const n = sides.U.length, mid = (n - 1) / 2, pts = F6.split('').flatMap(f => sides[f].map(feature)), known = i => i % n === mid ? Math.floor(i / n) : fixed[i] ? F6.indexOf(fixed[i]) : -1;
    let ref = F6.split('').map((f, i) => { const c = pts[i * n + mid]; return typicalDist(c, f) > 38 ? TYPICAL_F[f][0] : c; }), out;
    for (let round = 0; round < 4; round++) {
      const cost = pts.map((p, i) => { const row = [], must = known(i); for (let k = 0; k < 6; k++) { const c = must >= 0 ? (must === k ? 0 : 1e6) : dist(p, ref[k]) ** 1.5; for (let j = 0; j < n; j++) row.push(c); } return row; });
      out = assign(cost).map(j => Math.floor(j / n));
      ref = ref.map((r, k) => { const mine = pts.filter((_, i) => out[i] === k && i % n !== mid); return mine.length ? [0, 1, 2, 3].map(a => median(mine.map(p => p[a]))) : r; });
    }
    return out.map(k => F6[k]).join('');
  }
  // letters is not a real cube. Try the whole-cube reading, then changing a few doubtful squares.
  // Squares a person set by hand are never touched. Returns {letters, changed:[index]} or null.
  function suggest(letters, sides, fixed, reader) {
    const diff = s => [...s].flatMap((c, i) => c === letters[i] ? [] : [i]), n = sides.U.length, mid = (n - 1) / 2;
    const whole = classify(sides, fixed); if (Cube.validate(whole).ok) return { letters: whole, changed: diff(whole) };
    const options = [];
    for (const base of [letters, whole]) {
      const doubt = []; for (let i = 0; i < letters.length; i++) {
        if (i % n === mid || fixed[i]) continue; const r = reader.rank(sides[F6[Math.floor(i / n)]][i % n]), now = r.find(x => x[0] === base[i])[1];
        for (const [k, d] of r.slice(0, 3)) if (k !== base[i]) doubt.push({ i, k, cost: Math.max(0.1, d - now) });
      }
      doubt.sort((a, b) => a.cost - b.cost); const top = doubt.slice(0, 16);
      const walk = (from, s, cost, left) => {
        if (s !== base && Cube.validate(s).ok) { options.push({ letters: s, cost }); return; }
        if (left) for (let j = from; j < top.length; j++) if (s[top[j].i] === base[top[j].i]) walk(j + 1, s.slice(0, top[j].i) + top[j].k + s.slice(top[j].i + 1), cost + top[j].cost, left - 1);
      };
      walk(0, base, 0, 4);
    }
    if (!options.length) return null; options.sort((a, b) => a.cost - b.cost);
    return { letters: options[0].letters, changed: diff(options[0].letters) };
  }

  // One colour per square. Highlights are the brightest pixels, so they are left out.
  function sample(img, box, n) {
    const turn = (box.angle || 0) * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn), mx = img.width / 2, my = img.height / 2;
    const cell = box.size / n, w = Math.max(4, Math.round(cell * 0.4)), out = []; let rough = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x0 = Math.round(box.x + (c + 0.5) * cell - w / 2), y0 = Math.round(box.y + (r + 0.5) * cell - w / 2), px = [], step = w > 24 ? 2 : 1;
      for (let y = y0; y < y0 + w; y += step) for (let x = x0; x < x0 + w; x += step) { const X = Math.round(mx + (x - mx) * cos - (y - my) * sin), Y = Math.round(my + (x - mx) * sin + (y - my) * cos); if (X < 0 || Y < 0 || X >= img.width || Y >= img.height) continue; const i = (Y * img.width + X) * 4; px.push([img.data[i], img.data[i + 1], img.data[i + 2]]); }
      if (!px.length) { out.push([0, 0, 0]); rough = 255; continue; }
      px.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); const keep = px.slice(Math.floor(px.length * 0.15), Math.max(1, Math.ceil(px.length * 0.65)));
      out.push([0, 1, 2].map(k => median(keep.map(p => p[k]))));
      if (r !== (n - 1) / 2 || c !== (n - 1) / 2) rough += [0, 1, 2].reduce((a, k) => Math.max(a, median(keep.map(p => Math.abs(p[k] - out[out.length - 1][k])))), 0);
    }
    return { colours: out, rough: rough / (n * n - 1) };
  }

  // Look for n + 1 evenly spaced upright lines and n + 1 level ones: the gaps and the outer edge.
  // Returns {x, y, size, score}. A score above about 1.6 means a cube is really there.
  // angle is how far the cube is tilted, in degrees about the middle of the picture; the box is measured after undoing it.
  function locate(img, n, angles = [0, -4, 4, -8, 8]) {
    let best = null; for (const a of angles) { const b = locateAt(img, n, a); if (!best || b.score * (1 - Math.abs(a) * 0.004) > best.score * (1 - Math.abs(best.angle) * 0.004)) best = b; } return best;
  }
  function locateAt(img, n, angle) {
    const G = 160, k = img.width / G, L = new Float32Array(G * G * 3), turn = angle * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn), h = img.width / 2;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const sum = [0, 0, 0]; let c = 0; for (let dy = 0.5; dy < k; dy += 1) for (let dx = 0.5; dx < k; dx += 1) { const u = x * k + dx - h, v = y * k + dy - h, X = Math.min(img.width - 1, Math.max(0, Math.floor(h + u * cos - v * sin))), Y = Math.min(img.height - 1, Math.max(0, Math.floor(h + u * sin + v * cos))), i = (Y * img.width + X) * 4; for (let a = 0; a < 3; a++) sum[a] += img.data[i + a]; c++; }
      for (let a = 0; a < 3; a++) L[(y * G + x) * 3 + a] = sum[a] / c;
    }
    const edge = (a, b) => Math.min(70, Math.abs(L[a] - L[b]) + Math.abs(L[a + 1] - L[b + 1]) + Math.abs(L[a + 2] - L[b + 2]));
    // Running totals of edge strength, so a line's strength inside any box is one subtraction.
    const V = new Float32Array(G * (G + 1)), H = new Float32Array(G * (G + 1));
    for (let x = 1; x < G - 1; x++) for (let y = 0; y < G; y++) { V[x * (G + 1) + y + 1] = V[x * (G + 1) + y] + edge((y * G + x - 1) * 3, (y * G + x + 1) * 3); H[x * (G + 1) + y + 1] = H[x * (G + 1) + y] + edge(((x - 1) * G + y) * 3, ((x + 1) * G + y) * 3); }
    const line = (T, p, a, b) => { p = Math.round(p); a = Math.max(0, Math.round(a)); b = Math.min(G, Math.round(b)); if (p < 1 || p > G - 2) return 0; let m = 0; for (let q = Math.max(1, p - 1); q <= Math.min(G - 2, p + 1); q++) m = Math.max(m, T[q * (G + 1) + b] - T[q * (G + 1) + a]); return m / (b - a); };
    const strength = (T, p, a, size) => {
      let on = 0, off = 0; const cell = size / n;
      for (let i = 0; i <= n; i++) { const s = line(T, p + i * cell, a, a + size); on += i === 0 || i === n ? s * 0.8 : s; }
      for (let i = 0; i < n; i++) off += line(T, p + (i + 0.5) * cell, a, a + size);
      return [on / (n + 0.6), off / n];
    };
    let best = { score: 0 };
    const test = (x, y, size) => { if (x < -2 || y < -2 || x + size > G + 2 || y + size > G + 2) return; const [a, b] = strength(V, x, y, size), [c, d] = strength(H, y, x, size), s = (Math.min(a, c) * 0.6 + Math.max(a, c) * 0.4 - (b + d) / 2) * (0.75 + 0.25 * size / G); if (s > best.score) best = { x, y, size, score: s, ratio: (a + c + 4) / (b + d + 4) }; };
    for (let size = G * 0.42; size <= G * 0.98; size += 3) for (let x = 0; x + size <= G; x += 2) for (let y = 0; y + size <= G; y += 2) test(x, y, size);
    const b = { ...best }; if (b.size) for (let s = -2; s <= 2; s++) for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) test(b.x + dx - s / 2, b.y + dy - s / 2, b.size + s);
    return best.score > 6 ? { x: best.x * k, y: best.y * k, size: best.size * k, score: best.ratio, angle } : { x: img.width * 0.12, y: img.width * 0.12, size: img.width * 0.76, score: 0, angle: 0 };
  }

  // White paper. Light has a colour, and paper shows what it is: gain is what each channel needs to make it white.
  const toLinear = v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
  const toScreen = v => { v = Math.min(1, Math.max(0, v)); return 255 * (v > 0.0031308 ? 1.055 * v ** (1 / 2.4) - 0.055 : v * 12.92); };
  const balance = (rgb, gain) => gain ? rgb.map((v, k) => toScreen(toLinear(v) * gain[k])) : rgb;
  // Reads the middle of the picture. Returns {gain}, or {problem} in words for the person holding the paper.
  function measureWhite(img) {
    const spots = sample(img, { x: img.width * 0.25, y: img.height * 0.25, size: img.width * 0.5, angle: 0 }, 5).colours, avg = [0, 1, 2].map(k => spots.reduce((a, p) => a + p[k], 0) / spots.length), top = Math.max(...avg);
    if (top < 60) return { problem: 'It is too dark to read the paper. Add some light.' };
    if (spots.some(p => Math.max(...p.map((v, k) => Math.abs(v - avg[k]))) > 12 + top * 0.12)) return { problem: 'I can see more than plain paper. Fill the square with it, without shadows.' };
    if (spots.filter(p => Math.max(...p) >= 252).length > 5) return { problem: 'The paper is too bright to read. Tilt it a little, or move it out of direct light.' };
    const lin = avg.map(toLinear), gain = lin.map(v => Math.max(...lin) / Math.max(v, 0.001));
    if (Math.max(...gain) > 14) return { problem: 'That does not look like white paper.' };
    return { gain: gain.map(g => +g.toFixed(3)) };
  }
  // If the camera has shifted since the paper, its correction can do harm. The middle square's colour is known, so ask it.

  root.Scan = { ORDER, balance, measureWhite, Reader, classify, suggest, sample, locate, feature, dist };
  if (typeof module !== 'undefined') module.exports = root.Scan;
})(typeof self !== 'undefined' ? self : globalThis);
