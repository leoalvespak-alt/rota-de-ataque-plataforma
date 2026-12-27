// Reusable Three.js 3D scene engine for Render Pass theme & animation components.
// Visual grammar: glossy accent clearcoat = winner, matte grey clay = rival, wireframe = unpaid/ghost.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const W = 1080, H = 1920;
let R, S = {}, FS, FC;
const V = new THREE.Vector3();
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const eo = v => 1 - Math.pow(1 - cl(v), 4);
const io = v => { v = cl(v); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };

function boot() {
  if (R) return R;
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setSize(W, H, false);
  R.setClearColor(0, 0);
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.0;
  R.autoClear = false;
  return R;
}

function env(scene, list, amb) {
  const e = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R);
  e.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: amb, side: THREE.BackSide })));
  list.forEach(([x, y, z, w, h, c, i]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    e.add(m);
  });
  scene.environment = pm.fromScene(e, 0.02).texture;
}

const mHero = (accent) => new THREE.MeshPhysicalMaterial({
  color: accent, roughness: 0.34, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1
});
const mClay = (clay) => new THREE.MeshStandardMaterial({
  color: clay, roughness: 0.95, envMapIntensity: 0.8
});

function makeSet(name, cam, sun, envL, amb) {
  const s = new THREE.Scene(), g = new THREE.Group();
  s.add(g);
  env(s, envL, amb);
  const l = new THREE.DirectionalLight(sun.c, sun.i);
  l.position.set(...sun.p);
  l.castShadow = true;
  l.shadow.mapSize.set(2048, 2048);
  l.shadow.radius = 7;
  l.shadow.bias = -0.0005;
  l.shadow.normalBias = 0.02;
  Object.assign(l.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 60 });
  s.add(l, l.target);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ color: '#0a0503', opacity: 0.5 }));
  f.rotation.x = -Math.PI / 2;
  f.receiveShadow = true;
  s.add(f);
  return (S[name] = { s, g, l, sun0: l.position.clone(), cam });
}

function buildBars(cfg = {}) {
  const accent = cfg.accent || '#ff6a1a';
  const clay = cfg.clay || '#b9b3aa';
  const pairs = cfg.pairs || [[84.2, 68.5], [91.0, 79.4], [76, 62]];
  const maxVal = Math.max(1, ...pairs.flat());
  const c = new THREE.PerspectiveCamera(26, W / H, 0.1, 200);
  const o = makeSet('bars', c,
    { c: '#ffd2a0', i: 3.2, p: [-6, 9, 7] },
    [[-7, 5, 6, 6, 6, '#ffc890', 3], [7, 3, 4, 3, 7, '#ffd9b8', 1.6], [0, 6, -9, 14, 6, '#ffb06a', 4]],
    '#2a1a12'
  );
  const count = pairs.length;
  const span = count <= 2 ? 3.2 : 2.42;
  o.b = pairs.map((pair, i) => pair.map((v, k) => {
    const h = (v / maxVal) * 5.3;
    const m = new THREE.Mesh(new RoundedBoxGeometry(0.92, h, 0.92, 5, 0.07), k ? mClay(clay) : mHero(accent));
    m.geometry.translate(0, h / 2, 0);
    m.position.set((i - (count - 1) / 2) * span + (k ? 0.5 : -0.5), 0, k ? -0.12 : 0.12);
    m.castShadow = m.receiveShadow = true;
    o.g.add(m);
    return { m, h, v, k: 0 };
  }));
  o.up = p => {
    o.b.forEach((r, i) => r.forEach((b, k) => {
      b.k = eo((p * 2.5 - 0.02 - i * 0.2 - k * 0.07) / 0.62);
      b.m.scale.y = Math.max(0.001, b.k);
    }));
    const d = 39 - 2 * eo(p * 1.1);
    c.position.set(-4.6 + 2.6 * p, 5.4, d);
    c.lookAt(0.55, 1.75, 0);
  };
  o.pts = () => o.b.flatMap(r => r.map(b => ({
    v: new THREE.Vector3(b.m.position.x, b.h * b.k, b.m.position.z + 0.3), k: b.k, n: b.v
  })));
}

function buildCubes(cfg = {}) {
  const accent = cfg.accent || '#ff6a1a';
  const clay = cfg.clay || '#b9b3aa';
  const rivalCount = cfg.rivalCount || 3;
  const heroCount = cfg.heroCount || 1;
  const c = new THREE.PerspectiveCamera(26, W / H, 0.1, 200);
  const o = makeSet('cubes', c,
    { c: '#ffc79a', i: 3, p: [7, 9, 6] },
    [[7, 5, 6, 6, 6, '#ffc08a', 3], [-8, 4, 3, 4, 8, '#8fa6d8', 1.4], [0, 7, -9, 14, 6, '#ff9d5c', 3]],
    '#1d1620'
  );
  const a = 1.72, G = () => new RoundedBoxGeometry(a, a, a, 6, 0.09);
  const rots = [0.1, -0.09, 0.06, -0.07];
  o.c = [];
  for (let i = 0; i < rivalCount; i++) {
    const m = new THREE.Mesh(G(), mClay(clay));
    m.castShadow = m.receiveShadow = true;
    m.position.set(-1.5, a / 2 + i * (a + 0.03), 0);
    m.rotation.y = rots[i % rots.length];
    o.g.add(m);
    o.c.push(m);
  }
  o.h = [];
  for (let i = 0; i < heroCount; i++) {
    const op = new THREE.Mesh(G(), mHero(accent));
    op.castShadow = op.receiveShadow = true;
    op.position.set(1.42, a / 2 + i * (a + 0.03), 0.1);
    op.rotation.y = -0.16;
    o.g.add(op);
    o.h.push(op);
  }
  o.w = [];
  for (let i = heroCount; i < rivalCount; i++) {
    const e = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(a, a, a)),
      new THREE.LineBasicMaterial({ color: '#fff3e6', transparent: true })
    );
    e.position.set(1.42, a / 2 + i * (a + 0.03), 0.1);
    e.rotation.y = -0.16;
    o.g.add(e);
    o.w.push(e);
  }
  o.up = p => {
    const t = p * 3.6;
    o.c.forEach((m, i) => {
      const k = eo((t - 0.08 - i * 0.16) / 0.65);
      m.position.y = a / 2 + i * (a + 0.03) + (1 - k) * 7;
      m.visible = k > 0;
    });
    o.h.forEach((m, i) => {
      const k = eo((t - 0.65 - i * 0.16) / 0.65);
      m.position.y = a / 2 + i * (a + 0.03) + (1 - k) * 7;
      m.visible = k > 0;
    });
    o.w.forEach((e, i) => {
      e.material.opacity = 0.85 * cl((t - 1.9 - i * 0.18) / 0.35);
    });
    const an = -0.2 + 0.24 * io(p), d = 29.6 - 1.2 * eo(p);
    c.position.set(Math.sin(an) * d + 0.1, 4.0, Math.cos(an) * d);
    c.lookAt(0.42, 1.55, 0);
  };
  o.pts = () => [];
}

function buildPages(cfg = {}) {
  const accent = cfg.accent || '#ff8a3c';
  const n = cfg.pages || 540;
  const cols = cfg.cols || 18;
  const c = new THREE.PerspectiveCamera(32, W / H, 0.1, 200);
  const o = makeSet('pages', c,
    { c: '#ffdcb4', i: 3.4, p: [-10, 8, -8] },
    [[-8, 6, -6, 8, 6, '#ffc58c', 4], [6, 6, 8, 8, 6, '#cfd8ee', 1.1]],
    '#3a2c24'
  );
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 340;
  const x = cv.getContext('2d');
  x.fillStyle = '#fbf6ee'; x.fillRect(0, 0, 256, 340);
  x.fillStyle = '#3b3531'; x.fillRect(26, 28, 120, 13);
  x.fillStyle = '#a79f96';
  let sd = 7;
  const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let y = 62; y < 310; y += 15) {
    x.fillRect(26, y, y % 75 < 15 ? 90 + rn() * 60 : 180 + rn() * 26, 5.5);
  }
  const tx = new THREE.CanvasTexture(cv);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 16;
  const top = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 });
  const ed = new THREE.MeshStandardMaterial({ color: '#efe6da', roughness: 0.9 });
  const im = (o.im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.018, 1.33), [ed, ed, top, ed, ed, ed], n));
  im.castShadow = im.receiveShadow = true;
  im.frustumCulled = false;
  o.g.add(im);
  const M = new THREE.Object3D(), col = new THREE.Color(), a = new THREE.Color(accent), w = new THREE.Color('#ffffff');
  o.up = p => {
    const t = p * 3.6, line = -4 + 38 * io((t - 0.15) / 2.6);
    for (let i = 0; i < n; i++) {
      const cx = i % cols, r = Math.floor(i / cols), z = -r * 1.62;
      const X = (cx - (cols - 1) / 2) * 1.22;
      const dist = r * 1.62 - line;
      const lift = Math.exp(-(dist * dist) / 3.2);
      const k = eo((t + 0.5 - r * 0.02) / 0.45);
      const j = Math.sin(i * 12.9898) * 0.5;
      M.position.set(X + j * 0.05, 0.03 + lift * 1.15 + (1 - k) * -1.5, z);
      M.rotation.set(-lift * 0.5 * Math.sign(dist || 1) * 0.8, j * 0.07, 0);
      M.updateMatrix();
      im.setMatrixAt(i, M.matrix);
      im.setColorAt(i, col.copy(w).lerp(a, lift * 0.85));
    }
    im.instanceMatrix.needsUpdate = true;
    im.instanceColor.needsUpdate = true;
    c.position.set(-1.6 + p * 1.6, 7.4 - 0.6 * p, 11.5 - 3.2 * io(p));
    c.lookAt(0, 4.9, -9);
  };
  o.pts = () => [];
}

function fade(o) {
  if (!FS) {
    FS = new THREE.Scene();
    FC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    FS.add(new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true, depthTest: false, depthWrite: false,
        uniforms: { h: { value: 0.3 } },
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: 'uniform float h;varying vec2 u;void main(){float d=(h-u.y)/h;float a=smoothstep(-.02,.0,d)*mix(.80,1.,smoothstep(0.,.5,d));gl_FragColor=vec4(.052,.032,.026,a);}'
      })
    ));
  }
  const v = V.set(0, 0, -3.2).project(o.cam);
  FS.children[0].material.uniforms.h.value = (v.y + 1) / 2;
  R.clearDepth();
  R.render(FS, FC);
  R.clearDepth();
}

export function init(cfg = {}) {
  boot();
  S = {};
  buildBars(cfg.bars || cfg);
  buildCubes(cfg.cubes || cfg);
  buildPages(cfg.pages || cfg);
}

export function draw(name, p, ctx, passes = 1) {
  const o = S[name];
  if (!o) return [];
  o.up(cl(p));
  o.cam.updateMatrixWorld();
  ctx.clearRect(0, 0, W, H);
  for (let i = 0; i < passes; i++) {
    const a = i * 2.39996, r = passes > 1 ? Math.sqrt((i + 0.5) / passes) * 1.7 : 0;
    o.l.position.copy(o.sun0).add(V.set(Math.cos(a) * r, Math.sin(a * 1.3) * r * 0.5, Math.sin(a) * r));
    if (passes > 1) o.cam.setViewOffset(W, H, ((i * 0.618) % 1) - 0.5, ((i * 0.414) % 1) - 0.5, W, H);
    R.clear();
    if (name !== 'pages') {
      o.g.scale.y = -1; o.l.position.y *= -1; R.render(o.s, o.cam);
      o.g.scale.y = 1; o.l.position.y *= -1; fade(o);
    }
    R.render(o.s, o.cam);
    ctx.globalAlpha = 1 / (i + 1);
    if (i) ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(R.domElement, 0, 0);
  }
  ctx.globalAlpha = 1;
  o.cam.clearViewOffset();
  return o.pts().map(k => {
    const v = k.v.clone().project(o.cam);
    return { x: (v.x + 1) * W / 2, y: (1 - v.y) * H / 2, k: k.k, n: k.n };
  });
}
