/* Screens, stepping, saved progress. A plan is {start, groups:[{stage,title,text,moves,focus}], at}. */
{
  const $ = id => document.getElementById(id);
  const NAME = Lesson.COLOUR, PAINT = View3D.PAINT, KEY = 'cube-coach-1';
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const cap = t => t[0].toUpperCase() + t.slice(1);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const ink = f => f === 'B' || f === 'L' ? '#fff' : '#17181c';

  // ---------- saved state
  const S = { size: 3, mode: 'learn', speed: 45, look: null, learned: null, flip: false, hands: false, scan: null, slots: { 3: { plans: {} }, 5: { plans: {} } } };
  // Each cube size keeps its own scan and progress. S.cube and friends mean the size in use.
  for (const k of ['cube', 'practice', 'plans', 'lastPlayed']) Object.defineProperty(S, k, { get: () => S.slots[S.size][k], set: v => { S.slots[S.size][k] = v; } });
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || 'null');
    const okPlan = (p, n) => p && Cube.isState(p.start) && Cube.size(p.start) === n && Array.isArray(p.groups) && p.groups.every(g => g.moves.every(m => Cube.geometry(n).perm[m])) && p.at >= 0 && p.at <= p.groups.flatMap(g => g.moves).length;
    if (old) {
      if (old.mode === 'solve') S.mode = 'solve';
      if (old.look === 'dark' || old.look === 'light') S.look = old.look;
      if (typeof old.speed === 'number') S.speed = old.speed;
      S.flip = old.flip === true; S.hands = old.hands === true;
      if (old.size === 5) S.size = 5;
      const slots = old.slots || { 3: old }; // the first version only knew the 3x3
      for (const n of [3, 5]) { const o = slots[n]; if (!o || !Cube.isState(o.cube) || Cube.size(o.cube) !== n || !Cube.validate(o.cube).ok) continue; S.slots[n] = { cube: o.cube, practice: !!o.practice, lastPlayed: o.lastPlayed, plans: {} }; for (const m of ['learn', 'solve']) if (okPlan(o.plans?.[m], n)) S.slots[n].plans[m] = o.plans[m]; }
      if (old.scan && old.scan.sides && ['new', 'check'].includes(old.scan.purpose) && Object.values(old.scan.sides).every(c => c.length === S.size ** 2) && Object.values(old.scan.read || {}).every(t => typeof t === 'string' && t.length === S.size ** 2 && /^[URFDLB?]+$/.test(t))) S.scan = { purpose: old.scan.purpose, sides: old.scan.sides, read: old.scan.read || {}, fixed: old.scan.fixed || {}, how: old.scan.how === 'photo' ? 'photo' : 'auto', review: !!old.scan.review, unsure: Object.fromEntries([...'URFDLB'].map(f => [f, (Array.isArray(old.scan.unsure?.[f]) ? old.scan.unsure[f] : []).filter(i => Number.isInteger(i) && i >= 0 && i < S.size ** 2)])), phase: 'start', loose: Array.isArray(old.scan.loose) ? old.scan.loose.filter(c => Array.isArray(c) && c.length === S.size ** 2 && c.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))).slice(0, 6) : [] };
      if (old.learned && Object.values(old.learned).every(v => Array.isArray(v) && v.length === 4 && v.every(Number.isFinite))) S.learned = old.learned;
    }
  } catch { /* unreadable saved data: start fresh */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ size: S.size, mode: S.mode, look: S.look, speed: S.speed, slots: S.slots, learned: S.learned, flip: S.flip, hands: S.hands, scan: S.scan && { purpose: S.scan.purpose, sides: S.scan.sides, read: S.scan.read, fixed: S.scan.fixed, how: S.scan.how, loose: S.scan.loose, review: S.scan.review, unsure: S.scan.unsure } })); } catch { /* private window */ } };
  const CELLS = () => S.size ** 2, MID = () => (CELLS() - 1) / 2;
  const mixed = () => Cube.applyAll(Cube.solvedOf(S.size), Cube.scramble(S.size === 5 ? 60 : 22, Math.random, S.size));

  // ---------- solvers: worker first, plain scripts where workers are blocked
  let worker = null, jobs = new Map(), jobId = 0, plain = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('The solver did not load. Reload the page to try again.')); document.head.append(s); });
  const solveHere = (kind, st) => (plain ||= script('js/solver-short.js').then(() => script('js/solver-big.js'))).then(() => new Promise(r => setTimeout(r, 30))).then(() => kind === 'reduce' ? BigSolver.reduce(st) : ShortSolver.solve(st));
  function workerFailed() { worker = false; for (const [id, j] of jobs) { jobs.delete(id); solveHere(j.kind, j.st).then(j.ok, j.no); } }
  function startWorker() {
    if (worker !== null) return;
    try {
      if (location.protocol === 'file:') throw 0;
      worker = new Worker('js/solver-short.js'); worker.onerror = workerFailed;
      worker.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); e.data.error ? j.no(new Error(e.data.error)) : j.ok(e.data.result); };
      worker.postMessage({ id: 0 });
    } catch { worker = false; }
  }
  function ask(kind, st) { startWorker(); if (!worker) return solveHere(kind, st); return new Promise((ok, no) => { const id = ++jobId; jobs.set(id, { ok, no, st, kind }); worker.postMessage({ id, state: st, kind }); }); }

  // ---------- plans
  const movesOf = p => p.groups.flatMap(g => g.moves);
  const stateAt = (p, n = p.at) => Cube.applyAll(p.start, movesOf(p).slice(0, n));
  const EXTRA = [
    { id: 'centres', title: 'Build the centres', about: 'The very middle square of each side never moves, so it sets the colour. Gather the other eight squares of that colour around it: white first, then yellow, then the four sides. Ignore the edges and corners for now.' },
    { id: 'edges', title: 'Pair the edges', about: 'Each edge is three pieces with the same two colours. Join them into one solid bar. When all twelve are done, inner layers stay still and the cube behaves like a 3x3.' }
  ];
  const stages = () => S.size === 5 ? EXTRA.concat(Lesson.STAGES) : Lesson.STAGES;
  async function makePlan(mode, start) {
    const big = Cube.size(start) === 5, groups = [];
    if (Cube.isSolved(start)) return { start, groups, at: 0 };
    if (mode === 'learn' && !big) return { start, groups: Lesson.solve(start).groups, at: 0 };
    const h = Cube.toHome(start); let st = h.state;
    if (h.turns.length) groups.push({ stage: 'hold', title: 'Hold it with green in front', text: 'Turn the whole cube until yellow is on top and green faces you.', moves: h.turns, focus: [] });
    if (big) {
      const r = await ask('reduce', st); st = Cube.core(r.state);
      if (mode === 'learn') groups.push(...r.groups, ...Lesson.solve(st).groups);
      else for (const e of EXTRA) { const ms = r.groups.filter(g => g.stage === e.id).flatMap(g => g.moves); if (ms.length) groups.push({ stage: e.id, title: e.id === 'centres' ? 'Centres' : 'Edges', text: '', moves: ms, focus: [] }); }
    }
    if (mode === 'solve') { const ms = await ask('short', st); if (ms.length) groups.push({ stage: 'solve', title: big ? 'Finish like a 3x3' : 'Moves', text: '', moves: ms, focus: [] }); }
    return { start, groups, at: 0 };
  }
  // Going from one mode to the other carries on from the cube as it is now.
  async function ensurePlan(mode) {
    const other = S.plans[mode === 'learn' ? 'solve' : 'learn'], mine = S.plans[mode];
    let want = S.cube;
    if (S.lastPlayed && S.lastPlayed !== mode && other && other.at > 0 && other.at < movesOf(other).length) want = stateAt(other);
    if (mine && (want === S.cube || Cube.toHome(stateAt(mine)).state === Cube.toHome(want).state)) return mine;
    return S.plans[mode] = await makePlan(mode, want);
  }

  // ---------- words for a move
  function words(m) {
    const { face: k, layers, q } = Cube.info(m), i = q < 0 ? 1 : 0;
    if (!layers) return q === 2 ? `Turn the whole cube ${k === 'R' ? 'upside down, over the top' : 'around to the back'}` : k === 'R' ? `Tip the whole cube ${i ? 'towards you' : 'away from you'}` : `Turn the whole cube to the ${i ? 'right' : 'left'}`;
    const side = layers.length === 2 ? { U: 'two top layers', D: 'two bottom layers', R: 'two right layers', L: 'two left layers', F: 'two front layers', B: 'two back layers' }[k] + ' together'
      : layers[0] === 0 ? { U: 'top layer', D: 'bottom layer', R: 'right side', L: 'left side', F: 'front side', B: 'back side' }[k]
        : layers[0] === 1 ? 'second layer from the ' + { U: 'top', D: 'bottom', R: 'right', L: 'left', F: 'front', B: 'back' }[k] : { U: 'middle layer (between top and bottom)', R: 'middle layer (between left and right)', F: 'middle layer (between front and back)' }[k];
    const only = layers[0] ? 'Turn only the' : 'Turn the';
    if (q === 2) return `${only} ${side} twice`;
    return `${only} ${side} ` + { U: ['to the left', 'to the right'], D: ['to the right', 'to the left'], R: ['up, away from you', 'down, towards you'], L: ['down, towards you', 'up, away from you'], F: ['clockwise', 'anticlockwise'], B: ['so the top goes left', 'so the top goes right'] }[k][i];
  }

  // ---------- playing
  let view = null, plan = null, moves = [], states = [], playing = false, run = 0, busy = false;
  const ICON = { play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>' };
  const pace = () => 1500 * (0.085 ** (S.speed / 100));
  const groupAt = i => { let n = 0; for (const g of plan.groups) { if (i < n + g.moves.length) return { g, from: n }; n += g.moves.length; } return { g: null, from: n }; };
  const look = i => ({ hint: moves[i] || null, focus: S.mode === 'learn' ? groupAt(i).g?.focus || [] : [] });

  function openPlan(p) {
    plan = p; moves = movesOf(p); states = [p.start]; for (const m of moves) states.push(Cube.apply(states[states.length - 1], m));
    drawMoves(); view.set(states[plan.at], look(plan.at)); update();
  }
  function goTo(n, animate = true) {
    if (!plan) return; n = Math.max(0, Math.min(moves.length, n)); if (n === plan.at) return;
    const from = plan.at; plan.at = n; let done = Promise.resolve();
    if (animate && n === from + 1) { view.set(states[from]); done = view.move(moves[from], pace(), look(n)); }
    else if (animate && n === from - 1) { view.set(states[from]); done = view.move(Cube.inverse(moves[n]), Math.min(pace(), 450), look(n)); }
    else view.set(states[n], look(n));
    update(); save(); return done;
  }
  function stop() { playing = false; run++; $('auto').innerHTML = ICON.play; $('auto').setAttribute('aria-label', 'Play'); }
  async function togglePlay() {
    if (playing) return stop();
    if (!plan || !moves.length) return; if (plan.at === moves.length) goTo(0);
    playing = true; const mine = ++run; $('auto').innerHTML = ICON.pause; $('auto').setAttribute('aria-label', 'Pause');
    while (playing && mine === run && plan.at < moves.length) { await goTo(plan.at + 1); await new Promise(r => setTimeout(r, pace() * 0.55)); }
    if (mine === run) stop();
  }
  const step = d => { stop(); goTo(plan.at + d); };

  function drawMoves() {
    let i = 0, html = '', stage = null;
    for (const g of plan.groups) {
      const st = stages().find(s => s.id === g.stage);
      if (S.mode === 'learn' ? g.stage !== stage : plan.groups.length > 1) html += `<h3>${esc(st && S.mode === 'learn' ? st.title : g.title)}</h3>`;
      stage = g.stage;
      html += '<div class="chips">' + g.moves.map(m => `<button data-i="${i++}" title="${esc(words(m))}">${esc(m)}</button>`).join('') + '</div>';
    }
    $('moves').innerHTML = html;
  }
  function update() {
    const at = plan.at, end = at === moves.length, { g, from } = groupAt(end ? Math.max(0, at - 1) : at);
    $('nowMove').textContent = end ? '' : moves[at];
    $('nowText').textContent = end ? (moves.length ? 'Solved. Your cube is done.' : 'This cube is already solved.') : words(moves[at]);
    $('nowHand').textContent = end || !S.hands ? '' : Hands.words(moves[at], S.size);
    $('count').textContent = moves.length ? `${at} of ${plural(moves.length, 'move')}` : '';
    $('first').disabled = $('prev').disabled = at === 0; $('next').disabled = $('last').disabled = end; $('auto').disabled = !moves.length;
    let current = null;
    for (const b of $('moves').querySelectorAll('button')) { const i = +b.dataset.i; b.className = i < at ? 'done' : i === at ? 'on' : ''; if (i === at) { b.setAttribute('aria-current', 'step'); current = b; } else b.removeAttribute('aria-current'); }
    const box = $('moves');
    if (current && getComputedStyle(box).overflowY === 'auto') { const top = current.offsetTop; if (top < box.scrollTop + 20 || top > box.scrollTop + box.clientHeight - 70) box.scrollTop = top - box.clientHeight / 3; }
    let html;
    if (!moves.length) html = '<h2>Already solved</h2><p class="about">Mix the cube up and scan it again.</p>';
    else if (S.mode === 'solve') html = end ? '<h2>Solved</h2><p class="about">Yours looks different? Check it below.</p>'
      : `<h2>${g.stage === 'fix' ? esc(g.title) : `${plural(moves.length, 'move')} to solve it`}</h2><p class="about">${g.stage === 'fix' ? esc(g.text) : `Yellow on top, green facing you. Copy each turn.${S.size === 5 ? ' Rw is two layers together. 2R is only the second layer in, 3R only the middle one.' : ''}`}</p>`;
    else {
      const k = stages().findIndex(s => s.id === g.stage), st = stages()[k];
      html = '';
      if (end) html += '<h2>You solved it</h2><p class="about">Mix it up and go again.</p>';
      else html += `<h2>${st ? `${k + 1}/${stages().length} ` : ''}${esc(st ? st.title : g.title)}</h2>${st ? `<p class="about">${esc(st.about)}</p><h3>${esc(g.title)}</h3>` : ''}<p>${esc(g.text)}</p>${at === 0 && st ? `<p class="small">Hold your cube with yellow on top and green facing you. ${S.size === 5 ? 'Rw means two layers together. 2R means only the second layer in, 3R only the middle one.' : 'Watch the grey pieces on the 3D cube.'}</p>` : ''}`;
    }
    // On a phone the words and the steps scroll together: follow the steps only if the person is looking at them.
    const pane = $('panel'), area = pane.getBoundingClientRect(), watching = pane.scrollTop > 0 && $('moves').getBoundingClientRect().top < area.top + area.height * 0.4;
    $('lesson').innerHTML = html;
    if (current && watching && getComputedStyle(pane).overflowY === 'auto') { const c = current.getBoundingClientRect(); if (c.top < area.top + 8 || c.bottom > area.bottom - 8) pane.scrollTop += c.top - area.top - area.height / 3; }
  }

  // ---------- "I'm lost" result
  const report = (title, text, acts = []) => {
    $('report').hidden = false; $('report').innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"></div>`;
    for (const [label, fn, main] of acts.concat([['Close', () => {}]])) { const b = document.createElement('button'); b.className = 'act' + (main ? ' main' : ''); b.textContent = label; b.onclick = () => { if (fn() !== 'keep') $('report').hidden = true; }; $('report').lastElementChild.append(b); }
    $('panel').scrollTop = 0;
  };
  function compare(seen) {
    const p = S.plans[S.mode], ms = movesOf(p), r = Checker.check(p.start, ms, p.at, seen);
    const fresh = async () => { S.cube = seen; S.plans = {}; const q = await makePlan(S.mode, seen); S.plans[S.mode] = q; openPlan(q); save(); };
    if (r.kind === 'ontrack') return report('You are on track', p.at ? `Your cube matches the screen after move ${p.at}. Hold it the same way round as the 3D cube and carry on.` : 'Your cube matches the start. Begin with the first move.');
    if (r.kind === 'elsewhere') { const was = p.at; goTo(r.at, false); return report(`You are at move ${r.at}, not ${was}`, 'Every turn so far was right. I moved the 3D cube to match yours, so hold yours the same way round and carry on from here.'); }
    if (r.kind === 'unknown') {
      const red = S.size === 5 ? Cube.reduced(seen) : 'edges', done = red === 'edges' ? Lesson.progress(Cube.core(seen)) || (S.size === 5 ? red : null) : red, st = stages().find(s => s.id === done);
      return report('More than one turn went wrong', `I can't trace this back to a single mistake.${st && S.mode === 'learn' ? ` The good news: "${st.title}" is still intact.` : ''} I can work out new steps from the cube you have now.`, [['Continue from my cube', fresh, true]]);
    }
    const n = r.i + 1, said = r.expected;
    const text = said && !r.did ? `Move ${n} was ${said} (${words(said).toLowerCase()}). It looks like it was skipped.`
      : said ? `Move ${n} was ${said} (${words(said).toLowerCase()}). It looks like you did ${r.did} (${words(r.did).toLowerCase()}) instead.`
        : `After move ${r.i}, it looks like you did an extra ${r.did} (${words(r.did).toLowerCase()}).`;
    const fixMoves = r.turns.concat(r.back);
    const repair = () => {
      const groups = []; let skip = r.i;
      for (const g of p.groups) { if (skip >= g.moves.length) { skip -= g.moves.length; continue; } groups.push({ ...g, moves: g.moves.slice(skip) }); skip = 0; }
      if (fixMoves.length) groups.unshift({ stage: 'fix', title: 'Undo the slip', text: 'Hold your cube with green facing you. These moves take it back to the point just before the mistake. Then the plan carries on.', moves: fixMoves, focus: [] });
      const q = { start: seen, groups, at: 0 }; S.cube = seen; S.plans = { [S.mode]: q }; openPlan(q); save();
    };
    goTo(r.i, false);
    const acts = [[fixMoves.length ? `Undo it (${plural(fixMoves.length, 'move')})` : `Go back to move ${n}`, repair, fixMoves.length <= 8], ['Continue from my cube', fresh, fixMoves.length > 8]];
    if (r.did) acts.push(['Watch the mistake', () => { stop(); view.set(states[r.i]); view.move(r.did, 1100).then(() => setTimeout(() => { if (plan.at === r.i) view.set(states[r.i], look(r.i)); }, 900)); return 'keep'; }]);
    report(r.i === p.at - 1 || said ? `Found it: move ${said ? n : r.i}` : 'Found an extra turn', text, acts);
  }

  // ---------- scanning
  // By camera (s.how 'auto'): the person shows the sides in any order and any way up. Find follows the cube anywhere in the
  // picture, a count of 3 takes it, and s.loose keeps its measured colours. tags() says which side each one is, from the
  // middle squares. With six, Fit works out how each one is turned, and the person checks all six.
  // By photo (s.how 'photo'): each side is checked in big squares before the next, held as HOW says.
  // Both end in s.read (letters per side), s.sides (measured colours) and s.fixed (squares set by hand). Pictures stay in memory.
  const ORDER = Scan.ORDER, EDGE = { F: 'U', R: 'U', B: 'U', L: 'U', U: 'B', D: 'F' };
  const HOW = {
    F: 'Tip the cube so yellow is on top. Show the green side to the camera.',
    R: 'Keep yellow on top. Turn the cube so the orange side faces the camera.',
    B: 'Keep yellow on top. Turn once more, to the blue side.',
    L: 'Keep yellow on top. Turn once more, to the red side.',
    U: 'Hold the cube so the yellow side faces the camera, with blue at the top edge.',
    D: 'Go back to green, then tip the bottom towards the camera so it sees white. Green is at the top edge.'
  };
  const SURE = 1.5; // how clearly the grid must show when Scan.locate has to find the cube
  const APART = 12; // a middle square may fit its name this much worse than another colour and still count
  const COUNT = 3; // seconds counted down once a side is found, before its picture is taken
  let stream = null, photo = null, tick = 0, calm = 0, frames = [], box = null, reader = new Scan.Reader(S.learned), pics = {}, cameras = [], camera = 0, hold = 0, picked = -1, beat = 0;
  let seen = null, lost = 0, blocked = 0, got = '', loosePics = [];
  let white = null; // {gain, locked, temp} from the paper, kept while the page is open
  const shot = $('shot'), ctx = shot.getContext('2d', { willReadFrequently: true });
  const wanted = () => S.scan.redo || ORDER.find(f => !S.scan.read[f]);
  const complete = () => ORDER.every(f => S.scan.read[f]);
  const letters = () => Cube.FACES.split('').map(f => S.scan.read[f]).join('');
  const base = f => Cube.FACES.indexOf(f) * CELLS();

  function newScan(purpose) { S.scan = { purpose, sides: {}, read: {}, fixed: {}, loose: [], phase: 'start' }; pics = {}; loosePics = []; reader = new Scan.Reader(S.learned); picked = -1; save(); }
  // Tell the reader this cube's own colours: every square of a finished side.
  function teachAll(learned) { const s = S.scan; reader = new Scan.Reader(learned); for (const f of ORDER) if (s.sides[f] && s.read[f]) reader.teach(f, s.sides[f], s.read[f]); }
  function wakeScan() { teachAll(S.learned); if (complete()) S.scan.phase = S.scan.review ? 'review' : 'edit', S.scan.view = 'F'; }
  function setSize(n) { if (n === S.size) return; closeCamera(); S.size = n; S.scan = null; $('report').hidden = true; save(); route(); }
  function closeCamera() { noCount(); clearInterval(tick); tick = 0; if (stream) for (const t of stream.getTracks()) t.stop(); stream = null; $('video').srcObject = null; $('stage').classList.remove('steady'); }

  async function openCamera(next) {
    const s = S.scan; s.error = ''; s.how = 'auto';
    if (!complete()) { for (const f of ORDER) if (s.sides[f] && s.read[f] && s.loose.length < 6) { s.loose.push(s.sides[f]); loosePics[s.loose.length - 1] = pics[f]; } s.sides = {}; s.read = {}; s.fixed = {}; s.redo = null; } // some sides came from photos
    save();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      if (!stream || next) {
        closeCamera(); photo = null;
        const id = next && cameras.length > 1 ? cameras[camera = (camera + 1) % cameras.length].deviceId : null;
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if ($('scan').hidden) return closeCamera();
        $('video').srcObject = stream; await $('video').play();
        cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
        const set = stream.getVideoTracks()[0].getSettings(); if (!next) camera = Math.max(0, cameras.findIndex(c => c.deviceId === set.deviceId));
        if (next) white = null; else if (white?.locked) white.locked = await lockWhite(white.temp);
      }
      if (S.scan.loose.length > 5) return fitTogether();
      S.scan.phase = 'live'; noCount(); calm = 0; frames = []; seen = null; lost = blocked = 0; got = ''; hold = Date.now() + 700; clearInterval(tick); tick = setInterval(watch, 100);
    } catch (e) {
      closeCamera(); S.scan.phase = 'start';
      S.scan.error = e.name === 'NotFoundError' ? 'No camera was found on this device. Use photos or paint the colours instead.'
        : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.'
          : 'The camera is blocked here. Allow it in your browser and try again, or use photos or paint the colours instead.';
    }
    drawScan();
  }
  // Stop the camera correcting colour by itself, so the paper stays true. Only some browsers and cameras allow it.
  async function lockWhite(temp) {
    const track = stream?.getVideoTracks()[0], can = track?.getCapabilities?.() || {}; if (!can.whiteBalanceMode?.includes('manual')) return false;
    const now = temp || track.getSettings().colorTemperature, want = { whiteBalanceMode: 'manual' }; if (now && can.colorTemperature) want.colorTemperature = now;
    try { await track.applyConstraints({ advanced: [want] }); return track.getSettings().whiteBalanceMode === 'manual'; } catch { return false; }
  }
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const grab = () => { const v = $('video'); paintSource(v, v.videoWidth, v.videoHeight); return ctx.getImageData(0, 0, 480, 480); };
  async function readPaper() {
    const s = S.scan; if (s.busy) return; s.busy = true; s.problem = ''; drawScan();
    let got = Scan.measureWhite(grab()), locked = false;
    if (!got.problem) {
      locked = await lockWhite(); await pause(500); const all = [];
      for (let i = 0; i < 5 && stream; i++) { got = Scan.measureWhite(grab()); if (got.problem) break; all.push(got.gain); await pause(90); }
      if (all.length === 5) got = { gain: [0, 1, 2].map(k => all.reduce((a, g) => a + g[k], 0) / 5) };
    }
    s.busy = false; if (S.scan !== s || s.phase !== 'white' || !stream) return;
    if (got.problem) { s.problem = got.problem; if (locked) freeWhite(); return drawScan(); }
    // Sides already scanned move to the new white too, so all six stay comparable.
    const was = white?.gain, change = got.gain.map((g, k) => g / (was ? was[k] : 1)); s.loose = s.loose.map(c => c.map(p => Scan.balance(p, change).map(Math.round))); for (const f in s.sides) s.sides[f] = s.sides[f].map(p => Scan.balance(p, change).map(Math.round));
    white = { gain: got.gain, locked, temp: locked ? stream.getVideoTracks()[0].getSettings().colorTemperature : 0 };
    S.learned = null; teachAll(); openCamera();
  }
  function freeWhite() { stream?.getVideoTracks()[0].applyConstraints({ advanced: [{ whiteBalanceMode: 'continuous' }] }).catch(() => {}); }
  function startPaper() { clearInterval(tick); S.scan.phase = 'white'; S.scan.problem = ''; if (white?.locked) freeWhite(); tick = setInterval(() => { if ($('video').videoWidth && S.scan?.phase === 'white') grab(); }, 60); drawScan(); }
  function canvas(w, h) { if (shot.width !== w || shot.height !== h) { shot.width = w; shot.height = h; } $('finder').style.setProperty('--ar', w / h); }
  // The whole camera picture, so the cube can be anywhere in it.
  function paintWhole(src, w, full) {
    const h = Math.min(full, w), top = (full - h) / 2; // a phone held upright sees far above and below the cube: keep the middle, so that it shows larger
    const k = Math.min(1, 800 / Math.max(w, h)); canvas(Math.round(w * k), Math.round(h * k));
    ctx.save(); if (S.flip && src === $('video')) { ctx.translate(shot.width, 0); ctx.scale(-1, 1); } ctx.drawImage(src, 0, top, w, h, 0, 0, shot.width, shot.height); ctx.restore();
    return ctx.getImageData(0, 0, shot.width, shot.height);
  }
  function paintSource(src, w, h, zoom = 1, dx = 0, dy = 0) {
    const k = Math.max(480 / w, 480 / h) * zoom; canvas(480, 480); ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, 480, 480);
    // The picture is shown and read the same way round. S.flip is for webcams that mirror it themselves.
    const flip = S.flip && src === $('video'); ctx.save(); if (flip) { ctx.translate(480, 0); ctx.scale(-1, 1); }
    ctx.drawImage(src, 240 - w * k / 2 + dx, 240 - h * k / 2 + dy, w * k, h * k); ctx.restore();
  }
  // Lay the grid over the cube that was found.
  function showBox(b) { const g = $('gridlines').style; g.transform = ''; g.left = b.x / 4.8 + '%'; g.top = b.y / 4.8 + '%'; g.width = g.height = b.size / 4.8 + '%'; $('tilt').style.transform = `rotate(${b.angle}deg)`; }
  function showQuad(q) {
    const g = $('gridlines').style, k = $('stage').clientWidth / shot.width, m = Find.fromQuad(q.map(p => p.map(v => v * k)), 300); if (!m) return;
    $('tilt').style.transform = ''; g.left = g.top = '0'; g.width = g.height = '300px'; g.transform = `matrix3d(${[m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, 1]})`;
  }
  // The countdown: starts when a side is held still, goes on through a little wobble, and stops when the side is gone for
  // half a second. ready: a side worth taking is in view. steady: it is also held still. True when it is time.
  let due = 0, away = 0, aim = null;
  function noCount() { due = away = 0; aim = null; $('tally').textContent = ''; }
  function countdown(ready, steady, colours) {
    const same = ready && (!aim || Fit.alike(aim, colours));
    if (!due) { if (!ready || !steady) return false; due = Date.now() + COUNT * 1000; aim = colours; away = 0; }
    else if (!same) { if (++away > 5) noCount(); return false; } else away = 0;
    const left = due - Date.now(); $('tally').textContent = left > 0 ? Math.ceil(left / 1000) : ''; if (left > 0 || !steady) return false;
    noCount(); return true;
  }
  const chips = list => [...$('gridlines').children].forEach((el, k) => el.style.setProperty('--c', PAINT[list[k]]));
  // Photos: read the side under the grid.
  function capture() {
    const f = wanted(), s = S.scan; if (!f || !photo) return;
    const colours = Scan.sample(ctx.getImageData(0, 0, 480, 480), box, S.size).colours;
    // Keep just the cube, straightened, so the squares line up with the grid when checking.
    const pic = document.createElement('canvas'); pic.width = pic.height = 480; const g = pic.getContext('2d'), k = 480 / box.size;
    g.scale(k, k); g.translate(240 - box.x, 240 - box.y); g.rotate(-box.angle * Math.PI / 180); g.drawImage(shot, -240, -240); pics[f] = pic;
    s.sides[f] = colours.map(p => p.map(Math.round)); const got = reader.readSide(f, s.sides[f]);
    s.read[f] = got.map(r => r.letter).join(''); s.doubt = got.flatMap((r, i) => r.sure < 0.3 ? [i] : []);
    for (let i = 0; i < CELLS(); i++) delete s.fixed[base(f) + i];
    photo = null; s.redo = null; s.view = f; s.phase = 'edit'; s.confirm = !s.wasComplete; picked = -1; save(); drawScan(); $('scanActions').firstChild?.focus({ preventScroll: true });
  }
  // Where the cube is in this picture: {quad, sure, bad}. When the finder is at a loss, an upright grid is tried in the middle.
  function findCube(img, last) {
    const r = Find.find(img, S.size, last?.sure ? last.quad : null); if (r && r.score >= Find.SURE) return { quad: r.quad, sure: true, bad: r.bad };
    if (last?.snug !== undefined || (lost > 3 && lost % 3 === 0)) { // snug: the angle at which the upright grid held on last time
      const d = Math.min(img.width, img.height), x = (img.width - d) / 2, y = (img.height - d) / 2, b = Scan.locate(Find.straighten(img, [[x, y], [x + d, y], [x + d, y + d], [x, y + d]], 480), S.size, [last?.snug || 0, (last?.snug || 0) + [-6, 6, -3, 3][beat % 4]]);
      if (b.score > SURE) { const t = b.angle * Math.PI / 180, k = d / 480; return { sure: true, bad: [], snug: b.angle, quad: [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const X = b.x + u * b.size - 240, Y = b.y + v * b.size - 240; return [x + (240 + X * Math.cos(t) - Y * Math.sin(t)) * k, y + (240 + X * Math.sin(t) + Y * Math.cos(t)) * k]; }) }; }
    }
    return r ? { quad: r.quad, sure: false, bad: r.bad } : null;
  }
  const readQuad = (img, quad) => { const w = S.size * 36; return Scan.sample(Find.straighten(img, quad, w), { x: 0, y: 0, size: w, angle: 0 }, S.size).colours; };
  // looseWhite: the paper, unless the camera has drifted away from it.
  const looseWhite = c => white && (white.locked || new Scan.Reader().rank(Scan.balance(c[MID()], white.gain))[0][1] <= new Scan.Reader().rank(c[MID()])[0][1] + 6) ? c.map(p => Scan.balance(p, white.gain)) : c;
  const plainRead = c => { const q = new Scan.Reader(S.learned); return c.map(p => q.rank(p)[0][0]); };
  const nameAll = list => Fit.names(list.map(c => c[MID()]), S.learned), tags = () => nameAll(S.scan.loose).names;
  // Which side is this one? All the sides taken are named together, so an orange one that passed for red moves over when the
  // real red one comes. sure: false when its colour is already there, and calling one of the two something else is a stretch.
  function whichSide(c) {
    const s = S.scan, one = onlyOne(); if (one) { const l = reader.rank(c[MID()]); return { side: l[0][0], sure: l.find(x => x[0] === one)[1] - l[0][1] <= APART }; }
    const was = nameAll(s.loose), now = nameAll([...s.loose, c]), like = x => new Scan.Reader(S.learned).rank(x[MID()])[0][0], looks = like(c), sure = !s.loose.some(x => like(x) === looks) || Math.max(...now.off) <= Math.max(APART, ...was.off); return { side: sure ? now.names.at(-1) : looks, sure };
  }
  function watch() {
    const v = $('video'), s = S.scan; if (!v.videoWidth || s?.phase !== 'live') return;
    const img = paintWhole(v, v.videoWidth, v.videoHeight), was = seen, grid = $('gridlines'); beat++; seen = findCube(img, was); grid.hidden = !seen?.sure;
    if (!seen?.sure) { lost++; calm = 0; countdown(false); if (lost > 4) frames = []; $('stage').classList.remove('steady'); if (lost > 25) got = ''; $('hint').textContent = got || (lost > 25 ? `I can't see a whole side. Face one to the camera and keep your fingers on the edges.` : lost > 5 ? 'Looking for the cube' : ''); return; }
    lost = 0; showQuad(seen.quad); const cell = Math.hypot(seen.quad[0][0] - seen.quad[1][0], seen.quad[0][1] - seen.quad[1][1]) / S.size;
    const now = looseWhite(readQuad(img, seen.quad)), before = frames[frames.length - 1]; chips(plainRead(now));
    const moved = before ? now.reduce((m, p, i) => m + Math.max(...p.map((x, k) => Math.abs(x - before[i][k]))), 0) / CELLS() : 99, slid = was?.sure ? Math.max(...seen.quad.map((p, i) => Math.hypot(p[0] - was.quad[i][0], p[1] - was.quad[i][1]))) : 99;
    const still = moved < 14 && slid < Math.max(3.5, cell * 0.2), at = s.loose.findIndex(c => Fit.alike(c, now)), old = at >= 0, covered = seen.bad.filter(i => i !== MID()).length;
    if (!still) frames = []; frames = frames.concat([now]).slice(-5); blocked = !old && covered ? blocked + 1 : 0;
    // A shiny square or a logo can look covered for ever, so one or two are let through after a while.
    calm = !old && still && (!covered || (covered < 3 && blocked > 15)) && Date.now() > hold ? calm + 1 : 0; $('stage').classList.toggle('steady', calm > 1); if (!old || Date.now() > hold + 2000) got = '';
    const one = onlyOne(), full = !one && s.loose.length > 5, is = old || full ? null : whichSide(now), name = is && NAME[is.side]; shownAgain = old && !got ? at : -1; markAgain();
    $('hint').textContent = got || (old && !full ? `I already have the ${NAME[tags()[at]]} side. ${toGo()}` : is && !is.sure && still ? (one ? `This looks like the ${name} side. Show the ${NAME[one]} one.` : `I already have a ${name} side. If this is a different one, press Scan now.`) : blocked > 8 ? 'Something covers a square. Hold the cube by its edges.' : due ? `${cap(name || '')} side. Hold still` : calm > 1 ? 'Hold still' : '');
    if (countdown(is?.sure && (!covered || (covered < 3 && blocked > 15)) && Date.now() > hold, calm > 2, now)) take();
  }
  let shownAgain = -1; // the side already taken that is being shown again
  const markAgain = () => [...$('slots').children].forEach(b => b.classList.toggle('again', shownAgain >= 0 && b.dataset.k === String(shownAgain)));
  const toGo = () => { const t = tags(), left = ORDER.filter(f => !t.includes(f)).map(f => NAME[f]); return `Still to go: ${left.length > 1 ? `${left.slice(0, -1).join(', ')} and ${left.at(-1)}` : left[0]}.`; };
  const onlyOne = () => S.scan.redo && complete() ? S.scan.redo : null; // one side again, with the other five done
  // By the count, or by the Scan now button. The button skips the wait, not the look at which side this is.
  function take() {
    noCount(); const s = S.scan, one = onlyOne(); if (!one && s.loose.length > 5) return; if (!seen?.quad) { got = $('hint').textContent = 'I need to see a whole side first.'; return; }
    let colours = looseWhite(readQuad(ctx.getImageData(0, 0, shot.width, shot.height), seen.quad)); const at = one ? -1 : s.loose.findIndex(c => Fit.alike(c, colours)); if (at >= 0) { $('hint').textContent = `I already have the ${NAME[tags()[at]]} side. ${toGo()}`; return; }
    if (one) { const twin = ORDER.find(f => f !== one && s.sides[f] && Fit.alike(s.sides[f], colours)); if (twin) { $('hint').textContent = `This is the ${NAME[twin]} side. Show the ${NAME[one]} one.`; return; } }
    if (frames.length > 2) colours = colours.map((_, i) => [0, 1, 2].map(k => frames.reduce((a, c) => a + c[i][k], 0) / frames.length));
    const flat = Find.straighten(ctx.getImageData(0, 0, shot.width, shot.height), seen.quad, 480), pic = document.createElement('canvas'); pic.width = pic.height = 480; const g = pic.getContext('2d'), d = g.createImageData(480, 480); d.data.set(flat.data); g.putImageData(d, 0, 0);
    if (one) return replaceSide(one, colours.map(p => p.map(Math.round)), pic);
    s.loose.push(colours.map(p => p.map(Math.round))); loosePics[s.loose.length - 1] = pic; calm = blocked = 0; frames = []; hold = Date.now() + 500;
    if (s.loose.length === 6) return fitTogether(); got = `Got the ${NAME[tags().at(-1)]} side. ${toGo()}`; $('hint').textContent = got; save(); drawScan();
  }
  // One side taken again: the other five say which way round it goes. When they cannot, the old reading does.
  function replaceSide(f, colours, pic) {
    const s = S.scan; calm = 0; frames = [];
    const old = s.read[f], ways = [0, 1, 2, 3].map(k => { const c = Fit.spin(colours, k), text = reader.readSide(f, c).map(x => x.letter).join(''); return { k, c, text, same: [...text].filter((l, i) => l === old[i]).length + (Cube.validate(Cube.FACES.split('').map(x => x === f ? text : s.read[x]).join('')).ok ? 100 : 0) }; }).sort((a, b) => b.same - a.same)[0];
    s.sides[f] = ways.c; s.read[f] = ways.text; pics[f] = turnPic(pic, ways.k); for (let i = 0; i < CELLS(); i++) delete s.fixed[base(f) + i];
    s.unsure = { ...s.unsure, [f]: doubts(f) }; closeCamera(); showSix();
  }
  const turnPic = (pic, k) => { const t = document.createElement('canvas'); t.width = t.height = 480; const g = t.getContext('2d'); g.translate(240, 240); g.rotate(k * Math.PI / 2); g.drawImage(pic, -240, -240); return t; };
  const doubts = (f, changed = []) => S.scan.sides[f].map(p => reader.rank(p)).flatMap((x, i) => i !== MID() && (changed.includes(base(f) + i) || x[1][1] - x[0][1] < 4) ? [i] : []);
  // A camera scan ends here: all six sides together, and nothing goes on until the person says they are right.
  function showSix() { const s = S.scan; s.review = true; s.redo = null; s.confirm = false; s.wasComplete = true; s.phase = 'review'; s.doubt = []; s.undo = null; picked = -1; save(); drawScan(); }
  function sixOk() { const s = S.scan; s.review = false; s.unsure = {}; s.view = 'F'; finishSides(); }
  function dropLoose(i) { loosePics.length = S.scan.loose.length; S.scan.loose.splice(i, 1); loosePics.splice(i, 1); S.scan.double = null; got = ''; frames = []; calm = 0; save(); drawScan(); }
  // All six are in: name them, turn them and join them. Fit goes by the colours, so one taken under the wrong name does no harm.
  function fitTogether(anyway) {
    const s = S.scan; let r = Fit.assemble(s.loose, S.learned); s.double = null;
    if (!r.found.length) { // a webcam that mirrors its picture makes six sides that never fit
      const m = Fit.assemble(s.loose.map(c => c.map((_, i) => c[i - i % S.size + S.size - 1 - i % S.size])), S.learned); if (m.found.some(c => c.changed.length < 3)) { flipAll(); s.note = 'Your camera flips the picture, so I flipped every side back.'; r = m; }
    }
    if (r.found.length > 1) { closeCamera(); s.phase = 'choose'; s.left = r.found; save(); return drawScan(); }
    if (!r.found.length && !anyway && (s.double = Fit.twice(s.loose, S.learned))) { save(); return drawScan(); }
    settle(r.found[0] || r.guess, !r.found.length);
  }
  function settle(c, unsure) {
    const s = S.scan; closeCamera(); [...Cube.FACES].forEach((f, i) => { const k = c.order[i], pic = loosePics[k]; s.sides[f] = Fit.spin(s.loose[k], c.turns[i]); s.read[f] = c.state.slice(base(f), base(f) + CELLS()); delete pics[f]; if (pic) pics[f] = turnPic(pic, c.turns[i]); });
    s.fixed = {}; s.loose = []; loosePics = []; s.left = null; s.redo = null; s.view = 'F'; picked = -1; for (const f of ORDER) reader.teach(f, s.sides[f], s.read[f]);
    // The person did not check each side, so point at the squares worth a look.
    s.unsure = {}; for (const f of ORDER) s.unsure[f] = doubts(f, c.changed);
    const note = s.note || ''; if (unsure) finishSides(); s.note = note || s.note; showSix();
  }
  function sideOk() {
    const s = S.scan, f = s.view; if (s.sides[f]) reader.teach(f, s.sides[f], s.read[f]); s.doubt = []; picked = -1;
    if (complete()) return finishSides();
    s.confirm = false; s.phase = 'photo'; save(); drawScan();
  }
  function finishSides() {
    const s = S.scan; closeCamera(); s.confirm = false; s.wasComplete = true; s.phase = 'edit'; s.doubt = []; s.note = '';
    const r = letters().includes('?') || Cube.validate(Cube.FACES.split('').map(f => mirrorText(s.read[f])).join('')).ok ? null : Cube.repairSpins(letters());
    if (r && r.spun.length) { for (const f of r.spun) turnSide(f, r.turns[f]); s.note = `The ${r.spun.map(f => NAME[f]).join(' and ')} ${r.spun.length > 1 ? 'sides were' : 'side was'} held at a different angle, so I turned ${r.spun.length > 1 ? 'them' : 'it'} for you.`; }
    save(); drawScan();
  }
  // Quarter turns clockwise of one scanned side: letters, colours, hand-set squares and picture together.
  function turnSide(f, times = 1) {
    const s = S.scan, n = S.size, from = i => (n - 1 - i % n) * n + Math.floor(i / n);
    for (let t = 0; t < times; t++) {
      const cells = [...s.read[f]].map((_, i) => from(i)), old = s.read[f], fixed = {}; s.read[f] = cells.map(j => old[j]).join(''); if (s.sides[f]) s.sides[f] = cells.map(j => s.sides[f][j]);
      cells.forEach((j, i) => { if (s.fixed[base(f) + j]) fixed[base(f) + i] = s.fixed[base(f) + j]; }); for (let i = 0; i < CELLS(); i++) delete s.fixed[base(f) + i]; Object.assign(s.fixed, fixed);
      if (s.unsure?.[f]) s.unsure[f] = s.unsure[f].map(j => cells.indexOf(j));
      if (pics[f]) { const c = document.createElement('canvas'); c.width = c.height = 480; const g = c.getContext('2d'); g.translate(240, 240); g.rotate(Math.PI / 2); g.drawImage(pics[f], -240, -240); pics[f] = c; }
    }
  }
  // Flip the camera picture from now on, along with every side already scanned with it.
  const mirrorText = t => [...t].map((_, i) => t[i - i % S.size + S.size - 1 - i % S.size]).join('');
  function flipAll() {
    const s = S.scan, n = S.size, from = i => i - i % n + n - 1 - i % n; s.loose = s.loose.map(c => c.map((_, i) => c[from(i)])); loosePics = loosePics.map(p => { const c = document.createElement('canvas'); c.width = c.height = 480; const g = c.getContext('2d'); g.translate(480, 0); g.scale(-1, 1); g.drawImage(p, 0, 0); return c; }); S.flip = !S.flip; seen = null; frames = []; calm = 0; hold = Date.now() + 700; picked = -1; s.tried = null; s.undo = null; if (s.doubt) s.doubt = s.doubt.map(from); for (const f in s.unsure) s.unsure[f] = s.unsure[f].map(from);
    const fixed = {}; for (const i in s.fixed) { const b = Math.floor(i / CELLS()) * CELLS(); fixed[b + from(i - b)] = s.fixed[i]; } s.fixed = fixed;
    for (const f of ORDER) {
      if (!s.sides[f]) continue; s.read[f] = mirrorText(s.read[f]); s.sides[f] = s.sides[f].map((_, i) => s.sides[f][from(i)]);
      if (pics[f]) { const c = document.createElement('canvas'); c.width = c.height = 480; const g = c.getContext('2d'); g.translate(480, 0); g.scale(-1, 1); g.drawImage(pics[f], 0, 0); pics[f] = c; }
    }
    save();
  }
  function setSquare(l) {
    const s = S.scan, f = s.view; if (picked < 0) return;
    s.read[f] = s.read[f].slice(0, picked) + l + s.read[f].slice(picked + 1); s.fixed[base(f) + picked] = l; s.doubt = (s.doubt || []).filter(i => i !== picked); s.note = ''; s.undo = null;
    if (s.sides[f] && !s.confirm) reader.teach(f, s.sides[f], s.read[f]);
    // Painting: hop to the next empty square, then the next side.
    const next = s.read[f].indexOf('?'); if (next >= 0) picked = next; else if (openSide()) { s.view = openSide(); picked = s.read[s.view].indexOf('?'); }
    save(); drawScan(); $('gridlines').children[picked]?.focus({ preventScroll: true });
  }
  const openSide = () => complete() && ORDER.find(f => S.scan.read[f].includes('?'));

  async function useScan(mode, given) {
    const st = given || letters(), purpose = S.scan.purpose; closeCamera(); if (!given && Object.keys(S.scan.sides).length === 6) S.learned = { ...S.learned, ...reader.summary() }; S.scan = null; pics = {};
    if (purpose === 'check' && S.plans[S.mode]) { S.lastPlayed = S.mode; go(S.mode); await opening; compare(st); save(); return; }
    startCube(st, mode, false);
  }
  function startCube(st, mode, practice) { S.cube = st; S.practice = practice; S.plans = {}; S.lastPlayed = null; S.scan = null; $('report').hidden = true; S.mode = mode; save(); go(mode); }

  function drawScan() {
    const s = S.scan, live = s.phase === 'live', edit = s.phase === 'edit', pic = s.phase === 'photo', f = edit || s.phase === 'review' ? s.view || 'F' : wanted() || 'F', check = s.purpose === 'check', name = NAME[f], act = []; let html = '', flags = edit ? (s.doubt || []).map(i => base(f) + i) : [];
    const big = 8 - S.size, stopAll = () => { closeCamera(); s.phase = 'start'; photo = null; drawScan(); };
    if (s.phase === 'start') {
      const have = ORDER.filter(x => s.read[x]).length || s.loose.length;
      html = `<h1>${check ? 'Let me see your cube' : `Scan your ${S.size}x${S.size}`}</h1><p>${check ? 'Scan all six sides as the cube is now. I will compare it with where you should be and look for the wrong turn.' : 'Show me the six sides in any order. I tick off each one by its middle square, so you never scan a side twice.'}</p><p class="small">Hold each side any way up. I work out how they fit together, and you check all six at the end.</p>`;
      if (have) html += `<p class="small">${plural(have, 'side')} already scanned.</p>`;
      if (s.error) html += `<p class="warn">${esc(s.error)}</p>`;
      act.push([have ? 'Carry on with the camera' : 'Start the camera', () => openCamera(), 1], ['Use photos instead', () => { s.how = s.phase = 'photo'; photo = null; drawScan(); }], ['Paint the colours by hand', () => { for (const x of ORDER) s.read[x] ||= '?'.repeat(MID()) + x + '?'.repeat(MID()); s.phase = 'edit'; s.wasComplete = true; s.view = openSide() || 'F'; picked = s.read[s.view].indexOf('?'); drawScan(); }]);
      if (!check) act.push([`Scan a ${big}x${big} instead`, () => setSize(big)], ['No cube here? Use a practice scramble', () => startCube(mixed(), S.mode, true)]);
      else { if (S.practice) act.push(['Make a practice mistake for me', () => practiceSlip()]); act.push(['Never mind, go back', () => { S.scan = null; save(); go(S.mode); }]); }
    } else if (live) {
      const one = onlyOne(), d = s.double, taken = s.loose.length;
      html = d ? `<h1>Two sides look ${NAME[d[2]]}</h1><p>I may have taken the same side twice, so the cube does not fit together. Tap the picture that is wrong, then show me the missing side.</p>`
        : one ? `<h1>Show the ${name} side</h1><p>Any way up. Hold it still for the count of 3. I keep the other five.</p>`
          : `<h1>Show me any side</h1><p>Any order, any way up. Hold each side still for the count of 3, and I tick it off.</p><p>${taken ? `${taken} of 6 scanned. Tap a picture to take that side again.` : 'Six sides to go.'}</p>`;
      html += `<p class="small">${!white ? 'Colours read wrong? Set white with a sheet of paper.' : white.locked ? 'White is set, and the camera is holding it.' : 'White is set. This camera still adjusts itself, so set it again if the light changes.'}</p>`;
      if (d) act.push(['Use them anyway', () => fitTogether(true)]);
      if (cameras.length > 1) act.push(['Switch camera', () => openCamera(true)]); act.push([white ? 'Set white again' : 'Set white with paper', startPaper]); if (white) act.push(['Remove the white setting', () => { if (white.locked) freeWhite(); const g = white.gain.map(x => 1 / x); s.loose = s.loose.map(c => c.map(p => Scan.balance(p, g).map(Math.round))); for (const x in s.sides) s.sides[x] = s.sides[x].map(p => Scan.balance(p, g).map(Math.round)); white = null; teachAll(); drawScan(); }]); act.push(['Flip the picture', () => { flipAll(); drawScan(); }], one ? ['Keep the old picture', () => { closeCamera(); showSix(); }] : ['Stop the camera', stopAll]);
    } else if (s.phase === 'choose') {
      const q = Fit.question(s.left); html = `<h1>Which one is your cube?</h1><p>These six sides fit together in more than one way. ${q.side === 'F' ? 'Hold the cube with yellow on top and green facing you.' : HOW[q.side].replace(' to the camera', ' to you').replace('faces the camera', 'faces you').replace('towards the camera so it sees', 'towards you to see')} Tap the picture that matches the ${NAME[q.side]} side.</p>`;
      act.push(['Start over', () => { const p = s.purpose; closeCamera(); newScan(p); drawScan(); }]);
    } else if (s.phase === 'review') {
      const n = ORDER.reduce((a, x) => a + (s.unsure?.[x] || []).filter(i => !s.fixed[base(x) + i]).length, 0), fine = Cube.validate(letters()).ok;
      html = `<h1>Are all six sides right?</h1><p>Compare them with your cube. The small squares are what I read. Tap a side to fix a square or take it again.</p>${fine ? '' : '<p class="warn">These do not make a real cube yet, so something is wrong on at least one side.</p>'}${n ? `<p class="small">I am less sure about the ${n > 1 ? `${n} squares` : 'square'} with a thick outline.</p>` : ''}${s.note ? `<p class="small">${esc(s.note)}</p>` : ''}`;
      act.push(["Yes, I'm done scanning", sixOk, 1], ['Start over', () => { const p = s.purpose; newScan(p); drawScan(); }]);
    } else if (edit && s.review) {
      flags = (s.unsure?.[f] || []).map(i => base(f) + i).filter(i => !s.fixed[i]);
      html = `<h1>The ${name} side</h1><p>Tap a wrong square, then tap its real colour.</p>`;
      act.push(['Back to all six', showSix, 1], ['Take this side again', () => again(f)], ['Turn it a quarter', () => { turnSide(f); s.note = ''; save(); drawScan(); }]);
    } else if (s.phase === 'white') {
      html = `<h1>Show me white paper</h1><p>Hold plain white paper where the cube will be, in the same light. Fill the square with it.</p>${s.problem ? `<p class="warn">${esc(s.problem)}</p>` : ''}`;
      act.push([s.busy ? 'Reading the paper' : 'This is white', readPaper, 1], ['Skip', () => openCamera()]);
    } else if (pic) {
      html = `<h1>Photo of the ${name} side</h1><p>${HOW[f]}</p><p class="small">${photo ? 'I could not find the cube by myself. Line it up with the grid.' : 'Take it straight on, with the cube filling most of the picture.'}</p>`;
      if (photo) act.push(['Read this photo', capture, 1]); act.push([photo ? 'Choose another photo' : 'Choose a photo', () => { $('file').value = ''; $('file').click(); }, !photo], ['Back', stopAll]);
    } else if (s.confirm) {
      const rest = ORDER.filter(x => !s.read[x]);
      html = `<h1>Is the ${name} side right?</h1><p>The small squares are what I read. If one is wrong, tap it, then tap its real colour.</p>${s.doubt?.length ? `<p class="small">I am least sure about the ${s.doubt.length > 1 ? `${s.doubt.length} squares` : 'square'} with a thick outline.</p>` : ''}`;
      act.push([rest.length ? `Yes, next is ${NAME[rest[0]]}` : 'Yes, that was the last side', sideOk, 1], [`Scan the ${name} side again`, () => again(f)], ['Stop', stopAll]);
    } else {
      const all = letters(), left = all.split('?').length - 1, res = left || !complete() ? null : Cube.validate(all), counts = left ? [] : Cube.FACES.split('').map(c => [c, all.split(c).length - 1]).filter(([, n]) => n !== CELLS());
      if (!complete()) html = `<h1>The ${name} side</h1><p>Tap a wrong square, then tap its real colour.</p>`;
      else if (left) html = `<h1>Paint your cube</h1><p>Tap the colour of the marked square. It moves on by itself. ${plural(left, 'square')} to go.</p><p class="small">${HOW[f]}</p>`;
      else if (res.ok) flags = ORDER.flatMap(x => (s.unsure?.[x] || []).map(i => base(x) + i)).filter(i => !s.fixed[i]), html = '<h1>This cube works</h1><p>Every piece fits. If you still see a wrong square, tap its side below to open it.</p>';
      else {
        html = `<h1>Something does not add up</h1><p>${esc(res.reason)}${res.code === 'count' ? ' ' + counts.map(([c, n]) => `${cap(NAME[c])}: ${n}.`).join(' ') : ''}</p>`; flags = res.at || [];
        // What would make it right? Worked out once per reading.
        const mirrored = s.how !== 'photo' && Object.keys(s.sides).length === 6 && Cube.validate(Cube.FACES.split('').map(x => mirrorText(s.read[x])).join('')).ok;
        if (!mirrored && s.tried !== all) { s.tried = all; s.idea = Object.keys(s.sides).length === 6 ? Scan.suggest(all, s.sides, s.fixed, reader) || Scan.suggest(all, s.sides, {}, reader) : null; if (s.idea && !s.idea.changed.length) s.idea = null; }
        const where = i => `${NAME[Cube.FACES[Math.floor(i / CELLS())]]} side`, spin = mirrored ? null : Cube.repairSpins(all);
        if (mirrored) { flags = []; html = '<h1>Your camera flips the picture</h1><p>Every side came out mirrored, left to right. Flip them back and the cube works. I will remember this for next time.</p>'; act.push(['Flip it back', () => { flipAll(); s.note = 'Flipped every side back.'; save(); drawScan(); }, 1]); }
        else if (spin?.spun.length) { html += `<p>The ${spin.spun.map(x => NAME[x]).join(' and ')} side seems to be turned.</p>`; act.push(['Turn it for me', () => { for (const x of spin.spun) turnSide(x, spin.turns[x]); s.tried = null; save(); drawScan(); }, 1]); }
        else if (s.idea) {
          flags = s.idea.changed; html += `<p>I think ${flags.length > 1 ? `these ${flags.length} squares were` : 'one square was'} misread:</p><p>${flags.slice(0, 6).map(i => `${cap(where(i))}: ${NAME[all[i]]} should be ${NAME[s.idea.letters[i]]}`).join('<br>')}${flags.length > 6 ? '<br>and more' : ''}</p>`;
          const idea = s.idea; act.push([flags.length > 1 ? 'Change them for me' : 'Change it for me', () => { s.undo = { ...s.read }; for (const x of Cube.FACES) s.read[x] = idea.letters.slice(base(x), base(x) + CELLS()); s.note = `Changed ${plural(idea.changed.length, 'square')}. Compare with your cube.`; save(); drawScan(); }, 1]);
        } else html += `<p>${['twist', 'flip', 'parity'].includes(res.code) ? 'Compare every side with your cube first. If they all match, a piece was put in or twisted the wrong way and has to be fixed by hand.' : 'Open each side below and compare it with your cube. Tap a wrong square, then its real colour.'}</p>`;
      }
      if (s.note && res?.ok) html += `<p class="small">${esc(s.note)}</p>`;
      if (res?.ok) { if (check) act.push(['Check my cube', () => useScan(S.mode), 1]); else { const L = ['Teach me', () => useScan('learn')], Q = ['Just solve it', () => useScan('solve')]; act.push(...(S.mode === 'learn' ? [[...L, 1], Q] : [[...Q, 1], L])); } if (s.undo) act.push(['Undo my changes', () => { s.read = s.undo; s.undo = null; s.note = ''; save(); drawScan(); }]); }
      if (!complete()) act.push(['Carry on scanning', () => { s.phase = 'photo'; drawScan(); }, 1]);
      if (!left) act.push([`Scan the ${name} side again`, () => again(f)], [`Turn the ${name} side a quarter`, () => { turnSide(f); s.note = ''; save(); drawScan(); }]);
      act.push(['Start over', () => { const p = s.purpose; closeCamera(); newScan(p); drawScan(); }]);
    }
    $('scanText').innerHTML = html; $('scanActions').replaceChildren(...act.map(([t, fn, main]) => { const b = document.createElement('button'); b.className = 'act' + (main ? ' main' : ''); b.textContent = t; b.onclick = fn; return b; }));

    // A new step starts at the top of its words.
    const step = s.phase + (live ? '' : f) + !!s.confirm; if (s.step !== step) { s.step = step; window.scrollTo(0, 0); document.querySelector('.side').scrollTop = 0; }
    $('snap').hidden = !live; const six = s.phase === 'review'; $('six').hidden = !six; $('frame').hidden = six; const row = live && !onlyOne(); $('edgeTop').hidden = six || row; $('net').hidden = six || row; $('slots').hidden = !row; if (row) drawSlots();
    if (six) $('six').replaceChildren(...ORDER.map(sideCard));
    // The big picture
    $('scan').style.setProperty('--n', S.size); const strip = live ? f : EDGE[f]; $('edgeTop').style.setProperty('--edge', PAINT[strip]); $('edgeTop').style.setProperty('--onedge', ink(strip)); $('edgeTop').textContent = live ? `Show the ${name} side` : `${cap(NAME[strip])} on this edge`;
    const paper = s.phase === 'white'; $('stage').classList.toggle('paper', paper); $('edgeTop').classList.toggle('ask', live); $('edgeTop').style.visibility = paper || s.phase === 'choose' || s.phase === 'start' ? 'hidden' : '';
    const showing = live || edit || (pic && photo), grid = $('gridlines'); grid.hidden = !showing || (live && !seen?.sure); $('shot').hidden = !(live || paper || (pic && photo) || (edit && pics[f])); $('photoTools').hidden = !(pic && photo);
    $('stage').classList.toggle('edit', edit); $('stage').classList.toggle('bare', edit && !pics[f]); if (!live) { canvas(480, 480); $('stage').classList.remove('steady'); $('hint').textContent = ''; }
    $('frameMsg').textContent = showing || paper ? '' : pic ? `Choose a photo of the ${name} side` : 'Your camera picture appears here';
    if (grid.children.length !== CELLS()) grid.innerHTML = '<button></button>'.repeat(CELLS());
    [...grid.children].forEach((b, i) => {
      b.disabled = !edit || i === MID(); b.className = edit ? (i === picked ? 'picked' : '') + (flags.includes(base(f) + i) ? ' doubt' : '') : ''; if (edit) b.style.setProperty('--c', PAINT[s.read[f][i]]);
      b.setAttribute('aria-label', edit ? `Square ${i + 1}: ${NAME[s.read[f][i]] || 'empty'}` : `Square ${i + 1}`);
    });
    if (edit) { showBox({ x: 0, y: 0, size: 480, angle: 0 }); if (pics[f]) ctx.drawImage(pics[f], 0, 0); }
    $('palette').hidden = !edit; $('palette').innerHTML = Cube.FACES.split('').map(c => `<button ${picked < 0 ? 'disabled' : ''} aria-label="${NAME[c]}" title="${NAME[c]}" data-f="${c}" style="--c:${PAINT[c]}"></button>`).join('');
    // The small map of all six sides: tap one to open it.
    const spot = { U: '1/2', L: '2/1', F: '2/2', R: '2/3', B: '2/4', D: '3/2' };
    const tiles = s.phase === 'choose' ? [...Fit.question(s.left).looks.keys()].map(t => [...t]) : null; $('net').className = tiles ? 'loose' : '';
    if (tiles) { $('net').innerHTML = tiles.map((t, k) => `<button class="face" data-k="${k}" aria-label="Choice ${k + 1}">${t.map(l => `<i style="--c:${PAINT[l]}"></i>`).join('')}</button>`).join(''); return; }
    $('net').innerHTML = Cube.FACES.split('').map(x => `<button class="face ${x === f && s.phase !== 'start' ? 'want' : ''} ${flags.some(i => Math.floor(i / CELLS()) === Cube.FACES.indexOf(x)) && !s.confirm ? 'doubt' : ''}" data-f="${x}" ${s.read[x] && !s.confirm ? '' : 'disabled'} aria-label="Open the ${NAME[x]} side" style="grid-area:${spot[x]}">${Array.from({ length: CELLS() }, (_, i) => `<i style="--c:${PAINT[s.read[x]?.[i] || (i === MID() ? x : '?')]}"></i>`).join('')}</button>`).join('');
  }
  // The checklist during a scan: six boxes that never leave the screen, ticked and with the picture once a side is taken.
  function drawSlots() {
    const s = S.scan, t = tags(), n = S.size;
    $('slots').replaceChildren(...ORDER.map(f => {
      const k = t.indexOf(f), b = document.createElement(k < 0 ? 'span' : 'button'), c = document.createElement('canvas'), g = c.getContext('2d'), tick = document.createElement('i'); c.width = c.height = 150;
      if (k < 0) { g.fillStyle = PAINT[f]; g.fillRect(36, 36, 50, 50); g.strokeRect(36.5, 36.5, 49, 49); }
      else if (loosePics[k]) g.drawImage(loosePics[k], 0, 0, 150, 150);
      else { g.fillStyle = '#000'; g.fillRect(0, 0, 150, 150); plainRead(s.loose[k]).forEach((l, i) => { const w = 150 / n; g.fillStyle = PAINT[i === MID() ? f : l]; g.fillRect(i % n * w + 1.5, Math.floor(i / n) * w + 1.5, w - 3, w - 3); }); }
      tick.textContent = k < 0 ? '' : '✓'; b.className = (k < 0 ? '' : 'done') + (s.double?.slice(0, 2).includes(k) ? ' doubt' : ''); b.dataset.f = f;
      if (k < 0) { b.setAttribute('role', 'img'); b.setAttribute('aria-label', `${cap(NAME[f])} side, not scanned yet`); } else { b.dataset.k = k; b.title = b.ariaLabel = `${cap(NAME[f])} side scanned. Take it again`; b.onclick = () => dropLoose(k); }
      b.append(c, tick); return b;
    })); markAgain();
  }
  // One of the six at the end of a camera scan: the picture with the reading on it, or just the reading after a reload.
  function sideCard(f) {
    const s = S.scan, b = document.createElement('button'), c = document.createElement('canvas'), g = c.getContext('2d'), n = S.size, w = 480 / n, ask = (s.unsure?.[f] || []).filter(i => !s.fixed[base(f) + i]); c.width = c.height = 480;
    if (pics[f]) g.drawImage(pics[f], 0, 0); else { g.fillStyle = '#000'; g.fillRect(0, 0, 480, 480); }
    [...s.read[f]].forEach((l, i) => {
      const d = w * (pics[f] ? 0.42 : 0.94), x = (i % n + 0.5) * w - d / 2, y = (Math.floor(i / n) + 0.5) * w - d / 2, box = (m, col) => { g.fillStyle = col; g.fillRect(x - m, y - m, d + 2 * m, d + 2 * m); };
      if (ask.includes(i)) box(pics[f] ? 14 : 0, '#000'), box(pics[f] ? 8 : -6, '#fff'); else if (pics[f]) box(6, '#000'), box(4, '#fff');
      box(pics[f] || !ask.includes(i) ? 0 : -14, PAINT[l]);
    });
    const t = document.createElement('span'); t.textContent = cap(NAME[f]) + (ask.length ? `, ${ask.length} to check` : ''); b.dataset.f = f; b.setAttribute('aria-label', `Open the ${NAME[f]} side${ask.length ? `, ${ask.length} to check` : ''}`); b.append(c, t);
    b.onclick = () => { s.phase = 'edit'; s.view = f; s.doubt = []; picked = -1; drawScan(); }; return b;
  }
  function again(f) { const s = S.scan; s.redo = f; s.confirm = false; s.doubt = []; s.undo = null; picked = -1; if (s.how === 'photo') { s.phase = 'photo'; drawScan(); } else openCamera(); }
  $('snap').onclick = () => { if (S.scan?.phase !== 'live' || !$('video').videoWidth) return; take(); };
  $('gridlines').onclick = e => { const i = [...$('gridlines').children].indexOf(e.target); if (S.scan?.phase !== 'edit' || i < 0 || i === MID()) return; picked = i; drawScan(); $('gridlines').children[i].focus({ preventScroll: true }); };
  $('palette').onclick = e => { const f = e.target.dataset.f; if (f) setSquare(f); };
  $('net').addEventListener('click', e => {
    const k = e.target.closest('[data-k]')?.dataset.k, s = S.scan; if (k === undefined || !s) return; e.stopImmediatePropagation();
    s.left = [...Fit.question(s.left).looks.values()][+k]; if (s.left.length === 1) settle(s.left[0]); else { save(); drawScan(); }
  });
  $('net').onclick = e => { const f = e.target.closest('.face')?.dataset.f, s = S.scan; if (!f || !s.read[f]) return; if (s.phase === 'live' || s.phase === 'white') closeCamera(); s.phase = 'edit'; s.view = f; s.doubt = s.unsure?.[f] || []; picked = s.read[f].indexOf('?'); drawScan(); };
  $('file').onchange = e => {
    const file = e.target.files[0]; if (!file) return; const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); photo = { img, x: 0, y: 0 }; $('zoom').value = 1; drawPhoto(true); };
    img.onerror = () => { URL.revokeObjectURL(url); $('frameMsg').textContent = 'That file could not be opened as a picture. Try a JPG or PNG.'; };
    img.src = url;
  };
  // Find the cube in a photo. If that fails, the grid stays put and the photo can be dragged under it.
  function drawPhoto(fresh) {
    if (!photo) return; paintSource(photo.img, photo.img.naturalWidth, photo.img.naturalHeight, +$('zoom').value, photo.x, photo.y);
    const still = { x: 57.6, y: 57.6, size: 364.8, angle: 0, score: 0 }; box = fresh ? Scan.locate(ctx.getImageData(0, 0, 480, 480), S.size) : still;
    if (box.score > SURE) return capture();
    box = still; if (fresh) drawScan(); showBox(box); chips(reader.readSide(wanted(), Scan.sample(ctx.getImageData(0, 0, 480, 480), box, S.size).colours).map(r => r.letter));
  }
  $('zoom').oninput = () => drawPhoto();
  let drag = null;
  $('frame').onpointerdown = e => { if (photo) { drag = [e.clientX - photo.x * $('frame').clientWidth / 480, e.clientY - photo.y * $('frame').clientWidth / 480]; $('frame').setPointerCapture(e.pointerId); } };
  $('frame').onpointermove = e => { if (drag && photo) { const k = 480 / $('frame').clientWidth; photo.x = (e.clientX - drag[0]) * k; photo.y = (e.clientY - drag[1]) * k; drawPhoto(); } };
  $('frame').onpointerup = $('frame').onpointercancel = () => { drag = null; };

  // With a practice cube there is nothing to hold up, so fake a wrong turn a few moves back.
  function practiceSlip() {
    const p = S.plans[S.mode], ms = movesOf(p); if (p.at < 1) p.at = Math.min(6, ms.length);
    const j = Math.max(0, p.at - 1 - Math.floor(Math.random() * 3)), m = ms[j], wrong = 'xy'.includes(m[0]) ? [] : [m.endsWith('2') ? m.slice(0, -1) : Cube.inverse(m)];
    useScan(S.mode, Cube.toHome(Cube.applyAll(p.start, ms.slice(0, j).concat(wrong, ms.slice(j + 1, p.at)))).state);
  }

  // ---------- screens
  let homeView = null, homeRun = 0, opening = Promise.resolve();
  const go = name => { if (location.hash === '#' + name) route(); else location.hash = name; };
  function no3D(el) { el.innerHTML = '<p style="padding:20px;font-weight:500">The 3D cube needs WebGL, which is turned off in this browser. The written moves still work.</p>'; return { set() {}, move: () => Promise.resolve(), resetView() {}, hands() {}, lookBehind() {}, relight() {}, destroy() {} }; }
  const make = el => { try { return View3D.create(el); } catch { return no3D(el); } };
  async function homeLoop() {
    const mine = ++homeRun, calmly = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms));
    const mix = Cube.scramble(14, Math.random, S.size), st = Cube.applyAll(Cube.solvedOf(S.size), mix); homeView.set(st); if (calmly) return;
    while (mine === homeRun) { await wait(900); for (const m of Cube.invertAll(mix)) { if (mine !== homeRun) return; await homeView.move(m, 750); await wait(260); } await wait(2200); if (mine !== homeRun) return; homeView.set(st); }
  }
  function route() {
    let to = location.hash.slice(1); if (!['learn', 'solve', 'scan'].includes(to)) to = 'home';
    stop(); if (to !== 'scan') { closeCamera(); photo = null; }
    if (to !== 'home') { homeRun++; if (homeView) { homeView.destroy(); homeView = null; } }
    const playMode = to === 'learn' || to === 'solve';
    if (playMode) { S.mode = to; if (!S.cube) { to = 'scan'; if (!S.scan) newScan('new'); history.replaceState(null, '', '#scan'); } }
    for (const a of document.querySelectorAll('nav a')) (playMode || to === 'scan') && a.dataset.tab === S.mode ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    $('home').hidden = to !== 'home'; $('scan').hidden = to !== 'scan'; $('play').hidden = !(playMode && to !== 'scan'); window.scrollTo(0, 0);
    if (to === 'home') {
      for (const b of $('sizes').children) b.setAttribute('aria-pressed', +b.dataset.n === S.size);
      $('about').textContent = S.size === 5 ? 'Just the moves, about 190' : 'Just the moves, about 20';
      if (homeView && homeView.size !== S.size) { homeRun++; homeView.destroy(); homeView = null; }
      if (!homeView) { homeView = make($('homeCube')); homeView.size = S.size; homeLoop(); }
    } else if (to === 'scan') { if (!S.scan) newScan('new'); if (['live', 'white'].includes(S.scan.phase) && !stream) S.scan.phase = 'start'; if (S.scan.phase === 'start') wakeScan(); startWorker(); drawScan(); }
    else opening = openPlay(S.mode);
    save();
  }
  async function openPlay(mode) {
    if (view) view.destroy(); $('cube').innerHTML = ''; view = make($('cube')); view.hands(S.hands);
    if (S.lastPlayed && S.lastPlayed !== mode) $('report').hidden = true;
    plan = null; $('moves').innerHTML = ''; $('lesson').innerHTML = `<h2>Working out the moves</h2><p class="about">${S.size === 5 ? 'A 5x5 takes a few seconds.' : 'This takes a second or two.'}</p>`; $('nowMove').textContent = $('nowText').textContent = $('count').textContent = '';
    view.set(S.plans[mode] ? stateAt(S.plans[mode]) : S.cube);
    try { const p = await ensurePlan(mode); if (S.mode !== mode || Cube.size(p.start) !== S.size || $('play').hidden) return; S.lastPlayed = mode; openPlan(p); save(); }
    catch (e) { $('lesson').innerHTML = `<h2>No moves yet</h2><p class="about">${esc(e.message)}</p>`; }
  }

  // Light or dark: the viewer's own choice, else the page around us, else the device.
  const night = matchMedia('(prefers-color-scheme: dark)'), html = document.documentElement;
  function applyLook() {
    const look = S.look || html.dataset.theme || (night.matches ? 'dark' : 'light');
    html.dataset.look = look; $('look').textContent = look === 'dark' ? 'Light' : 'Dark'; $('look').setAttribute('aria-label', `Switch to ${look === 'dark' ? 'light' : 'dark'} mode`);
    view?.relight(); homeView?.relight();
  }
  function setHands(on) { S.hands = on; $('hands').textContent = on ? 'Hide hands' : 'Show hands'; $('hands').setAttribute('aria-pressed', on); $('board').classList.toggle('gripped', on); view?.hands(on); if (plan) update(); }
  $('hands').onclick = () => { setHands(!S.hands); save(); };
  $('look').onclick = () => { S.look = html.dataset.look === 'dark' ? 'light' : 'dark'; applyLook(); save(); };
  night.addEventListener('change', applyLook); new MutationObserver(applyLook).observe(html, { attributes: true, attributeFilter: ['data-theme'] });

  $('sizes').onclick = e => { const n = +e.target.dataset.n; if (n) setSize(n); };
  $('goLearn').onclick = () => go('learn'); $('goSolve').onclick = () => go('solve');
  $('newScan').onclick = e => { e.preventDefault(); closeCamera(); newScan('new'); go('scan'); };
  $('lost').onclick = () => { stop(); if (!plan) return; newScan('check'); go('scan'); };
  $('first').onclick = () => { stop(); goTo(0, false); }; $('last').onclick = () => { stop(); goTo(moves.length, false); };
  $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('auto').onclick = togglePlay;
  $('moves').onclick = e => { const i = e.target.dataset.i; if (i !== undefined) { stop(); goTo(+i, false); } };
  $('flip').onclick = () => view.lookBehind(); $('reset').onclick = () => view.resetView();
  setHands(S.hands); $('speed').value = S.speed; $('speed').oninput = e => { S.speed = +e.target.value; save(); }; $('speed').onpointerup = e => e.target.blur();
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input')) return;
    if (!$('play').hidden && plan) {
      if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowUp' || e.key === 'Home') { stop(); goTo(0, false); } else if (e.key === 'ArrowDown' || e.key === 'End') { stop(); goTo(moves.length, false); }
      else if (e.key === ' ' && !e.target.closest('button')) togglePlay(); else return;
      e.preventDefault();
    } else if (!$('scan').hidden && (e.key === ' ' || e.key === 'Enter') && e.target === document.body) { if (S.scan?.phase === 'live') take(); else if (S.scan?.phase === 'white') readPaper(); else if (S.scan?.confirm) sideOk(); else return; e.preventDefault(); }
  });
  // After a mouse or touch click, let go of the button so space means play, not "press that again".
  $('play').addEventListener('click', e => { if (e.detail) e.target.closest('button')?.blur(); });
  addEventListener('hashchange', route); addEventListener('pagehide', closeCamera);
  $('auto').innerHTML = ICON.play; route(); applyLook();
}
