// node test/scan.test.js [cubes]   Draws messy pictures of cubes (tilt, offset, glare, noise, colour casts,
// clutter, stickerless) and measures how often squares are read right, with and without a person's help.
const C = global.Cube = require('../site/js/cube.js'), S = require('../site/js/scan.js'), N = +process.argv[2] || 12, W = 480;
const PAINTS = [{ U: [235, 205, 40], R: [240, 105, 35], F: [15, 150, 75], D: [225, 228, 226], L: [180, 25, 38], B: [18, 70, 170] }, { U: [230, 235, 50], R: [255, 125, 70], F: [60, 205, 90], D: [235, 235, 235], L: [225, 45, 60], B: [35, 120, 220] }];
const rnd = (a, b) => a + Math.random() * (b - a);
function picture(letters, n, o) {
  const data = new Uint8ClampedArray(W * W * 4), t = rnd(-o.tilt, o.tilt) * Math.PI / 180, size = rnd(o.size[0], o.size[1]) * W, cx = W / 2 + rnd(-1, 1) * (W - size) / 2 * 0.8, cy = W / 2 + rnd(-1, 1) * (W - size) / 2 * 0.8, persp = rnd(-o.persp, o.persp), g = rnd(0.55, 1) * o.light, glare = [rnd(0.2, 0.8), rnd(0.2, 0.8)], bg = [0, 1, 2].map(() => rnd(30, 200)), bars = Array.from({ length: 5 }, () => [rnd(0, W), rnd(10, 60), rnd(-50, 50)]);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    let u = ((x - cx) * Math.cos(t) + (y - cy) * Math.sin(t)) / size, v = (-(x - cx) * Math.sin(t) + (y - cy) * Math.cos(t)) / size; u = u / (1 + persp * v) + 0.5; v += 0.5;
    let c; if (u < 0 || v < 0 || u >= 1 || v >= 1) { c = bg.slice(); for (const [p, w, d] of bars) if (x > p && x < p + w) c = c.map(q => q + d); }
    else {
      const a = u * n % 1, b = v * n % 1, gap = Math.min(a, b, 1 - a, 1 - b); c = gap < o.gap ? [22, 22, 26] : o.paint[letters[Math.floor(v * n) * n + Math.floor(u * n)]].slice();
      if (o.logo && n * v > (n - 1) / 2 && n * v < (n + 1) / 2 && n * u > (n - 1) / 2 && n * u < (n + 1) / 2 && letters[(n * n - 1) / 2] === 'D' && gap > 0.2) c = [40, 60, 150];
      const shine = o.glare * Math.exp(-((u - glare[0]) ** 2 + (v - glare[1]) ** 2) * 60); c = c.map(q => q * (0.85 + 0.3 * (1 - v)) + 200 * shine);
    }
    const i = (y * W + x) * 4; for (let k = 0; k < 3; k++) data[i + k] = c[k] * g * o.cast[k] + rnd(-o.noise, o.noise); data[i + 3] = 255;
  }
  return { data, width: W, height: W };
}
function paper(o) { const r = S.measureWhite(picture('D'.repeat(9), 3, { ...o, size: [2, 2], tilt: 0, persp: 0, gap: 0, glare: 0, paint: { D: [205, 205, 205] } })); if (r.problem) throw new Error(r.problem); return r.gain; }
const base = { tilt: 3, size: [0.55, 0.85], persp: 0.06, light: 1, glare: 0.3, noise: 12, gap: 0.05, cast: [1, 1, 1], paint: PAINTS[0] };
const kinds = { good: {}, warm: { cast: [1.1, 0.88, 0.62] }, cool: { cast: [0.85, 0.97, 1.15] }, dim: { light: 0.5, cast: [1.05, 0.9, 0.7], noise: 16 }, glare: { glare: 0.9 }, tilted: { tilt: 7, persp: 0.12 }, stickerless: { gap: 0.012, paint: PAINTS[1] }, logo: { logo: true }, 'odd shades': { odd: true }, 'yellow bulb': { cast: [1.1, 0.78, 0.36] }, 'with paper': { cast: [1.1, 0.78, 0.36], white: true }, 'blue light': { cast: [0.55, 0.8, 1.15] }, 'blue + paper': { cast: [0.55, 0.8, 1.15], white: true } };
let fail = false;
const only = process.argv[3], ms = [];
for (const n of only ? [+only] : [3, 5]) for (const [name, extra] of Object.entries(kinds)) {
  if (process.argv[4] && !process.argv[4].split(',').includes(name)) continue;
  let right = 0, squares = 0, lock = 0, clean = 0, solved = 0, alone = 0, taps = 0;
  for (let q = 0; q < N; q++) {
    const s = C.applyAll(C.solvedOf(n), C.scramble(n === 5 ? 60 : 25, Math.random, n)), sides = {}, reader = new S.Reader(), first = {}, gain = extra.white ? paper({ ...base, ...extra }) : null, opt = { ...base, ...extra }; if (extra.odd) { opt.paint = Object.fromEntries(Object.entries(PAINTS[q % 2]).map(([k, v]) => { const pale = rnd(0, 0.25), m = rnd(-14, 14); return [k, v.map(x => (x + m + rnd(-14, 14)) * (1 - pale) + 200 * pale)]; })); opt.cast = [rnd(0.85, 1.1), rnd(0.88, 1.02), rnd(0.65, 1.15)]; }
    for (const f of S.ORDER) {
      const k = C.FACES.indexOf(f) * n * n, truth = s.slice(k, k + n * n), img = picture(truth, n, opt), t0 = Date.now(), box = S.locate(img, n); ms.push(Date.now() - t0); if (box.score > 1.5) lock++;
      sides[f] = S.sample(img, box, n).colours.map(c => S.balance(c, gain)); const read = reader.readSide(f, sides[f]).map(r => r.letter).join(''); first[f] = read;
      const wrong = [...read].filter((c, i) => c !== truth[i]).length; right += n * n - wrong; squares += n * n; if (!wrong) clean++; taps += wrong; reader.teach(f, sides[f], truth); // a person fixes the side before going on
    }
    // The same six pictures with nobody checking.
    const lazy = new S.Reader(), auto = {}; for (const f of S.ORDER) { auto[f] = lazy.readSide(f, sides[f]).map(r => r.letter).join(''); lazy.teach(f, sides[f], auto[f]); }
    const all = [...C.FACES].map(f => auto[f]).join(''); const fix = C.validate(all).ok ? { letters: all } : S.suggest(all, sides, {}, lazy); if (fix && fix.letters === s) solved++; if (all === s) alone++;
  }
  const pc = 100 * right / squares; console.log(`${n}x${n} ${name.padEnd(12)} found ${lock}/${6 * N}  squares ${pc.toFixed(1)}%  taps per cube ${(taps / N).toFixed(1)}  whole cube unaided ${solved}/${N} (${alone} without the suggestion)`);
  if (pc < 93 && !/bulb|light/.test(name)) fail = true;
}
console.log(`finding the cube takes ${ms.sort((a, b) => a - b)[ms.length >> 1]}ms`);
if (fail) { console.log('too many squares read wrong'); process.exit(1); }
