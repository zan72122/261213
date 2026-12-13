// やさしい音（WebAudio で合成。ファイル読み込みなし）
// 最初のタップで init() を呼ぶと確実に鳴り始める。

let ctx = null;
let master = null;
let noiseBuf = null;
let brownBuf = null;
let rollGain = null;
let rollPan = null;
let rollFilter = null;
const recent = []; // 同時に鳴りすぎないための記録

function now() { return ctx ? ctx.currentTime : 0; }

function makePan(pan) {
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan || 0));
    p.connect(master);
    return p;
  }
  return master;
}

function env(g, t0, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
}

function tone(freq, t0, dur, vol, pan, opts = {}) {
  const o = ctx.createOscillator();
  o.type = opts.type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + (opts.glide || dur));
  const g = ctx.createGain();
  env(g, t0, opts.attack || 0.003, vol, dur);
  o.connect(g);
  g.connect(opts.dest || makePan(pan));
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise(t0, dur, vol, pan, ftype, freq, q, opts = {}) {
  const s = ctx.createBufferSource();
  s.buffer = opts.brown ? brownBuf : noiseBuf;
  s.playbackRate.value = opts.rate || 1;
  const f = ctx.createBiquadFilter();
  f.type = ftype;
  f.frequency.setValueAtTime(freq, t0);
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  f.Q.value = q || 1;
  const g = ctx.createGain();
  env(g, t0, opts.attack || 0.002, vol, dur);
  s.connect(f); f.connect(g); g.connect(makePan(pan));
  const off = Math.random() * 1.0;
  s.start(t0, off);
  s.stop(t0 + (opts.attack || 0.002) + dur + 0.1);
}

function busy(limit, win) {
  const t = now();
  while (recent.length && recent[0] < t - win) recent.shift();
  if (recent.length >= limit) return true;
  recent.push(t);
  return false;
}

export const Sound = {
  get ready() { return !!ctx && ctx.state === 'running'; },

  init() {
    if (ctx) {
      if (ctx.state !== 'running') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(comp);
    comp.connect(ctx.destination);

    // ノイズ素材
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    const b = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      d[i] = w;
      last = (last + 0.02 * w) / 1.02;
      b[i] = last * 3.5;
    }
    // iOS のロック解除用の無音
    const sb = ctx.createBuffer(1, 1, 22050);
    const ss = ctx.createBufferSource();
    ss.buffer = sb;
    ss.connect(ctx.destination);
    ss.start(0);
    ctx.resume();

    // ボールが転がるゴロゴロ（ずっと鳴らして音量で調整）
    const src = ctx.createBufferSource();
    src.buffer = brownBuf;
    src.loop = true;
    rollFilter = ctx.createBiquadFilter();
    rollFilter.type = 'lowpass';
    rollFilter.frequency.value = 240;
    rollGain = ctx.createGain();
    rollGain.gain.value = 0;
    rollPan = makePan(0);
    src.connect(rollFilter); rollFilter.connect(rollGain); rollGain.connect(rollPan);
    src.start();
  },

  // ボールのゴロゴロ（level 0..1）
  roll(level, pan) {
    if (!ctx) return;
    const t = now();
    rollGain.gain.setTargetAtTime(Math.min(1, level) * 0.42, t, 0.06);
    rollFilter.frequency.setTargetAtTime(160 + level * 160, t, 0.1);
    if (rollPan.pan) rollPan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan || 0)), t, 0.1);
  },

  // ピンどうし・ボールとピンの「カコン」
  clack(vol, pan, pitch = 1) {
    if (!ctx || busy(7, 0.07)) return;
    const t = now() + Math.random() * 0.01;
    const v = Math.min(1, vol) * 0.2;
    const p = pitch * (0.9 + Math.random() * 0.2);
    tone(1050 * p, t, 0.07, v, pan);
    tone(2630 * p, t, 0.045, v * 0.55, pan);
    tone(470 * p, t, 0.09, v * 0.45, pan);
    noise(t, 0.035, v * 0.8, pan, 'bandpass', 2300 * p, 1.2);
  },

  // ボールがピンに当たる重い「ガコン」
  strike(vol, pan) {
    if (!ctx) return;
    const t = now();
    const v = Math.min(1, vol) * 0.3;
    tone(620, t, 0.12, v, pan);
    tone(1400, t, 0.08, v * 0.6, pan);
    tone(180, t, 0.18, v * 0.7, pan, { to: 120 });
    noise(t, 0.08, v, pan, 'bandpass', 1500, 0.8);
  },

  // 木の床に落ちる「コトン」
  thud(vol, pan) {
    if (!ctx || busy(9, 0.07)) return;
    const t = now();
    const v = Math.min(1, vol) * 0.18;
    tone(210, t, 0.12, v, pan, { to: 140 });
    tone(760, t, 0.04, v * 0.4, pan);
    noise(t, 0.05, v * 0.6, pan, 'lowpass', 900, 0.7);
  },

  // 連鎖がとなりのレーンへ届いたときのやさしいチャイム
  chime(step, pan) {
    if (!ctx) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
    const f = scale[Math.max(0, Math.min(scale.length - 1, step))];
    const t = now() + 0.02;
    tone(f, t, 1.4, 0.075, pan, { attack: 0.006 });
    tone(f * 2.0, t, 0.9, 0.025, pan, { attack: 0.006 });
    tone(f * 3.01, t, 0.5, 0.012, pan, { attack: 0.004 });
  },

  // ピンが起き上がる「ぽこっ」
  pop(pan) {
    if (!ctx) return;
    const t = now();
    tone(430, t, 0.12, 0.07, pan, { to: 760, glide: 0.09 });
    tone(1250, t + 0.1, 0.05, 0.035, pan);
  },

  // ピンが立つ「コトッ」
  tok(pan, vol = 1) {
    if (!ctx || busy(9, 0.07)) return;
    const t = now();
    tone(880, t, 0.05, 0.06 * vol, pan);
    tone(300, t, 0.07, 0.05 * vol, pan);
  },

  // ピンセッターの機械音（やさしく）
  mech(dur, pan) {
    if (!ctx) return;
    const t = now();
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 62;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.25);
    g.gain.setValueAtTime(0.03, t + Math.max(0.3, dur - 0.3));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(makePan(pan));
    o.start(t);
    o.stop(t + dur + 0.1);
  },

  // ボールがもどってくる「シュー…ゴトン」
  ret(pan) {
    if (!ctx) return;
    const t = now();
    noise(t, 0.55, 0.06, pan, 'bandpass', 300, 1.5, { to: 1100, attack: 0.2 });
    tone(140, t + 0.5, 0.2, 0.12, pan, { to: 90 });
    noise(t + 0.5, 0.08, 0.06, pan, 'lowpass', 500, 0.7);
  },

  // カーテンにあたる「ぼふっ」
  soft(pan, vol = 1) {
    if (!ctx || busy(9, 0.07)) return;
    const t = now();
    noise(t, 0.16, 0.08 * vol, pan, 'lowpass', 380, 0.7, { attack: 0.01 });
  },

  // ボールを持った「コト」
  grab() {
    if (!ctx) return;
    const t = now();
    tone(330, t, 0.08, 0.06, 0);
    tone(990, t, 0.03, 0.025, 0);
  },
};
