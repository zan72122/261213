'use strict';
// ---- ドライフラワー: 小皿の上にある。ドラッグで蝋に押し当てる／タップで自動で押す ----
const Flowers = (() => {
  // 形はすべて「半径 1」の座標で描く。mode='color' は見た目、'height' は型の深さ（白いほど深い）
  function rosePath(c) {
    c.beginPath(); c.moveTo(0, 0.95);
    c.bezierCurveTo(-0.55, 0.75, -1.0, 0.1, -0.86, -0.45);
    c.bezierCurveTo(-0.72, -0.86, -0.3, -0.98, -0.06, -0.8);
    c.quadraticCurveTo(0, -0.74, 0.06, -0.8);
    c.bezierCurveTo(0.3, -0.98, 0.72, -0.86, 0.86, -0.45);
    c.bezierCurveTo(1.0, 0.1, 0.55, 0.75, 0, 0.95);
    c.closePath();
  }
  function rose(c, mode) {
    rosePath(c);
    if (mode === 'color') {
      const g = c.createRadialGradient(0, 0.1, 0.1, 0, 0, 1.0);
      g.addColorStop(0, '#c2566b'); g.addColorStop(0.7, '#d27f8f'); g.addColorStop(1, '#a24a5c');
      c.fillStyle = g; c.fill();
      const g2 = c.createLinearGradient(0, 0.95, 0, 0.3);
      g2.addColorStop(0, 'rgba(140,60,40,0.7)'); g2.addColorStop(1, 'rgba(140,60,40,0)');
      c.fillStyle = g2; rosePath(c); c.fill();
      c.strokeStyle = 'rgba(110,30,50,0.55)'; c.lineWidth = 0.05; rosePath(c); c.stroke();
      c.strokeStyle = 'rgba(255,215,225,0.35)'; c.lineWidth = 0.022;
    } else {
      c.fillStyle = 'rgb(140,140,140)'; c.fill();
      c.strokeStyle = 'rgb(105,105,105)'; c.lineWidth = 0.08; c.stroke();
      c.strokeStyle = 'rgb(215,215,215)'; c.lineWidth = 0.06;
    }
    for (let k = -3; k <= 3; k++) {
      c.beginPath(); c.moveTo(0, 0.88);
      c.quadraticCurveTo(k * 0.12, 0.1, k * 0.22, -0.74 + Math.abs(k) * 0.05);
      c.stroke();
    }
  }
  function daisy(c, mode) {
    const n = 16;
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2 + (k % 2) * 0.05;
      c.save(); c.rotate(a);
      c.beginPath(); c.ellipse(0.56, 0, 0.42, 0.11, 0, 0, 7);
      if (mode === 'color') {
        const g = c.createLinearGradient(0.15, 0, 0.98, 0);
        g.addColorStop(0, '#efe3c3'); g.addColorStop(0.7, '#f7f0de'); g.addColorStop(1, '#d9c39a');
        c.fillStyle = g; c.fill();
        c.strokeStyle = 'rgba(160,135,95,0.45)'; c.lineWidth = 0.025; c.stroke();
        c.strokeStyle = 'rgba(190,170,130,0.4)';
      } else {
        c.fillStyle = 'rgb(125,125,125)'; c.fill();
        c.strokeStyle = 'rgb(175,175,175)';
      }
      c.lineWidth = 0.03; c.beginPath(); c.moveTo(0.2, 0); c.lineTo(0.92, 0); c.stroke();
      c.restore();
    }
    c.beginPath(); c.arc(0, 0, 0.27, 0, 7);
    if (mode === 'color') {
      const g = c.createRadialGradient(-0.07, -0.07, 0.02, 0, 0, 0.27);
      g.addColorStop(0, '#e9b746'); g.addColorStop(1, '#a8701c');
      c.fillStyle = g; c.fill();
      c.fillStyle = 'rgba(110,65,15,0.5)';
    } else { c.fillStyle = 'rgb(225,225,225)'; c.fill(); c.fillStyle = 'rgb(255,255,255)'; }
    for (let k = 0; k < 22; k++) {
      const a = k * 2.4, rr = 0.05 * Math.sqrt(k);
      c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, 0.028, 0, 7); c.fill();
    }
  }
  function hydPetal(c) {
    c.beginPath(); c.moveTo(0, -0.05);
    c.bezierCurveTo(-0.62, -0.2, -0.66, -0.88, 0, -0.95);
    c.bezierCurveTo(0.66, -0.88, 0.62, -0.2, 0, -0.05);
    c.closePath();
  }
  function hydrangea(c, mode) {
    for (let k = 0; k < 4; k++) {
      c.save(); c.rotate(k * Math.PI / 2 + Math.PI / 4);
      hydPetal(c);
      if (mode === 'color') {
        const g = c.createLinearGradient(0, 0, 0, -0.95);
        g.addColorStop(0, '#8ea3d8'); g.addColorStop(0.6, '#a9bce6'); g.addColorStop(1, '#c9d4f0');
        c.fillStyle = g; c.fill();
        c.strokeStyle = 'rgba(90,100,160,0.4)'; c.lineWidth = 0.035; c.stroke();
        c.strokeStyle = 'rgba(240,245,255,0.5)';
      } else {
        c.fillStyle = 'rgb(135,135,135)'; c.fill();
        c.strokeStyle = 'rgb(100,100,100)'; c.lineWidth = 0.06; c.stroke();
        c.strokeStyle = 'rgb(200,200,200)';
      }
      c.lineWidth = 0.035;
      c.beginPath(); c.moveTo(0, -0.1); c.lineTo(0, -0.8); c.stroke();
      c.beginPath(); c.moveTo(0, -0.35); c.lineTo(-0.25, -0.65); c.moveTo(0, -0.35); c.lineTo(0.25, -0.65); c.stroke();
      c.restore();
    }
    c.beginPath(); c.arc(0, 0, 0.1, 0, 7);
    c.fillStyle = mode === 'color' ? '#e9dfa8' : 'rgb(235,235,235)'; c.fill();
  }
  function lavender(c, mode) {
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(0.05, 1.0); c.quadraticCurveTo(0.12, 0.1, 0, -0.98);
    c.strokeStyle = mode === 'color' ? '#7d8c58' : 'rgb(150,150,150)';
    c.lineWidth = mode === 'color' ? 0.06 : 0.09; c.stroke();
    for (let k = 0; k < 15; k++) {
      const y = -0.95 + k * 0.085, x = 0.02 + (0.12 * (0.95 - (y + 1))) * 0.1;
      const side = (k % 2 ? 1 : -1);
      c.save(); c.translate(x + side * 0.075, y); c.rotate(side * 0.35);
      c.beginPath(); c.ellipse(0, 0, 0.075, 0.115, 0, 0, 7);
      if (mode === 'color') {
        c.fillStyle = k % 3 === 0 ? '#9c84d0' : (k % 3 === 1 ? '#8569bd' : '#ad97dc'); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(-0.02, -0.03, 0.03, 0.05, 0, 0, 7); c.fill();
      } else { c.fillStyle = 'rgb(230,230,230)'; c.fill(); }
      c.restore();
    }
  }
  function leafletPath(c) {
    c.beginPath(); c.moveTo(0, -0.04);
    c.bezierCurveTo(-0.25, -0.15, -0.62, -0.5, -0.42, -0.8);
    c.bezierCurveTo(-0.26, -0.98, -0.05, -0.9, 0, -0.74);
    c.bezierCurveTo(0.05, -0.9, 0.26, -0.98, 0.42, -0.8);
    c.bezierCurveTo(0.62, -0.5, 0.25, -0.15, 0, -0.04);
    c.closePath();
  }
  function clover(c, mode) {
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.25, 0.5, 0.15, 0.98);
    c.strokeStyle = mode === 'color' ? '#6c8f45' : 'rgb(160,160,160)'; c.lineWidth = 0.07; c.stroke();
    for (let k = 0; k < 4; k++) {
      c.save(); c.rotate(k * Math.PI / 2);
      leafletPath(c);
      if (mode === 'color') {
        const g = c.createLinearGradient(0, 0, 0, -0.9);
        g.addColorStop(0, '#4d8a3a'); g.addColorStop(1, '#6da552');
        c.fillStyle = g; c.fill();
        c.strokeStyle = 'rgba(40,80,30,0.5)'; c.lineWidth = 0.03; c.stroke();
        // 白い模様
        c.strokeStyle = 'rgba(210,235,190,0.55)'; c.lineWidth = 0.06;
        c.beginPath(); c.moveTo(-0.3, -0.62); c.quadraticCurveTo(0, -0.3, 0.3, -0.62); c.stroke();
        c.strokeStyle = 'rgba(200,230,170,0.5)';
      } else {
        c.fillStyle = 'rgb(130,130,130)'; c.fill();
        c.strokeStyle = 'rgb(195,195,195)';
      }
      c.lineWidth = 0.035;
      c.beginPath(); c.moveTo(0, -0.05); c.lineTo(0, -0.72); c.stroke();
      c.restore();
    }
  }

  const TYPES = [
    { name: 'rose', fn: rose, R: 44 },
    { name: 'daisy', fn: daisy, R: 46 },
    { name: 'hyd', fn: hydrangea, R: 40 },
    { name: 'lav', fn: lavender, R: 54 },
    { name: 'clover', fn: clover, R: 42 },
  ];
  const HOMES = [
    [-52, -36, -0.4, 0], [50, -38, 0.3, 1], [-50, 38, 0.5, 2], [0, 4, 0.75, 3], [52, 40, -0.2, 4],
  ];
  const items = HOMES.map(h => ({
    type: TYPES[h[3]], hx: DISH.x + h[0], hy: DISH.y + h[1], hang: h[2],
    x: DISH.x + h[0], y: DISH.y + h[1], ang: h[2], lift: 0, state: 'home', t: 0,
    sx: 0, sy: 0, tx: 0, ty: 0, pid: null, downT: 0, moved: 0, wig: 0, stamp: null, hard: false,
  }));

  // 見た目スプライト
  function buildSprites() {
    const k = G.S * G.dpr * 1.25;
    for (const ty of TYPES) {
      const R = ty.R, size = Math.ceil(R * 2.4 * k);
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d');
      x.translate(size / 2, size / 2); x.scale(R * k, R * k);
      ty.fn(x, 'color');
      ty.sprite = c;
      // 影
      const s = document.createElement('canvas'); s.width = s.height = size;
      const sx = s.getContext('2d');
      sx.shadowColor = 'rgba(60,30,10,0.55)'; sx.shadowBlur = 6 * k; sx.shadowOffsetX = size * 2;
      sx.translate(size / 2 - size * 2, size / 2); sx.scale(R * k, R * k);
      ty.fn(sx, 'height');
      ty.shadow = s;
    }
  }

  // 型（グリッド上の深さ）を作る
  function makeStamp(ty, ang, scale) {
    const R = ty.R * scale / WAX.cell;
    const sw = Math.ceil(R * 2.5) + 4, sh = sw;
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, sw, sh);
    x.translate(sw / 2, sh / 2); x.rotate(ang); x.scale(R, R);
    ty.fn(x, 'height');
    const d = x.getImageData(0, 0, sw, sh).data;
    const v = new Float32Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) v[i] = d[i * 4] / 255;
    const b1 = blur(v, sw, sh, 1);
    const b2 = blur(blur(v, sw, sh, 2), sw, sh, 2);
    const rim = new Float32Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) rim[i] = b1[i] < 0.05 ? Math.max(0, b2[i] * 2.2) : 0;
    return { sv: b1, rim, sw, sh };
  }
  function blur(a, w, h, r) {
    const o = new Float32Array(w * h), t = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++; } }
      t[y * w + x] = s / n;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += t[yy * w + x]; n++; } }
      o[y * w + x] = s / n;
    }
    return o;
  }

  function hit(vx, vy) {
    let best = -1, bd = 1e9;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state !== 'home') continue;
      const d = Math.hypot(vx - it.x, vy - it.y);
      if (d < it.type.R * 0.95 && d < bd) { bd = d; best = i; }
    }
    if (best < 0) { // 小皿のどこかを触ったら一番近い花
      const inDish = ((vx - DISH.x) / DISH.rx) ** 2 + ((vy - DISH.y) / DISH.ry) ** 2 < 1.1;
      if (inDish) {
        for (let i = 0; i < items.length; i++) {
          const it = items[i]; if (it.state !== 'home') continue;
          const d = Math.hypot(vx - it.x, vy - it.y);
          if (d < bd) { bd = d; best = i; }
        }
      }
    }
    return best;
  }
  function grab(i, pid, vx, vy) {
    const it = items[i];
    it.state = 'drag'; it.pid = pid; it.downT = G.time; it.moved = 0;
    it.offx = it.x - vx; it.offy = it.y - vy; it.t = 0;
    it.px = vx; it.py = vy;
    Snd.rustle();
  }
  function move(i, vx, vy) {
    const it = items[i]; if (it.state !== 'drag') return;
    it.moved += Math.hypot(vx - it.px, vy - it.py);
    it.px = vx; it.py = vy;
    // 指で隠れないよう、少し上に持ち上げる
    const k = clamp(it.moved / 40, 0, 1);
    it.tx = vx + it.offx * (1 - k); it.ty = vy + it.offy * (1 - k) - 34 * k;
  }
  function release(i, canPress) {
    const it = items[i]; if (it.state !== 'drag') return;
    it.pid = null;
    const quick = it.moved < 14 && G.time - it.downT < 0.45;
    if (quick) { autoPress(i, canPress); return; }
    const g = toGrid(it.x, it.y);
    if (Wax.nearWax(g[0], g[1], 4) > 0.02) startPress(it);
    else flyHome(it);
  }
  function autoPress(i, canPress) {
    const it = items[i];
    const spot = canPress ? Wax.findSoftSpot() : null;
    if (!spot) {
      // 押せる蝋がない：その場で小さくはねる
      it.state = 'home'; it.wig = 1; it.x = it.hx; it.y = it.hy;
      if (!canPress && !Wax.empty()) {
        const st = Wax.stats(); const v = fromGrid(st.cx, st.cy);
        it.state = 'fly'; it.t = 0; it.sx = it.x; it.sy = it.y; it.tx = v[0] + rand(-30, 30); it.ty = v[1] + rand(-30, 30);
      }
      return;
    }
    const v = fromGrid(spot[0], spot[1]);
    it.state = 'fly'; it.t = 0; it.sx = it.x; it.sy = it.y; it.tx = v[0]; it.ty = v[1];
    it.ang = it.hang + rand(-0.8, 0.8);
  }
  function startPress(it) {
    it.state = 'press'; it.t = 0; it.stamp = null;
    const g = toGrid(it.x, it.y);
    it.hard = Wax.softAt(g[0], g[1]) < 0.05;
  }
  function flyHome(it) {
    it.state = 'return'; it.t = 0; it.sx = it.x; it.sy = it.y;
  }

  // onEvent(kind, x, y) で main へ知らせる（音・波紋・きらめき）
  function update(dt, onEvent) {
    for (const it of items) {
      it.t += dt;
      if (it.wig > 0) it.wig = Math.max(0, it.wig - dt * 1.4);
      if (it.state === 'home') {
        it.x += (it.hx - it.x) * Math.min(1, dt * 8); it.y += (it.hy - it.y) * Math.min(1, dt * 8);
        it.ang += (it.hang - it.ang) * Math.min(1, dt * 6);
        it.lift = Math.max(0, it.lift - dt * 4);
      } else if (it.state === 'drag') {
        it.x += (it.tx - it.x) * Math.min(1, dt * 18); it.y += (it.ty - it.y) * Math.min(1, dt * 18);
        it.lift = Math.min(1, it.lift + dt * 6);
      } else if (it.state === 'fly') {
        const u = easeInOut(it.t / 0.7);
        it.x = lerp(it.sx, it.tx, u); it.y = lerp(it.sy, it.ty, u) - Math.sin(u * Math.PI) * 60;
        it.lift = Math.min(1, it.lift + dt * 5);
        if (it.t >= 0.7) startPress(it);
      } else if (it.state === 'press') {
        const t = it.t;
        it.lift = 1 - easeOut(t / 0.22);
        if (t >= 0.2) {
          const g = toGrid(it.x, it.y);
          if (it.hard) {
            if (!it.stamp) { it.stamp = 1; onEvent('hard', it.x, it.y); it.t = 0.55; }
          } else {
            if (!it.stamp) {
              it.stamp = makeStamp(it.type, it.ang, 1);
              onEvent('petal', it.x, it.y);
            }
            const amt = clamp((t - 0.2) / 0.25, 0, 1);
            Wax.stamp(g[0], g[1], it.stamp.sv, it.stamp.rim, it.stamp.sw, it.stamp.sh, amt);
          }
        }
        if (it.t >= 0.75) { it.state = 'lift'; it.t = 0; }
      } else if (it.state === 'lift') {
        it.lift = easeOut(it.t / 0.25);
        if (it.t >= 0.3) flyHome(it);
      } else if (it.state === 'return') {
        const u = easeInOut(it.t / 0.75);
        it.x = lerp(it.sx, it.hx, u); it.y = lerp(it.sy, it.hy, u) - Math.sin(u * Math.PI) * 50;
        it.ang += (it.hang - it.ang) * Math.min(1, dt * 4);
        it.lift = 1 - u;
        if (it.t >= 0.75) { it.state = 'home'; it.lift = 0; }
      }
    }
  }
  function drawOne(c, it) {
    const ty = it.type, R = ty.R;
    const sc = 1 + it.lift * 0.16;
    const wig = it.wig > 0 ? Math.sin(it.wig * 22) * 0.18 * it.wig : 0;
    const bob = it.wig > 0 ? -Math.abs(Math.sin(it.wig * 11)) * 10 * it.wig : 0;
    const so = 3 + it.lift * 16;
    c.save();
    c.globalAlpha = 0.55 - it.lift * 0.2;
    c.translate(it.x + so * 0.6, it.y + so + bob * -0.3); c.rotate(it.ang + wig); c.scale(sc, sc);
    c.drawImage(ty.shadow, -R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
    c.restore();
    c.save();
    c.translate(it.x, it.y + bob); c.rotate(it.ang + wig); c.scale(sc, sc);
    c.drawImage(ty.sprite, -R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
    c.restore();
  }
  function draw(c, active) {
    for (const it of items) {
      const isHome = it.state === 'home';
      if (isHome !== !active) continue;
      drawOne(c, it);
    }
  }
  function invite() {
    const homes = items.filter(it => it.state === 'home');
    if (homes.length) homes[Math.floor(Math.random() * homes.length)].wig = 1;
  }
  function busy() { return items.some(it => it.state !== 'home'); }
  function cancelAll() {
    for (const it of items) if (it.state === 'drag') { it.pid = null; flyHome(it); }
  }

  return { buildSprites, hit, grab, move, release, update, draw, invite, busy, items, cancelAll };
})();
