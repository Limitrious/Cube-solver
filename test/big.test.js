// node test/big.test.js [count]   5x5: moves, validity, reduction and both finishes
const assert = require('assert'), C = require('../site/js/cube.js'), B = require('../site/js/solver-big.js'), S = require('../site/js/solver-short.js'), L = require('../site/js/solver-beginner.js');
const N = +process.argv[2] || 60, done = C.solvedOf(5), { perm } = C.geometry(5);
for (const m in perm) assert.equal(C.apply(C.apply(done, m), C.inverse(m)), done);
assert.equal(C.applyAll(done, "Rw R'"), C.apply(done, '2R')); assert.equal(C.wings().length, 24);
let t = Date.now(); const cat = B.catalogue(); console.log(`catalogue: ${cat.centres.length} centre, ${cat.edges.length} edge steps, ${Date.now() - t}ms`);
const len = [], cen = [], ed = [], ms = [];
for (let i = 0; i < N; i++) {
  const s = C.applyAll(done, C.scramble(i % 12 ? 60 : i / 12, Math.random, 5)); assert(C.validate(s).ok, C.validate(s).reason);
  t = Date.now(); const r = B.reduce(s); ms.push(Date.now() - t); const c = C.core(r.state), f = r.groups.flatMap(g => g.moves);
  assert(C.toCubies(c).ok); assert.equal(C.applyAll(s, f), r.state);
  assert(C.isSolved(C.applyAll(r.state, S.solve(c, 60)))); assert(C.isSolved(C.applyAll(r.state, L.solve(c).groups.flatMap(g => g.moves))));
  if (i % 12) { len.push(f.length); cen.push(r.groups.filter(g => g.stage === 'centres').flatMap(g => g.moves).length); ed.push(r.groups.filter(g => g.stage === 'edges').flatMap(g => g.moves).length); }
}
const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; console.log(`${N} ok. centres ${mid(cen)}, edges ${mid(ed)}, reduction ${mid(len)} (max ${len.at(-1)}) moves; ${mid(ms)}ms, slowest ${ms.at(-1)}ms`);
// a side scanned at the wrong angle
const s = C.applyAll(done, C.scramble(60, Math.random, 5)), a = s.split(''); for (let i = 0; i < 25; i++) a[25 + i] = s[25 + (4 - i % 5) * 5 + Math.floor(i / 5)];
t = Date.now(); assert.equal(C.repairSpins(a.join('')).state, s); console.log(`spin repair ok, ${Date.now() - t}ms`);
const w = C.wings()[3], b = s.split(''); [b[w[0]], b[w[1]]] = [b[w[1]], b[w[0]]]; assert.equal(C.validate(b.join('')).code, 'piece'); 
// at any point in a plan, a scan held yellow-up green-front must be accepted and recognised, slip or no slip
const K = require('../site/js/checker.js'); let slow = 0, named = 0, tries = 0, mids = 0;
for (let i = 0; i < 8; i++) {
  const st = C.applyAll(done, C.scramble(60, Math.random, 5)), r = B.reduce(st), ms = r.groups.flatMap(g => g.moves).concat(S.solve(C.core(r.state), 60)); let q = st;
  ms.forEach((m, k) => { q = C.apply(q, m); const h = C.toHome(q); if (h.turns.length) mids++; assert(C.validate(h.state).ok, `step ${k}`); });
  for (let k = 0; k < 6; k++) {
    const at = 5 + Math.floor(Math.random() * (ms.length - 8)), j = at - 1 - Math.floor(Math.random() * 4), wrong = k % 2 ? [] : [ms[j].endsWith('2') ? ms[j].slice(0, -1) : C.inverse(ms[j])];
    assert.equal(K.check(st, ms, at, C.toHome(C.applyAll(st, ms.slice(0, at))).state).kind, 'ontrack');
    const seen = C.toHome(C.applyAll(st, ms.slice(0, j).concat(wrong, ms.slice(j + 1, at)))).state; assert(C.validate(seen).ok); t = Date.now(); const v = K.check(st, ms, at, seen); slow = Math.max(slow, Date.now() - t); tries++;
    assert.notEqual(v.kind, 'unknown'); if (v.kind === 'slip') { assert.equal(C.applyAll(seen, v.turns.concat(v.back)), v.planState); assert(C.isSolved(C.applyAll(v.planState, ms.slice(v.i)))); if (v.i === j) named++; } else named++;
  }
}
// a middle layer turned the wrong way must be traced too
for (const [m, did] of [['3R', "3R'"], ["3U'", '3U'], ['3F2', '3F']]) {
  const st = C.applyAll(done, C.scramble(60, Math.random, 5)), ms = ['R', 'U2', "F'", m, 'Lw', 'D', "B'", 'R2'], v = K.check(st, ms, 5, C.toHome(C.applyAll(st, ['R', 'U2', "F'", did, 'Lw'])).state);
  assert.equal(v.kind, 'slip', `wrong ${m} not traced`);
}
assert(mids > 0); console.log(`5x5 checker: ${named}/${tries} named the exact move, slowest ${slow}ms, ${mids} points with moved middles accepted`); console.log('all passed');
