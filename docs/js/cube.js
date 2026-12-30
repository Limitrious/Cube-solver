/* Cube model for 3x3 and 5x5. A state is a string over "URFDLB", one letter per sticker, sides
   in the order U R F D L B, each read left to right and top to bottom: 54 letters for a 3x3,
   150 for a 5x5. The length says which cube it is, so every function here takes either.
   A letter names the side a colour belongs to: U yellow, R orange, F green, D white, L red, B blue.
   Moves: R (outer side), Rw (two outer layers together), 2R (only the second layer in, 5x5),
   3R (the middle layer, 5x5), each with ' or 2, plus whole-cube turns y and x. */
(function (root) {
  'use strict';
  const FACES = 'URFDLB';
  const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
  const solvedOf = n => FACES.split('').map(f => f.repeat(n * n)).join('');
  // Quarter turn clockwise, seen from outside along axis n.
  function turn(v, n) {
    const dot = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    const cross = [n[1] * v[2] - n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1] - n[1] * v[0]];
    return [0, 1, 2].map(i => n[i] * dot - cross[i] + 0);
  }
  // Move name -> {face, layers from the outside in, quarter turns}. layers is null for whole-cube turns.
  function info(m) {
    const q = m.endsWith("'") ? -1 : m.endsWith('2') ? 2 : 1, k = m.replace(/['2]$/, '');
    if (k === 'y' || k === 'x') return { face: k === 'y' ? 'U' : 'R', layers: null, q, base: k };
    if (k.endsWith('w')) return { face: k[0], layers: [0, 1], q, base: k };
    return k.length === 2 ? { face: k[1], layers: [+k[0] - 1], q, base: k } : { face: k, layers: [0], q, base: k };
  }
  const key = (p, n) => p.join() + '|' + n.join();
  // Sticker places and move tables for one size. pos is x right, y up, z towards you, centred on 0.
  function build(n) {
    const h = (n - 1) / 2, stickers = [];
    for (const f of FACES) for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const pos = { U: [c - h, h, r - h], R: [h, h - r, h - c], F: [c - h, h - r, h], D: [c - h, -h, h - r], L: [-h, h - r, c - h], B: [h - c, h - r, -h] }[f];
      stickers.push({ face: f, pos, n: NORMAL[f] });
    }
    const index = new Map(stickers.map((s, i) => [key(s.pos, s.n), i])), perm = {};
    // perm[move][i] = index of the sticker that ends up at i.
    const define = name => {
      const { face, layers } = info(name), a = NORMAL[face], q = stickers.map((_, i) => i);
      stickers.forEach((s, i) => { const depth = h - (s.pos[0] * a[0] + s.pos[1] * a[1] + s.pos[2] * a[2]); if (!layers || layers.includes(depth)) q[index.get(key(turn(s.pos, a), turn(s.n, a)))] = i; });
      const then = (x, y) => y.map(i => x[i]);
      perm[name] = q; perm[name + '2'] = then(q, q); perm[name + "'"] = then(then(q, q), q);
    };
    for (const f of FACES) { define(f); if (n > 3) { define(f + 'w'); define('2' + f); define('3' + f); } }
    define('y'); define('x');
    return { n, stickers, perm };
  }
  const built = {};
  const size = s => s.length === 150 ? 5 : 3;
  const geometry = n => built[n] ||= build(n);
  const STICKERS = geometry(3).stickers, PERM = geometry(3).perm, SOLVED = solvedOf(3);

  const apply = (s, m) => { const p = geometry(size(s)).perm[m]; let o = ''; for (let i = 0; i < p.length; i++) o += s[p[i]]; return o; };
  const parse = t => t.trim().split(/\s+/).filter(Boolean);
  const applyAll = (s, ms) => (typeof ms === 'string' ? parse(ms) : ms).reduce(apply, s);
  const inverse = m => m.endsWith("'") ? m.slice(0, -1) : m.endsWith('2') ? m : m + "'";
  const invertAll = ms => ms.slice().reverse().map(inverse);
  const centre = (s, f) => { const a = s.length / 6; return s[FACES.indexOf(f) * a + (a - 1) / 2]; };
  const isSolved = s => { const a = s.length / 6; for (let i = 0; i < s.length; i++) if (s[i] !== s[i - i % a]) return false; return true; };
  const isState = s => typeof s === 'string' && /^[URFDLB]+$/.test(s) && (s.length === 54 || s.length === 150);

  // The 24 ways to hold a cube, as short lists of whole-cube turns, turns about the upright axis first.
  const HOLDS = (() => {
    const seen = new Set(), out = []; let layer = [[]];
    const add = h => { const k = applyAll(SOLVED, h); if (seen.has(k)) return false; seen.add(k); out.push(h); return true; };
    add([]); for (const m of ['y', "y'", 'y2']) { add([m]); layer.push([m]); }
    while (out.length < 24) { const next = []; for (const h of layer) for (const m of ['x', "x'", 'x2', 'y', "y'", 'y2']) if (add([...h, m])) next.push([...h, m]); layer = next; }
    return out;
  })();
  // Hold the cube with yellow on top and green in front. A middle-layer turn on a 5x5 moves the middle
  // squares, so any of the 24 holds may be needed, not only turns about the upright axis.
  function toHome(s) {
    for (const turns of HOLDS) { const t = applyAll(s, turns); if (centre(t, 'F') === 'F' && centre(t, 'U') === 'U') return { state: t, turns }; }
    return null;
  }
  // The 3x3 hidden in a 5x5: corners, middle edges and fixed middles.
  const CORE = []; for (let f = 0; f < 6; f++) for (const r of [0, 2, 4]) for (const c of [0, 2, 4]) CORE.push(f * 25 + r * 5 + c);
  const core = s => size(s) === 3 ? s : CORE.map(i => s[i]).join('');

  const CORNERS = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]];
  const EDGES = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]];
  const CORNER_NAMES = CORNERS.map(t => t.map(i => SOLVED[i]).join(''));
  const EDGE_NAMES = EDGES.map(t => t.map(i => SOLVED[i]).join(''));

  // Sticker string -> cubies. Returns {ok, cp, co, ep, eo} or {ok:false, code, reason}.
  function toCubies(s) {
    const bad = (code, reason) => ({ ok: false, code, reason });
    for (let i = 0; i < 6; i++) if (s[i * 9 + 4] !== FACES[i]) return bad('centres', 'The middle squares are not in the expected places.');
    for (const f of FACES) if (s.split(f).length !== 10) return bad('count', 'Each colour should appear exactly 9 times.');
    const cp = [], co = [], ep = [], eo = [];
    for (const t of CORNERS) {
      const w = t.map(i => s[i]); const o = w.findIndex(x => x === 'U' || x === 'D');
      const id = o < 0 ? -1 : CORNER_NAMES.indexOf(w[o] + w[(o + 1) % 3] + w[(o + 2) % 3]);
      if (id < 0) return { ...bad('piece', 'One corner has colours that never meet on a real cube.'), at: t };
      if (cp.includes(id)) return { ...bad('piece', 'The same corner piece shows up twice.'), at: t };
      cp.push(id); co.push(o);
    }
    for (const t of EDGES) {
      const w = s[t[0]] + s[t[1]]; let id = EDGE_NAMES.indexOf(w), o = 0;
      if (id < 0) { id = EDGE_NAMES.indexOf(w[1] + w[0]); o = 1; }
      if (id < 0) return { ...bad('piece', 'One edge has colours that never meet on a real cube.'), at: t };
      if (ep.includes(id)) return { ...bad('piece', 'The same edge piece shows up twice.'), at: t };
      ep.push(id); eo.push(o);
    }
    const sum = a => a.reduce((x, y) => x + y, 0);
    if (sum(co) % 3) return bad('twist', 'All the colours fit, but one corner is twisted in place. Turning the sides can never cause that.');
    if (sum(eo) % 2) return bad('flip', 'All the colours fit, but one edge is flipped in place. Turning the sides can never cause that.');
    const parity = a => { let n = 0; for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) if (a[j] > a[i]) n ^= 1; return n; };
    if (parity(cp) !== parity(ep)) return bad('parity', 'All the colours fit, but two pieces are swapped. Turning the sides can never cause that.');
    return { ok: true, cp, co, ep, eo };
  }

  // Is this a real cube, 3x3 or 5x5? at lists the squares to look at first.
  let WINGS = null; // each wing (edge piece beside the middle edge) as two sticker indexes, always the same way round
  function wings() {
    if (WINGS) return WINGS; const { stickers } = geometry(5), at = new Map();
    stickers.forEach((s, i) => { const k = s.pos.join(); at.set(k, (at.get(k) || []).concat(i)); });
    WINGS = []; for (const [k, t] of at) if (t.length === 2 && k.split(',').some(v => Math.abs(v) === 1)) {
      const [a, b] = t.map(i => stickers[i]), p = a.pos, cross = [a.n[1] * b.n[2] - a.n[2] * b.n[1], a.n[2] * b.n[0] - a.n[0] * b.n[2], a.n[0] * b.n[1] - a.n[1] * b.n[0]];
      WINGS.push(cross[0] * p[0] + cross[1] * p[1] + cross[2] * p[2] > 0 ? t : [t[1], t[0]]);
    }
    return WINGS;
  }
  function validate(s) {
    if (size(s) === 3) return toCubies(s);
    const bad = (code, reason, at) => ({ ok: false, code, reason, at });
    for (const f of FACES) if (s.split(f).length !== 26) return bad('count', 'Each colour should appear exactly 25 times.');
    const r = toCubies(core(s)); if (!r.ok) return { ...r, at: r.at && r.at.map(i => CORE[i]) };
    const seen = new Map();
    for (const w of wings()) {
      const c = s[w[0]] + s[w[1]], a = FACES.indexOf(c[0]), b = FACES.indexOf(c[1]);
      if (a % 3 === b % 3) return bad('piece', 'One edge has colours that never meet on a real cube.', w);
      if (seen.has(c)) return bad('piece', 'The same edge piece shows up twice.', w.concat(seen.get(c)));
      seen.set(c, w);
    }
    for (const spots of [[6, 8, 16, 18], [7, 11, 13, 17]]) { const n = {}; for (let f = 0; f < 6; f++) for (const i of spots) n[s[f * 25 + i]] = (n[s[f * 25 + i]] || 0) + 1; for (const f of FACES) if (n[f] !== 4) return bad('piece', 'The squares around the middles do not add up. Check the inner 3 by 3 of each side.'); }
    return { ok: true };
  }

  // A side held at the wrong angle to the camera is a common slip. Try every angle and keep
  // the result only when one reading clearly makes a real cube.
  function repairSpins(s) {
    if (validate(s).ok) return { state: s, spun: [] };
    const a = s.length / 6, n = size(s);
    for (const f of FACES) if (s.split(f).length !== a + 1) return null;
    const quarter = Array.from({ length: a }, (_, i) => (n - 1 - i % n) * n + Math.floor(i / n));
    const spins = [quarter.map((_, i) => i)]; for (let k = 1; k < 4; k++) spins.push(quarter.map(j => spins[k - 1][j]));
    const face = FACES.split('').map((_, i) => spins.map(p => p.map(j => s[i * a + j]).join('')));
    const hits = [];
    for (let m = 1; m < 4096; m++) {
      const k = [0, 1, 2, 3, 4, 5].map(i => (m >> (2 * i)) & 3), t = k.map((x, i) => face[i][x]).join('');
      if (validate(t).ok && !hits.some(h => h.state === t)) hits.push({ state: t, spun: FACES.split('').filter((_, i) => k[i]), turns: Object.fromEntries(FACES.split('').map((f, i) => [f, k[i]])) });
    }
    if (!hits.length) return null;
    hits.sort((x, y) => x.spun.length - y.spun.length);
    return hits.length === 1 || hits[1].spun.length > hits[0].spun.length ? hits[0] : null;
  }

  // Has this 5x5 got its centres gathered, and its edges paired?
  function reduced(s) {
    const side = f => s.slice(f * 25, f * 25 + 25), same = (t, ids) => ids.every(i => t[i] === t[ids[0]]);
    if (![0, 1, 2, 3, 4, 5].every(f => same(side(f), [6, 7, 8, 11, 12, 13, 16, 17, 18]))) return null;
    return [0, 1, 2, 3, 4, 5].every(f => [[1, 2, 3], [21, 22, 23], [5, 10, 15], [9, 14, 19]].every(e => same(side(f), e))) ? 'edges' : 'centres';
  }

  function scramble(len = 22, rnd = Math.random, n = 3) {
    const out = [];
    while (out.length < len) {
      const f = FACES[Math.floor(rnd() * 6)], a = out[out.length - 1], b = out[out.length - 2];
      if (a && a[0] === f) continue;
      if (a && b && b[0] === f && FACES.indexOf(a[0]) % 3 === FACES.indexOf(f) % 3) continue;
      out.push(f + ['', "'", '2'][Math.floor(rnd() * 3)]);
    }
    return n === 5 ? out.map(m => rnd() < 0.5 ? m : m[0] + 'w' + m.slice(1)) : out;
  }

  root.Cube = { FACES, SOLVED, NORMAL, STICKERS, CORNERS, EDGES, PERM, solvedOf, size, geometry, info, core, wings, validate, isState, apply, applyAll, parse, inverse, invertAll, centre, isSolved, HOLDS, toHome, toCubies, repairSpins, reduced, scramble };
  if (typeof module !== 'undefined') module.exports = root.Cube;
})(typeof self !== 'undefined' ? self : globalThis);
