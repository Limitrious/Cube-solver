/* 5x5 by reduction: gather the centres, pair the edges, then the cube turns like a 3x3.
   Steps are chosen from a catalogue of short, well-known patterns (take a layer out, turn,
   bring it back; and three-piece cycles). Each pick is the one that places most per move
   without disturbing what is finished, which also makes each step easy to explain. */
(function (root) {
  'use strict';
  if (!root.Cube && typeof importScripts === 'function') importScripts('cube.js');
  if (!root.Cube && typeof require === 'function') require('./cube.js');
  const Cube = root.Cube, F6 = Cube.FACES, COLOUR = ['yellow', 'orange', 'green', 'white', 'red', 'blue'];
  const { perm, stickers } = Cube.geometry(5), inv = Cube.inverse, face = m => Cube.info(m).face;
  const three = b => [b, b + "'", b + '2'], all = b => F6.split('').flatMap(f => three(b.replace('#', f)));
  const OUTER = all('#'), WIDE = all('#w'), INNER = all('2#'), MID = ['U', 'R', 'F'].flatMap(f => three('3' + f));
  const axis = f => F6.indexOf(f) % 3;

  // Work on just the stickers a phase cares about, as small typed arrays.
  function tableFor(ids) {
    const at = new Map(ids.map((x, i) => [x, i])), t = {};
    for (const m in perm) t[m] = Uint8Array.from(ids, x => at.get(perm[m][x]));
    const identity = Uint8Array.from(ids, (_, i) => i);
    const run = ms => { let p = identity; for (const m of ms) { const q = t[m], r = new Uint8Array(p.length); for (let i = 0; i < r.length; i++) r[i] = p[q[i]]; p = r; } return p; };
    return { run, t };
  }
  const changes = p => { const d = []; for (let i = 0; i < p.length; i++) if (p[i] !== i) d.push(i, p[i]); return Uint8Array.from(d); };

  const CENTRE_IDS = [], EDGE_IDS = [], edgeAt = new Map();
  stickers.forEach((s, i) => { const big = s.pos.filter(v => Math.abs(v) === 2).length; if (big === 1) CENTRE_IDS.push(i); if (big === 2) EDGE_IDS.push(i); });
  let CAT = null;
  function catalogue() {
    if (CAT) return CAT;
    const C = tableFor(CENTRE_IDS), E = tableFor(EDGE_IDS), centres = [], seen = new Map();
    const addC = (moves, kind) => {
      const ch = changes(C.run(moves)); if (!ch.length) return;
      const k = ch.join(); const old = seen.get(k); if (old !== undefined && centres[old].moves.length <= moves.length) return;
      const e = { moves, ch, kind }; if (old !== undefined) centres[old] = e; else { seen.set(k, centres.length); centres.push(e); }
    };
    const lay = WIDE.concat(INNER);
    for (const w of lay) { addC([w], 'slide'); for (const a of OUTER) { if (axis(face(a)) === axis(face(w))) continue; addC([a, w], 'slide'); addC([w, a, inv(w)], 'out'); for (const b of OUTER) if (face(b) !== face(a) && axis(face(b)) !== axis(face(w))) addC([b, w, a, inv(w)], 'out'); } }
    // Three-piece cycles: layer, (turn, layer, turn back), and undo both.
    const slim = INNER.concat(MID), cycles = [];
    for (const s of slim) for (const T of OUTER) for (const t of slim) {
      if (axis(face(T)) === axis(face(t)) || axis(face(T)) === axis(face(s))) continue;
      const ms = [s, T, t, inv(T), inv(s), T, inv(t), inv(T)], ch = changes(C.run(ms)); if (ch.length === 6) cycles.push(ms);
    }
    for (const ms of cycles) { addC(ms, 'cycle'); }
    for (const ms of cycles) for (const a of OUTER) { if (a !== ms[7] ) addC([a, ...ms, inv(a)], 'cycle'); }

    // Edge steps. Any that would mix finished centres are dropped here, once.
    const sameSide = p => { for (let i = 0; i < p.length; i++) if (Math.floor(i / 9) !== Math.floor(p[i] / 9)) return false; return true; };
    const edges = [], eseen = new Map();
    const addE = (moves, kind) => {
      if (!sameSide(C.run(moves))) return; const p = E.run(moves), k = p.join(), old = eseen.get(k);
      if (old !== undefined && edges[old].moves.length <= moves.length) return;
      const e = { moves, p, ch: changes(p), kind }; if (old !== undefined) edges[old] = e; else { eseen.set(k, edges.length); edges.push(e); }
    };
    const swaps = [];
    for (const X of OUTER) for (const T of OUTER) if (axis(face(X)) !== axis(face(T))) {
      swaps.push([X, T, inv(X)]);
      if (!X.endsWith('2') && !T.endsWith('2')) for (const Y of OUTER) if (!Y.endsWith('2') && axis(face(Y)) !== axis(face(X)) && axis(face(Y)) !== axis(face(T))) swaps.push([X, Y, T, inv(X), inv(Y)]);
    }
    for (const s of WIDE.concat(INNER)) for (const w of swaps) {
      if (axis(face(w[0])) === axis(face(s))) continue;
      addE([s, ...w, inv(s)], 'pair');
      if (w.length === 3 && !s.includes('w')) addE([s, ...w, inv(s), w[0], inv(w[1]), inv(w[0])], 'cycle');
    }
    const parity = Cube.parse("2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2");
    edges.sort((a, b) => a.moves.length - b.moves.length);
    CAT = { C, E, centres, edges, parity: { moves: parity, p: E.run(parity) } };
    return CAT;
  }

  // For every edge place: the middle piece's two stickers and its two neighbours, as EDGE_IDS slots.
  let SLOTS = null;
  function slots() {
    if (SLOTS) return SLOTS; const at = new Map(EDGE_IDS.map((x, i) => [x, i])), byPos = new Map();
    stickers.forEach((s, i) => { if (at.has(i)) byPos.set(s.pos.join() + s.face, at.get(i)); });
    SLOTS = [];
    stickers.forEach((s, i) => {
      if (!at.has(i) || !s.pos.includes(0)) return; const z = s.pos.indexOf(0), other = stickers.find((o, j) => j !== i && o.pos.join() === s.pos.join());
      if (F6.indexOf(s.face) > F6.indexOf(other.face)) return;
      const near = d => { const p = s.pos.slice(); p[z] = d; return [byPos.get(p.join() + s.face), byPos.get(p.join() + other.face)]; };
      SLOTS.push([near(0), near(1), near(-1)]);
    });
    return SLOTS;
  }
  // How many of the 24 outer edge pieces would match their middle after steps q then p. No allocation: this runs millions of times.
  let FLAT = null;
  function pairedAfter(c, p) {
    if (!FLAT) FLAT = Uint8Array.from(slots().flatMap(([m, a, b]) => [m[0], m[1], a[0], a[1], m[0], m[1], b[0], b[1]]));
    let n = 0; for (let i = 0; i < 96; i += 4) if (c[p[FLAT[i + 2]]] === c[p[FLAT[i]]] && c[p[FLAT[i + 3]]] === c[p[FLAT[i + 1]]]) n++;
    return n;
  }
  const paired = c => { let n = 0; for (const [m, a, b] of slots()) { if (c[a[0]] === c[m[0]] && c[a[1]] === c[m[1]]) n++; if (c[b[0]] === c[m[0]] && c[b[1]] === c[m[1]]) n++; } return n; };
  const move = (c, p) => { const o = new Uint8Array(c.length); for (let i = 0; i < o.length; i++) o[i] = c[p[i]]; return o; };
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  // Returns {groups, state}: state still has 150 letters but turns like a 3x3.
  function reduce(start) {
    const cat = catalogue(), groups = []; let s = start;
    const letters = ids => Uint8Array.from(ids, i => F6.indexOf(s[i]));
    const push = (stage, title, text, moves, focus = []) => { groups.push({ stage, title, text, moves, focus }); s = Cube.applyAll(s, moves); };

    // Centres: white, yellow, then the four sides.
    const done = []; const order = [3, 0, 2, 5, 1, 4];
    for (const f of order) {
      for (let guard = 0; ; guard++) {
        const c = letters(CENTRE_IDS), have = k => { let n = 0; for (let i = 0; i < 9; i++) if (c[k * 9 + i] === k) n++; return n; };
        const n = have(f); if (n === 9) break; if (guard > 40) throw new Error('The centres could not be worked out for this cube.');
        let best = null;
        for (const e of cat.centres) {
          let gain = 0, rest = 0, ok = true; const ch = e.ch;
          for (let i = 0; i < ch.length; i += 2) { const side = Math.floor(ch[i] / 9), was = c[ch[i]] === side, now = c[ch[i + 1]] === side; if (was === now) continue; if (side === f) gain += now ? 1 : -1; else if (done.includes(side)) { ok = false; break; } else rest += now ? 1 : -1; }
          if (!ok || gain < 1) continue;
          const score = (gain + rest * 0.35) / (e.moves.length + 0.6); if (!best || score > best.score) best = { score, e, gain };
        }
        if (!best) throw new Error('The centres could not be worked out for this cube.');
        const col = COLOUR[f], left = 9 - n - best.gain, kind = best.e.kind;
        push('centres', `Build the ${col} centre`, `${kind === 'cycle' ? 'This trades three centre squares and leaves everything else in place.' : kind === 'out' ? 'Slide a layer out, turn a side, and slide the layer back.' : `Slide a layer so its ${col} squares land on the ${col} side.`} It adds ${best.gain} ${col} square${best.gain > 1 ? 's' : ''}. ${left ? `${left} still to go.` : `That finishes the ${col} centre.`}`, best.e.moves);
      }
      done.push(f);
    }

    // Edges: 24 outer edge pieces join their 12 middles.
    const { E } = cat, single = OUTER.map(m => [m]), pairs = []; for (const a of OUTER) for (const b of OUTER) if (face(a) !== face(b) && !(axis(face(a)) === axis(face(b)) && a > b)) pairs.push([a, b]);
    const near = [[]].concat(single), far = pairs;
    for (let guard = 0; ; guard++) {
      const c = letters(EDGE_IDS), n = paired(c); if (n === 24) break; if (guard > 60) throw new Error('The edges could not be worked out for this cube.');
      let best = null;
      const search = setups => { for (const pre of setups) {
        const q = pre.length ? move(c, E.run(pre)) : c;
        for (const e of cat.edges) {
          if (best && 4 / (pre.length + e.moves.length + 1) <= best.score) break; // shortest first, and no step joins more than 4
          const g = pairedAfter(q, e.p) - n; if (g < 1) continue;
          const score = g / (pre.length + e.moves.length + 1); if (!best || score > best.score) best = { score, moves: pre.concat(e.moves), g, kind: e.kind };
        }
      } };
      search(near); if (!best) search(far);
      if (!best) {
        // Two pieces left the wrong way round: only the long sequence can do it.
        for (const pre of near.concat(far)) { const g = paired(move(move(c, E.run(pre)), cat.parity.p)) - n; if (!best || g > best.g) best = { g, moves: pre.concat(cat.parity.moves), kind: 'parity' }; }
      }
      const before = c, after = move(c, E.run(best.moves)), key = (q, m) => [F6[q[m[0]]], F6[q[m[1]]]].sort().join('');
      const count = q => { const o = {}; for (const [m, a, b] of slots()) o[key(q, m)] = (q[a[0]] === q[m[0]] && q[a[1]] === q[m[1]] ? 1 : 0) + (q[b[0]] === q[m[0]] && q[b[1]] === q[m[1]] ? 1 : 0); return o; };
      const was = count(before), now = count(after), grew = Object.keys(now).filter(k => now[k] > was[k]), name = k => k.split('').map(x => COLOUR[F6.indexOf(x)]).join('-'), left = 24 - n - best.g;
      const what = best.kind === 'parity' ? 'Fix the flipped edge' : `Pair the ${list(grew.map(name))} edge${grew.length > 1 ? 's' : ''}`;
      const how = best.kind === 'parity' ? 'The last pieces are swapped with each other. This happens on about half of all cubes and needs one long sequence. Take it slowly.'
        : best.kind === 'cycle' ? 'This trades three edge pieces and leaves the rest of the cube alone.' : 'Slide a layer so matching pieces meet, swap that edge out of the way, then slide the layer back to repair the centres.';
      push('edges', what, `${how} ${left > 0 ? `${left} edge piece${left > 1 ? 's' : ''} still to join.` : 'Every edge is now joined up.'}`, best.moves, grew);
    }
    return { groups, state: s };
  }
  root.BigSolver = { reduce, catalogue };
  if (typeof module !== 'undefined') module.exports = root.BigSolver;
})(typeof self !== 'undefined' ? self : globalThis);
