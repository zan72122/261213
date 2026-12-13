'use strict';
// ---- 全体の流れ: しずく → 押して遊ぶ → 約45秒で風 → カチッと固まる → メダルが転がって並ぶ → 次へ ----
(() => {
  const fx = document.getElementById('fx'), c = fx.getContext('2d');

  const PALETTES = [
    ['#b8282f', '#d9a43a', '#efe2c4', '#7d1f33'],
    ['#2c4a8c', '#7fb2d9', '#eef0f2', '#2b8a86'],
    ['#e88ea4', '#a98bd6', '#f3e6d6', '#c9566f'],
    ['#3f7a45', '#d6a33c', '#efe6cf', '#9cbc8a'],
    ['#e07a35', '#f0c449', '#c8343a', '#f2a77f'],
    ['#6c4aa8', '#e889b0', '#d6a43a', '#f1ece6'],
  ].map(p => p.map(hexRGB));

  const TL = { drops: [0.4, 3.0, 5.6, 8.2], extra: 21, wind: 45, sweep0: 45.9, sweepDur: 0.8, peel: 50.2, next: 54.2 };
  const DROP_OFS = [[-40, -22], [38, -20], [0, 36], [4, -6]];
  const CENTER = [WAX.x + WAX.w * 0.5, WAX.y + WAX.h * 0.47];

  const cyc = { t: 0, n: 0, pal: PALETTES[0], k: 0, extraDone: false, wind: false, windT: 0, gem: false, sweep: -1, glint: -5, captured: false, extraDrops: 0, crackT: 0, flashT: -9 };
  const drops = [];
  const ripples = [];
  const sparkles = [];
  const pointers = new Map();
  let lastInput = -10, lastInvite = 0;
  let outsideFlip = 0;

  // ---------- 画面サイズ ----------
  function resize() {
    G.W = window.innerWidth; G.H = window.innerHeight;
    G.dpr = Math.min(window.devicePixelRatio || 1, 2);
    G.S = Math.min(G.W / VW, G.H / VH);
    G.ox = (G.W - VW * G.S) / 2; G.oy = (G.H - VH * G.S) / 2;
    G.vx0 = -G.ox / G.S; G.vy0 = -G.oy / G.S; G.vx1 = (G.W - G.ox) / G.S; G.vy1 = (G.H - G.oy) / G.S;
    fx.width = Math.round(G.W * G.dpr); fx.height = Math.round(G.H * G.dpr);
    fx.style.width = G.W + 'px'; fx.style.height = G.H + 'px';
    Scene.drawBG(); Scene.resizeOutside(); Render.resize(); Flowers.buildSprites();
  }

  // ---------- しずく ----------
  function spawnDrop(col, vx, vy, big) {
    drops.push({ col, vx, vy, t: 0, amt: big ? 1.2 : 0.9, R: big ? 12 : 8, landed: false, side: Math.random() < 0.5 ? -1 : 1 });
  }
  const STICK_IN = 0.7, SWELL = 0.75, FALL = 0.36, H = 130;
  function updateDrops(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.t += dt;
      if (!d.landed && d.t >= STICK_IN + SWELL + FALL) {
        d.landed = true;
        const g = toGrid(d.vx, d.vy);
        Wax.deposit(g[0], g[1], d.R, d.amt, d.col);
        ripples.push({ x: g[0], y: g[1], age: 0, amp: 0.1 });
        Snd.plop(d.amt);
      }
      if (d.t > STICK_IN + SWELL + FALL + 0.8) drops.splice(i, 1);
    }
  }
  function drawStick(d) {
    const t = d.t;
    let inK;
    if (t < STICK_IN) inK = easeOut(t / STICK_IN);
    else if (t < STICK_IN + SWELL + FALL) inK = 1;
    else inK = 1 - easeInOut((t - STICK_IN - SWELL - FALL) / 0.7);
    if (inK <= 0.001) return;
    const tipX = d.vx + 6 * d.side, tipY = d.vy - H;
    const ang = d.side > 0 ? -1.0 : -2.14; // 柄の方向（右上 or 左上）
    const ox = Math.cos(ang) * 420 * (1 - inK), oy = Math.sin(ang) * 420 * (1 - inK);
    const x = tipX + ox, y = tipY + oy;
    const col = d.col;
    // 棒
    c.save();
    c.translate(x, y); c.rotate(ang);
    const L = 320, W2 = 16;
    const g = c.createLinearGradient(0, -W2, 0, W2);
    g.addColorStop(0, rgbCss(shade(col, 1.35))); g.addColorStop(0.35, rgbCss(col)); g.addColorStop(1, rgbCss(shade(col, 0.6)));
    c.fillStyle = g;
    c.beginPath(); c.moveTo(10, -W2); c.lineTo(L, -W2); c.lineTo(L, W2); c.lineTo(10, W2);
    c.quadraticCurveTo(-4, W2 + 2, -6, 0); c.quadraticCurveTo(-4, -W2 - 2, 10, -W2); c.fill();
    // とけた先端のつや
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.ellipse(4, -5, 7, 3, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(20, -W2 + 4); c.lineTo(L, -W2 + 4); c.stroke();
    c.restore();
    // 先端にふくらむしずく
    const sw = clamp((t - STICK_IN) / SWELL, 0, 1);
    if (t >= STICK_IN && t < STICK_IN + SWELL) {
      const r = 3 + sw * 8;
      drawBlob(x + Math.cos(ang) * -4, y + Math.sin(ang) * -4 + r * 0.9, r, r * (1 + sw * 0.35), col);
    }
  }
  function drawBlob(x, y, rx, ry, col) {
    const g = c.createRadialGradient(x - rx * 0.35, y - ry * 0.4, rx * 0.1, x, y, ry);
    g.addColorStop(0, rgbCss(shade(col, 1.45))); g.addColorStop(0.5, rgbCss(col)); g.addColorStop(1, rgbCss(shade(col, 0.65)));
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.beginPath(); c.ellipse(x - rx * 0.35, y - ry * 0.4, rx * 0.25, ry * 0.18, -0.5, 0, 7); c.fill();
  }
  function drawFalling(d) {
    const t = d.t - STICK_IN - SWELL;
    if (t < 0 || d.landed) {
      if (d.t >= STICK_IN) { // 落下地点の影の予告
        const u = clamp((d.t - STICK_IN) / (SWELL + FALL), 0, 1);
        c.fillStyle = 'rgba(70,35,10,' + (0.06 + 0.12 * u).toFixed(3) + ')';
        if (!d.landed) { c.beginPath(); c.ellipse(d.vx, d.vy, 8 + (1 - u) * 6, 5 + (1 - u) * 4, 0, 0, 7); c.fill(); }
      }
      return;
    }
    const u = clamp(t / FALL, 0, 1);
    const y = d.vy - H + H * u * u;
    c.fillStyle = 'rgba(70,35,10,' + (0.18 + 0.25 * u).toFixed(3) + ')';
    c.beginPath(); c.ellipse(d.vx, d.vy, 8 + (1 - u) * 5, 5 + (1 - u) * 3, 0, 0, 7); c.fill();
    drawBlob(d.vx + 6 * d.side * (1 - u), y, 10, 13 + u * 3, d.col);
  }

  // ---------- きらめき ----------
  function sparkle(x, y, size, delay) {
    sparkles.push({ x, y, s: size || 14, t: -(delay || 0), life: 0.7 + Math.random() * 0.3 });
  }
  function drawSparkles(dt) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const p = sparkles[i];
      p.t += dt;
      if (p.t < 0) continue;
      if (p.t > p.life) { sparkles.splice(i, 1); continue; }
      const a = Math.sin(p.t / p.life * Math.PI);
      const s = p.s * (0.6 + 0.4 * a);
      c.save(); c.translate(p.x, p.y); c.rotate(p.t * 0.8);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, s * 0.5);
      g.addColorStop(0, 'rgba(255,255,245,' + (0.9 * a).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,250,220,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, s * 0.5, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,250,' + (0.85 * a).toFixed(3) + ')';
      c.beginPath();
      c.moveTo(0, -s); c.quadraticCurveTo(0, 0, s * 0.9, 0); c.quadraticCurveTo(0, 0, 0, s);
      c.quadraticCurveTo(0, 0, -s * 0.9, 0); c.quadraticCurveTo(0, 0, 0, -s); c.fill();
      c.restore();
    }
    c.restore();
  }

  // ---------- 1回分の流れ ----------
  function newCycle() {
    cyc.t = 0; cyc.k = 0; cyc.n++;
    cyc.pal = PALETTES[cyc.n % PALETTES.length];
    cyc.extraDone = false; cyc.wind = false; cyc.windT = 0; cyc.gem = false; cyc.sweep = -1; cyc.glint = -5;
    cyc.captured = false; cyc.extraDrops = 0;
    Wax.st.coolMul = 1;
  }
  function updateCycle(dt) {
    cyc.t += dt;
    const t = cyc.t;
    while (cyc.k < TL.drops.length && t >= TL.drops[cyc.k]) {
      const o = DROP_OFS[cyc.k];
      spawnDrop(cyc.pal[cyc.k], CENTER[0] + o[0] + rand(-8, 8), CENTER[1] + o[1] + rand(-8, 8), true);
      cyc.k++;
    }
    if (!cyc.extraDone && t >= TL.extra) {
      cyc.extraDone = true;
      const st = Wax.stats(); const v = fromGrid(st.cx, st.cy);
      spawnDrop(cyc.pal[Math.floor(Math.random() * 4)], v[0] + rand(-20, 20), v[1] + rand(-20, 20), false);
    }
    if (!cyc.wind && t >= TL.wind) {
      cyc.wind = true; cyc.windT = 0;
      Scene.startWind(); Snd.wind(3.4);
    }
    if (cyc.wind) cyc.windT += dt;
    if (t >= TL.sweep0 && !cyc.gem) {
      const u = (t - TL.sweep0) / TL.sweepDur;
      cyc.sweep = -0.08 + u * 1.2;
      Wax.hardenRows(cyc.sweep * Wax.gh);
      cyc.crackT -= dt;
      if (cyc.crackT <= 0) { Snd.crackle(); cyc.crackT = rand(0.04, 0.09); }
      if (u >= 1) {
        cyc.gem = true; cyc.sweep = 2; cyc.flashT = G.time;
        Wax.hardenRows(Wax.gh);
        Snd.click();
        // 押していた指は「かたい」へ
        for (const p of pointers.values()) if (p.mode === 'press') p.mode = 'hard';
        const spots = Wax.sparkleSpots(14);
        spots.forEach((g, k) => { const v = fromGrid(g[0], g[1]); sparkle(v[0], v[1], rand(14, 26), 0.25 + k * 0.2); });
      }
    }
    if (cyc.gem) {
      const gt = t - TL.sweep0 - TL.sweepDur;
      cyc.glint = -0.4 + gt * 1.6;
    }
    if (!cyc.captured && t >= TL.peel) {
      cyc.captured = true;
      const bx = Wax.tightBox(0.004);
      if (bx) {
        Render.draw({ time: G.time, sweep: 2, gemAll: true, noShadow: true, glint: -5, ripples: [] });
        const cap = Render.capture(bx);
        Medals.add(cap);
      }
      Wax.clear();
      for (const p of pointers.values()) if (p.mode === 'press' || p.mode === 'hard') p.mode = 'none';
    }
    if (t >= TL.next && !Medals.moving) newCycle();
  }
  function canPress() { return !cyc.gem && !cyc.captured && cyc.t < TL.sweep0 + 0.2; }

  // ---------- 入力 ----------
  function onEvent(kind, x, y, v) {
    const g = toGrid(x, y);
    if (kind === 'petal') { Snd.petal(); ripples.push({ x: g[0], y: g[1], age: 0, amp: 0.05 }); }
    else if (kind === 'hard') { Snd.hard(); sparkle(x, y, 22); }
    else if (kind === 'rattle') { Snd.rattle(v); }
    else if (kind === 'settle') { Snd.settle(); sparkle(x, y - 10, 20, 0.15); }
  }

  function down(e) {
    e.preventDefault();
    Snd.unlock();
    lastInput = G.time;
    const v = toVirtual(e.clientX, e.clientY);
    const p = { id: e.pointerId, x: v[0], y: v[1], mode: 'none', t0: G.time, lx: v[0], ly: v[1], speed: 0 };
    pointers.set(e.pointerId, p);
    try { fx.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    // 並んだメダル
    const mi = Medals.hitRow(v[0], v[1]);
    if (mi >= 0) { const m = Medals.poke(mi); Snd.hard(0.9); sparkle(m.x + rand(-15, 15), m.y + rand(-15, 15), 22); return; }
    // ドライフラワー
    const fi = Flowers.hit(v[0], v[1]);
    if (fi >= 0) { p.mode = 'flower'; p.fi = fi; Flowers.grab(fi, e.pointerId, v[0], v[1]); return; }
    // 蝋
    const g = toGrid(v[0], v[1]);
    const inArea = g[0] > 2 && g[1] > 2 && g[0] < Wax.gw - 3 && g[1] < Wax.gh - 3;
    if (inArea && Wax.nearWax(g[0], g[1], 3) > 0.02) {
      if (!canPress() || Wax.softAt(g[0], g[1]) < 0.05) { p.mode = 'hard'; Snd.hard(); sparkle(v[0], v[1], 20); }
      else { p.mode = 'press'; Snd.softPress(); }
      return;
    }
    // 机をタップ → 近くにしずくを足す（少しだけ）
    if (inArea && cyc.t > TL.drops[3] + 1 && cyc.t < TL.wind - 6 && cyc.extraDrops < 4 && drops.length < 2) {
      const st = Wax.stats();
      const c0 = fromGrid(st.cx, st.cy);
      let dx = v[0] - c0[0], dy = v[1] - c0[1];
      const dist = Math.hypot(dx, dy), maxD = (st.radius + 6) * WAX.cell;
      if (dist > maxD) { dx *= maxD / dist; dy *= maxD / dist; }
      cyc.extraDrops++;
      spawnDrop(cyc.pal[(cyc.extraDrops + 1) % 4], c0[0] + dx, c0[1] + dy, false);
      Snd.wood();
      return;
    }
    if (v[1] > DESK_Y) Snd.wood();
  }
  function moveEv(e) {
    const p = pointers.get(e.pointerId); if (!p) return;
    e.preventDefault();
    const v = toVirtual(e.clientX, e.clientY);
    p.x = v[0]; p.y = v[1];
    if (p.mode === 'flower') Flowers.move(p.fi, v[0], v[1]);
  }
  function up(e) {
    const p = pointers.get(e.pointerId); if (!p) return;
    if (p.mode === 'flower') Flowers.release(p.fi, canPress());
    if (p.mode === 'press') { const g = toGrid(p.x, p.y); ripples.push({ x: g[0], y: g[1], age: 0, amp: 0.04 }); }
    pointers.delete(e.pointerId);
    lastInput = G.time;
  }
  fx.addEventListener('pointerdown', down, { passive: false });
  fx.addEventListener('pointermove', moveEv, { passive: false });
  fx.addEventListener('pointerup', up);
  fx.addEventListener('pointercancel', up);
  // iOS で確実に音を出すため
  ['touchstart', 'touchend', 'mousedown', 'keydown'].forEach(n => window.addEventListener(n, () => Snd.unlock(), { passive: true }));
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('contextmenu', e => e.preventDefault());

  function updatePointers(dt) {
    let squish = 0, speed = 0;
    for (const p of pointers.values()) {
      const mv = Math.hypot(p.x - p.lx, p.y - p.ly);
      p.speed = lerp(p.speed, mv / Math.max(dt, 0.001), 0.3);
      if (p.mode === 'press') {
        const g = toGrid(p.x, p.y), lg = toGrid(p.lx, p.ly);
        if (Wax.softAt(g[0], g[1]) < 0.03 && Wax.nearWax(g[0], g[1], 2) > 0.02 && Wax.hAt(g[0], g[1]) > 0.02) {
          // 固まった所に来た
          if (mv > 0) Snd.hard(0.5);
          p.mode = 'hard';
        } else {
          const ht = G.time - p.t0;
          const R = 6 + 7 * smooth(0, 2.5, ht);
          const str = 0.35 + 0.65 * smooth(0, 1.0, ht);
          if (mv > 0.3) Wax.smear(g[0], g[1], g[0] - lg[0], g[1] - lg[1], R + 2);
          const moved = Wax.press(g[0], g[1], R, str, dt);
          squish = Math.max(squish, 0.35 + 0.65 * clamp(moved * 25 + mv * 0.05, 0, 1));
          speed = Math.max(speed, clamp(p.speed / 600, 0, 1));
        }
      }
      p.lx = p.x; p.ly = p.y;
    }
    Snd.squish(squish, speed);
  }

  // ---------- ループ ----------
  let lastT = performance.now(), acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - lastT) / 1000; lastT = now;
    if (dt > 0.1) dt = 0.1; if (dt < 0) dt = 0;
    G.time += dt;

    updateCycle(dt);
    updateDrops(dt);
    updatePointers(dt);
    Flowers.update(dt, onEvent);
    Medals.update(dt, onEvent);
    acc += dt;
    let n = 0;
    while (acc >= 1 / 60 && n < 3) { Wax.step(1 / 60); acc -= 1 / 60; n++; }
    if (n === 3) acc = 0;
    for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].age += dt; if (ripples[i].age > 2.5) ripples.splice(i, 1); }

    // 誘い: しばらく触られていなければ、花がぴょこっと動く
    if (G.time - lastInput > 8 && G.time - lastInvite > 6 && canPress() && cyc.t > 10) { lastInvite = G.time; Flowers.invite(); }
    // 並んだメダルがときどききらっ
    if (Math.random() < dt * 0.35) { const s = Medals.randomSpot(); if (s) sparkle(s[0], s[1], rand(10, 18)); }
    if (cyc.gem && !cyc.captured && Math.random() < dt * 3) {
      const sp = Wax.sparkleSpots(1)[0]; if (sp) { const v = fromGrid(sp[0], sp[1]); sparkle(v[0], v[1], rand(12, 24)); if (Math.random() < 0.3) Snd.twinkle(); }
    }

    const windAmt = cyc.wind ? clamp(Math.sin(clamp(cyc.windT / 3.4, 0, 1) * Math.PI) * 1.3, 0, 1) : 0;
    const cool = cyc.wind ? clamp(cyc.windT / 1.2, 0, 1) * (1 - clamp((cyc.windT - 3.5) / 2.5, 0, 1)) : 0;

    // 窓の外
    outsideFlip ^= 1;
    if (outsideFlip || windAmt > 0) Scene.drawOutside(G.time, windAmt);

    // 蝋
    const flash = cyc.gem && !cyc.captured ? Math.exp(-(G.time - cyc.flashT) * 7) : 0;
    Render.draw({ time: G.time, sweep: cyc.sweep, gemAll: cyc.gem, noShadow: false, glint: cyc.glint, cool, flash, ripples: ripples.slice(-4) });

    // 前景
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, fx.width, fx.height);
    Scene.setVT(c, G.dpr);
    Scene.drawCurtain(c, 170, 112, 1, G.time, windAmt);
    Scene.drawCurtain(c, 918, 112, -1, G.time + 1.7, windAmt);
    Medals.draw(c);
    Flowers.draw(c, false);
    for (const d of drops) drawFalling(d);
    Medals.drawMoving(c);
    Flowers.draw(c, true);
    for (const d of drops) drawStick(d);
    drawSparkles(dt);
    if (cyc.wind && cyc.windT < 4) Scene.drawWind(c, cyc.windT);
    if (cool > 0) {
      c.fillStyle = 'rgba(200,228,255,' + (0.10 * cool).toFixed(3) + ')';
      c.fillRect(G.vx0, G.vy0, G.vx1 - G.vx0, G.vy1 - G.vy0);
    }
    Scene.drawMotes(c, G.time, dt, windAmt);
  }

  // ---------- 開始 ----------
  if (!Render.init()) console.warn('WebGL2 unavailable');
  resize();
  window.addEventListener('resize', () => { clearTimeout(resize._t); resize._t = setTimeout(resize, 150); });
  Medals.load();
  cyc.n = Math.floor(Math.random() * PALETTES.length) - 1;
  newCycle();
  // テスト用: ?t=秒 で時間を進めた状態から始める
  const qs = new URLSearchParams(location.search);
  if (qs.has('t')) {
    const target = parseFloat(qs.get('t'));
    const step = 1 / 60;
    for (let s = 0; s < target; s += step) {
      G.time += step; updateCycle(step); updateDrops(step); Wax.step(step); Medals.update(step, () => {});
    }
  }
  sparkles.length = 0;
  window.__d04 = { cyc, Wax, pointers, sparkle };
  requestAnimationFrame(frame);
})();
