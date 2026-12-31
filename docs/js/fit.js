/* Six loose sides, in any order and turned any way: works out which side each one is and how they join into one cube.
   assemble(shots, learned) -> {found: [{state, order, turns, changed}], guess}
     shots  six lists of measured colours, one per picture, row by row
     found  every cube that fits: order[f] is the picture that is side f, turns[f] how many quarter turns clockwise it
            needs, changed the squares that had to be read differently. More than one means a person has to say.
     guess  the closest arrangement when nothing fits, in the same form
   names(mids, learned) names sides by their middle squares while the scan is still going
   alike(a, b) says whether two pictures show the same side, however it was turned. */
(function (root) {
  'use strict';
  const Cube = root.Cube || require('./cube.js'), Scan = root.Scan || require('./scan.js'), F6 = [...Cube.FACES];
  // Quarter turns clockwise: SPIN[n][k][i] is the square that ends up at i.
  const SPIN = {}; for (const n of [3, 5]) { const q = Array.from({ length: n * n }, (_, i) => (n - 1 - i % n) * n + Math.floor(i / n)), all = [q.map((_, i) => i)]; for (let k = 1; k < 4; k++) all.push(q.map(j => all[k - 1][j])); SPIN[n] = all; }
  const spin = (side, k) => { const p = SPIN[side.length === 25 ? 5 : 3][k].map(j => side[j]); return typeof side === 'string' ? p.join('') : p; };

  function alike(a, b) {
    const p = a.map(Scan.feature), q = b.map(Scan.feature), mid = (a.length - 1) / 2; if (Scan.dist(p[mid], q[mid]) > 22) return false;
    return [0, 1, 2, 3].some(k => { const t = spin(q, k), d = p.map((x, i) => Scan.dist(x, t[i])); return d.filter(v => v < 26).length >= a.length * 0.85 && d.reduce((s, v) => s + v, 0) / a.length < 18; });
  }

  // Which pieces join which sides, and which colour groups are real pieces.
  const near = {}, PAIR = new Set(Cube.EDGES.flatMap(t => { const w = t.map(i => Cube.SOLVED[i]); return [w.join(''), w.reverse().join('')]; })), TRIO = new Set(Cube.CORNERS.flatMap(t => { const [a, b, c] = t.map(i => Cube.SOLVED[i]); return [a + b + c, b + c + a, c + a + b]; }));
  function joints(n) {
    if (near[n]) return near[n]; const a = n * n, list = [], up = n === 3 ? (i => i) : (i => { const s = i % 9, r = Math.floor(s / 3) * 2, c = s % 3 * 2; return Math.floor(i / 9) * 25 + r * 5 + c; });
    for (const t of Cube.CORNERS) list.push({ at: t.map(up), real: TRIO, worth: 2 }); for (const t of Cube.EDGES) list.push({ at: t.map(up), real: PAIR, worth: 2 });
    if (n === 5) for (const t of Cube.wings()) list.push({ at: t, real: PAIR, worth: 1 });
    return near[n] = list.map(j => ({ ...j, f: j.at.map(i => Math.floor(i / a)), i: j.at.map(i => i % a) }));
  }
  // Every way to turn the six sides, scored by how many corners and edges come out as real pieces.
  function arrangements(sides) { // sides: six strings in the order U R F D L B
    const n = sides[0].length === 25 ? 5 : 3, turned = sides.map(s => [0, 1, 2, 3].map(k => spin(s, k))), total = new Uint16Array(4096); let full = 0;
    for (const { f, i, real, worth } of joints(n)) {
      full += worth; const ok = new Uint8Array(64); for (let c = 0; c < 4 ** f.length; c++) { let w = ''; for (let x = 0; x < f.length; x++) w += turned[f[x]][(c >> (2 * x)) & 3][i[x]]; ok[c] = real.has(w) ? worth : 0; }
      const [a, b, d] = f.map(x => 2 * x); for (let m = 0; m < 4096; m++) total[m] += ok[((m >> a) & 3) | ((m >> b) & 3) << 2 | (f.length > 2 ? ((m >> d) & 3) << 4 : 0)];
    }
    return { total, full, state: m => turned.map((t, f) => t[(m >> (2 * f)) & 3]).join('') };
  }
  // All real cubes these six sides can make. The same cube reached by different turns counts once.
  function fits(sides) {
    const a = sides[0].length, all = sides.join(''); if (F6.some(f => all.split(f).length !== a + 1)) return [];
    const { total, full, state } = arrangements(sides), out = new Map(); for (let m = 0; m < 4096; m++) if (total[m] === full) { const s = state(m); if (!out.has(s) && Cube.validate(s).ok) out.set(s, { state: s, turns: F6.map((_, f) => (m >> (2 * f)) & 3), changed: [] }); }
    return [...out.values()];
  }

  // Which picture is which side, from the middle squares, all six together. The likeliest few ways, best first.
  function name(shots, learned) {
    const reader = new Scan.Reader(learned), mid = (shots[0].length - 1) / 2, cost = shots.map(s => Object.fromEntries(reader.rank(s[mid]))), out = [];
    const walk = (f, used, order, sum) => { if (f === 6) return out.push({ order, sum }); for (let i = 0; i < 6; i++) if (!(used >> i & 1)) walk(f + 1, used | 1 << i, [...order, i], sum + cost[i][F6[f]]); };
    walk(0, 0, [], 0); out.sort((a, b) => a.sum - b.sum); return out.slice(0, 4).filter(o => o.sum < out[0].sum + 40);
  }

  // The same for the middles of one to six sides: the best name for each when no two may share one, and off, how much worse
  // that name fits than the colour each looks most like.
  function names(mids, learned) {
    const reader = new Scan.Reader(learned), rank = mids.map(m => reader.rank(m)), cost = rank.map(r => Object.fromEntries(r)); let best = { sum: Infinity, names: [] };
    const walk = (i, got, sum) => { if (sum >= best.sum) return; if (i === mids.length) { best = { sum, names: got }; return; } for (const [f, d] of rank[i]) if (!got.includes(f)) walk(i + 1, [...got, f], sum + d); };
    walk(0, [], 0); return { names: best.names, off: best.names.map((f, i) => cost[i][f] - rank[i][0][1]) };
  }

  function assemble(shots, learned) {
    let guess = null; const found = new Map(), cut = s => { const a = s.length / 6; return F6.map((_, f) => s.slice(f * a, f * a + a)); };
    const names = name(shots, learned);
    for (const { order } of names) {
      const sides = Object.fromEntries(F6.map((f, i) => [f, shots[order[i]]])), letters = Scan.classify(sides), parts = cut(letters);
      for (const r of fits(parts)) if (!found.has(r.state)) found.set(r.state, { ...r, order });
      if (found.size) break;
      const { total, full, state } = arrangements(parts), best = [total.reduce((a, t, m) => t > total[a] ? m : a, 0)], top = total[best[0]] / full;
      if (!guess || top > guess.top + 0.02) guess = { top, order, m: best[0], state: state(best[0]), turns: F6.map((_, f) => (best[0] >> (2 * f)) & 3), changed: [] };
    }
    if (found.size) return { found: [...found.values()], guess: null };
    // Nothing fits as read, so a few squares were misread. Mend the closest arrangements.
    const options = new Map();
    for (const { order } of names.slice(0, 2)) {
      const sides = Object.fromEntries(F6.map((f, i) => [f, shots[order[i]]])), reader = new Scan.Reader(learned), whole = cut(Scan.classify(sides)); F6.forEach((f, i) => reader.teach(f, sides[f], whole[i]));
      const mid = (shots[0].length - 1) / 2, ranks = F6.map(f => sides[f].map((c, i) => i === mid ? [[f, 0]] : reader.rank(c))), alone = ranks.map(r => r.map(x => x[0][0]).join(''));
      for (const parts of [alone, whole]) {
        const { total } = arrangements(parts), best = Array.from(total.keys()).sort((a, b) => total[b] - total[a]).slice(0, 6);
        for (const m of best) {
          if (total[m] < total[best[0]] - 5) break; const turns = F6.map((_, f) => (m >> (2 * f)) & 3), r = mend(parts.map((p, f) => spin(p, turns[f])).join(''), ranks.flatMap((k, f) => spin(k, turns[f])));
          if (r && (!options.has(r.state) || options.get(r.state).cost > r.cost)) options.set(r.state, { ...r, order, turns });
        }
      }
      if (options.size) break;
    }
    const list = [...options.values()].sort((a, b) => a.cost - b.cost);
    return { found: list.filter(o => o.cost <= list[0].cost * 1.25 + 4), guess };
  }
  // Misread squares give themselves away: they make corners and edges that no cube has. Starting with the likeliest
  // changes, put such pieces right one by one until the whole is a real cube. ranks: per square, colours by likelihood.
  function mend(text, ranks) {
    const n = text.length === 150 ? 5 : 3, list = joints(n), price = ranks.map(r => { const best = r[0][1]; return Object.fromEntries(r.map(([k, d]) => [k, Math.max(0, d - best)])); }), root = [...text];
    const open = [{ s: text, cost: root.reduce((a, c, i) => a + (price[i][c] || 0), 0) }], seen = new Set([text]); let looks = 0;
    const key = w => [...w].sort().join('');
    while (open.length && looks++ < 700) {
      let at = 0; for (let i = 1; i < open.length; i++) if (open[i].cost < open[at].cost) at = i; const now = open.splice(at, 1)[0], s = now.s;
      const add = edits => { const t = [...s]; let cost = now.cost; for (const [i, c] of edits) { if (price[i][c] === undefined) return; cost += price[i][c] - price[i][t[i]] + 3; t[i] = c; } const k = t.join(''); if (cost < 190 && !seen.has(k)) { seen.add(k); open.push({ s: k, cost }); } };
      // The first piece that cannot be, or the first two that are the same.
      let bad = null; const had = new Map(); for (const j of list) { const w = j.at.map(i => s[i]).join(''); if (!j.real.has(w)) { bad = [j]; break; } const id = j.worth === 1 ? w : key(w) + j.at.length; if (had.has(id)) { bad = [j, had.get(id)]; break; } had.set(id, j); }
      if (bad) { for (const j of bad) { const w = j.at.map(i => s[i]).join(''); for (const r of j.real) if (r !== w) { const edits = j.at.map((i, x) => [i, r[x]]).filter(([i, c]) => s[i] !== c); if (edits.length < 3) add(edits); } } continue; }
      const v = Cube.validate(s); if (v.ok) return { state: s, cost: now.cost, changed: root.flatMap((_, i) => s[i] === ranks[i][0][0] ? [] : [i]) };
      if (n === 5) { // the pieces are right, so what is left is among the squares around the middles
        for (const spots of [[6, 8, 16, 18], [7, 11, 13, 17]]) {
          const all = F6.flatMap((_, f) => spots.map(i => f * 25 + i)), count = c => all.filter(i => s[i] === c).length, over = F6.filter(c => count(c) > 4), under = F6.filter(c => count(c) < 4); if (!over.length) continue;
          for (const o of over) for (const u of under) for (const i of all.filter(i => s[i] === o).sort((a, b) => price[a][u] - price[b][u]).slice(0, 4)) add([[i, u]]); break;
        }
      }
    }
    return null;
  }
  // Two pictures that both look like one colour in the middle: most likely the same side taken twice. Returns [i, j, colour] or null.
  function twice(shots, learned) {
    const reader = new Scan.Reader(learned), mid = (shots[0].length - 1) / 2, r = shots.map(s => reader.rank(s[mid])); for (let i = 0; i < shots.length; i++) for (let j = 0; j < i; j++) if (r[i][0][0] === r[j][0][0] && r[i][1][1] - r[i][0][1] > 12 && r[j][1][1] - r[j][0][1] > 12) return [j, i, r[i][0][0]]; return null;
  }
  // With several cubes left, the side to ask about: the one that tells them apart best.
  function question(found) {
    const a = found[0].state.length / 6; let best = null; F6.forEach((f, i) => { const looks = new Map(); for (const c of found) { const s = c.state.slice(i * a, i * a + a); looks.set(s, (looks.get(s) || []).concat(c)); } const most = Math.max(...[...looks.values()].map(l => l.length)); if (looks.size > 1 && (!best || most < best.most || (most === best.most && 'FRL'.includes(f) && !'FRL'.includes(best.side)))) best = { side: f, looks, most }; }); return best;
  }
  root.Fit = { assemble, names, fits, alike, spin, twice, question };
  if (typeof module !== 'undefined') module.exports = root.Fit;
})(typeof self !== 'undefined' ? self : globalThis);
