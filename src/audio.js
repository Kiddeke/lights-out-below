// Every sound is synthesised here; there are no audio files.
let ctx, master, noise, drone, hiss, hissGain;
let volume = 0.8;

export function start() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const limiter = ctx.createDynamicsCompressor();
  limiter.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(limiter);

  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // Drone: detuned low oscillators through a slowly breathing filter.
  drone = ctx.createGain();
  drone.gain.value = 0;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 160;
  const lfo = ctx.createOscillator(), lfoAmt = ctx.createGain();
  lfo.frequency.value = 0.07; lfoAmt.gain.value = 70;
  lfo.connect(lfoAmt).connect(lp.frequency); lfo.start();
  for (const f of [41, 43.6, 61.7]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = f;
    o.connect(lp); o.start();
  }
  lp.connect(drone).connect(master);

  hiss = ctx.createBufferSource();
  hiss.buffer = noise; hiss.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.4;
  hissGain = ctx.createGain(); hissGain.gain.value = 0;
  hiss.connect(bp).connect(hissGain).connect(master); hiss.start();
}

export const pause = () => ctx?.suspend();
export function setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }

export function ambience(tension, stat) {
  if (!ctx) return;
  drone.gain.setTargetAtTime(0.1 + tension * 0.16, ctx.currentTime, 0.4);
  hissGain.gain.setTargetAtTime(stat * stat * 0.55, ctx.currentTime, 0.05);
}

export function listen(p, f) {
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
    l.forwardX.value = f.x; l.forwardY.value = 0; l.forwardZ.value = f.z;
  } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, 0, f.z, 0, 1, 0); }
}

// Sounds go straight to master, or through a 3D panner when given a position.
function output(at, reach = 6) {
  if (!at) return master;
  const p = ctx.createPanner();
  p.panningModel = 'HRTF'; p.refDistance = reach; p.rolloffFactor = 1.3;
  p.positionX.value = at.x; p.positionY.value = 1.4; p.positionZ.value = at.z;
  p.connect(master);
  return p;
}

function tone(out, { f, to = f, len, vol, type = 'sine', delay = 0, attack = 0.005 }) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
}

function burst(out, { f, to = f, len, vol, q = 1, type = 'lowpass', delay = 0, attack = 0.005 }) {
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, t);
  b.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.05);
}

const sfx = {
  footstep(_, run) { burst(master, { f: 500 + Math.random() * 300, to: 120, len: 0.13, vol: run ? 0.28 : 0.15 }); },
  heavyStep(at) {
    const o = output(at, 5);
    tone(o, { f: 75, to: 32, len: 0.3, vol: 1 });
    burst(o, { f: 1900, to: 700, len: 0.35, vol: 0.22, type: 'bandpass', q: 5, delay: 0.12, attack: 0.08 });
  },
  tapping(at) {
    const o = output(at, 9);
    for (const d of [0, 0.32, 0.64]) {
      tone(o, { f: 1750, to: 1500, len: 0.22, vol: 0.45, type: 'triangle', delay: d });
      tone(o, { f: 3170, len: 0.12, vol: 0.15, delay: d });
    }
  },
  bell(at) {
    const o = output(at, 22);
    for (const [f, v] of [[660, 0.4], [1325, 0.2], [1980, 0.1]]) tone(o, { f, len: 1.6, vol: v });
  },
  heartbeat(_, v) {
    tone(master, { f: 62, to: 40, len: 0.16, vol: v });
    tone(master, { f: 54, to: 36, len: 0.18, vol: v * 0.8, delay: 0.22 });
  },
  ignite() {
    burst(master, { f: 400, to: 2600, len: 0.5, vol: 0.35, type: 'bandpass', attack: 0.1 });
    [220, 261.6, 311.1].forEach((f, i) => tone(master, { f, len: 1.8, vol: 0.13, type: 'triangle', delay: 0.15 + i * 0.14 }));
  },
  alert() {
    for (const f of [466, 493, 523, 698]) tone(master, { f, to: f * 1.06, len: 1.3, vol: 0.13, type: 'sawtooth' });
    tone(master, { f: 58, to: 29, len: 1.4, vol: 0.8 });
  },
  vanish() { burst(master, { f: 3000, to: 90, len: 0.9, vol: 0.3, type: 'bandpass', attack: 0.3 }); },
  drip(at) { tone(output(at, 5), { f: 900, to: 1900, len: 0.07, vol: 0.3 }); },
  rumble(at) { burst(output(at, 12), { f: 130, to: 45, len: 2.6, vol: 0.9, attack: 0.5 }); },
  whisper(at) {
    const o = output(at, 3);
    for (let i = 0; i < 5; i++)
      burst(o, { f: 1500 + Math.random() * 2200, len: 0.12 + Math.random() * 0.15, vol: 0.35, type: 'bandpass', q: 4, delay: i * 0.17, attack: 0.05 });
  },
  scream() {
    for (const f of [311, 440, 587, 831]) tone(master, { f, to: f * 2.3, len: 1.2, vol: 0.2, type: 'sawtooth', attack: 0.02 });
    burst(master, { f: 2400, to: 700, len: 1.3, vol: 0.8, type: 'bandpass', q: 0.7 });
    tone(master, { f: 90, to: 28, len: 1.4, vol: 0.9 });
  },
  escape() {
    burst(master, { f: 200, to: 900, len: 4, vol: 0.3, attack: 1 });
    [196, 246.9, 293.7, 392].forEach((f, i) => tone(master, { f, len: 3.4, vol: 0.15, type: 'triangle', delay: 0.3 + i * 0.35, attack: 0.1 }));
  },
};

export function play(name, at, arg) { if (ctx) sfx[name](at, arg); }
