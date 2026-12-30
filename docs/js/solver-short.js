/* Short solutions (usually about 20 turns) with Kociemba's two-phase method.
   Runs as a Web Worker; also loads as a plain script where workers are blocked. */
(function (root) {
  'use strict';
  if (!root.Cube && typeof importScripts === 'function') importScripts('cube.js');
  if (!root.Cube && typeof require === 'function') require('./cube.js');
  const Cube = root.Cube;
  const MOVES = []; for (const f of Cube.FACES) for (const t of ['', '2', "'"]) MOVES.push(f + t);
  const P2 = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16]; // U* D* R2 F2 L2 B2
  const mul = (a, b) => ({
    cp: b.cp.map(i => a.cp[i]), co: b.cp.map((i, k) => (a.co[i] + b.co[k]) % 3),
    ep: b.ep.map(i => a.ep[i]), eo: b.ep.map((i, k) => (a.eo[i] + b.eo[k]) % 2)
  });
  const range = n => Array.from({ length: n }, (_, i) => i);
  const id = () => ({ cp: range(8), co: Array(8).fill(0), ep: range(12), eo: Array(12).fill(0) });

  const rank = p => { let r = 0; for (let i = 0; i < p.length; i++) { let c = 0; for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) c++; r = r * (p.length - i) + c; } return r; };
  const unrank = (r, n) => { const d = []; for (let i = 1; i <= n; i++) { d.unshift(r % i); r = Math.floor(r / i); } const pool = range(n); return d.map(k => pool.splice(k, 1)[0]); };
  const COMBOS = []; for (let m = 0; m < 4096; m++) { let b = 0; for (let i = 0; i < 12; i++) b += m >> i & 1; if (b === 4) COMBOS.push(m); }
  const COMBO_AT = new Int16Array(4096); COMBOS.forEach((m, i) => { COMBO_AT[m] = i; });
  const GOAL_SLICE = COMBO_AT[0xF00];

  const digits = (n, base, len, mod) => { const a = []; let s = 0; for (let i = 0; i < len - 1; i++) { a.push(n % base); s += n % base; n = Math.floor(n / base); } a.push((mod - s % mod) % mod); return a; };
  const number = (a, base) => { let n = 0; for (let i = a.length - 2; i >= 0; i--) n = n * base + a[i]; return n; };
  const COORD = {
    twist: { n: 2187, get: c => number(c.co, 3), set: n => ({ ...id(), co: digits(n, 3, 8, 3) }) },
    flip: { n: 2048, get: c => number(c.eo, 2), set: n => ({ ...id(), eo: digits(n, 2, 12, 2) }) },
    slice: { n: 495, get: c => { let m = 0; c.ep.forEach((e, i) => { if (e > 7) m |= 1 << i; }); return COMBO_AT[m]; },
      set: n => { let a = 8, b = 0; return { ...id(), ep: range(12).map(i => COMBOS[n] >> i & 1 ? a++ : b++) }; } },
    corner: { n: 40320, get: c => rank(c.cp), set: n => ({ ...id(), cp: unrank(n, 8) }) },
    edge: { n: 40320, get: c => rank(c.ep.slice(0, 8)), set: n => ({ ...id(), ep: unrank(n, 8).concat(8, 9, 10, 11) }) },
    mid: { n: 24, get: c => rank(c.ep.slice(8).map(e => e - 8)), set: n => ({ ...id(), ep: range(8).concat(unrank(n, 4).map(e => e + 8)) }) }
  };
  let T = null;
  function init() {
    if (T) return;
    const mc = MOVES.map(m => Cube.toCubies(Cube.apply(Cube.SOLVED, m)));
    const table = (c, moves) => { const t = new Uint16Array(c.n * moves.length); for (let i = 0; i < c.n; i++) { const q = c.set(i); moves.forEach((m, k) => { t[i * moves.length + k] = c.get(mul(q, mc[m])); }); } return t; };
    const prune = (a, an, b, bn, nm, start) => {
      const d = new Int8Array(an * bn).fill(-1); d[start] = 0; let front = [start];
      for (let depth = 1; front.length; depth++) {
        const next = [];
        for (const x of front) { const i = Math.floor(x / bn), j = x % bn; for (let m = 0; m < nm; m++) { const y = a[i * nm + m] * bn + b[j * nm + m]; if (d[y] < 0) { d[y] = depth; next.push(y); } } }
        front = next;
      }
      return d;
    };
    const all = range(18), t = { mc };
    t.twist = table(COORD.twist, all); t.flip = table(COORD.flip, all); t.slice = table(COORD.slice, all);
    t.corner = table(COORD.corner, P2); t.edge = table(COORD.edge, P2); t.mid = table(COORD.mid, P2);
    t.pTwist = prune(t.twist, 2187, t.slice, 495, 18, GOAL_SLICE);
    t.pFlip = prune(t.flip, 2048, t.slice, 495, 18, GOAL_SLICE);
    t.pCorner = prune(t.corner, 40320, t.mid, 24, 10, 0);
    t.pEdge = prune(t.edge, 40320, t.mid, 24, 10, 0);
    T = t;
  }

  // Same side twice in a row, or opposite sides in the "wrong" order, only repeats work.
  const wasteful = (last, f) => last === f || last === f + 3;

  function solve(state, ms = 700) {
    init();
    const start = Cube.toCubies(state);
    if (!start.ok) throw new Error(start.reason);
    if (Cube.isSolved(state)) return [];
    const stop = Date.now() + ms; let best = null, ticks = 0, over = false;
    const path = [];
    function phase2(c, e, m, left, last, tail) {
      if (!left) return c === 0 && e === 0 && m === 0;
      if (T.pCorner[c * 24 + m] > left || T.pEdge[e * 24 + m] > left) return false;
      for (let k = 0; k < 10; k++) {
        const f = Math.floor(P2[k] / 3); if (wasteful(last, f)) continue;
        tail.push(P2[k]);
        if (phase2(T.corner[c * 10 + k], T.edge[e * 10 + k], T.mid[m * 10 + k], left - 1, f, tail)) return true;
        tail.pop();
      }
      return false;
    }
    function phase1(tw, fl, sl, left, last) {
      if (over) return;
      if ((++ticks & 1023) === 0 && best && Date.now() > stop) { over = true; return; }
      if (!left) {
        if (tw || fl || sl !== GOAL_SLICE) return;
        let c = start; for (const m of path) c = mul(c, T.mc[m]);
        const cc = COORD.corner.get(c), ee = COORD.edge.get(c), mm = COORD.mid.get(c);
        const cap = Math.min(best ? best.length - path.length - 1 : 18, best ? 11 : 18);
        for (let d = Math.max(T.pCorner[cc * 24 + mm], T.pEdge[ee * 24 + mm]); d <= cap; d++) {
          const tail = []; if (phase2(cc, ee, mm, d, last, tail)) { best = path.concat(tail); break; }
        }
        return;
      }
      if (T.pTwist[tw * 495 + sl] > left || T.pFlip[fl * 495 + sl] > left) return;
      for (let m = 0; m < 18; m++) {
        const f = Math.floor(m / 3); if (wasteful(last, f)) continue;
        path.push(m);
        phase1(T.twist[tw * 18 + m], T.flip[fl * 18 + m], T.slice[sl * 18 + m], left - 1, f);
        path.pop();
      }
    }
    const tw = COORD.twist.get(start), fl = COORD.flip.get(start), sl = COORD.slice.get(start);
    for (let d = 0; d < 21 && !over && (!best || d < best.length); d++) phase1(tw, fl, sl, d, -9);
    return best.map(m => MOVES[m]);
  }

  root.ShortSolver = { solve, init };
  if (typeof module !== 'undefined') module.exports = root.ShortSolver;
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    root.onmessage = e => {
      try {
        if (e.data.kind === 'reduce') { if (!root.BigSolver) importScripts('solver-big.js'); root.postMessage({ id: e.data.id, result: root.BigSolver.reduce(e.data.state) }); }
        else root.postMessage({ id: e.data.id, result: e.data.state ? solve(e.data.state) : (init(), null) });
      }
      catch (err) { root.postMessage({ id: e.data.id, error: err.message }); }
    };
  }
})(typeof self !== 'undefined' ? self : globalThis);
