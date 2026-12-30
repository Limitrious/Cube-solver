/* Simple hands that hold the 3D cube and show how each move is made.
   how(m, size) decides the way: 'wrist' (the hand turns the layer it holds), 'finger' (one finger pulls a layer
   while everything else holds still) or 'both' (the whole cube). One rule covers all finger moves: look at where the
   far side of the layer goes, and that hand's finger pulls it there. Front and back turns are the same trick with the
   hands tipped so the fingers lie on top.
   The hand is a modelled, rigged one (vendor/hand.js). Each finger bends at its own joints to reach its place on the cube
   (bend), so nothing here is drawn by hand. The left hand is the mirror image. Units: the cube is 3 wide, centred on 0. */
(function (root) {
  'use strict';
  const Cube = root.Cube || require('./cube.js');
  const NAMES = ['thumb', 'index', 'middle', 'ring', 'little'], TOUCH = 1.8, HOLD = 0.42, EDGE = 0.4; // EDGE: a finger pushes near a corner, where the layer moves away from it

  function how(m, size) {
    const { face, layers, q } = Cube.info(m), unit = 3 / size, half = Math.abs(q) === 2, h = (size - 1) / 2;
    if (!layers) return { kind: 'both', axis: face === 'U' ? 'y' : 'x', q, tip: 0 };
    const sign = 'URF'.includes(face) ? 1 : -1, at = layers.map(d => sign * (h - d) * unit), wide = layers.length === 2; // where the layers sit along their axis
    if ('RL'.includes(face) && layers[0] === 0) return { kind: 'wrist', hand: face, q, half, wide, at, tip: 0, reach: layers.length * unit };
    const cw = q * sign; // clockwise seen from the top, right or front
    if ('RL'.includes(face)) return { kind: 'finger', hand: face, axis: 'x', at, turn: cw, half, fingers: half ? [[1], [1]] : [[1]], tip: 0 };
    // The far side of a layer (the back, or the top for front and back layers) goes right when cw > 0.
    const hand = cw > 0 ? 'R' : 'L', upper = at[0] > 0.01, middle = Math.abs(at[0]) < 0.01;
    const use = wide ? (upper ? [1, 2] : [4, 3]) : middle ? [2] : upper ? [1] : [3];
    return { kind: 'finger', hand, axis: 'UD'.includes(face) ? 'y' : 'z', at, turn: cw, half, tip: 'FB'.includes(face) ? 1 : 0, fingers: half ? [use, !wide && upper && layers[0] === 0 ? [2] : use] : [use] };
  }
  function words(m, size) {
    const w = how(m, size), hand = w.hand === 'R' ? 'Right' : 'Left';
    if (w.kind === 'both') return 'Both hands turn the whole cube.';
    if (w.kind === 'wrist') return `${hand} hand: hold ${w.wide ? 'the two layers' : 'that side'} and turn your wrist${w.half ? ' half a turn' : ''}.`;
    const list = f => f.slice().sort().map(i => NAMES[i]).join(' and '), one = list(w.fingers[0]), two = w.half ? list(w.fingers[1]) : '', many = w.fingers[0].length > 1;
    return `${w.tip ? 'Fingers on top, thumbs below. ' : ''}${hand} ${one} finger${many ? 's' : ''}${two && two !== one ? `, then ${two}` : two ? ', twice' : ''}.`;
  }

  // ---------- where the fingertips are. All in the right hand's own frame: thumb in front, fingers behind.
  const REST = [[0.95, 0, TOUCH], [0.9, 0.95, -TOUCH], [0.75, 0.25, -TOUCH], [0.8, -0.4, -TOUCH], [1.25, -1, -TOUCH - 0.22]];
  const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), smooth = k => k * k * (3 - 2 * k);
  const spinX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  const spinY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
  const TIP = Math.PI / 2; // tipping both hands forwards brings the fingers from the back to the top

  // The pose of one hand (side 1 right, -1 left) k of the way through move m. Angles are in radians about x and y.
  function pose(m, size, side, k) {
    k = Math.min(1, Math.max(0, k)); // a frame can be stamped a moment before its move began
    const p = { side, ax: 0, ay: 0, tips: REST.map(t => t.slice()), busy: [] }; if (!m) return p;
    const w = how(m, size), me = w.hand === (side > 0 ? 'R' : 'L'); p.ax = w.tip * TIP; p.tip = w.tip; const low = w.tip ? 1 : -1; if (w.kind === 'finger') p.tips[0] = w.tip && w.at[0] > 0.31 ? [1.6, 1.3, 2.5] : [0.95, w.tip ? 0.85 : -0.3, TOUCH]; // the thumb sits a little to its own side, and lets go of a layer that turns
    if (w.kind === 'both') { if (w.axis === 'x') p.ax = -w.q * TIP * (k - (Math.abs(w.q) === 2 ? 0.5 : 0)); else p.ay = -w.q * TIP * k; return p; }
    { const { face, q } = Cube.info(m), sign = 'URF'.includes(face) ? 1 : -1, u = 1.5 / size; p.body = { axis: 'RL'.includes(face) ? 0 : 'UD'.includes(face) ? 1 : 2, lo: Math.min(...w.at) - u, hi: Math.max(...w.at) + u, angle: -sign * q * TIP * k, mine: me && w.kind === 'wrist' }; }
    if (w.kind === 'wrist') {
      if (!me) return p; const turn = (w.hand === 'R' ? -1 : 1) * w.q * TIP; p.ax = turn * (k - (w.half ? 0.5 : 0)); p.busy = [0, 1, 2, 3, 4];
      const edge = 1.5 - w.reach; p.tips.forEach((t, i) => { t[0] = i === 4 ? Math.max(1.25, edge + 0.2) : edge + Math.min(0.4, w.reach / 2); }); return p;
    }
    // Keep the holding fingers off the layers that turn.
    const mid = w.at.some(a => Math.abs(a) < 0.31);
    if (w.axis === 'x') { if (me && !mid) p.tips.forEach((t, i) => { if (i < 4) t[0] = 1.22; }); } else if (mid) { p.tips[0][1] = low * 0.8; p.tips[2][1] = 0.6; p.tips[3][1] = -0.7; }
    if (w.axis !== 'x' && w.at.some(a => a < -0.31 && a > -0.9)) { p.tips[3][1] = -0.08; p.tips[2][1] = 0.38; } // second layer from the bottom
    p.reach = p.tips.map(t => t[0]);
    if (!me) { if (w.axis !== 'x' && w.at[0] > 0) p.tips[1] = [1.2, 1, -TOUCH - 0.4]; return p; }
    const strokes = w.fingers.length, s = Math.min(strokes - 1, Math.floor(k * strokes)), u = Math.min(1, k * strokes - s);
    w.fingers.forEach((set, n) => set.forEach((f, j) => {
      const t = n < s ? 1 : n > s ? 0 : u; if (n !== s && w.fingers[s].includes(f)) return;
      const hold = Math.min(t, HOLD), back = Math.max(0, (t - HOLD) / (1 - HOLD)), a = back > 0 ? 0 : hold * TIP, out = n > s ? 0.25 : 0; let c;
      if (w.axis === 'x') { // over the top, towards the back or the front
        const dir = w.turn > 0 ? -1 : 1, r = 1 + out / TOUCH, x = side * w.at[0]; c = spinX(dir > 0 ? [x, EDGE, -TOUCH] : [x, TOUCH, -EDGE], dir * a); c = [x, c[1] * r, c[2] * r];
        if (n !== s) c[1] += 0.34;
      } else { // along the back and round to this hand's own side
        const from = [EDGE, w.at[j] ?? w.at[0], -TOUCH], r = 1 + out / TOUCH; c = spinY(from, -a); c = [c[0] * r, c[1], c[2] * r]; if (n !== s) c[2] -= 0.34;
      }
      p.tips[f] = c; if (n === s) { p.busy.push(f); if (back > 0) p.fly = { ...p.fly, [f]: back }; }
    }));
    if (w.axis !== 'x' && w.at[0] < 0 && !p.busy.includes(4)) p.tips[4] = [1.5, -1.25, -TOUCH - 0.55];
    return p;
  }
  const mix = (a, b, k) => { const e = smooth(k), open = Math.sin(k * Math.PI) * Math.min(1, Math.abs(a.ax - b.ax) + Math.abs(a.ay - b.ay)) * 0.5; return { side: b.side, from: a, to: b, e, ax: a.ax + (b.ax - a.ax) * e, ay: a.ay + (b.ay - a.ay) * e, busy: b.busy, reach: a.tips.map((t, i) => { const x = p => p.reach ? p.reach[i] : p.tips[i][0]; return x(a) + (x(b) - x(a)) * e; }), open, tip: (a.tip || 0) + ((b.tip || 0) - (a.tip || 0)) * e, tips: a.tips.map((t, i) => lerp(t, b.tips[i], e)) }; };

  // ---------- the hand itself: joints, and how fingers bend
  // Model space to the hand's frame: fingers point away from the viewer and a little up, the palm faces the cube.
  // Two grips, [size, pitch, yaw, roll, x, y, z]: thumbs in front, and tipped with the fingers on top. Found by search, see tools/tune-hand.js.
  const GRIP = { hold: [35.99, 0.869, 0.367, 0.015, 2.551, -0.375, -0.998], tip: [36, 0.011, 0.409, 0.131, 2.776, 0.325, -1] }, M = () => root.HAND_MODEL;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => a.map(v => v * k), unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
  // Quaternions as [x, y, z, w].
  const turnBy = (axis, a) => { const s = Math.sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qrot = (q, v) => { const t = mul(cross(q, v), 2); return add(add(v, mul(t, q[3])), cross(q, t)); };
  const KNUCKLES = [32e-3, -0.0345, 0.0155]; // the middle of the row of knuckles, which PALM places
  // A model point in the hand's frame. Angles turn the hand: pitch lifts the fingers, yaw points them inwards, roll leans the palm.
  const place = (p, w) => { let [x, y, z] = mul(sub(p, KNUCKLES), w[0]); [y, z] = [-z, y]; [x, y] = [x * Math.cos(w[3]) - y * Math.sin(w[3]), x * Math.sin(w[3]) + y * Math.cos(w[3])]; [x, z] = [x * Math.cos(w[2]) + z * Math.sin(w[2]), -x * Math.sin(w[2]) + z * Math.cos(w[2])]; [y, z] = [y * Math.cos(w[1]) - z * Math.sin(w[1]), y * Math.sin(w[1]) + z * Math.cos(w[1])]; return [x + w[4], y + w[5], z + w[6]]; };
  // One hand in place w: each finger's four joints and the axes it bends about.
  const flat = [1, 0, 0, 0, 0, 0, 0], local = f => [0, 1, 2, 3].map(i => sub(place(M().joints[f + i], flat), [0, 0, 0]));
  let fingers = null;
  function rig(w) {
    fingers ||= [1, 6, 11, 16, 21].map((f, n) => {
      const p = local(f), d = unit(sub(p[1], p[0])), to = n ? [-1, 0, 0] : unit([-0.8, -0.6, 0]), curl = unit(cross(d, to)), side = unit(cross(d, curl)); // fingers curl towards the palm, the thumb swings across it
      return { p, curl, side, low: n ? [-0.35, -0.3, 0, 0] : [-0.8, -0.8, -0.3, -0.25], high: n ? [0.35, 1.6, 1.8, 1.15] : [0.8, 1.1, 0.95, 1.25], rest: n ? [0, 0.6, 0.8, 0.5] : [0, 0.25, 0.35, 0.3] };
    });
    const go = v => sub(place3(v, w), [w[4], w[5], w[6]]); return fingers.map(f => ({ ...f, p: f.p.map(v => place3(v, w)), curl: unit(go(mul(f.curl, 1 / w[0]))), side: unit(go(mul(f.side, 1 / w[0]))) }));
  }
  // The same turn as place, for points already in the flat frame.
  const place3 = (v, w) => place(add(KNUCKLES, [v[0], v[2], -v[1]]), w);
  // Joint places and turns for angles [sideways, first, second, third].
  function chain(c, a) {
    const q1 = qmul(turnBy(c.side, a[0]), turnBy(c.curl, a[1])), q2 = qmul(q1, turnBy(c.curl, a[2])), q3 = qmul(q2, turnBy(c.curl, a[3])), p0 = c.p[0], p1 = add(p0, qrot(q1, sub(c.p[1], c.p[0]))), p2 = add(p1, qrot(q2, sub(c.p[2], c.p[1]))), p3 = add(p2, qrot(q3, sub(c.p[3], c.p[2])));
    return { p: [p0, p1, p2, p3], q: [q1, q2, q3] };
  }
  // How far a point of the hand is from the cube, below 0 inside it. The cube is a box, or slabs while a layer turns.
  // working: the finger moves with the layer, so it sees the layer as it stands. The rest keep clear of everything the
  // turning corners sweep through, so that they need not dodge.
  const slab = (t, u, v, lo, hi, round) => { const a = Math.abs(t - (lo + hi) / 2) - (hi - lo) / 2, b = round ? Math.hypot(u, v) - 2.08 : Math.abs(u) - 1.5, c = round ? b : Math.abs(v) - 1.5, x = Math.max(a, 0), y = Math.max(b, 0), z = round ? 0 : Math.max(c, 0); return Math.hypot(x, y, z) + Math.min(0, Math.max(a, b, c)); };
  const world = (p, q) => spinY(spinX([q[0] * p.side, q[1], q[2]], p.ax), p.ay);
  function around(p, q, b, working) {
    if (!b) return slab(q[0], q[1], q[2], -1.5, 1.5);
    const t = q[b.axis], u = q[(b.axis + 1) % 3], v = q[(b.axis + 2) % 3], c = Math.cos(b.angle), s = Math.sin(b.angle); let d = slab(t, u * c + v * s, v * c - u * s, b.lo, b.hi, !b.mine && !working);
    if (b.lo > -1.49) d = Math.min(d, slab(t, u, v, -1.5, b.lo, b.mine)); if (b.hi < 1.49) d = Math.min(d, slab(t, u, v, b.hi, 1.5, b.mine)); return d;
  }
  function gap(p, q, working) {
    if (p.from) { const w = world(p, q); return around(p, w, p.from.body, false) * (1 - p.e) + around(p, w, p.to.body, false) * p.e; }
    return p.body ? around(p, world(p, q), p.body, working) : around(p, q);
  }
  // A place moved just far enough out to have room for a finger.
  function clear(p, q, room, working) {
    for (let i = 0; i < 8; i++) { const d = gap(p, q, working); if (d >= room - 0.005) break; const g = unit([0, 1, 2].map(x => { const o = q.slice(); o[x] += 0.01; return gap(p, o, working) - d; })); q = add(q, mul(g, room - d)); } return q;
  }
  const THICK = [0.34, 0.32, 0.31, 0.32];
  // How deep a finger is inside the cube, at places along its bones.
  const SPOTS = [[0, 0.3], [0, 0.6], [0, 0.85], [1, 0.05], [1, 0.35], [1, 0.65], [2, 0], [2, 0.35], [2, 0.7], [2, 1]];
  const depth = (k, p, working) => SPOTS.map(([i, t]) => Math.max(0, THICK[i] + (THICK[i + 1] - THICK[i]) * t + 0.02 - gap(p, lerp(k.p[i], k.p[i + 1], t), working)));
  // The angles that bring a fingertip to its place: least squares, with natural angles and no passing through the cube.
  const WALL = 22;
  function bend(n, c, target, from, p, working, steps = 16) {
    // Out of a bad spot: a finger that is far from its place looks again from other angles.
    if (!from) { const best = [c.rest, ...(n ? [[0, 0.1, 0.4, 0.2]] : [[-0.6, 0.2, 0.3, 0.3], [0.6, 0.2, 0.3, 0.3], [0, -0.5, 0.2, 0.2]])].map(a => { const b = bend(n, c, target, a, p, working, 45), k = chain(c, b); return { b, s: Math.hypot(...sub(k.p[3], target)) + 4 * Math.max(...depth(k, p, working)) }; }); return best.reduce((x, y) => y.s < x.s - 0.02 ? y : x).b; }
    let a = from.slice();
    const miss = a => { const k = chain(c, a), e = sub(k.p[3], target); return [e[0] * 3, e[1] * 3, e[2] * 3, ...depth(k, p, working).map(v => v * WALL), ...a.map((v, i) => (v - c.rest[i]) * 0.16), (a[3] - a[2] * 0.62) * (n ? 0.5 : 0.25)]; };
    const total = r => r.reduce((s, v) => s + v * v, 0); let r = miss(a), best = total(r), damp = 0.05;
    for (let step = 0; step < steps; step++) {
      const J = a.map((_, i) => { const b = a.slice(); b[i] += 1e-3; const s = miss(b); return s.map((v, k) => (v - r[k]) / 1e-3); }), A = J.map((x, i) => J.map((y, k) => x.reduce((s, v, m) => s + v * y[m], 0) + (i === k ? damp : 0))), g = J.map(x => -x.reduce((s, v, m) => s + v * r[m], 0));
      for (let i = 0; i < 4; i++) { for (let k = i + 1; k < 4; k++) { const f = A[k][i] / A[i][i]; for (let m = i; m < 4; m++) A[k][m] -= f * A[i][m]; g[k] -= f * g[i]; } } const d = [0, 0, 0, 0]; for (let i = 3; i >= 0; i--) d[i] = (g[i] - A[i].reduce((s, v, m) => m > i ? s + v * d[m] : s, 0)) / A[i][i];
      const b = a.map((v, i) => Math.min(c.high[i], Math.max(c.low[i], v + d[i]))), s = miss(b), t = total(s); if (t < best) { if (best - t < 1e-6) { a = b; break; } a = b; r = s; best = t; damp = Math.max(1e-3, damp * 0.4); } else { damp *= 5; if (damp > 1e4) break; }
    }
    return a;
  }
  // Everything needed to draw one hand: where the palm is, its joints and the angles of all five fingers.
  function shape(p, before, grips = GRIP) {
    const t = Math.max(0, Math.min(1, p.tip || 0)), w = lerp(grips.hold, grips.tip, t), reach = [1, 2, 3].reduce((a, i) => a + (p.reach ? p.reach[i] : p.tips[i][0]) / 3, 0); w[4] += Math.max(-0.3, Math.min(0.25, (reach - 0.82) * 0.55)) + (p.open || 0);
    // The palm stands back as far as the cube needs, then the fingers find their places.
    for (let i = 0; i < 6; i++) { const near = Math.min(...palm().map(q => gap(p, place(q, w)))); if (near > 0.02) break; w[4] += 0.03 - near; }
    const tips = p.open ? p.tips.map((q, i) => [q[0] + p.open * 0.5, q[1], q[2] + (i ? -1 : 1) * p.open]) : p.tips, c = rig(w), fly = {}, angles = tips.map((q, i) => {
      const t0 = p.from ? 0 : p.fly?.[i] || 0, on = p.busy.length < 5 && p.busy.includes(i) && !p.from && !t0;
      if (!t0 || !before) return bend(i, c[i], clear(p, q, THICK[3] - 0.03, on), before?.angles[i], p, on);
      // Done pushing: the finger straightens off the cube, swings back and comes down where it began.
      const f = fly[i] = before.fly?.[i] || { a: before.angles[i], b: bend(i, c[i], q, null, { ...p, body: null, fly: null }, false) }, e = smooth(t0), up = smooth(Math.min(1, 2.5 * Math.min(t0, 1 - t0)));
      const swing = f.a.map((v, x) => { const w = v + (f.b[x] - v) * e; return w + (LIFT[x] - w) * up * (x ? 0.75 : 0.3); }); return bend(i, { ...c[i], rest: swing }, clear(p, chain(c[i], swing).p[3], THICK[3] - 0.03, true), before.angles[i], p, true);
    }); return { w, rig: c, angles, fly };
  }
  const LIFT = [0, -0.2, 0.5, 0.3];
  let palms = null; // some points on the palm, in model space
  function palm() {
    if (palms) return palms; const m = M(), raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), P = new Float32Array(raw(m.position).buffer), B = raw(m.bone), W = raw(m.weight), moves = b => b > 0 && b % 5 !== 0; palms = [];
    for (let i = 0; i < P.length / 3; i += 3) { let f = 0; for (let k = 0; k < 4; k++) if (moves(B[i * 4 + k])) f += W[i * 4 + k]; if (f < 60 && P[i * 3 + 1] < 0.05) palms.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); } return palms;
  }
  const joints = s => s.angles.map((a, i) => chain(s.rig[i], a));

  // ---------- drawing
  // The model, once more divided for a smooth outline, without its flat wrist end, and with a forearm that fades away.
  function build() {
    const m = M(), raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), P = new Float32Array(raw(m.position).buffer), B = raw(m.bone), W = raw(m.weight), I = new Uint16Array(raw(m.index).buffer);
    const v = []; for (let i = 0; i < P.length / 3; i++) { const w = {}; for (let k = 0; k < 4; k++) if (W[i * 4 + k]) w[B[i * 4 + k]] = (w[B[i * 4 + k]] || 0) + W[i * 4 + k] / 255; v.push({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], w }); }
    let tri = []; for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; if (Math.min(...t.map(k => v[k].p[1])) < 0.0655) tri.push(t); }
    // Loop subdivision keeps the shape and rounds the corners.
    const loop = () => {
      const edges = new Map(), near = v.map(() => new Set()), rim = v.map(() => []), id = (a, b) => a < b ? a + '_' + b : b + '_' + a;
      for (const t of tri) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], c = t[(i + 2) % 3], k = id(a, b); if (!edges.has(k)) edges.set(k, { a, b, far: [] }); edges.get(k).far.push(c); near[a].add(b); near[b].add(a); }
      for (const e of edges.values()) if (e.far.length < 2) { rim[e.a].push(e.b); rim[e.b].push(e.a); }
      const blend = l => { const p = [0, 0, 0], w = {}; for (const [i, k] of l) { for (let x = 0; x < 3; x++) p[x] += v[i].p[x] * k; for (const b in v[i].w) w[b] = (w[b] || 0) + v[i].w[b] * k; } return { p, w }; };
      const moved = v.map((_, i) => { if (rim[i].length === 2) return blend([[i, 0.75], [rim[i][0], 0.125], [rim[i][1], 0.125]]); const n = near[i].size; if (!n) return v[i]; const k = n === 3 ? 3 / 16 : 3 / (8 * n); return blend([[i, 1 - n * k], ...[...near[i]].map(j => [j, k])]); });
      for (const e of edges.values()) { e.i = moved.length; moved.push(e.far.length === 2 ? blend([[e.a, 0.375], [e.b, 0.375], [e.far[0], 0.125], [e.far[1], 0.125]]) : blend([[e.a, 0.5], [e.b, 0.5]])); }
      tri = tri.flatMap(([a, b, c]) => { const x = edges.get(id(a, b)).i, y = edges.get(id(b, c)).i, z = edges.get(id(c, a)).i; return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; }); v.length = 0; v.push(...moved);
    };
    loop();
    // The open wrist, in order round, drawn out into a forearm.
    const next = new Map(), used = new Set(); for (const [a, b, c] of tri) for (const [x, y] of [[a, b], [b, c], [c, a]]) used.add(x + '_' + y); for (const e of used) { const [x, y] = e.split('_'); if (!used.has(y + '_' + x)) next.set(+x, +y); }
    const ring = [next.keys().next().value]; while (ring.length < next.size && next.get(ring[ring.length - 1]) !== ring[0]) ring.push(next.get(ring[ring.length - 1]));
    const mid = ring.reduce((s, i) => add(s, mul(v[i].p, 1 / ring.length)), [0, 0, 0]), rows = 14; let last = ring; v.forEach(q => { q.fade = 1; const t = Math.max(0, Math.min(1, (q.p[1] - 0.02) / 0.17)); q.arm = t * t * (3 - 2 * t); });
    for (let r = 1; r <= rows; r++) { const k = r / rows, wide = 1 + 0.42 * k ** 0.8, row = ring.map(i => { const q = sub(v[i].p, mid); v.push({ p: [mid[0] + q[0] * wide, mid[1] + q[1] * Math.max(0, 1 - r / 3) + 0.21 * k, mid[2] + q[2] * wide], w: { 0: 1 }, fade: Math.max(0, 1 - k * 1.05) ** 1.3, arm: 1 }); { const q = v[v.length - 1], t = Math.max(0, Math.min(1, (q.p[1] - 0.02) / 0.17)); q.arm = t * t * (3 - 2 * t); } return v.length - 1; }); for (let i = 0; i < ring.length; i++) { const a = last[i], b = last[(i + 1) % ring.length], c = row[i], d = row[(i + 1) % ring.length]; tri.push([b, a, c], [b, c, d]); } last = row; }
    return { v, tri };
  }

  // The surface of one hand, bent as s says: fills out with a place for every corner of the model, in the hand's frame.
  function surface() {
    const { v, tri } = build(), n = v.length;
    // Bones that move: palm and forearm, then three per finger. The rest of the model's bones follow the palm.
    const slot = Array(25).fill(0); [1, 6, 11, 16, 21].forEach((f, i) => { for (let k = 0; k < 4; k++) slot[f + k] = 2 + i * 3 + Math.min(k, 2); });
    const rest = new Float32Array(n * 3), who = new Uint8Array(n * 4), much = new Float32Array(n * 4), fade = new Float32Array(n), finger = v.map(() => [0, 0, 0, 0, 0]);
    v.forEach((q, i) => {
      rest.set(place(q.p, flat), i * 3); fade[i] = q.fade; const w = {}; for (const b in q.w) { const s = slot[b]; if (s) { w[s] = (w[s] || 0) + q.w[b]; finger[i][Math.floor((s - 2) / 3)] += q.w[b]; } else { w[0] = (w[0] || 0) + q.w[b] * (1 - q.arm); w[1] = (w[1] || 0) + q.w[b] * q.arm; } }
      const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0); top.forEach(([b, k], x) => { who[i * 4 + x] = +b; much[i * 4 + x] = k / sum; });
    });
    const WRIST = place(M().joints[0], flat), BACK = place(add(M().joints[0], [0, 0.1, 0]), flat);
    const R = Array.from({ length: 17 }, () => new Float32Array(12));
    // o becomes: the palm's own placing base, then a turn q about the joint, which stands at to and began at from.
    const matrix = (o, q, base, from, to) => { for (let c = 0; c < 3; c++) { const v = qrot(q, [base[c], base[4 + c], base[8 + c]]); o[c] = v[0]; o[4 + c] = v[1]; o[8 + c] = v[2]; } const t = sub(to, qrot(q, from)), b = qrot(q, [base[3], base[7], base[11]]); for (let i = 0; i < 3; i++) o[i * 4 + 3] = t[i] + b[i]; };
    const ELBOW = [3.2, -9, 7], STILL = [0, 0, 0, 1];
    function cover(p, s, side, out = new Float32Array(n * 3)) {
      const js = joints(s), w = s.w;
      const o = place3([0, 0, 0], w), ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => sub(place3(v, w), o)); for (let i = 0; i < 3; i++) { R[0][i * 4] = ax[0][i]; R[0][i * 4 + 1] = ax[1][i]; R[0][i * 4 + 2] = ax[2][i]; R[0][i * 4 + 3] = o[i]; }
      // The hand turns but the elbow stays below, towards the viewer. The wrist bends only as far as a wrist can.
      const wrist = place3(WRIST, w), idle = unit(sub(place3(BACK, w), wrist)), want = unit(sub(spinX(spinY(ELBOW, -p.ay * side), -p.ax), wrist)), a = Math.min(Math.acos(Math.max(-1, Math.min(1, dot(idle, want)))) * 0.8, 0.85), axis = cross(idle, want); matrix(R[1], Math.hypot(...axis) < 1e-4 ? STILL : turnBy(unit(axis), a), R[0], wrist, wrist);
      js.forEach((f, i) => { for (let b = 0; b < 3; b++) matrix(R[2 + i * 3 + b], f.q[b], R[0], s.rig[i].p[b], f.p[b]); });
      for (let i = 0; i < n; i++) { const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2]; let X = 0, Y = 0, Z = 0; for (let b = 0; b < 4; b++) { const w = much[i * 4 + b]; if (!w) break; const m = R[who[i * 4 + b]]; X += w * (m[0] * x + m[1] * y + m[2] * z + m[3]); Y += w * (m[4] * x + m[5] * y + m[6] * z + m[7]); Z += w * (m[8] * x + m[9] * y + m[10] * z + m[11]); } out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z; }
      return out;
    }
    return { n, tri, fade, finger, cover };
  }

  let model = null;
  function create(scene) {
    model ||= surface(); const { n, tri, fade, finger, cover } = model, group = new THREE.Group(); scene.add(group);
    const index = new THREE.BufferAttribute(new Uint16Array(tri.flat()), 1), look = { low: { value: 0.3 }, high: { value: 0.95 }, busyColor: { value: new THREE.Color() } };
    const skin = new THREE.MeshPhysicalMaterial({ roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.6, transparent: true }), solid = new THREE.MeshBasicMaterial({ colorWrite: false });
    // Glassy where it faces you, so the colours stay readable, and solid at the outline and on the working finger.
    skin.onBeforeCompile = s => {
      Object.assign(s.uniforms, look); s.vertexShader = 'attribute float fade; attribute float busy; varying float vFade; varying float vBusy;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade; vBusy = busy;');
      s.fragmentShader = 'uniform float low; uniform float high; uniform vec3 busyColor; varying float vFade; varying float vBusy;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.6);\ndiffuseColor.rgb = mix(diffuseColor.rgb, busyColor, vBusy);\ndiffuseColor.a = mix(mix(low, high, edge), 0.97, vBusy) * vFade;');
    };
    // A finger working behind the cube also shows faintly through it.
    const through = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, uniforms: { color: look.busyColor, on: { value: 0.42 } }, vertexShader: 'attribute float busy; varying float b; void main() { b = busy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 color; uniform float on; varying float b; void main() { if (b < 0.5) discard; gl_FragColor = vec4(color, on * smoothstep(0.5, 1.0, b)); }' });
    const pair = [1, -1].map(side => {
      const g = new THREE.Group(), geo = new THREE.BufferGeometry(); g.scale.x = 1; geo.setIndex(index); for (const [k, a, z] of [['position', new Float32Array(n * 3), 3], ['normal', new Float32Array(n * 3), 3], ['fade', fade, 1], ['busy', new Float32Array(n), 1]]) geo.setAttribute(k, new THREE.BufferAttribute(a, z));
      const turn = new THREE.Group(), flip = new THREE.Group(); flip.scale.x = side; turn.add(flip); g.add(turn); const deep = new THREE.Mesh(geo, solid), mesh = new THREE.Mesh(geo, skin), ghost = new THREE.Mesh(geo, through); ghost.renderOrder = 0.5; deep.renderOrder = 1; mesh.renderOrder = 2; for (const o of [ghost, deep, mesh]) { o.frustumCulled = false; flip.add(o); } group.add(g);
      return { side, turn, geo, ghost, was: null, busy: '' };
    });
    function draw(poses) {
      pair.forEach((h, k) => {
        const p = poses[k]; h.turn.rotation.set(p.ax, p.ay, 0, 'YXZ'); const s = h.was = shape(p, h.was);
        cover(p, s, h.side, h.geo.attributes.position.array);
        h.geo.attributes.position.needsUpdate = true; h.geo.computeVertexNormals();
        h.ghost.visible = p.busy.length > 0 && p.busy.length < 5; const key = p.busy.join(); if (key !== h.busy) { h.busy = key; const all = p.busy.length === 5, b = h.geo.attributes.busy.array; for (let i = 0; i < n; i++) b[i] = all ? 1 : Math.min(1, p.busy.reduce((s, f) => s + finger[i][f], 0)); h.geo.attributes.busy.needsUpdate = true; }
      });
    }
    let now = [pose(null, 3, 1, 0), pose(null, 3, -1, 0)], from = null, goal = null, t0 = 0, ms = 0, size = 3;
    const poses = (m, k) => [1, -1].map(side => pose(m, size, side, k));
    return {
      group,
      // Take up the grip for the next move, or rest. Returns true while the hands are still on their way.
      ready(m, n, wait) { size = n; goal = poses(m, 0); from = now; t0 = performance.now(); ms = wait; if (!wait) { now = goal; goal = null; draw(now); } },
      step(time) { if (!goal) return false; const k = Math.min(1, Math.max(0, (time - t0) / ms)); now = k < 1 ? [0, 1].map(i => mix(from[i], goal[i], k)) : goal; if (k >= 1) goal = null; draw(now); return !!goal; },
      during(m, n, k) { size = n; goal = null; now = poses(m, k); draw(now); },
      light(night) { skin.color.set(night ? '#d9d9dc' : '#bdbdc2').convertSRGBToLinear(); look.busyColor.value.set(night ? '#a9a9ae' : '#2b2b2d').convertSRGBToLinear(); look.low.value = night ? 0.28 : 0.36; look.high.value = night ? 0.92 : 1; },
      destroy() { scene.remove(group); for (const h of pair) h.geo.dispose(); skin.dispose(); solid.dispose(); through.dispose(); }
    };
  }
  root.Hands = { create, surface, how, words, pose, mix, shape, joints, depth, gap, place, GRIP, TIP };
  if (typeof module !== 'undefined') module.exports = root.Hands;
})(typeof self !== 'undefined' ? self : globalThis);
