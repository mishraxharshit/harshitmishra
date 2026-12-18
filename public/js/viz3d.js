// Interactive 3D diagrams for the course. A fenced block  ```viz3d  then a scene name  becomes a scene.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { relPath, permString, octal, bitsFromOctal } from './viz-core.js';

const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const SCENES = {};

/* ---------- text labels ---------- */
function label(text, { size = .5, color = '#fff', bg = 'rgba(20,16,32,.8)' } = {}) {
  const f = 44, c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = `600 ${f}px "DM Mono",monospace`; c.width = Math.ceil(x.measureText(text).width) + 36; c.height = f + 26;
  x.font = `600 ${f}px "DM Mono",monospace`;
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, c.width, c.height, 18); x.fill(); }
  x.fillStyle = color; x.textBaseline = 'middle'; x.fillText(text, 18, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(size * c.width / c.height, size, 1); s.renderOrder = 10; return s;
}

/* ---------- geometry and materials ---------- */
// A box with rounded edges: a rounded rectangle extruded with a bevel.
function rgeo(w, h, d, r = .08) {
  const b = Math.max(.002, Math.min(r, h / 2 - .001, w / 2 - .001, d / 2 - .001)), iw = w - 2 * b, id = d - 2 * b, cr = Math.max(.002, Math.min(iw, id) * .25), x = -iw / 2, y = -id / 2, s = new THREE.Shape();
  s.moveTo(x + cr, y); s.lineTo(x + iw - cr, y); s.quadraticCurveTo(x + iw, y, x + iw, y + cr); s.lineTo(x + iw, y + id - cr); s.quadraticCurveTo(x + iw, y + id, x + iw - cr, y + id);
  s.lineTo(x + cr, y + id); s.quadraticCurveTo(x, y + id, x, y + id - cr); s.lineTo(x, y + cr); s.quadraticCurveTo(x, y, x + cr, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.002, h - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.center(); return g;
}
const M = {
  plastic: c => new THREE.MeshStandardMaterial({ color: c, roughness: .42, metalness: .08 }),
  matte: c => new THREE.MeshStandardMaterial({ color: c, roughness: .85, metalness: 0 }),
  metal: c => new THREE.MeshStandardMaterial({ color: c, roughness: .3, metalness: 1 }),
  glow: c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8, roughness: .3 }),
};
const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };
const rbox = (w, h, d, r, mat) => mesh(rgeo(w, h, d, r), mat);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const decal = (w, d, tex) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .5, metalness: .15 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m; };
const line = (a, b, color) => new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color }));
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// A soft room used only for reflections, so metal and plastic look real.
function makeEnv(renderer) {
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.BoxGeometry(34, 16, 34), new THREE.MeshBasicMaterial({ color: 0x6f7487, side: THREE.BackSide })));
  const lamp = (x, y, z, w, h, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  lamp(0, 7.5, 0, 14, 14, 4); lamp(-14, 5, 7, 6, 9, 6); lamp(14, 3, -5, 6, 7, 5); lamp(0, 4, 15, 12, 6, 2.5);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, .04).texture; pm.dispose(); return t;
}

export function mount(pre) {
  const name = (pre.dataset.viz || '').trim(), make = SCENES[name];
  const box = document.createElement('div'); box.className = 'viz3d';
  box.innerHTML = '<div class="v3-stage"></div><div class="v3-side"><p class="v3-title mono"></p><p class="v3-text"></p><div class="v3-ctl"></div></div><p class="v3-hint mono dim">Drag to rotate. Click the parts.</p>';
  pre.replaceWith(box); if (!make) { box.textContent = 'Unknown diagram: ' + name; return; }
  const stage = box.querySelector('.v3-stage'), title = box.querySelector('.v3-title'), text = box.querySelector('.v3-text'), ctl = box.querySelector('.v3-ctl');
  const P = { ink: css('--ink') || '#2b2234', hot: css('--hot') || '#e5507a', dim: css('--dim') || '#7d7185' };
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!window.__viz_test });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; stage.append(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 200), root = new THREE.Group();
  scene.environment = makeEnv(renderer); scene.add(root, new THREE.HemisphereLight(0xffffff, 0x8a8aa0, .55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(7, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 }); sun.shadow.bias = -.0004; sun.shadow.radius = 4; scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.ShadowMaterial({ opacity: .28 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const view = { ry: .6, rx: .38, d: 14, ty: 0, auto: !reduce }, pick = [], seqs = [], ticks = [];
  const btn = (t, fn) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = t; b.onclick = fn; ctl.append(b); return b; };
  btn('Zoom in', () => view.d = Math.max(5, view.d - 2)); btn('Zoom out', () => view.d = Math.min(34, view.d + 2));
  const A = { THREE, root, P, pick, view, label, line, M, rbox, decal, canvasTex, mesh, button: btn,
    cube: (w, h, d, c) => rbox(w, h, d, Math.min(.14, Math.min(w, h, d) * .22), M.plastic(c)),
    floorY(y) { floor.position.y = y; },
    pickGroup(g, fn) { g.traverse(o => { if (o.isMesh) { o.userData.onPick = fn; pick.push(o); } }); },
    show(t, h) { title.textContent = t; text.innerHTML = h; },
    play(obj, steps, done) { obj.visible = true; seqs.push({ obj, steps, i: -1, t0: 0, from: obj.position.clone(), done }); },
    onTick(f) { ticks.push(f); } };
  make(A);

  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), el = renderer.domElement; let drag = null;
  const hit = e => { const r = el.getBoundingClientRect(); v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(v2, cam); return ray.intersectObjects(pick, false)[0]; };
  el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; view.auto = false; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!drag) { el.style.cursor = hit(e) ? 'pointer' : 'grab'; return; } const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; view.ry -= dx * .008; view.rx = Math.max(-.1, Math.min(1.3, view.rx + dy * .006)); });
  el.addEventListener('pointerup', e => { if (drag && drag.moved < 5) { const h = hit(e); if (h && h.object.userData.onPick) h.object.userData.onPick(h.object); } drag = null; });
  const size = () => { const w = stage.clientWidth || 600, h = Math.round(Math.min(480, Math.max(320, w * .64))); renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(size).observe(stage); size();
  let vis = true; new IntersectionObserver(es => vis = es[0].isIntersecting).observe(box);
  const frame = now => {
    for (let k = seqs.length - 1; k >= 0; k--) { const s = seqs[k];
      if (s.i < 0) { s.i = 0; s.t0 = now; s.from = s.obj.position.clone(); A.show(s.steps[0].title, s.steps[0].text); }
      const st = s.steps[s.i], p = Math.min(1, (now - s.t0) / (st.dur * 1000)); s.obj.position.lerpVectors(s.from, new THREE.Vector3(...st.pos), ease(p));
      if (p >= 1) { s.i++; if (s.i >= s.steps.length) { seqs.splice(k, 1); s.obj.visible = false; if (s.done) s.done(); } else { s.t0 = now; s.from = s.obj.position.clone(); A.show(s.steps[s.i].title, s.steps[s.i].text); } } }
    ticks.forEach(f => f(now / 1000)); if (view.auto) view.ry += .0035;
    cam.position.set(view.d * Math.sin(view.ry) * Math.cos(view.rx), view.ty + view.d * Math.sin(view.rx), view.d * Math.cos(view.ry) * Math.cos(view.rx)); cam.lookAt(0, view.ty, 0);
    renderer.render(scene, cam);
  };
  const loop = now => { requestAnimationFrame(loop); if (vis) frame(now); };
  requestAnimationFrame(loop); box.__frame = frame;
}

/* ---------- 1. the computer ---------- */
SCENES.computer = A => {
  const { root, view, THREE: T, M, rbox, decal, canvasTex } = A; view.d = 15.5; view.ty = .3; view.rx = .62; view.ry = .5; const at = {};
  const mono = '600 ' + 44 + 'px "DM Mono",monospace';
  // main board with copper traces and silkscreen
  const pcb = rbox(10, .22, 8, .3, M.plastic(0x0a5a30)); pcb.position.y = .11; root.add(pcb);
  const trace = canvasTex(1100, 880, (x, W, H) => {
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; x.lineCap = 'round'; x.lineJoin = 'round';
    for (let i = 0; i < 110; i++) { let px = r() * W, py = r() * H; x.strokeStyle = 'rgba(190,235,165,.34)'; x.fillStyle = 'rgba(210,240,180,.6)'; x.lineWidth = 2 + r() * 2.5; x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 4; k++) { const len = 40 + r() * 170; if (r() < .5) px += (r() < .5 ? -1 : 1) * len; else py += (r() < .5 ? -1 : 1) * len; x.lineTo(px, py); } x.stroke(); x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(215,240,190,.55)'; x.lineWidth = 3; for (let i = 0; i < 14; i++) { const y = H * .52 + i * 9; x.beginPath(); x.moveTo(W * .24, y); x.lineTo(W * .36, y); x.lineTo(W * .39, y + 14); x.lineTo(W * .45, y + 14); x.stroke(); }
    for (let i = 0; i < 8; i++) { const y = H * .2 + i * 9; x.beginPath(); x.moveTo(W * .6, y); x.lineTo(W * .75, y); x.lineTo(W * .78, y - 20); x.lineTo(W * .83, y - 20); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '600 22px "DM Mono",monospace'; x.fillText('CPU0', W * .45, H * .93); x.fillText('DIMM A1  A2', W * .1, H * .93); x.fillText('SATA0', W * .74, H * .1); x.fillText('CHIPSET', W * .62, H * .34);
  }); const tr = decal(10, 8, trace); tr.position.y = .225; root.add(tr);
  const reg = (g, nm, html, x, y, z) => { A.pickGroup(g, () => A.show(nm, html)); const l = A.label(nm, { size: .62 }); l.position.set(x, y, z); root.add(l); };
  // CPU: socket, substrate, metal heat spreader with etched text
  const cpu = new T.Group(); cpu.position.set(0, .22, .5);
  const sock = rbox(3, .14, 3, .08, M.metal(0x777d89)); sock.position.y = .07; const sub = rbox(2.5, .08, 2.5, .04, M.plastic(0x1d5c3b)); sub.position.y = .18;
  const ihs = rbox(1.95, .17, 1.95, .09, M.metal(0xd0d4dc)); ihs.position.y = .31;
  const ctex = canvasTex(512, 512, (x, W, H) => { x.fillStyle = 'rgba(40,44,54,.9)'; x.font = '700 64px "DM Mono",monospace'; x.textAlign = 'center'; x.fillText('TOY-64', W / 2, 190); x.font = '600 40px "DM Mono",monospace'; x.fillText('8 CORES', W / 2, 270); x.fillText('3.4 GHZ', W / 2, 330); x.fillStyle = 'rgba(40,44,54,.8)'; x.beginPath(); x.moveTo(40, 40); x.lineTo(110, 40); x.lineTo(40, 110); x.fill(); });
  const ctop = decal(1.8, 1.8, ctex); ctop.position.y = .4; cpu.add(sock, sub, ihs, ctop); root.add(cpu);
  reg(cpu, 'CPU', 'Runs instructions: add, compare, jump, billions per second. Each <b>core</b> runs one instruction stream. It reads instructions and data from RAM. The metal lid you see is only a heat spreader; the chip is underneath.', 0, 2.5, .5);
  // RAM sticks in slots
  [-3.4, -2.55].forEach(x => { const g = new T.Group(); g.position.set(x, .22, .5);
    const slot = rbox(.36, .3, 4.7, .05, M.matte(0x101014)); slot.position.y = .15; const st = rbox(.1, 1.9, 4.3, .03, M.plastic(0x0e4d2c)); st.position.y = 1.2; g.add(slot, st);
    for (let k = 0; k < 4; k++) { const c = rbox(.05, .55, .72, .02, M.matte(0x15161b)); c.position.set(.078, 1.5, -1.55 + k * 1.03); g.add(c); }
    const sticker = new T.Mesh(new T.PlaneGeometry(1.8, .5), new T.MeshStandardMaterial({ map: canvasTex(512, 140, (c, W, H) => { c.fillStyle = '#e8e8ec'; c.fillRect(0, 0, W, H); c.fillStyle = '#222'; c.font = '700 54px "DM Mono",monospace'; c.fillText('RAM 16GB', 30, 80); c.font = '500 28px "DM Mono",monospace'; c.fillText('DDR5  fast, forgets at power off', 30, 120); }), roughness: .6 })); sticker.rotation.y = Math.PI / 2; sticker.position.set(.056, .62, .0); g.add(sticker);
    root.add(g); A.pickGroup(g, () => A.show('RAM', 'Holds the programs that are running and the data they use. Every byte has an address. Fast, but it <b>forgets everything</b> when the power goes off.')); });
  { const l = A.label('RAM', { size: .62 }); l.position.set(-3, 3.5, .5); root.add(l); at.ram = [-3, 2.3, .5]; }
  // capacitors and a heatsink for detail
  for (let i = 0; i < 4; i++) [[-2.4 + i * .6, -2.5], [2.3, -.9 + i * .6]].forEach(([x, z]) => { const c = new T.Mesh(new T.CylinderGeometry(.17, .17, .34, 24), M.plastic(0x23262e)); c.position.set(x, .39, z); c.castShadow = true; const top = new T.Mesh(new T.CircleGeometry(.15, 24), M.metal(0xb8bcc6)); top.rotation.x = -Math.PI / 2; top.position.set(x, .565, z); root.add(c, top); });
  const hs = new T.Group(); hs.position.set(3.7, .22, 1.2); const base = rbox(1.3, .12, 2.8, .04, M.metal(0x9aa0ac)); base.position.y = .06; hs.add(base); for (let i = 0; i < 11; i++) { const f = rbox(1.2, .8, .07, .02, M.metal(0xaeb4c0)); f.position.set(0, .5, -1.2 + i * .24); hs.add(f); } root.add(hs);
  // storage drive and cable
  const drive = new T.Group(); drive.position.set(7.4, 0, -.4);
  const dbody = rbox(2.8, .6, 4, .09, M.metal(0xbfc4ce)); dbody.position.y = .3; const dtex = canvasTex(560, 800, (x, W, H) => { x.fillStyle = 'rgba(30,34,44,.9)'; x.font = '700 70px "DM Mono",monospace'; x.fillText('DISK', 40, 150); x.font = '500 40px "DM Mono",monospace'; x.fillText('512 GB SSD', 40, 220); x.fillText('keeps files', 40, 280); x.fillText('without power', 40, 330); x.fillRect(40, 400, 300, 6); });
  const dlab = decal(2.4, 3.5, dtex); dlab.position.y = .62; const dcon = rbox(1.3, .16, .4, .03, M.matte(0x0d0d10)); dcon.position.set(-.3, .3, -2.1); drive.add(dbody, dlab, dcon); root.add(drive);
  reg(drive, 'Disk', 'Stores files permanently, even without power. Much slower than RAM: an SSD is roughly a thousand times slower, a spinning disk a hundred thousand times.', 7.4, 1.9, -.4); at.disk = [7.4, 1.3, -.4];
  const sata = rbox(1, .26, .45, .04, M.matte(0x0d0d10)); sata.position.set(4.1, .36, -3.2); root.add(sata);
  const cable = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(7.1, .3, -2.5), new T.Vector3(6, .22, -3.5), new T.Vector3(4.9, .3, -3.4), new T.Vector3(4.4, .36, -3.2)]), 40, .1, 10), M.plastic(0xd1402f)); cable.castShadow = true; root.add(cable);
  // rear I/O panel
  const io = new T.Group(); io.position.set(1.6, .95, -4.1); const plate = rbox(5.2, 1.7, .16, .05, M.metal(0xaab0bb)); io.add(plate);
  [-1.9, -1.0].forEach(x => { const u = rbox(.78, .34, .2, .03, M.matte(0x0c0c0f)); u.position.set(x, .3, .1); const t = rbox(.6, .1, .22, .02, M.plastic(0x2f6fd6)); t.position.set(x, .3, .1); io.add(u, t); });
  { const e = rbox(.9, .75, .22, .03, M.matte(0x0c0c0f)); e.position.set(.2, .25, .1); const g = rbox(.6, .06, .24, .01, M.metal(0xd9b34a)); g.position.set(.2, .1, .1); io.add(e, g); }
  [[1.4, 0x6fc34a], [2.0, 0x4a8fe0], [2.6, 0xe06fa3]].forEach(([x, c]) => { const j = new T.Mesh(new T.CylinderGeometry(.18, .18, .26, 24), M.plastic(c)); j.rotation.x = Math.PI / 2; j.position.set(x, .3, .12); j.castShadow = true; const h = new T.Mesh(new T.CylinderGeometry(.08, .08, .28, 16), M.matte(0x0a0a0c)); h.rotation.x = Math.PI / 2; h.position.set(x, .3, .13); io.add(j, h); });
  root.add(io); reg(io, 'I/O ports', 'USB, network and audio sockets. The CPU talks to every device through a controller like these. Keyboard, screen and network card are all I/O.', 1.6, 2.4, -4.1); at.io = [1.6, 1.0, -3.6];
  A.show('A computer, opened up', 'Click a part to read what it does. Then press <b>Run a program</b>. Drag to look around the board.');
  const pkt = new T.Mesh(new T.SphereGeometry(.28, 24, 24), M.glow(0x66e0ff)); pkt.visible = false; pkt.add(new T.PointLight(0x66e0ff, 6, 5)); root.add(pkt);
  at.cpu = [0, 1.15, .5];
  A.button('Run a program', () => { pkt.position.set(...at.disk); A.play(pkt, [
    { pos: at.disk, dur: 1.4, title: '1. The program sits on the disk', text: 'It is only a file: a list of bytes. Nothing is running yet.' },
    { pos: at.ram, dur: 2.6, title: '2. The OS loads it into RAM', text: 'The operating system copies the program into RAM, because the CPU cannot work from the disk at a useful speed.' },
    { pos: at.cpu, dur: 2.4, title: '3. The CPU executes it', text: 'The CPU fetches one instruction from RAM, decodes it, executes it, then fetches the next. It does this billions of times per second. A loaded, running program is called a <b>process</b>.' },
    { pos: at.io, dur: 2.4, title: '4. It asks for input or output', text: 'The program wants to print something. The CPU sends the data to the screen through an I/O controller.' }]); });
};

/* ---------- 2. the layers ---------- */
SCENES.layers = A => {
  const { root, pick, view } = A; view.ty = 2.4; view.d = 17; view.rx = .35;
  const L = [['Hardware', 0x5b6b7f, 'CPU, RAM, disks, network cards. Only the kernel talks to this directly.'],
    ['Kernel', 0xe5507a, 'Schedules the CPU, manages memory, runs drivers, owns the filesystem, enforces permissions. Runs in privileged mode.'],
    ['Shell and libraries', 0xd9a400, 'The shell (bash) turns your typed line into a program launch. The C library wraps common work into system calls.'],
    ['Your programs', 0x1d6fa4, 'ls, cat, a web browser, your own scripts. They run unprivileged and must ask the kernel for anything important.']];
  L.forEach(([n, c, h], i) => { const m = A.cube(8, .9, 5, c); m.position.set(0, .45 + i * 1.6, 0); A.pickGroup(m, () => A.show(n, h)); root.add(m);
    const l = A.label(n, { size: .6 }); l.position.set(0, .45 + i * 1.6, 2.9); root.add(l); });
  A.show('Four layers', 'Click a layer. Then press the button to follow one request down to the hardware and back.');
  const pkt = new A.THREE.Mesh(new A.THREE.SphereGeometry(.3, 24, 24), A.M.glow(0xffffff)); pkt.visible = false; root.add(pkt);
  A.button('Send a request: cat notes.txt', () => { pkt.position.set(0, 5.7, 0); A.play(pkt, [
    { pos: [0, 5.7, 0], dur: 1.2, title: 'Your program', text: '<code>cat</code> starts and wants the bytes of <code>notes.txt</code>.' },
    { pos: [0, 4.05, 0], dur: 2, title: 'Libraries', text: 'The C library turns the request into a system call: <code>read()</code> on an open file descriptor.' },
    { pos: [0, 2.45, 0], dur: 2, title: 'Kernel', text: 'The kernel checks you may read the file, finds where its data blocks are, and asks the disk driver.' },
    { pos: [0, .85, 0], dur: 2, title: 'Hardware', text: 'The SSD returns the bytes.' },
    { pos: [0, 2.45, 0], dur: 2, title: 'Back in the kernel', text: 'The kernel copies the bytes into the memory of <code>cat</code> and returns from the system call.' },
    { pos: [0, 5.7, 0], dur: 2.4, title: 'Your program again', text: '<code>cat</code> writes the bytes to standard output (descriptor 1), which is your terminal.' }]); });
};

/* ---------- 3. the filesystem tree (folders and files) ---------- */
SCENES.filetree = A => {
  const { root, view, THREE: T, M, rbox } = A; view.ty = .3; view.d = 23; view.rx = .6;
  const TREE = { n: '', d: 'The root of the tree. Every absolute path starts here.', k: [
    { n: 'bin', d: 'Core commands such as ls and cp. On modern systems this is a link to /usr/bin.' },
    { n: 'etc', d: 'System-wide configuration. Almost all plain text files.', k: [{ n: 'ssh', d: 'Settings for the SSH client and server.' }, { n: 'passwd', d: 'The list of user accounts.', file: 1 }] },
    { n: 'home', d: 'One folder per normal user.', k: [{ n: 'alice', d: 'A user home folder. The shortcut ~ means your own.', k: [{ n: 'lab', d: 'The practice folder from this course.' }] }, { n: 'bob', d: 'Another user. Alice normally cannot change files here.' }] },
    { n: 'usr', d: 'Installed programs, libraries and shared data.', k: [{ n: 'bin', d: 'Most commands live here.' }, { n: 'lib', d: 'Libraries the programs use.' }] },
    { n: 'var', d: 'Data that changes while the system runs.', k: [{ n: 'log', d: 'Log files. First place to look when something breaks.' }, { n: 'www', d: 'Web site files, if you run a web server.' }] },
    { n: 'tmp', d: 'Scratch space. Cleaned now and then.' }, { n: 'dev', d: 'Device files. Disks and terminals appear here as files.' }, { n: 'proc', d: 'A live view of processes and the kernel, shown as files.' }] };
  const nodes = [];
  (function place(n, path, x, y, z, ang, depth) { n.path = path || '/'; n.pos = new T.Vector3(x, y, z); nodes.push(n);
    const k = n.k || []; k.forEach((c, i) => { const a = depth === 0 ? (2 * Math.PI * i) / k.length : ang + (i - (k.length - 1) / 2) * .85, r = depth === 0 ? 7 : 2.6;
      c.parent = n; place(c, (path === '' ? '' : path) + '/' + c.n, x + r * Math.cos(a), y - 2.3, z + r * Math.sin(a), a, depth + 1); }); })(TREE, '', 0, 4.4, 0, 0, 0);
  const find = p => nodes.find(n => n.path === p); let cwd = '/home/alice', sel = find('/home/alice');
  nodes.forEach(n => { const g = new T.Group(); g.position.copy(n.pos); const col = n.file ? 0xe9e9e4 : 0xe3b45f; n.base = col;
    if (n.file) { const s = rbox(.95, .08, 1.2, .03, M.matte(col)); g.add(s); n.mats = [s.material]; }
    else { const body = rbox(1.5, .16, 1.05, .05, M.plastic(col)), tab = rbox(.6, .16, .22, .05, M.plastic(col)); tab.position.set(-.45, 0, -.6); g.add(body, tab); n.mats = [body.material, tab.material]; }
    root.add(g); A.pickGroup(g, () => { sel = n; paint(); info(); });
    const l = A.label(n.n || '/', { size: .55 }); l.position.set(n.pos.x, n.pos.y + .85, n.pos.z); root.add(l);
    if (n.parent) { n.edge = A.line(n.parent.pos, n.pos, 0x888888); root.add(n.edge); } });
  const paint = () => { const chain = new Set(); for (let n = sel; n; n = n.parent) chain.add(n);
    nodes.forEach(n => { const c = n.path === cwd ? 0x4fc07a : n === sel ? 0xe5507a : chain.has(n) ? 0xf2a2bb : n.base; n.mats.forEach(m => m.color.setHex(c)); if (n.edge) n.edge.material.color.setHex(chain.has(n) ? 0xe5507a : 0x888888); }); };
  const info = () => A.show(sel.path, `${sel.d}<br><br>Absolute path: <code>${sel.path}</code><br>From your current directory <code>${cwd}</code> (green): <code>${relPath(cwd, sel.path)}</code><br>Try: <code>cd ${sel.path}</code>`);
  A.button('Make selected my current directory', () => { cwd = sel.path; paint(); info(); }); paint(); info();
};

/* ---------- 4. permissions (a panel of switches) ---------- */
SCENES.permissions = A => {
  const { root, view, THREE: T, M, rbox } = A; view.d = 13; view.rx = .85; view.ry = .15; view.ty = 0;
  const bits = Array(9).fill(false), sw = [], rows = ['Owner (u)', 'Group (g)', 'Others (o)'], cols = ['r read', 'w write', 'x run'];
  const plate = rbox(9.6, .3, 7.6, .16, M.metal(0x9097a4)); plate.position.y = .15; root.add(plate);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const i = r * 3 + c, g = new T.Group(); g.position.set((c - 1) * 2.6, .3, (r - 1) * 2.3);
    const base = rbox(1.6, .32, 1.6, .1, M.matte(0x1b1d24)); base.position.y = .16; const pivot = new T.Group(); pivot.position.y = .5;
    const rocker = rbox(1.15, .34, .95, .14, M.plastic(0xf1f1f4)); pivot.add(rocker); const led = new T.Mesh(new T.SphereGeometry(.12, 16, 16), M.glow(0x333333)); led.position.set(0, .22, -.62);
    g.add(base, pivot, led); root.add(g); A.pickGroup(g, () => { bits[i] = !bits[i]; render(); }); sw.push({ pivot, led, rocker, a: 0 }); }
  cols.forEach((t, c) => { const l = A.label(t, { size: .55 }); l.position.set((c - 1) * 2.6, .7, -4.5); root.add(l); });
  rows.forEach((t, r) => { const l = A.label(t, { size: .55 }); l.position.set(-5.7, .7, (r - 1) * 2.3); root.add(l); });
  const can = r => ['read', 'write', 'run'].filter((_, c) => bits[r * 3 + c]).join(', ') || 'do nothing';
  A.onTick(() => sw.forEach((s, i) => { const t = bits[i] ? -.38 : .38; s.a += (t - s.a) * .2; s.pivot.rotation.x = s.a; }));
  function render() { sw.forEach((s, i) => { s.led.material.color.setHex(bits[i] ? 0x4fe08a : 0x4a1c1c); s.led.material.emissive.setHex(bits[i] ? 0x4fe08a : 0x300808); s.rocker.material.color.setHex(bits[i] ? 0xf0809f : 0xf1f1f4); });
    const o = octal(bits); A.show(`${permString(bits)} = ${o}`, `<code>chmod ${o} script.sh</code><br>Owner can ${can(0)}.<br>Group can ${can(1)}.<br>Others can ${can(2)}.<br><br>On a <b>directory</b>: r lists the names, w adds or removes entries, x lets you enter it.`); }
  const set = s => { bitsFromOctal(s).forEach((b, i) => bits[i] = b); render(); };
  ['644', '755', '600', '664', '700'].forEach(s => A.button(s, () => set(s))); set('644');
};

/* ---------- 5. processes ---------- */
SCENES.processes = A => {
  const { root, pick, view, THREE: T } = A; view.ty = .9; view.d = 11.5; view.rx = .3; let nodes, nextPid, sel, ex = 0; const progs = ['ls', 'vim', 'sleep', 'python3'];
  const kids = id => nodes.filter(n => n.par === id), width = id => Math.max(1, kids(id).reduce((s, k) => s + width(k.pid), 0));
  const group = new T.Group(); root.add(group);
  function draw() { group.children.slice().forEach(c => group.remove(c)); pick.length = 0; const pos = {};
    (function lay(id, depth, left) { const w = width(id); pos[id] = new T.Vector3((left + w / 2) * 2.8 - width(1) * 1.4, 3.2 - depth * 2.3, -depth * .8); let l = left; kids(id).forEach(k => { lay(k.pid, depth + 1, l); l += width(k.pid); }); })(1, 0, 0);
    nodes.forEach(n => { const m = A.cube(1.3, .5, 1.1, n.pid === sel ? 0xe5507a : n.pid === 1 ? 0x2a9d5c : 0x1d6fa4); m.position.copy(pos[n.pid]);
      A.pickGroup(m, () => { sel = n.pid; draw(); A.show(`${n.name} (PID ${n.pid})`, `Parent PID: ${n.par || 'none'}. Use the buttons to fork, exec or exit this process.`); }); group.add(m);
      const l = A.label(`${n.name} ${n.pid}`, { size: .55 }); l.position.set(pos[n.pid].x, pos[n.pid].y + .85, pos[n.pid].z); group.add(l); if (n.par) group.add(A.line(pos[n.par], pos[n.pid], 0x888888)); }); }
  const get = id => nodes.find(n => n.pid === id);
  function reset() { nodes = [{ pid: 1, name: 'systemd', par: 0 }, { pid: 812, name: 'sshd', par: 1 }, { pid: 2201, name: 'bash', par: 812 }]; nextPid = 2300; sel = 2201; draw();
    A.show('A process tree', 'Every process has a parent. <b>systemd</b> is PID 1, the first process. Click a process, then press a button.'); }
  A.button('fork()', () => { const p = get(sel), c = { pid: nextPid++, name: p.name, par: sel }; nodes.push(c); draw(); A.show('fork()', `<code>${p.name}</code> (PID ${p.pid}) called fork(). The kernel made a copy: PID ${c.pid}, also running <code>${p.name}</code>, with parent ${p.pid}.`); });
  A.button('exec a program', () => { const p = get(sel), old = p.name; p.name = progs[ex++ % progs.length]; draw(); A.show('exec()', `PID ${p.pid} replaced its program: <code>${old}</code> became <code>${p.name}</code>. The PID did not change. The old program is gone. This is how a shell starts a command: fork, then exec in the child.`); });
  A.button('exit()', () => { if (sel === 1) return A.show('PID 1', 'PID 1 never exits while the system is up.'); const p = get(sel), k = kids(sel); k.forEach(c => c.par = 1); nodes = nodes.filter(n => n.pid !== sel); sel = p.par; draw();
    A.show('exit()', `PID ${p.pid} ended. The kernel told its parent. ${k.length ? `Its ${k.length} child process(es) were <b>adopted by PID 1</b>.` : 'It had no children.'}`); });
  A.button('Reset', reset); reset();
};

/* ---------- 6. pipes ---------- */
SCENES.pipes = A => {
  const { root, view, THREE: T, M } = A; view.d = 18; view.ty = .6; view.rx = .38; view.ry = .2; view.auto = false; const CAP = 8;
  const defs = [['cat access.log', 0x1d6fa4, -7, 'stdin (0): the keyboard or a file. stdout (1): the <b>write end</b> of pipe 1. stderr (2): your terminal. It pushes bytes into the pipe.'],
    ['tr a-z A-Z', 0xd9a400, 0, 'stdin (0): the <b>read end</b> of pipe 1. stdout (1): the write end of pipe 2. stderr (2): your terminal.'],
    ['wc -l', 0x2a9d5c, 7, 'stdin (0): the <b>read end</b> of pipe 2. stdout (1): your terminal. When the pipe is empty and every writer has closed it, a read returns 0: end of file.']];
  let it = 'Pipes', ih = 'Three programs joined by two pipes. A pipe holds only a small buffer (65,536 bytes on Linux). Press <b>Slow reader</b> and watch what happens. Click a program to see where its descriptors point.', status = '', last = '', slow = false; const next = [0, 0, 0], q = [[], []];
  function refresh() { A.show(it, ih + '<br><br><b>Pipe 1:</b> ' + q[0].length + ' of ' + CAP + ' full. <b>Pipe 2:</b> ' + q[1].length + ' of ' + CAP + ' full.<br>' + status); }
  const mats = defs.map(([n, c, x, h]) => { const m = A.cube(2.6, 1.8, 2.2, c); m.position.set(x, .9, 0); root.add(m); A.pickGroup(m, () => { it = n; ih = h; last = ''; }); const l = A.label(n, { size: .6 }); l.position.set(x, 2.7, 0); root.add(l); return m.material; });
  [[-5.7, -1.3], [1.3, 5.7]].forEach(([a, b]) => { const t = new T.Mesh(new T.CylinderGeometry(.55, .55, b - a, 28, 1, true), new T.MeshStandardMaterial({ color: 0x9fd6ff, transparent: true, opacity: .3, roughness: .1, side: T.DoubleSide })); t.rotation.z = Math.PI / 2; t.position.set((a + b) / 2, .9, 0); root.add(t); });
  const base = defs.map(d => d[1]), ball = x => { const s = new T.Mesh(new T.SphereGeometry(.22, 16, 16), M.glow(0xffffff)); s.position.set(x, .9, 0); root.add(s); return s; };
  const target = (k, i) => k === 0 ? -1.75 - i * .5 : 5.25 - i * .5;
  A.onTick(t => {
    const st = [];
    if (t > next[0]) { if (q[0].length < CAP) { q[0].push(ball(-5.9)); next[0] = t + .45; mats[0].color.setHex(base[0]); } else { st.push('<b>cat</b> is asleep: pipe 1 is full, so the kernel stops it until the next program reads.'); mats[0].color.setHex(0xc0392b); } }
    if (t > next[1]) { if (q[0].length && q[1].length < CAP) { q[1].push(q[0].shift()); next[1] = t + .6; mats[1].color.setHex(base[1]); } else if (!q[0].length) { st.push('<b>tr</b> is waiting: pipe 1 is empty.'); mats[1].color.setHex(0x8a8a8a); } else { st.push('<b>tr</b> is asleep: pipe 2 is full.'); mats[1].color.setHex(0xc0392b); } }
    if (t > next[2]) { if (q[1].length) { root.remove(q[1].shift()); next[2] = t + (slow ? 2.4 : .6); mats[2].color.setHex(base[2]); } else { st.push('<b>wc</b> is waiting: pipe 2 is empty.'); mats[2].color.setHex(0x8a8a8a); } }
    q.forEach((a, k) => a.forEach((b, i) => { b.position.x += (target(k, i) - b.position.x) * .18; }));
    const key = st.join('|') + q[0].length + '/' + q[1].length + it; if (key !== last) { last = key; status = st.join('<br>'); refresh(); }
  });
  const b1 = A.button('Slow reader', () => { slow = !slow; b1.textContent = slow ? 'Fast reader' : 'Slow reader'; });
  A.button('Reset', () => { q.forEach(a => { a.forEach(b => root.remove(b)); a.length = 0; }); next.fill(0); });
};
