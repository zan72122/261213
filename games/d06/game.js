/* ふきガラスの こうぼう  (games/d06)
 * 吹き竿をドラッグでくるくる回す → ガラスが重力で垂れたり丸まったりする
 * タップ → ふーっと息が入って少しずつ膨らむ
 * 時間がたつと冷えて、赤く光る色 → すきとおった色へ。完成した器は窓辺の棚に並んで残る。
 */
'use strict';
(() => {
  const W0 = 1194, H0 = 834;
  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d', { alpha: false });
  const QS = new URLSearchParams(location.search);
  const SPEED = Math.min(20, Math.max(0.1, parseFloat(QS.get('speed')) || 1));
  const FIX_DPR = QS.has('fixdpr') || QS.has('speed');
  let dprCap = 2;   // 重いときは自動で解像度を下げる

  // ---------------------------------------------------------------- utils
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOut = t => 1 - (1 - t) * (1 - t);
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgba = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + clamp(a).toFixed(3) + ')';
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  function mulberry(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function rrect(c, x, y, w, h, r) {
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath();
  }

  // ---------------------------------------------------------------- layout (virtual 1194 x 834)
  const FLOOR_Y = 700;
  const FUR = { x0: 24, x1: 285, y0: 292, y1: 748, mx: 165, my: 548, rx: 78, ry: 92 };
  const POOL_Y = FUR.my + 52;
  const WIN = { x0: 724, x1: 1172, y0: 26, y1: 486 };
  const TIERS = [170, 318, 466];       // 棚板の上面（器の底が乗る高さ） 上段・中段・下段
  const COLS = 6, NSLOT = 18;
  const P_WORK = { x: 690, y: 560 };
  const P_FURN = { x: 182, y: 560 };
  const STANDS = [840, 1088];
  const PIPE_R = 6.5, PIPE_LEN = 1000;
  const R0 = 72, RMAX = 132;
  const THMAX = 1.2;
  const NECK_R = 13;
  const LIGHT = { x: 0.45, y: -0.89 };

  const TINTS = [
    [62, 140, 255],   // あお
    [40, 190, 120],   // みどり
    [255, 105, 160],  // ピンク
    [150, 100, 255],  // むらさき
    [20, 190, 205],   // みずいろ
    [170, 205, 235],  // とうめい（すこし青み）
  ];
  const PENTA = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];

  function slotPos(slot) {
    const tier = 2 - Math.floor(slot / COLS);
    const col = slot % COLS;
    return { x: WIN.x0 + (col + 0.5) * (WIN.x1 - WIN.x0) / COLS, y: TIERS[tier], tier, col };
  }

  // ---------------------------------------------------------------- persistence
  const LS_KEY = 'd06_glass_shelf_v1';
  function defaultStore() {
    return {
      items: [
        { R: 96, S: 1.6, asym: 0.55, tint: 0, slot: 1, id: 1 },
        { R: 112, S: 1.0, asym: 0.0, tint: 1, slot: 9, id: 2 },
        { R: 90, S: 1.3, asym: 0.3, tint: 4, slot: 16, id: 3 },
      ],
      nextId: 4, tintIdx: 2,
    };
  }
  function loadStore() {
    try {
      const s = JSON.parse(localStorage.getItem(LS_KEY));
      if (s && Array.isArray(s.items)) return s;
    } catch (e) { /* ignore */ }
    return defaultStore();
  }
  const store = loadStore();
  function saveStore() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        items: store.items.map(it => ({ R: it.R, S: it.S, asym: it.asym, tint: it.tint, slot: it.slot, id: it.id })),
        nextId: store.nextId, tintIdx: store.tintIdx,
      }));
    } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------- viewport
  let cssW = 0, cssH = 0, dpr = 1, sc = 1, offX = 0, offY = 0, F = 1;
  let VL = 0, VT = 0, VR = W0, VB = H0;
  function baseTransform(c) { c.setTransform(F, 0, 0, F, offX * dpr, offY * dpr); }

  // ---------------------------------------------------------------- color ramps
  const HEAT_KEYS = [
    [0.0, [58, 20, 14]], [0.1, [95, 25, 15]], [0.25, [160, 38, 18]], [0.4, [215, 65, 20]],
    [0.55, [245, 110, 30]], [0.7, [255, 165, 55]], [0.85, [255, 214, 120]], [1.0, [255, 248, 210]],
  ];
  function heatRGB(h) {
    h = clamp(h);
    for (let i = 1; i < HEAT_KEYS.length; i++) {
      if (h <= HEAT_KEYS[i][0]) {
        const a = HEAT_KEYS[i - 1], b = HEAT_KEYS[i];
        return mix(a[1], b[1], (h - a[0]) / (b[0] - a[0]));
      }
    }
    return HEAT_KEYS[HEAT_KEYS.length - 1][1];
  }

  // ---------------------------------------------------------------- sprites
  function makeGlow(r, g, b) {
    const s = 128, c = makeCanvas(s * 2, s * 2), x = c.getContext('2d');
    const gr = x.createRadialGradient(s, s, 0, s, s, s);
    gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
    gr.addColorStop(0.22, `rgba(${r},${g},${b},0.6)`);
    gr.addColorStop(0.55, `rgba(${r},${g},${b},0.18)`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, s * 2, s * 2);
    return c;
  }
  function makeStar() {
    const s = 96, c = makeCanvas(s, s), x = c.getContext('2d');
    x.translate(s / 2, s / 2);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, s * 0.2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, s * 0.2, 0, TAU); x.fill();
    for (let k = 0; k < 4; k++) {
      x.save(); x.rotate(k * Math.PI / 2);
      const lg = x.createLinearGradient(0, 0, s / 2, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0.95)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = lg; x.beginPath(); x.moveTo(0, -2.6); x.lineTo(s / 2, 0); x.lineTo(0, 2.6); x.closePath(); x.fill();
      x.restore();
    }
    return c;
  }
  function makeCloud(seed) {
    const w = 440, h = 170, c = makeCanvas(w, h), x = c.getContext('2d');
    const rnd = mulberry(seed);
    for (let i = 0; i < 14; i++) {
      const cx = 70 + rnd() * 300, cy = 95 + (rnd() - 0.5) * 40 - Math.sin((cx - 70) / 300 * Math.PI) * 30;
      const r = 34 + rnd() * 40;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.6, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    }
    return c;
  }
  const glowOrange = makeGlow(255, 130, 40);
  const glowWarm = makeGlow(255, 200, 120);
  const glowSun = makeGlow(255, 250, 230);
  const starSp = makeStar();
  const cloudSp = [makeCloud(3), makeCloud(11)];

  // ---------------------------------------------------------------- slices (形の断面列)
  function newSl(n) {
    return {
      n, cx: new Float32Array(n), cy: new Float32Array(n), nx: new Float32Array(n), ny: new Float32Array(n),
      r: new Float32Array(n), ri: new Float32Array(n), maxR: 0, bi: 0,
    };
  }
  function copySl(s) {
    const d = newSl(s.n);
    d.cx.set(s.cx); d.cy.set(s.cy); d.nx.set(s.nx); d.ny.set(s.ny); d.r.set(s.r); d.ri.set(s.ri);
    d.maxR = s.maxR; d.bi = s.bi; return d;
  }
  function pathOutline(c, sl, R, begin = true) {
    const n = sl.n;
    if (begin) c.beginPath();
    c.moveTo(sl.cx[0] + sl.nx[0] * R[0], sl.cy[0] + sl.ny[0] * R[0]);
    for (let i = 1; i < n; i++) c.lineTo(sl.cx[i] + sl.nx[i] * R[i], sl.cy[i] + sl.ny[i] * R[i]);
    for (let i = n - 1; i >= 0; i--) c.lineTo(sl.cx[i] - sl.nx[i] * R[i], sl.cy[i] - sl.ny[i] * R[i]);
    c.closePath();
  }
  function pathCavity(c, sl, begin = true) {
    let i0 = -1, i1 = -1;
    for (let i = 0; i < sl.n; i++) if (sl.ri[i] > 0.6) { if (i0 < 0) i0 = i; i1 = i; }
    if (i0 < 0 || i1 - i0 < 2) return false;
    if (begin) c.beginPath();
    const R = sl.ri;
    c.moveTo(sl.cx[i0] + sl.nx[i0] * R[i0], sl.cy[i0] + sl.ny[i0] * R[i0]);
    for (let i = i0 + 1; i <= i1; i++) c.lineTo(sl.cx[i] + sl.nx[i] * R[i], sl.cy[i] + sl.ny[i] * R[i]);
    for (let i = i1; i >= i0; i--) c.lineTo(sl.cx[i] - sl.nx[i] * R[i], sl.cy[i] - sl.ny[i] * R[i]);
    c.closePath();
    return true;
  }

  function radiusAt(t, Rr, gam) {
    const tp = Math.pow(clamp(t), 1 + (gam - 1) * 0.4);
    const s = Math.sin(Math.PI * tp);
    if (s <= 0) return 0;
    const p = lerp(0.56, 0.5, smooth(0, 0.5, tp));
    return Rr * Math.pow(s, p) * (1 + (gam - 1) * 0.9 * (t - 0.42));
  }
  const cavityFrac = R => lerp(0.3, 0.86, Math.pow(clamp((R - R0) / (RMAX - R0)), 0.8));

  // 竿についた（作業中の）形。重力で曲がる中心線 + 回転体の半径
  function computeWorkSlices(sl, g, px, py) {
    const n = sl.n;
    const R = Math.max(1, g.R) * (1 + 0.07 * g.wob);
    const S = g.S;
    const A = Math.max(2, 2 * R * Math.pow(S, 2 / 3) * (1 - 0.06 * g.wob));
    const Rr = R / Math.pow(S, 1 / 3);
    const gam = 1 + 0.6 * g.asym;  // radiusAt 内で 1+0.25*asym の反りに使う
    const mm = Math.hypot(g.dy, g.dz);
    const m = Math.min(1, mm);
    const by = mm > 1e-4 ? g.dy / mm : 1;
    const k = m * THMAX / A;
    const cf = cavityFrac(g.R);
    let maxR = 0, bi = 0;
    for (let i = 0; i < n; i++) {
      const t = (1 - Math.cos(Math.PI * i / (n - 1))) / 2;
      const s = t * A;
      let x, lat, tx, ty;
      if (k < 1e-6) { x = -s; lat = 0; tx = -1; ty = 0; }
      else { const ks = k * s; x = -Math.sin(ks) / k; lat = (1 - Math.cos(ks)) / k; tx = -Math.cos(ks); ty = by * Math.sin(ks); }
      const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      sl.cx[i] = px + x; sl.cy[i] = py + by * lat;
      sl.nx[i] = -ty; sl.ny[i] = tx;
      let r = radiusAt(t, Rr, gam);
      r = Math.max(r, NECK_R * (1 - smooth(0, 0.12, t)));
      sl.r[i] = r;
      sl.ri[i] = r * cf * (1 - 0.3 * t) * smooth(0.03, 0.16, t) * (1 - smooth(0.86, 0.99, t));
      if (r > maxR) { maxR = r; bi = i; }
    }
    sl.maxR = maxR; sl.bi = bi;
  }

  // 棚に立つ器の形（口を上に、底を平らに）
  function vesselForm(p) {
    const A = 2 * p.R * Math.pow(p.S, 2 / 3), Rr = p.R / Math.pow(p.S, 1 / 3), gam = 1 + 0.6 * p.asym;
    let tc, kind;
    if (p.S < 1.17) { kind = 'bowl'; tc = p.R > 104 ? 0.36 : 0.3; }
    else if (p.S < 1.42) { kind = 'jar'; tc = 0.16; }
    else { kind = 'bottle'; tc = 0.045; }
    return { A, Rr, gam, tc, tb: 0.955, kind };
  }
  function buildUpright(p) {
    const f = vesselForm(p), n = 44, sl = newSl(n);
    const cf = cavityFrac(p.R);
    const Hraw = (f.tb - f.tc) * f.A;
    const raw = new Float32Array(n), rawi = new Float32Array(n);
    let maxR = 0, bi = 0;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const t = f.tc + (f.tb - f.tc) * u;
      let r = radiusAt(t, f.Rr, f.gam);
      if (f.kind === 'bottle') {
        const neck = f.Rr * 0.14;
        r = Math.max(r, neck);
        if (u < 0.05) r = Math.max(r, neck * (1 + 0.5 * (1 - u / 0.05)));
      }
      let ri = r * cf * (1 - 0.3 * t) * (1 - smooth(0.8, 0.97, u));
      if (f.kind === 'bottle' && u < 0.14) ri = Math.min(ri, r * 0.55);
      raw[i] = r; rawi[i] = ri;
      if (r > maxR) { maxR = r; bi = i; }
    }
    const s = Math.min(0.42, 31 / maxR, 116 / Hraw);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      sl.cx[i] = 0; sl.cy[i] = u * Hraw * s; sl.nx[i] = 1; sl.ny[i] = 0;
      sl.r[i] = raw[i] * s; sl.ri[i] = rawi[i] * s;
    }
    sl.maxR = maxR * s; sl.bi = bi;
    return { sl, H: Hraw * s, s, kind: f.kind };
  }

  // ---------------------------------------------------------------- glass rendering (冷えたガラス)
  function renderGlass(c, sl, T, opt) {
    const n = sl.n, M = Math.max(4, sl.maxR);
    const dark = [T[0] * 0.42, T[1] * 0.42, T[2] * 0.5];
    const pale = mix(T, [255, 255, 255], 0.6);
    c.save();
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (opt.foot) {
      const L = n - 1, fr = sl.r[L];
      c.beginPath(); c.ellipse(sl.cx[L], sl.cy[L], fr, Math.max(1.5, fr * 0.22), 0, 0, TAU);
      c.fillStyle = rgba(T, 0.4); c.fill();
      c.lineWidth = Math.max(1, M * 0.03); c.strokeStyle = rgba(dark, 0.45); c.stroke();
    }
    pathOutline(c, sl, sl.r);
    c.save(); c.clip();
    c.fillStyle = rgba(pale, 0.22); c.fill();
    const ws = [0.06, 0.13, 0.22, 0.34, 0.5, 0.72];
    c.strokeStyle = rgba(T, 0.095);
    for (let k = 0; k < ws.length; k++) { c.lineWidth = ws[k] * M * 2; c.stroke(); }
    c.beginPath(); pathOutline(c, sl, sl.r, false);
    if (pathCavity(c, sl, false)) {
      c.fillStyle = rgba(T, 0.16); c.fill('evenodd');
      pathCavity(c, sl, true);
      c.lineWidth = Math.max(1, M * 0.045); c.strokeStyle = rgba(dark, 0.22); c.stroke();
      c.lineWidth = Math.max(0.7, M * 0.016); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.stroke();
    }
    {
      const L = n - 1, bx = sl.cx[L], by = sl.cy[L];
      const g = c.createRadialGradient(bx, by, 0, bx, by, M * 0.75);
      g.addColorStop(0, rgba(T, 0.34)); g.addColorStop(1, rgba(T, 0));
      c.fillStyle = g; c.fillRect(bx - M, by - M, M * 2, M * 2);
    }
    const bi = sl.bi;
    const sg = (sl.nx[bi] * LIGHT.x + sl.ny[bi] * LIGHT.y) >= 0 ? 1 : -1;
    const i0 = Math.floor(n * 0.14), i1 = Math.floor(n * 0.72);
    c.beginPath();
    for (let i = i0; i <= i1; i++) {
      const x = sl.cx[i] + sl.nx[i] * sl.r[i] * 0.6 * sg, y = sl.cy[i] + sl.ny[i] * sl.r[i] * 0.6 * sg;
      if (i === i0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = M * 0.2; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = Math.max(1.2, M * 0.07); c.stroke();
    const j0 = Math.floor(n * 0.25), j1 = Math.floor(n * 0.8);
    c.beginPath();
    for (let i = j0; i <= j1; i++) {
      const x = sl.cx[i] - sl.nx[i] * sl.r[i] * 0.74 * sg, y = sl.cy[i] - sl.ny[i] * sl.r[i] * 0.74 * sg;
      if (i === j0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = Math.max(1, M * 0.05); c.stroke();
    const hs = Math.floor(n * 0.2);
    const hx = sl.cx[hs] + sl.nx[hs] * sl.r[hs] * 0.56 * sg, hy = sl.cy[hs] + sl.ny[hs] * sl.r[hs] * 0.56 * sg;
    {
      const g = c.createRadialGradient(hx, hy, 0, hx, hy, M * 0.12);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(hx - M * 0.12, hy - M * 0.12, M * 0.24, M * 0.24);
    }
    pathOutline(c, sl, sl.r);
    c.lineWidth = Math.max(1.6, M * 0.06); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.stroke();
    c.restore();
    pathOutline(c, sl, sl.r);
    c.lineWidth = Math.max(1, M * 0.026); c.strokeStyle = rgba(dark, 0.6); c.stroke();
    if (opt.mouth) {
      const rx = sl.r[0], ry = Math.max(1.4, rx * 0.26), x0 = sl.cx[0], y0 = sl.cy[0];
      c.beginPath(); c.ellipse(x0, y0, rx, ry, 0, 0, TAU);
      c.fillStyle = rgba(T, 0.22); c.fill();
      c.lineWidth = Math.max(1.2, M * 0.045); c.strokeStyle = rgba(dark, 0.55); c.stroke();
      c.beginPath(); c.ellipse(x0, y0, rx * 0.93, ry * 0.78, 0, 0.1 * Math.PI, 0.9 * Math.PI);
      c.lineWidth = Math.max(0.8, M * 0.025); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.stroke();
    }
    c.restore();
    return { hx, hy };
  }

  function slBBox(sl, pad) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < sl.n; i++) {
      const r = sl.r[i];
      x0 = Math.min(x0, sl.cx[i] - r); x1 = Math.max(x1, sl.cx[i] + r);
      y0 = Math.min(y0, sl.cy[i] - r); y1 = Math.max(y1, sl.cy[i] + r);
    }
    return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  }
  function buildWorkSprite(sl, T) {
    const b = slBBox(sl, 10);
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    const cnv = makeCanvas(w * F, h * F), c = cnv.getContext('2d');
    c.setTransform(F, 0, 0, F, -b.x0 * F, -b.y0 * F);
    const hl = renderGlass(c, sl, T, {});
    return { cv: cnv, x: b.x0, y: b.y0, w, h, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, hl };
  }
  function buildShelfSprite(p) {
    const u = buildUpright(p);
    const sl = u.sl, M = sl.maxR, pad = 5;
    const x0 = -M - pad, x1 = M + pad, y0 = -Math.max(2, sl.r[0] * 0.3) - pad, y1 = u.H + sl.r[sl.n - 1] * 0.25 + pad;
    const w = x1 - x0, h = y1 - y0;
    const cnv = makeCanvas(w * F, h * F), c = cnv.getContext('2d');
    c.setTransform(F, 0, 0, F, -x0 * F, -y0 * F);
    const hl = renderGlass(c, sl, TINTS[p.tint % TINTS.length], { mouth: true, foot: true });
    return { cv: cnv, x: x0, y: y0, w, h, H: u.H, maxR: M, hl, kind: u.kind, s: u.s };
  }

  // ---------------------------------------------------------------- static background
  let bg = null, winOut = null;
  function buildStatic() {
    bg = makeCanvas(cv.width, cv.height);
    const c = bg.getContext('2d');
    baseTransform(c);
    drawWall(c);
    drawFloor(c);
    drawTools(c);
    drawWindowFrame(c);
    drawFurnaceBody(c);
    drawStands(c);
    winOut = makeCanvas((WIN.x1 - WIN.x0) * F, (WIN.y1 - WIN.y0) * F);
    const w = winOut.getContext('2d');
    w.setTransform(F, 0, 0, F, -WIN.x0 * F, -WIN.y0 * F);
    drawOutside(w);
  }

  function drawWall(c) {
    const g = c.createLinearGradient(0, VT, 0, FLOOR_Y);
    g.addColorStop(0, '#f7efe3'); g.addColorStop(1, '#f0e2cb');
    c.fillStyle = g; c.fillRect(VL, VT, VR - VL, FLOOR_Y - VT + 2);
    const rnd = mulberry(42);
    for (let i = 0; i < 90; i++) {
      const x = VL + rnd() * (VR - VL), y = VT + rnd() * (600 - VT), r = 20 + rnd() * 60;
      c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(190,165,130,0.045)';
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    const wy0 = 612;
    const wg = c.createLinearGradient(0, wy0, 0, FLOOR_Y);
    wg.addColorStop(0, '#dcbd93'); wg.addColorStop(1, '#c9a375');
    c.fillStyle = wg; c.fillRect(VL, wy0, VR - VL, FLOOR_Y - wy0);
    c.strokeStyle = 'rgba(120,85,50,0.22)'; c.lineWidth = 1.5;
    for (let x = Math.floor(VL / 46) * 46; x < VR; x += 46) { c.beginPath(); c.moveTo(x, wy0 + 2); c.lineTo(x, FLOOR_Y); c.stroke(); }
    c.fillStyle = '#b98f61'; c.fillRect(VL, wy0 - 8, VR - VL, 10);
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(VL, wy0 - 8, VR - VL, 2);
    c.fillStyle = 'rgba(110,80,50,0.15)'; c.fillRect(VL, wy0 + 2, VR - VL, 5);
  }
  function drawFloor(c) {
    const g = c.createLinearGradient(0, FLOOR_Y, 0, VB);
    g.addColorStop(0, '#d4cabb'); g.addColorStop(0.4, '#e0d7c9'); g.addColorStop(1, '#e9e1d4');
    c.fillStyle = g; c.fillRect(VL, FLOOR_Y, VR - VL, VB - FLOOR_Y);
    c.fillStyle = '#9c7a55'; c.fillRect(VL, FLOOR_Y - 2, VR - VL, 6);
    const vpx = 597, vpy = 250;
    c.strokeStyle = 'rgba(140,120,95,0.16)'; c.lineWidth = 1.5;
    for (let k = -14; k <= 14; k++) {
      const xb = vpx + k * 150;
      const t0 = (FLOOR_Y + 4 - vpy) / (VB + 200 - vpy);
      c.beginPath(); c.moveTo(lerp(vpx, xb, t0), FLOOR_Y + 4); c.lineTo(xb, VB + 200); c.stroke();
    }
    for (let y = FLOOR_Y + 30, step = 26; y < VB; y += step, step *= 1.35) {
      c.beginPath(); c.moveTo(VL, y); c.lineTo(VR, y); c.stroke();
    }
    // 床の照り返し
    const rg = c.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 60);
    rg.addColorStop(0, 'rgba(255,255,255,0.18)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg; c.fillRect(VL, FLOOR_Y + 4, VR - VL, 60);
  }

  function drawTools(c) {
    const y0 = 176;
    c.fillStyle = 'rgba(110,80,50,0.14)'; c.fillRect(346, y0 + 7, 316, 14);
    const g = c.createLinearGradient(0, y0, 0, y0 + 14);
    g.addColorStop(0, '#d3a674'); g.addColorStop(1, '#9c7046');
    c.fillStyle = g; c.fillRect(338, y0, 316, 14);
    const sh = 'rgba(100,70,45,0.15)';
    const tools = [[jacks, 378], [shears, 458], [block, 540], [paddle, 616]];
    for (const [fn, x] of tools) fn(c, x + 7, y0 + 16, true, sh);
    for (const [fn, x] of tools) fn(c, x, y0 + 8, false);
    c.fillStyle = '#6d5235';
    for (const [, x] of tools) { c.beginPath(); c.arc(x, y0 + 7, 3.5, 0, TAU); c.fill(); }
  }
  function metal(c, shadow, sh) { return shadow ? sh : '#69727b'; }
  function jacks(c, x, y, shadow, sh) {
    c.lineCap = 'round';
    c.strokeStyle = metal(c, shadow, sh); c.lineWidth = 4;
    c.beginPath(); c.arc(x, y + 12, 9, 0, TAU); c.stroke();
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(x - 6, y + 20); c.lineTo(x - 13, y + 120); c.moveTo(x + 6, y + 20); c.lineTo(x + 13, y + 120); c.stroke();
    c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(x - 13, y + 120); c.lineTo(x - 6, y + 168); c.moveTo(x + 13, y + 120); c.lineTo(x + 6, y + 168); c.stroke();
    if (!shadow) {
      c.strokeStyle = 'rgba(230,236,240,0.7)'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(x - 7, y + 22); c.lineTo(x - 14, y + 118); c.moveTo(x + 5, y + 22); c.lineTo(x + 12, y + 118); c.stroke();
      c.fillStyle = '#8a5e3a'; c.beginPath(); rrect(c, x - 17, y + 52, 9, 40, 4); c.fill();
      c.beginPath(); rrect(c, x + 8, y + 52, 9, 40, 4); c.fill();
    }
  }
  function shears(c, x, y, shadow, sh) {
    c.lineCap = 'round';
    c.strokeStyle = metal(c, shadow, sh); c.lineWidth = 5;
    c.beginPath(); c.ellipse(x - 10, y + 22, 9, 13, 0.3, 0, TAU); c.stroke();
    c.beginPath(); c.ellipse(x + 10, y + 22, 9, 13, -0.3, 0, TAU); c.stroke();
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(x - 6, y + 34); c.lineTo(x + 4, y + 120); c.moveTo(x + 6, y + 34); c.lineTo(x - 4, y + 120); c.stroke();
    if (!shadow) {
      c.fillStyle = '#3f464d'; c.beginPath(); c.arc(x, y + 62, 3.5, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(230,236,240,0.7)'; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(x - 5, y + 36); c.lineTo(x + 3, y + 116); c.stroke();
    }
  }
  function block(c, x, y, shadow, sh) {
    c.fillStyle = shadow ? sh : '#8a5a33';
    c.beginPath(); rrect(c, x - 5, y, 10, 78, 5); c.fill();
    c.beginPath(); c.moveTo(x - 30, y + 78); c.quadraticCurveTo(x - 30, y + 128, x, y + 128); c.quadraticCurveTo(x + 30, y + 128, x + 30, y + 78); c.closePath(); c.fill();
    if (!shadow) {
      c.fillStyle = '#5e3b20'; c.beginPath(); c.ellipse(x, y + 79, 30, 7, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,220,180,0.25)'; c.beginPath(); c.ellipse(x - 12, y + 100, 6, 14, 0.3, 0, TAU); c.fill();
    }
  }
  function paddle(c, x, y, shadow, sh) {
    c.fillStyle = shadow ? sh : '#b07c4c';
    c.beginPath(); rrect(c, x - 5, y, 10, 60, 5); c.fill();
    c.beginPath(); rrect(c, x - 22, y + 56, 44, 100, 8); c.fill();
    if (!shadow) {
      c.strokeStyle = 'rgba(90,55,25,0.3)'; c.lineWidth = 1.2;
      for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x - 14 + k * 9, y + 62); c.lineTo(x - 16 + k * 9, y + 150); c.stroke(); }
      c.fillStyle = 'rgba(60,35,20,0.35)'; c.beginPath(); c.ellipse(x, y + 150, 16, 5, 0, 0, TAU); c.fill();
    }
  }

  function drawWindowFrame(c) {
    const fx0 = WIN.x0 - 18, fx1 = WIN.x1 + 18, fy0 = WIN.y0 - 16, fy1 = WIN.y1 + 18;
    c.fillStyle = 'rgba(120,90,60,0.13)'; c.fillRect(fx0 + 8, fy0 + 10, fx1 - fx0, fy1 - fy0);
    const g = c.createLinearGradient(fx0, 0, fx1, 0);
    g.addColorStop(0, '#f2ede4'); g.addColorStop(1, '#fdfbf7');
    c.fillStyle = g; c.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
    c.strokeStyle = 'rgba(150,130,110,0.35)'; c.lineWidth = 1.5; c.strokeRect(fx0 + 0.5, fy0 + 0.5, fx1 - fx0 - 1, fy1 - fy0 - 1);
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    c.fillRect(WIN.x0, WIN.y0, WIN.x1 - WIN.x0, WIN.y1 - WIN.y0);
    c.restore();
    // 窓ガラスの映り込み
    c.save(); c.beginPath(); c.rect(WIN.x0, WIN.y0, WIN.x1 - WIN.x0, WIN.y1 - WIN.y0); c.clip();
    c.fillStyle = 'rgba(255,255,255,0.10)';
    for (const [x, w] of [[760, 70], [860, 26], [1010, 90], [1120, 30]]) {
      c.beginPath(); c.moveTo(x, WIN.y0); c.lineTo(x + w, WIN.y0); c.lineTo(x + w - 160, WIN.y1); c.lineTo(x - 160, WIN.y1); c.fill();
    }
    const ig = c.createLinearGradient(0, WIN.y0, 0, WIN.y0 + 20);
    ig.addColorStop(0, 'rgba(90,70,50,0.22)'); ig.addColorStop(1, 'rgba(90,70,50,0)');
    c.fillStyle = ig; c.fillRect(WIN.x0, WIN.y0, WIN.x1 - WIN.x0, 20);
    c.restore();
    const mx = (WIN.x0 + WIN.x1) / 2;
    c.fillStyle = '#f7f3ec'; c.fillRect(mx - 6, WIN.y0, 12, WIN.y1 - WIN.y0);
    c.fillStyle = 'rgba(150,130,110,0.3)'; c.fillRect(mx + 4, WIN.y0, 2, WIN.y1 - WIN.y0);
    for (let k = 0; k < TIERS.length; k++) {
      const wide = k === 2;
      drawPlank(c, (wide ? fx0 - 14 : WIN.x0 - 6), (wide ? fx1 + 14 : WIN.x1 + 6), TIERS[k], wide);
    }
  }
  function drawPlank(c, x0, x1, ty, wide) {
    const top = ty - 4, front = ty + 6, bottom = ty + (wide ? 22 : 18);
    c.fillStyle = 'rgba(90,60,30,0.18)'; c.fillRect(x0 + 4, bottom, x1 - x0 - 8, 6);
    const tg = c.createLinearGradient(0, top, 0, front);
    tg.addColorStop(0, '#d8b386'); tg.addColorStop(1, '#ecd2ab');
    c.fillStyle = tg; c.fillRect(x0, top, x1 - x0, front - top);
    const fg = c.createLinearGradient(0, front, 0, bottom);
    fg.addColorStop(0, '#c99868'); fg.addColorStop(1, '#a87648');
    c.fillStyle = fg; c.fillRect(x0, front, x1 - x0, bottom - front);
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(x0, front, x1 - x0, 1.5);
    c.strokeStyle = 'rgba(110,70,35,0.2)'; c.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      const y = front + 3 + k * 4;
      c.beginPath(); c.moveTo(x0 + 6, y); c.bezierCurveTo(x0 + 120, y + 2, x0 + 260, y - 2, x1 - 6, y + 1); c.stroke();
    }
  }

  function drawOutside(w) {
    const x0 = WIN.x0, x1 = WIN.x1, y0 = WIN.y0, y1 = WIN.y1;
    const g = w.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#7cc1ee'); g.addColorStop(0.5, '#bde3f7'); g.addColorStop(0.78, '#e0f2fa'); g.addColorStop(1, '#eef8fb');
    w.fillStyle = g; w.fillRect(x0, y0, x1 - x0, y1 - y0);
    const rnd = mulberry(7);
    w.fillStyle = 'rgba(150,200,175,0.55)';
    w.beginPath(); w.moveTo(x0, y1);
    for (let x = x0; x <= x1 + 20; x += 20) w.lineTo(x, 342 + 16 * Math.sin(x * 0.013) + 8 * Math.sin(x * 0.037));
    w.lineTo(x1 + 20, y1); w.closePath(); w.fill();
    for (let i = 0; i < 46; i++) {
      const x = x0 + rnd() * (x1 - x0), y = 384 + rnd() * 44, r = 16 + rnd() * 26;
      const gg = w.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
      gg.addColorStop(0, 'rgba(176,224,138,0.95)'); gg.addColorStop(1, 'rgba(98,165,92,0.92)');
      w.fillStyle = gg; w.beginPath(); w.arc(x, y, r, 0, TAU); w.fill();
    }
    const lg = w.createLinearGradient(0, 436, 0, y1);
    lg.addColorStop(0, '#bce393'); lg.addColorStop(1, '#a6d47f');
    w.fillStyle = lg; w.fillRect(x0, 436, x1 - x0, y1 - 436);
    w.fillStyle = 'rgba(255,255,255,0.16)'; w.fillRect(x0, y0, x1 - x0, y1 - y0);
  }

  function drawFurnaceBody(c) {
    const { x0, x1, y0, y1, mx, my, rx, ry } = FUR;
    // ダクトとフード
    let g = c.createLinearGradient(118, 0, 192, 0);
    g.addColorStop(0, '#a9b0b7'); g.addColorStop(0.45, '#eef1f4'); g.addColorStop(1, '#9aa1a8');
    c.fillStyle = g; c.fillRect(118, VT - 2, 74, 152 - VT);
    c.strokeStyle = 'rgba(80,88,96,0.35)'; c.lineWidth = 2;
    for (let y = 40; y < 150; y += 46) { c.beginPath(); c.moveTo(118, y); c.lineTo(192, y); c.stroke(); }
    g = c.createLinearGradient(10, 0, 300, 0);
    g.addColorStop(0, '#b8bec5'); g.addColorStop(0.5, '#f0f3f5'); g.addColorStop(1, '#a2a9b0');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(78, 148); c.lineTo(232, 148); c.lineTo(302, 282); c.lineTo(8, 282); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(80,88,96,0.45)'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#8e959c'; c.fillRect(4, 280, 302, 9);
    // 本体
    c.fillStyle = 'rgba(60,45,30,0.18)'; c.beginPath(); c.ellipse((x0 + x1) / 2 + 10, y1 + 4, (x1 - x0) * 0.62, 16, 0, 0, TAU); c.fill();
    c.fillStyle = '#585f67'; c.beginPath(); rrect(c, x0, y0, x1 - x0, y1 - y0, 12); c.fill();
    const ix0 = x0 + 11, iy0 = y0 + 11, iw = x1 - x0 - 22, ih = y1 - y0 - 40;
    c.save(); c.beginPath(); c.rect(ix0, iy0, iw, ih); c.clip();
    c.fillStyle = '#e6d6c4'; c.fillRect(ix0, iy0, iw, ih);
    const rnd = mulberry(5);
    const cols = ['#c96f50', '#bd6447', '#d27c5c', '#c26a4d', '#b85e44'];
    let row = 0;
    for (let y = iy0; y < iy0 + ih; y += 24, row++) {
      const off = (row % 2) * 30;
      for (let x = ix0 - off; x < ix0 + iw; x += 60) {
        c.fillStyle = cols[(rnd() * cols.length) | 0];
        c.fillRect(x + 1.5, y + 1.5, 57, 21);
        c.fillStyle = 'rgba(255,230,210,0.18)'; c.fillRect(x + 1.5, y + 1.5, 57, 3);
        c.fillStyle = 'rgba(80,30,15,0.12)'; c.fillRect(x + 1.5, y + 19.5, 57, 3);
      }
    }
    c.save(); c.translate(mx, my); c.scale(rx / ry, 1);
    const sg = c.createRadialGradient(0, 0, ry * 0.95, 0, 0, ry + 90);
    sg.addColorStop(0, 'rgba(60,25,10,0.55)'); sg.addColorStop(0.5, 'rgba(90,40,20,0.2)'); sg.addColorStop(1, 'rgba(90,40,20,0)');
    c.fillStyle = sg; c.fillRect(-ry - 100, -ry - 100, (ry + 100) * 2, (ry + 100) * 2);
    c.restore();
    c.restore();
    // 下部の鉄板
    c.fillStyle = '#4b5158'; c.fillRect(x0 + 6, y1 - 30, x1 - x0 - 12, 22);
    c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(x0 + 6, y1 - 30, x1 - x0 - 12, 2);
    for (const bx of [x0 + 30, x1 - 30]) { c.fillStyle = '#7d858d'; c.beginPath(); c.arc(bx, y1 - 19, 4, 0, TAU); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x0 + 2, y0 + 2, x1 - x0 - 4, 3);
    // 口（穴）
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    c.beginPath(); c.ellipse(mx, my, rx, ry, 0, 0, TAU); c.fill();
    c.restore();
    c.save(); c.translate(mx, my); c.scale(rx / ry, 1);
    c.beginPath(); c.arc(0, 0, ry + 9, 0, TAU);
    c.lineWidth = 18;
    const rg = c.createRadialGradient(0, 0, ry - 1, 0, 0, ry + 19);
    rg.addColorStop(0, '#6e3418'); rg.addColorStop(0.3, '#a7704a'); rg.addColorStop(0.7, '#d9cbb8'); rg.addColorStop(1, '#bfb3a3');
    c.strokeStyle = rg; c.stroke();
    c.restore();
    // ガス管
    c.strokeStyle = '#d9a72a'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0 - 2, y1 - 60); c.lineTo(x0 - 2, y0 + 70); c.lineTo(x0 + 20, y0 + 70); c.stroke();
    c.fillStyle = '#3d70b8'; c.beginPath(); c.arc(x0 - 2, y1 - 110, 8, 0, TAU); c.fill();
  }

  function drawStands(c) {
    for (const sx of STANDS) {
      c.fillStyle = 'rgba(60,45,30,0.16)'; c.beginPath(); c.ellipse(sx + 6, 780, 58, 9, 0, 0, TAU); c.fill();
      c.lineCap = 'round';
      c.strokeStyle = '#4b5158'; c.lineWidth = 7;
      c.beginPath(); c.moveTo(sx, 596); c.lineTo(sx, 735); c.stroke();
      c.beginPath(); c.moveTo(sx, 735); c.lineTo(sx - 44, 774); c.moveTo(sx, 735); c.lineTo(sx + 44, 774); c.moveTo(sx, 735); c.lineTo(sx + 8, 786); c.stroke();
      c.strokeStyle = 'rgba(220,226,232,0.55)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(sx - 2, 598); c.lineTo(sx - 2, 733); c.stroke();
      c.strokeStyle = '#4b5158'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(sx - 25, 574); c.lineTo(sx, 600); c.lineTo(sx + 25, 574); c.stroke();
    }
  }

  // ---------------------------------------------------------------- resize
  function resize() {
    cssW = window.innerWidth; cssH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    sc = Math.min(cssW / W0, cssH / H0);
    offX = (cssW - W0 * sc) / 2; offY = (cssH - H0 * sc) / 2;
    F = dpr * sc;
    VL = -offX / sc; VT = -offY / sc; VR = (cssW - offX) / sc; VB = (cssH - offY) / sc;
    buildStatic();
    for (const it of shelf) it.sp = buildShelfSprite(it);
    if (coldSprite && frozenSl) coldSprite = buildWorkSprite(frozenSl, G.tint);
    if (flyShelfSp && vesselP) flyShelfSp = buildShelfSprite(vesselP);
  }

  // ---------------------------------------------------------------- audio
  const AU = { ctx: null, master: null, white: null, brown: null, roar: null, roll: null, lastSet: 0, roarV: -1, rollV: -1 };
  function noiseBuf(ac, sec, brown) {
    const n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    if (brown) { const f = Math.floor(ac.sampleRate * 0.05); for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[n - 1 - i] *= k; } }
    return b;
  }
  function audioInit() {
    try {
      if (!AU.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ac = new AC();
        AU.ctx = ac;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
        comp.connect(ac.destination);
        const m = ac.createGain(); m.gain.value = 0.75; m.connect(comp); AU.master = m;
        AU.white = noiseBuf(ac, 2, false); AU.brown = noiseBuf(ac, 4, true);
        const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0);
        startAmbience();
      }
      if (AU.ctx.state !== 'running') AU.ctx.resume();
    } catch (e) { /* ignore */ }
  }
  function startAmbience() {
    const ac = AU.ctx;
    const src = ac.createBufferSource(); src.buffer = AU.brown; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g = ac.createGain(); g.gain.value = 0.0001;
    src.connect(lp); lp.connect(g);
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = -0.45; g.connect(p); p.connect(AU.master); }
    else g.connect(AU.master);
    src.start();
    AU.roar = g;
    const s2 = ac.createBufferSource(); s2.buffer = AU.white; s2.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 360; bp.Q.value = 1.4;
    const g2 = ac.createGain(); g2.gain.value = 0.0001;
    s2.connect(bp); bp.connect(g2); g2.connect(AU.master); s2.start();
    AU.roll = g2;
  }
  function audioParams(roar, roll) {
    if (!AU.ctx || !AU.roar) return;
    const now = AU.ctx.currentTime;
    if (now - AU.lastSet < 0.08) return;
    AU.lastSet = now;
    if (Math.abs(roar - AU.roarV) > 0.003) { AU.roar.gain.setTargetAtTime(roar, now, 0.35); AU.roarV = roar; }
    if (Math.abs(roll - AU.rollV) > 0.002) { AU.roll.gain.setTargetAtTime(roll, now, 0.12); AU.rollV = roll; }
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + Math.max(0.02, d));
  }
  function sNoise(t, dur, type, f0, f1, q, peak, att) {
    const ac = AU.ctx;
    const s = ac.createBufferSource(); s.buffer = AU.white; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); env(g, t, att, peak, dur - att);
    s.connect(f); f.connect(g); g.connect(AU.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  function sTone(t, f0, f1, dur, peak, type, att) {
    const ac = AU.ctx;
    const o = ac.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); env(g, t, att || 0.005, peak, dur);
    o.connect(g); g.connect(AU.master);
    o.start(t); o.stop(t + (att || 0.005) + dur + 0.05);
  }
  function sBell(t, f, peak, dur) {
    const parts = [[1, 1], [2.32, 0.32], [4.25, 0.12], [6.63, 0.05]];
    const ny = AU.ctx.sampleRate * 0.45;
    for (const [m, a] of parts) if (f * m < ny) sTone(t, f * m, f * m, dur / (0.6 + m * 0.4), peak * a, 'sine', 0.003);
  }
  const SFX = {
    blow(B) {
      if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.01;
      sNoise(t, 0.5, 'bandpass', 480, 1100, 0.7, 0.2, 0.06);
      const f = 300 - 120 * B;
      sTone(t + 0.05, f, f * 1.45, 0.3, 0.06, 'sine', 0.03);
    },
    whoosh(g = 0.05) {
      if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.01;
      sNoise(t, 0.9, 'bandpass', 280, 900, 1.1, g, 0.3);
    },
    cool() {
      if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.01;
      sNoise(t, 3.0, 'highpass', 2600, 5200, 0.5, 0.022, 0.5);
      sTone(t, 330, 165, 4.2, 0.03, 'sine', 0.8);
      sTone(t, 495, 247, 4.2, 0.012, 'sine', 0.8);
    },
    kiran() {
      if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.01;
      [1318.5, 1661.2, 1975.5, 2637.0].forEach((f, i) => sBell(t + i * 0.09, f, 0.05, 1.8));
    },
    tink() { if (!AU.ctx) return; sBell(AU.ctx.currentTime + 0.01, 2093, 0.04, 0.4); },
    land(f) {
      if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.01;
      sTone(t, 170, 105, 0.14, 0.09, 'sine', 0.004);
      sBell(t + 0.01, f, 0.05, 1.1);
    },
    shelf(f) { if (!AU.ctx) return; sBell(AU.ctx.currentTime + 0.01, f, 0.07, 1.4); },
    glint() {
      if (!AU.ctx) return;
      const fs = [2637, 3136, 3520, 2349];
      sBell(AU.ctx.currentTime + 0.01, fs[(Math.random() * fs.length) | 0], 0.014, 0.9);
    },
    plop() {
      if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.01;
      sTone(t, 520, 260, 0.12, 0.02, 'sine', 0.004);
    },
  };

  // ---------------------------------------------------------------- state
  let T = 0;
  let phase = 'gather', pt = 0;
  const G = { R: 0, Rv: 0, Rt: R0, S: 1, asym: 0, dy: 0, dz: 0, wob: 0, wv: 0, heat: 1, tint: TINTS[0], tintIdx: 0 };
  const pipe = { x: P_FURN.x, y: P_WORK.y, ang: 0, omega: 0 };
  let pipeFrom = P_WORK.x;
  const workSl = newSl(48);
  let frozenSl = null, coldSprite = null, vesselP = null, flyShelfSp = null, flySlot = -1, replaceItem = null;
  let coolP = 0, lift = 0, flyK = 0;
  let furnFlare = 0, furnFlick = 1, poolDip = 0;
  let sunX = 900, sunI = 1, sunShift = 0;
  let spinSign = 1;
  let lastInput = -100;
  let fadeIn = 1;
  let chunksDropped = false;
  let threadBroke = false;
  const chunks = [], fRipples = [], drops = [];
  const glints = [], ripples = [], trail = [];
  let glintTimer = 1.5;
  const shelf = [];
  const dust = [];
  const rndD = mulberry(99);
  for (let i = 0; i < 34; i++) {
    dust.push({ x: 300 + rndD() * 860, y: 60 + rndD() * 700, ph: rndD() * TAU, sp: 0.4 + rndD() * 0.8, r: 0.9 + rndD() * 1.4 });
  }

  for (const it of store.items) {
    shelf.push({ R: it.R, S: it.S, asym: it.asym, tint: it.tint, slot: it.slot, id: it.id, sp: null, wob: 0, wv: 0, land: 1, fade: 1 });
  }

  function resetGob() {
    G.R = 0; G.Rv = 0; G.Rt = R0; G.S = 1; G.asym = 0; G.dy = 0; G.dz = 0; G.wob = 0; G.wv = 0; G.heat = 1;
  }

  function setPhase(p) {
    phase = p; pt = 0;
    switch (p) {
      case 'gatherIn':
        SFX.whoosh(0.045);
        break;
      case 'gather':
        resetGob();
        G.tintIdx = store.tintIdx % TINTS.length;
        G.tint = TINTS[G.tintIdx];
        store.tintIdx = (store.tintIdx + 1) % TINTS.length;
        saveStore();
        poolDip = 1;
        for (const ch of chunks) ch.h = Math.max(ch.h, 0.97);
        break;
      case 'gatherOut':
        threadBroke = false;
        SFX.whoosh(0.05);
        break;
      case 'work':
        chunksDropped = false;
        G.Rt = Math.max(G.Rt, R0);
        break;
      case 'cool':
        frozenSl = copySl(workSl);
        coldSprite = buildWorkSprite(frozenSl, G.tint);
        vesselP = { R: clamp(G.R, R0 * 0.9, RMAX), S: G.S, asym: G.asym, tint: G.tintIdx };
        pipe.omega = 0;
        SFX.cool();
        break;
      case 'hold': {
        SFX.kiran();
        const hl = coldSprite.hl;
        addGlint(hl.hx, hl.hy, 1.1, 1.0);
        const bi = frozenSl.bi;
        addGlint(frozenSl.cx[bi] - frozenSl.nx[bi] * frozenSl.r[bi] * 0.5, frozenSl.cy[bi] - frozenSl.ny[bi] * frozenSl.r[bi] * 0.5, 0.7, 0.9, 0.35);
        break;
      }
      case 'release':
        SFX.tink();
        break;
      case 'fly': {
        let slot = -1;
        for (let s = 0; s < NSLOT; s++) if (!shelf.some(it => it.slot === s)) { slot = s; break; }
        replaceItem = null;
        if (slot < 0) {
          let oldest = shelf[0];
          for (const it of shelf) if (it.id < oldest.id) oldest = it;
          slot = oldest.slot; replaceItem = oldest;
        }
        flySlot = slot;
        flyShelfSp = buildShelfSprite(vesselP);
        SFX.whoosh(0.04);
        break;
      }
      case 'rest':
        break;
    }
  }

  function land() {
    if (replaceItem) { const i = shelf.indexOf(replaceItem); if (i >= 0) shelf.splice(i, 1); replaceItem = null; }
    const it = { R: vesselP.R, S: vesselP.S, asym: vesselP.asym, tint: vesselP.tint, slot: flySlot, id: store.nextId++, sp: flyShelfSp, wob: 0, wv: 0, land: 0, fade: 1 };
    shelf.push(it);
    store.items = shelf;
    saveStore();
    const p = slotPos(flySlot);
    addGlint(p.x + it.sp.hl.hx, p.y - it.sp.H + it.sp.hl.hy, 0.9, 0.8);
    SFX.land(PENTA[flySlot % 6] * (it.sp.maxR > 24 ? 0.5 : 1));
    coldSprite = null; frozenSl = null; flyShelfSp = null;
  }

  function addGlint(x, y, size, life, delay = 0) {
    glints.push({ x, y, s: size, life, t: -delay, rot: rand(-0.3, 0.3) });
  }

  function dropChunks() {
    chunksDropped = true;
    const tint = TINTS[store.tintIdx % TINTS.length];
    for (let k = 0; k < 6; k++) {
      const verts = [];
      for (let v = 0; v < 6; v++) verts.push(0.72 + Math.random() * 0.4);
      chunks.push({
        x: FUR.mx - 36 + k * 14 + rand(-4, 4), y: FUR.my - FUR.ry - 14, vy: 0, ty: POOL_Y + rand(-4, 4),
        delay: k * 0.32, landed: false, h: 0, sz: rand(7, 10.5), verts, rot: rand(0, TAU), tint,
      });
    }
  }

  // ---------------------------------------------------------------- input
  const pointers = new Map();
  function toV(e) { return { x: (e.clientX - offX) / sc, y: (e.clientY - offY) / sc }; }
  function hitShelf(x, y) {
    for (const it of shelf) {
      if (!it.sp || it.fade < 1) continue;
      const p = slotPos(it.slot);
      if (Math.abs(x - p.x) < Math.max(28, it.sp.maxR + 10) && y > p.y - it.sp.H - 16 && y < p.y + 14) return it;
    }
    return null;
  }
  function onShelfTap(it) {
    const p = slotPos(it.slot);
    it.wv += 2.6 * (Math.random() < 0.5 ? -1 : 1);
    addGlint(p.x + it.sp.hl.hx, p.y - it.sp.H + it.sp.hl.hy, 0.8, 0.7);
    SFX.shelf(PENTA[it.slot % 6] * (it.sp.maxR > 24 ? 0.5 : 1));
  }
  function onTap(x, y) {
    ripples.push({ x, y, t: 0 });
    if (phase === 'work') {
      const B = clamp((G.Rt - R0) / (RMAX - R0));
      const inc = 4 + 8 * (1 - B);
      G.Rt = Math.min(RMAX, G.Rt + inc);
      G.Rv += 40;
      G.wv += 3.2;
      SFX.blow(B);
    } else if (x > FUR.x0 && x < FUR.x1 && y > FUR.y0 && y < FUR.y1) {
      furnFlare = Math.min(1, furnFlare + 0.6);
      SFX.whoosh(0.035);
    }
  }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    audioInit();
    const p = toV(e), now = performance.now();
    const q = { sx: p.x, sy: p.y, lx: p.x, ly: p.y, lt: now, mt: now, t0: now, moved: false, spd: 0, turn: 0, h: null, shelf: hitShelf(p.x, p.y) };
    pointers.set(e.pointerId, q);
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    lastInput = T;
    if (q.shelf) onShelfTap(q.shelf);
  }, { passive: false });
  cv.addEventListener('pointermove', e => {
    const q = pointers.get(e.pointerId);
    if (!q) return;
    e.preventDefault();
    const p = toV(e), now = performance.now();
    const dx = p.x - q.lx, dy = p.y - q.ly, dist = Math.hypot(dx, dy);
    if (!q.moved && Math.hypot(p.x - q.sx, p.y - q.sy) > 12) q.moved = true;
    if (dist > 0.5) {
      const dtm = Math.max(4, now - q.lt) / 1000;
      q.spd = q.spd * 0.55 + (dist / dtm) * 0.45;
      if (dist > 2.5) {
        const h = Math.atan2(dy, dx);
        if (q.h !== null) {
          let d = h - q.h;
          while (d > Math.PI) d -= TAU;
          while (d < -Math.PI) d += TAU;
          if (Math.abs(d) < 1.4) q.turn = q.turn * 0.9 + d;
        }
        q.h = h;
      }
      q.lx = p.x; q.ly = p.y; q.lt = now; q.mt = now;
    }
    if (q.moved) { trail.push({ x: p.x, y: p.y, t: T }); lastInput = T; }
  }, { passive: false });
  function endPointer(e) {
    const q = pointers.get(e.pointerId);
    if (!q) return;
    pointers.delete(e.pointerId);
    audioInit();
    if (!q.moved && !q.shelf) onTap(q.sx, q.sy);
    lastInput = T;
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', e => pointers.delete(e.pointerId));
  // iOS: ジェスチャーでの拡大・スクロールを止め、音を確実に解錠する
  const blockTouch = e => { e.preventDefault(); audioInit(); };
  cv.addEventListener('touchstart', blockTouch, { passive: false });
  cv.addEventListener('touchend', blockTouch, { passive: false });
  cv.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());
  window.addEventListener('mousedown', audioInit);
  document.addEventListener('visibilitychange', () => {
    if (!AU.ctx) return;
    if (document.hidden) AU.ctx.suspend(); else AU.ctx.resume();
  });

  // ---------------------------------------------------------------- update
  function canUserSpin() { return phase === 'work' || phase === 'rest' || phase === 'gatherIn'; }

  function update(dt) {
    T += dt;
    fadeIn = Math.max(0, fadeIn - dt * 1.2);
    pt += dt;

    // 太陽と炉のゆらぎ
    sunX = lerp(WIN.x0 + 70, WIN.x1 - 70, 0.5 + 0.5 * Math.sin(T * TAU / 46));
    sunI = 0.82 + 0.12 * Math.sin(T * 0.21) + 0.06 * Math.sin(T * 0.53 + 1);
    sunShift = (sunX - (WIN.x0 + WIN.x1) / 2) * 0.3;
    furnFlare = Math.max(0, furnFlare - dt * 0.8);
    furnFlick = 0.9 + 0.05 * Math.sin(T * 7.3) + 0.04 * Math.sin(T * 17.1 + 1) + 0.03 * Math.sin(T * 2.3);
    poolDip = Math.max(0, poolDip - dt * 0.35);

    // 竿の回転
    const now = performance.now();
    let drive = 0;
    if (canUserSpin()) {
      for (const q of pointers.values()) {
        if (!q.moved) continue;
        const age = (now - q.mt) / 1000;
        const s = age > 0.08 ? q.spd * Math.exp(-(age - 0.08) * 12) : q.spd;
        if (s > drive) { drive = s; if (Math.abs(q.turn) > 0.25) spinSign = Math.sign(q.turn); }
      }
    }
    let autoSpin = null;
    if (phase === 'gather') autoSpin = 5;
    else if (phase === 'gatherOut') autoSpin = 3.5 * (1 - pt / 2);
    if (autoSpin !== null && drive < 20) pipe.omega += (autoSpin - pipe.omega) * (1 - Math.exp(-4 * dt));
    else if (drive > 20) {
      const target = spinSign * Math.min(8.5, drive / 80);
      pipe.omega += (target - pipe.omega) * (1 - Math.exp(-6 * dt));
    } else pipe.omega *= Math.exp(-(phase === 'work' ? 1.6 : 3) * dt);
    if (phase === 'cool' || phase === 'hold' || phase === 'release' || phase === 'fly') pipe.omega *= Math.exp(-8 * dt);
    pipe.ang += pipe.omega * dt;

    // フェーズ
    switch (phase) {
      case 'gatherIn': {
        const k = easeInOut(clamp(pt / 1.7));
        pipe.x = lerp(pipeFrom, P_FURN.x, k);
        if (pt >= 1.7) setPhase('gather');
        break;
      }
      case 'gather': {
        const k = clamp(pt / 2.4);
        G.R = R0 * easeOut(k);
        G.Rt = R0; G.Rv = 0;
        pipe.x = P_FURN.x + Math.sin(pt * 2.6) * 4;
        if (pt >= 2.4) setPhase('gatherOut');
        break;
      }
      case 'gatherOut': {
        const k = easeInOut(clamp(pt / 2.0));
        pipe.x = lerp(P_FURN.x, P_WORK.x, k);
        G.R = R0;
        if (pt > 0.55 && !threadBroke) {
          threadBroke = true;
          drops.push({ x: pipe.x - R0 * 0.9, y: POOL_Y - 30, vy: 0 });
        }
        if (pt >= 2.0) setPhase('work');
        break;
      }
      case 'work': {
        G.heat = 0.9 - 0.3 * clamp(pt / 30);
        gobPhysics(dt);
        if (pt > 6 && !chunksDropped) dropChunks();
        if (pt >= 30) setPhase('cool');
        break;
      }
      case 'cool':
        coolP = clamp(pt / 6.5);
        G.heat = lerp(0.6, 0.15, coolP);
        if (pt >= 6.5) setPhase('hold');
        break;
      case 'hold':
        if (pt >= 2.3) setPhase('release');
        break;
      case 'release': {
        const k = easeInOut(clamp(pt / 0.8));
        pipe.x = P_WORK.x + 60 * k;
        lift = 18 * k;
        if (pt >= 0.8) setPhase('fly');
        break;
      }
      case 'fly':
        flyK = clamp(pt / 1.9);
        if (pt >= 1.9) { land(); setPhase('rest'); }
        break;
      case 'rest':
        if (pt >= 1.4) { pipeFrom = pipe.x; setPhase('gatherIn'); }
        break;
    }
    if (phase === 'gather' || phase === 'gatherOut' || phase === 'work') computeWorkSlices(workSl, G, pipe.x, pipe.y);

    // 炉の中のガラスのかけら
    for (let i = chunks.length - 1; i >= 0; i--) {
      const ch = chunks[i];
      if (ch.delay > 0) { ch.delay -= dt; continue; }
      if (!ch.landed) {
        ch.vy += 900 * dt; ch.y += ch.vy * dt;
        if (ch.y >= ch.ty) { ch.y = ch.ty; ch.landed = true; fRipples.push({ x: ch.x, y: ch.ty + 2, t: 0, s: 1 }); }
      } else {
        ch.h += dt / 21;
        if (ch.h >= 1) { chunks.splice(i, 1); fRipples.push({ x: ch.x, y: ch.ty + 3, t: 0, s: 0.7 }); }
      }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy += 700 * dt; d.y += d.vy * dt;
      if (d.y >= POOL_Y) { drops.splice(i, 1); fRipples.push({ x: d.x, y: POOL_Y + 2, t: 0, s: 1.2 }); }
    }
    for (let i = fRipples.length - 1; i >= 0; i--) { fRipples[i].t += dt; if (fRipples[i].t > 1.2) fRipples.splice(i, 1); }

    // 棚
    for (const it of shelf) {
      it.wv += (-90 * it.wob - 4 * it.wv) * dt; it.wob += it.wv * dt;
      if (it.wob > 0.25) it.wob = 0.25; else if (it.wob < -0.25) it.wob = -0.25;
      it.land = Math.min(1, it.land + dt / 0.5);
      if (!it.sp) it.sp = buildShelfSprite(it);
    }
    if (replaceItem && phase === 'fly') replaceItem.fade = 1 - smooth(0.05, 0.6, flyK);

    // きらめき（一度にひとつずつ）
    for (let i = glints.length - 1; i >= 0; i--) { glints[i].t += dt; if (glints[i].t > glints[i].life) glints.splice(i, 1); }
    const quietPhase = !(phase === 'cool' || phase === 'hold' || phase === 'release' || phase === 'fly');
    glintTimer -= dt;
    if (glintTimer <= 0) {
      const idle = T - lastInput;
      glintTimer = idle > 6 ? rand(1.2, 2.4) : rand(2.5, 4.5);
      if (quietPhase && shelf.length && glints.length === 0) {
        let best = null, bw = -1;
        for (const it of shelf) {
          if (!it.sp) continue;
          const p = slotPos(it.slot);
          const w = (0.15 + Math.exp(-Math.pow((p.x - sunX) / 95, 2))) * Math.random();
          if (w > bw) { bw = w; best = it; }
        }
        if (best) {
          const p = slotPos(best.slot);
          addGlint(p.x + best.sp.hl.hx, p.y - best.sp.H + best.sp.hl.hy, rand(0.55, 0.85), 0.9);
          if (idle > 8) SFX.glint();
        }
      }
    }
    for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].t += dt; if (ripples[i].t > 0.6) ripples.splice(i, 1); }
    while (trail.length && T - trail[0].t > 0.45) trail.shift();

    // ほこり
    for (const d of dust) {
      d.ph += dt * 0.3 * d.sp;
      d.x += (Math.sin(d.ph * 1.3) * 4 - 2) * dt * d.sp;
      d.y += (Math.cos(d.ph) * 3 + 2.2) * dt * d.sp;
      if (d.y > 780) { d.y = 60; d.x = 300 + Math.random() * 860; }
      if (d.x < 260) d.x = 1150;
    }

    // 音の環境
    const gatherBoost = (phase === 'gather' ? 1 : phase === 'gatherIn' ? smooth(0.5, 1.7, pt) : phase === 'gatherOut' ? 1 - smooth(0, 1.5, pt) : 0);
    audioParams(0.04 + 0.06 * gatherBoost + 0.05 * furnFlare, phase === 'work' || phase === 'rest' ? 0.045 * clamp(Math.abs(pipe.omega) / 7) : 0);
  }

  function gobPhysics(dt) {
    const soft = 0.45 + 0.55 * clamp((G.heat - 0.6) / 0.3);
    G.Rv += (70 * (G.Rt - G.R) - 9 * G.Rv) * dt; G.R += G.Rv * dt;
    G.wv += (-150 * G.wob - 5.5 * G.wv) * dt; G.wob += G.wv * dt;
    const m = Math.hypot(G.dy, G.dz);
    G.dy += 0.3 * soft * Math.max(0, 1 - m) * dt;
    const a = pipe.omega * dt, ca = Math.cos(a), sa = Math.sin(a);
    const ny = G.dy * ca - G.dz * sa, nz = G.dy * sa + G.dz * ca;
    G.dy = ny; G.dz = nz;
    const spinF = clamp(Math.abs(pipe.omega) / 5);
    const damp = Math.exp(-0.17 * Math.abs(pipe.omega) * soft * dt);
    G.dy *= damp; G.dz *= damp;
    G.S += (0.034 * soft * Math.max(0, G.dy) - 0.06 * spinF * soft * (G.S - 1)) * dt;
    G.S = clamp(G.S, 1, 1.7);
    G.asym += (0.08 * soft * Math.max(0, G.dy) * (1 - G.asym) - 0.12 * spinF * soft * G.asym) * dt;
    G.asym = clamp(G.asym);
  }

  // ---------------------------------------------------------------- draw
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    baseTransform(ctx);
    ctx.drawImage(winOut, WIN.x0, WIN.y0, WIN.x1 - WIN.x0, WIN.y1 - WIN.y0);
    drawClouds(ctx);
    drawSunBehind(ctx);
    drawFurnaceInterior(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    baseTransform(ctx);
    drawFloorLight(ctx);
    drawFurnaceGlow(ctx);
    drawShelf(ctx);
    drawRollers(ctx);
    drawPipeAndGob(ctx);
    drawFlying(ctx);
    drawRays(ctx);
    drawDust(ctx);
    drawGlints(ctx);
    drawTrail(ctx);
    drawRipples(ctx);
    drawHint(ctx);
    if (fadeIn > 0) {
      ctx.fillStyle = 'rgba(255,250,242,' + fadeIn.toFixed(3) + ')';
      ctx.fillRect(VL, VT, VR - VL, VB - VT);
    }
  }

  function drawClouds(c) {
    const span = WIN.x1 - WIN.x0 + 460;
    const defs = [[0, 46, 0.9, 0], [260, 120, 0.75, 1], [520, 210, 0.6, 0]];
    for (const [off, y, a, k] of defs) {
      const x = WIN.x1 + 40 - ((T * 6 + off) % span);
      c.globalAlpha = a;
      c.drawImage(cloudSp[k], x - 110, y - 40, 220, 85);
    }
    c.globalAlpha = 1;
  }
  function drawSunBehind(c) {
    c.save(); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.55 * sunI;
    c.drawImage(glowSun, sunX - 230, 70 - 230, 460, 460);
    c.restore();
  }

  function drawFurnaceInterior(c) {
    const { mx, my, rx, ry } = FUR;
    const fl = furnFlick + furnFlare * 0.25;
    const g = c.createRadialGradient(mx + 12, my - 22, 4, mx, my, ry * 1.08);
    g.addColorStop(0, '#fffbe8'); g.addColorStop(0.32, '#ffe09a'); g.addColorStop(0.7, '#ffa040'); g.addColorStop(1, '#e05e1c');
    c.fillStyle = g; c.fillRect(mx - rx - 3, my - ry - 3, rx * 2 + 6, ry * 2 + 6);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) {
      const ph = T * 1.4 + k * 1.7;
      const x = mx - 52 + k * 26 + Math.sin(ph) * 6;
      const h = (70 + 26 * Math.sin(ph * 1.7 + k)) * fl;
      c.fillStyle = 'rgba(255,236,170,' + (0.16 * fl).toFixed(3) + ')';
      c.beginPath(); c.moveTo(x - 15, my + 40);
      c.quadraticCurveTo(x - 10, my + 40 - h * 0.6, x + Math.sin(ph * 2.3) * 9, my + 40 - h);
      c.quadraticCurveTo(x + 10, my + 40 - h * 0.6, x + 15, my + 40);
      c.closePath(); c.fill();
    }
    c.globalAlpha = 0.18 * (fl - 0.8) * 4;
    c.fillStyle = '#fff3d0'; c.fillRect(mx - rx, my - ry, rx * 2, ry * 2);
    c.restore();
    // るつぼ
    const py = POOL_Y - poolDip * 4;
    c.fillStyle = '#b85a26'; c.beginPath(); c.ellipse(mx, py, 66, 17, 0, 0, TAU); c.fill();
    const pg = c.createRadialGradient(mx - 10, py - 3, 2, mx, py, 60);
    pg.addColorStop(0, '#fffbe0'); pg.addColorStop(0.5, '#ffd37a'); pg.addColorStop(1, '#ff8e2e');
    c.fillStyle = pg; c.beginPath(); c.ellipse(mx, py + 1, 58, 12.5, 0, 0, TAU); c.fill();
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const sx = mx - 30 + ((T * 9 + k * 23) % 60);
      c.fillStyle = 'rgba(255,255,230,0.22)';
      c.beginPath(); c.ellipse(sx, py + Math.sin(T + k) * 2, 12, 2, 0, 0, TAU); c.fill();
    }
    c.restore();
    for (const r of fRipples) {
      const k = r.t / 1.2;
      c.strokeStyle = 'rgba(255,255,235,' + (0.7 * (1 - k)).toFixed(3) + ')';
      c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(r.x, r.y, (4 + 18 * k) * r.s, (1.2 + 4 * k) * r.s, 0, 0, TAU); c.stroke();
    }
    for (const ch of chunks) {
      if (ch.delay > 0) continue;
      drawChunk(c, ch);
    }
    for (const d of drops) {
      c.fillStyle = '#ffd27a'; c.beginPath(); c.ellipse(d.x, d.y, 3, 4.5, 0, 0, TAU); c.fill();
    }
    // るつぼの手前の縁
    c.beginPath(); c.ellipse(mx, py, 66, 17, 0, 0, Math.PI);
    c.lineTo(mx - 66, my + ry + 6); c.lineTo(mx + 66, my + ry + 6); c.closePath();
    const fg = c.createLinearGradient(0, py, 0, my + ry);
    fg.addColorStop(0, '#e08040'); fg.addColorStop(1, '#a6461c');
    c.fillStyle = fg; c.fill();
    c.strokeStyle = 'rgba(255,225,170,0.65)'; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(mx, py, 66, 17, 0, 0.05 * Math.PI, 0.95 * Math.PI); c.stroke();
  }
  function chunkColor(ch) {
    const h = ch.h;
    if (h < 0.3) return mix(ch.tint, [190, 50, 25], smooth(0.04, 0.3, h));
    return heatRGB(0.3 + 0.62 * smooth(0.3, 1, h));
  }
  function drawChunk(c, ch) {
    const m = smooth(0.55, 1, ch.h);
    const a = 1 - smooth(0.86, 1, ch.h);
    const col = chunkColor(ch);
    c.save();
    c.translate(ch.x, ch.y + 3 * m - ch.sz * 0.35 * (1 - m));
    c.scale(1 + 0.7 * m, 1 - 0.72 * m);
    c.rotate(ch.rot * (1 - m));
    c.beginPath();
    for (let v = 0; v < 6; v++) {
      const ang = v / 6 * TAU, r = ch.sz * ch.verts[v];
      if (v === 0) c.moveTo(Math.cos(ang) * r, Math.sin(ang) * r); else c.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    c.closePath();
    c.fillStyle = rgba(col, a); c.fill();
    if (ch.h < 0.25) {
      c.strokeStyle = rgba(mix(ch.tint, [0, 0, 0], 0.4), 0.7 * a); c.lineWidth = 1.2; c.stroke();
      c.fillStyle = 'rgba(255,255,255,' + (0.7 * (1 - ch.h * 4)).toFixed(3) + ')';
      c.beginPath(); c.arc(-ch.sz * 0.3, -ch.sz * 0.3, ch.sz * 0.25, 0, TAU); c.fill();
    }
    c.restore();
  }

  function drawFurnaceGlow(c) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const fl = furnFlick + furnFlare * 0.4;
    c.globalAlpha = 0.3 * fl;
    c.drawImage(glowOrange, FUR.mx - 250, FUR.my - 250, 500, 500);
    c.globalAlpha = 0.18 * fl;
    c.drawImage(glowOrange, FUR.mx - 120, FLOOR_Y + 10, 420, 110);
    c.restore();
  }

  function drawFloorLight(c) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const D = { x: -0.58, y: 0.815 };
    c.fillStyle = 'rgba(255,240,205,' + (0.10 * sunI).toFixed(3) + ')';
    const beams = [[WIN.x0 + 20, 110], [WIN.x0 + 160, 60], [980, 100], [1100, 48]];
    for (const [bx, w] of beams) {
      const ox = bx + sunShift, oy = WIN.y0 + 20;
      const t0 = (FLOOR_Y + 8 - oy) / D.y, t1 = (VB - oy) / D.y;
      const xa = ox + D.x * t0, xb = ox + D.x * t1;
      c.beginPath();
      c.moveTo(xa, FLOOR_Y + 8); c.lineTo(xa + w, FLOOR_Y + 8); c.lineTo(xb + w * 1.4, VB); c.lineTo(xb, VB); c.closePath(); c.fill();
    }
    c.restore();
  }

  function drawRays(c) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const D = { x: -0.58, y: 0.815 }, L = 1000;
    const beams = [[WIN.x0 + 20, 110], [WIN.x0 + 160, 60], [980, 100], [1100, 48]];
    for (const [bx, w] of beams) {
      const ox = bx + sunShift, oy = WIN.y0 + 20;
      const g = c.createLinearGradient(ox, oy, ox + D.x * L, oy + D.y * L);
      g.addColorStop(0, 'rgba(255,246,225,0)');
      g.addColorStop(0.3, 'rgba(255,246,225,' + (0.075 * sunI).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,246,225,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(ox, oy); c.lineTo(ox + w, oy); c.lineTo(ox + w * 1.3 + D.x * L, oy + D.y * L); c.lineTo(ox + D.x * L, oy + D.y * L);
      c.closePath(); c.fill();
    }
    c.restore();
  }
  function beamMask(x, y) {
    const D = { x: -0.58, y: 0.815 };
    const beams = [[WIN.x0 + 20, 110], [WIN.x0 + 160, 60], [980, 100], [1100, 48]];
    let m = 0;
    for (const [bx, w] of beams) {
      const ox = bx + sunShift, oy = WIN.y0 + 20;
      const t = (y - oy) / D.y;
      if (t < 0) continue;
      const a = x - ox - t * D.x;
      const ww = w * (1 + 0.3 * t / 1000);
      if (a > 0 && a < ww) m = Math.max(m, Math.sin(a / ww * Math.PI) * clamp(1 - t / 1000) * smooth(0, 250, t));
    }
    return m;
  }
  function drawDust(c) {
    c.fillStyle = '#fff6dc';
    for (const d of dust) {
      const m = beamMask(d.x, d.y);
      if (m < 0.03) continue;
      c.globalAlpha = 0.75 * m * sunI * (0.6 + 0.4 * Math.sin(d.ph * 3));
      c.beginPath(); c.arc(d.x, d.y, d.r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }

  function drawShelf(c) {
    for (const it of shelf) {
      if (!it.sp) continue;
      const p = slotPos(it.slot), sp = it.sp;
      const near = Math.exp(-Math.pow((p.x - sunX) / 110, 2));
      const a = it.fade * smooth(0, 0.25, it.land);
      // 色のついた光（コースティクス）
      c.save(); c.globalCompositeOperation = 'lighter';
      c.globalAlpha = a * (0.3 + 0.45 * near) * sunI;
      const T0 = TINTS[it.tint % TINTS.length];
      c.fillStyle = rgba(mix(T0, [255, 255, 255], 0.25), 0.85);
      c.beginPath(); c.ellipse(p.x - 6, p.y + 2, sp.maxR * 1.05, 4.2, 0, 0, TAU); c.fill();
      c.restore();
      c.save();
      c.translate(p.x, p.y);
      if (it.wob) c.rotate(it.wob);
      const bounce = it.land < 1 ? Math.sin(it.land * Math.PI) * 0.07 : 0;
      c.scale(1 + bounce * 0.5, 1 - bounce);
      c.globalAlpha = a;
      c.drawImage(sp.cv, sp.x, sp.y - sp.H, sp.w, sp.h);
      if (near > 0.05) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = a * 0.28 * near * sunI;
        c.drawImage(sp.cv, sp.x, sp.y - sp.H, sp.w, sp.h);
      }
      c.restore();
    }
  }

  function drawRollers(c) {
    for (const sx of STANDS) {
      for (const d of [-9, 9]) {
        const x = sx + d, y = pipe.y + PIPE_R + 8;
        c.fillStyle = '#7b838c'; c.beginPath(); c.arc(x, y, 8.5, 0, TAU); c.fill();
        c.strokeStyle = '#3c4249'; c.lineWidth = 1.5; c.stroke();
        const a = -pipe.ang * (PIPE_R / 8.5);
        c.strokeStyle = 'rgba(30,34,38,0.7)'; c.lineWidth = 1.6;
        c.beginPath();
        for (let k = 0; k < 3; k++) { const aa = a + k * TAU / 3; c.moveTo(x, y); c.lineTo(x + Math.cos(aa) * 7, y + Math.sin(aa) * 7); }
        c.stroke();
        c.fillStyle = '#c5ccd2'; c.beginPath(); c.arc(x, y, 2, 0, TAU); c.fill();
      }
    }
  }

  function drawPipe(c, x, y, hot) {
    const r = PIPE_R;
    const x1 = Math.min(x + PIPE_LEN, VR + 10);
    const g = c.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, '#8d959e'); g.addColorStop(0.3, '#eef2f5'); g.addColorStop(0.55, '#a9b1ba'); g.addColorStop(1, '#4a5058');
    c.fillStyle = g; c.fillRect(x, y - r, x1 - x, r * 2);
    if (hot > 0) {
      const tg = c.createLinearGradient(x, 0, x + 80, 0);
      tg.addColorStop(0, 'rgba(255,120,40,' + (0.6 * hot).toFixed(3) + ')');
      tg.addColorStop(0.45, 'rgba(110,80,170,' + (0.25 * hot).toFixed(3) + ')');
      tg.addColorStop(1, 'rgba(110,80,170,0)');
      c.fillStyle = tg; c.fillRect(x, y - r, 80, r * 2);
    }
    const gx0 = x + 200, gx1 = x + 330, gr = r + 3.5;
    if (gx0 < VR + 10) {
      const gg = c.createLinearGradient(0, y - gr, 0, y + gr);
      gg.addColorStop(0, '#6b4a2e'); gg.addColorStop(0.3, '#c0915f'); gg.addColorStop(1, '#3e2a1a');
      c.fillStyle = gg; c.beginPath(); rrect(c, gx0, y - gr, gx1 - gx0, gr * 2, 4); c.fill();
      c.save(); c.clip();
      c.strokeStyle = 'rgba(40,24,10,0.5)'; c.lineWidth = 3.2;
      const ph = ((pipe.ang * 9) % 16 + 16) % 16;
      c.beginPath();
      for (let sx = gx0 - 16 + ph; sx < gx1 + 16; sx += 16) { c.moveTo(sx, y - gr); c.lineTo(sx + 9, y + gr); }
      c.stroke();
      c.restore();
    }
    const mx0 = x + PIPE_LEN - 34;
    if (mx0 < VR + 10) {
      c.fillStyle = '#c9a24a'; c.beginPath(); rrect(c, mx0, y - r - 1.5, 34, r * 2 + 3, 3); c.fill();
    }
  }

  function drawPipeAndGob(c) {
    const gatherish = phase === 'gatherIn' || phase === 'gather' || phase === 'gatherOut';
    const clipOn = gatherish && pipe.x < FUR.x1 + 200;
    if (clipOn) {
      c.save();
      c.beginPath();
      c.rect(FUR.mx + 4, VT, VR - FUR.mx, VB - VT);
      c.ellipse(FUR.mx, FUR.my, FUR.rx - 2, FUR.ry - 2, 0, 0, TAU);
      c.clip();
    }
    const hasGob = phase === 'gather' || phase === 'gatherOut' || phase === 'work' || phase === 'cool' || phase === 'hold';
    const hot = hasGob ? (phase === 'cool' ? 1 - coolP : phase === 'hold' ? 0 : 1) : 0;
    drawPipe(c, pipe.x, pipe.y, hot);
    if (phase === 'gatherOut' && pt < 0.55) drawThread(c);
    if (phase === 'gather' || phase === 'gatherOut' || phase === 'work') {
      drawHot(c, workSl, G.heat, 0, 1);
    } else if (phase === 'cool') {
      c.globalAlpha = smooth(0.1, 0.72, coolP);
      c.drawImage(coldSprite.cv, coldSprite.x, coldSprite.y, coldSprite.w, coldSprite.h);
      c.globalAlpha = 1;
      drawHot(c, frozenSl, G.heat, coolP, 1);
    } else if (phase === 'hold') {
      c.drawImage(coldSprite.cv, coldSprite.x, coldSprite.y, coldSprite.w, coldSprite.h);
      drawShine(c, frozenSl, clamp(pt / 1.4));
    } else if (phase === 'release') {
      c.drawImage(coldSprite.cv, coldSprite.x, coldSprite.y - lift, coldSprite.w, coldSprite.h);
    }
    if (clipOn) c.restore();
    // 熱いガラスの光
    let glowF = 0, sl = workSl;
    if (phase === 'work') glowF = 0.75 + 0.25 * clamp((G.heat - 0.6) / 0.3);
    else if (phase === 'gatherOut') glowF = smooth(0.2, 1.4, pt);
    else if (phase === 'cool') { glowF = 1 - smooth(0, 0.62, coolP); sl = frozenSl; }
    if (glowF > 0.01) drawHotGlow(c, sl, glowF);
  }

  function drawThread(c) {
    const k = pt / 0.55;
    const sl = workSl;
    let lx = sl.cx[0], ly = sl.cy[0], best = -1e9;
    for (let i = 0; i < sl.n; i++) { const y = sl.cy[i] - sl.ny[i] * sl.r[i]; if (y > best) { best = y; lx = sl.cx[i] - sl.nx[i] * sl.r[i]; ly = y; } }
    const ex = FUR.mx + 6, ey = POOL_Y;
    c.strokeStyle = rgba(heatRGB(0.85), 0.95);
    c.lineWidth = lerp(7, 2, k);
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(lx, ly - 4); c.quadraticCurveTo((lx + ex) / 2, Math.max(ly, ey) + 14 * k, ex, ey); c.stroke();
  }

  function drawHot(c, sl, heat, cp, tA) {
    const n = sl.n, bi = sl.bi, M = Math.max(4, sl.maxR);
    const bx = sl.cx[bi], by = sl.cy[bi];
    let Rg = M;
    for (let i = 0; i < n; i += 3) { const d = Math.hypot(sl.cx[i] - bx, sl.cy[i] - by) + sl.r[i]; if (d > Rg) Rg = d; }
    const g = c.createRadialGradient(bx - M * 0.15, by - M * 0.2, M * 0.05, bx, by, Rg);
    const Tq = cp > 0 ? lerp(1.5, -0.4, cp) : 2;
    for (let k = 0; k < 5; k++) {
      const s = k / 4;
      const a = clamp((Tq - s * 0.8) / 0.4);
      const hh = heat * (0.4 + 0.6 * a) - s * 0.26;
      g.addColorStop(s, rgba(heatRGB(hh), a * tA));
    }
    pathOutline(c, sl, sl.r);
    c.fillStyle = g; c.fill();
    const vis = clamp((Tq - 0.4) / 0.4) * tA;
    if (vis <= 0.01) return;
    // 中の泡（ふくらみ） 吹くほど見えてくる
    const bubV = vis * smooth(0.02, 0.35, clamp((M - R0 * 0.95) / (RMAX - R0)));
    if (bubV > 0.01 && pathCavity(c, sl, true)) {
      c.fillStyle = 'rgba(150,35,0,' + (0.16 * bubV).toFixed(3) + ')'; c.fill();
      c.strokeStyle = 'rgba(255,236,170,' + (0.2 * bubV).toFixed(3) + ')'; c.lineWidth = 2.5; c.stroke();
    }
    // 回転のすじ（回しているときだけ見える）
    c.lineCap = 'round';
    const spinVis = vis * (0.15 + 0.85 * clamp(Math.abs(pipe.omega) / 3));
    for (let k = 0; k < 6; k++) {
      const a = pipe.ang + k * Math.PI / 3 + 0.4;
      const dep = Math.sin(a);
      if (dep <= 0.05) continue;
      const v = Math.cos(a);
      c.beginPath();
      let first = true;
      for (let i = Math.floor(n * 0.16); i < n * 0.86; i += 2) {
        const rr = sl.r[i] * 0.95 * v;
        const x = sl.cx[i] + sl.nx[i] * rr, y = sl.cy[i] + sl.ny[i] * rr;
        if (first) { c.moveTo(x, y); first = false; } else c.lineTo(x, y);
      }
      if (k % 2) { c.strokeStyle = 'rgba(170,45,0,' + (0.2 * dep * spinVis).toFixed(3) + ')'; c.lineWidth = 4 + 5 * dep; }
      else { c.strokeStyle = 'rgba(255,250,225,' + (0.45 * dep * spinVis).toFixed(3) + ')'; c.lineWidth = 3 + 5 * dep; }
      c.stroke();
    }
    // 小さな気泡
    for (let k = 0; k < 4; k++) {
      const i = Math.floor(n * (0.3 + k * 0.14));
      const a = pipe.ang + k * 1.9 + 0.7;
      const dep = Math.sin(a);
      if (dep <= 0.1) continue;
      const rr = sl.r[i] * 0.8 * Math.cos(a);
      c.fillStyle = 'rgba(255,255,235,' + (0.55 * dep * vis).toFixed(3) + ')';
      c.beginPath(); c.arc(sl.cx[i] + sl.nx[i] * rr, sl.cy[i] + sl.ny[i] * rr, 1.6 + dep * 1.6, 0, TAU); c.fill();
    }
    // つや
    const sg = (sl.nx[bi] * LIGHT.x + sl.ny[bi] * LIGHT.y) >= 0 ? 1 : -1;
    c.beginPath();
    const i0 = Math.floor(n * 0.34), i1 = Math.floor(n * 0.56);
    for (let i = i0; i <= i1; i++) {
      const x = sl.cx[i] + sl.nx[i] * sl.r[i] * 0.66 * sg, y = sl.cy[i] + sl.ny[i] * sl.r[i] * 0.66 * sg;
      if (i === i0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(255,255,240,' + (0.16 * vis).toFixed(3) + ')'; c.lineWidth = Math.max(6, M * 0.2); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,' + (0.32 * vis).toFixed(3) + ')'; c.lineWidth = Math.max(2, M * 0.06); c.stroke();
  }

  function drawHotGlow(c, sl, f) {
    const bi = sl.bi, M = Math.max(10, sl.maxR);
    const bx = sl.cx[bi], by = sl.cy[bi];
    c.save(); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.34 * f;
    const r1 = M * 2.5;
    c.drawImage(glowOrange, bx - r1, by - r1, r1 * 2, r1 * 2);
    c.globalAlpha = 0.11 * f;
    c.drawImage(glowOrange, bx - 470, by - 430, 940, 860);
    c.globalAlpha = 0.32 * f;
    c.drawImage(glowOrange, bx - 240, FLOOR_Y + 30, 480, 100);
    c.restore();
  }

  function drawShine(c, sl, k) {
    if (k <= 0 || k >= 1) return;
    const b = slBBox(sl, 0);
    c.save();
    pathOutline(c, sl, sl.r); c.clip();
    c.globalCompositeOperation = 'lighter';
    const x = lerp(b.x0 - 80, b.x1 + 80, k);
    const g = c.createLinearGradient(x - 50, b.y0, x + 50, b.y1);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(x - 40, b.y0 - 20); c.lineTo(x + 20, b.y0 - 20); c.lineTo(x - 20, b.y1 + 20); c.lineTo(x - 80, b.y1 + 20); c.closePath(); c.fill();
    c.restore();
  }

  function drawFlying(c) {
    if (phase !== 'fly' || !coldSprite || !flyShelfSp) return;
    const k = flyK, e = easeInOut(k);
    const ws = coldSprite, ss = flyShelfSp;
    const p = slotPos(flySlot);
    const sx = ws.cx, sy = ws.cy - lift;
    const ycl = (ss.y + ss.y + ss.h) / 2;
    const ex = p.x, ey = p.y - ss.H + ycl;
    const cxp = lerp(sx, ex, 0.5), cyp = Math.min(sy, ey) - 170;
    const x = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * cxp + e * e * ex;
    const y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * cyp + e * e * ey;
    const rot = lerp(0, -Math.PI / 2, e);
    const sShelf = ss.s || 0.36;
    const scl = lerp(1, sShelf, e);
    const aS = smooth(0.35, 0.78, k);
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(scl, scl);
    c.globalAlpha = 1 - aS;
    c.drawImage(ws.cv, ws.x - ws.cx, ws.y - ws.cy, ws.w, ws.h);
    c.restore();
    c.save(); c.translate(x, y); c.rotate(rot + Math.PI / 2); c.scale(scl / sShelf, scl / sShelf);
    c.globalAlpha = aS;
    c.drawImage(ss.cv, ss.x, ss.y - ycl, ss.w, ss.h);
    c.restore();
  }

  function drawGlints(c) {
    if (!glints.length) return;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const g of glints) {
      if (g.t < 0) continue;
      const k = g.t / g.life;
      const s = Math.sin(k * Math.PI) * g.s * 44;
      c.save(); c.translate(g.x, g.y); c.rotate(g.rot + k * 0.6);
      c.globalAlpha = Math.sin(k * Math.PI);
      c.drawImage(starSp, -s, -s, s * 2, s * 2);
      c.restore();
    }
    c.restore();
  }
  function drawTrail(c) {
    if (trail.length < 2) return;
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      if (b.t - a.t > 0.12) continue;
      const age = T - b.t;
      c.strokeStyle = 'rgba(255,255,255,' + (0.45 * (1 - age / 0.45)).toFixed(3) + ')';
      c.lineWidth = 16 * (1 - age / 0.45) + 2;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    c.restore();
  }
  function drawRipples(c) {
    for (const r of ripples) {
      const k = r.t / 0.6;
      c.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - k)).toFixed(3) + ')';
      c.lineWidth = 4 * (1 - k) + 1;
      c.beginPath(); c.arc(r.x, r.y, 12 + 40 * k, 0, TAU); c.stroke();
    }
  }

  // ---------------------------------------------------------------- hint (手のガイド)
  function handPath(c) {
    c.beginPath();
    rrect(c, -9, 0, 18, 54, 9);
    rrect(c, -15, 32, 50, 52, 16);
    c.ellipse(-15, 52, 8, 15, -0.5, 0, TAU);
  }
  function drawHand(c, x, y, a, press) {
    const s = press ? 1.08 : 1.2;
    c.save(); c.translate(x, y); c.rotate(-0.25); c.scale(s, s);
    c.globalAlpha = a * 0.25;
    c.translate(4, 6); handPath(c); c.fillStyle = '#5a4030'; c.fill(); c.translate(-4, -6);
    c.globalAlpha = a * 0.92;
    handPath(c); c.fillStyle = '#fffaf2'; c.fill();
    c.strokeStyle = 'rgba(150,115,90,0.55)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(9, 40); c.lineTo(9, 60); c.moveTo(21, 40); c.lineTo(21, 62); c.stroke();
    c.restore();
  }
  function drawHint(c) {
    if (phase !== 'work') return;
    const idle = T - lastInput;
    const first = store.nextId <= 4;
    const th = first ? 2.5 : 6;
    if (idle < th || pt < 1.5) return;
    const ht = (idle - th) % 10;
    const bi = workSl.bi;
    const bx = workSl.cx[bi], by = workSl.cy[bi];
    let a = 0, x = 0, y = 0, press = false;
    if (ht < 3.4) {
      a = smooth(0, 0.4, ht) * (1 - smooth(3.0, 3.4, ht));
      const ang = ht / 1.6 * TAU;
      const cx = bx + 20, cy = by + 40, R = 78;
      x = cx + Math.cos(ang) * R; y = cy + Math.sin(ang) * R;
      c.save(); c.lineCap = 'round';
      for (let j = 1; j < 14; j++) {
        const a0 = ang - j * 0.12, a1 = ang - (j - 1) * 0.12;
        c.strokeStyle = 'rgba(255,255,255,' + (0.5 * a * (1 - j / 14)).toFixed(3) + ')';
        c.lineWidth = 12 * (1 - j / 14) + 2;
        c.beginPath(); c.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R); c.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R); c.stroke();
      }
      c.restore();
    } else if (ht > 4.0 && ht < 6.0) {
      const k = ht - 4.0;
      a = smooth(0, 0.3, k) * (1 - smooth(1.7, 2.0, k));
      x = bx; y = by;
      const tk = k % 0.8;
      press = tk > 0.3 && tk < 0.5;
      if (tk > 0.3 && tk < 0.8) {
        const rk = (tk - 0.3) / 0.5;
        c.strokeStyle = 'rgba(255,255,255,' + (0.7 * a * (1 - rk)).toFixed(3) + ')';
        c.lineWidth = 4; c.beginPath(); c.arc(x, y, 12 + 34 * rk, 0, TAU); c.stroke();
      }
    } else return;
    if (a > 0.01) drawHand(c, x, y, a, press);
  }

  // ---------------------------------------------------------------- loop
  let lastTs = 0, perfAcc = 0, perfN = 0;
  function frame(ts) {
    let dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    if (!FIX_DPR && dt > 0 && dt < 0.25) {
      perfAcc += dt; perfN++;
      if (perfAcc > 3) {
        const avg = perfAcc / perfN;
        perfAcc = 0; perfN = 0;
        if (avg > 1 / 45 && dprCap > 1 && T > 4 && (window.devicePixelRatio || 1) > 1) { dprCap = Math.max(1, dprCap - 0.5); resize(); }
      }
    }
    dt = Math.min(0.05, Math.max(0, dt)) * SPEED;
    while (dt > 1e-6) { const h = Math.min(dt, 1 / 60); update(h); dt -= h; }
    render();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();
  setPhase('gather');
  requestAnimationFrame(frame);

  // テスト用（スクリーンショット撮影など）
  window.__d06 = {
    get phase() { return phase; }, get pt() { return pt; }, G, pipe,
    skip(p) { setPhase(p); },
    tap(x, y) { onTap(x, y); },
    get shelfCount() { return shelf.length; },
    get audio() { return AU.ctx ? AU.ctx.state : 'none'; },
    get dpr() { return dpr; },
  };
})();
