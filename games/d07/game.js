/* d07 カイロの けっしょう
 * 透明な袋の液体カイロ（再利用式）を実験台に並べ、中の金属板をパチンとすると
 * 白い結晶が放射状にじわじわ広がる。固まると袋はほんのり温かい色に。
 * しばらくすると溶けて液体に戻り、模様の痕跡が残る。
 * 依存なし・Canvas 2D・WebAudio のみ。
 */
(() => {
'use strict';

const bgEl = document.getElementById('bg');   // 静止した背景（毎フレーム描かない）
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const QS = new URLSearchParams(location.search);
const SPEED = Math.max(0.1, parseFloat(QS.get('speed')) || 1);   // テスト用の時間倍率
const NOAUTO = QS.has('noauto');

const DW = 1194, DH = 834;        // 設計解像度（iPad Pro 11" 横）
const TAU = Math.PI * 2;
const SQ2 = Math.SQRT2;
let W = 0, H = 0, K = 1, OX = 0, OY = 0;
let bgCv = null;
let gameT = 0;

const rnd = Math.random;
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
const mixc = (a, b, t) => Math.round(a + (b - a) * t);
function rgba(c, a) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function mix3(c, d, t) { return [mixc(c[0], d[0], t), mixc(c[1], d[1], t), mixc(c[2], d[2], t)]; }

/* =========================================================
 * Audio（最初のタップで初期化。音量はやさしく）
 * ======================================================= */
let AC = null, master = null, noiseBuf = null;
function initAudio() {
  try {
    if (!AC) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      AC = new C();
      const comp = AC.createDynamicsCompressor();
      comp.threshold.value = -20; comp.ratio.value = 4;
      master = AC.createGain(); master.gain.value = 0.6;
      master.connect(comp); comp.connect(AC.destination);
      const len = AC.sampleRate | 0;
      noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // iOS のロック解除用に無音を鳴らす
      const s = AC.createBufferSource();
      s.buffer = AC.createBuffer(1, 1, 22050);
      s.connect(AC.destination); s.start(0);
    }
    if (AC.state !== 'running') AC.resume();
  } catch (e) { /* 音なしでも遊べる */ }
}
const canSound = () => AC && AC.state !== 'closed';
function env(g, t0, att, peak, dur) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + att + dur);
}
function tone(type, f0, f1, t0, att, dur, peak) {
  const o = AC.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + att + dur);
  const g = AC.createGain(); env(g, t0, att, peak, dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + att + dur + 0.05);
}
function nz(t0, dur, peak, ftype, freq, Q, att) {
  const s = AC.createBufferSource(); s.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = Q || 1;
  const g = AC.createGain(); att = att || 0.002; env(g, t0, att, peak, dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t0, Math.random() * 0.8, att + dur + 0.05);
}
const SFX = {
  click() {           // カチッ（金属板）
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    nz(t, 0.025, 0.22, 'bandpass', 3400, 5);
    nz(t + 0.04, 0.03, 0.15, 'bandpass', 4300, 5);
    tone('sine', 2300, 2250, t, 0.003, 0.12, 0.045);
  },
  grain() {           // しゃり…（結晶が伸びる小さな音）
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    nz(t, rr(0.008, 0.02), rr(0.012, 0.035), 'bandpass', rr(4500, 9000), 2.5, 0.001);
  },
  twinkle() {         // きらっ（成長中にときどき）
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    const sc = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093];
    const f = sc[(rnd() * sc.length) | 0];
    tone('sine', f, f, t, 0.01, 0.7, 0.022);
    tone('sine', f * 2, f * 2, t, 0.01, 0.3, 0.006);
  },
  warm() {            // ほわん（固まりきった）
    if (!canSound()) return; const t = AC.currentTime + 0.02;
    [261.6, 329.6, 392.0, 523.3].forEach((f, i) => tone(i === 0 ? 'triangle' : 'sine', f, f, t + i * 0.06, 0.35, 2.4, 0.035));
  },
  melt() {            // とろ〜（溶けはじめ）
    if (!canSound()) return; const t = AC.currentTime + 0.02;
    tone('sine', 660, 400, t, 0.2, 1.4, 0.03);
    nz(t, 1.6, 0.02, 'lowpass', 900, 0.7, 0.5);
  },
  bubble() {          // ぽこ
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    const f = rr(420, 640); tone('sine', f, f * 1.6, t, 0.005, 0.07, 0.022);
  },
  crunch() {          // しゃりっ（固まったのを押した）
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    for (let i = 0; i < 5; i++) nz(t + i * 0.022 + rnd() * 0.01, 0.025, rr(0.05, 0.09), 'bandpass', rr(1500, 3800), 1.5);
  },
  squish() {          // ぷにっ（液体を押した）
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    tone('sine', 300, 190, t, 0.01, 0.13, 0.04);
  },
  drop(liquid) {      // ぽふ（置いた）
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    nz(t, 0.07, 0.09, 'lowpass', 520, 0.8);
    if (liquid) tone('sine', 340, 200, t + 0.02, 0.01, 0.14, 0.03);
  },
  tok() {             // とん（テーブル）
    if (!canSound()) return; const t = AC.currentTime + 0.01;
    tone('triangle', 720, 640, t, 0.002, 0.07, 0.05);
    nz(t, 0.03, 0.03, 'bandpass', 1200, 2);
  }
};

/* =========================================================
 * 共有スプライト
 * ======================================================= */
function makeSoftDot(sz, color) {
  const c = mkCanvas(sz, sz), g = c.getContext('2d');
  const gr = g.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2);
  gr.addColorStop(0, rgba(color, 1));
  gr.addColorStop(0.45, rgba(color, 0.7));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, sz, sz);
  return c;
}
const ERASE = makeSoftDot(48, [255, 255, 255]);
const STAR = (() => {           // 4方向のきらめき
  const s = 96, c = mkCanvas(s, s), g = c.getContext('2d');
  g.translate(s / 2, s / 2);
  for (let k = 0; k < 2; k++) {
    g.save(); g.rotate(k * Math.PI / 2);
    const gr = g.createLinearGradient(-s / 2, 0, s / 2, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, s / 2, 2.2, 0, 0, TAU); g.fill();
    g.restore();
  }
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, 14);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill();
  return c;
})();

/* 金属板（ステンレスの小さな円板）。flipped = パチンと反った状態 */
function makeDisc(R, S, flipped) {
  const m = 4, sz = (R + m) * 2, c = mkCanvas(sz * S, sz * S), g = c.getContext('2d');
  g.setTransform(S, 0, 0, S, S * sz / 2, S * sz / 2);
  // 縁の影
  g.fillStyle = 'rgba(60,64,72,0.35)';
  g.beginPath(); g.arc(0.8, 1.2, R + 0.6, 0, TAU); g.fill();
  const hx = flipped ? R * 0.35 : -R * 0.4, hy = flipped ? R * 0.35 : -R * 0.45;
  const gr = g.createRadialGradient(hx, hy, R * 0.05, 0, 0, R * 1.05);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.35, '#dfe3ea');
  gr.addColorStop(0.75, '#a9afba');
  gr.addColorStop(1, '#7d838f');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  // ドーム縁の段差
  g.lineWidth = 1.2;
  g.strokeStyle = 'rgba(70,75,85,0.45)';
  g.beginPath(); g.arc(0, 0, R * 0.68, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.beginPath(); g.arc(0.6, 0.8, R * 0.68, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
  // 切れ込み
  g.strokeStyle = 'rgba(60,64,72,0.55)'; g.lineWidth = 1; g.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    g.beginPath();
    g.moveTo(Math.cos(a) * R * 0.18, Math.sin(a) * R * 0.18);
    g.lineTo(Math.cos(a) * R * 0.48, Math.sin(a) * R * 0.48);
    g.stroke();
  }
  // 外周のふち
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1;
  g.beginPath(); g.arc(0, 0, R - 0.7, Math.PI * 0.95, Math.PI * 1.75); g.stroke();
  return { c, sz };
}

/* 形をぼかした画像（影・光・ぬくもり用）。shadowBlur を使う（Safari でも動く） */
function blurImage(drawFn, bw, bh, margin, blur, color, scale) {
  const c = mkCanvas((bw + 2 * margin) * scale, (bh + 2 * margin) * scale), g = c.getContext('2d');
  const off = 20000;
  g.setTransform(scale, 0, 0, scale, (bw / 2 + margin) * scale - off, (bh / 2 + margin) * scale);
  g.shadowColor = color; g.shadowBlur = blur * scale; g.shadowOffsetX = off;
  g.fillStyle = '#000'; g.strokeStyle = '#000';
  drawFn(g);
  return { c, w: bw + 2 * margin, h: bh + 2 * margin };
}

/* =========================================================
 * 袋の形
 * ======================================================= */
function fitPts(raw, w, h) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of raw) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const sx = w / (x1 - x0), sy = h / (y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return raw.map(([x, y]) => [(x - cx) * sx, (y - cy) * sy]);
}
function shapePts(shape, w, h) {
  const P = [];
  if (shape === 'rect') {
    const r = Math.min(w, h) * 0.2, x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
    const cs = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]];
    for (const [cx, cy, a0] of cs) for (let i = 0; i <= 12; i++) {
      const a = a0 + i / 12 * Math.PI / 2; P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return P;
  }
  if (shape === 'circle') {
    for (let i = 0; i < 120; i++) { const a = i / 120 * TAU; P.push([Math.cos(a) * w / 2, Math.sin(a) * h / 2]); }
    return P;
  }
  if (shape === 'heart') {
    const raw = [];
    for (let i = 0; i < 160; i++) {
      const t = i / 160 * TAU;
      // ふっくらしたハート（袋なので丸みを強める）
      let x = 16 * Math.pow(Math.sin(t), 3);
      let y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      const ex = Math.sin(t) * 16, ey = -Math.cos(t) * 14 + 2;
      x = lerp(x, ex, 0.18); y = lerp(y, ey, 0.12);
      raw.push([x, y]);
    }
    return fitPts(raw, w, h);
  }
  if (shape === 'bear') {
    const cir = [[0, 0.1, 0.44], [-0.31, -0.29, 0.155], [0.31, -0.29, 0.155]];
    const raw = [];
    for (let i = 0; i < 200; i++) {
      const a = i / 200 * TAU, dx = Math.cos(a), dy = Math.sin(a);
      let best = 0;
      for (const [cx, cy, r] of cir) {
        const b = dx * cx + dy * cy, disc = b * b - (cx * cx + cy * cy) + r * r;
        if (disc >= 0) best = Math.max(best, b + Math.sqrt(disc));
      }
      raw.push([dx * best, dy * best]);
    }
    return fitPts(raw, w, h);
  }
  return P;
}
function pathFrom(pts) {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

/* =========================================================
 * 結晶模様の生成（袋ローカル座標、原点＝袋の中心）
 *   seg = [x1,y1,x2,y2,birthTime,class(0太 1中 2細)]
 * ======================================================= */
const GEN = {
  /* 雪の枝：6本の主枝からシダ状に枝分かれ */
  snow(p, ox, oy) {
    const segs = [];
    const a0 = rnd() * TAU;
    const v = 23;
    const arm = (x, y, ang, t, len, lvl, sp) => {
      const step = lvl === 0 ? 4 : 3;
      let d = 0, a = ang, nb = lvl === 0 ? rr(8, 13) : rr(4, 7);
      while (d < len) {
        const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
        if (!p.inside(nx, ny)) break;
        const nt = t + step / sp * rr(0.85, 1.15);
        segs.push([x, y, nx, ny, nt, lvl]);
        x = nx; y = ny; t = nt; d += step;
        a += (rnd() - 0.5) * 0.05 * (lvl + 1); a += (ang - a) * 0.25;
        if (lvl < 2 && d >= nb) {
          nb += lvl === 0 ? rr(9, 15) : rr(5, 8);
          const sl = lvl === 0 ? Math.min(10 + d * 0.42, 62) * rr(0.65, 1.1) : Math.max(3, (len - d) * 0.45) * rr(0.5, 1);
          for (const s of [-1, 1]) if (rnd() < 0.92) arm(x, y, a + s * Math.PI / 3, t + 0.05, sl, lvl + 1, sp * 0.8);
        }
      }
    };
    for (let k = 0; k < 6; k++) arm(ox, oy, a0 + k * Math.PI / 3, 0, 600, 0, v * rr(0.9, 1.1));
    return {
      segs, vf: 12,
      mod: (x, y, n) => 0.9 + 0.1 * n,
      extra(T, cellAt) {        // すきまに小さな雪の結晶が生まれる
        const out = [];
        for (let i = 0; i < 40 && out.length < 8; i++) {
          const x = rr(-p.w / 2, p.w / 2), y = rr(-p.h / 2, p.h / 2);
          if (!p.inside(x, y) || Math.hypot(x - ox, y - oy) < 45) continue;
          const c = cellAt(x, y); if (c < 0 || !(T[c] < 1e8)) continue;
          const t0 = T[c] - 0.4, R = rr(9, 17), b0 = rnd() * TAU;
          for (let k = 0; k < 6; k++) {
            const a = b0 + k * Math.PI / 3, ex = x + Math.cos(a) * R, ey = y + Math.sin(a) * R;
            out.push([x, y, ex, ey, t0 + R / 18, 1]);
            for (const f of [0.45, 0.7]) {
              const mx = x + Math.cos(a) * R * f, my = y + Math.sin(a) * R * f, bl = R * (1 - f) * 0.8;
              for (const s of [-1, 1]) out.push([mx, my, mx + Math.cos(a + s * 1.047) * bl, my + Math.sin(a + s * 1.047) * bl, t0 + R * f / 18 + 0.2, 2]);
            }
          }
        }
        return out;
      }
    };
  },

  /* 波：ゆらゆらした同心円の輪が次々に広がる */
  wave(p, ox, oy) {
    const segs = [];
    const v = 19, bw = rr(14, 17), nW = 5 + ((rnd() * 4) | 0), amp = rr(2.5, 4), ph = rnd() * TAU;
    const maxD = p.maxDist(ox, oy);
    const ringR = (r, th) => r + amp * Math.sin(nW * th + ph + r * 0.045) * Math.min(1, r / 40);
    for (let r = bw * 0.7, k = 0; r < maxD + 8; r += bw, k++) {
      const n = Math.max(16, Math.ceil(TAU * r / 4));
      let px = 0, py = 0, pin = false;
      for (let i = 0; i <= n; i++) {
        const th = i / n * TAU, R = ringR(r, th);
        const x = ox + Math.cos(th) * R, y = oy + Math.sin(th) * R;
        const ins = p.inside(x, y);
        if (i > 0 && ins && pin) segs.push([px, py, x, y, R / v + 0.12, k % 2 ? 2 : 1]);
        px = x; py = y; pin = ins;
      }
      // 輪と輪のあいだの放射状の細い針
      const nf = Math.ceil(TAU * r / 9);
      for (let i = 0; i < nf; i++) {
        const th = rnd() * TAU, r0 = ringR(r, th), len = bw * rr(0.5, 1.05), tl = rr(-0.08, 0.08);
        let x = ox + Math.cos(th) * r0, y = oy + Math.sin(th) * r0;
        const steps = 3;
        for (let s = 1; s <= steps; s++) {
          const R2 = r0 + len * s / steps, a2 = th + tl * s / steps;
          const nx = ox + Math.cos(a2) * R2, ny = oy + Math.sin(a2) * R2;
          if (!p.inside(nx, ny)) break;
          segs.push([x, y, nx, ny, R2 / v, 2]);
          x = nx; y = ny;
        }
      }
    }
    // 中心の小さな星
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU, L = bw * 0.7;
      segs.push([ox, oy, ox + Math.cos(a) * L, oy + Math.sin(a) * L, L / v, 1]);
    }
    return {
      segs, vf: 11,
      mod: (x, y, n) => {
        const d = Math.hypot(x - ox, y - oy), band = Math.floor((d - bw * 0.7) / bw);
        return band % 2 ? 0.25 + 0.2 * n : 0.85 + 0.15 * n;
      }
    };
  },

  /* 花びら：大きな花びらが外へひらき、内側に小さな花びらが重なる */
  petal(p, ox, oy) {
    const segs = [];
    const Kp = rnd() < 0.5 ? 5 : 6, a0 = rnd() * TAU, v = 20;
    const maxD = p.maxDist(ox, oy);
    const L1 = clamp(maxD * 0.72, 80, 128);
    // 花びら（軸角 phi、長さ L、幅 Wd）。中心からの距離 a での半幅
    const half = (a, L, Wd) => (Wd / 2) * Math.pow(Math.sin(Math.PI * Math.pow(clamp(a / L, 0, 1), 0.7)), 0.9);
    const petals = [];
    for (let m = 0; m < Kp; m++) petals.push({ phi: a0 + m * TAU / Kp, L: L1 * rr(0.94, 1.04), W: L1 * (Kp === 5 ? 0.58 : 0.5) });
    for (let m = 0; m < Kp; m++) petals.push({ phi: a0 + (m + 0.5) * TAU / Kp, L: L1 * 0.5, W: L1 * 0.3, inner: true });
    const outline = (pt, sc, cls, delay) => {
      const L = pt.L * sc, Wd = pt.W * sc, c = Math.cos(pt.phi), s = Math.sin(pt.phi);
      for (const side of [-1, 1]) {
        let px = ox, py = oy, pin = true;
        const n = Math.max(12, Math.ceil(L / 3.5));
        for (let i = 1; i <= n; i++) {
          const aa = i / n * L, hh = side * half(aa, L, Wd);
          const x = ox + c * aa - s * hh, y = oy + s * aa + c * hh;
          const ins = p.inside(x, y);
          // 先端に近づくほど少し遅れて閉じる
          if (ins && pin) segs.push([px, py, x, y, delay + (aa + Math.abs(hh) * 0.6) / v, cls]);
          px = x; py = y; pin = ins;
        }
      }
    };
    for (const pt of petals) {
      const scs = pt.inner ? [1] : [1, 0.62];
      scs.forEach((sc, k) => outline(pt, sc, k === 0 ? (pt.inner ? 1 : 0) : 2, pt.inner ? 0.25 : 0));
      // 中心のすじと小さな枝
      if (!pt.inner) {
        const c = Math.cos(pt.phi), s = Math.sin(pt.phi);
        let px = ox, py = oy;
        for (let aa = 4; aa < pt.L * 0.9; aa += 4) {
          const x = ox + c * aa, y = oy + s * aa;
          if (!p.inside(x, y)) break;
          segs.push([px, py, x, y, aa / v, 2]);
          px = x; py = y;
        }
      }
    }
    // 花のまわり：細い針がふわっと放射状に
    for (let k = 0; k < 170; k++) {
      const th = rnd() * TAU, r0 = L1 * rr(0.75, 1.05);
      let x = ox + Math.cos(th) * r0, y = oy + Math.sin(th) * r0, r = r0;
      if (!p.inside(x, y)) continue;
      const len = rr(10, 30);
      for (let d = 4; d <= len; d += 4) {
        r = r0 + d; const nx = ox + Math.cos(th) * r, ny = oy + Math.sin(th) * r;
        if (!p.inside(nx, ny)) break;
        segs.push([x, y, nx, ny, r / v + 0.4, 2]); x = nx; y = ny;
      }
    }
    // しべ（中心の小さな点の輪）
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * TAU, r1 = 6, r2 = 12;
      segs.push([ox + Math.cos(a) * r1, oy + Math.sin(a) * r1, ox + Math.cos(a) * r2, oy + Math.sin(a) * r2, 0.25, 1]);
    }
    const inPetal = (x, y) => {
      for (const pt of petals) {
        const dx = x - ox, dy = y - oy, c = Math.cos(pt.phi), s = Math.sin(pt.phi);
        const aa = dx * c + dy * s, hh = -dx * s + dy * c;
        if (aa > 0 && aa < pt.L && Math.abs(hh) < half(aa, pt.L, pt.W)) return true;
      }
      return false;
    };
    return {
      segs, vf: 13,
      mod: (x, y, n) => (inPetal(x, y) ? 0.92 + 0.08 * n : 0.2 + 0.2 * n)
    };
  },

  /* はね：細い針が放射状にのび、羽のように小枝を出す（実物に近い） */
  feather(p, ox, oy) {
    const segs = [];
    const stack = [];
    const n0 = 15, a0 = rnd() * TAU;
    for (let i = 0; i < n0; i++) stack.push({ x: ox, y: oy, a: a0 + i / n0 * TAU + rr(-0.12, 0.12), t: 0, sp: 22 * rr(0.8, 1.2), g: 0 });
    let count = 0;
    while (stack.length && count < 150) {
      const nd = stack.pop(); count++;
      let { x, y, a, t, sp } = nd; const g = nd.g;
      let d = 0, side = 1, nextBarb = 5;
      const step = 4;
      for (let it = 0; it < 200; it++) {
        const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
        if (!p.inside(nx, ny)) break;
        const nt = t + step / sp;
        segs.push([x, y, nx, ny, nt, g === 0 ? 0 : 1]);
        x = nx; y = ny; t = nt; d += step;
        a += (rnd() - 0.5) * 0.05;
        if (d >= nextBarb) {
          nextBarb += rr(4, 7); side = -side;
          const bl = (3 + rnd() * 7) * Math.min(1, 0.35 + d / 80);
          const ba = a + side * rr(0.5, 0.8);
          segs.push([x, y, x + Math.cos(ba) * bl, y + Math.sin(ba) * bl, t + 0.18, 2]);
        }
        if (d > 14 && rnd() < 0.04 && count + stack.length < 150) {
          stack.push({ x, y, a: a + (rnd() < 0.5 ? -1 : 1) * rr(0.16, 0.36), t, sp: sp * rr(0.85, 1.1), g: 1 });
        }
      }
    }
    return {
      segs, vf: 11,
      mod: (x, y, n) => {
        const th = Math.atan2(y - oy, x - ox);
        return 0.55 + 0.3 * Math.sin(th * 26 + a0) + 0.15 * n;
      }
    };
  }
};

/* =========================================================
 * カイロ（袋）
 * ======================================================= */
const SEAM = 9, PAD = 22, CELL = 5;
let packSeq = 0;

class Pack {
  constructor(d, S) {
    this.id = packSeq++;
    this.def = d;
    this.shape = d.shape; this.w = d.w; this.h = d.h; this.tint = d.tint; this.pattern = d.pattern;
    this.x = d.x; this.y = d.y; this.rot = d.rot;
    this.la = d.la || 1;
    this.S = S;
    this.bw = d.w + PAD * 2; this.bh = d.h + PAD * 2;
    this.pts = shapePts(d.shape, d.w, d.h);
    this.path = pathFrom(this.pts);
    this.discR = 15;
    this.discRest = [d.disc[0] * d.w, d.disc[1] * d.h];
    this.discFrom = this.discRest.slice(); this.discTo = this.discRest.slice();
    this.disc = this.discRest.slice();
    this.face = !!d.face;
    this.phase = rnd() * TAU;

    this.state = 'liquid';
    this.gt = 0; this.st = 0; this.mt = 0;
    this.meltDur = 18; this.holdDur = 18;
    this.warm = 0; this.opq = 0; this.fillFrac = 0; this.meltFrac = 0;
    this.bloom = 0;
    this.sq = 0; this.sqv = 0;          // むにっ
    this.lift = 0; this.held = 0;
    this.slx = 0; this.sly = 0; this.slvx = 0; this.slvy = 0;   // ちゃぷちゃぷ
    this.vx = 0; this.vy = 0; this.px = this.x; this.py = this.y;
    this.clickT = 9;                     // 金属板アニメ
    this.rings = []; this.glints = [];
    this.hintT = rr(3, 7); this.hint = 0; this.autoAt = -1;
    this.lastActive = -999;
    this.grainAcc = 0; this.twinkAcc = 0; this.bubAcc = 0;

    this.buildMask();
    this.buildImages();
  }

  /* ---------- 準備 ---------- */
  buildMask() {
    const bw = Math.ceil(this.bw), bh = Math.ceil(this.bh);
    const c = mkCanvas(bw, bh), g = c.getContext('2d');
    g.translate(bw / 2, bh / 2); g.fillStyle = '#000'; g.fill(this.path);
    const id = g.getImageData(0, 0, bw, bh).data;
    this.mw = bw; this.mh = bh;
    this.mask = new Uint8Array(bw * bh);
    for (let i = 0; i < bw * bh; i++) this.mask[i] = id[i * 4 + 3] > 127 ? 1 : 0;
    // セル格子
    this.gw = Math.ceil(bw / CELL); this.gh = Math.ceil(bh / CELL);
    const N = this.gw * this.gh;
    this.cellIn = new Uint8Array(N);
    this.cells = [];
    for (let cy = 0; cy < this.gh; cy++) for (let cx = 0; cx < this.gw; cx++) {
      const x = cx * CELL + CELL / 2 - bw / 2, y = cy * CELL + CELL / 2 - bh / 2;
      if (this.inside(x, y)) { this.cellIn[cy * this.gw + cx] = 1; this.cells.push(cy * this.gw + cx); }
    }
    // 縁からの距離（溶ける順番に使う）
    const D = new Float32Array(N).fill(1e9), q = [];
    for (let i = 0; i < N; i++) if (!this.cellIn[i]) { D[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % this.gw, y = (i / this.gw) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= this.gw || ny >= this.gh) continue;
        const j = ny * this.gw + nx; if (D[j] > D[i] + 1) { D[j] = D[i] + 1; q.push(j); }
      }
    }
    this.edgeD = D;
    let mx = 1; for (const i of this.cells) mx = Math.max(mx, D[i]);
    this.edgeMax = mx;
  }
  inside(x, y) {
    const mx = (x + this.mw / 2) | 0, my = (y + this.mh / 2) | 0;
    if (mx < 0 || my < 0 || mx >= this.mw || my >= this.mh) return false;
    return this.mask[my * this.mw + mx] === 1;
  }
  cellXY(i) { return [(i % this.gw) * CELL + CELL / 2 - this.mw / 2, ((i / this.gw) | 0) * CELL + CELL / 2 - this.mh / 2]; }
  cellAt(x, y) {
    const cx = ((x + this.mw / 2) / CELL) | 0, cy = ((y + this.mh / 2) / CELL) | 0;
    if (cx < 0 || cy < 0 || cx >= this.gw || cy >= this.gh) return -1;
    return cy * this.gw + cx;
  }
  maxDist(ox, oy) {
    let m = 0;
    for (const i of this.cells) { const [x, y] = this.cellXY(i); m = Math.max(m, Math.hypot(x - ox, y - oy)); }
    return m;
  }
  noiseField(scale) {          // なめらかなノイズ 0..1
    const gw = this.gw, gh = this.gh, cs = scale;
    const nx = Math.ceil(gw / cs) + 2, ny = Math.ceil(gh / cs) + 2;
    const v = new Float32Array(nx * ny); for (let i = 0; i < v.length; i++) v[i] = rnd();
    const out = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const fx = x / cs, fy = y / cs, ix = fx | 0, iy = fy | 0, tx = smooth(fx - ix), ty = smooth(fy - iy);
      const a = v[iy * nx + ix], b = v[iy * nx + ix + 1], c = v[(iy + 1) * nx + ix], d = v[(iy + 1) * nx + ix + 1];
      out[y * gw + x] = lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
    }
    return out;
  }

  buildImages() {
    const S = this.S, bw = this.bw, bh = this.bh, w = this.w, h = this.h;
    const tint = this.tint, dark = mix3(tint, [40, 40, 60], 0.55), pale = mix3(tint, [255, 255, 255], 0.6);
    this.bodyColor = mix3(tint, [255, 255, 255], 0.78);
    this.bodyColor2 = mix3(tint, [236, 236, 244], 0.5);
    const newC = () => {
      const c = mkCanvas(bw * S, bh * S), g = c.getContext('2d');
      g.setTransform(S, 0, 0, S, S * bw / 2, S * bh / 2);
      return [c, g];
    };

    /* 袋本体（シール部分＋液体） */
    {
      const [c, g] = newC();
      g.lineJoin = 'round';
      g.strokeStyle = rgba(dark, 0.32); g.lineWidth = SEAM * 2 + 2.2; g.stroke(this.path);
      g.strokeStyle = rgba(pale, 0.62); g.lineWidth = SEAM * 2; g.stroke(this.path);
      // 溶着のつぶつぶ
      g.setLineDash([1.3, 2.6]); g.lineWidth = SEAM * 2 - 8;
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke(this.path);
      g.setLineDash([]);
      g.globalCompositeOperation = 'destination-out'; g.fill(this.path);
      g.globalCompositeOperation = 'source-over';
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) * 0.6);
      gr.addColorStop(0, rgba(tint, 0.42 * this.la)); gr.addColorStop(1, rgba(tint, 0.24 * this.la));
      g.fillStyle = gr; g.fill(this.path);
      g.strokeStyle = rgba(dark, 0.4); g.lineWidth = 1.4; g.stroke(this.path);
      this.baseImg = c;
    }

    /* つや・ふくらみ（いちばん上） */
    {
      const [c, g] = newC();
      g.save(); g.clip(this.path);
      const lg = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      lg.addColorStop(0, 'rgba(255,255,255,0.0)'); lg.addColorStop(0.55, 'rgba(50,40,70,0)'); lg.addColorStop(1, 'rgba(50,40,70,0.16)');
      g.strokeStyle = lg; g.lineWidth = 30; g.stroke(this.path);
      const lg2 = g.createLinearGradient(-w / 2, -h / 2, w * 0.15, h * 0.15);
      lg2.addColorStop(0, 'rgba(255,255,255,0.8)'); lg2.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = lg2; g.lineWidth = 8; g.stroke(this.path);
      g.save(); g.translate(-w * 0.17, -h * 0.2); g.rotate(-0.55); g.scale(1, 0.32);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.3);
      rg.addColorStop(0, 'rgba(255,255,255,0.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, w * 0.3, 0, TAU); g.fill(); g.restore();
      // 小さな光の点
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.ellipse(w * 0.22, -h * 0.26, 5, 2.2, -0.5, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(w * 0.28, -h * 0.2, 2, 1, -0.5, 0, TAU); g.fill();
      g.restore();
      // シールの縁のハイライト
      g.save(); g.lineJoin = 'round';
      const lg3 = g.createLinearGradient(-w / 2, -h / 2, 0, 0);
      lg3.addColorStop(0, 'rgba(255,255,255,0.7)'); lg3.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = lg3; g.lineWidth = 1.5;
      g.translate(-0.5, -0.5); g.scale(1 + (SEAM * 2 - 2) / w, 1 + (SEAM * 2 - 2) / h); g.stroke(this.path);
      g.restore();
      if (this.face) {           // くまの顔（袋に印刷）
        g.fillStyle = 'rgba(78,52,58,0.78)';
        g.beginPath(); g.ellipse(-w * 0.15, -h * 0.01, 6, 7.5, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(w * 0.15, -h * 0.01, 6, 7.5, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(0, h * 0.12, 10, 7, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(78,52,58,0.7)'; g.lineWidth = 2.6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(0, h * 0.15); g.lineTo(0, h * 0.2);
        g.arc(-7, h * 0.2, 7, 0, Math.PI * 0.85); g.moveTo(0, h * 0.2); g.arc(7, h * 0.2, 7, Math.PI, Math.PI * 0.15, true); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.beginPath(); g.arc(-w * 0.15 - 2, -h * 0.01 - 3, 2, 0, TAU); g.fill();
        g.beginPath(); g.arc(w * 0.15 - 2, -h * 0.01 - 3, 2, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,150,170,0.35)';
        g.beginPath(); g.ellipse(-w * 0.26, h * 0.1, 13, 8, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(w * 0.26, h * 0.1, 13, 8, 0, 0, TAU); g.fill();
      }
      this.glossImg = c;
    }

    /* 影・光の集まり（コースティクス）・ぬくもり */
    const outer = gg => { gg.lineJoin = 'round'; gg.lineWidth = SEAM * 2; gg.fill(this.path); gg.stroke(this.path); };
    this.shadow = blurImage(outer, bw, bh, 30, 12, 'rgba(70,45,20,1)', 1);
    {
      // 液体がレンズになって机に明るい光を落とす
      const tmp = mkCanvas(bw, bh), g = tmp.getContext('2d');
      g.translate(bw / 2, bh / 2);
      g.save(); g.scale(0.86, 0.86); g.clip(this.path);
      const rg = g.createRadialGradient(w * 0.08, h * 0.1, 0, w * 0.08, h * 0.1, Math.max(w, h) * 0.42);
      rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.5, 'rgba(0,0,0,0.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(-bw, -bh, bw * 2, bh * 2);
      g.restore();
      g.save(); g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.stroke(this.path); g.restore();
      const light = mix3(tint, [255, 252, 235], 0.5);
      this.caustic = blurImage(gg => gg.drawImage(tmp, -bw / 2, -bh / 2), bw, bh, 20, 7, rgba(light, 1), 1);
    }
    this.glow = blurImage(outer, bw, bh, 60, 30, 'rgba(255,150,60,1)', 0.5);

    /* 結晶レイヤー（固まり＝body、針＝needle） */
    {
      const [c, g] = newC(); g.clip(this.path);
      this.bodyCv = c; this.bodyG = g;
    }
    {
      const [c, g] = newC(); g.clip(this.path);
      this.warmCv = c; this.warmG = g;
    }
    {
      const [c, g] = newC(); g.clip(this.path); g.lineCap = 'round'; g.lineJoin = 'round';
      this.ndlCv = c; this.ndlG = g;
    }
    this.blob = makeSoftDot(48, this.bodyColor);
    this.blob2 = makeSoftDot(48, this.bodyColor2);
    this.blobW = makeSoftDot(48, mix3([255, 196, 150], tint, 0.12));
    this.discImgs = [makeDisc(this.discR, S, false), makeDisc(this.discR, S, true)];
    // 温かい色（multiply 用）
    this.warmFill = null;
  }

  /* ---------- 結晶化スタート ---------- */
  startGrowth(auto) {
    const ox = this.disc[0], oy = this.disc[1];
    const gen = GEN[this.pattern](this, ox, oy);
    // 前回の痕跡はうすくして残す
    const ng = this.ndlG;
    ng.save(); ng.setTransform(1, 0, 0, 1, 0, 0);
    ng.globalCompositeOperation = 'destination-out'; ng.fillStyle = 'rgba(0,0,0,0.55)';
    ng.fillRect(0, 0, this.ndlCv.width, this.ndlCv.height); ng.restore();

    // 到達時間フィールド（針から固まりがじわっと埋まる）
    const N = this.gw * this.gh;
    const T = new Float32Array(N).fill(1e9);
    for (const s of gen.segs) {
      const c = this.cellAt(s[2], s[3]);
      if (c >= 0 && this.cellIn[c] && s[4] < T[c]) T[c] = s[4];
    }
    let c0 = this.cellAt(ox, oy);
    if (c0 < 0 || !this.cellIn[c0]) {   // 念のため：いちばん近い内側のセルから始める
      let bd = 1e9;
      for (const i of this.cells) { const [x, y] = this.cellXY(i), d = (x - ox) ** 2 + (y - oy) ** 2; if (d < bd) { bd = d; c0 = i; } }
    }
    if (c0 >= 0) T[c0] = 0;
    const spd = this.noiseField(6);
    dijkstra(this.gw, this.gh, this.cellIn, T, spd, gen.vf);
    let segs = gen.segs;
    if (gen.extra) segs = segs.concat(gen.extra(T, (x, y) => this.cellAt(x, y)));
    segs.sort((a, b) => a[4] - b[4]);
    this.segs = segs; this.segI = 0;

    const nz = this.noiseField(4);
    const order = this.cells.filter(i => T[i] < 1e8).sort((a, b) => T[a] - T[b]);
    this.cOrder = order;
    this.cTime = new Float32Array(order.length);
    this.cA = new Float32Array(order.length);
    for (let k = 0; k < order.length; k++) {
      const i = order[k], [x, y] = this.cellXY(i);
      this.cTime[k] = T[i] + 0.45;
      this.cA[k] = clamp(gen.mod(x, y, nz[i]), 0, 1);
    }
    this.cI = 0;
    this.growEnd = Math.max(this.cOrder.length ? this.cTime[this.cOrder.length - 1] : 0, segs.length ? segs[segs.length - 1][4] : 0);

    this.state = 'grow'; this.gt = 0; this.fillFrac = 0;
    this.clickT = 0;
    this.rings.push({ t: 0 });
    this.lastActive = gameT;
    this.sqv += 1.6;
    this.autoAt = -1;
    SFX.click();
  }

  growStep() {
    const t = this.gt;
    // 固まり
    const bg = this.bodyG, wg = this.warmG, sz = CELL * 3.6;
    while (this.cI < this.cOrder.length && this.cTime[this.cI] <= t) {
      const [x, y] = this.cellXY(this.cOrder[this.cI]);
      const al = rr(0.55, 0.8);
      bg.globalAlpha = al;
      const j1 = (rnd() - 0.5) * CELL * 0.7, j2 = (rnd() - 0.5) * CELL * 0.7, s = sz * rr(0.85, 1.2);
      bg.drawImage(this.cA[this.cI] > rnd() ? this.blob : this.blob2, x + j1 - s / 2, y + j2 - s / 2, s, s);
      wg.globalAlpha = al; wg.drawImage(this.blobW, x + j1 - s / 2, y + j2 - s / 2, s, s);
      if (rnd() < 0.07) {   // ざらっとした粒
        bg.globalAlpha = rr(0.5, 0.9); bg.fillStyle = '#fff';
        bg.fillRect(x + j2, y + j1, 1.3, 1.3);
      }
      this.cI++;
    }
    bg.globalAlpha = 1; wg.globalAlpha = 1;
    this.fillFrac = this.cOrder.length ? this.cI / this.cOrder.length : 1;

    // 針
    const s0 = this.segI;
    while (this.segI < this.segs.length && this.segs[this.segI][4] <= t) this.segI++;
    if (this.segI > s0) {
      const g = this.ndlG, LW = [2.3, 1.45, 0.9];
      g.globalCompositeOperation = 'source-over';
      for (let pass = 0; pass < 2; pass++) {
        for (let cl = 0; cl < 3; cl++) {
          g.beginPath(); let any = false;
          for (let k = s0; k < this.segI; k++) {
            const s = this.segs[k]; if (s[5] !== cl) continue;
            if (pass === 0) { g.moveTo(s[0] + 0.7, s[1] + 1); g.lineTo(s[2] + 0.7, s[3] + 1); }
            else { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }
            any = true;
          }
          if (!any) continue;
          g.lineWidth = LW[cl] + (pass === 0 ? 0.3 : 0);
          g.strokeStyle = pass === 0 ? 'rgba(70,80,115,0.3)' : (cl === 2 ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.97)');
          g.stroke();
        }
      }
      // 先端のきらめき
      const n = this.segI - s0;
      for (let k = 0; k < Math.min(2, n); k++) {
        if (this.glints.length > 14 || rnd() > 0.35) continue;
        const s = this.segs[s0 + ((rnd() * n) | 0)];
        if (s[5] === 2) continue;
        this.glints.push({ x: s[2], y: s[3], t: 0, life: rr(0.4, 0.7), sz: rr(9, 15) });
      }
    }
    return this.segI >= this.segs.length && this.cI >= this.cOrder.length;
  }

  /* ---------- 溶ける ---------- */
  startMelt() {
    this.state = 'melt'; this.mt = 0; this.meltI = 0;
    const nz = this.noiseField(5), nz2 = this.noiseField(2);
    const M = new Float32Array(this.gw * this.gh);
    for (const i of this.cells) M[i] = 0.6 * (this.edgeD[i] / this.edgeMax) + 0.28 * nz[i] + 0.12 * nz2[i];
    this.mOrder = this.cells.slice().sort((a, b) => M[a] - M[b]);
    // 金属板はゆっくり場所が変わる（中で動いた）
    this.discFrom = this.discRest.slice();
    for (let k = 0; k < 20; k++) {
      const x = rr(-this.w * 0.28, this.w * 0.28), y = rr(-this.h * 0.28, this.h * 0.3);
      if (this.face && Math.abs(x) < this.w * 0.34 && y > -this.h * 0.14 && y < this.h * 0.27) continue;   // くまの顔の上は避ける
      if (this.inside(x, y) && this.inside(x + 18, y) && this.inside(x - 18, y) && this.inside(x, y + 18) && this.inside(x, y - 18)) { this.discTo = [x, y]; break; }
    }
    SFX.melt();
  }
  meltStep() {
    const p = clamp(this.mt / this.meltDur, 0, 1);
    const e = Math.pow(p, 1.25);
    const target = Math.floor(e * this.mOrder.length);
    const bg = this.bodyG, ng = this.ndlG, wg = this.warmG;
    bg.globalCompositeOperation = 'destination-out'; wg.globalCompositeOperation = 'destination-out';
    ng.globalCompositeOperation = 'destination-out';
    while (this.meltI < target) {
      const [x, y] = this.cellXY(this.mOrder[this.meltI]);
      const s = CELL * 3.6;
      bg.globalAlpha = 1; bg.drawImage(ERASE, x - s / 2, y - s / 2, s, s);
      wg.drawImage(ERASE, x - s / 2, y - s / 2, s, s);
      ng.globalAlpha = 0.17; ng.drawImage(ERASE, x - s / 2, y - s / 2, s, s);
      this.meltI++;
    }
    bg.globalCompositeOperation = 'source-over'; ng.globalCompositeOperation = 'source-over'; wg.globalCompositeOperation = 'source-over';
    bg.globalAlpha = 1; ng.globalAlpha = 1;
    this.meltFrac = this.mOrder.length ? this.meltI / this.mOrder.length : 1;
    const dp = smooth(clamp((p - 0.15) / 0.8, 0, 1));
    this.discRest = [lerp(this.discFrom[0], this.discTo[0], dp), lerp(this.discFrom[1], this.discTo[1], dp)];
    return p >= 1;
  }
  clearBody() {
    for (const g of [this.bodyG, this.warmG]) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, this.bodyCv.width, this.bodyCv.height); g.restore();
    }
  }

  /* ---------- 操作 ---------- */
  press() { this.sqv += 1.2; }
  tap(lx, ly) {
    this.lastActive = gameT;
    if (this.state === 'liquid' || this.state === 'melt') {
      if (this.state === 'melt') { this.fillFrac = 0; }
      this.startGrowth(false);
    } else {
      // 固まっている：むにっと押すと しゃりっ ときらきら
      this.sqv += 2.4;
      SFX.crunch();
      for (let k = 0; k < 6; k++) {
        const a = rnd() * TAU, d = rr(5, 40);
        const x = lx + Math.cos(a) * d, y = ly + Math.sin(a) * d;
        if (this.inside(x, y)) this.glints.push({ x, y, t: -k * 0.05, life: rr(0.5, 0.8), sz: rr(12, 20) });
      }
    }
  }

  /* ---------- 毎フレーム ---------- */
  update(dt) {
    // 位置の速度 → ちゃぷちゃぷ
    const vx = (this.x - this.px) / Math.max(dt, 1e-3), vy = (this.y - this.py) / Math.max(dt, 1e-3);
    const ax = (vx - this.vx) / Math.max(dt, 1e-3), ay = (vy - this.vy) / Math.max(dt, 1e-3);
    this.vx = vx; this.vy = vy; this.px = this.x; this.py = this.y;
    const liquid = 1 - this.opq;
    this.slvx += (-70 * this.slx - 5 * this.slvx - clamp(ax, -4000, 4000) * 0.012 * liquid) * dt;
    this.slvy += (-70 * this.sly - 5 * this.slvy - clamp(ay, -4000, 4000) * 0.012 * liquid) * dt;
    this.slx = clamp(this.slx + this.slvx * dt, -9, 9); this.sly = clamp(this.sly + this.slvy * dt, -9, 9);
    // むにっ
    this.sqv += (-260 * this.sq - 13 * this.sqv) * dt; this.sq += this.sqv * dt * 0.06;
    this.sq = clamp(this.sq, -0.08, 0.08);
    // 持ち上げ
    this.lift += ((this.held ? 1 : 0) - this.lift) * Math.min(1, dt * 12);

    // 金属板の位置（液体の揺れでずれる）
    const c = Math.cos(-this.rot), s = Math.sin(-this.rot);
    const lsx = this.slx * c - this.sly * s, lsy = this.slx * s + this.sly * c;
    const dx = this.discRest[0] - lsx * 1.4 * liquid, dy = this.discRest[1] - lsy * 1.4 * liquid;
    if (this.inside(dx, dy)) { this.disc[0] = dx; this.disc[1] = dy; }

    switch (this.state) {
      case 'grow': {
        this.gt += dt;
        // 音
        this.grainAcc += dt * 14 * (1 - this.fillFrac * 0.6);
        while (this.grainAcc > 1) { this.grainAcc -= rr(0.6, 1.4); SFX.grain(); }
        this.twinkAcc += dt;
        if (this.twinkAcc > 1.1) { this.twinkAcc = rr(-0.3, 0.3); SFX.twinkle(); }
        if (this.growStep()) {
          this.state = 'solid'; this.st = 0; this.holdDur = rr(16, 22);
          sched.lastGrowEnd = gameT;
          this.bloom = 1; SFX.warm();
        }
        break;
      }
      case 'solid':
        this.st += dt;
        // 刺激は一度に一つ：ほかが固まっている最中・溶けはじめは待つ
        if (this.st > this.holdDur && !this.held && quietFor(this)) this.startMelt();
        break;
      case 'melt':
        this.mt += dt;
        this.bubAcc += dt;
        if (this.bubAcc > 1.3) { this.bubAcc = rr(-0.6, 0.2); SFX.bubble(); }
        if (this.meltStep()) {
          this.clearBody();
          this.state = 'liquid'; this.fillFrac = 0; this.meltFrac = 0;
          this.discRest = this.discTo.slice();
        }
        break;
    }

    // ぬくもり・不透明度（ゆっくり追従＝じわじわ）
    let wT = 0, oT = 0;
    if (this.state === 'grow') { wT = this.fillFrac * 0.95; oT = this.fillFrac; }
    else if (this.state === 'solid') { wT = 1 - 0.15 * clamp(this.st / this.holdDur, 0, 1); oT = 1; }
    else if (this.state === 'melt') { wT = 0.85 * Math.max(0, 1 - this.meltFrac * 1.25); oT = 1 - this.meltFrac; }
    this.warm += (wT - this.warm) * Math.min(1, dt * 0.7);
    this.opq += (oT - this.opq) * Math.min(1, dt * 2);
    this.bloom = Math.max(0, this.bloom - dt * 0.55);

    // 金属板のヒント（ときどき光る）
    this.hint = Math.max(0, this.hint - dt * 1.1);
    // 自動でパチン（予告のきらめきのあと）
    if (this.autoAt >= 0) {
      this.autoAt -= dt;
      if (this.state !== 'liquid' || this.held) this.autoAt = -1;
      else if (this.autoAt <= 0) this.startGrowth(true);
    }

    this.clickT += dt;
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter(r => r.t < 0.9);
    for (const g of this.glints) g.t += dt;
    this.glints = this.glints.filter(g => g.t < g.life);
  }

  draw(g) {
    const lift = this.lift, bw = this.bw, bh = this.bh;
    const sqx = 1 + this.sq + lift * 0.035, sqy = 1 - this.sq + lift * 0.035;
    const shx = 9 + lift * 14, shy = 13 + lift * 20;
    const t = gameT;

    // 影
    g.save();
    g.translate(this.x + shx, this.y + shy); g.rotate(this.rot); g.scale(sqx, sqy);
    g.globalAlpha = (0.1 + 0.36 * this.opq) * (1 - lift * 0.3);
    g.drawImage(this.shadow.c, -this.shadow.w / 2, -this.shadow.h / 2, this.shadow.w, this.shadow.h);
    // 光の集まり（液体のときだけ）
    const liq = 1 - this.opq;
    if (liq > 0.02) {
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = Math.min(1, liq * (0.95 + 0.1 * Math.sin(t * 1.3 + this.phase)) * (1 - lift * 0.4));
      const wob = Math.sin(t * 0.9 + this.phase) * 1.2;
      g.translate(shx * 0.45 + this.slx * 0.8 + wob, shy * 0.45 + this.sly * 0.8);
      const cs = 1 + 0.02 * Math.sin(t * 1.1 + this.phase);
      g.scale(cs, cs);
      g.drawImage(this.caustic.c, -this.caustic.w / 2, -this.caustic.h / 2, this.caustic.w, this.caustic.h);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();

    // ぬくもりの光（机がほんのり）
    const wv = this.warm * (0.85 + 0.15 * Math.sin(t * 1.4 + this.phase)) + this.bloom * 0.45;
    if (wv > 0.01) {
      g.save();
      g.translate(this.x, this.y); g.rotate(this.rot); g.scale(sqx, sqy);
      g.globalAlpha = Math.min(1, wv * 0.42);
      g.drawImage(this.glow.c, -this.glow.w / 2, -this.glow.h / 2, this.glow.w, this.glow.h);
      g.restore();
    }

    // 本体
    g.save();
    g.translate(this.x, this.y - lift * 5); g.rotate(this.rot); g.scale(sqx, sqy);
    g.drawImage(this.baseImg, -bw / 2, -bh / 2, bw, bh);

    // 金属板
    const ct = this.clickT;
    const dsz = this.discImgs[0].sz;
    let dscale = 1;
    if (ct < 0.35) dscale = 1 - 0.12 * Math.sin(ct / 0.35 * Math.PI);
    const flipped = ct < 0.6 ? 1 : 0;
    g.save(); g.translate(this.disc[0], this.disc[1]); g.scale(dscale, dscale);
    g.drawImage(this.discImgs[flipped].c, -dsz / 2, -dsz / 2, dsz, dsz);
    g.restore();

    // 結晶
    if (this.state !== 'liquid') {
      g.globalAlpha = 0.95 * (this.state === 'melt' ? 1 - 0.25 * smooth(clamp(this.mt / this.meltDur, 0, 1)) : 1);
      const ba = g.globalAlpha;
      g.drawImage(this.bodyCv, -bw / 2, -bh / 2, bw, bh);
      const wa = Math.min(1, this.warm * 0.55 + this.bloom * 0.15);
      if (wa > 0.01) { g.globalAlpha = ba * wa; g.drawImage(this.warmCv, -bw / 2, -bh / 2, bw, bh); }
      g.globalAlpha = 1;
    }
    g.drawImage(this.ndlCv, -bw / 2, -bh / 2, bw, bh);

    // ほんのり温かい色
    if (this.warm > 0.01 || this.bloom > 0.01) {
      g.save(); g.clip(this.path);
      g.globalCompositeOperation = 'multiply';
      g.globalAlpha = Math.min(1, this.warm * 0.16 + this.bloom * 0.1);
      if (!this.warmFill) {
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(this.w, this.h) * 0.62);
        gr.addColorStop(0, 'rgb(255,182,128)'); gr.addColorStop(1, 'rgb(255,210,168)');
        this.warmFill = gr;
      }
      g.fillStyle = this.warmFill; g.fillRect(-bw / 2, -bh / 2, bw, bh);
      g.restore();
    }

    // つや
    g.save(); g.translate(this.slx * 0.25, this.sly * 0.25);
    g.drawImage(this.glossImg, -bw / 2, -bh / 2, bw, bh);
    g.restore();

    // パチンの輪
    for (const r of this.rings) {
      const p = r.t / 0.9;
      g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - p)})`;
      g.lineWidth = 3 * (1 - p) + 0.5;
      g.beginPath(); g.arc(this.disc[0], this.disc[1], this.discR + 4 + p * 46, 0, TAU); g.stroke();
    }
    // きらめき
    g.globalCompositeOperation = 'lighter';
    for (const gl of this.glints) {
      if (gl.t < 0) continue;
      const p = gl.t / gl.life, a = Math.sin(p * Math.PI);
      g.globalAlpha = a * 0.9; const s = gl.sz * (0.6 + 0.4 * a);
      g.drawImage(STAR, gl.x - s / 2, gl.y - s / 2, s, s);
    }
    const hint = Math.max(this.hint, this.autoAt >= 0 ? 0.65 + 0.35 * Math.sin(t * 5) : 0);
    if (hint > 0.01 && (this.state === 'liquid')) {
      const a = Math.sin(Math.min(1, hint) * Math.PI);
      g.globalAlpha = Math.max(a, this.autoAt >= 0 ? 0.7 : 0) * 0.95;
      const s = 34;
      g.drawImage(STAR, this.disc[0] - 6 - s / 2, this.disc[1] - 6 - s / 2, s, s);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.restore();
  }

  hit(x, y, margin) {
    const dx = x - this.x, dy = y - this.y, c = Math.cos(-this.rot), s = Math.sin(-this.rot);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    const ok = Math.abs(lx) < this.w / 2 + margin && Math.abs(ly) < this.h / 2 + margin;
    return ok ? [lx, ly] : null;
  }
}

/* 到達時間（ダイクストラ、8近傍） */
function dijkstra(gw, gh, cellIn, T, spd, vf) {
  const N = gw * gh, cap = N * 10;
  const hi = new Int32Array(cap), hk = new Float32Array(cap); let n = 0;
  const push = (i, k) => {
    if (n >= cap) return;
    let j = n++; hi[j] = i; hk[j] = k;
    while (j > 0) { const p = (j - 1) >> 1; if (hk[p] <= hk[j]) break; const ti = hi[p], tk = hk[p]; hi[p] = hi[j]; hk[p] = hk[j]; hi[j] = ti; hk[j] = tk; j = p; }
  };
  const pop = () => {
    const ri = hi[0], rk = hk[0]; n--;
    if (n > 0) {
      hi[0] = hi[n]; hk[0] = hk[n]; let j = 0;
      for (;;) {
        const l = j * 2 + 1, r = l + 1; let m = j;
        if (l < n && hk[l] < hk[m]) m = l; if (r < n && hk[r] < hk[m]) m = r;
        if (m === j) break;
        const ti = hi[m], tk = hk[m]; hi[m] = hi[j]; hk[m] = hk[j]; hi[j] = ti; hk[j] = tk; j = m;
      }
    }
    popI = ri; popK = rk;
  };
  let popI = 0, popK = 0;
  for (let i = 0; i < N; i++) if (cellIn[i] && T[i] < 1e8) push(i, T[i]);
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DD = [1, 1, 1, 1, SQ2, SQ2, SQ2, SQ2];
  while (n > 0) {
    pop(); const i = popI, k = popK;
    if (k > T[i]) continue;
    const x = i % gw, y = (i / gw) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
      const j = ny * gw + nx; if (!cellIn[j]) continue;
      const nk = k + DD[d] * CELL / (vf * (0.6 + 0.8 * spd[j]));
      if (nk < T[j]) { T[j] = nk; push(j, nk); }
    }
  }
}

/* =========================================================
 * 背景：日の当たる木のテーブル（上から見た実験台）
 * ======================================================= */
function buildBG() {
  bgCv = bgEl;
  bgCv.width = Math.round(W * DPR); bgCv.height = Math.round(H * DPR);
  bgCv.style.width = W + 'px'; bgCv.style.height = H + 'px';
  const g = bgCv.getContext('2d', { alpha: false });
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const R = mulberry32(12345);
  const r = () => R();

  // 板
  const plankH = 158 * K;
  const n = Math.ceil(H / plankH) + 2;
  for (let i = 0; i < n; i++) {
    const y0 = i * plankH - plankH * 0.42;
    const b = [228 + r() * 12 - 6, 199 + r() * 10 - 5, 158 + r() * 10 - 5];
    const lg = g.createLinearGradient(0, y0, 0, y0 + plankH);
    lg.addColorStop(0, rgba(mix3(b, [255, 240, 210], 0.12), 1));
    lg.addColorStop(1, rgba(mix3(b, [170, 120, 70], 0.08), 1));
    g.fillStyle = lg; g.fillRect(0, y0, W, plankH);
    g.save(); g.beginPath(); g.rect(0, y0, W, plankH); g.clip();
    // 木目
    for (let j = 0; j < 80; j++) {
      const yy = y0 + r() * plankH, a = 0.025 + r() * 0.08, lw = (0.5 + r() * 1.8) * K;
      g.strokeStyle = `rgba(150,98,52,${a})`; g.lineWidth = lw; g.beginPath();
      const f1 = (0.0015 + r() * 0.003) / K, f2 = (0.008 + r() * 0.02) / K, p1 = r() * TAU, p2 = r() * TAU;
      const A1 = (3 + r() * 9) * K, A2 = (0.4 + r() * 1.4) * K;
      for (let x = -10; x <= W + 12; x += 12) {
        const y = yy + A1 * Math.sin(x * f1 + p1) + A2 * Math.sin(x * f2 + p2);
        if (x === -10) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // 節
    if (r() < 0.6) {
      const kx = r() * W, ky = y0 + plankH * (0.3 + r() * 0.4);
      for (let q = 6; q >= 1; q--) {
        g.strokeStyle = `rgba(140,88,45,${0.05 + 0.02 * (6 - q)})`; g.lineWidth = 1.2 * K;
        g.beginPath(); g.ellipse(kx, ky, q * 9 * K, q * 2.6 * K, 0, 0, TAU); g.stroke();
      }
      g.fillStyle = 'rgba(130,80,40,0.18)'; g.beginPath(); g.ellipse(kx, ky, 6 * K, 2.4 * K, 0, 0, TAU); g.fill();
    }
    g.restore();
    // 継ぎ目
    g.fillStyle = 'rgba(110,70,35,0.32)'; g.fillRect(0, y0 + plankH - 1.6 * K, W, 1.6 * K);
    g.fillStyle = 'rgba(255,240,215,0.4)'; g.fillRect(0, y0 + plankH, W, 1 * K);
  }

  // まわりを少しだけ暗く
  const vg = g.createRadialGradient(W * 0.5, H * 0.52, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  vg.addColorStop(0, 'rgba(90,55,25,0)'); vg.addColorStop(1, 'rgba(90,55,25,0.2)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);

  // 窓からの日だまり
  const lit = mkCanvas(W, H), lg2 = lit.getContext('2d');
  const off = 20000;
  lg2.shadowColor = 'rgba(255,248,228,1)'; lg2.shadowBlur = 26 * K; lg2.shadowOffsetX = off;
  lg2.fillStyle = '#000';
  const map = (u, v) => [W * (0.06 + 0.66 * u + 0.2 * v) - off, H * (0.03 + 0.94 * v)];
  const panes = [[0, 0.495, 0, 0.27], [0.505, 1, 0, 0.27], [0, 0.495, 0.285, 1], [0.505, 1, 0.285, 1]];
  for (const [u0, u1, v0, v1] of panes) {
    lg2.beginPath();
    let p = map(u0, v0); lg2.moveTo(p[0], p[1]);
    p = map(u1, v0); lg2.lineTo(p[0], p[1]);
    p = map(u1, v1); lg2.lineTo(p[0], p[1]);
    p = map(u0, v1); lg2.lineTo(p[0], p[1]);
    lg2.closePath(); lg2.fill();
  }
  g.save();
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.85; g.drawImage(lit, 0, 0, W, H);
  g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3; g.drawImage(lit, 0, 0, W, H);
  g.restore();

  drawMittens(g);
  drawMug(g);
}

function drawMittens(g) {
  const mit = (x, y, rot, col) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(K, K);
    const body = new Path2D();
    body.moveTo(-34, 42); body.lineTo(-37, -18);
    body.bezierCurveTo(-38, -74, 36, -76, 35, -18); body.lineTo(34, 42); body.closePath();
    const thumb = new Path2D(); thumb.ellipse(-40, 2, 13, 27, -0.45, 0, TAU);
    // 影
    g.save(); g.shadowColor = 'rgba(70,40,20,0.35)'; g.shadowBlur = 14 * K * DPR; g.shadowOffsetX = 8 * K * DPR; g.shadowOffsetY = 11 * K * DPR;
    g.fillStyle = col; g.fill(thumb); g.fill(body); g.fillRect(-38, 38, 76, 34);
    g.restore();
    g.fillStyle = col; g.fill(thumb); g.fill(body);
    // 編み目
    const knit = (path) => {
      g.save(); g.clip(path);
      g.lineWidth = 1.5; g.lineCap = 'round';
      for (let yy = -80; yy < 50; yy += 6) for (let xx = -60; xx < 50; xx += 7) {
        g.strokeStyle = 'rgba(120,20,20,0.35)';
        g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 3.5, yy + 4); g.lineTo(xx + 7, yy); g.stroke();
        g.strokeStyle = 'rgba(255,200,190,0.18)';
        g.beginPath(); g.moveTo(xx + 0.5, yy - 1.2); g.lineTo(xx + 3.5, yy + 2.4); g.stroke();
      }
      // 白い雪もようの帯
      g.fillStyle = 'rgba(255,250,245,0.9)';
      for (let xx = -30; xx <= 30; xx += 12) { g.beginPath(); g.arc(xx, -6, 2.6, 0, TAU); g.fill(); }
      const sh = g.createLinearGradient(-40, -60, 40, 40);
      sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(60,0,0,0.2)');
      g.fillStyle = sh; g.fillRect(-80, -90, 160, 160);
      g.restore();
    };
    knit(thumb); knit(body);
    // そで口（白いゴム編み）
    const cuff = new Path2D(); cuff.roundRect ? cuff.roundRect(-39, 38, 78, 34, 6) : cuff.rect(-39, 38, 78, 34);
    g.fillStyle = '#f4efe6'; g.fill(cuff);
    g.save(); g.clip(cuff);
    for (let xx = -38; xx < 40; xx += 5) {
      g.fillStyle = 'rgba(160,150,140,0.35)'; g.fillRect(xx, 38, 1.6, 34);
    }
    const cs = g.createLinearGradient(0, 38, 0, 72); cs.addColorStop(0, 'rgba(0,0,0,0.12)'); cs.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = cs; g.fillRect(-40, 38, 80, 34);
    g.restore();
    g.restore();
  };
  mit(70 * K, H - 92 * K, -0.5, '#d9443d');
  mit(150 * K, H - 58 * K, 0.18, '#d24038');
}

function drawMug(g) {
  const x = W - 88 * K, y = 92 * K, R = 56 * K;
  g.save();
  // 影
  g.save(); g.shadowColor = 'rgba(70,40,20,0.35)'; g.shadowBlur = 16 * K * DPR; g.shadowOffsetX = 10 * K * DPR; g.shadowOffsetY = 14 * K * DPR;
  g.fillStyle = '#eee'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
  g.restore();
  // 取っ手
  g.lineWidth = 13 * K; g.strokeStyle = '#e9eef4'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - R * 0.35, y + R * 0.9); g.quadraticCurveTo(x - R * 0.2, y + R * 1.7, x + R * 0.45, y + R * 1.55); g.lineTo(x + R * 0.55, y + R * 0.8); g.stroke();
  g.lineWidth = 3 * K; g.strokeStyle = 'rgba(120,130,150,0.35)';
  g.beginPath(); g.moveTo(x - R * 0.25, y + R * 0.95); g.quadraticCurveTo(x - R * 0.1, y + R * 1.55, x + R * 0.4, y + R * 1.45); g.stroke();
  // ふち
  const rg = g.createRadialGradient(x - R * 0.4, y - R * 0.4, R * 0.1, x, y, R);
  rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, '#d7dee8');
  g.fillStyle = rg; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
  g.fillStyle = '#c3ccd8'; g.beginPath(); g.arc(x, y, R * 0.86, 0, TAU); g.fill();
  // ココア
  const cg = g.createRadialGradient(x - R * 0.2, y - R * 0.2, 0, x, y, R * 0.8);
  cg.addColorStop(0, '#9a6646'); cg.addColorStop(1, '#6d412a');
  g.fillStyle = cg; g.beginPath(); g.arc(x, y + R * 0.02, R * 0.8, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,240,225,0.5)';
  g.beginPath(); g.ellipse(x - R * 0.3, y - R * 0.35, R * 0.22, R * 0.07, -0.6, 0, TAU); g.fill();
  // 青い線（マグの模様）
  g.strokeStyle = 'rgba(90,140,200,0.7)'; g.lineWidth = 2.5 * K;
  g.beginPath(); g.arc(x, y, R * 0.93, 0, TAU); g.stroke();
  g.restore();
}

/* =========================================================
 * 世界
 * ======================================================= */
const DEFS = [
  { shape: 'heart', w: 252, h: 228, x: 210, y: 448, rot: -0.08, tint: [255, 140, 178], pattern: 'petal', disc: [-0.06, 0.02] },
  { shape: 'rect', w: 206, h: 288, x: 478, y: 456, rot: 0.05, tint: [205, 232, 250], la: 0.9, pattern: 'snow', disc: [0.04, 0.24] },
  { shape: 'circle', w: 238, h: 238, x: 748, y: 440, rot: 0, tint: [255, 214, 92], pattern: 'wave', disc: [0.2, 0.16] },
  { shape: 'bear', w: 232, h: 226, x: 1004, y: 458, rot: -0.06, tint: [196, 176, 246], pattern: 'feather', disc: [-0.13, 0.3], face: true }
];
let packs = [];
let sched = { first: 8.5, firstDone: false, lastGrowEnd: -99, lastAuto: -99, lastInput: -99, gap: 10, hintT: 3 };

function resize() {
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  K = Math.min(W / DW, H / DH);
  OX = (W - DW * K) / 2; OY = (H - DH * K) / 2;
  buildBG();
}

function init() {
  resize();
  const S = DPR * K;
  packs = DEFS.map(d => new Pack(d, Math.max(1, S)));
  window.addEventListener('resize', () => { resize(); clampPacks(); });
}
function viewBounds() {   // 設計座標での画面の範囲
  return [(-OX) / K, (-OY) / K, (W - OX) / K, (H - OY) / K];
}
function clampPacks() {
  const [x0, y0, x1, y1] = viewBounds();
  for (const p of packs) {
    const m = Math.min(p.w, p.h) * 0.35;
    p.x = clamp(p.x, x0 + m, x1 - m); p.y = clamp(p.y, y0 + m, y1 - m);
  }
}

/* 自動：最初の一つは開始すぐに、そのあとも時々ひとりでに */
function quietFor(self) {   // ほかに「始まったばかりの変化」がないか
  for (const p of packs) {
    if (p === self) continue;
    if (p.state === 'grow' || p.autoAt >= 0) return false;
    if (p.state === 'melt' && p.mt < 5) return false;
  }
  return true;
}
function scheduler(dt) {
  if (NOAUTO) return;
  if (!sched.firstDone) {
    if (gameT >= sched.first - 1.3) {
      sched.firstDone = true;
      if (quietFor(null)) {
        const p = packs.find(q => q.def === DEFS[1] && q.state === 'liquid') || packs.find(q => q.state === 'liquid');
        if (p) p.autoAt = 1.3;
      }
    }
    return;
  }
  if (!quietFor(null)) return;
  // 金属板のヒント：静かなときだけ、一度にひとつ
  sched.hintT -= dt;
  if (sched.hintT <= 0) {
    sched.hintT = rr(4, 7);
    const liq = packs.filter(p => p.state === 'liquid');
    if (liq.length) liq[(rnd() * liq.length) | 0].hint = 1;
  }
  const recentInput = gameT - sched.lastInput < 12;
  const wait = recentInput ? 26 : sched.gap;
  if (gameT - Math.max(sched.lastGrowEnd, sched.lastAuto) < wait) return;
  const cand = packs.filter(p => p.state === 'liquid' && !p.held && gameT - p.lastActive > 12);
  if (!cand.length) return;
  cand.sort((a, b) => a.lastActive - b.lastActive);
  const pick = cand[rnd() < 0.7 ? 0 : (rnd() * cand.length) | 0];
  pick.autoAt = 1.4;
  sched.lastAuto = gameT;
  sched.gap = rr(9, 14);
}

/* =========================================================
 * 入力（タップ＝パチン／ドラッグ＝カイロを動かす）
 * ======================================================= */
const ptrs = new Map();
function toDesign(cx, cy) { return [(cx - OX) / K, (cy - OY) / K]; }
function pick(x, y) {
  for (let i = packs.length - 1; i >= 0; i--) { const h = packs[i].hit(x, y, 14); if (h) return [packs[i], h]; }
  return [null, null];
}
function toFront(p) { const i = packs.indexOf(p); if (i >= 0) { packs.splice(i, 1); packs.push(p); } }

cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  sched.lastInput = gameT;
  if (e.pointerType === 'mouse') initAudio();
  const [x, y] = toDesign(e.clientX, e.clientY);
  const [p] = pick(x, y);
  const rec = { p: null, sx: x, sy: y, moved: false, drag: false, ox: 0, oy: 0 };
  if (p) {
    rec.p = p; p.press();
    if (!p.held) { rec.drag = true; p.held++; rec.ox = p.x - x; rec.oy = p.y - y; toFront(p); }
  }
  ptrs.set(e.pointerId, rec);
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
}, { passive: false });

cv.addEventListener('pointermove', e => {
  const rec = ptrs.get(e.pointerId); if (!rec) return;
  e.preventDefault();
  const [x, y] = toDesign(e.clientX, e.clientY);
  if (!rec.moved && Math.hypot(x - rec.sx, y - rec.sy) > 14) rec.moved = true;
  if (rec.moved && rec.drag && rec.p) {
    const [x0, y0, x1, y1] = viewBounds(), p = rec.p, m = Math.min(p.w, p.h) * 0.3;
    p.x = clamp(x + rec.ox, x0 + m, x1 - m); p.y = clamp(y + rec.oy, y0 + m, y1 - m);
  }
}, { passive: false });

function endPtr(e, cancel) {
  const rec = ptrs.get(e.pointerId); if (!rec) return;
  ptrs.delete(e.pointerId);
  initAudio();        // iPad はタッチを離した瞬間が音の解錠タイミング
  const [x, y] = toDesign(e.clientX, e.clientY);
  if (rec.p) {
    const p = rec.p;
    if (rec.drag) p.held = Math.max(0, p.held - 1);
    if (!rec.moved && !cancel) {
      const h = p.hit(x, y, 40) || [0, 0];
      p.tap(h[0], h[1]);
    } else if (rec.drag) {
      p.sqv += 1.8; SFX.drop(p.opq < 0.5); p.lastActive = gameT;
    }
  } else if (!rec.moved && !cancel) {
    // 机をとんっ：いちばん近い液体カイロの金属板がきらっ
    SFX.tok();
    let best = null, bd = 1e9;
    for (const p of packs) {
      if (p.state !== 'liquid') continue;
      const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; }
    }
    if (best) best.hint = 1;
  }
}
cv.addEventListener('pointerup', e => { e.preventDefault(); endPtr(e, false); }, { passive: false });
cv.addEventListener('pointercancel', e => endPtr(e, true));
window.addEventListener('touchend', () => initAudio(), { passive: true });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (!AC) return;
  if (document.hidden) AC.suspend && AC.suspend(); else AC.resume && AC.resume();
});

/* =========================================================
 * ループ
 * ======================================================= */
let lastNow = 0;
function frame(now) {
  const t = now / 1000;
  const dt = Math.min(0.05, Math.max(0, t - lastNow)) * SPEED;
  lastNow = t;
  gameT += dt;
  scheduler(dt);
  for (const p of packs) p.update(dt);
  // 描画
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(DPR * K, 0, 0, DPR * K, DPR * OX, DPR * OY);
  for (const p of packs) p.draw(ctx);
  requestAnimationFrame(frame);
}

init();
requestAnimationFrame(n => { lastNow = n / 1000; requestAnimationFrame(frame); });

// テスト用フック
window.__d07 = {
  packs: () => packs,
  state: () => packs.map(p => ({ id: p.id, pattern: p.pattern, state: p.state, warm: +p.warm.toFixed(2), fill: +p.fillFrac.toFixed(2) })),
  tap: i => { const p = packs.find(q => q.id === i); if (p) p.tap(p.disc[0], p.disc[1]); },
  time: () => gameT,
  audio: () => (AC ? AC.state : 'none')
};
})();
