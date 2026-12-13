/* まるから まるへ とびうつり — 共通ユーティリティ */
(function () {
  'use strict';
  const D = (window.D = window.D || {});
  const TAU = (D.TAU = Math.PI * 2);

  D.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  D.lerp = (a, b, t) => a + (b - a) * t;
  D.smooth = (t) => { t = D.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  D.easeOut = (t) => { t = D.clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
  D.easeIn = (t) => { t = D.clamp(t, 0, 1); return t * t * t; };
  D.easeInOut = (t) => { t = D.clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  D.easeOutBack = (t) => {
    t = D.clamp(t, 0, 1);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  D.angDiff = (a, b) => {
    let d = (a - b) % TAU;
    if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
    return d;
  };
  D.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  D.canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  };
  D.hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  D.mix = (a, b, t) =>
    'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
    Math.round(a[2] + (b[2] - a[2]) * t) + ')';

  // 円の中を通る滑らかな閉曲線
  D.smoothClosed = function (g, pts) {
    const n = pts.length;
    g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    g.closePath();
  };

  // 画面全体で使う浮遊物
  D.fx = { seeds: [] };

  // ---------- スプライト ----------
  const S = (D.sprite = {});
  function radial(size, stops) {
    const c = D.canvas(size, size), g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach((s) => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }
  D.makeSprites = function () {
    S.soft = radial(64, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    S.shadow = radial(64, [[0, 'rgba(25,35,15,0.55)'], [0.5, 'rgba(25,35,15,0.3)'], [1, 'rgba(25,35,15,0)']]);
    S.glow = radial(64, [[0, 'rgba(255,252,215,1)'], [0.3, 'rgba(255,232,140,0.65)'], [1, 'rgba(255,214,90,0)']]);
    S.veil = radial(128, [[0, 'rgba(246,248,250,0.86)'], [0.72, 'rgba(242,246,249,0.8)'], [0.9, 'rgba(240,244,247,0.62)'], [1, 'rgba(240,244,247,0)']]);
    S.ring = radial(256, [[0, 'rgba(255,245,190,0)'], [0.8, 'rgba(255,245,190,0)'], [0.9, 'rgba(255,240,170,0.95)'], [1, 'rgba(255,236,160,0)']]);

    // きらきら星
    {
      const c = D.canvas(64, 64), g = c.getContext('2d');
      g.drawImage(S.glow, 8, 8, 48, 48);
      g.translate(32, 32);
      g.fillStyle = 'rgba(255,255,250,0.95)';
      for (let k = 0; k < 2; k++) {
        g.save();
        g.rotate(k * Math.PI / 4);
        const L = k === 0 ? 30 : 16, w = k === 0 ? 3.2 : 2.2;
        g.beginPath();
        g.moveTo(0, -L); g.quadraticCurveTo(w * 0.4, -w * 0.4, L, 0); g.quadraticCurveTo(w * 0.4, w * 0.4, 0, L);
        g.quadraticCurveTo(-w * 0.4, w * 0.4, -L, 0); g.quadraticCurveTo(-w * 0.4, -w * 0.4, 0, -L);
        g.fill();
        g.restore();
      }
      S.star = c;
    }
    // 雲の影
    {
      const w = 320, h = 200, c = D.canvas(w, h), g = c.getContext('2d');
      const r = D.rng(77);
      for (let i = 0; i < 9; i++) {
        const x = w * (0.22 + r() * 0.56), y = h * (0.3 + r() * 0.4), rr = h * (0.22 + r() * 0.22);
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, 'rgba(15,35,45,0.5)');
        gr.addColorStop(0.6, 'rgba(15,35,45,0.28)');
        gr.addColorStop(1, 'rgba(15,35,45,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      }
      S.cloud = c;
    }
    // たんぽぽの綿毛（丸）
    {
      const sz = 128, c = D.canvas(sz, sz), g = c.getContext('2d');
      const r = D.rng(55);
      g.translate(sz / 2, sz / 2);
      const Rr = sz * 0.46;
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath(); g.arc(0, 0, Rr * 0.95, 0, TAU); g.fill();
      g.lineCap = 'round';
      for (let i = 0; i < 150; i++) {
        const a = r() * TAU, z = r() * 2 - 1, rr = Math.sqrt(1 - z * z);
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        const L = Rr * (0.85 + r() * 0.15);
        g.strokeStyle = 'rgba(250,250,245,' + (0.35 + 0.4 * (z * 0.5 + 0.5)) + ')';
        g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(x * Rr * 0.15, y * Rr * 0.15); g.lineTo(x * L, y * L); g.stroke();
        // 先の冠毛
        g.fillStyle = 'rgba(255,255,255,' + (0.45 + 0.4 * (z * 0.5 + 0.5)) + ')';
        g.beginPath(); g.arc(x * L, y * L, 2.4 + r() * 1.4, 0, TAU); g.fill();
      }
      g.fillStyle = 'rgba(150,135,90,0.9)';
      g.beginPath(); g.arc(0, 0, Rr * 0.13, 0, TAU); g.fill();
      S.puff = c;
    }
    // 綿毛の種一つ
    {
      const w = 48, h = 64, c = D.canvas(w, h), g = c.getContext('2d');
      g.translate(w / 2, 18);
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 1.1;
      for (let i = 0; i < 15; i++) {
        const a = -Math.PI + (i / 14) * Math.PI;
        g.beginPath(); g.moveTo(0, 0);
        g.quadraticCurveTo(Math.cos(a) * 9, Math.sin(a) * 9 - 3, Math.cos(a) * 17, Math.sin(a) * 15 - 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath(); g.ellipse(0, -6, 17, 11, 0, Math.PI, TAU); g.fill();
      g.strokeStyle = 'rgba(240,238,225,0.95)';
      g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 30); g.stroke();
      g.fillStyle = '#8a6a3a';
      g.beginPath(); g.ellipse(0, 35, 2.2, 6, 0, 0, TAU); g.fill();
      S.seed = c;
    }
    // たんぽぽの花（正面）
    {
      const sz = 96, c = D.canvas(sz, sz), g = c.getContext('2d');
      const r = D.rng(66);
      g.translate(sz / 2, sz / 2);
      for (let layer = 0; layer < 3; layer++) {
        const n = 26 - layer * 5, L = sz * (0.46 - layer * 0.1);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + layer * 0.2 + r() * 0.08;
          g.save();
          g.rotate(a);
          const gr = g.createLinearGradient(0, 0, L, 0);
          gr.addColorStop(0, layer === 2 ? '#f0a800' : '#f7c400');
          gr.addColorStop(1, layer === 0 ? '#ffe45a' : '#ffd52a');
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(L * 0.5, -3.4, L, -1.6);
          g.lineTo(L * 1.02, 0); g.lineTo(L, 1.6);
          g.quadraticCurveTo(L * 0.5, 3.4, 0, 0);
          g.fill();
          g.restore();
        }
      }
      g.fillStyle = 'rgba(230,150,0,0.55)';
      g.beginPath(); g.arc(0, 0, sz * 0.08, 0, TAU); g.fill();
      S.dflower = c;
    }
    // 小さな虹（噴水）
    {
      const w = 160, h = 90, c = D.canvas(w, h), g = c.getContext('2d');
      const cx = w / 2, cy = h * 0.98, r1 = h * 0.62, r2 = h * 0.92;
      const gr = g.createRadialGradient(cx, cy, r1, cx, cy, r2);
      const cols = ['rgba(150,90,255,0)', 'rgba(150,90,255,0.7)', 'rgba(80,120,255,0.75)', 'rgba(60,200,255,0.7)',
        'rgba(80,220,110,0.75)', 'rgba(255,236,70,0.8)', 'rgba(255,160,50,0.8)', 'rgba(255,70,70,0.75)', 'rgba(255,70,70,0)'];
      cols.forEach((col, i) => gr.addColorStop(i / (cols.length - 1), col));
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      S.miniRainbow = c;
    }
  };
})();
