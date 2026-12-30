/* The 3D cube. The state string is the truth: every move animates one layer, then the
   stickers are recoloured from the new state and the layer snaps back. */
(function (root) {
  'use strict';
  const PAINT = { U: '#ffd500', R: '#ff6a00', F: '#00a651', D: '#ffffff', L: '#d3122a', B: '#1450d2', '?': '#6b6f78' };
  const BODY = '#121212', GLOW = '#a6a6a6';
  const START = { az: 0.62, el: 0.5 }, HELD = { az: 0.34, el: 0.62 }; // HELD: with hands, seen more from above and in front

  function rounded(size, r) {
    const s = new THREE.Shape(), h = size / 2;
    s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r);
    s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h); s.lineTo(-h + r, h);
    s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
    return s;
  }

  // Soft studio light for the plastic to reflect: a few bright panels in a dark room.
  function studio(gl) {
    const room = new THREE.Scene(), panel = (w, h, x, y, z, v) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    room.background = new THREE.Color(0.16, 0.16, 0.17);
    panel(7, 4, 0, 8, 2, 5); panel(2, 8, -8, 2, 4, 3); panel(3, 7, 8, 1, -3, 2.4); panel(9, 1, 0, -2, 9, 0.9);
    const maker = new THREE.PMREMGenerator(gl), map = maker.fromScene(room, 0.03).texture; maker.dispose(); return map;
  }
  const dark = () => document.documentElement.dataset.look === 'dark';

  function create(holder) {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    gl.outputEncoding = THREE.sRGBEncoding;
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    holder.appendChild(gl.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc8c8d0, 0.62));
    const sun = new THREE.DirectionalLight(0xffffff, 0.34); scene.add(sun); scene.environment = studio(gl);
    const cube = new THREE.Group(); scene.add(cube);
    const pivot = new THREE.Group(); 

    const bevel = 0.07, inner = 0.98 - bevel * 2;
    const bodyGeo = new THREE.ExtrudeGeometry(rounded(inner, 0.04), { depth: inner, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4 });
    bodyGeo.center();
    const stickerGeo = new THREE.ExtrudeGeometry(rounded(0.82, 0.13), { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
    let cubies = [], stickers = [], rig = null, h = 1, unit = 1;
    // A contact shadow, so the cube has weight on a light page.
    const pad = document.createElement('canvas'); pad.width = pad.height = 128;
    const pc = pad.getContext('2d'), fade = pc.createRadialGradient(64, 64, 6, 64, 64, 64); fade.addColorStop(0, 'rgba(0,0,0,.5)'); fade.addColorStop(0.45, 'rgba(0,0,0,.2)'); fade.addColorStop(1, 'rgba(0,0,0,0)'); pc.fillStyle = fade; pc.fillRect(0, 0, 128, 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 4.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pad), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.62; shadow.visible = !dark(); scene.add(shadow);
    const Z = new THREE.Vector3(0, 0, 1);
    // Build the pieces for a 3x3 or a 5x5, scaled so both fill the same space.
    function assemble(size) {
      if (rig) { rig.traverse(o => { if (o.material) o.material.dispose(); }); cube.remove(rig); }
      const g3 = Cube.geometry(size); h = (size - 1) / 2; unit = 3 / size; cubies = []; stickers = [];
      rig = new THREE.Group(); rig.scale.setScalar(unit); rig.add(pivot); cube.add(rig); rig.userData.size = size;
      const at = new Map();
      for (let x = -h; x <= h; x++) for (let y = -h; y <= h; y++) for (let z = -h; z <= h; z++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < h) continue;
        const g = new THREE.Group(), body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: BODY, roughness: 0.42, envMapIntensity: 0.7 }));
        g.add(body); g.userData = { pos: [x, y, z], body, ids: [] }; g.position.set(x, y, z); rig.add(g); cubies.push(g); at.set([x, y, z].join(), g);
      }
      g3.stickers.forEach((s, i) => {
        const g = at.get(s.pos.join()), n = new THREE.Vector3(...s.n);
        const m = new THREE.Mesh(stickerGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.22, envMapIntensity: 0.32 }));
        m.position.copy(n).multiplyScalar(0.485); m.quaternion.setFromUnitVectors(Z, n);
        g.add(m); g.userData.ids.push(i); stickers.push(m);
      });
    }

    let hands = null; // drawn only when asked for
    const home = () => ({ ...(hands ? HELD : START) }), grip = wait => { if (hands) hands.ready(hint, Cube.size(state), still.matches ? 0 : wait); };
    let state = Cube.SOLVED, focus = [], hint = null, arrow = null, job = null, view = { ...START }, grab = null, spin = 0, frame = 0, dead = false;
    function paint() {
      if (!rig || rig.userData.size !== Cube.size(state)) assemble(Cube.size(state));
      stickers.forEach((m, i) => m.material.color.set(PAINT[state[i]] || PAINT['?']).convertSRGBToLinear());
      for (const c of cubies) {
        const k = c.userData.ids.map(i => state[i]).sort().join('');
        c.userData.body.material.color.set(focus.includes(k) ? GLOW : BODY).convertSRGBToLinear();
      }
    }
    const amount = m => Cube.info(m).q, normal = m => new THREE.Vector3(...Cube.NORMAL[Cube.info(m).face]);
    const inLayer = m => { const { layers } = Cube.info(m), n = normal(m); return c => !layers || layers.includes(h - n.dot(new THREE.Vector3(...c.userData.pos))); };

    // A curved arrow for the move that comes next, on the part nearest the viewer. Two layers get two arrows.
    function drawArrow() {
      if (arrow) { scene.remove(arrow); arrow.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); arrow = null; }
      if (!hint) return;
      const { layers, q } = Cube.info(hint), n = normal(hint), dir = q < 0 ? 1 : -1, half = Math.abs(q) === 2, night = dark();
      // One outer side is drawn on that side when you can see it, anything else around the outside of its layers.
      const outer = layers && layers.length === 1 && layers[0] === 0, facing = outer && cam.position.dot(n) > 2;
      const R = !layers ? 2.5 : facing ? 1.05 : 2.28, sweep = facing ? (half ? 4.4 : 2.3) : (half ? 2.3 : 1.25), thin = layers && !outer ? 0.72 : 1;
      const look = cam.position.clone().addScaledVector(n, -cam.position.dot(n)).normalize(), side = new THREE.Vector3().crossVectors(n, look), nudge = 0.13 / R;
      const mat = (c, back) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), side: back ? THREE.BackSide : THREE.FrontSide });
      arrow = new THREE.Group();
      for (const off of !layers ? [0] : facing ? [1.68] : layers.map(d => outer ? 1.05 : (h - d) * unit)) {
        const at = a => look.clone().multiplyScalar(Math.cos(a) * R).addScaledVector(side, Math.sin(a) * R).addScaledVector(n, off);
        const pts = []; for (let i = 0; i <= 40; i++) pts.push(at(dir * sweep * (i / 40 - 0.5)));
        const path = new THREE.CatmullRomCurve3(pts);
        // Second pass is a slightly larger shell in the opposite tone, so the arrow reads over any colour.
        for (const [m, g] of [[mat(night ? '#ffffff' : '#000000'), 0], [mat(night ? '#000000' : '#ffffff', true), 0.045]]) {
          arrow.add(new THREE.Mesh(new THREE.TubeGeometry(path, 60, 0.07 * thin + g, 12), m));
          for (const k of half ? [0.5, 0.5 - 0.42 / R / sweep] : [0.5]) {
            const a = dir * sweep * k, cone = new THREE.Mesh(new THREE.ConeGeometry(0.22 * thin + g * 1.5, 0.46 * thin + g * 3, 28), m);
            cone.position.copy(at(a + dir * nudge)); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at(a + dir * nudge * 1.6).sub(at(a + dir * nudge * 0.4)).normalize());
            arrow.add(cone);
          }
        }
      }
      scene.add(arrow);
    }
    function place() {
      const w = holder.clientWidth || 1, h = holder.clientHeight || 1, d = (hands ? (h < 280 ? 12.2 : 14.2) : 11.6) * Math.max(1, 0.98 * h / w);
      cam.aspect = w / h; cam.updateProjectionMatrix();
      cam.position.set(Math.sin(view.az) * Math.cos(view.el) * d, Math.sin(view.el) * d, Math.cos(view.az) * Math.cos(view.el) * d);
      cam.lookAt(0, 0, 0); sun.position.copy(cam.position).add(new THREE.Vector3(-3, 6, 2));
    }
    function render(now) {
      frame = 0; if (dead) return;
      if (job) {
        const t = Math.min(1, (now - job.t0) / job.ms), k = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
        pivot.setRotationFromAxisAngle(job.n, -job.q * Math.PI / 2 * k); if (hands) hands.during(job.m, Cube.size(state), k);
        if (t >= 1) finish();
      }
      const moving = !job && hands && hands.step(now);
      // Let go mid-drag and the cube keeps turning for a moment.
      if (!grab && Math.abs(spin) > 0.0004) { view.az += spin; spin *= 0.94; place(); drawArrow(); } else if (!grab) spin = 0;
      gl.render(scene, cam);
      if (job || moving || (spin && !grab)) ask();
    }
    const ask = () => { if (!frame && !dead) frame = requestAnimationFrame(render); };
    function finish() {
      if (!job) return; const j = job; job = null;
      for (const c of j.layer) rig.add(c);
      pivot.rotation.set(0, 0, 0); state = j.to; focus = j.focus; hint = j.hint; paint(); drawArrow(); grip(Math.min(260, j.ms * 0.5)); ask(); j.done();
    }
    const resize = () => { gl.setSize(holder.clientWidth || 1, holder.clientHeight || 1); place(); drawArrow(); ask(); };
    const watcher = new ResizeObserver(resize); watcher.observe(holder);

    const el = gl.domElement; el.style.touchAction = 'none'; el.style.display = 'block';
    el.addEventListener('pointerdown', e => { grab = { x: e.clientX, y: e.clientY, ...view }; spin = 0; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { if (!grab) return; const was = view.az; view = { az: grab.az - (e.clientX - grab.x) * 0.009, el: Math.max(-1.35, Math.min(1.35, grab.el + (e.clientY - grab.y) * 0.009)) }; spin = still.matches ? 0 : Math.max(-0.12, Math.min(0.12, view.az - was)); place(); drawArrow(); ask(); });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { grab = null; ask(); });
    paint(); resize();

    return {
      set(s, o = {}) { finish(); state = s; focus = o.focus || []; hint = o.hint || null; paint(); drawArrow(); grip(o.still ? 0 : 200); ask(); },
      move(m, ms, o = {}) {
        finish();
        const to = Cube.apply(state, m);
        if (still.matches || ms < 20) { this.set(to, o); return Promise.resolve(); }
        const n = normal(m), layer = cubies.filter(inLayer(m));
        for (const c of layer) pivot.add(c);
        hint = null; drawArrow();
        return new Promise(done => { job = { m, n, q: amount(m), layer, to, ms: ms * (Math.abs(amount(m)) === 2 ? 1.45 : 1), t0: performance.now(), focus: o.focus || [], hint: o.hint || null, done }; ask(); });
      },
      finish, relight() { shadow.visible = !dark(); hands?.light(dark()); drawArrow(); ask(); }, resetView() { spin = 0; view = home(); place(); drawArrow(); ask(); },
      hands(on) { if (!!hands === on) return; if (on) { hands = Hands.create(scene); hands.light(dark()); grip(0); } else { hands.destroy(); hands = null; } this.resetView(); },
      lookBehind() { view = { az: view.az + Math.PI, el: view.el }; place(); drawArrow(); ask(); },
      get state() { return state; },
      destroy() { dead = true; cancelAnimationFrame(frame); watcher.disconnect(); gl.dispose(); gl.forceContextLoss(); el.remove(); }
    };
  }
  root.View3D = { create, PAINT };
})(self);
