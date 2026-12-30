// node tools/tune-hand.js [seconds]   Looks for the two placings of the hand in which the fingers reach every place they
// need, bend naturally and stay out of the cube. Put the result into GRIP in site/js/hands.js.
globalThis.self = globalThis; require('../site/js/cube.js'); require('../site/vendor/hand.js'); const H = require('../site/js/hands.js');
const cases = { hold: [[null, 3, 1], ['U', 3, 1], ["U'", 3, 1], ['R', 3, 1], ["D'", 3, 1], ['Rw', 5, 1], ['2R', 5, 1], ['2U', 5, 1], ['3U', 5, 1], ["Dw'", 5, 1]], tip: [['F', 3, 1], ["F'", 3, 1], ["B'", 3, 1], ['Fw', 5, 1], ['3F', 5, 1], ["2B'", 5, 1]] };
const palm = w => [[0.033, 0.0267, 0], [0.033, -0.02, -0.01], [0.034, -0.02, 0.012], [0.03, -0.01, 0.035], [0.035, 0.03, 0.02], [0.012, 0, 0.01], [0.015, 0.01, 0.03]].map(p => H.place(p, w)).reduce((s, p) => s + Math.max(0, Math.min(...p.map(v => 1.72 - Math.abs(v)))), 0);
const arm = { hold: [0.12, -0.75, 0.65], tip: [0.12, 0.72, 0.69] };
function score(kind, w) {
  let s = palm(w) * 6; const a = H.place([0.039, 0.0558, 0.009], w), b = H.place([0.039, 0.1558, 0.009], w), d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); s += (1 - d.reduce((t, v, i) => t + v / l * arm[kind][i], 0)) * 2.2;
  for (const [m, n, side] of cases[kind]) for (const k of m && m !== 'R' && m !== 'Rw' ? [0, 0.55] : [0]) { const p = H.pose(m, n, side, k), q = H.shape(p, null, { hold: w, tip: w }), j = H.joints(q); j.forEach((f, i) => { const miss = Math.hypot(...f.p[3].map((v, x) => v - p.tips[i][x])), key = p.busy.includes(i) ? 1.6 : i ? 0.8 : 1; s += (miss ** 1.5 * key + Math.max(...H.depth(f, p, p.busy.length < 5 && p.busy.includes(i))) * 2.5 + Math.abs(q.angles[i][0]) * 0.12) / cases[kind].length; }); }
  return s;
}
const until = Date.now() + (+process.argv[3] || 45) * 1000, kind = process.argv[2] || 'hold', rnd = (a, b) => a + Math.random() * (b - a), LOW = [28, kind === 'hold' ? 0.2 : -1.1, -0.5, -0.6, 1.9, -1.4, -1], HIGH = [36, kind === 'hold' ? 1.2 : 0.2, 0.6, 0.6, 2.9, 1.4, 1.2];
let pool = Array.from({ length: 30 }, () => { const w = LOW.map((l, i) => rnd(l, HIGH[i])); return { w, s: score(kind, w) }; });
while (Date.now() < until) { const i = Math.floor(rnd(0, 30)), [a, b, c] = [0, 0, 0].map(() => pool[Math.floor(rnd(0, 30))].w), best = pool.reduce((x, y) => y.s < x.s ? y : x).w, w = pool[i].w.map((v, k) => Math.random() < 0.85 ? Math.min(HIGH[k], Math.max(LOW[k], a[k] * 0.5 + best[k] * 0.5 + 0.65 * (b[k] - c[k]))) : v), s = score(kind, w); if (s < pool[i].s) pool[i] = { w, s }; }
const top = pool.reduce((x, y) => y.s < x.s ? y : x); console.log(kind, top.s.toFixed(3), JSON.stringify(top.w.map(v => +v.toFixed(3))));
for (const [m, n, side] of cases[kind]) { const p = H.pose(m, n, side, 0.4), j = H.joints(H.shape(p, null, { hold: top.w, tip: top.w })); console.log(String(m).padEnd(4), 'miss', j.map((f, i) => Math.hypot(...f.p[3].map((v, x) => v - p.tips[i][x])).toFixed(2)).join(' '), ' inside', j.map((f, i) => Math.max(...H.depth(f, p, p.busy.length < 5 && p.busy.includes(i))).toFixed(2)).join(' ')); }
