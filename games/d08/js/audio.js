// やさしい音（すべて WebAudio で合成。外部ファイルなし）
// 最初のタップで unlock() を呼ぶと必ず鳴り始める。

let ctx = null;
let master = null;
let comp = null;
let noiseBuf = null;
let ocean = null; // { gain, filter }
let unlocked = false;

const now = () => (ctx ? ctx.currentTime : 0);

function makeNoise(seconds = 2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // ピンクっぽいノイズ（耳にやさしい）
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
  }
  return buf;
}

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* noop */ }
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.25;
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = makeNoise(3);
      startOcean();
    }
    if (ctx.state !== 'running' || !unlocked) {
      // iOS 用：動き出すまで、操作のたびに resume と無音バッファで起こす
      ctx.resume();
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
      unlocked = true;
    }
  } catch (e) { /* 音が出せなくても遊べる */ }
}

export function ready() { return !!ctx && ctx.state === 'running'; }
export function state() { return ctx ? ctx.state : 'none'; }

export function suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); }
export function resume() { if (ctx && unlocked) ctx.resume(); }

function env(g, t, a, peak, hold, rel) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
}

function tone({ f = 440, type = 'sine', t = now(), a = 0.01, hold = 0, rel = 0.4, vol = 0.1, f2 = null, glide = 0.1, lp = null, dest = master, detune = 0 }) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (detune) o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + glide);
  const g = ctx.createGain();
  let node = o;
  if (lp) {
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass'; fl.frequency.value = lp;
    o.connect(fl); node = fl;
  }
  node.connect(g); g.connect(dest);
  env(g, t, a, vol, hold, rel);
  o.start(t); o.stop(t + a + hold + rel + 0.05);
}

function noise({ t = now(), dur = 0.3, vol = 0.1, type = 'bandpass', f = 1500, q = 1, a = 0.005, f2 = null, dest = master }) {
  if (!ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const fl = ctx.createBiquadFilter();
  fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  s.connect(fl); fl.connect(g); g.connect(dest);
  env(g, t, a, vol, 0, dur);
  s.start(t, Math.random() * 2); s.stop(t + a + dur + 0.05);
}

// ---- 海のざわざわ（ずっと小さく流れる） ----
function startOcean() {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 0.4;
  const g = ctx.createGain(); g.gain.value = 0.0;
  s.connect(f); f.connect(g); g.connect(master);
  s.start();
  g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2.5);
  ocean = { gain: g, filter: f };
}

// 波打ち際の満ち引きに合わせて、ざわーっと少し大きくなる（0..1）
export function setSurf(k) {
  if (!ocean) return;
  const t = now();
  ocean.gain.gain.setTargetAtTime(0.035 + 0.075 * k, t, 0.25);
  ocean.filter.frequency.setTargetAtTime(420 + 700 * k, t, 0.3);
}

// ---- 効果音 ----
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];

export function splash(size = 1) {
  if (!ctx) return;
  const t = now();
  tone({ f: 700 + Math.random() * 200, f2: 190, glide: 0.12, t, a: 0.004, rel: 0.16, vol: 0.10 * size, type: 'sine' });
  noise({ t: t + 0.01, dur: 0.28 * size, vol: 0.06 * size, f: 1800, q: 0.7, f2: 700 });
}

export function plip(pitch = 1) {
  if (!ctx) return;
  const t = now();
  tone({ f: 900 * pitch, f2: 360 * pitch, glide: 0.07, t, a: 0.003, rel: 0.09, vol: 0.035 });
}

export function sand() {
  if (!ctx) return;
  const t = now();
  noise({ t, dur: 0.14, vol: 0.06, f: 2600, q: 0.6, f2: 1200 });
  noise({ t: t + 0.06, dur: 0.1, vol: 0.035, f: 3400, q: 0.8 });
}

export function sandScratch() {
  if (!ctx) return;
  noise({ dur: 0.09, vol: 0.022, f: 3000 + Math.random() * 800, q: 0.9 });
}

export function bell(pitch = 1) {
  if (!ctx) return;
  const t = now();
  const base = 392 * pitch;
  // かーん（ブイの鐘）：FM でやわらかく
  const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = base;
  const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = base * 2.76;
  const mg = ctx.createGain(); mg.gain.setValueAtTime(base * 1.6, t); mg.gain.exponentialRampToValueAtTime(base * 0.05, t + 1.6);
  mod.connect(mg); mg.connect(car.frequency);
  const g = ctx.createGain(); car.connect(g); g.connect(master);
  env(g, t, 0.006, 0.12, 0, 2.6);
  car.start(t); mod.start(t); car.stop(t + 2.8); mod.stop(t + 2.8);
  tone({ f: base * 2, t, a: 0.005, rel: 1.4, vol: 0.03 });
}

export function chime(i = 0) {
  if (!ctx) return;
  const t = now();
  const seq = [0, 2, 4].map((k) => PENTA[(i + k) % PENTA.length]);
  seq.forEach((f, k) => {
    tone({ f, t: t + k * 0.11, a: 0.004, rel: 0.9, vol: 0.06, type: 'sine' });
    tone({ f: f * 2, t: t + k * 0.11, a: 0.004, rel: 0.5, vol: 0.018, type: 'sine' });
  });
}

export function twinkle() {
  if (!ctx) return;
  const f = PENTA[5 + Math.floor(Math.random() * 3)];
  tone({ f, a: 0.004, rel: 0.6, vol: 0.022 });
}

export function toot(soft = 1) {
  if (!ctx) return;
  const t = now();
  // ぽーっ ぽーっ（おもちゃの汽笛のようにやわらかく）
  [0, 0.62].forEach((dt, k) => {
    const f = k === 0 ? 233 : 196;
    tone({ f, t: t + dt, a: 0.09, hold: 0.32, rel: 0.25, vol: 0.075 * soft, type: 'triangle', lp: 900 });
    tone({ f: f * 2, t: t + dt, a: 0.09, hold: 0.32, rel: 0.25, vol: 0.02 * soft, type: 'sine' });
  });
}

export function tootShort() {
  if (!ctx) return;
  tone({ f: 233, a: 0.06, hold: 0.12, rel: 0.2, vol: 0.05, type: 'triangle', lp: 900 });
}

export function lighthouseOn() {
  if (!ctx) return;
  const t = now();
  // きらーん → ふわーっと明るい和音
  tone({ f: 1568, t, a: 0.003, rel: 1.2, vol: 0.05 });
  tone({ f: 2093, t: t + 0.08, a: 0.003, rel: 1.0, vol: 0.03 });
  [261.63, 329.63, 392.0, 523.25].forEach((f, k) => {
    tone({ f, t: t + 0.15 + k * 0.05, a: 1.2, hold: 3.2, rel: 2.6, vol: 0.032, type: 'sine', detune: (k - 1.5) * 4 });
  });
}

export function lighthouseOff() {
  if (!ctx) return;
  const t = now();
  [784, 659.25, 523.25].forEach((f, k) => tone({ f, t: t + k * 0.16, a: 0.004, rel: 0.8, vol: 0.03 }));
}

export function pop(k = 0) {
  if (!ctx) return;
  const t = now();
  [523.25, 659.25, 783.99].forEach((f, i) => {
    tone({ f: f * (1 + k * 0.06), f2: f * 1.25, glide: 0.05, t: t + i * 0.13, a: 0.003, rel: 0.14, vol: 0.06, type: 'sine' });
  });
}

export function rustle() {
  if (!ctx) return;
  const t = now();
  for (let i = 0; i < 5; i++) noise({ t: t + i * 0.09, dur: 0.18, vol: 0.03, f: 3800 + Math.random() * 1500, q: 1.2 });
}

export function knock(f = 200) {
  if (!ctx) return;
  const t = now();
  tone({ f, f2: f * 0.7, glide: 0.08, t, a: 0.002, rel: 0.18, vol: 0.12, type: 'sine' });
  noise({ t, dur: 0.04, vol: 0.04, f: 1200, q: 1.5 });
}

export function squish() {
  if (!ctx) return;
  const t = now();
  tone({ f: 330, f2: 520, glide: 0.18, t, a: 0.02, rel: 0.22, vol: 0.06, type: 'sine' });
}

export function swish() {
  if (!ctx) return;
  noise({ dur: 0.5, vol: 0.035, f: 900, q: 0.6, f2: 2200, a: 0.12 });
}

// 雨：さーっ（dur 秒）
export function rain(dur = 5) {
  if (!ctx) return;
  const t = now();
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2400;
  const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 7000;
  const g = ctx.createGain();
  s.connect(f); f.connect(f2); f2.connect(g); g.connect(master);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.05, t + 0.8);
  g.gain.setValueAtTime(0.05, t + dur - 1.0);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  s.start(t); s.stop(t + dur + 0.1);
}

export function rainbow() {
  if (!ctx) return;
  const t = now();
  PENTA.slice(0, 7).forEach((f, k) => tone({ f, t: t + k * 0.12, a: 0.004, rel: 1.0, vol: 0.035 }));
}
