// node test/find.test.js [cubes] [size] [comma list of kinds]   Finding a side anywhere in a wide, messy camera picture.
const C = global.Cube = require('../docs/js/cube.js'), S = require('../docs/js/scan.js'), F = require('../docs/js/find.js'), assert = require('assert');
const N = +process.argv[2] || 6, W = 800, H = 450, rnd = (a, b) => a + Math.random() * (b - a), any = a => a[Math.floor(Math.random() * a.length)];
const PAINT = { U: [235, 205, 40], R: [240, 105, 35], F: [15, 150, 75], D: [225, 228, 226], L: [180, 25, 38], B: [18, 70, 170] }, SKIN = [205, 150, 120];
// o: size (share of the height), roll, slant, gap, fingers, clutter, blur, light, cast. letters null: no cube at all.
function scene(letters, n, o) {
  const s = rnd(...o.size) * H, t = rnd(-o.roll, o.roll) * Math.PI / 180, lean = Array.from({ length: 4 }, () => [rnd(-o.slant, o.slant), rnd(-o.slant, o.slant)]), r = s * 0.5 * (Math.abs(Math.cos(t)) + Math.abs(Math.sin(t))) + s * o.slant + 4;
  const cx = rnd(r, W - r), cy = r * 2 > H ? H / 2 : rnd(r, H - r), quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y], i) => { x = x * s / 2 + lean[i][0] * s; y = y * s / 2 + lean[i][1] * s; return [cx + x * Math.cos(t) - y * Math.sin(t), cy + x * Math.sin(t) + y * Math.cos(t)]; });
  const back = [rnd(40, 200), rnd(40, 200), rnd(40, 200)], things = []; for (let i = 0; i < o.clutter; i++) { const w = rnd(20, 190), h = rnd(20, 190); things.push([rnd(-20, W), rnd(-20, H), w, h, Math.random() < 0.4 ? any(Object.values(PAINT)) : [rnd(10, 245), rnd(10, 245), rnd(10, 245)]]); }
  if (o.keys) for (let y = 0; y < 6; y++) for (let x = 0; x < 14; x++) things.push([30 + x * 34, 200 + y * 34, 28, 28, [50, 52, 56]]);
  const inv = F.fromQuad(quad, n), [a, b, c, d, e, f, g, h] = inv, det = (x, y) => { const A = a - g * x, B = b - h * x, C0 = x - c, D = d - g * y, E = e - h * y, F0 = y - f, q = A * E - B * D; return [(C0 * E - B * F0) / q, (A * F0 - C0 * D) / q]; };
  const mid = [(quad[0][0] + quad[2][0]) / 2, (quad[0][1] + quad[2][1]) / 2], tips = []; for (let i = 0; i < o.fingers; i++) { const side = i % 2 ? 1 : -1, v = rnd(0.15, 0.85) * n, p = F.at(inv, side > 0 ? n - 0.05 : 0.05, v); tips.push([p[0] + (p[0] - mid[0]) * 0.35, p[1] + (p[1] - mid[1]) * 0.35, s * 0.2, s * 0.085, Math.atan2(p[1] - mid[1], p[0] - mid[0])]); }
  const room = Array(W * H); for (const [X, Y, w, h, col] of things) for (let y = Math.max(0, Math.ceil(Y)); y < Math.min(H, Y + h); y++) for (let x = Math.max(0, Math.ceil(X)); x < Math.min(W, X + w); x++) room[y * W + x] = col;
  const px = new Float32Array(W * H * 3), glare = [rnd(0.2, 0.8) * n, rnd(0.2, 0.8) * n];
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 3) {
    let q = room[y * W + x] || back.map(v => v + (x / W - 0.5) * 30);
    if (letters) {
      const [u, v] = det(x, y); if (u >= -0.06 && v >= -0.06 && u < n + 0.06 && v < n + 0.06) { const p = u % 1, r1 = v % 1, near = Math.min(p, r1, 1 - p, 1 - r1); q = u < 0 || v < 0 || u >= n || v >= n || near < o.gap ? [22, 22, 26] : PAINT[letters[Math.floor(v) * n + Math.floor(u)]]; const shine = 90 * o.glare * Math.exp(-((u - glare[0]) ** 2 + (v - glare[1]) ** 2) / n * 4); q = q.map(z => z + shine); }
      for (const [X, Y, A, B, T] of tips) { const dx = x - X, dy = y - Y, m = dx * Math.cos(T) + dy * Math.sin(T), k = -dx * Math.sin(T) + dy * Math.cos(T); if ((m / A) ** 2 + (k / B) ** 2 < 1) q = SKIN; }
    }
    px[i] = q[0]; px[i + 1] = q[1]; px[i + 2] = q[2];
  }
  const data = new Uint8ClampedArray(W * H * 4), k = o.blur; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const j = (y * W + x) * 4; for (let z = 0; z < 3; z++) { let sum = 0, m = 0; for (let v = -k; v <= k; v++) { const X = x + v; if (X >= 0 && X < W) { sum += px[(y * W + X) * 3 + z]; m++; } } data[j + z] = sum / m * o.light * o.cast[z] + rnd(-o.noise, o.noise); } data[j + 3] = 255; }
  return { img: { data, width: W, height: H }, quad };
}
const base = { size: [0.4, 0.8], roll: 12, slant: 0.03, gap: 0.05, fingers: 0, clutter: 6, blur: 1, light: 0.9, cast: [1, 1, 1], noise: 10, glare: 0.3 };
const kinds = { easy: {}, small: { size: [0.26, 0.4] }, close: { size: [0.8, 0.95], roll: 4 }, 'rolled 35': { roll: 35 }, slanted: { slant: 0.09 }, fingers: { fingers: 2 }, 'busy room': { clutter: 45 }, keyboard: { keys: true, clutter: 3 }, dim: { light: 0.45, noise: 14, cast: [1.05, 0.9, 0.7] }, blurred: { blur: 4 }, stickerless: { gap: 0.015 }, 'no cube': { none: true, clutter: 45 }, 'only keys': { none: true, keys: true, clutter: 3 } };
let fail = false; const ms = [];
for (const n of +process.argv[3] ? [+process.argv[3]] : [3, 5]) for (const [name, extra] of Object.entries(kinds)) {
  if (process.argv[4] && !process.argv[4].split(',').includes(name)) continue; let hit = 0, wrong = 0, total = 0, right = 0, squares = 0;
  for (let q = 0; q < N; q++) {
    const s = C.applyAll(C.solvedOf(n), C.scramble(n === 5 ? 60 : 25, Math.random, n));
    for (let f = 0; f < 6; f++) {
      const truth = s.slice(f * n * n, f * n * n + n * n), { img, quad } = scene(extra.none ? null : truth, n, { ...base, ...extra }), t = process.hrtime.bigint(), r = F.find(img, n); ms.push(Number(process.hrtime.bigint() - t) / 1e6); total++;
      if (!r || r.score < F.SURE) continue; const cell = Math.hypot(quad[0][0] - quad[1][0], quad[0][1] - quad[1][1]) / n, off = Math.max(...r.quad.map((p, i) => Math.hypot(p[0] - quad[i][0], p[1] - quad[i][1]))) / cell;
      if (extra.none || off > 0.35) { wrong++; if (process.env.SHOW) console.log(name, 'off', off.toFixed(2), 'score', r.score.toFixed(2), 'cell', Math.round(cell), 'quad', r.quad.map(p => p.map(Math.round)).join(' '), r.how || ''); continue; } hit++;
      const k = S.sample(F.straighten(img, r.quad, n * 40), { x: 0, y: 0, size: n * 40, angle: 0 }, n).colours, read = new S.Reader().readSide(C.FACES[f], k).map(x => x.letter).join(''); squares += n * n; right += [...read].filter((c, i) => c === truth[i]).length;
    }
  }
  console.log(`${n}x${n} ${name.padEnd(12)} found ${hit}/${total}  wrong place ${wrong}  squares ${squares ? (100 * right / squares).toFixed(1) + '%' : '-'}`);
  if (wrong > total * 0.03 || (!extra.none && !/small|fingers|blur/.test(name) && hit < total * (n === 5 && name === 'keyboard' ? 0.6 : 0.8))) fail = true;
}
ms.sort((a, b) => a - b); console.log(`finding takes ${ms[ms.length >> 1].toFixed(0)}ms, slowest ${ms.at(-1).toFixed(0)}ms`);
if (fail) { console.log('not good enough'); process.exit(1); }
