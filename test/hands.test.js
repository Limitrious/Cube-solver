// node test/hands.test.js   Every move on both sizes: the pulling finger must touch the layer that turns and go its way,
// holding fingers must keep off it, and no finger may pass through the cube.
globalThis.self = globalThis; const assert = require('assert'), C = require('../site/js/cube.js'), H = (require('../site/vendor/hand.js'), require('../site/js/hands.js'));
const rot = ([x, y, z], ax, ay) => { [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)]; return [x * Math.cos(ay) + z * Math.sin(ay), y, -x * Math.sin(ay) + z * Math.cos(ay)]; };
// How deep the drawn hand goes into the cube as it stands: every corner of the hand's surface against each slab, the turning one turned.
const S = H.surface(), out = new Float32Array(S.n * 3);
function inside(p, shape, side, turn) { // turn: null, or {axis, lo, hi, angle}
  S.cover(p, shape, side, out); let deep = 0;
  for (let i = 0; i < S.n; i++) {
    if (S.fade[i] < 0.3) continue; const q = rot([out[i * 3] * side, out[i * 3 + 1], out[i * 3 + 2]], p.ax, p.ay); let d;
    if (!turn) d = 1.47 - Math.max(...(p.ax || p.ay ? [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]] : q).map(Math.abs));
    else { const { axis, lo, hi, angle } = turn, t = q[axis], u = q[(axis + 1) % 3], v = q[(axis + 2) % 3], c = Math.cos(angle), s = Math.sin(angle), still = 1.47 - Math.max(Math.abs(u), Math.abs(v)), moved = 1.47 - Math.max(Math.abs(u * c + v * s), Math.abs(v * c - u * s)); d = Math.max(Math.min(moved, t - lo, hi - t), lo > -1.4 ? Math.min(still, t + 1.47, lo - t) : -9, hi < 1.4 ? Math.min(still, 1.47 - t, t - hi) : -9); }
    if (d > deep) deep = d;
  }
  return deep;
}
let count = 0, worst = 0, far = 0, fast = 0; for (const m of ['U', 'F2', 'R', 'y']) assert.deepEqual(H.pose(m, 3, 1, -0.01), H.pose(m, 3, 1, 0));
for (const size of [3, 5]) for (const base of ['x', 'y', ...[...'URFDLB'].flatMap(f => size === 3 ? [f] : [f, f + 'w', '2' + f, ...('URF'.includes(f) ? ['3' + f] : [])])]) for (const end of ['', "'", '2']) {
  const m = base + end, { face, layers, q } = C.info(m), n = C.NORMAL[face], h = (size - 1) / 2, unit = 3 / size, w = H.how(m, size); count++; assert(H.words(m, size).endsWith('.'));
  // The same place on both hands, seen from the cube, for a tip in a hand's own frame.
  const seen = (p, side, i) => { const t = p.tips[i]; return rot([t[0] * side, t[1], t[2]], p.ax, p.ay); };
  const layerOf = p => { const d = p[0] * n[0] + p[1] * n[1] + p[2] * n[2]; return Math.round(h - d / unit); };
  for (const side of [1, -1]) for (let was = null, last = null, k = 0; k <= 1; k += 0.02) {
    const p = H.pose(m, size, side, k); was = H.shape(p, k ? was : null); const j = H.joints(was); // the real joints, as drawn
    const strokes = w.fingers?.length || 1, pushing = k * strokes % 1 < 0.4;
    j.forEach((f, i) => { const miss = Math.hypot(...f.p[3].map((v, x) => v - p.tips[i][x])); assert(was.angles[i].every(Number.isFinite), m); if (w.kind === 'finger' && pushing && k < 0.99 && p.busy.includes(i)) { far = Math.max(far, miss); assert(miss < 1.2, `${m}/${size} finger ${i} of hand ${side} is ${miss.toFixed(2)} from its place at ${k.toFixed(2)}`); } if (last) fast = Math.max(fast, Math.hypot(...f.p[3].map((v, x) => v - last[i].p[3][x]))); });
    last = j; if (Math.round(k * 50) % 4 === 0) { const angle = layers && -(n[0] + n[1] + n[2]) * q * Math.PI / 2 * k, axis = n.findIndex(Boolean), at = layers && layers.map(l => (h - l) * unit * (n[0] + n[1] + n[2])), deep = inside(p, was, side, layers && { axis, lo: k > 0.99 || k < 0.01 ? -1.47 : Math.min(...at) - unit / 2, hi: k > 0.99 || k < 0.01 ? 1.47 : Math.max(...at) + unit / 2, angle: k > 0.99 || k < 0.01 ? 0 : angle }); worst = Math.max(worst, deep); assert(deep < 0.1, `${m}/${size} hand ${side} is ${deep.toFixed(2)} inside the cube at ${k.toFixed(2)}`); }
    if (!layers) continue;
    if (w.kind === 'finger') {
      const strokes = w.fingers.length, u = k * strokes % 1; if (u > 0.41 || u < 0.03 || k > 0.99) continue;
      p.tips.forEach((t, i) => { const at = seen(p, side, i), touching = Math.max(...at.map(Math.abs)) < 1.5 + 0.2 || p.busy.includes(i);
        if (p.busy.includes(i)) { assert(layers.includes(layerOf(at)), `${m} finger ${i} pulls layer ${layerOf(at)}`);
          const later = seen(H.pose(m, size, side, k + 0.004), side, i), v = later.map((x, a) => x - at[a]), turn = -Math.sign(q), way = [turn * (n[1] * at[2] - n[2] * at[1]), turn * (n[2] * at[0] - n[0] * at[2]), turn * (n[0] * at[1] - n[1] * at[0])]; assert(v[0] * way[0] + v[1] * way[1] + v[2] * way[2] > 0, `${m} finger ${i} goes the wrong way at ${k}`);
        } else if (touching) assert(!layers.includes(layerOf(at)), `${m}: holding finger ${i} of hand ${side} blocks the layer`); });
    } else { const mine = side > 0 === (w.hand === 'R'); p.tips.forEach((t, i) => { if (i === 4) return; const at = seen(p, side, i); assert.equal(layers.includes(layerOf(at)), mine, `${m} finger ${i} of hand ${side} at layer ${layerOf(at)}`); }); }
  }
  // A wrist turn must carry the hand exactly as far as the layer.
  if (w.kind === 'wrist') { const s = w.hand === 'R' ? 1 : -1, d = H.pose(m, size, s, 1).ax - H.pose(m, size, s, 0).ax; assert(Math.abs(d - -q * n[0] * Math.PI / 2) < 1e-9, m + ' wrist'); }
}
// Changing the grip between two moves must not cut through the cube either.
let between = 0; const some = [null, 'U', "U'", 'R', "R'", 'F', "F'", 'D', 'B', 'L', 'U2', 'F2'];
for (const a of some) for (const b of some.slice(1)) for (const side of [1, -1]) {
  const size = 5, A = H.pose(a, size, side, 1), B = H.pose(b, size, side, 0); let was = null; if (a) for (let k = 0; k <= 1.001; k += 0.1) was = H.shape(H.pose(a, size, side, k), was); else was = H.shape(A, null);
  for (let k = 0.1; k < 1; k += 0.1) { const p = H.mix(A, B, k); was = H.shape(p, was); between = Math.max(between, inside(p, was, side, { axis: 0, lo: -1.47, hi: 1.47, angle: 0 })); assert(between < 0.12, `${a} to ${b}: hand ${side} is ${between.toFixed(2)} inside the cube`); }
}
console.log(`${count} moves: fingers on the right layer and going the right way. The whole hand goes at most ${worst.toFixed(2)} into the turning cube (${between.toFixed(2)} between moves; the cube is 3 wide). Pushing fingers stay within ${far.toFixed(2)} of their spot; fastest step ${fast.toFixed(2)}`);
