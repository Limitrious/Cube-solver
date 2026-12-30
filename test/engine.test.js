// node test/engine.test.js
const assert = require('assert');
const C = require('../docs/js/cube.js'), S = require('../docs/js/solver-short.js'), L = require('../docs/js/solver-beginner.js'), K = require('../docs/js/checker.js');
const N = +process.argv[2] || 1500;
const mk = (n) => C.applyAll(C.SOLVED, C.scramble(n));
// cube
for (const m of Object.keys(C.PERM)) assert.equal(C.apply(C.apply(C.SOLVED, m), C.inverse(m)), C.SOLVED);
assert(C.isSolved(C.applyAll(C.SOLVED, "R U R' U' ".repeat(6))));
let e = C.SOLVED.split(''); [e[5], e[10]] = [e[10], e[5]]; assert.equal(C.toCubies(e.join('')).code, 'flip');
e = C.SOLVED.split(''); [e[8], e[9], e[20]] = [e[9], e[20], e[8]]; assert.equal(C.toCubies(e.join('')).code, 'twist');
e = C.SOLVED.split(''); [e[10], e[19]] = [e[19], e[10]]; assert.equal(C.toCubies(e.join('')).code, 'parity');
// lesson
let len = [], t = Date.now(), worst = 0;
for (let i = 0; i < N; i++) {
  const s = mk(i % 30), t0 = Date.now(), p = L.solve(s); worst = Math.max(worst, Date.now() - t0);
  const ms = p.groups.flatMap(g => g.moves); assert(C.isSolved(C.applyAll(s, ms))); len.push(ms.length);
}
len.sort((a, b) => a - b); console.log(`lesson: ${N} ok, median ${len[N >> 1]} max ${len[N - 1]} moves, slowest ${worst}ms`);
// short
for (let i = 0; i < 60; i++) { const s = mk(i % 30), m = S.solve(s, 100); assert(C.isSolved(C.applyAll(s, m))); assert(m.length <= 24); }
console.log('short: 60 ok');
// spin repair
let fixed = 0; for (let i = 0; i < 60; i++) {
  const s = mk(25), f = Math.floor(Math.random() * 6), a = s.split(''); [6, 3, 0, 7, 4, 1, 8, 5, 2].forEach((j, k) => { a[f * 9 + k] = s[f * 9 + j]; });
  const r = C.repairSpins(a.join('')); if (r && r.state === s) fixed++;
} console.log(`spin repair: ${fixed}/60`); assert(fixed >= 55);
// checker: a single slip k moves ago must be explained by something that truly undoes it
let exact = 0, slow = 0; const M = 150;
for (let i = 0; i < M; i++) {
  const s = mk(25), ms = L.solve(s).groups.flatMap(g => g.moves), at = 5 + Math.floor(Math.random() * (ms.length - 8)), back = Math.floor(Math.random() * 5), j = at - 1 - back;
  const wrong = i % 3 === 0 ? [] : i % 3 === 1 ? [C.inverse(ms[j])] : ['L'];
  const done = ms.slice(0, j).concat(wrong, ms.slice(j + 1, at)), seen = C.toHome(C.applyAll(s, done)).state;
  const t0 = Date.now(), r = K.check(s, ms, at, seen); slow = Math.max(slow, Date.now() - t0);
  assert.notEqual(r.kind, 'unknown');
  if (r.kind === 'slip') { const st = C.applyAll(r.hand, r.back); assert.equal(st, r.planState); assert(C.isSolved(C.applyAll(st, ms.slice(r.i)))); if (r.i === j) exact++; } else exact++;
}
console.log(`checker: ${exact}/${M} named the exact move, slowest ${slow}ms`);
const s = mk(20), ms = L.solve(s).groups.flatMap(g => g.moves);
assert.equal(K.check(s, ms, 10, C.toHome(C.applyAll(s, ms.slice(0, 10))).state).kind, 'ontrack');
assert.equal(K.check(s, ms, 10, mk(25)).kind, 'unknown');
console.log('all passed');
