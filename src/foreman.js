import * as THREE from 'three';
import { N, isOpen, distances } from './maze.js';
import { TILE, toWorld, toTile, glowTexture, makeGlow } from './world.js';

const SIGHT = 24;

function buildBody() {
  const body = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 1 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xcfc6b8, roughness: 0.6, emissive: 0x2a2622 });
  const helmet = new THREE.MeshStandardMaterial({ color: 0x5a4a24, roughness: 0.5, metalness: 0.3 });
  const add = (geo, mat, x, y, z, parent = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; parent.add(m);
    return m;
  };
  add(new THREE.CylinderGeometry(0.24, 0.15, 0.95, 8), cloth, 0, 1.85, 0);
  add(new THREE.SphereGeometry(0.27, 10, 8), cloth, 0, 2.28, 0).scale.set(1.15, 0.5, 0.7);
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.25, 8), skin, 0, 2.45, 0);
  // Limbs hang from pivots at the hip and shoulder so they can swing.
  const limb = (x, y, len, r, mat) => {
    const p = new THREE.Group();
    p.position.set(x, y, 0); body.add(p);
    add(new THREE.CylinderGeometry(r, r * 0.7, len, 7), mat, 0, -len / 2, 0, p);
    return p;
  };
  const legs = [limb(-0.12, 1.42, 1.42, 0.085, cloth), limb(0.12, 1.42, 1.42, 0.085, cloth)];
  const arms = [limb(-0.31, 2.28, 1.45, 0.055, cloth), limb(0.31, 2.28, 1.45, 0.055, cloth)];
  for (const a of arms) for (let i = 0; i < 4; i++)
    add(new THREE.ConeGeometry(0.016, 0.42, 5), skin, (i - 1.5) * 0.035, -1.62, 0.01, a).rotation.x = Math.PI;

  const head = new THREE.Group();
  head.position.y = 2.68; body.add(head);
  add(new THREE.SphereGeometry(0.17, 20, 16), skin, 0, 0, 0, head).scale.set(0.88, 1.3, 0.92);
  add(new THREE.SphereGeometry(0.2, 16, 8, 0, 7, 0, 1.45), helmet, 0, 0.07, 0, head);
  add(new THREE.CylinderGeometry(0.215, 0.225, 0.02, 24), helmet, 0, 0.09, 0.02, head);
  const maw = add(new THREE.SphereGeometry(0.1, 14, 12), new THREE.MeshBasicMaterial({ color: 0x050000 }), 0, -0.05, 0.12, head);
  maw.scale.set(0.01, 0.01, 0.5);
  const lamp = makeGlow(glowTexture(), 0xbfd4c8, 0.55);
  lamp.position.set(0, 0.17, 0.24); head.add(lamp);
  return { body, head, legs, arms, maw, lamp };
}

/**
 * The Foreman. He is either gone, standing and watching, or hunting.
 * Each lantern lit makes him quicker to return, and faster.
 */
export class Foreman {
  constructor(scene, g) {
    Object.assign(this, buildBody());
    this.scene = scene;
    this.g = g;
    scene.add(this.body);
    this.pos = this.body.position;
    this.level = 0;
    this.stride = 0;
    this.vanish(14);
  }

  dispose() {
    this.scene.remove(this.body);
    this.body.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
  }

  get speed() { return 2.5 + this.level * 0.36; }

  vanish(delay = Math.max(4, 19 - this.level * 2.4) * (0.7 + Math.random() * 0.6)) {
    this.state = 'gone';
    this.timer = delay;
    this.stare = 0;
    this.next = null;
    this.body.visible = false;
  }

  /** Straight line through open tunnel? */
  sees(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), n = Math.ceil(d / 0.25);
    for (let i = 1; i < n; i++)
      if (!isOpen(this.g, toTile(a.x + (dx * i) / n), toTile(a.z + (dz * i) / n))) return false;
    return true;
  }

  appear(player, forward) {
    const near = Math.max(4, 7 - Math.floor(this.level / 2));
    const inSight = [], hidden = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const steps = this.dist[y * N + x];
      if (steps < near || steps > near + 5) continue;
      const p = { x: toWorld(x), z: toWorld(y) };
      const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
      if (!this.sees(player, p)) hidden.push(p);
      // Never pop into existence in front of the player.
      else if ((dx * forward.x + dz * forward.z) / d < 0.3) inSight.push(p);
    }
    const watch = inSight.length && Math.random() < 0.65;
    const pool = watch ? inSight : hidden;
    if (!pool.length) { this.timer = 1; return; }
    const p = pool[Math.floor(Math.random() * pool.length)];
    this.pos.set(p.x, 0, p.z);
    this.body.visible = true;
    // Before the first lantern he only ever watches.
    this.state = watch || this.level === 0 ? 'watch' : 'hunt';
    this.timer = this.state === 'watch' ? 9 : 14 + this.level * 2.5;
    this.lost = 0;
    this.next = null;
  }

  hunt() {
    this.state = 'hunt';
    this.timer = 14 + this.level * 2.5;
    this.lost = 0;
  }

  /** Returns events for this frame: distance, whether he is on screen, and any sounds to make. */
  update(dt, player, forward) {
    const tx = toTile(player.x), ty = toTile(player.z);
    if (tx !== this.tx || ty !== this.ty) {
      this.tx = tx; this.ty = ty;
      this.dist = distances(this.g, tx, ty);
    }
    const ev = { distance: Infinity, seen: false, step: false, alert: false, left: false };
    this.timer -= dt;
    if (this.state === 'gone') {
      if (this.timer <= 0) this.appear(player, forward);
      return ev;
    }

    const dx = this.pos.x - player.x, dz = this.pos.z - player.z;
    const d = ev.distance = Math.hypot(dx, dz);
    const los = this.sees(player, this.pos);
    ev.seen = los && d < SIGHT && (dx * forward.x + dz * forward.z) / d > 0.78;

    if (this.state === 'watch') {
      if (ev.seen) this.stare += dt;
      if (this.level === 0) {
        if (this.stare > 1.1 || d < 6 || this.timer < -20) { ev.left = true; this.vanish(25); }
      } else if (this.stare > 1.2 || d < 5 || this.timer <= 0) {
        this.hunt();
        ev.alert = true;
      }
    } else {
      this.lost = los ? 0 : this.lost + dt;
      if (this.timer <= 0 && this.lost > 2.5) { ev.left = true; this.vanish(); return ev; }
      ev.step = this.walk(dt, player, d, los);
    }

    this.body.rotation.y = Math.atan2(player.x - this.pos.x, player.z - this.pos.z);
    // Limbs, plus an occasional wrong little twitch of the head.
    const swing = this.state === 'hunt' ? Math.sin(this.stride * 2.4) * 0.45 : 0;
    this.legs[0].rotation.x = swing; this.legs[1].rotation.x = -swing;
    const reach = this.state === 'hunt' && d < 5 ? -1.4 * (1 - d / 5) : 0;
    this.arms[0].rotation.x = -swing * 0.6 + reach; this.arms[1].rotation.x = swing * 0.6 + reach;
    if (Math.random() < dt * 2) this.head.rotation.z = (Math.random() - 0.5) * 0.9;
    else this.head.rotation.z *= 1 - Math.min(1, dt * 5);
    return ev;
  }

  walk(dt, player, d, los) {
    let goal;
    if (los && d < TILE * 1.1) {
      goal = player;
      this.next = null;
    } else {
      if (!this.next) {
        const x = toTile(this.pos.x), y = toTile(this.pos.z);
        let best = Infinity;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const v = isOpen(this.g, x + a, y + b) ? this.dist[(y + b) * N + x + a] : -1;
          if (v >= 0 && v < best) { best = v; this.next = { x: toWorld(x + a), z: toWorld(y + b) }; }
        }
      }
      goal = this.next;
    }
    const gx = goal.x - this.pos.x, gz = goal.z - this.pos.z, gd = Math.hypot(gx, gz) || 1e-6;
    const move = Math.min(gd, this.speed * dt);
    this.pos.x += (gx / gd) * move;
    this.pos.z += (gz / gd) * move;
    if (goal === this.next && gd - move < 0.05) this.next = null;
    const before = Math.floor(this.stride / 1.3);
    this.stride += move;
    return Math.floor(this.stride / 1.3) !== before;
  }
}
