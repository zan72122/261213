/* やさしい効果音（WebAudio で合成） */
(function () {
  'use strict';
  const D = window.D;
  const S = (D.Snd = {});
  let ctx = null, out = null, noiseBuf = null;
  let lastPlip = 0, lastChirp = 0;
  // ド レ ミ ソ ラ の五音
  const PENTA = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
  S.PENTA = PENTA;

  S.init = function () {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20; comp.knee.value = 16; comp.ratio.value = 3.5;
        comp.attack.value = 0.004; comp.release.value = 0.25;
        out = ctx.createGain();
        out.gain.value = 0.7;
        out.connect(comp);
        comp.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 2);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume();
      // iOS のロック解除用の無音
      const b = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = b; src.connect(ctx.destination); src.start(0);
    } catch (e) { /* 音が出なくても遊べる */ }
  };
  S.resume = function () { if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} } };
  const on = () => !!ctx;
  const now = () => ctx.currentTime + 0.01;

  function tone(f, st, dur, o) {
    o = o || {};
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, st);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, st + (o.glide || dur));
    if (o.f3) osc.frequency.exponentialRampToValueAtTime(o.f3, st + dur);
    const a = o.a || 0.008, v = o.v || 0.08;
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(v, st + a);
    g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    osc.connect(g); g.connect(out);
    osc.start(st); osc.stop(st + dur + 0.03);
  }
  function noise(st, dur, o) {
    o = o || {};
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.ft || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, st);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, st + dur);
    f.Q.value = o.q || 0.8;
    const g = ctx.createGain();
    const a = o.a || 0.01, v = o.v || 0.05;
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(v, st + a);
    g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(st, Math.random() * 1.5); src.stop(st + dur + 0.05);
  }
  function bell(f, st, v, dur) {
    dur = dur || 1.5;
    tone(f, st, dur, { v: v, a: 0.004 });
    tone(f * 2, st, dur * 0.45, { v: v * 0.22, a: 0.004 });
    tone(f * 3.01, st, dur * 0.22, { v: v * 0.07, a: 0.003 });
  }

  S.note = function (i, v, delay) {
    if (!on()) return;
    const f = PENTA[Math.max(0, Math.min(PENTA.length - 1, i | 0))];
    bell(f, now() + (delay || 0), v || 0.055);
  };
  // 指をおいた
  S.press = function () {
    if (!on()) return;
    tone(330, now(), 0.22, { f2: 470, v: 0.035, a: 0.03 });
  };
  // ぽーん（とびうつり）
  S.jump = function () {
    if (!on()) return;
    const t = now();
    tone(523, t, 0.45, { f2: 1046, glide: 0.16, v: 0.07, type: 'triangle' });
    tone(784, t + 0.06, 0.5, { v: 0.03 });
    noise(t, 0.4, { f: 500, f2: 2200, q: 0.7, v: 0.018, a: 0.08 });
  };
  // とん（着地）
  S.land = function () {
    if (!on()) return;
    const t = now();
    tone(240, t, 0.2, { f2: 120, v: 0.1 });
    noise(t, 0.09, { ft: 'lowpass', f: 900, v: 0.03 });
  };
  // ぽよん（届かなかった時のかわいい跳ね）
  S.boing = function () {
    if (!on()) return;
    const t = now();
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.22);
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.34);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + 0.45);
  };
  // 水しぶき
  S.splash = function (size) {
    if (!on()) return;
    size = size || 1;
    const t = now();
    noise(t, 0.25 + 0.45 * size, { f: 1500, f2: 450, q: 0.6, v: 0.09 * size, a: 0.005 });
    noise(t, 0.12, { ft: 'highpass', f: 3500, v: 0.03 * size });
    tone(170, t, 0.16, { f2: 85, v: 0.05 * size });
  };
  // ぴちょん
  S.plip = function (v) {
    if (!on()) return;
    const t = ctx.currentTime;
    if (t - lastPlip < 0.09) return;
    lastPlip = t;
    const f = 800 + Math.random() * 700;
    tone(f, t + 0.01, 0.1, { f2: f * 2.1, glide: 0.05, v: v || 0.022 });
  };
  // すずめ「ちゅん ちゅん」
  S.chirp = function (n) {
    if (!on()) return;
    const t0 = ctx.currentTime;
    if (t0 - lastChirp < 0.25) return;
    lastChirp = t0;
    n = n || 2;
    for (let i = 0; i < n; i++) {
      const t = t0 + 0.02 + i * (0.13 + Math.random() * 0.04), f = 3800 + Math.random() * 700;
      tone(f, t, 0.075, { f2: f * 0.68, v: 0.02, a: 0.004 });
      tone(f * 0.5, t, 0.06, { f2: f * 0.36, v: 0.008, a: 0.004 });
    }
  };
  // どすん（バケツを伏せる）
  S.thump = function () {
    if (!on()) return;
    const t = now();
    tone(150, t, 0.22, { f2: 70, v: 0.12 });
    noise(t, 0.18, { ft: 'lowpass', f: 600, v: 0.05 });
  };
  // ぽこっ（バケツを持ち上げる）
  S.pop = function () {
    if (!on()) return;
    tone(280, now(), 0.12, { f2: 620, v: 0.05 });
  };
  // さらさら（砂）
  S.trickle = function (dur) {
    if (!on()) return;
    const t = now(), n = Math.round(10 * dur);
    for (let i = 0; i < n; i++) {
      noise(t + (i / n) * dur + Math.random() * 0.04, 0.035, { ft: 'highpass', f: 3500 + Math.random() * 2500, v: 0.01 + Math.random() * 0.01 });
    }
  };
  // そよ風
  S.whoosh = function (dur, v) {
    if (!on()) return;
    noise(now(), dur || 1.6, { f: 300, f2: 1100, q: 0.5, v: v || 0.04, a: (dur || 1.6) * 0.4 });
  };
  // 噴水が吹き上がる音
  S.rush = function (dur, v) {
    if (!on()) return;
    const t = now();
    noise(t, dur || 2, { ft: 'lowpass', f: 700, f2: 2600, v: v || 0.05, a: 0.35 });
    noise(t + 0.1, (dur || 2) * 0.9, { ft: 'highpass', f: 4000, v: (v || 0.05) * 0.25, a: 0.4 });
  };
  // 虹（上がっていくきらきら）
  S.rainbow = function () {
    if (!on()) return;
    const t = now();
    for (let i = 0; i < 11; i++) bell(PENTA[i + 2], t + i * 0.11, 0.04, 1.8);
    bell(PENTA[7], t + 1.35, 0.035, 2.4);
    bell(PENTA[9], t + 1.35, 0.025, 2.4);
  };
  S.sparkle = function (base) {
    if (!on()) return;
    const t = now(), b = base || 6;
    for (let i = 0; i < 4; i++) bell(PENTA[Math.min(PENTA.length - 1, b + i)], t + i * 0.09, 0.03, 1.0);
  };
})();
