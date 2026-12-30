/* The beginner layer-by-layer method, as a lesson: stages, and inside each stage small
   groups of moves with the reason for them. Yellow stays on top the whole way.
   focus lists the pieces a group is about, as sorted colour letters, e.g. "DFR". */
(function (root) {
  'use strict';
  if (!root.Cube && typeof require === 'function') require('./cube.js');
  const Cube = root.Cube, { apply, applyAll, parse, centre } = Cube;
  const COLOUR = { U: 'yellow', R: 'orange', F: 'green', D: 'white', L: 'red', B: 'blue' };
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const sorted = w => w.split('').sort().join('');
  const names = w => list(w.split('').map(x => COLOUR[x]));
  const at = (s, t) => t.map(i => s[i]).join('');
  const [URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB] = Cube.CORNERS;
  const [UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR] = Cube.EDGES;
  const home = (s, t) => t.every(i => s[i] === s[Math.floor(i / 9) * 9 + 4]);
  const placed = (s, t) => sorted(at(s, t)) === sorted(t.map(i => s[Math.floor(i / 9) * 9 + 4]).join(''));
  const spin = (m, k) => k === 0 ? [] : [m + ['', '', '2', "'"][k]];
  const cost = k => k === 0 ? 0 : k === 2 ? 1.5 : 1;

  const STAGES = [
    { id: 'daisy', title: 'Make a daisy', goal: 'Four white edges around the yellow middle',
      about: 'Middle squares never move, so they tell you what colour each side will be. Start by bringing the four white edges up around the yellow middle. White has to face up. Where each petal sits does not matter yet.' },
    { id: 'cross', title: 'Turn it into a white cross', goal: 'A white cross on the bottom, with matching sides',
      about: 'Every petal has a second colour on its side. Line that colour up with the matching middle, then turn that side twice. The petal swings down to the bottom, white first.' },
    { id: 'corners', title: 'Fill in the white corners', goal: 'The whole bottom layer',
      about: 'Each white corner belongs between the two sides whose colours it carries. Bring it above its home, hold that spot at the front right, and tuck it in.' },
    { id: 'middle', title: 'Fill in the middle layer', goal: 'The bottom two layers',
      about: 'Look for top edges with no yellow on them. Those belong in the middle layer. Match the side colour to its middle, then send the edge down to the right or to the left.' },
    { id: 'ycross', title: 'Make a yellow cross', goal: 'A yellow cross on top',
      about: 'Only look at the yellow edges on top. You will see a dot, a corner shape, a line or a cross. One short sequence takes you from each shape to the next.' },
    { id: 'yedges', title: 'Match the yellow edges', goal: 'The cross edges agree with their sides',
      about: 'The cross is there, but its side colours may be in the wrong order. This sequence swaps edges around the top and leaves everything below alone.' },
    { id: 'ycorners', title: 'Put the last corners in place', goal: 'Every corner in its own spot, even if it is twisted',
      about: 'A corner is in the right place when its three colours match the three sides it touches. It may still be twisted. This sequence keeps the front right corner still and moves the other three round.' },
    { id: 'twist', title: 'Twist the last corners', goal: 'A solved cube',
      about: 'Repeat one four-move sequence until the front right corner shows yellow on top. Then turn only the top layer to bring the next corner in. The lower layers look broken until the last corner is done, so do not stop halfway.' }
  ];

  const crossDone = s => [DR, DF, DL, DB].every(t => home(s, t));
  const firstLayer = s => crossDone(s) && [DFR, DLF, DBL, DRB].every(t => home(s, t));
  const twoLayers = s => firstLayer(s) && [FR, FL, BL, BR].every(t => home(s, t));
  const yellowCross = s => [1, 3, 5, 7].every(i => s[i] === 'U');
  const topEdges = s => [UR, UF, UL, UB].every(t => home(s, t));
  // Furthest finished part of the method, for telling someone what is still intact.
  function progress(s) {
    if (Cube.isSolved(s)) return 'solved';
    if (twoLayers(s)) return topEdges(s) ? 'yedges' : yellowCross(s) ? 'ycross' : 'middle';
    return firstLayer(s) ? 'corners' : crossDone(s) ? 'cross' : null;
  }

  function solve(start) {
    let s = start; const groups = [];
    const add = (stage, title, text, moves, focus) => {
      if (typeof moves === 'string') moves = parse(moves);
      if (!moves.length) return;
      groups.push({ stage, title, text, moves, focus: (focus || []).map(sorted) });
      s = applyAll(s, moves);
    };
    let guard = 0; const tick = () => { if (++guard > 120) throw new Error('The lesson could not be worked out for this cube.'); };

    if (!crossDone(s)) {
      // Daisy
      const tops = [[UR, 'DR'], [UF, 'DF'], [UL, 'DL'], [UB, 'DB']], bottoms = [DR, DF, DL, DB];
      const petals = q => tops.filter(([t]) => q[t[0]] === 'D').map(([t]) => at(q, t));
      const good = q => { let n = 0; for (const [t] of tops) if (q[t[0]] === 'D') n++; for (const t of bottoms) if (home(q, t)) n++; return n; };
      const order = ['U', "U'", 'F', "F'", 'R', "R'", 'L', "L'", 'D', "D'", 'F2', 'R2', 'L2', 'U2', 'D2', 'B', "B'", 'B2'];
      const find = (q, want, left, path) => {
        if (good(q) >= want && !left) return path;
        if (!left) return null;
        for (const m of order) { if (path.length && path[path.length - 1][0] === m[0]) continue; const r = find(apply(q, m), want, left - 1, path.concat(m)); if (r) return r; }
        return null;
      };
      while (good(s) < 4) {
        tick(); const had = petals(s); let r = null;
        for (let d = 1; !r; d++) r = find(s, good(s) + 1, d, []);
        const now = petals(applyAll(s, r)), fresh = now.filter(p => !had.includes(p)), piece = fresh[0] || now[0] || 'DF';
        add('daisy', `Bring up the ${names(piece)} edge`, `Find the highlighted ${names(piece)} edge. These moves lift it to the top with white facing up${had.length ? ', without losing the petals you already have' : ''}.`, r, [piece]);
      }
      // Cross
      while (!crossDone(s)) {
        tick(); const sides = [['F', UF], ['R', UR], ['B', UB], ['L', UL]]; let best = null;
        for (let k = 0; k < 4; k++) { const q = k ? apply(s, spin('U', k)[0]) : s; for (const [f, t] of sides) if (q[t[0]] === 'D' && q[t[1]] === centre(q, f) && (!best || cost(k) < best.c)) best = { c: cost(k), k, f, piece: at(q, t) }; }
        const c = COLOUR[best.piece[1]];
        add('cross', `Send the ${c} petal down`, `${best.k ? `Turn the top until the petal's ${c} side sits above the ${c} middle.` : `The petal's ${c} side already sits above the ${c} middle.`} Then turn that side twice.`, spin('U', best.k).concat(best.f + '2'), [best.piece]);
      }
    }

    // White corners
    while (!firstLayer(s)) {
      tick(); let best = null;
      for (let y = 0; y < 4; y++) {
        const q = applyAll(s, spin('y', y)), want = sorted('D' + centre(q, 'F') + centre(q, 'R'));
        for (let u = 0; u < 4; u++) { const w = at(applyAll(q, spin('U', u)), URF); if (sorted(w) === want && (!best || cost(y) + cost(u) < best.c)) best = { c: cost(y) + cost(u), y, u, w }; }
      }
      if (best) {
        const { w, y, u } = best, side = w.indexOf('D');
        const [alg, how] = [
          ["R U2 R' U' R U R'", 'White faces up. Turn it to the side first, then tuck it in'],
          ["R U R'", 'White faces right, so tuck it in with the right side'],
          ["F' U' F", 'White faces you, so tuck it in with the front side']][side];
        add('corners', `Place the ${names(w)} corner`, `${y ? 'Turn the whole cube so the empty spot is at the front right. ' : ''}${u ? 'Bring the corner above that spot. ' : 'The corner is right above its spot. '}${how}: ${alg}`, spin('y', y).concat(spin('U', u), parse(alg)), [w]);
      } else {
        let y = 0; while (home(applyAll(s, spin('y', y)), DFR) || !at(applyAll(s, spin('y', y)), DFR).includes('D')) y++;
        const w = at(applyAll(s, spin('y', y)), DFR);
        add('corners', `Free the ${names(w)} corner`, `This white corner is stuck in the bottom layer the wrong way. Hold it at the front right and lift it out: R U R'`, spin('y', y).concat(parse("R U R'")), [w]);
      }
    }

    // Middle layer
    while (!twoLayers(s)) {
      tick(); let best = null;
      for (let y = 0; y < 4; y++) for (let u = 0; u < 4; u++) {
        const q = applyAll(s, spin('y', y).concat(spin('U', u))), w = at(q, UF);
        if (!w.includes('U') && w[1] === centre(q, 'F') && (!best || cost(y) + cost(u) < best.c)) best = { c: cost(y) + cost(u), y, u, w, right: w[0] === centre(q, 'R') };
      }
      if (best) {
        const alg = best.right ? "U R U' R' U' F' U F" : "U' L' U L U F U' F'";
        add('middle', `Place the ${names(best.w)} edge`, `Match the edge's ${COLOUR[best.w[1]]} side to the ${COLOUR[best.w[1]]} middle at the front. Its top colour is ${COLOUR[best.w[0]]}, which is on the ${best.right ? 'right' : 'left'}, so send it down to the ${best.right ? 'right' : 'left'}: ${alg}`, spin('y', best.y).concat(spin('U', best.u), parse(alg)), [best.w]);
      } else {
        let y = 0; while (home(applyAll(s, spin('y', y)), FR) || at(applyAll(s, spin('y', y)), FR).includes('U')) y++;
        const w = at(applyAll(s, spin('y', y)), FR);
        add('middle', `Free the ${names(w)} edge`, `This edge is in the middle layer but in the wrong place or flipped. Hold it at the front right and use the "to the right" sequence to push it out: U R U' R' U' F' U F`, spin('y', y).concat(parse("U R U' R' U' F' U F")), [w]);
      }
    }

    // Yellow cross
    const CROSS = "F R U R' U' F'";
    while (!yellowCross(s)) {
      tick(); const n = [1, 3, 5, 7].filter(i => s[i] === 'U').length;
      const ys = q => [UR, UF, UL, UB].filter(t => q[t[0]] === 'U').map(t => at(q, t));
      if (n < 2) add('ycross', 'From a dot', `Only the yellow middle shows, with no yellow edges next to it. Do the sequence once from any side: ${CROSS}`, CROSS, []);
      else {
        const line = (s[1] === 'U' && s[7] === 'U') || (s[3] === 'U' && s[5] === 'U');
        let u = 0; while (!(q => line ? q[3] === 'U' && q[5] === 'U' : q[1] === 'U' && q[3] === 'U')(applyAll(s, spin('U', u)))) u++;
        add('ycross', line ? 'From a line' : 'From a corner shape', `${line ? 'Two yellow edges make a line. Hold the line going left to right' : 'Two yellow edges make a corner shape. Hold them at the back and the left'}, then: ${CROSS}`, spin('U', u).concat(parse(CROSS)), ys(s));
      }
    }

    // Yellow edges
    const SWAP = "R U R' U R U2 R' U";
    while (!topEdges(s)) {
      tick(); let pick = null;
      const all = [UR, UF, UL, UB];
      for (let u = 0; u < 4 && !pick; u++) if (topEdges(applyAll(s, spin('U', u)))) pick = { u, done: true };
      if (pick) { add('yedges', 'Line up the top', 'The edges are in the right order. Turn the top until they match their sides.', spin('U', pick.u)); break; }
      for (let y = 0; y < 4 && !pick; y++) for (let u = 0; u < 4 && !pick; u++) {
        const q = applyAll(s, spin('y', y).concat(spin('U', u)));
        if (home(q, UB) && home(q, UR)) pick = { y, u };
      }
      if (pick) add('yedges', 'Swap two edges', `Turn the top until two edges next to each other match their sides. Hold those two at the back and the right, then: ${SWAP}`, spin('y', pick.y).concat(spin('U', pick.u), parse(SWAP)), all.map(t => at(s, t)));
      else add('yedges', 'Break up opposite edges', `Only edges across from each other can be matched. Do the sequence once from any side, and two neighbours will match afterwards: ${SWAP}`, SWAP, all.map(t => at(s, t)));
    }

    // Corner places
    const CYCLE = "U R U' L' U R' U' L", tops = [URF, UFL, ULB, UBR];
    while (!tops.every(t => placed(s, t))) {
      tick(); let y = 0; while (y < 4 && !placed(applyAll(s, spin('y', y)), URF)) y++;
      if (y < 4) { const w = at(applyAll(s, spin('y', y)), URF); add('ycorners', 'Move the other three', `The ${names(w)} corner is already in its place. Hold it at the front right, then: ${CYCLE}`, spin('y', y).concat(parse(CYCLE)), [w]); }
      else add('ycorners', 'No corner in place yet', `None of the top corners is in its place. Do the sequence once from any side and one of them will be: ${CYCLE}`, CYCLE, []);
    }

    // Corner twists
    while (!Cube.isSolved(s)) {
      tick(); let u = 0; while (u < 4 && applyAll(s, spin('U', u))[8] === 'U') u++;
      if (u === 4) { u = 1; while (!Cube.isSolved(applyAll(s, spin('U', u)))) u++; add('twist', 'Last turn', 'Every corner is done. Turn the top to line everything up.', spin('U', u)); break; }
      const q = applyAll(s, spin('U', u)), w = at(q, URF); let n = 0, r = q;
      while (r[8] !== 'U') { r = applyAll(r, "R' D' R D R' D' R D"); n += 2; }
      const alg = []; for (let i = 0; i < n; i++) alg.push(...parse("R' D' R D"));
      add('twist', `Twist the ${names(w)} corner`, `${u ? 'Turn only the top layer to bring this corner to the front right. ' : ''}Do R' D' R D ${n} times, until yellow is on top. Keep holding the cube the same way.`, spin('U', u).concat(alg), [w]);
    }
    return { stages: STAGES, groups, end: s };
  }

  root.Lesson = { solve, progress, STAGES, COLOUR };
  if (typeof module !== 'undefined') module.exports = root.Lesson;
})(typeof self !== 'undefined' ? self : globalThis);
