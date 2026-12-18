// Toy-world 3D: Home's island railway (the level's grammar stations, with the train at the next stop) and the
// models behind the rendered module icons and the mascot. three.js r170 (MIT) comes from a CDN through index.html's import map;
// Home only loads this module when the device has WebGL 2, and keeps the flat map if the download fails.
import * as THREE from 'three';

// ------------------------------------------------------------------ colours of the toy world (Sunset Pop), with its night lights
export const WORLD = {
  grass: '#b4e06f', soil: '#f0a57a', bed: '#f7e6cf', rail: '#9b8fa8', roof: '#fffaf4', plat: '#ffe9d6', post: '#c9b3c4', tree: ['#5cc46d', '#ffb547', '#ff8f5c', '#7fd36b'], trunk: '#a3664a', mount: ['#c79be8', '#f2a3c0'], snow: '#ffffff', sky: '#fff1e4', ground: '#d99a7a', sun: '#ffe2bd',
  night: { sky: '#9a8ce0', ground: '#3d2c5c', moon: '#d2ccff' }
};
export const CANDY = { coral: '#ff6b5e', sun: '#ffc53d', mint: '#22c9a0', sky: '#47a8ff', grape: '#9a6bff', pink: '#ff8fb8', cream: '#fff6ec', ink: '#2b1b3d', glass: '#33425f' };

// ------------------------------------------------------------------ small modelling kit
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, ...o });
function roundRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.max(0.0001, Math.min(r, w / 2, h / 2));
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
// A pillowy box w × h × d (x, y, z) with rounded edges of radius r, centred on the origin.
// Bevelled extrusion is the slowest thing to build, so each size is built once and shared (every station's platform and roof).
const RBOX = new Map();
export function rbox(w, h, d, r, material) {
  r = Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002);
  const key = [w, h, d, r].join();
  let g = RBOX.get(key);
  if (!g) {
    g = new THREE.ExtrudeGeometry(roundRect(w - 2 * r, h - 2 * r, r * 0.5), { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 5, curveSegments: 10 });
    g.translate(0, 0, -(d - 2 * r) / 2); g.computeVertexNormals(); RBOX.set(key, g);
  }
  const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
}
const mesh = (geo, material, shadow = true) => { const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = shadow; return m; };
function glyphTex(text, color, font = '"Zen Maru Gothic","Hiragino Maru Gothic ProN","Noto Sans JP",sans-serif', weight = 900, size = 256, scale = 0.72) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  let px = size * scale; x.font = `${weight} ${px}px ${font}`; while (x.measureText(text).width > size * 0.9 && px > 10) { px -= 4; x.font = `${weight} ${px}px ${font}`; }
  x.fillText(text, size / 2, size / 2 + px * 0.06);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const glyph = (text, w, color, o) => new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ map: glyphTex(text, color, o?.font, o?.weight), transparent: true, depthWrite: false }));
function shadowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(40,20,50,.35)'); g.addColorStop(0.6, 'rgba(40,20,50,.12)'); g.addColorStop(1, 'rgba(40,20,50,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return t;
}
let glowT = null; // one shared soft glow for lamps at night
function glowTex() {
  if (glowT) return glowT; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); glowT = new THREE.CanvasTexture(c); return glowT;
}
function blob(w, d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; }

// ------------------------------------------------------------------ the mascot: a little train car with a face
// mood: happy | cheer | oops. The nose (and face) points along +x.
export function mascot(mood = 'happy', { skirt = CANDY.coral, body = '#fffaf3', night = false } = {}) {
  const g = new THREE.Group();
  const bodyM = mat(body, { roughness: 0.32 }), skirtM = mat(skirt, { roughness: 0.4 }), darkM = mat(CANDY.ink, { roughness: 0.25 });
  const glassM = mat(CANDY.glass, { roughness: 0.15, emissive: night ? '#ffc66b' : '#000000', emissiveIntensity: night ? 0.9 : 0 });
  const R = 0.55, L = 1.0;
  const shell = mesh(new THREE.CapsuleGeometry(R, L, 12, 32), bodyM); shell.rotation.z = Math.PI / 2; shell.position.y = 0.06; g.add(shell);
  const chassis = rbox(1.86, 0.34, 1.0, 0.13, skirtM); chassis.position.y = -0.46; g.add(chassis);
  const win = rbox(0.86, 0.26, 1.13, 0.1, glassM); win.position.set(-0.12, 0.18, 0); g.add(win);
  const roof = rbox(0.7, 0.08, 0.34, 0.04, skirtM); roof.position.set(-0.15, 0.66, 0); g.add(roof);
  const arm = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), darkM); arm.position.set(-0.15, 0.8, 0); arm.rotation.z = 0.5; g.add(arm);
  const bar = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8), darkM); bar.rotation.x = Math.PI / 2; bar.position.set(-0.07, 0.95, 0); g.add(bar);
  for (const x of [-0.6, 0.6]) for (const z of [-0.43, 0.43]) { const w = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 20), darkM); w.rotation.x = Math.PI / 2; w.position.set(x, -0.66, z); g.add(w); }
  // face on the front cap: point on the sphere at azimuth az (sideways) and elevation el
  const C = new THREE.Vector3(L / 2, 0.06, 0);
  const on = (az, el, out = 1) => C.clone().add(new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(R * out));
  const face = (m, az, el, out = 1.0) => { m.position.copy(on(az, el, out)); m.lookAt(on(az, el, 3)); g.add(m); return m; };
  const eyeM = mat(CANDY.ink, { roughness: 0.15 }), white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const s of [-1, 1]) {
    if (mood === 'cheer') { const e = mesh(new THREE.TorusGeometry(0.09, 0.026, 10, 20, Math.PI), eyeM, false); face(e, s * 0.38, 0.2, 1.0); }
    else {
      const e = mesh(new THREE.SphereGeometry(0.1, 20, 16), eyeM, false); e.scale.set(1, mood === 'oops' ? 1.1 : 1.3, 0.55); face(e, s * 0.38, 0.2, 0.99);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), white); face(h, s * 0.38 - 0.05, 0.28, 1.05);
    }
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), new THREE.MeshBasicMaterial({ color: '#ff9fb2', transparent: true, opacity: 0.85 })); face(blush, s * 0.56, 0.02, 1.01);
  }
  if (mood === 'cheer') { const m = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24, Math.PI, Math.PI), mat('#c2334a', { roughness: 0.4 })); face(m, 0, -0.04, 1.02); }
  else if (mood === 'oops') {
    const m = mesh(new THREE.TorusGeometry(0.045, 0.018, 10, 20), eyeM, false); face(m, 0, -0.05, 1.0);
    const drop = new THREE.Group(); const dm = mat('#8fd3ff', { roughness: 0.1, transparent: true, opacity: 0.9 });
    const ds = mesh(new THREE.SphereGeometry(0.07, 16, 12), dm, false); const dc = mesh(new THREE.ConeGeometry(0.068, 0.13, 16), dm, false); dc.position.y = 0.09; drop.add(ds, dc);
    drop.position.copy(on(0.62, 0.62, 1.12)); g.add(drop);
  } else { const m = mesh(new THREE.TorusGeometry(0.075, 0.02, 10, 20, Math.PI), eyeM, false); m.rotation.z = Math.PI; face(m, 0, -0.03, 1.0); m.rotateZ(Math.PI); }
  return g;
}

// ------------------------------------------------------------------ module and game icons (rendered once to PNG by tools/render_assets.mjs)
const C3 = CANDY;
export const ICON_MODELS = {
  kana: () => { const g = new THREE.Group(); g.add(rbox(1.5, 1.5, 1.5, 0.34, mat(C3.coral))); const t = glyph('あ', 1.15, '#ffffff'); t.position.z = 0.76; g.add(t); return g; },
  kanji: () => { const g = new THREE.Group(); g.add(rbox(1.5, 1.5, 1.5, 0.34, mat(C3.sky))); const t = glyph('字', 1.1, '#ffffff'); t.position.z = 0.76; g.add(t); return g; },
  cards: () => {
    const g = new THREE.Group(); const a = rbox(1.25, 1.6, 0.18, 0.08, mat(C3.mint)); a.position.set(0.25, 0.08, -0.25); a.rotation.z = -0.18; g.add(a);
    const b = rbox(1.25, 1.6, 0.18, 0.08, mat('#ffffff')); b.position.set(-0.12, -0.05, 0.05); b.rotation.z = 0.1; g.add(b);
    const t = glyph('日', 0.8, C3.ink); t.position.set(-0.12, 0.08, 0.16); t.rotation.z = 0.1; g.add(t);
    const l = rbox(0.62, 0.09, 0.05, 0.04, mat(C3.coral)); l.position.set(-0.19, -0.5, 0.16); l.rotation.z = 0.1; g.add(l); return g;
  },
  games: () => {
    const g = new THREE.Group(); g.add(rbox(1.9, 0.95, 0.5, 0.36, mat(C3.grape)));
    const dm = mat('#ffffff'); const h = rbox(0.42, 0.13, 0.12, 0.05, dm); h.position.set(-0.45, 0, 0.27); g.add(h); const v = rbox(0.13, 0.42, 0.12, 0.05, dm); v.position.set(-0.45, 0, 0.27); g.add(v);
    for (const [x, y, c] of [[0.38, 0.12, C3.sun], [0.6, -0.1, C3.coral]]) { const b = mesh(new THREE.SphereGeometry(0.11, 20, 14), mat(c)); b.scale.z = 0.6; b.position.set(x, y, 0.27); g.add(b); }
    return g;
  },
  grammar: () => {
    const g = new THREE.Group(); [[1.5, C3.sun, 0.5], [1.05, C3.coral, 0], [1.3, C3.mint, -0.5]].forEach(([w, c, y], i) => { const b = rbox(w, 0.38, 0.5, 0.16, mat(c)); b.position.set((i - 1) * 0.12, y, 0); g.add(b); });
    const t = glyph('は', 0.42, '#ffffff'); t.position.set(-0.12, 0, 0.26); g.add(t); return g;
  },
  reading: () => {
    const g = new THREE.Group(); const cover = mat(C3.sky), page = mat('#fffdf7');
    for (const s of [-1, 1]) { const p = new THREE.Group(); const c = rbox(0.86, 0.1, 1.2, 0.04, cover); c.position.set(s * 0.43, 0, 0); p.add(c); const pg = rbox(0.8, 0.12, 1.12, 0.04, page); pg.position.set(s * 0.41, 0.08, 0); p.add(pg);
      for (let k = 0; k < 4; k++) { const ln = rbox(0.5, 0.02, 0.06, 0.01, mat('#d4d9e6')); ln.position.set(s * 0.43, 0.15, -0.33 + k * 0.2); p.add(ln); } p.rotation.z = -s * 0.22; g.add(p); }
    g.rotation.x = 0.9; return g;
  },
  listening: () => {
    const g = new THREE.Group(); const band = mesh(new THREE.TorusGeometry(0.72, 0.09, 14, 40, Math.PI), mat(C3.ink)); band.position.y = 0.05; g.add(band);
    for (const s of [-1, 1]) { const cup = rbox(0.42, 0.66, 0.42, 0.18, mat(C3.coral)); cup.position.set(s * 0.72, -0.18, 0); g.add(cup); const pad = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 24), mat(C3.sun)); pad.rotation.z = Math.PI / 2; pad.position.set(s * 0.5, -0.18, 0); g.add(pad); }
    return g;
  },
  speaking: () => {
    const g = new THREE.Group(); const head = mesh(new THREE.CapsuleGeometry(0.34, 0.5, 10, 24), mat(C3.mint)); head.position.y = 0.35; g.add(head);
    for (let k = 0; k < 3; k++) { const r = mesh(new THREE.TorusGeometry(0.345, 0.02, 8, 32), mat('#ffffff')); r.rotation.x = Math.PI / 2; r.position.y = 0.2 + k * 0.18; g.add(r); }
    const yoke = mesh(new THREE.TorusGeometry(0.46, 0.05, 10, 30, Math.PI), mat(C3.ink)); yoke.rotation.z = Math.PI; yoke.position.y = 0.2; g.add(yoke);
    const st = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 12), mat(C3.ink)); st.position.y = -0.45; g.add(st);
    const base = rbox(0.8, 0.12, 0.5, 0.06, mat(C3.ink)); base.position.y = -0.68; g.add(base); return g;
  },
  words: () => {
    const g = new THREE.Group(); const ring = mesh(new THREE.TorusGeometry(0.5, 0.11, 16, 40), mat(C3.sun)); ring.position.set(-0.15, 0.2, 0); g.add(ring);
    const glass = mesh(new THREE.CircleGeometry(0.5, 32), mat('#bfe6ff', { transparent: true, opacity: 0.55, roughness: 0.05 }), false); glass.position.set(-0.15, 0.2, 0); g.add(glass);
    const shine = mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 20, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), false); shine.position.set(-0.15, 0.2, 0.02); shine.rotation.z = Math.PI * 0.55; g.add(shine);
    const h = rbox(0.24, 0.8, 0.24, 0.1, mat(C3.coral)); h.position.set(0.42, -0.45, 0); h.rotation.z = 0.75; g.add(h); return g;
  },
  match: () => {
    const g = new THREE.Group(); const a = rbox(0.95, 0.95, 0.3, 0.16, mat('#ffffff')); a.position.set(-0.5, 0.25, 0); a.rotation.z = 0.12; g.add(a);
    const ta = glyph('海', 0.62, C3.ink); ta.position.set(-0.5, 0.25, 0.16); ta.rotation.z = 0.12; g.add(ta);
    const b = rbox(0.95, 0.95, 0.3, 0.16, mat(C3.sky)); b.position.set(0.5, -0.25, 0.1); b.rotation.z = -0.12; g.add(b);
    const tb = glyph('sea', 0.62, '#ffffff', { font: '"Zen Maru Gothic",sans-serif', weight: 900 }); tb.position.set(0.5, -0.25, 0.26); tb.rotation.z = -0.12; g.add(tb); return g;
  },
  speed: () => {
    const g = new THREE.Group(); const body = mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.36, 40), mat(C3.coral)); body.rotation.x = Math.PI / 2; g.add(body);
    const face = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.38, 40), mat('#ffffff')); face.rotation.x = Math.PI / 2; face.position.z = 0.02; g.add(face);
    const btn = rbox(0.3, 0.22, 0.24, 0.08, mat(C3.sun)); btn.position.y = 0.92; g.add(btn);
    const hand = rbox(0.08, 0.5, 0.06, 0.03, mat(C3.ink)); hand.position.set(0.12, 0.17, 0.22); hand.rotation.z = -0.6; g.add(hand);
    const dot = mesh(new THREE.SphereGeometry(0.06, 12, 10), mat(C3.ink)); dot.position.z = 0.22; g.add(dot); return g;
  },
  listen: () => {
    const g = new THREE.Group(); const box = rbox(0.5, 0.62, 0.5, 0.12, mat(C3.grape)); box.position.x = -0.55; g.add(box);
    const cone = mesh(new THREE.CylinderGeometry(0.62, 0.22, 0.6, 32), mat(C3.grape)); cone.rotation.z = Math.PI / 2; cone.position.x = -0.05; g.add(cone);
    for (const [r, c] of [[0.42, C3.sun], [0.72, C3.coral]]) { const a = mesh(new THREE.TorusGeometry(r, 0.07, 10, 24, Math.PI * 0.7), mat(c)); a.rotation.z = -Math.PI * 0.35; a.position.x = 0.15; g.add(a); }
    return g;
  },
  twins: () => {
    const g = new THREE.Group(); const a = mesh(new THREE.CapsuleGeometry(0.3, 0.25, 10, 24), mat(C3.mint)); a.rotation.z = Math.PI / 2; a.position.set(-0.25, 0.42, 0); g.add(a);
    const b = mesh(new THREE.CapsuleGeometry(0.3, 1.05, 10, 24), mat(C3.coral)); b.rotation.z = Math.PI / 2; b.position.set(0.05, -0.36, 0); g.add(b);
    const ta = glyph('こ', 0.42, '#ffffff'); ta.position.set(-0.25, 0.42, 0.31); g.add(ta); const tb = glyph('こう', 0.62, '#ffffff'); tb.position.set(0.05, -0.36, 0.31); g.add(tb); return g;
  },
  hear: () => {
    const g = new THREE.Group(); const key = rbox(1.1, 0.62, 1.1, 0.22, mat('#ffffff')); key.position.set(0.18, -0.35, 0); g.add(key);
    const top = rbox(0.86, 0.12, 0.86, 0.1, mat(C3.sun)); top.position.set(0.18, -0.02, 0); g.add(top);
    const t = glyph('あ', 0.66, C3.ink); t.rotation.x = -Math.PI / 2; t.position.set(0.18, 0.05, 0); g.add(t);
    const src = mesh(new THREE.SphereGeometry(0.11, 16, 12), mat(C3.coral)); src.position.set(-0.85, 0.5, 0.1); g.add(src);
    for (const [r, c] of [[0.3, C3.coral], [0.55, C3.grape]]) { const a = mesh(new THREE.TorusGeometry(r, 0.07, 10, 24, Math.PI * 0.6), mat(c)); a.rotation.z = -Math.PI * 0.3; a.position.set(-0.85, 0.5, 0.1); g.add(a); }
    return g;
  },
  particle: () => {
    const g = new THREE.Group(); const b = rbox(1.7, 1.15, 0.42, 0.4, mat(C3.sky)); g.add(b);
    const tail = mesh(new THREE.ConeGeometry(0.2, 0.42, 16), mat(C3.sky)); tail.rotation.z = Math.PI * 0.8; tail.position.set(-0.5, -0.62, 0); g.add(tail);
    const t = glyph('は', 0.8, '#ffffff'); t.position.z = 0.22; g.add(t); return g;
  },
  build: () => {
    const g = new THREE.Group(); [[-0.62, 0.32, C3.coral, 0.55], [0.05, 0.32, C3.sun, 0.72], [0.62, -0.22, C3.mint, 0.6], [-0.3, -0.22, C3.grape, 0.9]].forEach(([x, y, c, w]) => { const b = rbox(w, 0.46, 0.5, 0.15, mat(c)); b.position.set(x, y, 0); g.add(b); });
    return g;
  }
};
// Render models to transparent image data URLs (WebP unless told otherwise): one renderer, soft studio light, a contact shadow under each.
export async function renderStills(list, size = 256, type = 'image/webp', quality = 0.9) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(size, size); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const out = {};
  for (const { name, make, view = [2.2, 2.0, 4.6], pad = 1.18 } of list) {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#f3c9b8', 1.5));
    const key = new THREE.DirectionalLight('#ffffff', 2.3); key.position.set(-3, 6, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; scene.add(key);
    const rim = new THREE.DirectionalLight('#ffe6f0', 1.1); rim.position.set(4, 3, -4); scene.add(rim);
    const obj = make(); scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const sh = blob(sz.x * 1.25, Math.max(sz.z, sz.x * 0.45) * 1.3); sh.position.set(c.x, box.min.y - 0.02, c.z); scene.add(sh);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100); const dir = new THREE.Vector3(...view).normalize();
    const radius = sz.length() / 2; const dist = radius * pad / Math.sin(THREE.MathUtils.degToRad(14));
    cam.position.copy(c).addScaledVector(dir, dist); cam.lookAt(c); key.target.position.copy(c); scene.add(key.target);
    r.render(scene, cam); out[name] = r.domElement.toDataURL(type, quality);
    scene.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose(); m.dispose(); }); });
  }
  r.dispose(); r.forceContextLoss?.();
  return out;
}

// ------------------------------------------------------------------ Home: the level's line as a toy island railway
// opts: { stations: [{n, clear}], at (index of the next station, -1 when all are cleared), line (a CSS colour), night, onStation(n),
//         pixel (draw at a third of the resolution with hard shadows and flat facets, scaled up crisp by CSS) }
// Smoothness: shaders compile off the main thread where the browser allows (compileAsync), the canvas fades in once its first
// frame is drawn, the picture runs at most 1.5 device pixels per CSS pixel on phones, and the loop sleeps 9 s after the last touch.
export function mountDiorama(el, opts) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, pixel = !!opts.pixel;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: !pixel, alpha: true, powerPreference: 'low-power' }); }
  catch (e) { return null; }
  const W = WORLD, night = !!opts.night;
  renderer.setPixelRatio(pixel ? 0.34 : Math.min(innerWidth < 700 ? 1.5 : 2, devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = pixel ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; cv.className = 'world3d' + (pixel ? ' px' : ''); cv.setAttribute('aria-hidden', 'true'); el.appendChild(cv);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  let scene = null, world = null, rows = 0, raf = 0, visible = true, t0 = performance.now(), hover = null, ready = false, gone = false, idleAt = 0;
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };

  // The scene is built in three slices with a pause between them, so a tap is never kept waiting for the whole build.
  let buildGen = 0;
  const pause = () => new Promise(r => setTimeout(r, 0));
  async function build() {
    const my = ++buildGen, stale = () => gone || my !== buildGen; ready = false;
    if (scene) dispose(scene);
    const aspect = el.clientWidth / Math.max(1, el.clientHeight); const N = opts.stations.length;
    rows = N > 6 && aspect < 2.4 ? 2 : 1;
    scene = new THREE.Scene(); world = { stations: [], clouds: [], pin: null, train: null, lamp: null };
    // lights
    const L = night ? W.night : W;
    scene.add(new THREE.HemisphereLight(night ? L.sky : W.sky, night ? L.ground : W.ground, night ? 1.5 : 1.35));
    const sun = new THREE.DirectionalLight(night ? W.night.moon : W.sun, night ? 1.9 : 2.5); sun.position.set(-6, 11, 7); sun.castShadow = true;
    sun.shadow.mapSize.set(innerWidth < 700 ? 1024 : 2048, innerWidth < 700 ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    // station layout: one gentle wave, or two rows joined by a U-turn on narrow screens
    const per = rows === 2 ? Math.ceil(N / 2) : N, sx = 2.05, rz = 1.75;
    const P = opts.stations.map((s, i) => { const r = i < per ? 0 : 1, j = r ? i - per : i, x = r ? (per - 1 - j) * sx : j * sx; return new THREE.Vector3(x - (per - 1) * sx / 2, 0, rows === 2 ? (r ? rz : -rz) : 0.7 * Math.sin(i * 1.15)); });
    const xs = P.map(p => p.x), xmin = Math.min(...xs), xmax = Math.max(...xs);
    const ctrl = [new THREE.Vector3(xmin - 1.3, 0, P[0].z), ...P.slice(0, per)];
    if (rows === 2) ctrl.push(new THREE.Vector3(xmax + 1.25, 0, -rz * 0.55), new THREE.Vector3(xmax + 1.25, 0, rz * 0.55), ...P.slice(per), new THREE.Vector3(Math.min(...P.slice(per).map(p => p.x)) - 1.3, 0, rz));
    else ctrl.push(new THREE.Vector3(xmax + 1.3, 0, P[N - 1].z));
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal'); const len = curve.getLength();
    const S = curve.getSpacedPoints(600);
    const uOf = p => { let bi = 0, bd = 1e9; S.forEach((q, i) => { const d = q.distanceToSquared(p); if (d < bd) { bd = d; bi = i; } }); return bi / 600; };
    const U = P.map(uOf);
    // island: a soil slab with a grass layer on top
    const hx = (xmax - xmin) / 2 + 2.1, zs = P.map(p => p.z), hz = (Math.max(...zs) - Math.min(...zs)) / 2 + 1.9, cz = (Math.max(...zs) + Math.min(...zs)) / 2;
    const slab = (w, d, depth, top, matl, rad) => { const g = new THREE.ExtrudeGeometry(roundRect(w, d, rad), { depth, bevelEnabled: true, bevelSize: 0.18, bevelThickness: 0.14, bevelSegments: 4, curveSegments: 16 }); g.rotateX(-Math.PI / 2); g.translate(0, top - depth - 0.14, cz); const m = new THREE.Mesh(g, matl); m.receiveShadow = true; m.castShadow = true; return m; };
    scene.add(slab(hx * 2 - 0.2, hz * 2 - 0.2, 0.75, -0.16, mat(W.soil, { roughness: 0.8 }), 1.4));
    scene.add(slab(hx * 2, hz * 2, 0.12, 0, mat(night ? new THREE.Color(W.grass).lerp(new THREE.Color('#4fd6c4'), 0.5) : W.grass, { roughness: 0.85 }), 1.5));
    const sh = blob(hx * 2.6, hz * 2.6); sh.position.set(0, -1.15, cz); scene.add(sh);
    // track: a gravel bed (the stretch already travelled in the line colour), rails and sleepers
    const ribbon = (a, b, w, y, matl) => {
      const n = Math.max(2, Math.round((b - a) * 400)), pos = [], idx = [];
      for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n, p = curve.getPointAt(u), t = curve.getTangentAt(u), nx = -t.z, nz = t.x, k = Math.hypot(nx, nz) || 1; pos.push(p.x + nx / k * w, y, p.z + nz / k * w, p.x - nx / k * w, y, p.z - nz / k * w); if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, matl); m.receiveShadow = true; scene.add(m);
    };
    const at = opts.at < 0 ? N - 1 : opts.at, uAt = U[at];
    if (uAt > 0.002) ribbon(0, uAt, 0.34, 0.012, mat(opts.line, { roughness: 0.7 }));
    ribbon(uAt, 1, 0.34, 0.012, mat(W.bed, { roughness: 0.9 }));
    const railM = mat(W.rail, { roughness: 0.35, metalness: 0.3 });
    for (const off of [-0.15, 0.15]) {
      const pts = S.map((p, i) => { const t = curve.getTangentAt(i / 600), k = Math.hypot(t.x, t.z) || 1; return new THREE.Vector3(p.x - t.z / k * off, 0.07, p.z + t.x / k * off); });
      const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 600, 0.028, 6, false), railM); scene.add(tube);
    }
    const nS = Math.floor(len / 0.3), sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.05, 0.1), mat(W.trunk, { roughness: 0.9 }), nS); const dm = new THREE.Object3D();
    for (let i = 0; i < nS; i++) { const u = (i + 0.5) / nS, p = curve.getPointAt(u), t = curve.getTangentAt(u); dm.position.set(p.x, 0.035, p.z); dm.rotation.set(0, Math.atan2(t.x, t.z), 0); dm.updateMatrix(); sl.setMatrixAt(i, dm.matrix); }
    sl.receiveShadow = true; scene.add(sl);
    await pause(); if (stale()) return;
    // stations: platform, roof on posts, lamp; roof colour tells cleared / next / ahead. Repeated parts share geometry and materials.
    const postG = new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), lampG = new THREE.CylinderGeometry(0.022, 0.03, 0.95, 8), bulbG = new THREE.SphereGeometry(0.06, 12, 10);
    const platM = mat(W.plat), postM = mat(W.post), roofM = new Map(), roofMat = c => roofM.get(c) || roofM.set(c, mat(c, { roughness: 0.45 })).get(c);
    const bulbOn = mat('#fff3d6', { emissive: '#ffc466', emissiveIntensity: 1.6 }), bulbOff = mat('#fff3d6');
    const label = (s, i) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const next = i === opts.at;
      x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.fillStyle = s.clear ? opts.line : '#ffffff'; x.fill(); x.lineWidth = 12; x.strokeStyle = s.clear || next ? opts.line : '#d8ccd6'; x.stroke();
      x.fillStyle = s.clear ? '#ffffff' : next ? opts.line : '#8b7d92'; x.font = '900 60px "Zen Maru Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.clear ? '✓' : String(s.n), 64, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); sp.scale.setScalar(next ? 0.66 : 0.52); return sp;
    };
    opts.stations.forEach((s, i) => {
      const u = U[i], p = curve.getPointAt(u), t = curve.getTangentAt(u); let nx = -t.z, nz = t.x; const k = Math.hypot(nx, nz) || 1; nx /= k; nz /= k;
      if (nz > 0) { nx = -nx; nz = -nz; } // platforms behind the track, so the train stays in view
      const g = new THREE.Group(); g.position.set(p.x + nx * 0.62, 0, p.z + nz * 0.62); g.rotation.y = Math.atan2(t.x, t.z) + Math.PI / 2; g.userData.n = s.n;
      const next = i === opts.at, roofC = s.clear ? opts.line : next ? CANDY.sun : W.roof;
      const plat = rbox(1.05, 0.2, 0.55, 0.07, platM); plat.position.y = 0.1; g.add(plat);
      for (const x of [-0.38, 0.38]) { const post = mesh(postG, postM); post.position.set(x, 0.5, -0.12); g.add(post); }
      const roof = rbox(1.2, 0.11, 0.72, 0.05, roofMat(roofC)); roof.position.set(0, 0.84, -0.04); roof.rotation.x = 0.12; g.add(roof);
      const lampOn = night && (s.clear || next); const bulb = mesh(bulbG, lampOn ? bulbOn : bulbOff, false); bulb.position.set(0.68, 0.98, 0.1); g.add(bulb); const lp = mesh(lampG, postM); lp.position.set(0.68, 0.48, 0.1); g.add(lp);
      if (lampOn) { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffc56b', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); gl.scale.setScalar(1.1); gl.position.copy(bulb.position); g.add(gl); }
      const lb = label(s, i); lb.position.set(0, 1.42, -0.04); g.add(lb);
      scene.add(g); world.stations.push(g);
      if (next) {
        const pin = new THREE.Group(); const head = mesh(new THREE.SphereGeometry(0.17, 20, 16), mat(CANDY.sun, { emissive: CANDY.sun, emissiveIntensity: night ? 0.6 : 0.12 })); const tip = mesh(new THREE.ConeGeometry(0.15, 0.3, 20), mat(CANDY.sun)); tip.rotation.x = Math.PI; tip.position.y = -0.2; pin.add(head, tip);
        pin.position.set(g.position.x, 2.05, g.position.z); scene.add(pin); world.pin = pin;
        if (night) { const pl = new THREE.PointLight('#ffcf70', 5, 4.5, 1.6); pl.position.set(g.position.x, 1.3, g.position.z + 0.4); scene.add(pl); }
      }
    });
    await pause(); if (stale()) return;
    // trees, kept off the track (checked against every third track point) and the platforms
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const nT = innerWidth < 700 ? 16 : 26, trees = [], S3 = S.filter((p, i) => i % 3 === 0);
    const trunkG = new THREE.CylinderGeometry(0.05, 0.07, 0.34, 8), crownG = new THREE.SphereGeometry(0.32, 18, 14), trunkM = mat(W.trunk, { roughness: 0.9 }), crownM = W.tree.map(c => mat(c, { roughness: 0.75 }));
    for (let k = 0; k < 600 && trees.length < nT; k++) {
      const x = (rnd() * 2 - 1) * (hx - 0.5), z = cz + (rnd() * 2 - 1) * (hz - 0.5), q = new THREE.Vector3(x, 0, z);
      if (S3.some(p => { const dx = q.x - p.x, dz = q.z - p.z; return dx * dx + (dz > 0 ? dz * 0.5 : dz) ** 2 < 0.85 * 0.85; }) || world.stations.some(g => g.position.distanceToSquared(q) < 1.1 * 1.1) || trees.some(t => t.distanceToSquared(q) < 0.75 * 0.75)) continue;
      trees.push(q);
      const tr = new THREE.Group(), s = 0.75 + rnd() * 0.5, col = crownM[Math.floor(rnd() * W.tree.length)];
      const trunk = mesh(trunkG, trunkM); trunk.position.y = 0.17; tr.add(trunk);
      const crown = mesh(crownG, col); crown.position.y = 0.6; crown.scale.y = 1.12; tr.add(crown);
      tr.position.copy(q); tr.scale.setScalar(s); tr.rotation.y = rnd() * 6.28; scene.add(tr);
    }
    // mountains behind, two depth layers, and clouds
    [[-hx * 0.55, 2.6, 3.1, 0], [hx * 0.35, 2.0, 2.4, 1]].forEach(([x, r, h, i]) => {
      const m = mesh(new THREE.ConeGeometry(r, h, 8), mat(W.mount[i], { roughness: 0.9, flatShading: true }), false); m.position.set(x, h / 2 - 0.9, cz - hz - 1.2 - i * 0.6);
      const capH = h * 0.32, cap = mesh(new THREE.ConeGeometry(r * capH / h * 1.03, capH, 8), mat(W.snow, { roughness: 0.6, flatShading: true }), false); cap.position.y = h / 2 - capH / 2 + 0.01; m.add(cap); scene.add(m);
    });
    const cm = mat(night ? '#c9c3ea' : '#ffffff', { roughness: 1 }), puffG = new THREE.SphereGeometry(1, 16, 12);
    for (let k = 0; k < 3; k++) {
      const cl = new THREE.Group();
      [[0, 0, 0.42], [0.42, -0.05, 0.32], [-0.4, -0.08, 0.3], [0.15, 0.22, 0.3]].forEach(([x, y, r]) => { const b = mesh(puffG, cm, false); b.scale.setScalar(r); b.position.set(x, y, 0); cl.add(b); });
      cl.position.set(-hx + k * hx * 0.9, 2.2 + k * 0.3, cz - hz - 0.6 + k * 0.4); cl.userData.v = 0.12 + k * 0.05; scene.add(cl); world.clouds.push(cl);
    }
    // the train: the mascot car in front, one car in the line colour behind
    const train = new THREE.Group(); const lead = mascot('happy', { skirt: opts.line, night }); const car = new THREE.Group();
    const bodyM = mat('#fffaf3', { roughness: 0.32 }), skirtM = mat(opts.line, { roughness: 0.4 });
    const shell = mesh(new THREE.CapsuleGeometry(0.55, 1.0, 10, 24), bodyM); shell.rotation.z = Math.PI / 2; shell.position.y = 0.06; car.add(shell);
    const ch = rbox(1.86, 0.34, 1.0, 0.13, skirtM); ch.position.y = -0.46; car.add(ch);
    const wn = rbox(1.2, 0.26, 1.13, 0.1, mat(CANDY.glass, { roughness: 0.15, emissive: night ? '#ffc66b' : '#000000', emissiveIntensity: night ? 0.9 : 0 })); wn.position.y = 0.18; car.add(wn);
    for (const x of [-0.6, 0.6]) for (const z of [-0.43, 0.43]) { const w = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 16), mat(CANDY.ink)); w.rotation.x = Math.PI / 2; w.position.set(x, -0.66, z); car.add(w); }
    const pivot = (o) => { const p = new THREE.Group(); o.rotation.y = -Math.PI / 2; o.scale.setScalar(0.42); p.add(o); train.add(p); return p; };
    world.train = { lead: pivot(lead), car: pivot(car), len, curve, u0: at > 0 ? U[at - 1] : Math.max(0, U[0] - 0.04), u1: uAt, start: performance.now() + 250 };
    scene.add(train);
    // camera framing: project the island's corners, the mountain tops, clouds and pin, and find the nearest distance that fits them all
    const elv = THREE.MathUtils.degToRad(rows === 2 ? 46 : 36), dir = new THREE.Vector3(0, Math.sin(elv), Math.cos(elv));
    const key = [];
    for (const sx2 of [-1, 1]) for (const sz2 of [-1, 1]) { key.push(new THREE.Vector3(sx2 * (hx + 0.2), 0.1, cz + sz2 * (hz + 0.2))); if (sz2 > 0) key.push(new THREE.Vector3(sx2 * (hx + 0.1), -0.95, cz + hz + 0.1)); }
    scene.children.forEach(o => { if (o.isMesh && o.geometry.type === 'ConeGeometry') key.push(new THREE.Vector3(o.position.x, o.position.y + o.geometry.parameters.height / 2, o.position.z)); });
    world.clouds.forEach(c => key.push(new THREE.Vector3(0, c.position.y + 0.45, c.position.z)));
    if (world.pin) key.push(world.pin.position.clone().setY(2.35));
    cam.aspect = aspect; cam.updateProjectionMatrix();
    const look = new THREE.Vector3(0, 0.2, cz), v = new THREE.Vector3();
    const span = d => { cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of key) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return { x0, x1, y0, y1 }; };
    const fit = () => { let lo = 2, hi = 120; for (let i = 0; i < 28; i++) { const d = (lo + hi) / 2, b = span(d); if (Math.max(-b.x0, b.x1) <= 0.9 && Math.max(-b.y0, b.y1) <= 0.88) hi = d; else lo = d; } return hi; };
    let dist = fit(); const b = span(dist), up = new THREE.Vector3(0, Math.cos(elv), -Math.sin(elv));
    look.addScaledVector(up, (b.y1 + b.y0) / 2 * dist * Math.tan(THREE.MathUtils.degToRad(15))); dist = fit();
    world.look = look; world.dir = dir; world.dist = dist;
    sun.position.copy(look).add(new THREE.Vector3(-6, 11, 7)); sun.target.position.copy(look);
    const sc = sun.shadow.camera, R = Math.hypot(hx, hz) + 1.5; sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix();
    if (pixel) scene.traverse(o => { if (o.material?.isMeshStandardMaterial) { o.material.flatShading = true; o.material.needsUpdate = true; } });
    placeTrain(reduced ? 1 : 0);
    const show = () => {
      if (stale()) return;
      ready = true; world.train.start = performance.now() + 300; frame(performance.now() - t0); cv.classList.add('on'); wake();
    };
    // the first frame gets a task of its own, apart from the wait for the shaders
    const later = () => setTimeout(show, 0);
    (renderer.compileAsync ? renderer.compileAsync(scene, cam) : Promise.resolve()).then(later, later);
  }
  const ease = x => x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  function placeTrain(k) {
    const T = world.train; const u = T.u0 + (T.u1 - T.u0) * ease(Math.min(1, Math.max(0, k)));
    for (const [p, off] of [[T.lead, 0], [T.car, 0.9]]) {
      const uu = Math.min(1, Math.max(0, u - off / T.len)); const pt = T.curve.getPointAt(uu), tg = T.curve.getTangentAt(uu);
      p.position.set(pt.x, 0.38, pt.z); p.lookAt(pt.x + tg.x, 0.38, pt.z + tg.z);
    }
  }
  function frame(t) {
    cam.aspect = el.clientWidth / Math.max(1, el.clientHeight);
    ptr.x += (ptr.tx - ptr.x) * 0.06; ptr.y += (ptr.ty - ptr.y) * 0.06;
    cam.position.copy(world.look).addScaledVector(world.dir, world.dist); cam.position.x += ptr.x * 0.9; cam.position.y += ptr.y * 0.5;
    cam.lookAt(world.look); cam.updateProjectionMatrix();
    if (!reduced) {
      const s = t / 1000;
      if (world.pin) { world.pin.position.y = 2.05 + Math.sin(s * 2.4) * 0.12; world.pin.rotation.y = s * 1.6; }
      for (const c of world.clouds) { c.position.x += c.userData.v * 0.016; if (c.position.x > world.dist * 0.6) c.position.x = -world.dist * 0.6; }
      const T = world.train; const k = (performance.now() - T.start) / 2600; placeTrain(k);
      if (k >= 1) { T.lead.position.y = 0.38 + Math.abs(Math.sin(s * 3.2)) * 0.02; }
      world.stations.forEach(g => { const tgt = g === hover ? 0.12 : 0; g.position.y += (tgt - g.position.y) * 0.2; });
    }
    renderer.render(scene, cam);
  }
  let last = 0;
  // 60 fps while the train pulls in, then 30; asleep 9 s after the last pointer move (the last frame stays on screen)
  function wake() { idleAt = performance.now() + 9000; if (!raf && ready && visible && !document.hidden && !reduced) raf = requestAnimationFrame(loop); }
  function loop() {
    raf = 0; if (!visible || document.hidden || !ready || gone) return; const now = performance.now(), arriving = now - world.train.start < 2700;
    if (arriving || now - last > 31) { last = now; frame(now - t0); }
    if (arriving || now < idleAt) raf = requestAnimationFrame(loop);
  }
  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); const newRows = opts.stations.length > 6 && w / h < 2.4 ? 2 : 1;
    if (!scene || newRows !== rows) build(); else if (ready) frame(performance.now() - t0);
  }
  function dispose(sc) { sc.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose(); m.dispose(); }); }); }
  const ro = new ResizeObserver(resize); ro.observe(el);
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) wake(); }); io.observe(el);
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  const pick = e => { if (!ready) return null; const r = cv.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v2, cam); const hit = ray.intersectObjects(world.stations, true)[0]; let o = hit?.object; while (o && o.userData.n == null) o = o.parent; return o || null; };
  const onMove = e => { const r = cv.getBoundingClientRect(); ptr.tx = (e.clientX - r.left) / r.width - 0.5; ptr.ty = -((e.clientY - r.top) / r.height - 0.5); if (e.pointerType === 'mouse') { hover = pick(e); cv.style.cursor = hover ? 'pointer' : ''; } if (!ready) return; if (reduced) frame(0); else wake(); };
  const onLeave = () => { ptr.tx = ptr.ty = 0; hover = null; };
  const onClick = e => { const g = pick(e); if (g && opts.onStation) opts.onStation(g.userData.n); };
  cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerleave', onLeave); cv.addEventListener('click', onClick); cv.addEventListener('pointerdown', wake);
  const onVis = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', onVis);
  resize(); if (!scene) build();
  return {
    dispose() {
      gone = true; cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis);
      if (scene) dispose(scene); renderer.dispose(); renderer.forceContextLoss?.(); cv.remove();
    }
  };
}
