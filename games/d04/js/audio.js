'use strict';
// ---- 音: すべて WebAudio で合成。最初のタッチで確実に初期化する ----
const Snd = (() => {
  let ctx = null, master = null, noiseBuf = null;
  let sq = null; // むにゅ音（連続）
  let ready = false;

  function unlock() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) { /* ignore */ }
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.6;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 4;
      comp.attack.value = 0.003; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // iOS 用の無音再生
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
      initSquish();
    }
    if (ctx.state !== 'running') { ctx.resume(); }
    ready = true;
  }

  const now = () => ctx.currentTime;
  function envGain(t0, a, peak, d, dest) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    g.connect(dest || master);
    return g;
  }
  function noise(t0, a, d, type, freq, Q, peak, dest) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = Q;
    const g = envGain(t0, a, peak, d, dest);
    s.connect(f); f.connect(g);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + a + d + 0.05);
    return f;
  }
  function tone(t0, f0, f1, a, d, peak, type, dest) {
    const o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + a + d);
    const g = envGain(t0, a, peak, d, dest);
    o.connect(g); o.start(t0); o.stop(t0 + a + d + 0.05);
    return o;
  }

  function initSquish() {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 340; bp.Q.value = 2.2;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = ctx.createGain(); g.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 4.5;
    const lg = ctx.createGain(); lg.gain.value = 90;
    lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
    s.connect(bp); bp.connect(lp); lp.connect(g); g.connect(master); s.start();
    sq = { g, bp, lfo };
  }

  return {
    unlock,
    get ready() { return ready && ctx && ctx.state === 'running'; },
    // ぽとっ（蝋のしずくが落ちる）
    plop(v) {
      if (!ctx) return; const t = now(); v = v || 1;
      tone(t, 260, 95, 0.006, 0.2, 0.32 * v);
      tone(t, 520, 180, 0.004, 0.07, 0.06 * v);
      noise(t, 0.004, 0.08, 'lowpass', 700, 0.7, 0.12 * v);
    },
    // むにゅ（柔らかい蝋を押している間）
    squish(level, speed) {
      if (!sq) return;
      const t = now();
      const target = clamp(level, 0, 1) * 0.16;
      sq.g.gain.setTargetAtTime(target, t, 0.06);
      sq.bp.frequency.setTargetAtTime(280 + 260 * clamp(speed, 0, 1), t, 0.08);
      sq.lfo.frequency.setTargetAtTime(3 + 5 * clamp(speed, 0, 1), t, 0.1);
    },
    // 押し始めの柔らかい音
    softPress() {
      if (!ctx) return; const t = now();
      tone(t, 180, 120, 0.02, 0.18, 0.14);
      noise(t, 0.02, 0.15, 'bandpass', 420, 1.5, 0.08);
    },
    // 花びらを押し当てる（かさっ…むにっ）
    petal() {
      if (!ctx) return; const t = now();
      noise(t, 0.003, 0.06, 'highpass', 3200, 0.7, 0.05);
      tone(t + 0.04, 210, 130, 0.015, 0.2, 0.16);
      noise(t + 0.04, 0.02, 0.18, 'bandpass', 380, 1.8, 0.07);
    },
    // かさっ（花を持ち上げる）
    rustle() {
      if (!ctx) return; const t = now();
      noise(t, 0.004, 0.05, 'highpass', 2600, 0.8, 0.04);
      noise(t + 0.05, 0.004, 0.04, 'highpass', 3000, 0.8, 0.03);
    },
    // 机をとん
    wood() {
      if (!ctx) return; const t = now();
      tone(t, 340, 260, 0.002, 0.09, 0.12);
      noise(t, 0.002, 0.03, 'bandpass', 900, 2, 0.06);
    },
    // コツ（固い蝋・メダル）
    hard(v) {
      if (!ctx) return; const t = now(); v = v || 1;
      const f = rand(1500, 1900);
      tone(t, f, f * 0.98, 0.001, 0.07, 0.12 * v);
      tone(t, f * 2.4, f * 2.4, 0.001, 0.12, 0.035 * v);
      noise(t, 0.001, 0.015, 'bandpass', 3800, 1.5, 0.2 * v);
    },
    // 風（ひゅう〜）
    wind(dur) {
      if (!ctx) return; const t = now();
      const f = noise(t, dur * 0.35, dur * 0.65, 'bandpass', 350, 0.9, 0.26);
      f.frequency.setValueAtTime(320, t);
      f.frequency.linearRampToValueAtTime(950, t + dur * 0.4);
      f.frequency.linearRampToValueAtTime(420, t + dur);
      const f2 = noise(t + 0.2, dur * 0.3, dur * 0.6, 'lowpass', 260, 0.5, 0.14);
      f2.frequency.linearRampToValueAtTime(500, t + dur * 0.5);
      // カーテンのはためき
      for (let i = 0; i < 6; i++) {
        noise(t + 0.5 + i * 0.22 + Math.random() * 0.08, 0.01, 0.12, 'bandpass', 1100, 1.2, 0.035);
      }
    },
    // 固まるときのパリパリ
    crackle() {
      if (!ctx) return; const t = now();
      noise(t, 0.001, 0.012, 'highpass', 4000, 0.7, 0.08);
      tone(t, rand(2600, 4200), 2400, 0.001, 0.04, 0.025);
    },
    // カチッ！
    click() {
      if (!ctx) return; const t = now();
      noise(t, 0.0008, 0.018, 'bandpass', 4200, 1.2, 0.45);
      tone(t, 2350, 2300, 0.001, 0.05, 0.14);
      tone(t, 1180, 1150, 0.001, 0.06, 0.09);
      tone(t + 0.002, 700, 650, 0.001, 0.04, 0.08);
      // きらきら
      const notes = [2093, 2637, 3136, 3951, 4186];
      for (let i = 0; i < notes.length; i++) {
        tone(t + 0.12 + i * 0.09, notes[i], notes[i], 0.004, 0.5, 0.028);
      }
    },
    // きらっ（小さく）
    twinkle() {
      if (!ctx) return; const t = now();
      const f = [3136, 3520, 3951, 4699][Math.floor(Math.random() * 4)];
      tone(t, f, f, 0.003, 0.35, 0.02);
    },
    // ぱきっ（メダルがはがれる）
    peel() {
      if (!ctx) return; const t = now();
      noise(t, 0.001, 0.03, 'bandpass', 1800, 1.4, 0.25);
      noise(t + 0.03, 0.001, 0.02, 'bandpass', 2600, 1.4, 0.15);
    },
    // カラッ（転がる乾いた音・1つぶ）
    rattle(v) {
      if (!ctx) return; const t = now(); v = v || 1;
      const f = rand(1900, 2700);
      noise(t, 0.0006, 0.01, 'bandpass', f * 1.6, 2.5, 0.3 * v);
      tone(t, f, f * 0.97, 0.001, 0.045, 0.06 * v, 'triangle');
    },
    // コトン（止まる）
    settle() {
      if (!ctx) return; const t = now();
      tone(t, 820, 760, 0.001, 0.09, 0.12);
      tone(t, 1640, 1600, 0.001, 0.07, 0.04);
      noise(t, 0.001, 0.02, 'bandpass', 2200, 1.4, 0.12);
    },
  };
})();
