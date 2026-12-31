// node test/fit.test.js [cubes]   Six sides, shuffled and turned at random, must come back as the cube they came from.
const assert = require('assert'), C = global.Cube = require('../docs/js/cube.js'), S = global.Scan = require('../docs/js/scan.js'), F = require('../docs/js/fit.js'), N = +process.argv[2] || 60;
const PAINT = { U: [235, 205, 40], R: [240, 105, 35], F: [15, 150, 75], D: [225, 228, 226], L: [180, 25, 38], B: [18, 70, 170] }, rnd = (a, b) => a + Math.random() * (b - a), pick = n => Math.floor(Math.random() * n);
const shoot = (s, o) => { const a = s.length / 6, order = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5); return order.map(f => { const g = rnd(1 - o.light, 1), side = F.spin(s.slice(f * a, f * a + a), pick(4)); return [...side].map(c => PAINT[c].map((v, k) => Math.min(255, v * g * o.cast[k] + rnd(-o.noise, o.noise)))); }); };
const spoil = (shots, n) => { const mid = (shots[0].length - 1) / 2; for (let i = 0; i < n; i++) { const s = shots[pick(6)]; let k; do k = pick(s.length); while (k === mid); const p = s[k], to = p[0] > 150 && p[1] < 130 ? (p[1] > 60 ? PAINT.L : PAINT.R) : PAINT[C.FACES[pick(6)]]; s[k] = p.map((v, x) => v * 0.42 + to[x] * 0.58); } return shots; };
for (const n of [3, 5]) for (const [name, o] of Object.entries({ clean: { noise: 6, light: 0.2, cast: [1, 1, 1] }, 'warm light': { noise: 10, light: 0.35, cast: [1.05, 0.88, 0.66] }, '1 blurred': { noise: 8, light: 0.25, cast: [1, 1, 1], bad: 1 }, '3 blurred': { noise: 8, light: 0.25, cast: [1, 1, 1], bad: 3 } })) {
  let one = 0, many = 0, none = 0, most = 0, wrong = 0; const ms = [], count = n === 5 ? Math.ceil(N / 2) : N;
  for (let q = 0; q < count; q++) {
    const s = C.applyAll(C.solvedOf(n), C.scramble(n === 5 ? 60 : 25, Math.random, n)), shots = spoil(shoot(s, o), o.bad || 0), t = Date.now(), r = F.assemble(shots); ms.push(Date.now() - t); most = Math.max(most, r.found.length);
    for (const c of r.found) assert(C.validate(c.state).ok); const hit = r.found.some(c => c.state === s);
    if (!r.found.length) { none++; assert(r.guess); } else if (!hit) wrong++; else if (r.found.length === 1) one++; else many++;
    // Asking about the side that tells them apart must lead to the right one within a few answers.
    if (hit) { let left = r.found, asked = 0; while (left.length > 1) { const w = F.question(left), i = C.FACES.indexOf(w.side), a = n * n; left = w.looks.get(s.slice(i * a, i * a + a)); assert(left && ++asked < 7); } assert.equal(left[0].state, s); }
    for (let i = 0; i < 6; i++) { const again = F.spin(shots[i], pick(4)).map(p => p.map(v => v * 0.85 + rnd(-6, 6))); assert(F.alike(shots[i], again), 'same side not recognised'); for (let j = 0; j < i; j++) assert(!F.alike(shots[i], shots[j]), 'two sides taken for one'); }
  }
  ms.sort((a, b) => a - b); console.log(`${n}x${n} ${name.padEnd(10)} right at once ${one}/${count}  has to ask ${many} (at most ${most} cubes)  no fit ${none}  wrong cube ${wrong}  ${ms[ms.length >> 1]}ms, slowest ${ms.at(-1)}ms`);
  if (!o.bad) { assert.equal(wrong, 0); assert(none <= count * 0.02); }
}
for (const n of [3, 5]) { const r = F.assemble(shoot(C.solvedOf(n), { noise: 5, light: 0.2, cast: [1, 1, 1] })); assert.equal(r.found.length, 1); assert(C.isSolved(r.found[0].state)); }
// Naming sides while the scan goes on: right for any order, a red that comes after an orange that looked red moves it over, and a second red is a stretch.
for (let q = 0; q < 200; q++) { const o = [...C.FACES].sort(() => Math.random() - 0.5), mids = o.map(f => { const g = rnd(0.6, 1); return PAINT[f].map(v => v * g + rnd(-5, 5)); }); mids.forEach((_, i) => { const r = F.names(mids.slice(0, i + 1)); assert.deepEqual(r.names, o.slice(0, i + 1)); assert(Math.max(...r.off) <= 12); }); }
assert.deepEqual(F.names([[200, 56, 41]]).names, ['L']); assert.deepEqual(F.names([[200, 56, 41], PAINT.L]).names, ['R', 'L']); assert(Math.max(...F.names([[200, 56, 41], PAINT.L]).off) <= 12); assert(Math.max(...F.names([PAINT.L, PAINT.L]).off) > 12); assert.deepEqual(F.names([]).names, []);
console.log('all passed');
