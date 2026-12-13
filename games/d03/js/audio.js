/* ぬりえ オルゴール — gentle synthesized instruments (WebAudio)
   Each paint colour has its own instrument. Notes are rendered once into
   AudioBuffers (additive / plucked-string synthesis) and then reused. */
(function () {
  'use strict';
  const NM = (window.NM = window.NM || {});
  const A = (NM.audio = {});
  let ctx = null, master = null, dry = null, wet = null;
  const cache = new Map();   // small LRU of rendered notes
  const CACHE_MAX = 72;
  const NOTE_SR = 32000;     // notes are rendered at 32 kHz to keep memory low
  const warmQueue = [];
  A.ready = false;

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // colour index -> instrument
  // 0 red: music box, 1 orange: marimba, 2 yellow: glockenspiel, 3 green: flute,
  // 4 sky blue: harp, 5 violet: vibraphone, 6 pink: kalimba, 7 brown: nylon guitar
  const INST = [
    { oct: 12, gain: 0.55, kind: 'add', att: 0.0015, dur: 2.2, parts: [[1, 1, 1.4], [2, 0.16, 0.55], [3, 0.08, 0.3], [4.2, 0.05, 0.12], [6.8, 0.025, 0.05]] },
    { oct: 0, gain: 0.8, kind: 'add', att: 0.004, dur: 1.4, parts: [[1, 1, 0.7], [3.93, 0.3, 0.12], [9.24, 0.06, 0.035]] },
    { oct: 12, gain: 0.4, kind: 'add', att: 0.001, dur: 2.4, parts: [[1, 1, 1.7], [2.76, 0.2, 0.4], [5.4, 0.08, 0.15], [8.93, 0.035, 0.06]] },
    { oct: 12, gain: 0.36, kind: 'flute', dur: 1.25 },
    { oct: 0, gain: 0.72, kind: 'ks', t60: 2.6, smooth: 3, dur: 2.4 },
    { oct: 0, gain: 0.5, kind: 'add', att: 0.002, dur: 2.8, trem: 5.2, parts: [[1, 1, 2.3], [4, 0.12, 0.45], [10, 0.025, 0.06]] },
    { oct: 0, gain: 0.66, kind: 'add', att: 0.0012, dur: 1.6, click: true, parts: [[1, 1, 0.85], [5.95, 0.2, 0.07], [2.01, 0.05, 0.25]] },
    { oct: -12, gain: 0.78, kind: 'ks', t60: 1.7, smooth: 2, dur: 2.0 },
  ];
  A.INST = INST;

  function clampMidi(inst, midi) {
    let m = midi + INST[inst].oct;
    while (m > 88) m -= 12;
    while (m < 43) m += 12;
    return m;
  }

  function makeIR(sec) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec);
    const b = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let y = 0;
      for (let n = 0; n < len; n++) {
        const t = n / sr;
        y += 0.32 * (Math.random() * 2 - 1 - y);
        d[n] = t < 0.012 ? 0 : y * Math.pow(1 - n / len, 2) * Math.exp(-t * 1.3);
      }
    }
    return b;
  }

  function genBuffer(inst, midi) {
    const I = INST[inst];
    const sr = NOTE_SR;
    const f = mtof(midi);
    const len = Math.floor(sr * I.dur);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    if (I.kind === 'add') {
      for (const [ratio, amp, dec] of I.parts) {
        const fr = f * ratio;
        if (fr > sr * 0.45) continue;
        const w = (2 * Math.PI * fr) / sr;
        const k = Math.exp(-1 / (dec * sr));
        const c2 = 2 * Math.cos(w);
        let sPrev = Math.sin(-w), sCur = 0, e = amp;
        for (let n = 0; n < len; n++) {
          d[n] += sCur * e;
          const sNext = c2 * sCur - sPrev; sPrev = sCur; sCur = sNext;
          e *= k;
          if (e < 1e-5) break;
        }
      }
      const attN = Math.max(1, Math.floor(I.att * sr));
      for (let n = 0; n < attN && n < len; n++) d[n] *= n / attN;
      if (I.trem) {
        const tw = (2 * Math.PI * I.trem) / sr;
        for (let n = 0; n < len; n++) d[n] *= 1 - 0.22 * (0.5 + 0.5 * Math.sin(tw * n));
      }
      if (I.click) {
        let y = 0; const cn = Math.floor(0.006 * sr);
        for (let n = 0; n < cn; n++) { y += 0.3 * (Math.random() * 2 - 1 - y); d[n] += y * 0.3 * (1 - n / cn); }
      }
    } else if (I.kind === 'flute') {
      let ph = 0, y = 0;
      const att = 0.08, hold = 0.42, rel = 0.2;
      for (let n = 0; n < len; n++) {
        const t = n / sr;
        let env;
        if (t < att) { const q = t / att; env = q * q * (3 - 2 * q); } else if (t < hold) env = 1; else env = Math.exp(-(t - hold) / rel);
        const vib = t > 0.15 ? 0.0045 * Math.sin(2 * Math.PI * 5 * t) * Math.min(1, (t - 0.15) / 0.2) : 0;
        ph += (2 * Math.PI * f * (1 + vib)) / sr;
        const tone = Math.sin(ph) + 0.2 * Math.sin(2 * ph) + 0.06 * Math.sin(3 * ph);
        y += 0.08 * (Math.random() * 2 - 1 - y);
        d[n] = env * (tone + y * (0.4 + 1.6 * Math.max(0, 1 - t / 0.12)));
      }
    } else if (I.kind === 'ks') {
      const P = Math.max(2, Math.round(sr / f - 0.5));
      const line = new Float32Array(P);
      for (let i = 0; i < P; i++) line[i] = Math.random() * 2 - 1;
      for (let s = 0; s < I.smooth; s++) for (let i = 0; i < P; i++) line[i] = 0.5 * (line[i] + line[(i + 1) % P]);
      let mean = 0; for (let i = 0; i < P; i++) mean += line[i]; mean /= P;
      for (let i = 0; i < P; i++) line[i] -= mean;
      const rho = Math.exp(-6.9 / (f * I.t60));
      let idx = 0;
      for (let n = 0; n < len; n++) {
        const nx = idx + 1 === P ? 0 : idx + 1;
        const v = line[idx];
        d[n] = v;
        line[idx] = rho * 0.5 * (v + line[nx]);
        idx = nx;
      }
      const a = Math.floor(0.002 * sr);
      for (let n = 0; n < a; n++) d[n] *= n / a;
    }
    let peak = 0;
    for (let n = 0; n < len; n++) { const v = Math.abs(d[n]); if (v > peak) peak = v; }
    const g = peak > 0 ? 1 / peak : 1;
    const fade = Math.floor(0.06 * sr);
    for (let n = 0; n < len; n++) { let v = d[n] * g; if (n > len - fade) v *= (len - n) / fade; d[n] = v; }
    return buf;
  }

  function getBuf(inst, m) {
    const key = inst * 256 + m;
    let b = cache.get(key);
    if (b) { cache.delete(key); cache.set(key, b); return b; }
    b = genBuffer(inst, m);
    cache.set(key, b);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return b;
  }

  A.unlock = function () {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 4;
        comp.attack.value = 0.004; comp.release.value = 0.25;
        master = ctx.createGain(); master.gain.value = 0.5;
        master.connect(comp); comp.connect(ctx.destination);
        dry = ctx.createGain(); dry.gain.value = 0.82; dry.connect(master);
        const conv = ctx.createConvolver(); conv.buffer = makeIR(2.4);
        wet = ctx.createGain(); wet.gain.value = 0.3; wet.connect(conv); conv.connect(master);
        A.ctx = ctx;
      }
      if (ctx.state !== 'running' && ctx.resume) ctx.resume();
      const b = ctx.createBuffer(1, 1, ctx.sampleRate);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
      A.ready = true;
    } catch (e) { /* audio unavailable: game still works silently */ }
  };

  function out(gainVal, pan) {
    const g = ctx.createGain(); g.gain.value = gainVal;
    let o = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan || 0)); g.connect(p); o = p; }
    o.connect(dry); o.connect(wet);
    return g;
  }

  // play one note of colour instrument
  A.note = function (inst, midi, vel, pan, delay) {
    if (!ctx || !A.ready) return;
    const m = clampMidi(inst, midi);
    const src = ctx.createBufferSource();
    src.buffer = getBuf(inst, m);
    src.connect(out((vel == null ? 0.55 : vel) * INST[inst].gain, pan));
    src.start(ctx.currentTime + 0.004 + (delay || 0));
  };

  // pre-render buffers a little at a time so first plays never stutter
  A.warm = function (inst, midi) { warmQueue.push([inst, midi]); };
  A.tick = function () {
    if (!ctx || !A.ready) return;
    let n = 2;
    while (n-- > 0 && warmQueue.length) { const [i, m] = warmQueue.shift(); getBuf(i, clampMidi(i, m)); }
  };

  function noiseBuf(sec) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec);
    const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  let nb = null;
  function noise(sec, type, freq, q, vol, attack, decay, pan, delay) {
    if (!ctx || !A.ready) return;
    if (!nb) nb = noiseBuf(1.0);
    const t = ctx.currentTime + 0.004 + (delay || 0);
    const s = ctx.createBufferSource(); s.buffer = nb;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    s.connect(f); f.connect(g);
    let o = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan || 0; g.connect(p); o = p; }
    o.connect(dry);
    s.start(t, Math.random() * 0.4); s.stop(t + attack + decay + 0.05);
  }
  function blip(f0, f1, dur, vol, pan, delay, type) {
    if (!ctx || !A.ready) return;
    const t = ctx.currentTime + 0.004 + (delay || 0);
    const o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    let x = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan || 0; g.connect(p); x = p; }
    x.connect(dry); x.connect(wet);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // water drop in the jar
  A.plip = function (pan) { blip(1300, 520, 0.09, 0.05, pan); blip(900, 700, 0.05, 0.02, pan, 0.07); };
  A.swish = function (pan) { noise(0.5, 'lowpass', 700, 0.7, 0.05, 0.08, 0.4, pan); A.plip(pan); };
  // wooden clothes-peg / binder clip
  A.click = function (pan, delay) { noise(0.05, 'bandpass', 2600, 2.5, 0.12, 0.002, 0.03, pan, delay); blip(1900, 1500, 0.035, 0.04, pan, delay); };
  // paper sliding
  A.rustle = function (pan) { noise(0.6, 'bandpass', 3200, 0.6, 0.035, 0.12, 0.45, pan); };
})();
