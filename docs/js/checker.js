/* "I'm lost": compares a fresh scan with the moves someone was following and looks for one
   slip that explains it. A slip is a wrong turn, a skipped move, an extra turn, or a
   whole-cube turn that was forgotten or made the wrong way. */
(function (root) {
  'use strict';
  if (!root.Cube && typeof require === 'function') require('./cube.js');
  const Cube = root.Cube, { apply, inverse, invertAll } = Cube;
  const homed = s => (Cube.toHome(s) || { state: s }).state;
  const turns = kinds => Cube.FACES.split('').flatMap(f => kinds.flatMap(k => ['', "'", '2'].map(t => k.replace('#', f) + t)));
  const SMALL = turns(['#']), BIG = turns(['#', '#w', '2#', '3#']), side = m => Cube.info(m).face;
  const WHOLE = ['y', "y'", 'y2'];

  // start: state before move 0. moves: the plan. at: moves done according to the page. seen: homed scan.
  function check(start, moves, at, seen) {
    const states = [start]; for (const m of moves) states.push(apply(states[states.length - 1], m));
    const same = []; states.forEach((s, i) => { if (homed(s) === seen) same.push(i); });
    if (same.length) {
      const i = same.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
      return { kind: Math.abs(i - at) === 0 || homed(states[at]) === seen ? 'ontrack' : 'elsewhere', at: homed(states[at]) === seen ? at : i };
    }
    // A 5x5 plan is long, so only look at slips from the last stretch of it.
    const big = start.length === 150, FACE_TURNS = big ? BIG : SMALL, lo = big ? at - 90 : 0, hi = big ? at + 25 : moves.length;
    // Where one slip after i correct moves would leave the cube.
    const slips = new Map();
    states.forEach((s, i) => { if (i < lo || i > hi) return; for (const e of ['', ...FACE_TURNS, ...WHOLE]) { const k = e ? apply(s, e) : s; if (!slips.has(k)) slips.set(k, []); slips.get(k).push({ i, e }); } });
    let best = null;
    for (const turns of big ? Cube.HOLDS : Cube.HOLDS.slice(0, 4)) {
      const hand = Cube.applyAll(seen, turns);
      for (let j = Math.max(0, big ? at - 25 : 0); j <= Math.min(moves.length, hi); j++) {
        let q = hand; // undo planned moves j, j-1, ... and see whether a slip explains what is left
        for (let r = j; r >= Math.max(0, lo); r--) {
          for (const { i, e } of slips.get(q) || []) {
            const instead = r === i + 1, extra = r === i;
            if (!(instead || extra) || (extra && !e)) continue;
            if (instead && e === moves[i]) continue;
            if (extra && WHOLE.includes(e)) continue;
            const score = Math.abs(j - at) * 3 + (j - r) * 0.4 + (extra ? 1 : 0) + (instead && e && side(e) !== side(moves[i]) ? 0.8 : 0) + (instead && !e ? 0.5 : 0);
            if (!best || score < best.score) best = { score, kind: 'slip', i, did: e, expected: instead ? moves[i] : null, resumed: r, at: j, hand, turns };
          }
          if (r) q = apply(q, inverse(moves[r - 1]));
        }
      }
    }
    if (!best) return { kind: 'unknown' };
    // Moves that take the cube in hand back to the point just before the slip.
    const back = invertAll(moves.slice(best.resumed, best.at)).concat(best.did ? [inverse(best.did)] : []);
    return { ...best, back, planState: states[best.i] };
  }
  root.Checker = { check };
  if (typeof module !== 'undefined') module.exports = root.Checker;
})(typeof self !== 'undefined' ? self : globalThis);
