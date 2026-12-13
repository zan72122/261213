'use strict';
// ---- メダル: 固まった蝋がはがれ、転がって机の端に並ぶ。並んだメダルは保存される ----
const Medals = (() => {
  const row = [];      // 並んでいるメダル
  let moving = null;   // 転がっているメダル
  const KEY = 'd04-wax-medals-v1';
  const MAX = 30;

  function makeShadow(img) {
    const pad = 16;
    const s = document.createElement('canvas');
    s.width = img.width + pad * 2; s.height = img.height + pad * 2;
    const x = s.getContext('2d');
    x.shadowColor = 'rgba(50,25,5,0.7)'; x.shadowBlur = 9; x.shadowOffsetX = s.width * 2;
    x.drawImage(img, pad - s.width * 2, pad);
    return { c: s, pad };
  }
  function makeMedal(img, vw, vh) {
    const m = { img, vw, vh, shadow: makeShadow(img), ang: 0, wob: 0, poke: 0, x: 0, y: 0, z: 0, sc: 1 };
    m.rowScale = ROW.size / Math.max(vw, vh);
    return m;
  }

  function slot(k, n) {
    const left = Math.max(G.vx0 + 12, -60) + ROW.size * 0.6;
    const right = Math.min(G.vx1 - 12, VW + 60) - ROW.size * 0.6;
    const gap = n > 1 ? Math.min(ROW.gap, (right - left) / (n - 1)) : ROW.gap;
    return [left + k * gap, Math.min(ROW.y, G.vy1 - ROW.size * 0.55)];
  }

  // cap: Render.capture の結果
  function add(cap) {
    const m = makeMedal(cap.canvas, cap.vw, cap.vh);
    m.x = cap.vx + cap.vw / 2; m.y = cap.vy + cap.vh / 2;
    m.sx = m.x; m.sy = m.y; m.t = 0; m.state = 'peel'; m.lastB = -1;
    moving = m;
    Snd.peel();
  }

  function update(dt, onEvent) {
    for (const m of row) {
      if (m.poke > 0) m.poke = Math.max(0, m.poke - dt * 1.6);
      if (m.wob > 0) m.wob = Math.max(0, m.wob - dt * 1.2);
      const target = slot(row.indexOf(m), row.length);
      m.x += (target[0] - m.x) * Math.min(1, dt * 5);
      m.y += (target[1] - m.y) * Math.min(1, dt * 5);
    }
    const m = moving; if (!m) return;
    m.t += dt;
    if (m.state === 'peel') {
      const u = clamp(m.t / 0.45, 0, 1);
      m.z = Math.sin(u * Math.PI * 0.5) * 14; m.sc = 1 + u * 0.04;
      if (m.t >= 0.45) { m.state = 'roll'; m.t = 0; const tg = slot(row.length, row.length + 1); m.tx = tg[0]; m.ty = tg[1]; m.sx = m.x; m.sy = m.y; m.sz = m.z; m.angS = 0; }
    } else if (m.state === 'roll') {
      const D = 2.4;
      const s = clamp(m.t / D, 0, 1);
      const u = 1 - Math.pow(1 - s, 2.2);
      const cx = (m.sx + m.tx) / 2 + 40, cy = Math.max(m.sy, m.ty) + 10;
      const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      m.x = a * m.sx + b * cx + c * m.tx; m.y = a * m.sy + b * cy + c * m.ty;
      m.sc = lerp(1.04, m.rowScale, easeInOut(s * 1.8));
      const dist = Math.hypot(m.tx - m.sx, m.ty - m.sy);
      m.ang = -u * dist / (Math.max(m.vw, m.vh) * 0.5 * Math.max(m.sc, 0.4)) * 0.55;
      // ぴょんぴょん跳ねながら
      const nb = 5;
      const ph = u * nb;
      const bi = Math.floor(ph);
      m.z = Math.abs(Math.sin(ph * Math.PI)) * 26 * Math.pow(1 - u, 1.2) + (bi === 0 ? m.sz * (1 - ph) : 0);
      if (bi !== m.lastB && bi > 0 && bi < nb) { m.lastB = bi; onEvent('rattle', m.x, m.y, 1 - u * 0.6); setTimeout(() => Snd.rattle(0.6 - u * 0.3), 70); }
      if (s >= 1) { m.state = 'settle'; m.t = 0; m.z = 0; m.baseAng = m.ang; onEvent('settle', m.x, m.y); }
    } else if (m.state === 'settle') {
      m.ang = m.baseAng + Math.sin(m.t * 26) * 0.16 * Math.exp(-m.t * 5);
      m.z = Math.abs(Math.sin(m.t * 26)) * 2.5 * Math.exp(-m.t * 6);
      if (m.t > 0.9) {
        m.ang = m.baseAng; m.z = 0; m.sc = m.rowScale;
        m.order = 1e9 + Date.now(); row.push(m); moving = null;
        if (row.length > MAX) row.shift();
        save();
      }
    }
  }

  function drawOne(c, m, sc) {
    const w = m.vw * sc, h = m.vh * sc;
    const z = m.z || 0;
    const wig = m.poke > 0 ? Math.sin(m.poke * 30) * 0.2 * m.poke : 0;
    const pop = m.poke > 0 ? Math.sin(m.poke * Math.PI) * 0.08 : 0;
    // 影
    const sp = m.shadow.pad * (w / m.img.width);
    c.save();
    c.globalAlpha = clamp(0.75 - z * 0.012, 0.3, 0.75);
    c.translate(m.x + 3 + z * 0.35, m.y + 5 + z * 0.75); c.rotate(m.ang + wig);
    const ss = 1 + z * 0.006;
    c.drawImage(m.shadow.c, -w / 2 * ss - sp, -h / 2 * ss - sp, w * ss + sp * 2, h * ss + sp * 2);
    c.restore();
    c.save();
    c.translate(m.x, m.y - z * 0.4); c.rotate(m.ang + wig);
    const k = 1 + z * 0.004 + pop;
    c.drawImage(m.img, -w / 2 * k, -h / 2 * k, w * k, h * k);
    c.restore();
  }
  function draw(c) {
    for (const m of row) drawOne(c, m, m.rowScale);
  }
  function drawMoving(c) { if (moving) drawOne(c, moving, moving.sc); }

  function hitRow(vx, vy) {
    for (let i = row.length - 1; i >= 0; i--) {
      const m = row[i];
      if (Math.hypot(vx - m.x, vy - m.y) < ROW.size * 0.55) return i;
    }
    return -1;
  }
  function poke(i) { const m = row[i]; if (m) { m.poke = 1; } return m; }
  function randomSpot() {
    if (!row.length) return null;
    const m = row[Math.floor(Math.random() * row.length)];
    const a = rand(0, 6.28), rr = rand(0, ROW.size * 0.3);
    return [m.x + Math.cos(a) * rr, m.y + Math.sin(a) * rr];
  }

  function save() {
    try {
      const data = row.slice(-MAX).map(m => {
        const s = 150 / Math.max(m.img.width, m.img.height);
        const k = Math.min(1, s);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(m.img.width * k)); c.height = Math.max(1, Math.round(m.img.height * k));
        c.getContext('2d').drawImage(m.img, 0, 0, c.width, c.height);
        return { d: c.toDataURL('image/png'), w: m.vw, h: m.vh };
      });
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) { /* 保存できなくても遊べる */ }
  }
  function load() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
    if (!Array.isArray(data)) return;
    data.forEach((o, k) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        const m = makeMedal(c, o.w, o.h);
        m.order = k;
        const p = slot(row.length, row.length + 1); m.x = p[0]; m.y = p[1];
        row.push(m); row.sort((a, b) => (a.order || 0) - (b.order || 0));
      };
      img.src = o.d;
    });
  }

  return { add, update, draw, drawMoving, hitRow, poke, randomSpot, load, get moving() { return moving; }, row };
})();
