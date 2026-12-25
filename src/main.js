import * as THREE from 'three';
import { generateMine, isOpen, LANTERNS } from './maze.js';
import { buildWorld, toWorld, toTile, TILE } from './world.js';
import { Foreman } from './foreman.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const EYE = 1.65, RADIUS = 0.62, WALK = 3.3, RUN = 5.5;
const DEATHS = {
  caught: ['Your shift has been extended. Indefinitely.', 'He just wanted to check your timesheet.', 'You have been promoted to decoration.', 'Personal space: violated.'],
  stared: ['We told you not to look at him.', 'It turns out he does have a face. Yours.', 'Staring is rude. So is what he did next.'],
};

// ---------- Rendering ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x000000, 0.055);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 80);
camera.rotation.order = 'YXZ';
scene.add(camera, new THREE.AmbientLight(0x8090a8, 0.24));
const lamp = new THREE.SpotLight(0xffe9c8, 0, 32, 0.74, 0.7, 1.35);
lamp.position.set(0.12, 0.28, 0);
lamp.target.position.set(0, -0.1, -6);
lamp.castShadow = true;
lamp.shadow.mapSize.set(1024, 1024);
lamp.shadow.camera.near = 0.2;
lamp.shadow.bias = -0.002;
camera.add(lamp, lamp.target);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Film grain, which thickens into full static when he is on screen.
const grain = $('grain'), gctx = grain.getContext('2d');
const frame = gctx.createImageData(grain.width, grain.height);
let grainClock = 0;
function drawGrain(dt, amount) {
  const calm = $('calm').checked;
  grain.style.opacity = 0.07 + amount * (calm ? 0.6 : 0.88);
  if ((grainClock += dt) < (calm ? 0.25 : 0.045)) return;
  grainClock = 0;
  const px = new Uint32Array(frame.data.buffer);
  for (let i = 0; i < px.length; i++) { const v = Math.random() * 200 | 0; px[i] = 0xff000000 | v << 16 | v << 8 | v; }
  gctx.putImageData(frame, 0, 0);
}

// ---------- Input ----------
const keys = new Set();
const touch = { move: null, look: null, x: 0, y: 0 };
let yaw = 0, pitch = 0, dragging = false;
const look = (dx, dy, k = 0.0022) => {
  if (state !== 'playing') return;
  yaw -= dx * k;
  pitch = clamp(pitch - dy * k, -1.3, 1.3);
};
addEventListener('keydown', (e) => {
  if (state === 'playing' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') pauseGame();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') { dragging = true; if (state === 'playing') lockPointer(); return; }
  canvas.setPointerCapture(e.pointerId);
  const slot = e.clientX < innerWidth * 0.45 ? 'move' : 'look';
  if (!touch[slot]) touch[slot] = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch') {
    if (document.pointerLockElement || dragging) look(e.movementX, e.movementY);
    return;
  }
  if (touch.move?.id === e.pointerId) {
    touch.x = clamp((e.clientX - touch.move.x) / 55, -1, 1);
    touch.y = clamp((e.clientY - touch.move.y) / 55, -1, 1);
  } else if (touch.look?.id === e.pointerId) {
    look(e.clientX - touch.look.x, e.clientY - touch.look.y, 0.006);
    touch.look.x = e.clientX; touch.look.y = e.clientY;
  }
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => {
  dragging = false;
  if (touch.move?.id === e.pointerId) { touch.move = null; touch.x = touch.y = 0; }
  if (touch.look?.id === e.pointerId) touch.look = null;
});
const isTouch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', isTouch);
// If the browser refuses pointer lock, dragging the mouse still works.
function lockPointer() {
  if (isTouch || document.pointerLockElement) return;
  try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* drag to look */ }
}
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pauseGame(); });

// ---------- Game state ----------
let state = 'menu'; // menu | playing | paused | dying | over
let world, foreman, mine, run;
const player = new THREE.Vector3();
const forward = new THREE.Vector3();

function newRun() {
  world?.dispose();
  foreman?.dispose();
  mine = generateMine();
  world = buildWorld(scene, mine);
  foreman = new Foreman(scene, mine.g);
  player.set(toWorld(mine.start.x), EYE, toWorld(mine.start.y));
  yaw = pitch = 0;
  run = { time: 0, lit: 0, stamina: 1, tired: false, battery: 1, static: 0, stride: 0, beat: 0, tap: 9, ambient: 6, hint: 0, flicker: 0, deathClock: 0, cause: '' };
  $('lanterns').innerHTML = '<i></i>'.repeat(LANTERNS);
  updateLanternHud();
}

function updateLanternHud() {
  [...$('lanterns').children].forEach((el, i) => el.classList.toggle('lit', i < run.lit));
  $('lanterns').setAttribute('aria-label', `${run.lit} of ${LANTERNS} lanterns lit`);
}

let messageTimer, captionTimer;
function message(text, ms = 4200) {
  $('message').textContent = text;
  $('message').classList.add('show');
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => $('message').classList.remove('show'), ms);
}

/** Subtitle for a sound, with a direction when it comes from somewhere. */
function caption(text, at) {
  if (!$('captions').checked) return;
  if (at) {
    const a = Math.atan2(at.x - player.x, -(at.z - player.z)) + yaw;
    const s = Math.sin(a), c = Math.cos(a);
    text += c > 0.75 ? ' ↑ ahead' : c < -0.75 ? ' ↓ behind you' : s > 0 ? ' → right' : ' ← left';
  }
  $('caption').textContent = `[ ${text} ]`;
  $('caption').classList.add('show');
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => $('caption').classList.remove('show'), 2200);
}

const show = (id) => { for (const s of ['menu', 'pause', 'end']) $(s).hidden = s !== id; };

function play() {
  audio.start();
  newRun();
  state = 'playing';
  show(null);
  document.body.classList.add('in-game');
  lockPointer();
  message('The lift is dead. Light six lanterns to wake it.', 5500);
  setTimeout(() => { if (state === 'playing' && run.time < 9) message('Follow the tapping.'); }, 6500);
}
function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  keys.clear();
  audio.pause();
  show('pause');
  document.exitPointerLock?.();
}
function resume() {
  state = 'playing';
  audio.start();
  show(null);
  lockPointer();
}
$('play').onclick = $('again').onclick = play;
$('resume').onclick = resume;
$('volume').oninput = (e) => audio.setVolume(e.target.value / 100);
$('calm').checked = matchMedia('(prefers-reduced-motion: reduce)').matches;

function die(cause) {
  state = 'dying';
  run.cause = cause;
  run.deathClock = 0;
  audio.play('scream');
  $('message').classList.remove('show');
  $('caption').classList.remove('show');
  // Put him in open space just in front of the camera.
  const d = 0.85;
  foreman.body.visible = true;
  foreman.pos.set(player.x + forward.x * d, EYE - 2.66, player.z + forward.z * d);
  foreman.body.rotation.y = Math.atan2(-forward.x, -forward.z);
  foreman.head.rotation.z = 0;
  foreman.lamp.visible = false;
  for (const a of foreman.arms) a.rotation.x = -1.9;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function finish(won) {
  state = 'over';
  document.exitPointerLock?.();
  document.body.classList.remove('in-game');
  let best = null;
  try {
    best = Number(localStorage.getItem('lob-best')) || null;
    if (won && (!best || run.time < best)) { best = run.time; localStorage.setItem('lob-best', best); }
  } catch { /* storage blocked: no best time */ }
  $('end').classList.toggle('won', won);
  $('end-title').textContent = won ? 'You made it up' : 'Lights out';
  $('end-text').textContent = won ? 'Fresh air. Daylight. And one extra set of footprints, right behind yours.' : pick(DEATHS[run.cause]);
  $('end-stats').textContent = `Lanterns ${run.lit}/${LANTERNS}  ·  Time ${clock(run.time)}${best ? `  ·  Best escape ${clock(best)}` : ''}`;
  $('again').textContent = won ? 'Go back down' : 'Try again';
  show('end');
  audio.ambience(0, 0);
}

// ---------- Per-frame simulation ----------
function movePlayer(dt) {
  const on = (...c) => c.some((k) => keys.has(k));
  let mx = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + touch.x;
  let mz = (on('KeyS', 'ArrowDown') ? 1 : 0) - (on('KeyW', 'ArrowUp') ? 1 : 0) + touch.y;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const moving = len > 0.15;
  const wants = moving && (on('ShiftLeft', 'ShiftRight') || Math.hypot(touch.x, touch.y) > 0.97);
  if (run.stamina <= 0 && !run.tired) { run.tired = true; caption('you gasp for breath'); }
  if (run.stamina > 0.35) run.tired = false;
  const running = wants && !run.tired;
  run.stamina = clamp(run.stamina + dt * (running ? -0.19 : moving ? 0.11 : 0.2), 0, 1);
  if (!moving) return;

  const v = (running ? RUN : WALK) * dt, s = Math.sin(yaw), c = Math.cos(yaw);
  player.x += (mx * c + mz * s) * v;
  player.z += (-mx * s + mz * c) * v;
  // Push out of any rock tile we overlap.
  const tx = toTile(player.x), ty = toTile(player.z);
  for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
    if (isOpen(mine.g, x, y)) continue;
    const nx = clamp(player.x, x * TILE, (x + 1) * TILE), nz = clamp(player.z, y * TILE, (y + 1) * TILE);
    const dx = player.x - nx, dz = player.z - nz, d = Math.hypot(dx, dz);
    if (d > 0 && d < RADIUS) { player.x = nx + (dx / d) * RADIUS; player.z = nz + (dz / d) * RADIUS; }
  }
  const step = Math.floor(run.stride / 1.7);
  run.stride += v * Math.min(1, len);
  if (Math.floor(run.stride / 1.7) !== step) audio.play('footstep', null, running);
}

function updateLanterns(dt) {
  const near = (p) => Math.hypot(p.x - player.x, p.z - player.z);
  let closest = null;
  for (const l of world.lanterns) {
    if (l.lit) { l.light.intensity = 9 + Math.sin(run.time * 9 + l.x) * 0.9; continue; }
    if (near(l.pos) < 1.7) {
      world.light(l);
      run.lit++;
      run.battery = Math.min(1, run.battery + 0.5);
      foreman.level = run.lit;
      // Fresh light drives him off for a moment, then he comes looking.
      foreman.vanish(Math.max(6, 13 - run.lit) + Math.random() * 3);
      audio.play('ignite');
      updateLanternHud();
      const left = LANTERNS - run.lit;
      if (left === 0) message('The lift is awake. So is he. RUN.', 6000);
      else if (run.lit === 1) message("Somebody else saw that light. Don't look at him.", 5000);
      else message(left === 1 ? 'One more.' : `${left} left. He is getting faster.`);
      run.tap = 5;
    } else if (!closest || near(l.pos) < near(closest)) closest = l.pos;
  }
  if ((run.tap -= dt) <= 0) {
    if (closest) { audio.play('tapping', closest); caption('tapping', closest); run.tap = 6; }
    else { audio.play('bell', world.lift.pos); caption('lift bell', world.lift.pos); run.tap = 3; }
  }

  const powered = run.lit === LANTERNS;
  world.lift.light.intensity = powered ? 26 : 0;
  world.lift.halo.scale.setScalar(powered ? 1.6 : 0.01);
  if (toTile(player.x) === mine.lift.x && toTile(player.z) === mine.lift.y) {
    if (powered) { audio.play('escape'); finish(true); }
    else if (run.time > run.hint) {
      run.hint = run.time + 6;
      message(`No power. ${LANTERNS - run.lit} lantern${LANTERNS - run.lit > 1 ? 's' : ''} still dark.`);
    }
  }
}

function updateForeman(dt) {
  // Dawdling at the start is not a safe strategy.
  if (run.time > 100) foreman.level = Math.max(foreman.level, 1);
  const ev = foreman.update(dt, player, forward);
  if (ev.step) {
    audio.play('heavyStep', foreman.pos);
    if (ev.distance < 14 && Math.random() < 0.4) caption('heavy footsteps', foreman.pos);
  }
  if (ev.alert) { audio.play('alert'); caption('he has noticed you'); run.flicker = 0.8; }
  if (ev.left) { audio.play('vanish'); run.flicker = 0.5; }
  if (ev.seen) run.static += dt * (0.1 + 0.5 * Math.max(0, 1 - ev.distance / 20));
  else run.static -= dt * 0.28;
  run.static = clamp(run.static, 0, 1);

  if (ev.distance < 1.15) die('caught');
  else if (run.static >= 1) die('stared');

  const fear = clamp(1 - ev.distance / 20, 0, 1);
  if ((run.beat -= dt) <= 0) {
    if (fear > 0.05) audio.play('heartbeat', null, 0.15 + fear * 0.75);
    run.beat = 1.15 - fear * 0.65;
  }
  audio.ambience(Math.max(fear, run.lit / LANTERNS * 0.5), run.static);
  return fear;
}

function ambientScares(dt) {
  if ((run.ambient -= dt) > 0) return;
  run.ambient = 5 + Math.random() * 11;
  const a = Math.random() * 7, r = 4 + Math.random() * 8;
  const at = { x: player.x + Math.cos(a) * r, z: player.z + Math.sin(a) * r };
  const roll = Math.random();
  if (roll < 0.55) audio.play('drip', at);
  else if (roll < 0.8) { audio.play('rumble', at); caption('the mine groans'); }
  else {
    const behind = { x: player.x - forward.x * 1.5, z: player.z - forward.z * 1.5 };
    audio.play('whisper', behind); caption('whispering', behind); run.flicker = 0.35;
  }
}

function updateLamp(dt, fear) {
  run.battery = Math.max(0, run.battery - dt / 170);
  run.flicker = Math.max(0, run.flicker - dt);
  let level = 0.28 + 0.72 * Math.min(1, run.battery * 2.2);
  const shaky = run.flicker > 0 || Math.random() < fear * 0.16;
  if (shaky) level *= $('calm').checked ? 0.6 : 0.1 + Math.random() * 0.6;
  // Ease back up, so a flicker reads as a failing bulb rather than a strobe.
  const target = 85 * level;
  lamp.intensity += (target - lamp.intensity) * Math.min(1, dt * (target < lamp.intensity ? 22 : 9));
}

function updateCamera() {
  const bob = Math.sin((run.stride / 1.7) * Math.PI * 2);
  camera.position.set(player.x, EYE + bob * 0.045, player.z);
  camera.rotation.set(pitch, yaw, Math.sin((run.stride / 1.7) * Math.PI) * 0.006);
}

function tick(dt) {
  if (state === 'playing') {
    run.time += dt;
    movePlayer(dt);
    forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    updateLanterns(dt);
    if (state === 'playing') {
      ambientScares(dt);
      updateLamp(dt, updateForeman(dt));
    }
    updateCamera();
    audio.listen(player, forward);
    $('stamina').style.transform = `scaleX(${run.stamina})`;
    $('stamina').classList.toggle('tired', run.tired);
    $('stamina-bar').style.opacity = run.stamina < 0.99 ? 1 : 0;
    $('battery').style.transform = `scaleX(${run.battery})`;
    $('battery').classList.toggle('tired', run.battery < 0.25);
    drawGrain(dt, run.static);
  } else if (state === 'dying') {
    const t = (run.deathClock += dt), k = $('calm').checked ? 0.15 : 1;
    const open = clamp((t - 0.1) / 0.35, 0.01, 1);
    foreman.maw.scale.set(open * 0.8, open * 1.5, 0.7);
    foreman.pos.x += (player.x + forward.x * (0.85 - t * 0.3) - foreman.pos.x) * Math.min(1, dt * 12);
    foreman.pos.z += (player.z + forward.z * (0.85 - t * 0.3) - foreman.pos.z) * Math.min(1, dt * 12);
    camera.position.set(player.x, EYE, player.z);
    camera.rotation.set((Math.random() - 0.5) * 0.07 * k, yaw + (Math.random() - 0.5) * 0.07 * k, (Math.random() - 0.5) * 0.14 * k);
    lamp.intensity = 5;
    drawGrain(dt, clamp(t - 0.7, 0.12, 1));
    if (t > 1.5) finish(false);
  } else if (state === 'menu') {
    // Idle on the title screen, looking slowly around the tunnel.
    run.time += dt;
    yaw = Math.sin(run.time * 0.25) * 0.22;
    updateCamera();
    lamp.intensity = 40 + Math.sin(run.time * 1.7) * 6;
    drawGrain(dt, 0.02);
  }
}

newRun();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
  if (state !== 'paused' && state !== 'over') renderer.render(scene, camera);
});

// Open the page with #debug to poke at the game from the console.
if (location.hash === '#debug') window.game = {
  tick, player, die, get run() { return run; }, get mine() { return mine; }, get foreman() { return foreman; },
  get world() { return world; }, get state() { return state; }, turn(a) { yaw = a; }, get lamp() { return lamp; },
  render: () => renderer.render(scene, camera),
};
