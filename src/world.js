import * as THREE from 'three';
import { N, isOpen } from './maze.js';

export const TILE = 3.2;
export const HEIGHT = 3.5;
export const toWorld = (t) => (t + 0.5) * TILE;
export const toTile = (w) => Math.floor(w / TILE);

const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
};

function rockTexture() {
  return canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#6f665c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const r = 2 + Math.random() ** 3 * 46, x = Math.random() * w, y = Math.random() * h;
      const v = 40 + Math.random() * 110;
      c.fillStyle = `rgba(${v + 8},${v},${v - 10},${0.05 + Math.random() * 0.12})`;
      // Draw wrapped so the texture tiles.
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        if (x + ox < -r || x + ox > w + r || y + oy < -r || y + oy > h + r) continue;
        c.beginPath(); c.ellipse(x + ox, y + oy, r, r * 0.55, r, 0, 7); c.fill();
      }
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = Math.random() < 0.6 ? 'rgba(10,8,6,.35)' : 'rgba(210,195,170,.16)';
      c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
  });
}

const woodTexture = () => canvasTexture(128, 256, (c, w, h) => {
  c.fillStyle = '#5b4630'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 240; i++) {
    c.fillStyle = `rgba(${Math.random() < 0.5 ? '20,12,6' : '140,110,75'},${Math.random() * 0.25})`;
    c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 30 + Math.random() * 120);
  }
});

// One continuous displacement field, so walls, floor and roof always meet.
const wobble = (x, y, z, s) =>
  Math.sin(x * 1.7 + s + Math.sin(z * 1.3 + s)) * 0.5 +
  Math.sin(y * 2.3 + x * 0.9 + s * 2) * 0.3 +
  Math.sin(z * 3.1 + y * 1.9 + s * 3) * 0.35;

function rockGeometry(g) {
  const pos = [], uv = [];
  const S = 5;
  const vertex = (x, y, z) => {
    const amp = 0.05 + 0.2 * Math.min(1, y / 1.2);
    pos.push(x + wobble(x, y, z, 1) * amp, y + wobble(x, y, z, 4) * amp, z + wobble(x, y, z, 7) * amp);
  };
  // Quad patch from origin o along axes u and v, wound so u x v faces the tunnel.
  const patch = (o, u, v, uvOf) => {
    const at = (i, j) => [0, 1, 2].map((k) => o[k] + (u[k] * i) / S + (v[k] * j) / S);
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      for (const p of [a, b, c, a, c, d]) { vertex(...p); uv.push(...uvOf(p)); }
    }
  };
  const T = TILE, H = HEIGHT, k = 0.3;
  const flat = (p) => [p[0] * k, p[2] * k];
  const alongX = (p) => [p[0] * k, p[1] * k];
  const alongZ = (p) => [p[2] * k, p[1] * k];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!isOpen(g, x, y)) continue;
    const X = x * T, Z = y * T;
    patch([X, 0, Z], [0, 0, T], [T, 0, 0], flat);
    patch([X, H, Z], [T, 0, 0], [0, 0, T], flat);
    if (!isOpen(g, x, y - 1)) patch([X, 0, Z], [T, 0, 0], [0, H, 0], alongX);
    if (!isOpen(g, x, y + 1)) patch([X + T, 0, Z + T], [-T, 0, 0], [0, H, 0], alongX);
    if (!isOpen(g, x - 1, y)) patch([X, 0, Z + T], [0, 0, -T], [0, H, 0], alongZ);
    if (!isOpen(g, x + 1, y)) patch([X + T, 0, Z], [0, 0, T], [0, H, 0], alongZ);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

const SIGNS = [
  ['DAYS SINCE LAST', 'INCIDENT:', '0'],
  ["DON'T LOOK", 'AT HIM'],
  ['SAFETY FIRST', '(TOO LATE)'],
  ['HE COUNTS', 'THE LANTERNS'],
  ['EMPLOYEE', 'OF THE MONTH:', '(NO FACE)'],
  ['LUNCH ROOM', '← CLOSED →', 'FOREVER'],
  ['HARD HATS', 'WILL NOT HELP'],
  ['THE FOREMAN', 'NEVER', 'CLOCKED OUT'],
];

const signTexture = (lines) => canvasTexture(512, 320, (c, w, h) => {
  c.fillStyle = '#b9a988'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#2a1a12'; c.lineWidth = 10; c.strokeRect(16, 16, w - 32, h - 32);
  c.fillStyle = '#2a1a12'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const step = (h - 70) / lines.length;
  lines.forEach((l, i) => {
    c.font = `900 ${Math.min(74, step * 0.85)}px Impact, "Arial Narrow", sans-serif`;
    c.fillText(l, w / 2, 35 + step * (i + 0.5), w - 70);
  });
  for (let i = 0; i < 60; i++) {
    c.fillStyle = `rgba(40,22,10,${Math.random() * 0.2})`;
    c.beginPath(); c.arc(Math.random() * w, Math.random() * h, Math.random() * 50, 0, 7); c.fill();
  }
});

export const glowTexture = () => canvasTexture(64, 64, (c) => {
  const r = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.2, 'rgba(255,255,255,.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = r; c.fillRect(0, 0, 64, 64);
});

const box = (parent, mat, w, h, d, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};

export const makeGlow = (map, color, size) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
  }));
  s.scale.setScalar(size);
  return s;
};

export function buildWorld(scene, mine) {
  const root = new THREE.Group();
  scene.add(root);
  const { g } = mine;
  const rock = rockTexture();
  const rockMat = new THREE.MeshStandardMaterial({ map: rock, bumpMap: rock, bumpScale: 3, roughness: 0.95, flatShading: true });
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.55, metalness: 0.6 });

  const cave = new THREE.Mesh(rockGeometry(g), rockMat);
  cave.receiveShadow = true;
  root.add(cave);

  // Timber props and rails on straight tunnel tiles; signs on spare walls.
  const signs = [...SIGNS].sort(() => Math.random() - 0.5);
  const lanternAt = new Set(mine.lanterns.map((l) => `${l.x},${l.y}`));
  for (let y = 0; y < N - 1; y++) for (let x = 0; x < N; x++) {
    if (!isOpen(g, x, y)) continue;
    const ns = isOpen(g, x, y - 1) && isOpen(g, x, y + 1);
    const ew = isOpen(g, x - 1, y) && isOpen(g, x + 1, y);
    if (ns === ew) continue;
    const straightNS = ns && !isOpen(g, x - 1, y) && !isOpen(g, x + 1, y);
    const straightEW = ew && !isOpen(g, x, y - 1) && !isOpen(g, x, y + 1);
    if (!straightNS && !straightEW) continue;
    const t = new THREE.Group();
    t.position.set(toWorld(x), 0, toWorld(y));
    if (straightEW) t.rotation.y = Math.PI / 2;
    root.add(t);
    if (Math.random() < 0.5) {
      const lean = (Math.random() - 0.5) * 0.12;
      box(t, wood, 0.24, 3.2, 0.24, -1.3, 1.6, 0).rotation.z = lean;
      box(t, wood, 0.24, 3.2, 0.24, 1.3, 1.6, 0).rotation.z = -lean;
      box(t, wood, 3, 0.26, 0.28, 0, 3.05, 0).rotation.z = lean / 2;
    } else if (signs.length && Math.random() < 0.4 && !lanternAt.has(`${x},${y}`)) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.85),
        new THREE.MeshStandardMaterial({ map: signTexture(signs.pop()), roughness: 1 }));
      const side = Math.random() < 0.5 ? 1 : -1;
      s.position.set(side * 1.27, 1.7, 0);
      s.rotation.set(0, -side * Math.PI / 2, (Math.random() - 0.5) * 0.15, 'YXZ');
      t.add(s);
    }
    if ((x + y) % 5 < 3) {
      for (const rx of [-0.45, 0.45]) box(t, iron, 0.07, 0.09, TILE, rx, 0.12, 0);
      for (let i = 0; i < 4; i++) box(t, wood, 1.3, 0.08, 0.2, 0, 0.06, -1.2 + i * 0.8);
    }
  }

  const glow = glowTexture();

  // Lanterns, each on a crate against a wall.
  const glassOff = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xff5a14, emissiveIntensity: 0.5, roughness: 0.2 });
  const lanterns = mine.lanterns.map(({ x, y }) => {
    const o = new THREE.Group();
    const wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => !isOpen(g, x + a, y + b)) || [0, 0];
    o.position.set(toWorld(x) + wall[0] * 0.85, 0, toWorld(y) + wall[1] * 0.85);
    o.rotation.y = wall[0] ? Math.PI / 2 : 0;
    box(o, wood, 0.75, 0.7, 0.65, 0, 0.35, 0);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.3, 10), glassOff.clone());
    glass.position.y = 0.95;
    o.add(glass);
    const cyl = (r1, r2, h, py) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 10), iron);
      m.position.y = py; o.add(m);
    };
    cyl(0.17, 0.2, 0.1, 0.75);
    cyl(0.06, 0.18, 0.14, 1.16);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 6, 16), iron);
    ring.position.y = 1.32; o.add(ring);
    const halo = makeGlow(glow, 0xff7a2a, 0.7);
    halo.position.y = 0.95; o.add(halo);
    // Lights stay in the scene at zero intensity so lighting one never recompiles shaders.
    const light = new THREE.PointLight(0xff9a45, 0, 11, 1.8);
    light.position.y = 1.7; o.add(light);
    root.add(o);
    return { x, y, pos: o.position, glass, halo, light, lit: false };
  });

  // The lift cage.
  const cage = new THREE.Group();
  cage.position.set(toWorld(mine.lift.x), 0, toWorld(mine.lift.y));
  box(cage, iron, 2.4, 0.1, 2.4, 0, 0.12, 0);
  box(cage, iron, 2.4, 0.1, 2.4, 0, 2.9, 0);
  for (const cx of [-1.15, 1.15]) for (const cz of [-1.15, 1.15]) box(cage, iron, 0.1, 2.8, 0.1, cx, 1.5, cz);
  for (let i = 0; i < 8; i++) box(cage, iron, 0.03, 2.8, 0.03, -1 + i * 0.285, 1.5, 1.15);
  const liftLight = new THREE.PointLight(0x9fffc0, 0, 16, 1.6);
  liftLight.position.set(0, 2.5, 0);
  const liftHalo = makeGlow(glow, 0x7dffae, 0.01);
  liftHalo.position.set(0, 2.6, -1.2);
  cage.add(liftLight, liftHalo);
  root.add(cage);

  return {
    lanterns,
    lift: { pos: cage.position, light: liftLight, halo: liftHalo },
    light(l) {
      l.lit = true;
      l.glass.material.color.set(0xffd9a0);
      l.glass.material.emissive.set(0xffa040);
      l.glass.material.emissiveIntensity = 2;
      l.halo.scale.setScalar(1.7);
      l.light.intensity = 9;
    },
    dispose() {
      scene.remove(root);
      root.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
        if (o.isLight) o.dispose();
      });
    },
  };
}
