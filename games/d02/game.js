/* まきばの わんちゃんと ひつじたち  (d02)
 * Canvas2D + WebAudio. 外部素材なし。
 * 座標: 地面座標 (x, z)。画面 y = HZ + z*FS。奥ほど小さく描く。
 */
'use strict';
(() => {
// ================================================================ basics
const cvs = document.getElementById('c');
const ctx = cvs.getContext('2d', { alpha: false });
const TAU = Math.PI * 2;
const R = Math.random;
const rnd = (a, b) => a + R() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const hyp = Math.hypot;
const appr = (v, target, rate, dt) => v + (target - v) * Math.min(1, rate * dt);
const easeOutBack = t => { t = clamp(t, 0, 1); const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function seeded(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgba(c, f = 1, a = 1) { return 'rgba(' + clamp(c[0] * f | 0, 0, 255) + ',' + clamp(c[1] * f | 0, 0, 255) + ',' + clamp(c[2] * f | 0, 0, 255) + ',' + a + ')'; }
function angWrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }

const params = new URLSearchParams(location.search);
const SPEED = clamp(parseFloat(params.get('speed') || '1') || 1, 0.1, 30);

// ================================================================ view / layout
let DPR = 1, cssW = 1, cssH = 1, W = 1430, H = 1000, K = 1, HZ = 270;
const FS = 0.62;                       // 奥行きの縮み
const L = {};
const sy = z => HZ + z * FS;
const gzOf = y => (y - HZ) / FS;
const scl = z => 0.7 + 0.4 * clamp((z * FS) / (H - HZ), 0, 1);

function layout() {
  HZ = Math.round(H * 0.27);
  L.xMin = 40; L.xMax = W - 26;
  L.zMin = gzOf(HZ + 82); L.zMax = gzOf(H - 32);
  // 囲いは右端に、上下いっぱいに置く（行き止まりの通路を作らない）
  L.penR = L.xMax; L.penL = L.penR - 390;
  L.penT = L.zMin - 8; L.penB = L.zMax + 6;
  const gm = (L.penT + L.penB) / 2 + 10;
  L.gateMid = gm; L.gateT = gm - 128; L.gateB = gm + 128; L.leaf = 126;
  L.farY = HZ + 34;
  const cols = [L.penL + 168, L.penL + 282];
  const rows = [0.1, 0.33, 0.62, 0.83].map(f => lerp(L.penT, L.penB, f));
  const order = [[1, 0], [0, 0], [1, 3], [0, 3], [1, 1], [1, 2], [0, 1], [0, 2]];
  L.home = order.map(([c, r]) => ({ x: cols[c], z: rows[r] }));
  L.hay = { x: L.penR - 44, z: gm };
  L.celebX = L.penL + 84;
  L.rail = [];
  for (let i = 0; i < 8; i++) L.rail.push(lerp(L.penL + 44, L.penR - 40, i / 7));
  L.dogRest = { x: L.penL - 140, z: L.gateB + 150 };
  L.sunSpots = [0.355, 0.395, 0.58, 0.615, 0.655, 0.315].map(f => f * W);
  buildFence();
}

// ================================================================ colors / constants
const COLORS = ['#ff8fc0', '#ffd23f', '#ffffff', '#b89cff', '#ff9d55', '#7fd0ff', '#ff7b7b', '#e68aff'];
const COLRGB = COLORS.map(hex2rgb);
const WOOL = [[246, 241, 228], [240, 232, 212], [248, 244, 234], [243, 236, 220]];
const FLEE_R = 240;
const GATE_OPEN = Math.PI - 0.22;
const SR = 31;           // 羊の半径（地面）
const DOG_R = 28;

// ================================================================ sprites
const SPR = {};
function buildSprites() {
  const S = 2.4;
  // shadow (circle; drawn squashed)
  { const c = mk(128, 128), g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(25,40,10,1)'); gr.addColorStop(0.45, 'rgba(25,40,10,0.6)'); gr.addColorStop(1, 'rgba(25,40,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); SPR.shadow = c; }
  // dust puff
  { const c = mk(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(226,214,180,0.9)'); gr.addColorStop(0.6, 'rgba(220,206,170,0.45)'); gr.addColorStop(1, 'rgba(220,206,170,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); SPR.puff = c; }
  // soft glow
  { const c = mk(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.3, 'rgba(255,250,210,0.6)'); gr.addColorStop(1, 'rgba(255,250,210,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); SPR.glow = c; }
  SPR.flower = COLORS.map(c => makeFlower(c, 30, S * 1.3));
  SPR.smallFlower = COLORS.map(c => makeFlower(c, 13, S * 1.6));
  SPR.crown = COLORS.map((c, i) => makeCrown(i, S * 1.4));
  SPR.tuft = [makeTuft(11, S), makeTuft(23, S), makeTuft(37, S)];
  SPR.clover = makeClover(S * 1.5);
  SPR.hay = makeHay(S);
  SPR.cloud = [makeCloud(5, 300, 110), makeCloud(9, 220, 90), makeCloud(13, 380, 130), makeCloud(17, 180, 70)];
  SPR.rainbow = makeRainbow();
  SPR.hand = makeHand(S);
  SPR.ball = WOOL.map(t => makeBall(t));
}
function makeBall(t) {
  const c = mk(48, 48), g = c.getContext('2d');
  const gr = g.createRadialGradient(18, 16, 2, 24, 24, 24);
  gr.addColorStop(0, rgba(t, 1.04)); gr.addColorStop(0.6, rgba(t, 0.97)); gr.addColorStop(0.85, rgba(t, 0.92, 0.9)); gr.addColorStop(1, rgba(t, 0.9, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(24, 24, 24, 0, TAU); g.fill();
  return c;
}

function makeFlower(col, size, S) {
  const c = mk(size * S, size * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(size / 2, size / 2);
  const rgb = hex2rgb(col);
  const white = col === '#ffffff';
  const n = white ? 12 : 8, pr = size * 0.46;
  for (let i = 0; i < n; i++) {
    g.save(); g.rotate(i / n * TAU + 0.2);
    const gr = g.createLinearGradient(0, 0, pr, 0);
    gr.addColorStop(0, rgba(rgb, white ? 0.86 : 0.8)); gr.addColorStop(0.5, rgba(rgb, 1.0)); gr.addColorStop(1, rgba(rgb, white ? 0.98 : 1.08));
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(pr * 0.55, 0, pr * 0.47, white ? pr * 0.15 : pr * 0.24, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(90,60,60,0.12)'; g.lineWidth = 0.5; g.stroke();
    g.restore();
  }
  const cr = pr * (white ? 0.28 : 0.3);
  const gr = g.createRadialGradient(-cr * 0.3, -cr * 0.3, 0, 0, 0, cr);
  gr.addColorStop(0, '#ffe680'); gr.addColorStop(0.7, '#f0b52a'); gr.addColorStop(1, '#c98a1a');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, cr, 0, TAU); g.fill();
  return c;
}

function makeCrown(ci, S) {
  const w = 44, h = 24, c = mk(w * S, h * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(w / 2, h / 2 + 2);
  // vine ring (back part)
  g.strokeStyle = '#5c9a3a'; g.lineWidth = 2.2;
  g.beginPath(); g.ellipse(0, 0, 17, 6, 0, Math.PI, TAU); g.stroke();
  // leaves
  const leaf = (x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = '#6fb04a'; g.beginPath(); g.ellipse(3, 0, 4, 1.8, 0, 0, TAU); g.fill(); g.restore(); };
  for (let i = 0; i < 7; i++) { const a = Math.PI + i / 6 * Math.PI; leaf(Math.cos(a) * 17, Math.sin(a) * 6, a + 1.6); }
  g.beginPath(); g.ellipse(0, 0, 17, 6, 0, 0, Math.PI); g.stroke();
  const pal = [ci, (ci + 1) % 8, ci, (ci + 3) % 8, ci];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * 0.92 + i / 4 * Math.PI * 1.16;
    const x = Math.cos(a) * 17, y = Math.sin(a) * 6;
    const fs = i === 2 ? 13 : 10.5;
    g.drawImage(makeFlowerCache(pal[i]), x - fs / 2, y - fs / 2 - 1, fs, fs);
  }
  return c;
}
const _fc = {};
function makeFlowerCache(i) { if (!_fc[i]) _fc[i] = makeFlower(COLORS[i], 13, 4); return _fc[i]; }

function makeTuft(seed, S) {
  const rr = seeded(seed);
  const w = 74, h = 50, c = mk(w * S, h * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(w / 2, h - 3);
  // base shadow
  g.fillStyle = 'rgba(30,60,15,0.25)'; g.beginPath(); g.ellipse(2, 0, 24, 5, 0, 0, TAU); g.fill();
  const cols = ['#4e8f2c', '#5fa035', '#6fb03f', '#7fbd4a', '#90c955', '#3f7a22'];
  for (let i = 0; i < 64; i++) {
    const bx = (rr() - 0.5) * 34, len = 18 + rr() * 26 * (1 - Math.abs(bx) / 26), lean = (rr() - 0.5) * 18 + bx * 0.35;
    g.strokeStyle = cols[(rr() * cols.length) | 0]; g.lineWidth = 1.3 + rr() * 1.1; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx, 0); g.quadraticCurveTo(bx + lean * 0.3, -len * 0.6, bx + lean, -len); g.stroke();
  }
  // clover leaves
  for (let i = 0; i < 6; i++) {
    const x = (rr() - 0.5) * 36, y = -2 - rr() * 6;
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU - 1.57; g.fillStyle = k % 2 ? '#5e9e38' : '#6caf43'; g.beginPath(); g.ellipse(x + Math.cos(a) * 2.6, y + Math.sin(a) * 1.6, 2.8, 2.0, a, 0, TAU); g.fill(); }
  }
  // highlight tips
  g.strokeStyle = 'rgba(220,245,160,0.5)'; g.lineWidth = 0.8;
  for (let i = 0; i < 16; i++) { const bx = (rr() - 0.5) * 26, len = 22 + rr() * 16; g.beginPath(); g.moveTo(bx, -len * 0.6); g.lineTo(bx + (rr() - 0.5) * 4, -len); g.stroke(); }
  return c;
}

function makeClover(S) {
  const s = 12, c = mk(s * S, s * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(s / 2, s / 2);
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, TAU), r = rnd(0, 4.2);
    g.fillStyle = i % 3 ? '#fbf3f6' : '#f2c6d6';
    g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r * 0.9, 1.6, 1.1, a, 0, TAU); g.fill();
  }
  return c;
}

function makeHay(S) {
  const w = 110, h = 62, c = mk(w * S, h * S), g = c.getContext('2d');
  const rr = seeded(77);
  g.scale(S, S); g.translate(w / 2, h - 6);
  g.fillStyle = 'rgba(60,45,10,0.3)'; g.beginPath(); g.ellipse(6, 2, 50, 9, 0, 0, TAU); g.fill();
  const gr = g.createRadialGradient(-12, -30, 4, 0, -10, 60);
  gr.addColorStop(0, '#f4dc8c'); gr.addColorStop(0.6, '#d8b55a'); gr.addColorStop(1, '#a98433');
  g.fillStyle = gr; g.beginPath(); g.moveTo(-48, 0); g.quadraticCurveTo(-40, -40, 0, -44); g.quadraticCurveTo(40, -40, 48, 0); g.closePath(); g.fill();
  const cols = ['#f6e39a', '#e5c96d', '#c9a64a', '#b08a36', '#fff0b8'];
  for (let i = 0; i < 420; i++) {
    const t = rr(), x = (rr() - 0.5) * 92 * (1 - t * 0.55), y = -t * 42;
    const a = rnd(-1.2, 1.2) + (x > 0 ? 0.3 : -0.3), l = 5 + rr() * 9;
    g.strokeStyle = cols[(rr() * cols.length) | 0]; g.lineWidth = 0.7 + rr() * 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.6); g.stroke();
  }
  return c;
}

function makeCloud(seed, w, h) {
  const rr = seeded(seed), S = 1.6;
  const c = mk(w * S, h * S), g = c.getContext('2d');
  g.scale(S, S);
  const blobs = [];
  for (let i = 0; i < 18; i++) {
    const x = lerp(w * 0.16, w * 0.84, rr());
    const top = 1 - Math.abs(x / w - 0.5) * 1.6;
    const r = h * (0.16 + rr() * 0.16) * (0.7 + top * 0.5);
    const y = h * 0.66 - rr() * h * 0.26 * top;
    blobs.push({ x, y, r });
  }
  for (const b of blobs) {
    const gr = g.createRadialGradient(b.x - b.r * 0.25, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.65, 'rgba(250,252,255,0.92)'); gr.addColorStop(1, 'rgba(240,246,252,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill();
  }
  g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(0, h * 0.3, 0, h);
  gr.addColorStop(0, 'rgba(180,200,225,0)'); gr.addColorStop(1, 'rgba(165,185,215,0.45)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  return { c, w, h };
}

function makeRainbow() {
  const w = 1200, h = 600, S = 0.6;
  const c = mk(w * S, h * S), g = c.getContext('2d');
  g.scale(S, S);
  const gr = g.createRadialGradient(w / 2, h, 0, w / 2, h, h);
  const st = [[0.78, 'rgba(160,90,255,0)'], [0.805, 'rgba(150,100,255,0.55)'], [0.83, 'rgba(70,120,255,0.7)'], [0.855, 'rgba(60,200,120,0.75)'],
    [0.88, 'rgba(255,235,60,0.8)'], [0.905, 'rgba(255,150,40,0.78)'], [0.93, 'rgba(255,70,70,0.7)'], [0.96, 'rgba(255,70,70,0)']];
  for (const [o, col] of st) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  return { c, w, h };
}

function makeHand(S) {
  // 人差し指を立てた手（指先 = (0,0)）
  const w = 80, h = 110, c = mk(w * S, h * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(26, 6);
  g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 8 * S; g.shadowOffsetY = 3 * S;
  g.fillStyle = 'rgba(255,255,255,0.96)';
  g.strokeStyle = 'rgba(90,78,66,0.85)'; g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(-7, 6); g.quadraticCurveTo(-7, -6, 0, -6); g.quadraticCurveTo(7, -6, 7, 6);
  g.lineTo(7, 34); g.quadraticCurveTo(13, 30, 18, 34); g.quadraticCurveTo(24, 32, 28, 38);
  g.quadraticCurveTo(34, 37, 36, 44); g.lineTo(36, 68); g.quadraticCurveTo(34, 92, 14, 96);
  g.lineTo(0, 96); g.quadraticCurveTo(-16, 90, -22, 70); g.lineTo(-30, 52);
  g.quadraticCurveTo(-33, 44, -26, 42); g.quadraticCurveTo(-20, 41, -16, 50); g.lineTo(-7, 60); g.closePath();
  g.fill(); g.shadowColor = 'transparent'; g.stroke();
  g.strokeStyle = 'rgba(150,140,130,0.35)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(18, 35); g.lineTo(18, 48); g.moveTo(28, 39); g.lineTo(28, 50); g.stroke();
  return { c, w, h, ox: 26, oy: 6 };
}

// ---- per-sheep wool sprite
function makeWool(seed, tint, lamb) {
  const rr = seeded(seed), S = 2.4;
  const w = 118, h = 78, c = mk(w * S, h * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(w / 2, h / 2);
  const rx = lamb ? 43 : 48, ry = lamb ? 27 : 29.5;
  let gr = g.createRadialGradient(-16, -14, 4, 0, 6, 62);
  gr.addColorStop(0, rgba(tint, 1.02)); gr.addColorStop(0.6, rgba(tint, 0.94)); gr.addColorStop(1, rgba(tint, 0.8));
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill();
  const cl = [];
  for (let i = 0; i < 120; i++) { const a = rr() * TAU, d = Math.sqrt(rr()); cl.push({ x: Math.cos(a) * rx * d * 0.9, y: Math.sin(a) * ry * d * 0.86, r: (lamb ? 4.2 : 5) + rr() * 4.5 }); }
  const nb = 34;
  for (let i = 0; i < nb; i++) { const a = i / nb * TAU + rr() * 0.12; cl.push({ x: Math.cos(a) * (rx - 4), y: Math.sin(a) * (ry - 4), r: (lamb ? 5.5 : 6.5) + rr() * 3.5 }); }
  cl.sort((a, b) => a.y - b.y);
  for (const k of cl) {
    const lit = 1.02 - (k.y / ry) * 0.1 - (k.x / rx) * 0.03;
    const gg = g.createRadialGradient(k.x - k.r * 0.35, k.y - k.r * 0.42, k.r * 0.08, k.x, k.y, k.r);
    gg.addColorStop(0, rgba(tint, lit + 0.04)); gg.addColorStop(0.7, rgba(tint, lit - 0.02)); gg.addColorStop(1, rgba(tint, lit - 0.1));
    g.fillStyle = gg; g.beginPath(); g.arc(k.x, k.y, k.r, 0, TAU); g.fill();
  }
  // curls
  g.lineWidth = 0.7;
  for (let i = 0; i < 70; i++) {
    const a = rr() * TAU, d = Math.sqrt(rr()); const x = Math.cos(a) * rx * d * 0.92, y = Math.sin(a) * ry * d * 0.9;
    g.strokeStyle = rgba([150, 128, 96], 1, 0.22); g.beginPath(); g.arc(x, y, 1.6 + rr() * 2.2, rr() * TAU, rr() * TAU + 3.5); g.stroke();
  }
  g.globalCompositeOperation = 'source-atop';
  gr = g.createLinearGradient(0, -ry - 6, 0, ry + 8);
  gr.addColorStop(0, 'rgba(255,255,248,0.3)'); gr.addColorStop(0.45, 'rgba(255,250,235,0)'); gr.addColorStop(0.75, 'rgba(150,120,80,0.12)'); gr.addColorStop(1, 'rgba(110,85,50,0.42)');
  g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h);
  return { c, w, h };
}

// ================================================================ background
let bgSky = null, bgLand = null;
function buildBackground() {
  const w = cvs.width, h = cvs.height;
  bgSky = mk(w, Math.ceil((HZ + 12) * K));
  bgLand = mk(w, h);
  // ---- sky
  const s = bgSky.getContext('2d');
  s.setTransform(K, 0, 0, K, 0, 0);
  let gr = s.createLinearGradient(0, 0, 0, HZ + 12);
  gr.addColorStop(0, '#5aa6ea'); gr.addColorStop(0.55, '#9dcef4'); gr.addColorStop(1, '#e6f4fb');
  s.fillStyle = gr; s.fillRect(0, 0, W, HZ + 12);
  gr = s.createRadialGradient(W * 0.1, -20, 10, W * 0.1, -20, 460);
  gr.addColorStop(0, 'rgba(255,253,236,0.95)'); gr.addColorStop(0.3, 'rgba(255,250,224,0.45)'); gr.addColorStop(1, 'rgba(255,250,224,0)');
  s.fillStyle = gr; s.fillRect(0, 0, W, HZ + 12);

  // ---- land
  const g = bgLand.getContext('2d');
  g.setTransform(K, 0, 0, K, 0, 0);
  const rr = seeded(1234);
  // far hills
  hill(g, HZ - 100, 26, 0.0042, 1.3, '#b2cfc8', '#a2c3b6', rr);
  hill(g, HZ - 62, 20, 0.0067, 4.1, '#98c08e', '#87b47a', rr);
  treeLine(g, HZ - 62, 20, 0.0067, 4.1, rr);
  hill(g, HZ - 26, 10, 0.009, 2.2, '#a9d06c', '#9cc862', rr);
  // trees & barn (behind far fence)
  bigTree(g, W * 0.045, HZ + 26, 1.0, rr);
  bigTree(g, W * 0.525, HZ + 8, 0.42, rr);
  bigTree(g, W * 0.86, HZ + 4, 0.36, rr);
  barn(g, W * 0.215, HZ + 14, 0.86);
  // field base
  gr = g.createLinearGradient(0, HZ + 20, 0, H);
  gr.addColorStop(0, '#a6cf66'); gr.addColorStop(0.35, '#86bc4b'); gr.addColorStop(1, '#5c9b34');
  g.fillStyle = gr; g.fillRect(0, HZ + 22, W, H - HZ - 22);
  // meadow strip behind fence
  g.fillStyle = '#a9d16c'; g.fillRect(0, HZ - 4, W, 28);
  // patches
  for (let i = 0; i < 70; i++) {
    const x = rr() * W, y = HZ + 40 + rr() * (H - HZ - 40), r = 40 + rr() * 140;
    const dry = rr() < 0.45;
    const pg = g.createRadialGradient(x, y, 0, x, y, r);
    pg.addColorStop(0, dry ? 'rgba(196,212,104,0.22)' : 'rgba(40,104,30,0.16)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(x, y); g.scale(1, 0.5); g.translate(-x, -y);
    g.fillStyle = pg; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
  }
  // blades
  const bcols = ['#4b8829', '#5a9731', '#69a63a', '#78b444', '#88c050', '#9acb5f', '#407a22', '#b0d673'];
  for (let pass = 0; pass < 2; pass++) {
    const paths = bcols.map(() => new Path2D());
    const N = pass === 0 ? 12000 : 15000;
    for (let i = 0; i < N; i++) {
      const t = pass === 0 ? rr() * 0.5 : 0.45 + rr() * 0.55;
      const y = HZ + 30 + t * (H - HZ - 28);
      const x = rr() * W;
      const k = scl(gzOf(y));
      const len = (4 + rr() * 8) * k;
      const lean = (rr() - 0.38) * 0.6;
      let ci = (rr() * 6) | 0; if (t < 0.25 && rr() < 0.6) ci = 4 + ((rr() * 4) | 0) % 4; if (rr() < 0.04) ci = 7;
      const p = paths[ci];
      p.moveTo(x, y); p.quadraticCurveTo(x + lean * len * 0.4, y - len * 0.6, x + lean * len, y - len);
    }
    g.lineWidth = pass === 0 ? 0.8 : 1.15; g.lineCap = 'round';
    for (let i = 0; i < bcols.length; i++) { g.strokeStyle = bcols[i]; g.stroke(paths[i]); }
  }
  // wild flowers
  for (let i = 0; i < 170; i++) {
    const y = HZ + 50 + rr() * (H - HZ - 60), x = rr() * W;
    const z = gzOf(y);
    if (x > L.penL - 20 && z > L.penT - 30 && z < L.penB + 20) continue;
    const k = scl(z), t = rr();
    if (t < 0.45) { // daisy
      g.fillStyle = '#ffffff'; for (let p = 0; p < 6; p++) { const a = p / 6 * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * 2.2 * k, y + Math.sin(a) * 1.3 * k, 1.6 * k, 0.9 * k, a, 0, TAU); g.fill(); }
      g.fillStyle = '#f2c230'; g.beginPath(); g.arc(x, y, 1.1 * k, 0, TAU); g.fill();
    } else if (t < 0.8) { // buttercup / dandelion
      g.fillStyle = '#ffd83a'; g.beginPath(); g.arc(x, y, 2.0 * k, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,220,0.8)'; g.beginPath(); g.arc(x - 0.6 * k, y - 0.6 * k, 0.8 * k, 0, TAU); g.fill();
    } else { // clover
      g.fillStyle = '#f4d6e2'; g.beginPath(); g.arc(x, y, 2.2 * k, 0, TAU); g.fill();
      g.fillStyle = '#e7b1c6'; g.beginPath(); g.arc(x + 0.6 * k, y + 0.6 * k, 1.2 * k, 0, TAU); g.fill();
    }
  }
  // sunlight wash from top-left
  gr = g.createRadialGradient(W * 0.12, HZ, 30, W * 0.12, HZ, W * 0.9);
  gr.addColorStop(0, 'rgba(255,250,215,0.22)'); gr.addColorStop(1, 'rgba(255,250,215,0)');
  g.fillStyle = gr; g.fillRect(0, HZ - 30, W, H - HZ + 30);
  // far fence
  farFence(g);
  // trodden ground in front of the gate
  { const gx = L.penL - 30, gy = sy(L.gateMid) + 4;
    g.save(); g.translate(gx, gy); g.scale(1, 0.55);
    const dg = g.createRadialGradient(0, 0, 10, 0, 0, 190);
    dg.addColorStop(0, 'rgba(178,150,98,0.85)'); dg.addColorStop(0.55, 'rgba(172,150,96,0.5)'); dg.addColorStop(1, 'rgba(170,150,96,0)');
    g.fillStyle = dg; g.beginPath(); g.arc(0, 0, 190, 0, TAU); g.fill(); g.restore();
    const sc = ['#e8d185', '#d6b964', '#f2e2a4'];
    for (let i = 0; i < 70; i++) {
      const a = rnd(Math.PI * 0.55, Math.PI * 1.45), d = Math.pow(rr(), 1.6) * 150;
      const x = gx + 20 + Math.cos(a) * d, y = gy + Math.sin(a) * d * 0.5, an = rr() * Math.PI, l = 4 + rr() * 7;
      g.strokeStyle = sc[i % 3]; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l * 0.5); g.stroke();
    }
  }
  // pen ground (straw)
  penGround(g, rr);
  // fence shadows (sun from upper-left)
  const yT = sy(L.penT), yB = sy(L.penB), yGT = sy(L.gateT), yGB = sy(L.gateB);
  gr = g.createLinearGradient(0, yT, 0, yT + 18); gr.addColorStop(0, 'rgba(40,40,10,0.22)'); gr.addColorStop(1, 'rgba(40,40,10,0)');
  g.fillStyle = gr; g.fillRect(L.penL, yT, L.penR - L.penL, 18);
  gr = g.createLinearGradient(0, yB, 0, yB + 18); gr.addColorStop(0, 'rgba(20,50,10,0.22)'); gr.addColorStop(1, 'rgba(20,50,10,0)');
  g.fillStyle = gr; g.fillRect(L.penL, yB, L.penR - L.penL, 18);
  gr = g.createLinearGradient(L.penL, 0, L.penL + 20, 0); gr.addColorStop(0, 'rgba(40,40,10,0.2)'); gr.addColorStop(1, 'rgba(40,40,10,0)');
  g.fillStyle = gr; g.fillRect(L.penL, yT, 20, yGT - yT); g.fillRect(L.penL, yGB, 20, yB - yGB);
  // gentle vignette
  gr = g.createRadialGradient(W * 0.5, H * 0.62, H * 0.35, W * 0.5, H * 0.62, W * 0.78);
  gr.addColorStop(0, 'rgba(30,60,20,0)'); gr.addColorStop(1, 'rgba(30,60,20,0.13)');
  g.fillStyle = gr; g.fillRect(0, HZ - 30, W, H - HZ + 30);
}

function hillY(x, base, amp, f, ph) { return base - amp * (0.6 * Math.sin(x * f + ph) + 0.3 * Math.sin(x * f * 2.3 + ph * 1.7) + 0.1 * Math.sin(x * f * 5.1 + ph * 0.3)); }
function hill(g, base, amp, f, ph, c1, c2) {
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hillY(x, base, amp, f, ph));
  g.lineTo(W, H); g.closePath();
  const gr = g.createLinearGradient(0, base - amp, 0, base + 60);
  gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fill();
}
function treeLine(g, base, amp, f, ph, rr) {
  for (let i = 0; i < 70; i++) {
    const x = rr() * W; if (rr() < 0.35) continue;
    const y = hillY(x, base, amp, f, ph) + 4;
    const r = 5 + rr() * 9;
    for (let k = 0; k < 3; k++) {
      const cx = x + (k - 1) * r * 0.7, cy = y - r * (k === 1 ? 1.1 : 0.7);
      const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.4, 1, cx, cy, r);
      gr.addColorStop(0, '#86ad78'); gr.addColorStop(1, '#5e8a5a');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    }
  }
}
function bigTree(g, x, y, k, rr) {
  // shadow
  g.fillStyle = 'rgba(30,60,20,0.25)'; g.beginPath(); g.ellipse(x + 30 * k, y + 2, 90 * k, 12 * k, 0, 0, TAU); g.fill();
  // trunk
  const tg = g.createLinearGradient(x - 14 * k, 0, x + 14 * k, 0);
  tg.addColorStop(0, '#8b6a4a'); tg.addColorStop(0.5, '#6a4b32'); tg.addColorStop(1, '#4a3324');
  g.fillStyle = tg;
  g.beginPath(); g.moveTo(x - 16 * k, y); g.quadraticCurveTo(x - 8 * k, y - 50 * k, x - 10 * k, y - 110 * k);
  g.lineTo(x + 10 * k, y - 110 * k); g.quadraticCurveTo(x + 8 * k, y - 50 * k, x + 18 * k, y); g.closePath(); g.fill();
  // canopy clusters
  const cl = [];
  for (let i = 0; i < 95; i++) {
    const a = rr() * TAU, d = Math.sqrt(rr());
    cl.push({ x: x + Math.cos(a) * 100 * k * d, y: y - 170 * k + Math.sin(a) * 72 * k * d, r: (14 + rr() * 16) * k });
  }
  cl.sort((a, b) => a.y - b.y);
  for (const c of cl) {
    const lit = clamp(1 - (c.y - (y - 240 * k)) / (150 * k) * 0.5 - (c.x - x) / (200 * k) * 0.3, 0, 1);
    const gr = g.createRadialGradient(c.x - c.r * 0.35, c.y - c.r * 0.4, c.r * 0.1, c.x, c.y, c.r);
    gr.addColorStop(0, rgba([120, 178, 80], 0.8 + lit * 0.35)); gr.addColorStop(0.7, rgba([70, 128, 52], 0.75 + lit * 0.3)); gr.addColorStop(1, rgba([40, 86, 36], 0.9));
    g.fillStyle = gr; g.beginPath(); g.arc(c.x, c.y, c.r, 0, TAU); g.fill();
  }
  // leaf speckles
  for (let i = 0; i < 260 * k; i++) {
    const a = rr() * TAU, d = Math.sqrt(rr()), lx = x + Math.cos(a) * 100 * k * d, ly = y - 170 * k + Math.sin(a) * 72 * k * d;
    const lit = (ly < y - 190 * k && lx < x + 30 * k) ? 1 : 0;
    g.fillStyle = lit ? 'rgba(190,225,130,0.55)' : 'rgba(30,70,30,0.35)';
    g.beginPath(); g.ellipse(lx, ly, 2.6 * k + 0.6, 1.6 * k + 0.4, rr() * 3, 0, TAU); g.fill();
  }
}
function barn(g, x, y, k) {
  const w = 120 * k, wh = 56 * k, sideW = 44 * k;
  // shadow
  g.fillStyle = 'rgba(30,60,20,0.25)'; g.beginPath(); g.ellipse(x + w * 0.2, y + 3, w * 0.8, 9 * k, 0, 0, TAU); g.fill();
  // side wall (right, darker, receding)
  g.fillStyle = '#8e2f24';
  g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2 + sideW, y - 10 * k); g.lineTo(x + w / 2 + sideW, y - wh - 10 * k); g.lineTo(x + w / 2, y - wh); g.closePath(); g.fill();
  // side roof
  g.fillStyle = '#4f4a46';
  g.beginPath(); g.moveTo(x + w / 2 + 4 * k, y - wh + 2 * k); g.lineTo(x + w / 2 + 4 * k + sideW, y - wh - 8 * k);
  g.lineTo(x + 30 * k + sideW, y - wh - 46 * k - 10 * k); g.lineTo(x + 30 * k, y - wh - 46 * k); g.closePath(); g.fill();
  // front wall (gambrel)
  const fg = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  fg.addColorStop(0, '#c9483a'); fg.addColorStop(1, '#a83a2e');
  g.fillStyle = fg;
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.lineTo(x + w / 2, y - wh);
  g.lineTo(x + 30 * k, y - wh - 46 * k); g.lineTo(x, y - wh - 62 * k); g.lineTo(x - 30 * k, y - wh - 46 * k); g.lineTo(x - w / 2, y - wh); g.closePath(); g.fill();
  // boards
  g.save(); g.clip();
  g.strokeStyle = 'rgba(80,20,15,0.25)'; g.lineWidth = 1;
  for (let bx = x - w / 2 + 8 * k; bx < x + w / 2; bx += 8 * k) { g.beginPath(); g.moveTo(bx, y); g.lineTo(bx, y - wh - 64 * k); g.stroke(); }
  g.restore();
  // roof trim
  g.strokeStyle = '#f4f1ea'; g.lineWidth = 3.4 * k; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x - w / 2 - 3 * k, y - wh); g.lineTo(x - 30 * k, y - wh - 46 * k); g.lineTo(x, y - wh - 62 * k); g.lineTo(x + 30 * k, y - wh - 46 * k); g.lineTo(x + w / 2 + 3 * k, y - wh); g.stroke();
  // door
  const dw = 46 * k, dh = 44 * k;
  g.fillStyle = '#b13d31'; g.fillRect(x - dw / 2, y - dh, dw, dh);
  g.strokeStyle = '#f4f1ea'; g.lineWidth = 2.6 * k;
  g.strokeRect(x - dw / 2, y - dh, dw, dh);
  g.beginPath(); g.moveTo(x - dw / 2, y - dh); g.lineTo(x + dw / 2, y); g.moveTo(x + dw / 2, y - dh); g.lineTo(x - dw / 2, y); g.moveTo(x, y - dh); g.lineTo(x, y); g.stroke();
  // loft window
  g.fillStyle = '#4a2a22'; g.fillRect(x - 10 * k, y - wh - 30 * k, 20 * k, 18 * k);
  g.strokeRect(x - 10 * k, y - wh - 30 * k, 20 * k, 18 * k);
  // silo
  const sx = x - w / 2 - 26 * k, sw = 30 * k, sh = 104 * k;
  const sg = g.createLinearGradient(sx - sw / 2, 0, sx + sw / 2, 0);
  sg.addColorStop(0, '#e6e1d6'); sg.addColorStop(0.5, '#cfc8ba'); sg.addColorStop(1, '#a59e92');
  g.fillStyle = sg; g.fillRect(sx - sw / 2, y - sh, sw, sh);
  g.strokeStyle = 'rgba(90,80,70,0.25)'; g.lineWidth = 1;
  for (let yy = y - sh + 10 * k; yy < y; yy += 10 * k) { g.beginPath(); g.moveTo(sx - sw / 2, yy); g.lineTo(sx + sw / 2, yy); g.stroke(); }
  g.fillStyle = '#8f8a86'; g.beginPath(); g.ellipse(sx, y - sh, sw / 2, 15 * k, 0, Math.PI, TAU); g.fill();
}
function farFence(g) {
  const y = L.farY, k = scl(gzOf(y));
  g.lineCap = 'butt';
  for (const h of [13, 28]) {
    g.strokeStyle = '#b69a74'; g.lineWidth = 4.2 * k; g.beginPath(); g.moveTo(0, y - h * k); g.lineTo(W, y - h * k); g.stroke();
    g.strokeStyle = 'rgba(240,225,195,0.7)'; g.lineWidth = 1.3 * k; g.beginPath(); g.moveTo(0, y - h * k - 1.4 * k); g.lineTo(W, y - h * k - 1.4 * k); g.stroke();
  }
  for (let x = 12; x < W; x += 58) {
    g.fillStyle = '#a3865f'; g.fillRect(x - 3.2 * k, y - 38 * k, 6.4 * k, 38 * k);
    g.fillStyle = '#c9ad84'; g.fillRect(x - 3.2 * k, y - 38 * k, 2.2 * k, 38 * k);
    g.fillStyle = 'rgba(30,60,20,0.2)'; g.fillRect(x, y, 10 * k, 3 * k);
  }
}
function penGround(g, rr) {
  const x0 = L.penL, x1 = L.penR, y0 = sy(L.penT), y1 = sy(L.penB);
  g.save();
  for (let i = 0; i < 4; i++) {
    g.fillStyle = 'rgba(214,190,118,' + (0.25 + i * 0.18) + ')';
    const m = (3 - i) * 4;
    g.beginPath(); roundRect(g, x0 - m + 2, y0 - m * 0.6 + 2, x1 - x0 + m * 2 - 4, y1 - y0 + m * 1.2 - 4, 10); g.fill();
  }
  const cols = ['#f0dc96', '#e2c675', '#c9a955', '#f7eab8', '#b79650', '#d8bb66'];
  const paths = cols.map(() => new Path2D());
  for (let i = 0; i < 4200; i++) {
    const x = x0 + 4 + rr() * (x1 - x0 - 8), y = y0 + 4 + rr() * (y1 - y0 - 8);
    const k = scl(gzOf(y)), a = rr() * Math.PI, l = (5 + rr() * 9) * k;
    const p = paths[(rr() * cols.length) | 0];
    p.moveTo(x, y); p.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5);
  }
  g.lineWidth = 1.05;
  for (let i = 0; i < cols.length; i++) { g.strokeStyle = cols[i]; g.stroke(paths[i]); }
  g.restore();
}
function roundRect(g, x, y, w, h, r) {
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

// ================================================================ trace layer (grass marks, petals, hay bits)
let trace = null, tctx = null, traceFadeT = 0;
function buildTrace() { trace = mk(W, H); tctx = trace.getContext('2d'); }
function fadeTrace(dt) {
  traceFadeT += dt;
  if (traceFadeT < 1.5) return;
  traceFadeT = 0;
  tctx.globalCompositeOperation = 'destination-out';
  tctx.fillStyle = 'rgba(0,0,0,0.03)';
  tctx.fillRect(0, 0, trace.width, trace.height);
  tctx.globalCompositeOperation = 'source-over';
}

// ================================================================ fence
const WOOD = { rail: '#b8936a', light: '#e2c79e', dark: '#7f6142', post: '#a8835a', postL: '#cfab7f', postD: '#7a5c3d' };
const RAILS = [17, 34, 50];
function buildFence() {
  L.fence = [];
  const { penL, penR, penT, penB, gateT, gateB } = L;
  L.fence.push({ key: penT - 0.5, draw: () => wallH(penL, penR, penT, 4) });
  L.fence.push({ key: penB + 0.5, draw: () => { wallH(penL, penR, penB, 4); drawRailFlowers(); } });
  const vSpans = (x, za, zb, n) => {
    for (let i = 0; i < n; i++) {
      const a = lerp(za, zb, i / n), b = lerp(za, zb, (i + 1) / n), first = i === 0;
      L.fence.push({ key: b, draw: () => spanV(x, a, b, first) });
    }
  };
  vSpans(penL, penT, gateT, 3);
  vSpans(penL, gateB, penB, 3);
  vSpans(penR, penT, penB, 7);
}
function post(x, z, ph = 60) {
  const k = scl(z), y = sy(z), w = 9.5 * k, h = ph * k;
  ctx.fillStyle = WOOD.post; ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = WOOD.postL; ctx.fillRect(x - w / 2, y - h, w * 0.34, h);
  ctx.fillStyle = WOOD.postD; ctx.fillRect(x + w * 0.2, y - h, w * 0.3, h);
  ctx.fillStyle = '#d9bd94'; ctx.beginPath(); ctx.ellipse(x, y - h, w / 2, w * 0.3, 0, 0, TAU); ctx.fill();
}
function rail(x1, z1, x2, z2, h, t = 6.6, col = WOOD.rail) {
  const k1 = scl(z1), k2 = scl(z2);
  const y1 = sy(z1) - h * k1, y2 = sy(z2) - h * k2;
  const k = (k1 + k2) / 2, lw = t * k;
  const dx = x2 - x1, dy = y2 - y1, dl = hyp(dx, dy) || 1;
  let nx = dy / dl, ny = -dx / dl; if (ny > 0 || (Math.abs(ny) < 0.01 && nx > 0)) { nx = -nx; ny = -ny; }
  ctx.lineCap = 'butt';
  ctx.strokeStyle = WOOD.dark; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1 - nx * lw * 0.12, y1 - ny * lw * 0.12 + lw * 0.12); ctx.lineTo(x2 - nx * lw * 0.12, y2 - ny * lw * 0.12 + lw * 0.12); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = lw * 0.85; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = WOOD.light; ctx.lineWidth = lw * 0.28; ctx.beginPath(); ctx.moveTo(x1 + nx * lw * 0.3, y1 + ny * lw * 0.3); ctx.lineTo(x2 + nx * lw * 0.3, y2 + ny * lw * 0.3); ctx.stroke();
}
function wallH(xa, xb, z, n) {
  for (const h of RAILS) rail(xa, z, xb, z, h);
  for (let i = 0; i <= n; i++) post(lerp(xa, xb, i / n), z);
}
function spanV(x, za, zb, first) {
  if (first) post(x, za);
  for (const h of RAILS) rail(x, za, x, zb, h, 5.6);
  post(x, zb);
}
// gate leaves: 0 = upper leaf (hinge at gateT), 1 = lower leaf (hinge at gateB)
function leafEnds(i) {
  const a = G.gateAng; // 0 closed .. PI open
  const hz = i === 0 ? L.gateT : L.gateB;
  const sgn = i === 0 ? 1 : -1;
  const hx = L.penL - 3;
  const dx = -Math.sin(a), dz = Math.cos(a) * sgn;
  return { hx, hz, ex: hx + dx * L.leaf, ez: hz + dz * L.leaf };
}
function drawLeaf(i) {
  const e = leafEnds(i);
  const k1 = scl(e.hz), k2 = scl(e.ez);
  for (const h of [12, 26, 40, 52]) rail(e.hx, e.hz, e.ex, e.ez, h, 5, '#c9a679');
  // diagonal brace
  const y1 = sy(e.hz) - 12 * k1, y2 = sy(e.ez) - 52 * k2;
  ctx.strokeStyle = '#a5845c'; ctx.lineWidth = 4.2 * (k1 + k2) / 2; ctx.beginPath(); ctx.moveTo(e.hx, y1); ctx.lineTo(e.ex, y2); ctx.stroke();
  // stiles
  for (const [x, z, k] of [[e.hx, e.hz, k1], [e.ex, e.ez, k2]]) {
    const y = sy(z); ctx.fillStyle = '#b8915f'; ctx.fillRect(x - 3 * k, y - 56 * k, 6 * k, 54 * k);
    ctx.fillStyle = '#dcc093'; ctx.fillRect(x - 3 * k, y - 56 * k, 2 * k, 54 * k);
  }
  post(e.hx, e.hz, 64);
}

// ================================================================ audio
const AU = { ctx: null, master: null, noise: null, ambient: false, lastBleat: -9, greeted: false };
function initAudio() {
  try {
    if (!AU.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      AU.ctx = new AC();
      const c = AU.ctx;
      AU.master = c.createGain(); AU.master.gain.value = 0.7;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
      AU.master.connect(comp); comp.connect(c.destination);
      const len = c.sampleRate * 3, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      AU.noise = b;
      const wl = c.sampleRate * 0.5, wb = c.createBuffer(1, wl, c.sampleRate), wd = wb.getChannelData(0);
      for (let i = 0; i < wl; i++) wd[i] = Math.random() * 2 - 1;
      AU.white = wb;
    }
    const c = AU.ctx;
    const src = c.createBufferSource(); src.buffer = c.createBuffer(1, 1, 22050); src.connect(c.destination); src.start(0);
    if (c.state !== 'running') {
      const p = c.resume();
      if (p && p.then) p.then(onAudioReady, () => {});
    } else onAudioReady();
  } catch (e) { /* 音が出なくても遊べる */ }
}
function onAudioReady() {
  if (!AU.ctx || AU.ctx.state !== 'running') return;
  if (!AU.ambient) { AU.ambient = true; startAmbient(); }
  if (!AU.greeted) { AU.greeted = true; woof(1, 0.8); }
}
const AUok = () => AU.ctx && AU.ctx.state === 'running';
function startAmbient() {
  const c = AU.ctx;
  const src = c.createBufferSource(); src.buffer = AU.noise; src.loop = true;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
  const g = c.createGain(); g.gain.value = 0.035;
  const lfo = c.createOscillator(); lfo.frequency.value = 0.08;
  const lg = c.createGain(); lg.gain.value = 0.02; lfo.connect(lg); lg.connect(g.gain);
  src.connect(lp); lp.connect(g); g.connect(AU.master);
  src.start(); lfo.start();
}
function bleat(pitch = 1, vol = 1, dur = 0.72) {
  if (!AUok()) return;
  const c = AU.ctx, now = c.currentTime;
  if (now - AU.lastBleat < 0.45) return;
  AU.lastBleat = now;
  const t = now + 0.01, f0 = 290 * pitch;
  const o = c.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0 * 0.8, t);
  o.frequency.linearRampToValueAtTime(f0, t + 0.07);
  o.frequency.linearRampToValueAtTime(f0 * 0.95, t + dur * 0.65);
  o.frequency.linearRampToValueAtTime(f0 * 0.78, t + dur);
  const lfo = c.createOscillator(); lfo.frequency.value = rnd(7.5, 9.5);
  const lf = c.createGain(); lf.gain.value = f0 * 0.035; lfo.connect(lf); lf.connect(o.frequency);
  const trem = c.createGain(); trem.gain.value = 0.72;
  const la = c.createGain(); la.gain.value = 0.28; lfo.connect(la); la.connect(trem.gain);
  o.connect(trem);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6;
  lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(3400, t + 0.09); lp.frequency.linearRampToValueAtTime(1800, t + dur);
  trem.connect(lp);
  const out = c.createGain(); out.gain.value = 0;
  const fm = pitch > 1.35 ? 1.15 : 1;
  for (const [f, q, gg] of [[720, 4, 1], [1250, 6, 0.6], [2550, 8, 0.25]]) {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * fm; bp.Q.value = q;
    const ga = c.createGain(); ga.gain.value = gg; lp.connect(bp); bp.connect(ga); ga.connect(out);
  }
  const v = 0.55 * vol;
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(v, t + 0.05);
  out.gain.setValueAtTime(v, t + dur * 0.55); out.gain.linearRampToValueAtTime(0, t + dur);
  out.connect(AU.master);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}
function woof(n = 1, vol = 1) {
  if (!AUok()) return;
  const c = AU.ctx;
  for (let i = 0; i < n; i++) {
    const t = c.currentTime + 0.01 + i * 0.24;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(470, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.05); o.frequency.exponentialRampToValueAtTime(210, t + 0.16);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.4;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2000;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32 * vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    o.connect(bp); bp.connect(lp); lp.connect(g); g.connect(AU.master);
    o.start(t); o.stop(t + 0.22);
  }
}
function note(freq, when = 0, vol = 0.14, dur = 1.3) {
  if (!AUok()) return;
  const c = AU.ctx, t = c.currentTime + 0.01 + when;
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  g.connect(AU.master);
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq; o.connect(g);
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 4.01;
  const g2 = c.createGain(); g2.gain.setValueAtTime(vol * 0.18, t); g2.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.25); o2.connect(g2); g2.connect(AU.master);
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
function pop() {
  if (!AUok()) return;
  const c = AU.ctx, t = c.currentTime + 0.01;
  const o = c.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.08);
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + 0.2);
}
function sparkleSnd(n = 4, when = 0) { for (let i = 0; i < n; i++) note([2093, 2637, 3136, 2349, 3520][i % 5], when + i * 0.07, 0.035, 0.5); }
function thud(vol = 1) {
  if (!AUok()) return;
  const c = AU.ctx, t = c.currentTime + 0.01;
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + 0.2);
  const n = c.createBufferSource(); n.buffer = AU.white;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
  const g2 = c.createGain(); g2.gain.setValueAtTime(0.05 * vol, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  n.connect(f); f.connect(g2); g2.connect(AU.master); n.start(t); n.stop(t + 0.12);
}
function chirp(n = 3, when = 0, vol = 1) {
  if (!AUok()) return;
  const c = AU.ctx, base = rnd(2900, 3600);
  for (let i = 0; i < n; i++) {
    const t = c.currentTime + 0.01 + when + i * rnd(0.11, 0.16);
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * 1.45, t + 0.04); o.frequency.linearRampToValueAtTime(base * 1.05, t + 0.09);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035 * vol, t + 0.01); g.gain.linearRampToValueAtTime(0, t + 0.09);
    o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + 0.1);
  }
}
const NOTE = { C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.5, G4: 392, A4: 440, C4: 261.63, E4: 329.63, G6: 1567.98 };

// ================================================================ state
const sheep = [], tufts = [], parts = [], fluff = [], flies = [], birds = [], clouds = [], cshadows = [], sunflowers = [];
let dog = null;
const G = {
  t: 0, mode: 'play', ft: 0, fi: 0, round: 0,
  penCount: 0, celebQ: [], celeb: null, firstDone: false,
  rail: [], idleT: 0, userEver: false, noEntryT: 0, herdCool: 0,
  tint: 0, tintT: 0, rainbow: 0, rainbowT: 0, gateAng: GATE_OPEN, gateT: GATE_OPEN,
  hand: 0, handOn: false, handX: 0, handY: 0, handPress: 0,
  hopCool: 8, birdT: 12, bleatT: 9, chirpT: 5,
};
for (let i = 0; i < 8; i++) G.rail.push({ b: 0, target: 0, ci: 0, t: 0 });

function makeTuftObj(x, z) { return { x, z, h: 1, v: (R() * 3) | 0, fl: [[-8, -30], [6, -36], [12, -27]].slice(0, 2 + ((R() * 2) | 0)), shake: 0 }; }

function makeSheep(i, o) {
  const lamb = !!o.lamb;
  const ti = lamb ? 2 : i % WOOL.length, tint = WOOL[ti];
  const s = {
    i, lamb, black: !!o.black, mom: o.mom === undefined ? -1 : o.mom,
    size: lamb ? 0.68 : 0.95 + ((i * 37) % 10) / 100,
    x: o.x, z: o.z, px: o.x, pz: o.z, vx: 0, vz: 0,
    face: o.face || (R() < 0.5 ? 1 : -1), flip: 1,
    state: o.state || 'idle', st: 0, dur: rnd(2, 5), tx: o.x, tz: o.z, spd: 34, tuft: null,
    walk: rnd(0, TAU), walkAmt: 0,
    head: 0, headTgt: 0, tilt: 0, lie: 0, lieTgt: 0, sleep: false,
    blinkT: rnd(1, 4), blink: 0, chew: 0, earT: rnd(2, 6), ear: 0, breath: rnd(0, TAU),
    alarm: 0, calmT: 0, jump: 0, jv: 0, squash: 0,
    inPen: false, home: -1, slot: -1, crown: 0, crownT: 0, crownFall: 0,
    ci: o.ci, tint, ti, awake: rnd(0, 40), sleepAfter: rnd(70, 120), hit: false,
    wool: makeWool(101 + i * 17, tint, lamb), stuckT: 0, slipT: 0, dsp: 0, leaveStep: 0, curious: false, wait: 0,
  };
  s.headGrad = null;
  s.flip = s.face;
  if (s.state === 'sleep') { s.lie = 1; s.lieTgt = 1; s.sleep = true; s.dur = rnd(14, 22); }
  if (s.state === 'graze') { s.head = 1; s.headTgt = 1; s.dur = rnd(10, 16); }
  return s;
}

function initWorld() {
  const rr = seeded(7);
  tufts.length = 0;
  const lead = { x: L.penL - 205, z: L.gateMid - 10 };
  tufts.push(makeTuftObj(lead.x + 52, lead.z + 6));
  let tries = 0;
  while (tufts.length < 13 && tries++ < 800) {
    const x = lerp(L.xMin + 70, L.penL - 70, rr()), z = lerp(L.zMin + 40, L.zMax - 30, rr());
    if (x > L.penL - 330 && Math.abs(z - L.gateMid) < 230) continue;
    if (tufts.some(t => hyp(t.x - x, (t.z - z) * 1.3) < 170)) continue;
    tufts.push(makeTuftObj(x, z));
  }

  const fx = f => lerp(L.xMin + 90, L.penL - 340, f), fz = f => lerp(L.zMin + 50, L.zMax - 60, f);
  const roster = [
    { black: false, x: lead.x, z: lead.z, face: 1, state: 'graze' },
    { black: true, x: fx(0.12), z: fz(0.22), state: 'graze' },
    { black: false, x: fx(0.42), z: fz(0.12), state: 'idle' },
    { lamb: true, mom: 2, x: fx(0.42) + 70, z: fz(0.12) + 60, state: 'idle' },
    { black: true, x: fx(0.2), z: fz(0.78), state: 'sleep' },
    { black: false, x: fx(0.62), z: fz(0.6), state: 'graze' },
    { lamb: true, mom: 5, x: fx(0.62) - 80, z: fz(0.6) + 50, state: 'sleep' },
    { black: true, x: fx(0.95), z: fz(0.9), state: 'idle' },
  ];
  sheep.length = 0;
  roster.forEach((o, i) => { o.ci = i; sheep.push(makeSheep(i, o)); });
  sheep[0].tuft = tufts[0];

  dog = {
    x: L.penL - 470, z: L.gateMid + 40, px: 0, pz: 0, vx: 0, vz: 0, face: 1, flip: 1,
    ctrl: false, tx: 0, tz: 0, mode: 'sit', mt: 0, mdur: 99,
    sit: 1, lie: 0, sitT: 1, lieT: 0, legPh: 0, tailPh: 0, wag: 0.6, tongue: 0, sniff: 0,
    hop: 0, hv: 0, doze: 0, herd: null, herdSpd: 150, trailT: 0, speed: 0, ear: 0, releaseT: 0,
  };

  clouds.length = 0;
  for (let i = 0; i < 5; i++) clouds.push({ x: rnd(-100, W), y: rnd(20, HZ - 150), sp: rnd(5, 11), i: i % 4, s: rnd(0.7, 1.05) });
  cshadows.length = 0;
  cshadows.push({ x: W * 0.2, z: L.zMin + 250, rx: 300, rz: 200, sp: 9 });
  cshadows.push({ x: -W * 0.5, z: L.zMax - 200, rx: 380, rz: 230, sp: 7 });
  flies.length = 0;
  for (let i = 0; i < 2; i++) flies.push({ x: rnd(100, W * 0.6), y: rnd(HZ + 120, H - 100), a: rnd(0, TAU), t: rnd(0, 10), ph: 0, mode: 'fly', mt: rnd(8, 20), col: i ? '#fff8d8' : '#fff36a', rest: null });
  sunflowers.length = 0;
  for (let i = 0; i < L.sunSpots.length; i++) sunflowers.push({ x: L.sunSpots[i], g: 0, tgt: 0 });
}

// ================================================================ helpers
function addPart(p) { if (parts.length < 320) parts.push(p); }
function gateAim(x, z) {
  if (x > L.penL - 60) {
    if (z < L.penT + 10) return { x: L.penL - 80, z: L.penT - 50 };
    if (z > L.penB - 10) return { x: L.penL - 80, z: L.penB + 50 };
  }
  if (x > L.penL - 150 && z > L.gateT + 12 && z < L.gateB - 12) return { x: L.penL + 140, z: clamp(z, L.gateT + 50, L.gateB - 50) };
  return { x: L.penL - 50, z: L.gateMid };
}
function insidePenRect(x, z, m = 0) { return x > L.penL - m && x < L.penR + m && z > L.penT - m && z < L.penB + m; }
const fieldOK = (x, z, m = 60) => x > L.xMin + 40 && x < L.penL - m && z > L.zMin + 10 && z < L.zMax - 10;
function randomFieldPoint() {
  for (let i = 0; i < 30; i++) {
    const x = rnd(L.xMin + 60, L.penL - 90), z = rnd(L.zMin + 30, L.zMax - 30);
    if (fieldOK(x, z, 90)) return { x, z };
  }
  return { x: W * 0.3, z: (L.zMin + L.zMax) / 2 };
}
function sheepScreen(s) { const k = scl(s.z) * s.size; return { x: s.x, y: sy(s.z) - 46 * k - s.jump, r: 58 * k }; }
function hopSheep(s, h) { if (s.jump > 0.5) return; s.jv = Math.sqrt(2 * 1700 * h); s.jump = 0.01; s.squash = 0.6; }
function dustPuff(x, y, n = 5, k = 1) {
  for (let i = 0; i < n; i++) addPart({ type: 'dust', x: x + rnd(-20, 20) * k, y: y + rnd(-3, 3), vx: rnd(-30, 30), vy: rnd(-18, -4), r: rnd(6, 12) * k, life: 0, max: rnd(0.9, 1.5) });
}
function petals(x, y, gy, ci, n) {
  for (let i = 0; i < n; i++) addPart({ type: 'petal', x: x + rnd(-10, 10), y: y + rnd(-6, 6), vx: rnd(-50, 50), vy: rnd(-70, -10), gy: gy + rnd(-8, 10), rot: rnd(0, TAU), vr: rnd(-6, 6), ph: rnd(0, TAU), ci, life: 0 });
}
function sparkles(x, y, n, rad = 40) {
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), r = rnd(0, rad); addPart({ type: 'spark', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 - 20, life: 0, max: rnd(0.6, 1.1), sz: rnd(5, 10), delay: rnd(0, 0.25) }); }
}

// ================================================================ input
const ptr = { down: false, id: null, x: 0, y: 0, sx: 0, sy: 0, t0: 0, moved: 0, hitSheep: null, hitDog: false, dragging: false };
function evPos(e) { return { x: e.clientX / cssW * W, y: e.clientY / cssH * H }; }
function hitTest(x, y) {
  // dog
  const dk = scl(dog.z);
  if (hyp(x - dog.x, (y - (sy(dog.z) - 40 * dk - dog.hop)) * 1.2) < 60 * dk) return { dog: true };
  let best = null, bd = 1e9;
  for (const s of sheep) {
    const p = sheepScreen(s), d = hyp(x - p.x, (y - p.y) * 1.25);
    if (d < p.r && d < bd) { bd = d; best = s; }
  }
  return best ? { sheep: best } : null;
}
function onDown(e) {
  e.preventDefault();
  const p = evPos(e);
  { const h0 = hitTest(p.x, p.y); if (h0) AU.greeted = true; }
  initAudio();
  ptr.down = true; ptr.id = e.pointerId; ptr.x = p.x; ptr.y = p.y; ptr.sx = p.x; ptr.sy = p.y; ptr.t0 = performance.now(); ptr.moved = 0;
  G.idleT = 0; G.userEver = true;
  if (dog.mode === 'herd') { dog.herd = null; }
  G.handOn = false;
  const h = hitTest(p.x, p.y);
  ptr.hitSheep = h && h.sheep ? h.sheep : null;
  ptr.hitDog = !!(h && h.dog);
  ptr.dragging = !h;
  if (ptr.dragging) startCtrl(p.x, p.y);
  try { cvs.setPointerCapture(e.pointerId); } catch (_) {}
}
function startCtrl(x, y) { dog.ctrl = true; dog.mode = 'ctrl'; dog.herd = null; setDogTarget(x, y); }
function setDogTarget(x, y) { dog.tx = clamp(x, L.xMin, L.xMax); dog.tz = clamp(gzOf(y), L.zMin - 20, L.zMax + 6); }
function onMove(e) {
  if (!ptr.down) return;
  e.preventDefault();
  const p = evPos(e);
  ptr.moved += hyp(p.x - ptr.x, p.y - ptr.y);
  ptr.x = p.x; ptr.y = p.y; ptr.id = e.pointerId;
  G.idleT = 0;
  if (!ptr.dragging && hyp(p.x - ptr.sx, p.y - ptr.sy) > 16) { ptr.dragging = true; startCtrl(p.x, p.y); }
  if (ptr.dragging) setDogTarget(p.x, p.y);
}
function onUp(e) {
  if (!ptr.down) return;
  initAudio();
  const dt = performance.now() - ptr.t0;
  if (!ptr.dragging && dt < 600) {
    if (ptr.hitSheep) tapSheep(ptr.hitSheep);
    else if (ptr.hitDog) tapDog();
  }
  ptr.down = false; G.idleT = 0;
  dog.releaseT = 0;
}
function tapSheep(s) {
  if (s.state === 'celebrate') return;
  if (s.sleep || s.lie > 0.5) { s.sleep = false; s.lieTgt = 0; s.state = s.inPen ? 'penIdle' : 'idle'; s.st = 0; s.dur = rnd(3, 5); }
  hopSheep(s, s.inPen ? 34 : 24);
  s.headTgt = 0; s.head = Math.min(s.head, 0.3);
  bleat(s.lamb ? 1.6 : rnd(0.95, 1.12), 0.9);
}
function tapDog() {
  woof(2, 0.85);
  dog.hv = 260; dog.hop = 0.01; dog.wag = 1.6;
}
cvs.addEventListener('pointerdown', onDown, { passive: false });
cvs.addEventListener('pointermove', onMove, { passive: false });
cvs.addEventListener('pointerup', onUp);
cvs.addEventListener('pointercancel', onUp);
for (const ev of ['touchstart', 'touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(ev, initAudio, { passive: true, capture: true });
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (!AU.ctx) return;
  if (document.hidden) AU.ctx.suspend(); else AU.ctx.resume();
});

// ================================================================ update: dog
function updateDog(dt) {
  const d = dog;
  d.px = d.x; d.pz = d.z; d.mt += dt;
  let tx = d.x, tz = d.z, maxS = 0;
  if (d.mode === 'ctrl') {
    tx = d.tx; tz = d.tz; maxS = 720;
    const dist = hyp(tx - d.x, tz - d.z);
    if (!ptr.down) { d.releaseT += dt; if (dist < 14 || d.releaseT > 2.5) { d.ctrl = false; setDogMode('stand', rnd(0.8, 1.5)); } }
  } else dogAI(dt);
  if (d.mode !== 'ctrl') { tx = d.tx; tz = d.tz; maxS = d.mode === 'herd' ? d.herdSpd : d.mode === 'sniff' ? 45 : d.mode === 'trot' ? 140 : d.mode === 'go' ? 170 : 0; }
  let dvx = 0, dvz = 0;
  if (maxS > 0) {
    const dx = tx - d.x, dz = tz - d.z, dist = hyp(dx, dz);
    if (dist > 2) { const sp = Math.min(maxS, dist * (d.mode === 'ctrl' ? 6 : 2.2)); dvx = dx / dist * sp; dvz = dz / dist * sp; }
  }
  const acc = d.mode === 'ctrl' ? 9 : 4;
  d.vx = appr(d.vx, dvx, acc, dt); d.vz = appr(d.vz, dvz, acc, dt);
  d.x += d.vx * dt; d.z += d.vz * dt;
  // bounds + pen
  d.x = clamp(d.x, L.xMin, L.xMax); d.z = clamp(d.z, L.zMin - 20, L.zMax + 6);
  if (d.x > L.penL - 26) d.x = L.penL - 26;   // 犬は囲いに入らない
  d.speed = hyp(d.x - d.px, d.z - d.pz) / Math.max(dt, 1e-4);
  const sp = d.speed;
  if (Math.abs(d.vx) > 12) d.face = d.vx > 0 ? 1 : -1;
  d.flip = appr(d.flip, d.face, 9, dt);
  // pose
  const moving = sp > 14;
  if (moving) { d.sitT = 0; d.lieT = 0; }
  else if (d.mode === 'sit' || d.mode === 'stand' && d.mt > 0.9) { d.sitT = 1; d.lieT = 0; }
  else if (d.mode === 'lie') { d.sitT = 0; d.lieT = 1; }
  d.sit = appr(d.sit, d.sitT, moving ? 10 : 3.5, dt); d.lie = appr(d.lie, d.lieT, moving ? 10 : 2.2, dt);
  d.legPh += dt * (sp < 120 ? sp * 0.09 : 10 + sp * 0.022);
  d.tongue = appr(d.tongue, sp > 160 ? 1 : 0, 3, dt);
  const happy = G.celeb ? 1.8 : 0.7;
  d.wag = appr(d.wag, happy + (moving ? 0.3 : 0), 1.5, dt);
  d.tailPh += dt * (8 + d.wag * 6);
  d.sniff = appr(d.sniff, d.mode === 'sniff' && moving ? 1 : 0, 3, dt);
  d.doze = appr(d.doze, d.mode === 'lie' && d.mt > 4 ? 1 : 0, 0.8, dt);
  d.ear = appr(d.ear, Math.min(1, sp / 300), 6, dt);
  if (d.hop > 0 || d.hv) { d.hv -= 1500 * dt; d.hop += d.hv * dt; if (d.hop <= 0) { d.hop = 0; d.hv = 0; } }
  // grass trail
  if (sp > 160) {
    d.trailT -= dt;
    if (d.trailT <= 0) {
      d.trailT = 0.045;
      const k = scl(d.z), y = sy(d.z);
      tctx.fillStyle = 'rgba(48,80,22,0.055)';
      tctx.beginPath(); tctx.ellipse(d.x, y, 15 * k, 5 * k, 0, 0, TAU); tctx.fill();
      if (sp > 380 && R() < 0.3) addPart({ type: 'bit', x: d.x + rnd(-10, 10), y: y - 4, vx: -d.vx * 0.15 + rnd(-30, 30), vy: rnd(-140, -60), gy: y + rnd(-2, 6), rot: rnd(0, TAU), vr: rnd(-10, 10), col: '#6aa83a', len: 5, life: 0 });
    }
  }
}
function setDogMode(m, dur) { dog.mode = m; dog.mt = 0; dog.mdur = dur; if (m === 'sit' || m === 'lie' || m === 'stand') { dog.tx = dog.x; dog.tz = dog.z; } }
function dogAI(dt) {
  const d = dog;
  if (G.mode === 'finale') {
    const r = L.dogRest;
    if (d.mode !== 'go' && d.mode !== 'lie' && d.mode !== 'sit') { d.mode = 'go'; d.tx = r.x; d.tz = r.z; d.mt = 0; }
    if (d.mode === 'go' && hyp(d.x - r.x, d.z - r.z) < 14) setDogMode(G.ft > 11 && G.ft < 34 ? 'lie' : 'sit', 4);
    if (d.mode === 'lie' && (G.ft < 11 || G.ft > 34)) setDogMode('sit', 3);
    if (d.mode === 'sit' && G.ft > 11 && G.ft < 34 && hyp(d.x - r.x, d.z - r.z) < 30) setDogMode('lie', 20);
    if (d.mode === 'sit' && hyp(d.x - r.x, d.z - r.z) > 40) { d.mode = 'go'; d.tx = r.x; d.tz = r.z; }
    return;
  }
  // first demo
  if (!G.userEver && !G.demoDone && G.t > 3.2 && d.mode !== 'herd') {
    G.demoDone = true;
    const s = sheep.find(q => !q.inPen);
    if (s) { d.mode = 'herd'; d.herd = s; d.mt = 0; d.herdSpd = 120; G.handOn = true; return; }
  }
  if (d.mode === 'herd') { herdStep(dt); return; }
  if (G.celeb && (d.mode === 'trot' || d.mode === 'sniff')) setDogMode('sit', 3);
  if ((d.mode === 'trot' || d.mode === 'sniff') && hyp(d.tx - d.x, d.tz - d.z) < 10) pickDogMode();
  else if (d.mt > d.mdur) pickDogMode();
}
function pickDogMode() {
  const d = dog;
  if (G.mode === 'play' && G.idleT > 14 && G.herdCool <= 0 && !G.celeb) {
    const s = chooseHerdSheep();
    if (s) { d.mode = 'herd'; d.herd = s; d.mt = 0; d.herdSpd = 140; G.handOn = true; return; }
  }
  const r = R();
  if (r < 0.3) setDogMode('sit', rnd(3, 6));
  else if (r < 0.5) setDogMode('lie', rnd(7, 13));
  else if (r < 0.75) { const a = rnd(0, TAU), rr = rnd(60, 140); d.mode = 'sniff'; d.mt = 0; d.mdur = 12; d.tx = clamp(d.x + Math.cos(a) * rr, L.xMin, L.penL - 60); d.tz = clamp(d.z + Math.sin(a) * rr, L.zMin, L.zMax); }
  else { const p = randomFieldPoint(); d.mode = 'trot'; d.mt = 0; d.mdur = 14; d.tx = Math.min(p.x, L.penL - 80); d.tz = p.z; }
}
function chooseHerdSheep() {
  let best = null, bd = 1e9;
  for (const s of sheep) {
    if (s.inPen || s.state === 'leave') continue;
    const a = gateAim(s.x, s.z), d = hyp(s.x - a.x, s.z - a.z) + (s.lamb ? 120 : 0);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
function herdStep(dt) {
  const d = dog, s = d.herd;
  if (!s || s.inPen || d.mt > 50 || G.mode !== 'play') {
    G.handOn = false; d.herd = null; G.herdCool = s && s.inPen ? 16 : 8;
    setDogMode('sit', rnd(4, 6)); return;
  }
  const a = gateAim(s.x, s.z);
  let ux = s.x - a.x, uz = s.z - a.z; const ul = hyp(ux, uz) || 1; ux /= ul; uz /= ul;
  const ox = d.x - s.x, oz = d.z - s.z, od = hyp(ox, oz) || 1;
  const behind = (ox * ux + oz * uz) / od;
  if (behind > 0.6) {
    const dist = s.inPen ? 0 : 118;
    d.tx = s.x + ux * dist; d.tz = s.z + uz * dist; d.herdSpd = Math.max(d.herdSpd * 0 + 125, 125);
  } else {
    const ang = Math.atan2(oz, ox), tAng = Math.atan2(uz, ux);
    const diff = angWrap(tAng - ang), step = clamp(diff, -0.9, 0.9);
    const na = ang + step;
    d.tx = s.x + Math.cos(na) * 275; d.tz = s.z + Math.sin(na) * 275; d.herdSpd = 210;
  }
  d.tx = clamp(d.tx, L.xMin, L.penL - 26); d.tz = clamp(d.tz, L.zMin - 20, L.zMax + 6);
}

// ================================================================ update: sheep
function setS(s, st, dur) { s.state = st; s.st = 0; s.dur = dur === undefined ? rnd(2, 5) : dur; }
function chooseNext(s) {
  if (s.inPen) { penNext(s); return; }
  s.tuft = null;
  if (s.awake > s.sleepAfter && R() < 0.6) { setS(s, 'lieDown', 1.2); return; }
  if (s.lamb && s.mom >= 0) {
    const m = sheep[s.mom];
    if (m.inPen && G.mode === 'play') { s.curious = true; setS(s, 'curious', 40); return; }
    if (m.sleep && hyp(m.x - s.x, m.z - s.z) < 110 && R() < 0.6) { setS(s, 'lieDown', 1.2); return; }
    const a = rnd(0, TAU);
    s.tx = clamp(m.x + Math.cos(a) * 70, L.xMin + 40, L.penL - 50); s.tz = clamp(m.z + Math.sin(a) * 50, L.zMin, L.zMax);
    s.spd = 42; setS(s, 'walk', 12); return;
  }
  const r = R();
  if (r < 0.55) {
    const cands = tufts.filter(t => t.h > 0.55 && !sheep.some(o => o !== s && o.tuft === t)).sort((a, b) => hyp(a.x - s.x, a.z - s.z) - hyp(b.x - s.x, b.z - s.z)).slice(0, 3);
    if (cands.length) {
      const t = cands[(R() * cands.length) | 0];
      s.tuft = t; const side = s.x < t.x ? -1 : 1;
      s.tx = t.x + side * 52 * s.size; s.tz = t.z + 4; s.spd = rnd(30, 40); setS(s, 'walk', 20); return;
    }
  }
  if (r < 0.8) { setS(s, 'idle', rnd(2.5, 6)); return; }
  let p;
  for (let k = 0; k < 12; k++) { const a = rnd(0, TAU), rr = rnd(80, 260); p = { x: s.x + Math.cos(a) * rr, z: s.z + Math.sin(a) * rr * 0.8 }; if (fieldOK(p.x, p.z, 80)) break; }
  s.tx = clamp(p.x, L.xMin + 40, L.penL - 80); s.tz = clamp(p.z, L.zMin, L.zMax); s.spd = rnd(28, 38); setS(s, 'walk', 15);
}
function penNext(s) {
  const h = L.home[s.home] || L.home[0];
  if (hyp(s.x - h.x, s.z - h.z) > 30) { s.tx = h.x; s.tz = h.z; s.spd = 40; setS(s, 'penWalk', 12); return; }
  const r = R();
  if (G.mode === 'finale') { setS(s, 'penIdle', rnd(2, 4)); return; }
  if (r < 0.4) { s.headTgt = 1; setS(s, 'penGraze', rnd(5, 10)); }
  else if (r < 0.62) setS(s, 'penSleepDown', 1.2);
  else setS(s, 'penIdle', rnd(3, 7));
}

function updateSheep(s, dt) {
  s.px = s.x; s.pz = s.z; s.st += dt; s.hit = false;
  let dvx = 0, dvz = 0, acc = 3;
  const dx = s.x - dog.x, dz = s.z - dog.z, dd = hyp(dx, dz) || 1;
  const outside = !s.inPen;
  const reactive = outside && G.mode === 'play' && s.state !== 'leave';
  let near = reactive ? clamp(1 - dd / FLEE_R, 0, 1) : 0;
  if (!s.sleep && s.lie < 0.1) s.awake += dt;

  // --- dog reaction
  if (near > 0) {
    if (s.state !== 'flee') {
      if (s.lie > 0.3 || s.sleep) { s.sleep = false; s.lieTgt = 0; s.lie = Math.min(s.lie, 0.5); s.awake = 0; }
      if (near > 0.25 && R() < 0.35) bleatQ(s, 0.55);
      setS(s, 'flee', 0); s.tuft = null; s.curious = false;
    }
    s.calmT = 0;
  }

  switch (s.state) {
    case 'idle':
      s.headTgt = 0.05 + 0.1 * Math.sin(s.st * 0.7 + s.i);
      if (s.st > s.dur) chooseNext(s);
      break;
    case 'walk': case 'penWalk': {
      const tx = s.tx - s.x, tz = s.tz - s.z, td = hyp(tx, tz);
      s.headTgt = 0.15;
      if (td < 10 || s.st > s.dur) {
        if (s.state === 'penWalk') { penNext(s); break; }
        if (s.tuft && hyp(s.tuft.x - s.x, s.tuft.z - s.z) < 90) { s.face = s.tuft.x > s.x ? 1 : -1; setS(s, 'graze', rnd(8, 15)); s.headTgt = 1; }
        else chooseNext(s);
      } else { const sp = Math.min(s.spd, td * 1.5); dvx = tx / td * sp; dvz = tz / td * sp; }
      break;
    }
    case 'graze':
      s.headTgt = 1;
      if (s.tuft) {
        s.tuft.h = Math.max(0.12, s.tuft.h - dt * 0.022); s.tuft.shake = Math.max(s.tuft.shake, 0.6);
        if (s.tuft.h < 0.2) s.st = s.dur + 1;
        if (R() < dt * 0.8) { const k = scl(s.z); addPart({ type: 'bit', x: s.x + s.face * 52 * k * s.size, y: sy(s.z) - 6, vx: rnd(-20, 20), vy: rnd(-60, -20), gy: sy(s.z) + rnd(0, 6), rot: rnd(0, TAU), vr: rnd(-8, 8), col: '#7ab446', len: 4, life: 0 }); }
      }
      if (s.st > s.dur) { s.headTgt = 0; chooseNext(s); }
      break;
    case 'lieDown': case 'penSleepDown':
      s.lieTgt = 1; s.headTgt = 0.35;
      if (s.st > s.dur) { s.sleep = true; setS(s, s.inPen ? 'penSleep' : 'sleep', rnd(14, 26)); }
      break;
    case 'sleep': case 'penSleep':
      s.lieTgt = 1; s.sleep = true; s.headTgt = 0.42;
      if (s.st > s.dur && !(G.mode === 'finale' && G.ft < 33)) { s.sleep = false; s.awake = 0; s.sleepAfter = rnd(80, 140); setS(s, s.inPen ? 'getUpPen' : 'getUp', 1.0); }
      break;
    case 'getUp': case 'getUpPen':
      s.lieTgt = 0; s.sleep = false; s.headTgt = 0;
      if (s.st > s.dur) { if (s.inPen) penNext(s); else setS(s, 'idle', rnd(1, 3)); }
      break;
    case 'flee': {
      s.lieTgt = 0; s.sleep = false; s.headTgt = -0.1; acc = 6;
      if (near > 0) {
        let fx = dx / dd, fz = dz / dd;
        const a = gateAim(s.x, s.z); let gx = a.x - s.x, gz = a.z - s.z; const gl = hyp(gx, gz) || 1; gx /= gl; gz /= gl;
        const dot = fx * gx + fz * gz;
        const sideZone = s.x > L.penL - 40 && (s.z < L.penT + 10 || s.z > L.penB - 10);
        if (dot > -0.35 || sideZone) { const b = sideZone ? 1.5 : 0.35 + 0.85 * (dot + 0.35) / 1.35; fx += gx * b; fz += gz * b; const l = hyp(fx, fz) || 1; fx /= l; fz /= l; }
        // dog approach speed bonus
        const ds = Math.max(0, (dog.vx * dx + dog.vz * dz) / dd);
        const sp = Math.min(270, 55 + 205 * Math.pow(near, 0.8) + ds * 0.18);
        dvx = fx * sp; dvz = fz * sp;
        // flock cohesion
        let cx = 0, cz = 0, cn = 0;
        for (const o of sheep) { if (o === s || o.inPen) continue; const od = hyp(o.x - s.x, o.z - s.z); if (od < 230 && od > 60) { cx += o.x; cz += o.z; cn++; } }
        if (cn) { cx /= cn; cz /= cn; const cl = hyp(cx - s.x, cz - s.z) || 1; dvx += (cx - s.x) / cl * 30 * near; dvz += (cz - s.z) / cl * 30 * near; }
        if (s.lamb && s.mom >= 0 && !sheep[s.mom].inPen) { const m = sheep[s.mom], ml = hyp(m.x - s.x, m.z - s.z) || 1; if (ml > 70) { dvx += (m.x - s.x) / ml * 50; dvz += (m.z - s.z) / ml * 50; } }
        [dvx, dvz] = wallSlide(s, dvx, dvz, a);
        if (s.slipT > 0) { s.slipT -= dt; dvx = gx * 150; dvz = gz * 150; }
      } else {
        s.calmT += dt;
        if (s.calmT > 1.3) { if (s.lamb && s.mom >= 0 && sheep[s.mom].inPen && G.mode === 'play') { setS(s, 'curious', 40); } else setS(s, 'idle', rnd(1.5, 3)); }
      }
      break;
    }
    case 'curious': {
      const a = gateAim(s.x, s.z); const tx = a.x - s.x, tz = a.z - s.z, td = hyp(tx, tz) || 1;
      dvx = tx / td * 46; dvz = tz / td * 46; s.headTgt = 0.05;
      if (s.st > s.dur) { s.curious = false; chooseNext(s); }
      break;
    }
    case 'enter': case 'wait': {
      const tx = L.celebX - s.x, tz = clamp(s.z, L.gateT + 40, L.gateB - 40) - s.z, td = hyp(tx, tz);
      if (td > 6) { const sp = Math.min(70, td * 2); dvx = tx / td * sp; dvz = tz / td * sp; }
      s.headTgt = -0.05;
      break;
    }
    case 'celebrate':
      s.headTgt = -0.15;
      break;
    case 'penIdle':
      s.headTgt = 0.05 + 0.12 * Math.sin(s.st * 0.6 + s.i);
      if (s.st > s.dur) penNext(s);
      break;
    case 'penGraze':
      s.headTgt = 1;
      if (R() < dt * 0.5) { const k = scl(s.z); addPart({ type: 'bit', x: s.x + s.face * 50 * k * s.size, y: sy(s.z) - 8, vx: rnd(-20, 20), vy: rnd(-50, -20), gy: sy(s.z) + rnd(0, 5), rot: rnd(0, TAU), vr: rnd(-8, 8), col: '#e3c770', len: 5, life: 0 }); }
      if (s.st > s.dur) { s.headTgt = 0; penNext(s); }
      break;
    case 'leave': {
      const lane = ((s.i % 3) - 1) * 60;
      const wp = s.leaveStep === 0 ? { x: L.penL + 80, z: L.gateMid + lane } : s.leaveStep === 1 ? { x: L.penL - 240, z: L.gateMid + lane * 1.6 } : { x: s.tx, z: s.tz };
      const tx = wp.x - s.x, tz = wp.z - s.z, td = hyp(tx, tz) || 1;
      const sp = 60; dvx = tx / td * Math.min(sp, td * 2 + 10); dvz = tz / td * Math.min(sp, td * 2 + 10);
      s.headTgt = 0;
      const reached = s.leaveStep === 0 ? (td < 45 || s.x < L.penL + 110) : s.leaveStep === 1 ? (td < 40 || s.x < L.penL - 200) : td < 20;
      if (reached || s.st > 14) {
        s.leaveStep++; s.st = 0;
        if (s.leaveStep === 2) { s.inPen = false; const p = randomFieldPoint(); s.tx = Math.min(p.x, L.penL - 330); s.tz = p.z; }
        if (s.leaveStep >= 3) { setS(s, 'idle', rnd(1, 3)); }
      }
      if (s.leaveStep >= 1 && s.x < L.penL - 40) s.inPen = false;
      break;
    }
  }

  // lamb stays close to mom when calm
  if (outside && s.lamb && s.mom >= 0 && near === 0 && (s.state === 'idle' || s.state === 'graze')) {
    const m = sheep[s.mom];
    if (!m.inPen && hyp(m.x - s.x, m.z - s.z) > 170) { s.tx = m.x + rnd(-50, 50); s.tz = m.z + rnd(-40, 40); s.spd = 60; setS(s, 'walk', 10); }
  }
  // gate magnet: sheep that wander near the open gate get curious
  if (outside && G.mode === 'play' && s.lie < 0.2 && s.x > L.penL - 190 && s.x < L.penL + 10 && s.z > L.gateT - 30 && s.z < L.gateB + 30) {
    const pull = near > 0 ? 70 : (s.state === 'graze' ? 0 : 22);
    const a = gateAim(s.x, s.z), gx = a.x - s.x, gz = a.z - s.z, gl = hyp(gx, gz) || 1;
    dvx += gx / gl * pull; dvz += gz / gl * pull;
  }
  if (s.lie > 0.2 || s.state === 'celebrate') { dvx = 0; dvz = 0; }
  s.dsp = hyp(dvx, dvz);

  s.vx = appr(s.vx, dvx, acc, dt); s.vz = appr(s.vz, dvz, acc, dt);
  s.x += s.vx * dt; s.z += s.vz * dt;
}
function wallSlide(s, vx, vz, aim) {
  const m = 85;
  let ox = 0, oz = 0;
  if (s.x - L.xMin < m && vx < 0) ox = -vx * (1 - (s.x - L.xMin) / m);
  if (L.xMax - s.x < m && vx > 0) ox = -vx * (1 - (L.xMax - s.x) / m);
  if (s.z - L.zMin < m && vz < 0) oz = -vz * (1 - (s.z - L.zMin) / m);
  if (L.zMax - s.z < m && vz > 0) oz = -vz * (1 - (L.zMax - s.z) / m);
  vx += ox; vz += oz;
  if (Math.abs(ox) > 1) vz += Math.sign((aim.z - s.z) || (s.z - dog.z) || 1) * Math.abs(ox) * 0.9;
  if (Math.abs(oz) > 1) vx += Math.sign((aim.x - s.x) || (s.x - dog.x) || 1) * Math.abs(oz) * 0.9;
  return [vx, vz];
}
function bleatQ(s, vol) {
  G.bleatT = Math.max(G.bleatT, 0);
  if (G.celeb) return;
  bleat(s.lamb ? rnd(1.5, 1.7) : rnd(0.92, 1.12), vol);
}

// ---- physics: collisions
function vWall(s, x, za, zb, r) {
  if (s.z >= za && s.z <= zb) {
    if (s.px < x) { if (s.x > x - r) { s.x = x - r; if (s.vx > 0) s.vx = 0; s.hit = 'v'; } }
    else if (s.x < x + r) { s.x = x + r; if (s.vx < 0) s.vx = 0; s.hit = 'v'; }
  } else {
    const ez = s.z < za ? za : zb, ex = s.x - x, ezz = s.z - ez, d = hyp(ex, ezz);
    if (d < r && d > 0.001) { s.x = x + ex / d * r; s.z = ez + ezz / d * r; }
  }
}
function hWall(s, z, xa, xb, r) {
  if (s.x >= xa && s.x <= xb) {
    if (s.pz < z) { if (s.z > z - r) { s.z = z - r; if (s.vz > 0) s.vz = 0; s.hit = 'h'; } }
    else if (s.z < z + r) { s.z = z + r; if (s.vz < 0) s.vz = 0; s.hit = 'h'; }
  }
}
function segWall(s, ax, az, bx, bz, r) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
  const t = clamp(((s.x - ax) * ex + (s.z - az) * ez) / l2, 0, 1);
  const cx = ax + ex * t, cz = az + ez * t;
  const nx = -ez, nz = ex, nl = hyp(nx, nz) || 1;
  const sp = (s.px - ax) * nx + (s.pz - az) * nz, sn = (s.x - ax) * nx + (s.z - az) * nz;
  if (t > 0 && t < 1 && sp !== 0 && Math.sign(sp) !== Math.sign(sn)) { const g = Math.sign(sp); s.x = cx + nx / nl * r * g; s.z = cz + nz / nl * r * g; return; }
  const dx = s.x - cx, dz = s.z - cz, d = hyp(dx, dz);
  if (d < r && d > 1e-3) { s.x = cx + dx / d * r; s.z = cz + dz / d * r; }
}
function collideSheep(s) {
  const r = SR * s.size * 1.05, rz = SR * s.size * 0.75;
  const sp = hyp(s.vx, s.vz);
  vWall(s, L.penL, L.penT, L.gateT, r);
  vWall(s, L.penL, L.gateB, L.penB, r);
  const gateClosed = G.gateAng < 2.4;
  if ((s.inPen && s.state !== 'leave') || gateClosed || (!s.inPen && G.mode !== 'play' && s.state !== 'leave')) vWall(s, L.penL, L.gateT, L.gateB, r);
  hWall(s, L.penT, L.penL - r * 0.6, L.penR, rz);
  hWall(s, L.penB, L.penL - r * 0.6, L.penR, rz * 0.8);
  if (s.hit && !s.inPen && sp > 120 && R() < 0.2 && fluff.length < 14) {
    const fx = s.hit === 'v' ? L.penL : clamp(s.x, L.penL + 10, L.penR - 10);
    const fz = s.hit === 'v' ? clamp(s.z, L.penT + 10, L.penB - 10) : (s.z < L.penT ? L.penT : L.penB);
    fluff.push({ x: fx, z: fz, h: rnd(14, 40), t: rnd(0, 6), s: rnd(0.7, 1.1) });
  }
  // field bounds
  s.x = clamp(s.x, L.xMin + r * 0.8, L.xMax - r * 0.8);
  s.z = clamp(s.z, L.zMin, L.zMax);
  if (s.inPen && s.state !== 'leave') { s.x = clamp(s.x, L.penL + r, L.penR - r * 0.8); s.z = clamp(s.z, L.penT + rz, L.penB - rz * 0.8); }
}
function separate() {
  const n = sheep.length;
  for (let i = 0; i < n; i++) {
    const a = sheep[i];
    for (let j = i + 1; j < n; j++) {
      const b = sheep[j];
      if (a.inPen !== b.inPen) continue;
      const ex = (b.x - a.x) / 1.4, ez = b.z - a.z, d = hyp(ex, ez);
      const min = SR * (a.size + b.size) * 0.95;
      if (d < min && d > 0.001) {
        const push = (min - d) * 0.5 * 0.6, ux = ex / d, uz = ez / d;
        const wa = a.state === 'celebrate' ? 0 : b.state === 'celebrate' ? 2 : 1, wb = 2 - wa;
        a.x -= ux * push * 1.4 * wa; a.z -= uz * push * wa;
        b.x += ux * push * 1.4 * wb; b.z += uz * push * wb;
      }
    }
    // dog pushes sheep
    if (!a.inPen && a.state !== 'leave') {
      const ex = a.x - dog.x, ez = a.z - dog.z, d = hyp(ex, ez), min = DOG_R + SR * a.size * 0.9;
      if (d < min && d > 0.001) { const p = Math.min(8, (min - d) * 0.5); a.x += ex / d * p; a.z += ez / d * p; }
    }
  }
}
function postSheep(s, dt) {
  // enter detection
  if (!s.inPen && G.mode === 'play' && s.state !== 'leave' && s.x > L.penL + 10 && s.z > L.penT && s.z < L.penB && s.x < L.penR) sheepEntered(s);
  // facing / anim
  const sp = hyp(s.x - s.px, s.z - s.pz) / Math.max(dt, 1e-4);
  // pinned against a wall or corner while fleeing: squeeze out toward the gate
  if (s.state === 'flee' && s.dsp > 60 && sp < 22) s.stuckT += dt; else s.stuckT = Math.max(0, s.stuckT - dt * 2);
  if (s.stuckT > 0.9) { s.stuckT = 0; s.slipT = 1.6; }
  if (s.state === 'graze' && s.tuft) s.face = s.tuft.x > s.x ? 1 : -1;
  else if (s.state === 'penGraze' && s.x > L.penR - 140) s.face = 1;
  else if (Math.abs(s.vx) > 9 && sp > 9) s.face = s.vx > 0 ? 1 : -1;
  s.flip = appr(s.flip, s.face, 7, dt);
  s.walkAmt = appr(s.walkAmt, clamp(sp / 40, 0, 1.7), 6, dt);
  s.walk += dt * (sp < 70 ? sp * 0.17 : 9 + sp * 0.035);
  s.lie = appr(s.lie, s.lieTgt, s.lieTgt > s.lie ? 1.8 : 4, dt);
  s.head = appr(s.head, s.headTgt, 3.2, dt);
  s.chew += dt * (s.head > 0.6 || s.state === 'penSleep' && false ? 9 : 0);
  s.breath += dt * (s.sleep ? 1.8 : 2.6);
  s.blinkT -= dt; if (s.blinkT < 0) { s.blink = 0.14; s.blinkT = rnd(2, 5); } s.blink = Math.max(0, s.blink - dt);
  s.earT -= dt; if (s.earT < 0) { s.ear = 1; s.earT = rnd(2, 7); } s.ear = Math.max(0, s.ear - dt * 4);
  s.squash = Math.max(0, s.squash - dt * 4);
  if (s.jump > 0 || s.jv) {
    s.jv -= 1700 * dt; s.jump += s.jv * dt;
    if (s.jump <= 0) {
      s.jump = 0; s.jv = 0; s.squash = 1;
      const k = scl(s.z); dustPuff(s.x, sy(s.z), s.state === 'celebrate' ? 6 : 3, k * s.size);
      if (s.state === 'celebrate') thud(0.7);
    }
  }
  if (s.crownT > 0) { s.crownT = Math.max(0, s.crownT - dt * 1.6); }
}
function sheepEntered(s) {
  s.inPen = true; s.curious = false; s.tuft = null;
  s.slot = Math.min(G.penCount, 7); s.home = s.slot; G.penCount++;
  G.noEntryT = 0;
  setS(s, 'enter', 99);
  G.celebQ.push(s);
}

// ================================================================ celebrations
function updateCeleb(dt) {
  if (!G.celeb && G.celebQ.length) {
    const s = G.celebQ[0];
    if (Math.abs(s.x - L.celebX) < 30 || s.st > 1.2) {
      G.celebQ.shift();
      G.celeb = { s, t: 0, big: !G.firstDone, ev: 0 };
      setS(s, 'celebrate', 99);
      s.vx = 0; s.vz = 0;
      for (const o of G.celebQ) setS(o, 'wait', 99);
    }
  }
  const c = G.celeb;
  if (!c) return;
  c.t += dt;
  const s = c.s, k = scl(s.z) * s.size;
  const evs = c.big ? CELEB_BIG : CELEB;
  while (c.ev < evs.length && c.t >= evs[c.ev][0]) { evs[c.ev][1](s, k, c); c.ev++; }
  if (c.ev >= evs.length) {
    G.celeb = null; G.firstDone = true;
    s.tx = L.home[s.home].x; s.tz = L.home[s.home].z; s.spd = 45; setS(s, 'penWalk', 14);
    if (G.penCount >= sheep.length && !G.celebQ.length && G.mode === 'play') startFinale();
  }
}
const sx = s => s.x + s.face * 40 * scl(s.z) * s.size;
const headY = (s, k) => sy(s.z) - 62 * k - s.jump;
const CELEB = [
  [0.0, (s) => { s.face = 1; bleat(s.lamb ? 1.65 : 1.18, 1.0, 0.6); }],
  [0.3, (s) => hopSheep(s, 44)],
  [0.92, (s) => hopSheep(s, 60)],
  [1.54, (s) => hopSheep(s, 44)],
  [2.35, (s, k) => { s.crown = 1; s.crownT = 1; pop(); sparkles(sx(s), headY(s, k) - 10, 8, 34 * k); }],
  [2.75, (s, k) => { petals(sx(s), headY(s, k), sy(s.z) + 4, s.ci, 6); }],
  [3.15, (s, k) => { orb(s, k); }],
  [3.9, (s) => { bloomRail(s); }],
  [4.9, () => {}],
];
const CELEB_BIG = [
  [0.0, (s) => { s.face = 1; bleat(s.lamb ? 1.7 : 1.22, 1.1, 0.75); for (const o of sheep) if (o !== s && !o.sleep) o.headTgt = -0.2; }],
  [0.3, (s) => hopSheep(s, 52)],
  [0.96, (s) => hopSheep(s, 72)],
  [1.62, (s) => hopSheep(s, 56)],
  [2.3, (s, k) => { hopSheep(s, 95); sparkles(s.x, sy(s.z) - 60 * k, 14, 70 * k); sparkleSnd(5); }],
  [3.4, (s, k) => { s.crown = 1; s.crownT = 1; pop(); sparkles(sx(s), headY(s, k) - 10, 10, 40 * k); }],
  [3.8, (s, k) => { petals(sx(s), headY(s, k), sy(s.z) + 4, s.ci, 9); }],
  [4.3, (s, k) => { orb(s, k); }],
  [5.05, (s) => { bloomRail(s); }],
  [5.4, () => { note(NOTE.C5, 0.35, 0.1, 1.4); note(NOTE.E5, 0.5, 0.1, 1.4); note(NOTE.G5, 0.65, 0.1, 1.6); note(NOTE.C6, 0.85, 0.1, 2.0); }],
  [7.0, () => {}],
];
function orb(s, k) {
  if (!G.rail[s.slot]) return;
  const x0 = sx(s), y0 = headY(s, k) - 8;
  const x1 = L.rail[s.slot], y1 = sy(L.penB) - 51 * scl(L.penB);
  addPart({ type: 'orb', x0, y0, x1, y1, x: x0, y: y0, life: 0, max: 0.75, ci: s.ci });
  note(NOTE.G5, 0, 0.06, 0.6); note(NOTE.C6, 0.2, 0.06, 0.6);
}
function bloomRail(s) {
  const r = G.rail[s.slot]; if (!r) return; r.ci = s.ci; r.target = 1; r.t = 0;
  const z = L.penB, k = scl(z);
  sparkles(L.rail[s.slot], sy(z) - 51 * k, 8, 26 * k);
  const base = [NOTE.C5, NOTE.D5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.C6, NOTE.D6, NOTE.E6][s.slot] || NOTE.C6;
  note(base, 0, 0.12, 1.4); note(base * 1.5, 0.12, 0.08, 1.4); note(base * 2, 0.24, 0.07, 1.6);
}

// ================================================================ finale (all gathered)
function startFinale() { G.mode = 'finale'; G.ft = 0; G.fi = 0; G.handOn = false; if (dog.mode === 'herd') { dog.herd = null; setDogMode('sit', 3); } }
const FINALE = [
  [0.8, () => { G.wave = 0; }],
  [4.4, () => { G.rainbowT = 1; const sf = sunflowers[Math.min(G.round, sunflowers.length - 1)]; sf.tgt = 1; note(NOTE.E5, 0, 0.07, 2); note(NOTE.A5, 0.3, 0.07, 2); note(NOTE.C6, 0.6, 0.07, 2.4); }],
  [11, () => { G.tintT = 1; G.gateT = 0; sheep.forEach((s, i) => { s.wait = 1.0 + i * 0.7; }); }],
  [17, () => { const m = [NOTE.G5, NOTE.E5, NOTE.C5, NOTE.E5, NOTE.G5, NOTE.E5, NOTE.D5, NOTE.C5]; m.forEach((f, i) => note(f, i * 0.75, 0.06, 1.8)); }],
  [31, () => { G.tintT = 0; chirp(3, 0.5); chirp(4, 1.6, 0.9); }],
  [33, () => { G.rainbowT = 0; sheep.forEach((s, i) => { s.wait = 0.2 + i * 0.35; }); }],
  [36, () => { sheep.forEach((s, i) => { s.wait = -(0.1 + i * 0.4); }); }],
  [40.5, () => { G.gateT = GATE_OPEN; }],
  [43, () => { G.releaseI = 0; G.releaseT = 0; }],
];
function updateFinale(dt) {
  G.ft += dt;
  while (G.fi < FINALE.length && G.ft >= FINALE[G.fi][0]) { FINALE[G.fi][1](); G.fi++; }
  const pen = sheep.filter(s => s.inPen);
  // wave of happy hops
  if (G.wave !== undefined && G.wave !== null) {
    const order = [...sheep].sort((a, b) => a.x - b.x);
    const i = Math.floor((G.ft - 0.8) / 0.34);
    while (G.wave <= i && G.wave < order.length) {
      const s = order[G.wave]; hopSheep(s, 40); s.headTgt = -0.2;
      note([NOTE.C5, NOTE.D5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.C6, NOTE.D6, NOTE.E6][G.wave], 0, 0.1, 1.2);
      G.wave++;
    }
    if (G.wave >= order.length) G.wave = null;
  }
  // timed per-sheep actions
  for (const s of pen) {
    if (s.wait > 0) {
      s.wait -= dt;
      if (s.wait <= 0) {
        s.wait = 0;
        if (G.ft < 31) { s.tx = L.home[s.home].x; s.tz = L.home[s.home].z; setS(s, 'penSleepDown', 1.2); }
        else { s.sleep = false; setS(s, 'getUpPen', 1.0); }
      }
    } else if (s.wait < 0) {
      s.wait += dt;
      if (s.wait >= 0) {
        s.wait = 0;
        if (s.crown > 0) { const k = scl(s.z) * s.size; petals(sx(s), headY(s, k), sy(s.z) + 4, s.ci, 10); s.crown = 0; note(NOTE.E6, 0, 0.03, 0.4); }
        const r = G.rail[s.slot];
        if (r && r.target > 0) { r.target = 0; const z = L.penB, k = scl(z); petals(L.rail[s.slot], sy(z) - 51 * k, sy(z) + 6, r.ci, 7); }
      }
    }
    if (G.ft > 11 && G.ft < 31 && (s.state === 'penIdle' || s.state === 'penGraze')) { setS(s, 'penSleepDown', 1.2); }
  }
  // release one by one
  if (G.releaseI !== undefined && G.releaseI !== null) {
    G.releaseT -= dt;
    if (G.releaseT <= 0 && G.releaseI < sheep.length) {
      const order = sheep.filter(s => s.inPen && s.state !== 'leave').sort((a, b) => a.x - b.x || a.z - b.z);
      const s = order[0];
      if (s) { s.sleep = false; s.lieTgt = 0; s.leaveStep = 0; setS(s, 'leave', 99); if (R() < 0.5) bleat(s.lamb ? 1.6 : 1.0, 0.6); }
      G.releaseI++; G.releaseT = 1.5;
    }
    if (sheep.every(s => !s.inPen && s.state !== 'leave')) endFinale();
  }
}
function endFinale() {
  G.mode = 'play'; G.round++; G.penCount = 0; G.releaseI = null; G.wave = null;
  G.noEntryT = 0; G.herdCool = 20;
  for (const r of G.rail) { r.target = 0; }
  for (const s of sheep) { s.slot = -1; s.home = -1; }
  for (const t of tufts) t.h = Math.max(t.h, 0.8);
}

// ================================================================ ambient life
function updateAmbient(dt) {
  for (const c of clouds) { c.x += c.sp * dt; const w = SPR.cloud[c.i].w * c.s; if (c.x > W + 40) { c.x = -w - rnd(20, 200); c.y = rnd(20, HZ - 150); } }
  for (const c of cshadows) { c.x += c.sp * dt; if (c.x - c.rx > W + 50) { c.x = -c.rx - rnd(100, 600); c.z = rnd(L.zMin + 100, L.zMax - 100); } }
  // birds
  G.birdT -= dt;
  if (G.birdT <= 0) {
    G.birdT = rnd(28, 50);
    const dir = R() < 0.5 ? 1 : -1, n = 3 + ((R() * 3) | 0);
    birds.push({ x: dir > 0 ? -80 : W + 80, y: rnd(50, HZ - 120), dir, n, ph: 0, sp: rnd(70, 95) });
    if (!G.celeb) chirp(3, 0.3, 0.8);
  }
  for (let i = birds.length - 1; i >= 0; i--) { const b = birds[i]; b.x += b.dir * b.sp * dt; b.ph += dt * 9; b.y += Math.sin(b.ph * 0.13) * 6 * dt; if (b.x < -150 || b.x > W + 150) birds.splice(i, 1); }
  // random bleats & chirps (one at a time, quietly)
  G.bleatT -= dt;
  if (G.bleatT <= 0) { G.bleatT = rnd(12, 22); if (!G.celeb && G.mode === 'play') { const s = sheep[(R() * sheep.length) | 0]; if (!s.sleep) { bleat(s.lamb ? 1.6 : rnd(0.9, 1.1), 0.45); s.headTgt = -0.1; } } }
  G.chirpT -= dt;
  if (G.chirpT <= 0) { G.chirpT = rnd(9, 18); if (!G.celeb) chirp(2 + ((R() * 3) | 0), 0, 0.6); }
  // butterflies
  for (const f of flies) {
    f.t += dt; f.mt -= dt;
    if (f.mode === 'fly') {
      f.ph += dt * 26;
      f.a += rnd(-3, 3) * dt;
      let tx = null, ty = null;
      if (f.rest) { tx = f.rest.x(); ty = f.rest.y(); const d = hyp(tx - f.x, ty - f.y); if (d < 6) { f.mode = 'rest'; f.mt = rnd(5, 10); } else f.a = Math.atan2(ty - f.y, tx - f.x) + Math.sin(f.t * 3) * 0.6; }
      const sp = f.rest ? 60 : 46;
      f.x += Math.cos(f.a) * sp * dt; f.y += Math.sin(f.a) * sp * dt * 0.8 + Math.sin(f.t * 7) * 14 * dt;
      if (!f.rest) {
        if (f.x < 40) f.a = 0; if (f.x > W - 40) f.a = Math.PI; if (f.y < HZ + 90) f.a = 1.4; if (f.y > H - 60) f.a = -1.4;
        if (f.mt <= 0) {
          f.mt = rnd(12, 24);
          const sl = sheep.filter(s => s.sleep);
          if (sl.length && R() < 0.7) { const s = sl[(R() * sl.length) | 0]; f.rest = { x: () => s.x - 6 * s.face, y: () => sy(s.z) - 52 * scl(s.z) * s.size + 18 * s.lie * scl(s.z) * s.size, s }; }
          else { const t = tufts[(R() * tufts.length) | 0]; f.rest = { x: () => t.x, y: () => sy(t.z) - 30 * scl(t.z) * (0.3 + 0.7 * t.h), t }; }
        }
      }
    } else {
      f.ph += dt * 3;
      if (f.rest) { f.x = f.rest.x(); f.y = f.rest.y(); }
      if (f.mt <= 0 || (f.rest && f.rest.s && !f.rest.s.sleep)) { f.mode = 'fly'; f.rest = null; f.mt = rnd(10, 20); f.a = rnd(-2.6, -0.5); }
    }
  }
  // tufts regrow
  for (const t of tufts) { if (!sheep.some(s => s.tuft === t && s.state === 'graze')) t.h = Math.min(1, t.h + dt / 90); t.shake = Math.max(0, t.shake - dt); }
  // rail flowers
  for (const r of G.rail) { r.t += dt; r.b = appr(r.b, r.target, r.target ? 2.2 : 3.5, dt); }
  // sunflowers
  for (const f of sunflowers) f.g = appr(f.g, f.tgt, 0.35, dt);
  // light & gate
  G.tint = appr(G.tint, G.tintT, 0.35, dt);
  G.rainbow = appr(G.rainbow, G.rainbowT, 0.45, dt);
  G.gateAng = appr(G.gateAng, G.gateT, 1.6, dt);
  for (const f of fluff) f.t += dt;
}

function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    switch (p.type) {
      case 'dust':
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.95; p.vy *= 0.93; p.r += dt * 16;
        if (p.life > p.max) parts.splice(i, 1);
        break;
      case 'petal':
        p.vy = Math.min(p.vy + 90 * dt, 42); p.vx *= 0.985; p.ph += dt * 4.5;
        p.x += (p.vx + Math.sin(p.ph) * 26) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y >= p.gy && p.vy > 0) {
          tctx.save(); tctx.translate(p.x, p.gy); tctx.rotate(p.rot); tctx.scale(1, 0.55);
          tctx.fillStyle = rgba(COLRGB[p.ci], 0.97, 0.95); tctx.beginPath(); tctx.ellipse(0, 0, 3.6, 2.1, 0, 0, TAU); tctx.fill(); tctx.restore();
          parts.splice(i, 1);
        }
        break;
      case 'bit':
        p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y >= p.gy && p.vy > 0) {
          tctx.strokeStyle = p.col; tctx.lineWidth = 1.1; tctx.beginPath(); tctx.moveTo(p.x, p.gy); tctx.lineTo(p.x + Math.cos(p.rot) * p.len, p.gy + Math.sin(p.rot) * p.len * 0.4); tctx.stroke();
          parts.splice(i, 1);
        }
        break;
      case 'spark':
        if (p.life > p.delay) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 20 * dt; }
        if (p.life > p.max + p.delay) parts.splice(i, 1);
        break;
      case 'orb': {
        const t = sstep(p.life / p.max);
        p.x = lerp(p.x0, p.x1, t); p.y = lerp(p.y0, p.y1, t) - Math.sin(t * Math.PI) * 70;
        if (R() < 0.6) addPart({ type: 'spark', x: p.x + rnd(-5, 5), y: p.y + rnd(-5, 5), vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0, max: 0.5, sz: rnd(3, 6), delay: 0 });
        if (p.life >= p.max) parts.splice(i, 1);
        break;
      }
    }
  }
}

// ================================================================ main update
function update(dt) {
  G.t += dt;
  if (!ptr.down) G.idleT += dt;
  if (G.mode === 'play') { G.noEntryT += dt; G.herdCool -= dt; }
  updateDog(dt);
  for (const s of sheep) updateSheep(s, dt);
  separate();
  for (const s of sheep) collideSheep(s);
  for (const s of sheep) postSheep(s, dt);
  updateCeleb(dt);
  if (G.mode === 'finale') updateFinale(dt);
  // curiosity fallback: keep the world progressing even without play
  if (G.mode === 'play' && G.noEntryT > (G.firstDone ? 55 : 24) && dog.mode !== 'herd' && !G.celeb) {
    const s = chooseHerdSheep();
    if (s && s.state !== 'flee') { s.sleep = false; s.lieTgt = 0; setS(s, 'curious', 45); }
    G.noEntryT = 25;
  }
  G.hand = appr(G.hand, G.handOn && dog.mode === 'herd' ? 1 : 0, 3, dt);
  updateAmbient(dt);
  updateParts(dt);
  fadeTrace(dt);
}

// ================================================================ render
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgSky, 0, 0);
  ctx.setTransform(K, 0, 0, K, 0, 0);
  drawClouds();
  drawBirds();
  if (G.rainbow > 0.01) {
    const rb = SPR.rainbow, rw = 640, rh = 320; ctx.globalAlpha = G.rainbow * 0.8;
    ctx.drawImage(rb.c, W * 0.6 - rw / 2, HZ + 34 - rh, rw, rh); ctx.globalAlpha = 1;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgLand, 0, 0);
  ctx.setTransform(K, 0, 0, K, 0, 0);
  drawSunflowers();
  const ty = Math.floor(HZ + 20);
  ctx.drawImage(trace, 0, ty, trace.width, trace.height - ty, 0, ty, W, H - ty);
  drawCloudShadows();

  const items = [];
  for (const t of tufts) items.push({ k: t.z, t: 0, o: t });
  for (const s of sheep) items.push({ k: s.z, t: 1, o: s });
  items.push({ k: dog.z, t: 2, o: dog });
  for (const f of L.fence) items.push({ k: f.key, t: 3, o: f });
  for (let i = 0; i < 2; i++) { const e = leafEnds(i); items.push({ k: Math.max(e.hz, e.ez) + 0.2, t: 4, o: i }); }
  items.push({ k: L.hay.z, t: 5, o: null });
  for (const f of fluff) items.push({ k: f.z + 0.6, t: 6, o: f });
  items.sort((a, b) => a.k - b.k);
  for (const it of items) {
    switch (it.t) {
      case 0: drawTuft(it.o); break;
      case 1: drawSheep(it.o); break;
      case 2: drawDog(); break;
      case 3: it.o.draw(); break;
      case 4: drawLeaf(it.o); break;
      case 5: drawHay(); break;
      case 6: drawFluff(it.o); break;
    }
  }
  drawParts();
  drawFlies();
  if (G.tint > 0.005) {
    const a = G.tint;
    ctx.fillStyle = 'rgba(255,150,60,' + (0.15 * a) + ')'; ctx.fillRect(0, 0, W, H);
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(255,110,140,' + (0.26 * a) + ')'); gr.addColorStop(0.3, 'rgba(255,170,90,' + (0.12 * a) + ')'); gr.addColorStop(1, 'rgba(110,80,160,' + (0.1 * a) + ')');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  }
  drawHand();
}

function drawClouds() {
  for (const c of clouds) { const sp = SPR.cloud[c.i]; ctx.drawImage(sp.c, c.x, c.y, sp.w * c.s, sp.h * c.s); }
}
function drawBirds() {
  ctx.strokeStyle = 'rgba(60,64,80,0.75)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const b of birds) {
    for (let i = 0; i < b.n; i++) {
      const x = b.x - b.dir * i * 26 + (i % 2) * 8, y = b.y + i * 9 - (i % 2) * 14, f = Math.sin(b.ph + i * 1.3) * 5;
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 9, y - f); ctx.quadraticCurveTo(x - 4, y - 2, x, y + 1); ctx.quadraticCurveTo(x + 4, y - 2, x + 9, y - f); ctx.stroke();
    }
  }
}
function drawCloudShadows() {
  for (const c of cshadows) {
    const y = sy(c.z);
    ctx.save(); ctx.translate(c.x, y); ctx.scale(1, c.rz * FS / c.rx);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, c.rx);
    gr.addColorStop(0, 'rgba(20,50,30,0.11)'); gr.addColorStop(0.6, 'rgba(20,50,30,0.07)'); gr.addColorStop(1, 'rgba(20,50,30,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, c.rx, 0, TAU); ctx.fill(); ctx.restore();
  }
}
function drawSunflowers() {
  for (const f of sunflowers) {
    if (f.g < 0.01) continue;
    const g = f.g, y = L.farY + 8, k = 1.25, hgt = 70 * g * k;
    ctx.strokeStyle = '#4f8f2f'; ctx.lineWidth = 3.4 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(f.x, y); ctx.quadraticCurveTo(f.x - 4, y - hgt * 0.5, f.x + 2, y - hgt); ctx.stroke();
    ctx.fillStyle = '#5fa03a';
    for (const [yy, d] of [[0.35, -1], [0.6, 1]]) { if (g < yy + 0.1) continue; ctx.save(); ctx.translate(f.x, y - hgt * yy); ctx.rotate(d * 0.7); ctx.beginPath(); ctx.ellipse(d * 9 * k, 0, 10 * k, 4.2 * k, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    const bl = clamp((g - 0.55) / 0.45, 0, 1);
    if (bl > 0) {
      const cx = f.x + 2, cy = y - hgt, r = 15 * k * easeOutBack(bl);
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; ctx.fillStyle = i % 2 ? '#ffcf1f' : '#ffd84a'; ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(r * 0.72, 0, r * 0.42, r * 0.16, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#6b4320'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.42, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,150,0.25)'; ctx.beginPath(); ctx.arc(cx - r * 0.12, cy - r * 0.12, r * 0.2, 0, TAU); ctx.fill();
    }
  }
}
function drawTuft(t) {
  const k = scl(t.z), y = sy(t.z), sh = 0.3 + 0.7 * t.h;
  const sw = Math.sin(G.t * 1.7 + t.x * 0.01) * 0.04 + (t.shake > 0 ? Math.sin(G.t * 30) * 0.05 * t.shake : 0);
  const img = SPR.tuft[t.v];
  ctx.save(); ctx.translate(t.x, y); ctx.transform(1, 0, sw, 1, 0, 0);
  ctx.drawImage(img, -37 * k, -47 * k * sh, 74 * k, 50 * k * sh);
  if (t.h > 0.72) {
    ctx.globalAlpha = clamp((t.h - 0.72) / 0.2, 0, 1);
    for (const [fx, fy] of t.fl) { const s = 10 * k; ctx.drawImage(SPR.clover, fx * k - s / 2, fy * k * sh - s / 2, s, s); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function drawHay() {
  const k = scl(L.hay.z), y = sy(L.hay.z);
  ctx.drawImage(SPR.hay, L.hay.x - 55 * k, y - 56 * k, 110 * k, 62 * k);
}
function drawFluff(f) {
  const k = scl(f.z), y = sy(f.z) - f.h * k, sw = Math.sin(f.t * 2.2) * 1.5 * k;
  ctx.fillStyle = 'rgba(246,240,226,0.95)';
  for (const [dx, dy, r] of [[0, 0, 4.5], [4, -2, 3.5], [-3, 2, 3.2], [2, 4 + sw * 0.3, 2.6]]) { ctx.beginPath(); ctx.arc(f.x + (dx + sw) * k * f.s, y + dy * k * f.s, r * k * f.s, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(200,190,170,0.5)'; ctx.beginPath(); ctx.arc(f.x + (1 + sw) * k, y + 3 * k, 2.4 * k, 0, TAU); ctx.fill();
}
function drawRailFlowers() {
  const z = L.penB, k = scl(z), y = sy(z) - 51 * k;
  for (let i = 0; i < 8; i++) {
    const x = L.rail[i], r = G.rail[i], b = r.b;
    // bud (always there, shows how many places are left)
    const bud = 1 - clamp(b * 1.6, 0, 1);
    if (bud > 0.02) {
      ctx.fillStyle = '#5c9a38'; ctx.beginPath(); ctx.ellipse(x, y - 5 * k, 5.2 * k * bud, 8 * k * bud, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#86c45a'; ctx.beginPath(); ctx.ellipse(x - 1.5 * k, y - 7.5 * k, 2 * k * bud, 4.2 * k * bud, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,170,200,' + (0.7 * bud) + ')'; ctx.beginPath(); ctx.ellipse(x, y - 12 * k * bud, 1.8 * k * bud, 1.6 * k * bud, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4c8a2e'; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.moveTo(x - 7 * k, y + 1 * k); ctx.quadraticCurveTo(x, y - 1 * k, x + 7 * k, y + 1 * k); ctx.stroke();
    }
    if (b > 0.02) {
      const sz = 42 * k * easeOutBack(b);
      ctx.save(); ctx.translate(x, y - 7 * k); ctx.rotate((1 - b) * 1.5 + Math.sin(r.t * 1.3 + i) * 0.05);
      ctx.drawImage(SPR.flower[r.ci], -sz / 2, -sz / 2, sz, sz); ctx.restore();
    }
  }
}
function drawParts() {
  for (const p of parts) {
    switch (p.type) {
      case 'dust': { const a = 1 - p.life / p.max; ctx.globalAlpha = a * 0.7; ctx.drawImage(SPR.puff, p.x - p.r, p.y - p.r * 0.7, p.r * 2, p.r * 1.4); break; }
      case 'petal': ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(p.ph))); ctx.fillStyle = rgba(COLRGB[p.ci], 1, 0.98); ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.6, 0, 0, TAU); ctx.fill(); ctx.restore(); break;
      case 'bit': ctx.strokeStyle = p.col; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(p.rot) * p.len, p.y + Math.sin(p.rot) * p.len); ctx.stroke(); break;
      case 'spark': {
        if (p.life < p.delay) break;
        const t = (p.life - p.delay) / p.max, a = Math.sin(Math.min(1, t) * Math.PI), s = p.sz * (0.6 + 0.6 * a);
        ctx.globalAlpha = a; ctx.drawImage(SPR.glow, p.x - s, p.y - s, s * 2, s * 2);
        ctx.fillStyle = '#fffbe6'; ctx.beginPath();
        ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s * 0.18, p.y - s * 0.18); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x + s * 0.18, p.y + s * 0.18);
        ctx.lineTo(p.x, p.y + s); ctx.lineTo(p.x - s * 0.18, p.y + s * 0.18); ctx.lineTo(p.x - s, p.y); ctx.lineTo(p.x - s * 0.18, p.y - s * 0.18); ctx.closePath(); ctx.fill();
        break;
      }
      case 'orb': { const s = 16; ctx.globalAlpha = 1; ctx.drawImage(SPR.glow, p.x - s * 1.6, p.y - s * 1.6, s * 3.2, s * 3.2); ctx.drawImage(SPR.smallFlower[p.ci], p.x - 8, p.y - 8, 16, 16); break; }
    }
    ctx.globalAlpha = 1;
  }
}
function drawFlies() {
  for (const f of flies) {
    const flap = f.mode === 'fly' ? Math.abs(Math.sin(f.ph)) : 0.55 + 0.45 * Math.abs(Math.sin(f.ph));
    ctx.save(); ctx.translate(f.x, f.y);
    ctx.fillStyle = f.col; ctx.strokeStyle = 'rgba(90,80,60,0.4)'; ctx.lineWidth = 0.6;
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(d * 4.6 * flap, -3, 5 * flap + 0.6, 4.2, d * 0.35, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(d * 3.4 * flap, 2.2, 3.6 * flap + 0.5, 3, -d * 0.4, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#4a3b2e'; ctx.fillRect(-0.8, -4, 1.6, 8);
    ctx.restore();
  }
}
function drawHand() {
  if (G.hand < 0.02) return;
  const hd = SPR.hand, k = scl(dog.z);
  const lead = clamp(dog.speed / 200, 0, 1);
  const x = dog.x + dog.vx * 0.12 * lead, y = sy(dog.z) - 30 * k + dog.vz * FS * 0.12 * lead;
  ctx.globalAlpha = G.hand * 0.95;
  // touch ring
  const pr = (G.t * 1.4) % 1;
  ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - pr)) + ')'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, y, 14 + pr * 26, (14 + pr * 26) * 0.7, 0, 0, TAU); ctx.stroke();
  const hs = 1.15;
  ctx.drawImage(hd.c, x - hd.ox * hs, y - hd.oy * hs, hd.w * hs, hd.h * hs);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- sheep drawing
const SLEGS = [{ x: -27, ph: 0, far: true }, { x: 23, ph: Math.PI, far: true }, { x: -19, ph: Math.PI, far: false }, { x: 31, ph: 0, far: false }];
function drawSheep(s) {
  const Y = sy(s.z), k = scl(s.z) * s.size;
  ctx.save();
  ctx.translate(s.x, Y); ctx.scale(k, k);
  const jh = s.jump / k, shf = 1 - Math.min(0.5, jh / 150);
  const sw = (104 + s.lie * 16) * shf, shh = (30 + s.lie * 6) * shf;
  ctx.globalAlpha = 0.34 * shf; ctx.drawImage(SPR.shadow, -sw / 2 + 5, -shh / 2 + 1, sw, shh); ctx.globalAlpha = 1;
  ctx.translate(0, -jh);
  const sq = s.squash;
  ctx.scale(s.flip * (1 + sq * 0.07), 1 - sq * 0.08);
  const lamb = s.lamb, lie = s.lie;
  const legTop = (lamb ? -38 : -31) + lie * (lamb ? 28 : 22);
  const bob = -Math.abs(Math.sin(s.walk)) * 2.4 * Math.min(1, s.walkAmt);
  // legs
  ctx.lineCap = 'round';
  const near = s.black ? '#2b2421' : '#e2d7c5', far = s.black ? '#1d1816' : '#c5b9a6';
  const jumpTuck = clamp(jh / 40, 0, 1);
  for (const lg of SLEGS) {
    const amt = s.walkAmt;
    const ph = s.walk + lg.ph;
    let a = Math.sin(ph) * 0.48 * Math.min(amt, 1.3);
    if (jumpTuck > 0) a = (lg.x > 0 ? 0.5 : -0.5) * jumpTuck;
    const len = -legTop + bob;
    const fx = lg.x * 0.9 + Math.sin(a) * len, fy = -Math.max(0, Math.cos(ph)) * 7 * Math.min(amt, 1) - jumpTuck * 6;
    ctx.strokeStyle = lg.far ? far : near; ctx.lineWidth = lamb ? 5.2 : 6;
    ctx.beginPath(); ctx.moveTo(lg.x * 0.9, legTop + bob); ctx.lineTo(fx, Math.min(0, fy)); ctx.stroke();
    ctx.strokeStyle = '#2a211d'; ctx.lineWidth = lamb ? 5.4 : 6.4;
    ctx.beginPath(); ctx.moveTo(fx, Math.min(0, fy) - 2.5); ctx.lineTo(fx, Math.min(0, fy)); ctx.stroke();
  }
  // body
  const w = s.wool, br = Math.sin(s.breath) * (s.sleep ? 1.4 : 0.6);
  const by = (lamb ? -56 : -50) + lie * (lamb ? 28 : 21) + bob;
  const bw = lamb ? 104 : 118, bh = lamb ? 70 : 78;
  ctx.drawImage(w.c, -bw / 2 - 4, by - bh / 2 - br * 0.6, bw, bh + br);
  // tail
  { const tw = Math.sin(G.t * 3 + s.i) * 1.2; ctx.drawImage(SPR.ball[s.ti], -57 + tw * 0.3, by - 14 + tw, 14, 18); }
  drawSheepHead(s, by);
  ctx.restore();
}
function drawSheepHead(s, by) {
  const lamb = s.lamb, h = s.head;
  const px = lamb ? 30 : 36, py = by - 4;
  const ang = lerp(-0.5, 1.2, h);
  const ext = lerp(lamb ? 12 : 15, lamb ? 30 : 37, clamp(h, 0, 1)) + s.lie * 2;
  let hx = px + Math.cos(ang) * ext, hy = py + Math.sin(ang) * ext;
  if (s.sleep) hy += 6;
  const chew = h > 0.6 ? Math.sin(s.chew) * 1.2 : 0;
  // neck (wool)
  const nb = SPR.ball[s.ti], nr = lamb ? 10 : 12.5;
  for (let i = 0; i < 3; i++) {
    const t = i / 2, nx = lerp(px - 8, hx - Math.cos(ang) * 7, t), ny = lerp(py + 2, hy - Math.sin(ang) * 7, t), r = nr * (1.15 - t * 0.25);
    ctx.drawImage(nb, nx - r, ny - r, r * 2, r * 2);
  }
  ctx.save();
  ctx.translate(hx, hy);
  const rot = lerp(0.2, 1.38, clamp(h, -0.3, 1)) + (s.sleep ? 0.3 : 0);
  ctx.rotate(rot);
  const hs = lamb ? 1.3 : 1.16; ctx.scale(hs, hs);
  const dark = s.black;
  if (!s.headGrad) {
    const g = ctx.createLinearGradient(0, -12, 0, 10);
    if (dark) { g.addColorStop(0, '#4b3f39'); g.addColorStop(1, '#1d1715'); }
    else { g.addColorStop(0, '#f8f1e6'); g.addColorStop(1, '#d6c8b4'); }
    s.headGrad = g;
  }
  const earC = dark ? '#2a221f' : '#e9dccb', earIn = dark ? '#4a3a34' : '#e7b9ad';
  const flick = Math.sin(s.ear * Math.PI) * 0.5;
  // far ear
  ctx.fillStyle = dark ? '#1a1412' : '#d4c5b0';
  ctx.beginPath(); ctx.ellipse(-8, -8, 10, 3.6, -0.5 - flick * 0.5, 0, TAU); ctx.fill();
  // head shape
  ctx.fillStyle = s.headGrad;
  ctx.beginPath();
  ctx.moveTo(-11, -7); ctx.bezierCurveTo(-7, -13, 8, -12, 15, -5);
  ctx.bezierCurveTo(19, -2, 19, 4 + chew, 15, 6 + chew); ctx.bezierCurveTo(8, 9, -5, 10, -11, 5); ctx.closePath(); ctx.fill();
  // near ear
  ctx.fillStyle = earC; ctx.beginPath(); ctx.ellipse(-10, -4, 11, 4, 0.45 + flick, 0, TAU); ctx.fill();
  ctx.fillStyle = earIn; ctx.beginPath(); ctx.ellipse(-11, -3.6, 7, 2, 0.45 + flick, 0, TAU); ctx.fill();
  // topknot wool
  if (!dark) { ctx.fillStyle = rgba(s.tint, 0.98); for (const [x, y, r] of [[-6, -10, 5], [-1, -11, 4.2], [-9, -6, 4]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); } }
  // eye
  const closed = s.sleep || s.blink > 0 || s.lie > 0.8 && s.state.indexOf('leep') >= 0;
  if (closed) { ctx.strokeStyle = dark ? '#b5a59a' : '#4a3a30'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(4, -4, 2.6, 0.2, Math.PI - 0.2); ctx.stroke(); }
  else {
    if (dark) { ctx.fillStyle = '#7d6c62'; ctx.beginPath(); ctx.arc(4, -4, 3.1, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#1a1210'; ctx.beginPath(); ctx.ellipse(4, -4, 2.3, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(3.2, -5, 0.9, 0, TAU); ctx.fill();
  }
  // nose & mouth
  ctx.fillStyle = dark ? '#100c0b' : '#b8958b';
  ctx.beginPath(); ctx.ellipse(16, -0.5, 1.4, 1.1, 0.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = dark ? '#0d0a09' : '#a88a80'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(16.5, 1.8 + chew * 0.5); ctx.quadraticCurveTo(14, 4 + chew, 11, 3.5 + chew); ctx.stroke();
  // crown
  if (s.crown > 0) {
    const drop = s.crownT > 0 ? -easeOutBack(1 - s.crownT) * 0 - s.crownT * 46 : 0;
    ctx.save(); ctx.rotate(-rot * 0.55); ctx.globalAlpha = 1 - s.crownT * 0.6;
    const cw = 44, ch = cw * 24 / 44;
    ctx.drawImage(SPR.crown[s.ci], -cw / 2 - 3, -14 - ch / 2 + drop, cw, ch);
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- dog drawing
function P(x, y) { return { x, y }; }
function bl(a, b, c, wa, wb, wc) { return { x: a.x * wa + b.x * wb + c.x * wc, y: a.y * wa + b.y * wb + c.y * wc }; }
function drawDog() {
  const d = dog, Y = sy(d.z), k = scl(d.z) * 1.04;
  ctx.save(); ctx.translate(d.x, Y); ctx.scale(k, k);
  ctx.globalAlpha = 0.3; ctx.drawImage(SPR.shadow, -52 + d.lie * 4, -13, 104 + d.lie * 10, 26); ctx.globalAlpha = 1;
  ctx.translate(0, -d.hop / k); ctx.scale(d.flip, 1);
  let wl = clamp(d.lie, 0, 1), ws = clamp(d.sit, 0, 1 - wl), wst = 1 - wl - ws;
  const sp = d.speed, run = clamp(sp / 260, 0, 1), walk = clamp(sp / 50, 0, 1);
  const ph = d.legPh, bob = -Math.abs(Math.sin(ph)) * (1.5 + 3 * run) * walk;
  // key points
  const Hs = P(-25 - Math.sin(ph) * 3 * run, -40 + bob), Ss = P(23 + Math.sin(ph) * 2 * run, -42 + bob + Math.sin(ph + 1) * 2 * run);
  const Hi = P(-15, -15), Si = P(12, -46);
  const Hl = P(-22, -15), Sl = P(18, -17);
  const H_ = bl(Hs, Hi, Hl, wst, ws, wl), S_ = bl(Ss, Si, Sl, wst, ws, wl);
  // head
  const sniffY = d.sniff * 26;
  const Hd = bl(P(Ss.x + 21 + d.sniff * 6, Ss.y - 20 + sniffY + run * 6), P(Si.x + 16, Si.y - 26), P(Sl.x + 23 + d.doze * 4, Sl.y - 13 + d.doze * 12), wst, ws, wl);
  // legs per pose
  const legs = [];
  const L1 = 18, L2 = 18;
  const legDefs = [
    { front: true, far: true, off: 0.7 }, { front: false, far: true, off: Math.PI + 0.7 },
    { front: true, far: false, off: 0 }, { front: false, far: false, off: Math.PI },
  ];
  for (const lg of legDefs) {
    const base = lg.front ? S_ : H_;
    const fo = lg.far ? -4 : 3;
    // stand/run
    const a = Math.sin(ph + lg.off) * (0.28 * walk + 0.55 * run);
    const lift = Math.max(0, Math.cos(ph + lg.off)) * walk;
    const bend = (lg.front ? -1 : 1) * lift * 0.9;
    const As = P((lg.front ? Ss : Hs).x + fo, (lg.front ? Ss : Hs).y + 5);
    const Ks = P(As.x + Math.sin(a) * L1, As.y + Math.cos(a) * L1);
    let Ps = P(Ks.x + Math.sin(a + bend) * L2, Ks.y + Math.cos(a + bend) * L2); if (Ps.y > 0) Ps.y = 0;
    // sit
    let Ai, Ki, Pi;
    if (lg.front) { Ai = P(Si.x + fo, Si.y + 5); Ki = P(Si.x + fo + 2, -22); Pi = P(Si.x + fo + 4, 0); }
    else { Ai = P(Hi.x + fo, Hi.y - 2); Ki = P(Hi.x + fo + 17, Hi.y - 6); Pi = P(Hi.x + fo + 22, -1); }
    // lie
    let Al, Kl, Pl;
    if (lg.front) { Al = P(Sl.x + fo, Sl.y + 5); Kl = P(Sl.x + fo + 15, Sl.y + 12); Pl = P(Sl.x + fo + 32 - (lg.far ? 3 : 0), -2); }
    else { Al = P(Hl.x + fo, Hl.y + 1); Kl = P(Hl.x + fo + 18, Hl.y + 6); Pl = P(Hl.x + fo + 25, -1); }
    legs.push({ far: lg.far, front: lg.front, A: bl(As, Ai, Al, wst, ws, wl), K: bl(Ks, Ki, Kl, wst, ws, wl), F: bl(Ps, Pi, Pl, wst, ws, wl) });
  }
  const drawLeg = lg => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = lg.far ? '#121010' : '#211e1d'; ctx.lineWidth = lg.front ? 7.5 : 8.5;
    ctx.beginPath(); ctx.moveTo(lg.A.x, lg.A.y); ctx.lineTo(lg.K.x, lg.K.y); ctx.lineTo(lg.F.x, lg.F.y); ctx.stroke();
    ctx.strokeStyle = lg.far ? '#cfcac4' : '#f6f3ee'; ctx.lineWidth = lg.front ? 6.2 : 6.6;
    const mx = lerp(lg.K.x, lg.F.x, 0.35), my = lerp(lg.K.y, lg.F.y, 0.35);
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(lg.F.x, lg.F.y); ctx.stroke();
    ctx.fillStyle = lg.far ? '#d6d0c9' : '#ffffff'; ctx.beginPath(); ctx.ellipse(lg.F.x + 2.5, lg.F.y - 1.5, 5, 3, 0, 0, TAU); ctx.fill();
  };
  for (const lg of legs) if (lg.far) drawLeg(lg);
  // tail
  const T = P(H_.x - 10, H_.y - 3);
  const wag = Math.sin(d.tailPh) * d.wag;
  const tEnd = bl(P(T.x - 30 + wag * 5, T.y + 22 - run * 22 - wag * 6), P(T.x - 32 + wag * 9, 4 - Math.abs(wag) * 2), P(T.x - 36 + wag * 4, T.y + 10), wst, ws, wl);
  const tC = bl(P(T.x - 14, T.y + 8 - run * 10), P(T.x - 14, T.y + 10), P(T.x - 16, T.y + 6), wst, ws, wl);
  ctx.strokeStyle = '#191717'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.quadraticCurveTo(tC.x, tC.y, tEnd.x, tEnd.y); ctx.stroke();
  ctx.fillStyle = '#f7f4ef'; ctx.beginPath(); ctx.ellipse(tEnd.x, tEnd.y, 6, 5, 0, 0, TAU); ctx.fill();
  // body
  const mx = (H_.x + S_.x) / 2, my = (H_.y + S_.y) / 2, th = Math.atan2(S_.y - H_.y, S_.x - H_.x), bl2 = hyp(S_.x - H_.x, S_.y - H_.y);
  const gr = ctx.createLinearGradient(0, my - 18, 0, my + 16);
  gr.addColorStop(0, '#3d3836'); gr.addColorStop(0.45, '#1c1a19'); gr.addColorStop(1, '#0e0d0d');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.ellipse(mx, my, bl2 / 2 + 15, 14.5, th, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(S_.x + 2, S_.y + 1, 15, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(H_.x - 1, H_.y, 14, 0, TAU); ctx.fill();
  // gloss
  ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(H_.x + Math.sin(th) * 10, H_.y - Math.cos(th) * 11); ctx.lineTo(S_.x - 4 + Math.sin(th) * 10, S_.y - Math.cos(th) * 12); ctx.stroke();
  // belly white
  ctx.fillStyle = 'rgba(240,238,232,0.95)';
  ctx.beginPath(); ctx.ellipse(S_.x - 6 - Math.sin(th) * 2, S_.y + 10, 11, 5, th, 0, TAU); ctx.fill();
  for (const lg of legs) if (!lg.far) drawLeg(lg);
  // neck & chest ruff
  const N0 = P(S_.x + 4, S_.y - 6);
  ctx.strokeStyle = '#1c1a19'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(N0.x, N0.y); ctx.lineTo(Hd.x - 5, Hd.y + 4); ctx.stroke();
  const rg = ctx.createLinearGradient(0, S_.y - 16, 0, S_.y + 14);
  rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, '#d9d4cc');
  ctx.fillStyle = rg;
  const nAng = Math.atan2(Hd.y - N0.y, Hd.x - N0.x);
  ctx.beginPath(); ctx.ellipse(S_.x + 12, S_.y - 2, 10.5, 15, nAng + 1.2, 0, TAU); ctx.fill();
  const cx = lerp(N0.x, Hd.x, 0.62), cy = lerp(N0.y, Hd.y, 0.62);
  ctx.strokeStyle = '#f7f4ee'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(cx - Math.sin(nAng) * -9, cy + Math.cos(nAng) * 9); ctx.lineTo(cx + Math.sin(nAng) * 9, cy - Math.cos(nAng) * 9); ctx.stroke();
  // red collar
  const cx2 = lerp(N0.x, Hd.x, 0.8), cy2 = lerp(N0.y, Hd.y, 0.8);
  ctx.strokeStyle = '#d8403c'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx2 + Math.sin(nAng) * 9, cy2 - Math.cos(nAng) * 9); ctx.lineTo(cx2 - Math.sin(nAng) * 9, cy2 + Math.cos(nAng) * 9); ctx.stroke();
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(cx2 - Math.sin(nAng) * 9 + 1, cy2 + Math.cos(nAng) * 9 + 2, 2.4, 0, TAU); ctx.fill();
  // head
  ctx.save(); ctx.translate(Hd.x, Hd.y);
  const hr = d.sniff * 0.6 + d.doze * 0.25 + run * 0.12 - ws * 0.05;
  ctx.rotate(hr);
  const earLag = d.ear;
  // far ear
  ctx.fillStyle = '#121010';
  ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(-3, -9); ctx.lineTo(-11 - earLag * 8, -21 + earLag * 8); ctx.closePath(); ctx.fill();
  // skull
  ctx.fillStyle = '#1d1b1a'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 11.5, 0, 0, TAU); ctx.fill();
  // tongue
  if (d.tongue > 0.05) { ctx.fillStyle = '#ff8597'; ctx.beginPath(); ctx.ellipse(15, 9 + d.tongue * 3, 3.6, 5 * d.tongue + 1, 0.2, 0, TAU); ctx.fill(); }
  // muzzle
  const mg = ctx.createLinearGradient(0, -2, 0, 10); mg.addColorStop(0, '#ffffff'); mg.addColorStop(1, '#d8d2ca');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(13, 4, 11.5, 6.5, 0.08, 0, TAU); ctx.fill();
  // blaze
  ctx.beginPath(); ctx.moveTo(-1, -11.5); ctx.lineTo(3, -11.5); ctx.lineTo(10, -1); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
  // nose
  ctx.fillStyle = '#0d0b0b'; ctx.beginPath(); ctx.ellipse(23.5, 1.6, 3.8, 3.1, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(22.6, 0.4, 1, 0, TAU); ctx.fill();
  // mouth
  ctx.strokeStyle = '#3a3230'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(22, 6); ctx.quadraticCurveTo(17, 8.5 + d.tongue * 2, 11, 7.5); ctx.stroke();
  // eye
  if (d.doze > 0.6) { ctx.strokeStyle = '#d8d0c8'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(5, -3, 2.6, 0.2, Math.PI - 0.2); ctx.stroke(); }
  else {
    ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.ellipse(5, -3.5, 3, 2.7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#120c08'; ctx.beginPath(); ctx.arc(5.4, -3.5, 1.7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(4.4, -4.6, 0.95, 0, TAU); ctx.fill();
  }
  // near ear (semi-prick with folded tip)
  ctx.fillStyle = '#1d1b1a';
  ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(2, -10); ctx.lineTo(-4 - earLag * 9, -24 + earLag * 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5b4744'; ctx.beginPath(); ctx.moveTo(-3.5, -9.5); ctx.lineTo(0, -10.2); ctx.lineTo(-3.6 - earLag * 8, -19 + earLag * 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1d1b1a'; ctx.beginPath(); ctx.moveTo(-4 - earLag * 9, -24 + earLag * 9); ctx.lineTo(1 - earLag * 6, -21 + earLag * 7); ctx.lineTo(-2 - earLag * 8, -19 + earLag * 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}

// ================================================================ loop / resize
let last = 0, started = false, dprCap = 2, perfN = 0, perfSum = 0, perfChecked = false;
function resize() {
  const oldW = W, oldH = H;
  cssW = Math.max(1, window.innerWidth); cssH = Math.max(1, window.innerHeight);
  DPR = Math.min(window.devicePixelRatio || 1, dprCap);
  const aspect = cssW / cssH;
  if (aspect >= 1.25) { H = 1000; W = 1000 * aspect; } else { W = 1250; H = W / aspect; }
  K = cssW * DPR / W;
  cvs.width = Math.round(cssW * DPR); cvs.height = Math.round(cssH * DPR);
  cvs.style.width = cssW + 'px'; cvs.style.height = cssH + 'px';
  const oldL = { ...L };
  layout();
  if (started) {
    // keep entities in sensible places
    const fx = x => x * W / oldW;
    for (const s of sheep) {
      s.x = fx(s.x); s.px = s.x; s.z = s.z * (H / oldH); s.pz = s.z;
      if (s.inPen) { const h = L.home[Math.max(0, s.home)]; s.x = h.x; s.z = h.z; }
      else { s.x = Math.min(s.x, L.penL - 50); s.z = clamp(s.z, L.zMin, L.zMax); }
      s.px = s.x; s.pz = s.z;
    }
    for (const t of tufts) { t.x = fx(t.x); t.z *= H / oldH; if (insidePenRect(t.x, t.z, 40)) t.x = L.penL - 80; }
    dog.x = Math.min(fx(dog.x), L.penL - 30); dog.z = clamp(dog.z * H / oldH, L.zMin, L.zMax); dog.tx = dog.x; dog.tz = dog.z;
    for (let i = 0; i < sunflowers.length; i++) sunflowers[i].x = L.sunSpots[i];
    fluff.length = 0;
    void oldL;
  }
  buildBackground();
  buildTrace();
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (!(dt > 0)) dt = 0.016;
  // 重い端末では一度だけ解像度を下げる
  if (!perfChecked && !document.hidden && dt < 0.25) {
    perfN++; perfSum += dt;
    if (perfN === 240) {
      perfChecked = true;
      if (perfSum / perfN > 0.026 && Math.min(window.devicePixelRatio || 1, 2) > 1.5) { dprCap = 1.5; resize(); }
    }
  }
  dt = Math.min(dt, 0.05) * SPEED;
  let n = Math.ceil(dt / 0.034);
  const sdt = dt / n;
  while (n-- > 0) update(sdt);
  render();
}
function start() {
  resize();
  buildSprites();
  initWorld();
  started = true;
  window.addEventListener('resize', () => { clearTimeout(resize._t); resize._t = setTimeout(resize, 150); });
  last = performance.now();
  requestAnimationFrame(frame);
}
// debug / test hook (read-only use)
window.__d02 = { AU, bleat, woof, note, chirp, thud, pop, G, sheep, dog: () => dog, L, tufts, parts, fluff, step: (sec, noRender) => { const n = Math.ceil(sec / 0.033); for (let i = 0; i < n; i++) update(sec / n); if (!noRender) render(); }, setDog: (x, y) => { G.idleT = 0; G.userEver = true; G.handOn = false; startCtrl(x, y); ptr.down = true; }, release: () => { ptr.down = false; dog.releaseT = 0; } };
start();
})();
