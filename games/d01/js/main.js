/* まるから まるへ とびうつり — 本体（レイアウト・ボール・入力・演出） */
(function () {
  'use strict';
  const D = window.D, TAU = D.TAU, Snd = D.Snd, C = D.circles, SP = D.sprite;
  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d', { alpha: false });
  let W = 0, H = 0, dpr = 1, bg = null, rainbowCv = null, ballCv = null, specCv = null, ballSz = 0;
  D.view = { W: 0, H: 0, dpr: 1 };
  D.makeSprites();

  const OMEGA = 1.5;         // 転がる速さ（rad/s）約4.2秒で一周
  const AUTO_JUMP = 18;      // 何もしない時、この秒数で自動でとびうつる
  const HAND_HINT = 9;       // 指のヒントを出すまでの秒数

  const G = (D.G = {
    t: 0, cur: 0, mode: 'intro', theta: -Math.PI / 2 - 2.2, z: 4.6, vz: 0, landed: false, introStart: 0.9,
    readyAt: 1e9, busyUntil: 0, lastInput: -1e9, fails: 0, press: 0, pressed: false,
    jt0: 0, jdur: 1.0, jfrom: 0, jto: 1, jth: 0, ht0: 0, bounceT: -9, hintA: 0,
    nextIdleAt: 14, finaleAt: -1, rbT: -99, rings: [], sparks: [], px: 0, py: 0, jumps: 0, autoJumps: 0, loops: 0
  });

  // ---------- ボールの模様（球面上の水玉） ----------
  const dots = [];
  for (let i = 0; i < 11; i++) {
    const y = 1 - ((i + 0.5) / 11) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    dots.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  function rollDots(dx, dy, rad) {
    const L = Math.hypot(dx, dy);
    if (L < 1e-6) return;
    const ux = dy / L, uy = -dx / L, ang = L / rad;
    const c = Math.cos(ang), s = Math.sin(ang), k = 1 - c;
    for (const p of dots) {
      const x = p[0], y = p[1], z = p[2];
      const cx = uy * z, cy = -ux * z, cz = ux * y - uy * x, d = ux * x + uy * y;
      p[0] = x * c + cx * s + ux * d * k;
      p[1] = y * c + cy * s + uy * d * k;
      p[2] = z * c + cz * s;
      const n = Math.hypot(p[0], p[1], p[2]);
      p[0] /= n; p[1] /= n; p[2] /= n;
    }
  }

  // ---------- レイアウト ----------
  function layout() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    D.view.W = W; D.view.H = H; D.view.dpr = dpr;
    const land = W >= H;
    const cols = land ? 3 : 2, rows = land ? 2 : 3;
    const order = land ? [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]] : [[0, 0], [1, 0], [1, 1], [1, 2], [0, 2], [0, 1]];
    const jit = [[4, 6], [0, -4], [-4, 6], [-4, -6], [0, 4], [4, -6]];
    const cw = W / cols, ch = H / rows;
    const R = Math.min(cw, ch) * 0.395;
    order.forEach((o, i) => {
      const c = C[i];
      c.cx = cw * (o[0] + 0.5) + jit[i][0] * R / 150;
      c.cy = ch * (o[1] + 0.5) + jit[i][1] * R / 150;
      c.R = R; c.s = R / 100;
    });
    buildBall();
    buildBg();
    buildRainbow();
  }

  function posOn(c, th) { const r = D.ORB * c.s; return [c.cx + Math.cos(th) * r, c.cy + Math.sin(th) * r]; }
  function targetTheta(i) {
    const a = C[i], b = C[(i + 1) % C.length];
    return Math.atan2(b.cy - a.cy, b.cx - a.cx) - Math.PI / 2;
  }
  function ballR() { return D.BR * C[0].s; }

  // ---------- ボールの絵 ----------
  function buildBall() {
    const r = ballR() * dpr * 1.7;
    ballSz = Math.ceil(r * 2 + 4);
    ballCv = D.canvas(ballSz, ballSz);
    let g = ballCv.getContext('2d');
    const c = ballSz / 2;
    g.translate(c, c);
    let gr = g.createRadialGradient(-0.36 * r, -0.42 * r, 0, 0, 0, r);
    gr.addColorStop(0, '#ffdcec'); gr.addColorStop(0.22, '#ff94c4'); gr.addColorStop(0.6, '#f2478f');
    gr.addColorStop(0.9, '#c42466'); gr.addColorStop(1, '#a01a52');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    gr = g.createRadialGradient(0.5 * r, 0.55 * r, 0, 0.5 * r, 0.55 * r, 0.6 * r);
    gr.addColorStop(0, 'rgba(255,190,215,0.35)'); gr.addColorStop(1, 'rgba(255,190,215,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    specCv = D.canvas(ballSz, ballSz);
    g = specCv.getContext('2d');
    g.translate(c, c);
    g.save(); g.translate(-0.36 * r, -0.44 * r); g.rotate(-0.65); g.scale(1, 0.62);
    gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.34 * r);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 0.34 * r, 0, TAU); g.fill();
    g.restore();
    gr = g.createRadialGradient(0, 0, 0.75 * r, 0, 0, r);
    gr.addColorStop(0, 'rgba(90,0,40,0)'); gr.addColorStop(1, 'rgba(90,0,40,0.22)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  }

  // ---------- 背景（芝生と6つの円の土台） ----------
  function lawnTile() {
    const T = Math.round(256 * dpr), c = D.canvas(T, T), g = c.getContext('2d');
    const R = D.rng(9);
    g.fillStyle = '#6a9d37'; g.fillRect(0, 0, T, T);
    const offs = [-T, 0, T];
    for (let i = 0; i < 30; i++) {
      const x = R() * T, y = R() * T, r = (12 + R() * 34) * dpr;
      const col = R() < 0.5 ? 'rgba(140,190,80,0.16)' : 'rgba(50,85,25,0.16)';
      for (const ox of offs) for (const oy of offs) {
        if (x + ox + r < 0 || x + ox - r > T || y + oy + r < 0 || y + oy - r > T) continue;
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
      }
    }
    g.lineCap = 'round';
    const cols = ['#5b8f2e', '#77ad40', '#86bd4a', '#4d7f26', '#93c957', '#3f6d1f', '#6fa23a', '#a3d466', '#67993a'];
    const n = 5200;
    for (let i = 0; i < n; i++) {
      const x = R() * T, y = R() * T, a = R() * TAU, l = (2.4 + R() * 5) * dpr, w = (0.7 + R() * 0.9) * dpr;
      g.strokeStyle = cols[(R() * cols.length) | 0];
      g.lineWidth = w;
      const ex = Math.cos(a) * l, ey = Math.sin(a) * l;
      for (const ox of offs) for (const oy of offs) {
        const X = x + ox, Y = y + oy;
        if (X + l < 0 || X - l > T || Y + l < 0 || Y - l > T) continue;
        g.beginPath(); g.moveTo(X, Y); g.lineTo(X + ex, Y + ey); g.stroke();
      }
    }
    return c;
  }
  function outsideAll(x, y, k) {
    for (const c of C) if (Math.hypot(x - c.cx, y - c.cy) < c.R * k) return false;
    return true;
  }
  function stone(g, R, x, y, rx, ry, rot) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU, k = 1 + (R() - 0.5) * 0.22;
      pts.push([Math.cos(a) * rx * k, Math.sin(a) * ry * k]);
    }
    g.save(); g.translate(x, y); g.rotate(rot);
    g.save(); g.translate(2.5, 3.5);
    g.fillStyle = 'rgba(20,35,10,0.35)'; g.beginPath(); D.smoothClosed(g, pts); g.fill();
    g.restore();
    const gr = g.createRadialGradient(-rx * 0.35, -ry * 0.4, 1, 0, 0, rx * 1.1);
    gr.addColorStop(0, '#d2cdc3'); gr.addColorStop(0.6, '#aea89c'); gr.addColorStop(1, '#8a8479');
    g.fillStyle = gr; g.beginPath(); D.smoothClosed(g, pts); g.fill();
    g.save(); g.clip();
    for (let k = 0; k < 90; k++) {
      g.fillStyle = R() < 0.5 ? 'rgba(60,55,50,0.3)' : 'rgba(255,255,250,0.3)';
      g.fillRect((R() - 0.5) * rx * 2, (R() - 0.5) * ry * 2, 1, 1);
    }
    g.restore();
    g.restore();
    // 石のふちにかかる草
    g.lineCap = 'round';
    for (let k = 0; k < 16; k++) {
      const a = R() * TAU, px = x + Math.cos(a) * rx * 0.98, py = y + Math.sin(a) * ry * 0.98, aa = a + (R() - 0.5) * 1.5;
      g.strokeStyle = ['#5b8f2e', '#77ad40', '#4d7f26'][(R() * 3) | 0]; g.lineWidth = 1;
      g.beginPath(); g.moveTo(px + Math.cos(a) * 3, py + Math.sin(a) * 3); g.lineTo(px - Math.cos(aa) * 3, py - Math.sin(aa) * 3); g.stroke();
    }
  }
  function buildBg() {
    bg = D.canvas(W * dpr, H * dpr);
    const g = bg.getContext('2d');
    g.fillStyle = g.createPattern(lawnTile(), 'repeat');
    g.fillRect(0, 0, bg.width, bg.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = D.rng(123);
    for (let i = 0; i < 30; i++) {
      const x = R() * W, y = R() * H, r = 90 + R() * 200;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, R() < 0.55 ? 'rgba(170,215,100,0.12)' : 'rgba(40,70,20,0.1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const sc = C[0].s;
    // 芝生の小さな草花
    for (let i = 0; i < 70; i++) {
      const x = R() * W, y = R() * H;
      if (!outsideAll(x, y, 1.1)) continue;
      const kind = R();
      if (kind < 0.55) {
        const r0 = R() * TAU, s = 3.4 * sc;
        for (let k = 0; k < 3; k++) {
          g.save(); g.translate(x, y); g.rotate(r0 + (k / 3) * TAU); g.scale(s / 4, s / 4);
          g.fillStyle = '#4f8f30';
          g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-2.4, -1.2, -2.6, -3.6, -0.9, -3.8); g.quadraticCurveTo(0, -3.4, 0, -2.6);
          g.quadraticCurveTo(0, -3.4, 0.9, -3.8); g.bezierCurveTo(2.6, -3.6, 2.4, -1.2, 0, 0); g.fill();
          g.restore();
        }
      } else if (kind < 0.85) {
        g.fillStyle = 'rgba(30,50,10,0.3)'; g.beginPath(); g.arc(x + 1.5, y + 2, 3.6 * sc, 0, TAU); g.fill();
        for (let k = 0; k < 26; k++) {
          const a = R() * TAU, d = R() * 3.2 * sc;
          g.fillStyle = R() < 0.25 ? '#f3e7ec' : '#ffffff';
          g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.2 * sc, 0.6 * sc, a, 0, TAU); g.fill();
        }
      } else {
        g.fillStyle = '#ffd84a';
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU;
          g.beginPath(); g.ellipse(x + Math.cos(a) * 2 * sc, y + Math.sin(a) * 2 * sc, 1.6 * sc, 0.7 * sc, a, 0, TAU); g.fill();
        }
        g.fillStyle = '#e8a800'; g.beginPath(); g.arc(x, y, 1.1 * sc, 0, TAU); g.fill();
      }
    }
    // 飛び石（とびうつる道）
    for (let i = 0; i < C.length; i++) {
      const a = C[i], b = C[(i + 1) % C.length], th = targetTheta(i);
      const p0 = posOn(a, th), p1 = posOn(b, th);
      let u0 = null, u1 = null;
      for (let k = 0; k <= 100; k++) {
        const u = k / 100, x = D.lerp(p0[0], p1[0], u), y = D.lerp(p0[1], p1[1], u);
        if (Math.hypot(x - a.cx, y - a.cy) > a.R * 1.12 && Math.hypot(x - b.cx, y - b.cy) > b.R * 1.12) { if (u0 === null) u0 = u; u1 = u; }
      }
      if (u0 === null) continue;
      const len = (u1 - u0) * Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const n = len > a.R * 1.0 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const u = u0 + (u1 - u0) * (k + 0.5) / n;
        stone(g, R, D.lerp(p0[0], p1[0], u), D.lerp(p0[1], p1[1], u), a.R * 0.17, a.R * 0.11, R() * 3);
      }
    }
    // 6つの円
    for (const c of C) {
      g.setTransform(dpr * c.s, 0, 0, dpr * c.s, dpr * c.cx, dpr * c.cy);
      c.drawBase(g);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 日の光
    let gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, 'rgba(255,246,210,0.17)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,30,0,0.08)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const M = Math.max(W, H);
    gr = g.createRadialGradient(W / 2, H / 2, M * 0.42, W / 2, H / 2, M * 0.85);
    gr.addColorStop(0, 'rgba(30,50,10,0)'); gr.addColorStop(1, 'rgba(30,50,10,0.16)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }

  // ---------- 大きな虹 ----------
  let RB = null;
  function buildRainbow() {
    const k = 0.5;
    rainbowCv = D.canvas(W * k, H * k);
    const g = rainbowCv.getContext('2d');
    const cx = W / 2, cy = H * 1.12, Ro = H * 1.0, Ri = Ro - H * 0.12;
    RB = { cx, cy, Ro, Ri };
    g.scale(k, k);
    const gr = g.createRadialGradient(cx, cy, Ri, cx, cy, Ro);
    const cols = ['rgba(160,90,255,0)', 'rgba(160,90,255,0.5)', 'rgba(80,110,255,0.55)', 'rgba(60,190,255,0.55)',
      'rgba(80,215,110,0.6)', 'rgba(255,235,70,0.68)', 'rgba(255,160,50,0.66)', 'rgba(255,75,75,0.6)', 'rgba(255,75,75,0)'];
    cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c));
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    const a = D.clamp(W / 2 / Ro, -1, 1);
    RB.a1 = Math.PI + Math.acos(a) - 0.05;
    RB.a2 = TAU - Math.acos(a) + 0.05;
  }

  // ---------- 遊びの流れ ----------
  function arrive(j, t) {
    const c = C[j];
    const dur = c.awake ? c.encore(t) : c.wake(t);
    G.readyAt = t + dur;
    G.busyUntil = G.readyAt + 1.2;
    G.fails = 0;
    if (j === C.length - 1 && C.every((cc) => cc.awake)) {
      G.finaleAt = G.readyAt + 0.4;
      G.readyAt += 4.2;
      G.busyUntil = G.readyAt + 1.5;
      G.loops++;
    }
  }
  function startJump(t, auto) {
    G.mode = 'jump'; G.jt0 = t; G.jdur = 1.0;
    G.jfrom = G.cur; G.jto = (G.cur + 1) % C.length; G.jth = G.theta;
    G.busyUntil = t + 1.6;
    G.jumps++; if (auto) G.autoJumps++;
    Snd.jump();
  }
  function startHop(t) {
    G.mode = 'hop'; G.ht0 = t;
    G.fails++;
    Snd.boing();
  }
  function release() {
    const t = G.t;
    if (G.mode !== 'roll' || t < G.readyAt) return;
    const d = D.angDiff(G.theta, targetTheta(G.cur));
    const win = Math.min(Math.PI + 0.1, 0.85 + 0.32 * G.fails);
    if (Math.abs(d) <= win) startJump(t, false); else startHop(t);
  }

  // ---------- 入力 ----------
  const pointers = new Set();
  function onDown(e) {
    e.preventDefault();
    Snd.init();
    pointers.add(e.pointerId);
    if (!G.pressed) { G.pressed = true; G.lastInput = G.t; Snd.press(); }
  }
  function onUp(e) {
    Snd.init();
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 0 && G.pressed) { G.pressed = false; G.lastInput = G.t; release(); }
  }
  function onCancel(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) G.pressed = false;
  }
  cv.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('touchend', () => Snd.init(), { passive: true });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) Snd.resume(); });
  let rsT = 0;
  window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(layout, 150); });

  // ---------- まわりの世界（雲の影・ちょうちょ） ----------
  const clouds = [];
  const BF = { x: 0, y: 0, vx: 20, vy: 0, tx: 0, ty: 0, tn: 0, ang: 0 };
  function initAmbient() {
    clouds.length = 0;
    clouds.push({ x: W * 0.15, y: H * 0.3, w: W * 0.6, h: H * 0.55, v: 9 });
    clouds.push({ x: W * 0.95, y: H * 0.75, w: W * 0.5, h: H * 0.45, v: 7 });
    BF.x = W * 0.5; BF.y = H * 0.52; BF.tx = W * 0.3; BF.ty = H * 0.4;
  }
  function updAmbient(dt, t) {
    for (const c of clouds) {
      c.x += c.v * dt;
      if (c.x - c.w / 2 > W) { c.x = -c.w / 2 - Math.random() * W * 0.3; c.y = H * (0.15 + Math.random() * 0.7); }
    }
    if (t > BF.tn) { BF.tx = W * (0.1 + Math.random() * 0.8); BF.ty = H * (0.1 + Math.random() * 0.8); BF.tn = t + 4 + Math.random() * 4; }
    const dx = BF.tx - BF.x, dy = BF.ty - BF.y, d = Math.hypot(dx, dy) || 1, sp = 34 * C[0].s;
    BF.vx += ((dx / d) * sp - BF.vx) * dt * 0.7 + Math.sin(t * 3.1) * 30 * dt;
    BF.vy += ((dy / d) * sp - BF.vy) * dt * 0.7 + Math.cos(t * 2.3) * 30 * dt;
    BF.x += BF.vx * dt; BF.y += BF.vy * dt;
    BF.ang = Math.atan2(BF.vy, BF.vx);
  }
  function drawButterfly(t) {
    const s = 1.05 * C[0].s, open = 0.22 + 0.78 * Math.abs(Math.sin(t * 9.5));
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.drawImage(SP.shadow, BF.x + 22 * s - 9 * s, BF.y + 32 * s - 6 * s, 18 * s * open + 4, 12 * s);
    ctx.globalAlpha = 1;
    ctx.translate(BF.x, BF.y); ctx.rotate(BF.ang + Math.PI / 2); ctx.scale(s, s);
    for (let sd = -1; sd <= 1; sd += 2) {
      ctx.save(); ctx.scale(sd * open, 1);
      ctx.fillStyle = '#fbfbf3';
      ctx.beginPath(); ctx.moveTo(0.5, -1); ctx.bezierCurveTo(6, -9, 12, -7.5, 11, -2); ctx.bezierCurveTo(10, 1, 5, 1, 0.5, 0.5); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.5, 0.5); ctx.bezierCurveTo(6, 1, 9.5, 5, 6.5, 8); ctx.bezierCurveTo(3, 9.5, 1, 5, 0.5, 1.5); ctx.fill();
      ctx.fillStyle = '#5a5a55';
      ctx.beginPath(); ctx.ellipse(9.6, -5.3, 1.8, 1.2, 0.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(6.2, -2.6, 0.95, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(150,150,140,0.5)'; ctx.lineWidth = 0.4;
      ctx.beginPath(); ctx.moveTo(0.5, -1); ctx.bezierCurveTo(6, -9, 12, -7.5, 11, -2); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#3b3b35';
    ctx.beginPath(); ctx.ellipse(0, 1, 0.9, 4.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3b3b35'; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(-2, -7); ctx.moveTo(0, -3); ctx.lineTo(2, -7); ctx.stroke();
    ctx.restore();
  }

  // ---------- 指のヒント ----------
  function drawHand(x, y, down, a) {
    ctx.save();
    ctx.globalAlpha = a;
    const s = C[0].s * 0.9;
    ctx.translate(x, y); ctx.scale(s, s);
    if (down > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + 0.35 * down + ')';
      ctx.beginPath(); ctx.arc(0, 0, 9 + 3 * down, 0, TAU); ctx.fill();
    }
    ctx.translate(0, -6 * (1 - down));
    ctx.rotate(-0.45);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(6, 30, 17, 22, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeStyle = 'rgba(110,100,95,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, 3);
    ctx.arc(0, 3, 5, Math.PI, 0);
    ctx.lineTo(5, 20);
    ctx.arc(9.5, 21, 4.5, Math.PI, 0);
    ctx.arc(18, 23.5, 4.3, Math.PI, 0);
    ctx.arc(26, 27, 4, Math.PI * 1.05, 0.1);
    ctx.quadraticCurveTo(31, 44, 22, 52);
    ctx.lineTo(4, 52);
    ctx.quadraticCurveTo(-4, 44, -10, 34);
    ctx.quadraticCurveTo(-13, 28, -8.5, 26);
    ctx.quadraticCurveTo(-6, 26, -5, 30);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ---------- 更新 ----------
  function update(dt, t) {
    G.t = t;
    const c1 = C[G.cur];
    const rb = ballR();
    let gx, gy;
    G.press += ((G.pressed ? 1 : 0) - G.press) * Math.min(1, dt * 14);
    switch (G.mode) {
      case 'intro': {
        if (t >= G.introStart) {
          G.vz -= 13 * dt; G.z += G.vz * dt;
          if (G.landed) G.theta += OMEGA * dt;
          if (G.z <= 0) {
            G.z = 0;
            if (!G.landed) {
              G.landed = true; Snd.land();
              const p = posOn(c1, G.theta); G.rings.push({ x: p[0], y: p[1], t0: t });
              arrive(0, t);
            }
            if (G.vz < -1.6) G.vz = -G.vz * 0.42;
            else { G.vz = 0; G.mode = 'roll'; }
          }
        }
        [gx, gy] = posOn(c1, G.theta);
        break;
      }
      case 'roll':
        G.theta += OMEGA * dt;
        G.z = t - G.bounceT < 0.32 ? 0.16 * Math.sin(Math.PI * (t - G.bounceT) / 0.32) : 0;
        [gx, gy] = posOn(c1, G.theta);
        break;
      case 'hop': {
        G.theta += OMEGA * dt;
        const u = (t - G.ht0) / 0.55;
        G.z = 0.42 * Math.sin(Math.PI * D.clamp(u, 0, 1));
        [gx, gy] = posOn(c1, G.theta);
        if (u >= 1) { G.z = 0; G.mode = 'roll'; G.bounceT = t; }
        break;
      }
      case 'jump': {
        const u = D.clamp((t - G.jt0) / G.jdur, 0, 1);
        const a = C[G.jfrom], b = C[G.jto];
        const P0 = posOn(a, G.jth), P3 = posOn(b, G.jth);
        const L = Math.hypot(P3[0] - P0[0], P3[1] - P0[1]) * 0.33;
        const dx = -Math.sin(G.jth), dy = Math.cos(G.jth);
        const P1 = [P0[0] + dx * L, P0[1] + dy * L], P2 = [P3[0] - dx * L, P3[1] - dy * L];
        const v = 1 - u;
        gx = v * v * v * P0[0] + 3 * v * v * u * P1[0] + 3 * v * u * u * P2[0] + u * u * u * P3[0];
        gy = v * v * v * P0[1] + 3 * v * v * u * P1[1] + 3 * v * u * u * P2[1] + u * u * u * P3[1];
        G.z = Math.sin(Math.PI * u) * 1.05;
        if (u >= 1) {
          G.cur = G.jto; G.theta = G.jth; G.mode = 'roll'; G.z = 0; G.bounceT = t;
          Snd.land();
          G.rings.push({ x: gx, y: gy, t0: t });
          arrive(G.cur, t);
        }
        break;
      }
    }
    if (G.px || G.py) rollDots(gx - G.px, gy - G.py, rb);
    G.px = gx; G.py = gy;

    // 何もしなくても進む
    const ready = G.mode === 'roll' && t >= G.readyAt;
    const idle = t - Math.max(G.lastInput, G.readyAt);
    if (ready && !G.pressed && idle > AUTO_JUMP) {
      const d = D.angDiff(G.theta, targetTheta(G.cur));
      if (d > -0.04 && d < 0.12) startJump(t, true);
    }
    // 起きている円で小さなできごと（一度にひとつ）
    if (t > G.busyUntil && t > G.nextIdleAt && G.mode !== 'jump') {
      const cand = C.filter((c) => c.awake).sort(() => Math.random() - 0.5);
      let did = false;
      for (const c of cand) { if (c.idle(t)) { did = true; break; } }
      G.nextIdleAt = t + (did ? 5 + Math.random() * 4 : 2);
      if (did) G.busyUntil = t + 2.2;
    }
    for (const c of C) c.update(dt, t);
    // ふわふわ飛ぶ綿毛
    const seeds = D.fx.seeds;
    for (let i = seeds.length - 1; i >= 0; i--) {
      const s = seeds[i];
      if (!s.landed) {
        s.age += dt;
        const fall = s.age > s.life * 0.55;
        s.vx += (s.wv - s.vx) * dt * 0.22;
        s.vy += ((fall ? 14 : s.rise) - s.vy) * dt * 0.3;
        s.x += (s.vx + Math.sin(t * 1.3 + s.ph) * s.wa) * dt;
        s.y += (s.vy + Math.cos(t * 1.7 + s.ph) * s.wa * 0.6) * dt;
        if (s.age >= s.life) { s.landed = true; s.la = 0; }
        if (s.x > W + 50 || s.y < -70 || s.x < -70 || s.y > H + 50) seeds.splice(i, 1);
      } else {
        s.la += dt;
        if (s.la > 24) seeds.splice(i, 1);
      }
    }
    updAmbient(dt, t);
    // 大きな虹
    if (G.finaleAt > 0 && t >= G.finaleAt) {
      G.finaleAt = -1; G.rbT = t;
      Snd.rainbow();
    }
    const rp = (t - G.rbT) / 2.6;
    if (rp > 0 && rp < 1 && Math.random() < 0.3) {
      const a = D.lerp(RB.a1, RB.a2, D.easeInOut(rp)), r = D.lerp(RB.Ri, RB.Ro, 0.15 + Math.random() * 0.7);
      G.sparks.push({ x: RB.cx + Math.cos(a) * r, y: RB.cy + Math.sin(a) * r, t0: t, s: 0.5 + Math.random() * 0.7 });
    }
    for (let i = G.sparks.length - 1; i >= 0; i--) if (t - G.sparks[i].t0 > 1.2) G.sparks.splice(i, 1);
    for (let i = G.rings.length - 1; i >= 0; i--) if (t - G.rings[i].t0 > 0.6) G.rings.splice(i, 1);
    G.hintA = D.clamp(G.hintA + (ready ? dt * 1.4 : -dt * 4), 0, 1);
  }

  // ---------- 描画 ----------
  function setLocal(c) { ctx.setTransform(dpr * c.s, 0, 0, dpr * c.s, dpr * c.cx, dpr * c.cy); }
  function setScreen() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }

  function drawHints(t) {
    if (G.hintA <= 0.01) return;
    const a = C[G.cur], b = C[(G.cur + 1) % C.length], th = targetTheta(G.cur);
    const A = G.hintA;
    // つぎの まる が光る
    ctx.globalAlpha = A * (0.62 + 0.25 * Math.sin(t * 2.2));
    const rs = b.R * 2.3;
    ctx.drawImage(SP.ring, b.cx - rs / 2, b.cy - rs / 2, rs, rs);
    // 光の点々の道
    const p0 = posOn(a, th), p1 = posOn(b, th);
    for (let i = 0; i < 9; i++) {
      const u = 0.1 + (i / 8) * 0.8, w = 0.5 + 0.5 * Math.sin(t * 4 - i * 0.8);
      ctx.globalAlpha = A * (0.4 + 0.55 * w);
      const s = (10 + 7 * w) * a.s;
      ctx.drawImage(SP.glow, D.lerp(p0[0], p1[0], u) - s / 2, D.lerp(p0[1], p1[1], u) - s / 2, s, s);
    }
    // 「ここで はなす」きらきら
    const sz = a.R * 0.42 * (1 + 0.12 * Math.sin(t * 5)) * (1 + 0.25 * Math.min(G.fails, 3) / 3);
    ctx.save();
    ctx.translate(p0[0], p0[1]); ctx.rotate(t * 0.6);
    ctx.globalAlpha = A * 0.9;
    ctx.drawImage(SP.star, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawBall(t) {
    const rb = ballR();
    const z = G.z, zc = Math.min(z, 1.4);
    const lift = C[0].R * 0.34;
    const x = G.px, y = G.py;
    // 影
    ctx.globalAlpha = 0.8 * (1 - 0.35 * zc);
    const sw = rb * 2.4 * (1 - 0.2 * zc), sh = rb * 1.6 * (1 - 0.2 * zc);
    ctx.drawImage(SP.shadow, x + rb * 0.28 + z * rb * 0.7 - sw / 2, y + rb * 0.42 + z * rb * 1.0 - sh / 2, sw, sh);
    ctx.globalAlpha = 1;
    const by = y - z * lift;
    // 「いま！」の光
    if (G.hintA > 0.01 && G.mode === 'roll') {
      const d = Math.abs(D.angDiff(G.theta, targetTheta(G.cur)));
      const k = D.clamp(1 - d / 0.6, 0, 1) * G.hintA;
      if (k > 0) {
        ctx.globalAlpha = k * 0.85;
        const s = rb * 5.2;
        ctx.drawImage(SP.glow, x - s / 2, by - s / 2, s, s);
        ctx.globalAlpha = 1;
      }
    }
    const sq = 1 - 0.12 * G.press;
    const r = rb * (1 + 0.42 * zc) * sq;
    const rr = r;
    const half = ((ballSz / dpr) / 2) * (r / (rb * 1.7));
    ctx.drawImage(ballCv, x - half, by - half, half * 2, half * 2);
    // 水玉
    ctx.save();
    ctx.beginPath(); ctx.arc(x, by, rr * 0.985, 0, TAU); ctx.clip();
    ctx.fillStyle = '#ffffff';
    const dr = rr * 0.27;
    for (const p of dots) {
      if (p[2] > 0.12) continue;
      const f = Math.max(0.08, -p[2]);
      ctx.globalAlpha = 0.55 + 0.4 * f;
      ctx.beginPath();
      ctx.ellipse(x + p[0] * rr, by + p[1] * rr, dr * f, dr, Math.atan2(p[1], p[0]), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.drawImage(specCv, x - half, by - half, half * 2, half * 2);
  }

  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    for (const c of C) {
      setLocal(c);
      c.draw(ctx, t);
      if (c.veil > 0.005) {
        ctx.globalAlpha = c.veil;
        ctx.drawImage(SP.veil, -94, -94, 188, 188);
        ctx.globalAlpha = 1;
      }
    }
    setScreen();
    // 雲の影
    ctx.globalAlpha = 0.12;
    for (const c of clouds) ctx.drawImage(SP.cloud, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h);
    ctx.globalAlpha = 1;
    drawHints(t);
    if (G.mode !== 'intro' || t >= G.introStart) drawBall(t);
    for (const r of G.rings) {
      const u = (t - r.t0) / 0.6;
      ctx.globalAlpha = 0.55 * (1 - u);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5 * (1 - u) + 0.5;
      ctx.beginPath(); ctx.arc(r.x, r.y, ballR() * (1.1 + 1.6 * D.easeOut(u)), 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const c of C) { setLocal(c); c.drawOver(ctx, t); }
    setScreen();
    // 綿毛
    const sq = 0.42 * C[0].s;
    for (const s of D.fx.seeds) {
      const w = 48 * sq * s.sz, h = 64 * sq * s.sz;
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.landed) { ctx.globalAlpha = 0.6 * (1 - s.la / 24); ctx.rotate(1.25 + s.rot); ctx.scale(0.75, 0.75); }
      else ctx.rotate(s.rot + Math.sin(t * 2 + s.ph) * 0.25);
      ctx.drawImage(SP.seed, -w / 2, -h * 18 / 64, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    drawButterfly(t);
    // 虹
    const age = t - G.rbT;
    if (age > 0 && age < 16) {
      const rev = D.easeInOut(age / 2.6);
      const alpha = age < 9 ? 1 : 1 - D.smooth((age - 9) / 7);
      ctx.save();
      ctx.beginPath(); ctx.moveTo(RB.cx, RB.cy);
      ctx.arc(RB.cx, RB.cy, RB.Ro * 1.2, RB.a1, D.lerp(RB.a1, RB.a2, rev));
      ctx.closePath(); ctx.clip();
      ctx.globalAlpha = alpha;
      ctx.drawImage(rainbowCv, 0, 0, W, H);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    for (const s of G.sparks) {
      const u = (t - s.t0) / 1.2, sz = C[0].R * 0.2 * s.s * (1 - u * 0.5);
      ctx.globalAlpha = 1 - u;
      ctx.drawImage(SP.star, s.x - sz / 2, s.y + u * 20 - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
    // 指のヒント
    const idle = t - Math.max(G.lastInput, G.readyAt);
    if (G.mode === 'roll' && t >= G.readyAt && idle > HAND_HINT && !G.pressed) {
      const a = C[G.cur];
      const d = D.angDiff(G.theta, targetTheta(G.cur));
      const down = d > -1.3 && d < 0 ? D.smooth((d + 1.3) / 0.3) : 0;
      // 円の中身をかくさないよう、画面の中央がわの芝生に出す
      const va = Math.atan2(H / 2 - a.cy, W / 2 - a.cx);
      const hx = a.cx + Math.cos(va) * a.R * 1.02, hy = a.cy + Math.sin(va) * a.R * 1.02;
      drawHand(hx, hy, down, D.clamp((idle - HAND_HINT) / 1.0, 0, 1) * 0.9);
    }
  }

  // ---------- ループ ----------
  let t0 = -1, last = 0;
  function frame(ms) {
    const now = ms / 1000;
    if (t0 < 0) { t0 = now; last = now; }
    const dt = D.clamp(now - last, 0, 0.05);
    last = now;
    const t = G.t + dt;
    update(dt, t);
    draw(t);
    requestAnimationFrame(frame);
  }
  layout();
  initAmbient();
  requestAnimationFrame(frame);
})();
