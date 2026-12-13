/* ぬりえ オルゴール — the room: sunny wall, drawing board, wooden table,
   watercolour palette, glass water jar, paint brush and the picture line
   with wooden clothes-pegs. Static parts are rendered once into layers. */
(function () {
  'use strict';
  const NM = (window.NM = window.NM || {});
  const S = (NM.scene = {});
  const TAU = Math.PI * 2;

  const LY = (NM.LAYOUT = {
    W: 1194, H: 834,
    PX: 40, PY: 214, PW: 784, PH: 588,
    BOARD: { x: 20, y: 194, w: 824, h: 632 },
    TABLE_X: 846, TABLE_Y: 204,
    TIN: { x: 884, y: 404, w: 282, h: 408 },
    PANS: [[958, 462], [1092, 462], [958, 556], [1092, 556], [958, 650], [1092, 650], [958, 744], [1092, 744]],
    JAR: { cx: 1024, x0: 964, x1: 1084, top: 220, bot: 392, wl: 250 },
    TW: 132, TH: 99,
    SLOT0: 104, SLOTD: 164, SLOTS: 7,
  });

  let SC = 1;
  S.setScale = function (s) { SC = s; };
  S.makeLayer = function (lx, ly, lw, lh, draw) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(lw * SC)); c.height = Math.max(1, Math.ceil(lh * SC));
    const g = c.getContext('2d');
    g.setTransform(SC, 0, 0, SC, -lx * SC, -ly * SC);
    draw(g);
    return { canvas: c, x: lx, y: ly, w: c.width / SC, h: c.height / SC };
  };
  S.blit = function (ctx, L) { ctx.drawImage(L.canvas, L.x, L.y, L.w, L.h); };

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  S.rr = rr;
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // seeded random for stable textures
  let seed = 7;
  function srnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  function woodGrain(g, x, y, w, h, base1, base2, lines, dark) {
    const gr = g.createLinearGradient(x, y, x + w * 0.3, y + h);
    gr.addColorStop(0, base1); gr.addColorStop(1, base2);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    for (let i = 0; i < lines; i++) {
      const yy = y + srnd() * h;
      const amp = 1 + srnd() * 4, fr = 0.004 + srnd() * 0.01, ph = srnd() * 10;
      g.strokeStyle = `rgba(${dark},${0.03 + srnd() * 0.09})`;
      g.lineWidth = 0.6 + srnd() * 2.2;
      g.beginPath();
      for (let xx = x - 10; xx <= x + w + 10; xx += 24) {
        const v = yy + Math.sin(xx * fr + ph) * amp + Math.sin(xx * fr * 3.1 + ph) * amp * 0.3;
        if (xx === x - 10) g.moveTo(xx, v); else g.lineTo(xx, v);
      }
      g.stroke();
    }
  }

  /* ---------- background: wall + table + board + palette ---------- */
  S.drawBackground = function (g, x0, y0, w, h) {
    seed = 11;
    // wall
    const wg = g.createLinearGradient(0, y0, 0, y0 + h);
    wg.addColorStop(0, '#f6eedf'); wg.addColorStop(1, '#efe3cd');
    g.fillStyle = wg; g.fillRect(x0, y0, w, h);
    for (let x = Math.floor(x0 / 34) * 34; x < x0 + w; x += 34) {
      g.fillStyle = 'rgba(206,186,150,0.10)'; g.fillRect(x, y0, 14, h);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 14, y0, 2, h);
    }
    // little sprig pattern on the wallpaper
    g.strokeStyle = 'rgba(176,150,112,0.16)'; g.lineWidth = 1.4;
    for (let yy = Math.floor(y0 / 60) * 60 + 30; yy < y0 + h; yy += 60) {
      for (let x = Math.floor(x0 / 68) * 68 + ((yy / 60) % 2 ? 0 : 34) + 24; x < x0 + w; x += 68) {
        g.beginPath(); g.moveTo(x, yy + 6); g.quadraticCurveTo(x + 2, yy, x - 2, yy - 7); g.stroke();
        g.beginPath(); g.ellipse(x - 4, yy - 2, 3, 1.6, -0.6, 0, TAU); g.stroke();
      }
    }
    const lg = g.createRadialGradient(120, -160, 60, 120, -160, 1500);
    lg.addColorStop(0, 'rgba(255,255,255,0.28)'); lg.addColorStop(1, 'rgba(110,80,50,0.10)');
    g.fillStyle = lg; g.fillRect(x0, y0, w, h);
    for (let i = 0; i < 3500; i++) {
      g.fillStyle = srnd() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(140,110,80,0.06)';
      g.fillRect(x0 + srnd() * w, y0 + srnd() * h, 1.3, 1.3);
    }

    // table (right)
    const TX = LY.TABLE_X, TY = LY.TABLE_Y;
    g.save();
    g.beginPath(); g.rect(TX - 60, TY, x0 + w - TX + 60, y0 + h - TY); g.clip();
    woodGrain(g, TX - 60, TY, x0 + w - TX + 60, y0 + h - TY, '#d4a26c', '#bd8350', 90, '110,60,25');
    const eg = g.createLinearGradient(0, TY, 0, TY + 26);
    eg.addColorStop(0, 'rgba(70,40,15,0.35)'); eg.addColorStop(1, 'rgba(70,40,15,0)');
    g.fillStyle = eg; g.fillRect(TX - 60, TY, x0 + w, 26);
    g.restore();
    g.fillStyle = 'rgba(255,235,200,0.35)'; g.fillRect(TX, TY - 2, x0 + w - TX, 2);

    // jar shadow on the table
    const J = LY.JAR;
    g.save();
    const js = g.createRadialGradient(J.cx + 34, J.bot + 2, 6, J.cx + 34, J.bot + 2, 96);
    js.addColorStop(0, 'rgba(80,45,15,0.28)'); js.addColorStop(1, 'rgba(80,45,15,0)');
    g.fillStyle = js; g.beginPath(); g.ellipse(J.cx + 34, J.bot + 2, 96, 18, 0, 0, TAU); g.fill();
    g.restore();

    // palette tin
    const T = LY.TIN;
    g.save();
    g.shadowColor = 'rgba(70,40,15,0.32)'; g.shadowBlur = 22 * SC; g.shadowOffsetX = 9 * SC; g.shadowOffsetY = 11 * SC;
    rr(g, T.x, T.y, T.w, T.h, 24); g.fillStyle = '#f4f3ee'; g.fill();
    g.restore();
    const tg = g.createLinearGradient(T.x, T.y, T.x + T.w, T.y + T.h);
    tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, '#e9e7e0');
    rr(g, T.x, T.y, T.w, T.h, 24); g.fillStyle = tg; g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(120,110,95,0.25)'; g.stroke();
    rr(g, T.x + 9, T.y + 9, T.w - 18, T.h - 18, 17); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.stroke();
    rr(g, T.x + 11, T.y + 11, T.w - 22, T.h - 22, 15); g.lineWidth = 1.2; g.strokeStyle = 'rgba(150,140,120,0.18)'; g.stroke();
    const PAL = NM.Paint.PAL;
    LY.PANS.forEach(([px, py], i) => {
      // well
      const wgr = g.createLinearGradient(0, py - 39, 0, py + 39);
      wgr.addColorStop(0, '#cfccc3'); wgr.addColorStop(0.35, '#ecebe5'); wgr.addColorStop(1, '#fafaf7');
      g.beginPath(); g.ellipse(px, py, 52, 40, 0, 0, TAU); g.fillStyle = wgr; g.fill();
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(120,110,95,0.22)'; g.stroke();
      // paint cake
      const c = PAL[i];
      g.beginPath(); g.ellipse(px, py + 3, 42, 31, 0, 0, TAU);
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fill();
      const cg = g.createRadialGradient(px - 12, py - 6, 4, px, py + 3, 46);
      cg.addColorStop(0, 'rgba(255,255,255,0.26)'); cg.addColorStop(0.6, 'rgba(255,255,255,0)'); cg.addColorStop(1, 'rgba(40,20,10,0.28)');
      g.fillStyle = cg; g.fill();
      g.save(); g.clip();
      g.strokeStyle = 'rgba(40,20,10,0.10)'; g.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        g.beginPath(); let x = px + rnd(-30, 30), y = py + rnd(-20, 22); g.moveTo(x, y);
        for (let s = 0; s < 4; s++) { x += rnd(-10, 10); y += rnd(-8, 8); g.lineTo(x, y); }
        g.stroke();
      }
      // a soft scooped hollow where the brush has been
      const hg = g.createRadialGradient(px + 4, py + 6, 2, px + 4, py + 6, 20);
      hg.addColorStop(0, 'rgba(40,20,10,0.16)'); hg.addColorStop(1, 'rgba(40,20,10,0)');
      g.fillStyle = hg; g.beginPath(); g.ellipse(px + 4, py + 6, 22, 15, 0, 0, TAU); g.fill();
      g.restore();
      g.beginPath(); g.ellipse(px, py + 3, 42, 31, 0, 0, TAU); g.lineWidth = 1.4; g.strokeStyle = 'rgba(40,20,10,0.22)'; g.stroke();
    });

    // drawing board (in front of the wall, beside the table)
    const B = LY.BOARD;
    g.save();
    g.shadowColor = 'rgba(70,45,20,0.38)'; g.shadowBlur = 28 * SC; g.shadowOffsetX = 12 * SC; g.shadowOffsetY = 12 * SC;
    rr(g, B.x, B.y, B.w, B.h, 10); g.fillStyle = '#d6b689'; g.fill();
    g.restore();
    g.save();
    rr(g, B.x, B.y, B.w, B.h, 10); g.clip();
    woodGrain(g, B.x, B.y, B.w, B.h, '#e4c69c', '#cfac7c', 80, '120,75,35');
    // a couple of knots
    for (const [kx, ky] of [[140, 780], [760, 240]]) {
      for (let k = 0; k < 4; k++) {
        g.beginPath(); g.ellipse(kx, ky, 8 + k * 6, 3 + k * 2.2, 0.05, 0, TAU);
        g.strokeStyle = `rgba(120,70,30,${0.16 - k * 0.03})`; g.lineWidth = 1.4; g.stroke();
      }
    }
    g.restore();
    rr(g, B.x + 1.5, B.y + 1.5, B.w - 3, B.h - 3, 9);
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,240,215,0.55)'; g.stroke();
    rr(g, B.x, B.y, B.w, B.h, 10); g.lineWidth = 1.5; g.strokeStyle = 'rgba(90,55,25,0.45)'; g.stroke();
  };

  /* ---------- paper ---------- */
  S.drawPaperTexture = function (g) {
    const { PX, PY, PW, PH } = LY;
    g.fillStyle = '#fdfcf7'; g.fillRect(PX, PY, PW, PH);
    // cold-press mottling
    const nc = document.createElement('canvas'); nc.width = 120; nc.height = 90;
    const ng = nc.getContext('2d'); const id = ng.createImageData(120, 90);
    for (let i = 0; i < id.data.length; i += 4) { const v = 150 + Math.random() * 105; id.data[i] = v; id.data[i + 1] = v; id.data[i + 2] = v - 6; id.data[i + 3] = 255; }
    ng.putImageData(id, 0, 0);
    g.save(); g.globalAlpha = 0.07; g.globalCompositeOperation = 'multiply';
    g.drawImage(nc, PX, PY, PW, PH);
    g.globalAlpha = 0.05; g.drawImage(nc, 30, 20, 60, 45, PX, PY, PW, PH);
    g.restore();
    const lg = g.createLinearGradient(PX, PY, PX + PW, PY + PH);
    lg.addColorStop(0, 'rgba(255,255,255,0.25)'); lg.addColorStop(1, 'rgba(150,120,90,0.06)');
    g.fillStyle = lg; g.fillRect(PX, PY, PW, PH);
  };
  S.grainPaper = function (L) {
    const g = L.canvas.getContext('2d');
    const w = L.canvas.width, h = L.canvas.height;
    const id = g.getImageData(0, 0, w, h); const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 9;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(id, 0, 0);
  };
  S.drawPaperShadow = function (g) {
    const { PX, PY, PW, PH } = LY;
    g.save();
    g.shadowColor = 'rgba(60,35,10,0.32)'; g.shadowBlur = 12 * SC; g.shadowOffsetX = 4 * SC; g.shadowOffsetY = 6 * SC;
    g.fillStyle = '#fff'; g.fillRect(PX, PY, PW, PH);
    g.globalCompositeOperation = 'destination-out';
    g.shadowColor = 'transparent'; g.fillRect(PX, PY, PW, PH);
    g.restore();
  };

  /* ---------- sunlight through the window ---------- */
  const PANES = [
    [[250, -30], [520, -30], [720, 214], [450, 214]],
    [[566, -30], [836, -30], [1036, 214], [766, 214]],
    [[882, -30], [1150, -30], [1350, 214], [1080, 214]],
  ];
  function panesPath(g, dx) {
    g.beginPath();
    for (const p of PANES) { g.moveTo(p[0][0] + dx, p[0][1]); for (let i = 1; i < 4; i++) g.lineTo(p[i][0] + dx, p[i][1]); g.closePath(); }
  }
  S.panesPath = panesPath;
  S.makeLight = function () {
    return S.makeLayer(100, -60, 1400, 300, (g) => {
      g.save();
      g.shadowColor = 'rgba(255,238,196,1)'; g.shadowBlur = 26 * SC; g.shadowOffsetX = -3000 * SC;
      g.translate(3000, 0);
      panesPath(g, 0); g.fillStyle = '#000'; g.fill();
      g.restore();
    });
  };
  S.makeLeaves = function () {
    seed = 5;
    return S.makeLayer(100, -60, 1400, 300, (g) => {
      g.save();
      g.shadowColor = 'rgba(70,80,40,1)'; g.shadowBlur = 9 * SC; g.shadowOffsetX = -3000 * SC;
      g.translate(3000, 0);
      g.fillStyle = '#000';
      for (let c = 0; c < 9; c++) {
        const cx = 260 + srnd() * 1000, cy = -20 + srnd() * 200;
        // a twig with leaves
        g.lineWidth = 2.5; g.strokeStyle = '#000';
        g.beginPath(); g.moveTo(cx - 70, cy - 40); g.quadraticCurveTo(cx - 20, cy, cx + 50, cy + 20); g.stroke();
        for (let k = 0; k < 9; k++) {
          const t = k / 8;
          const x = cx - 70 + 120 * t + (srnd() - 0.5) * 18, y = cy - 40 + 60 * t + (srnd() - 0.5) * 24;
          g.beginPath(); g.ellipse(x, y, 12 + srnd() * 8, 5 + srnd() * 3, srnd() * 3, 0, TAU); g.fill();
        }
      }
      g.restore();
    });
  };

  /* ---------- brush ---------- */
  S.drawBrush = function (g, x, y, ang, tip, load) {
    // shadow
    g.save();
    g.translate(x + 10, y + 14); g.rotate(ang);
    g.fillStyle = 'rgba(50,30,10,0.16)';
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(14, -8, 62, -6); g.lineTo(215, -4); g.lineTo(215, 4); g.lineTo(62, 6); g.quadraticCurveTo(14, 8, 0, 0); g.fill();
    g.restore();

    g.save();
    g.translate(x, y); g.rotate(ang);
    // handle
    const hg = g.createLinearGradient(0, -6, 0, 6);
    hg.addColorStop(0, '#f2c98f'); hg.addColorStop(0.45, '#d99a52'); hg.addColorStop(1, '#a8682c');
    g.fillStyle = hg;
    g.beginPath(); g.moveTo(60, -6); g.lineTo(206, -4); g.quadraticCurveTo(216, 0, 206, 4); g.lineTo(60, 6); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(64, -4.2, 136, 1.4);
    // ferrule
    const fg = g.createLinearGradient(0, -7, 0, 7);
    fg.addColorStop(0, '#80868d'); fg.addColorStop(0.35, '#f1f4f6'); fg.addColorStop(0.6, '#b7bdc3'); fg.addColorStop(1, '#6f757b');
    g.fillStyle = fg; g.fillRect(34, -7, 28, 14);
    g.fillStyle = 'rgba(60,60,60,0.35)'; g.fillRect(44, -7, 1.4, 14); g.fillRect(48, -7, 1.4, 14);
    // bristles
    const bg = g.createLinearGradient(0, 0, 36, 0);
    const tc = `rgb(${tip[0] | 0},${tip[1] | 0},${tip[2] | 0})`;
    bg.addColorStop(0, tc); bg.addColorStop(Math.max(0.05, 0.25 + 0.5 * load), tc); bg.addColorStop(1, '#c9a477');
    g.fillStyle = bg;
    g.beginPath(); g.moveTo(-1, 0); g.quadraticCurveTo(8, -8, 35, -6.5); g.lineTo(35, 6.5); g.quadraticCurveTo(8, 8, -1, 0); g.fill();
    g.strokeStyle = 'rgba(60,30,10,0.25)'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.ellipse(16, -3, 10, 1.4, -0.05, 0, TAU); g.fill();
    g.restore();
  };

  /* ---------- water jar ---------- */
  function jarPath(g, J, inset) {
    const x0 = J.x0 + inset, x1 = J.x1 - inset, top = J.top + 8, bot = J.bot - inset, r = 18;
    g.beginPath();
    g.moveTo(x0, top); g.lineTo(x0, bot - r); g.quadraticCurveTo(x0, bot, x0 + r, bot);
    g.lineTo(x1 - r, bot); g.quadraticCurveTo(x1, bot, x1, bot - r); g.lineTo(x1, top);
  }
  S.drawJar = function (g, jar, t) {
    const J = LY.JAR;
    const wl = J.wl + jar.slosh;
    // back of the glass
    jarPath(g, J, 0); g.closePath();
    g.fillStyle = 'rgba(225,238,242,0.30)'; g.fill();
    // water
    g.save();
    jarPath(g, J, 3); g.closePath(); g.clip();
    g.beginPath(); g.rect(J.x0, wl, J.x1 - J.x0, J.bot - wl + 4);
    const wg = g.createLinearGradient(J.x0, 0, J.x1, 0);
    wg.addColorStop(0, 'rgba(176,212,224,0.50)'); wg.addColorStop(0.5, 'rgba(214,236,242,0.34)'); wg.addColorStop(1, 'rgba(160,198,212,0.52)');
    g.fillStyle = wg; g.fill();
    if (jar.tintA > 0.002) { g.fillStyle = `rgba(${jar.tint[0] | 0},${jar.tint[1] | 0},${jar.tint[2] | 0},${Math.min(0.3, jar.tintA)})`; g.fill(); }
    g.clip();
    // sediment layers (paint that sank and piled up)
    let yb = J.bot - 3;
    for (let i = 0; i < jar.sed.length; i++) {
      const L = jar.sed[i];
      const th = L.th;
      g.fillStyle = `rgba(${L.c[0] | 0},${L.c[1] | 0},${L.c[2] | 0},0.85)`;
      g.beginPath();
      g.moveTo(J.x0, yb);
      for (let x = J.x0; x <= J.x1 + 1; x += 12) g.lineTo(x, yb - th - Math.sin(x * 0.12 + i) * Math.min(1.2, th * 0.6));
      g.lineTo(J.x1 + 2, yb); g.closePath(); g.fill();
      yb -= th;
    }
    // drifting colour clouds
    for (const p of jar.parts) {
      const spr = jar.sprites[p.c];
      g.globalAlpha = Math.max(0, Math.min(1, p.a));
      g.drawImage(spr, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    g.globalAlpha = 1;
    g.restore();
    // water surface
    g.beginPath(); g.ellipse(J.cx, wl, (J.x1 - J.x0) / 2 - 3, 7, 0, 0, TAU);
    g.fillStyle = 'rgba(235,246,250,0.55)'; g.fill();
    g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.stroke();
    for (const rp of jar.ripples) {
      g.beginPath(); g.ellipse(rp.x, wl, rp.r, rp.r * 0.16, 0, 0, TAU);
      g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - rp.k)})`; g.lineWidth = 1.2; g.stroke();
    }
    // glass
    jarPath(g, J, 0);
    g.lineWidth = 3; g.strokeStyle = 'rgba(150,180,190,0.55)'; g.stroke();
    jarPath(g, J, 4);
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(J.x0 + 10, J.top + 22, 6, J.bot - J.top - 52);
    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.fillRect(J.x0 + 20, J.top + 30, 3, J.bot - J.top - 80);
    g.fillRect(J.x1 - 16, J.top + 26, 4, J.bot - J.top - 60);
    // rim
    g.beginPath(); g.ellipse(J.cx, J.top + 8, (J.x1 - J.x0) / 2 + 2, 9, 0, 0, TAU);
    g.lineWidth = 4; g.strokeStyle = 'rgba(170,195,205,0.7)'; g.stroke();
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.stroke();
    g.fillStyle = 'rgba(160,190,200,0.35)';
    g.fillRect(J.x0, J.top + 14, J.x1 - J.x0, 3);
  };
  S.makeDyeSprite = function (c) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.9)`);
    gr.addColorStop(0.5, `rgba(${c[0]},${c[1]},${c[2]},0.45)`);
    gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return cv;
  };

  /* ---------- picture line (garland) ---------- */
  S.stringY = function (x, t) {
    const s = 96 + Math.sin(t * 0.5) * 6;
    const u = (x + 20) / 1234;
    return 22 + s * u * (1 - u);
  };
  S.drawString = function (g, t) {
    g.beginPath();
    for (let x = -20; x <= 1214; x += 26) { const y = S.stringY(x, t); if (x === -20) g.moveTo(x, y); else g.lineTo(x, y); }
    g.lineWidth = 2.6; g.strokeStyle = 'rgba(70,45,25,0.16)'; g.save(); g.translate(2, 5); g.stroke(); g.restore();
    g.strokeStyle = '#9a7a55'; g.stroke();
    g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,240,215,0.6)'; g.stroke();
  };
  S.drawPeg = function (g, x, y, ang) {
    g.save(); g.translate(x, y); g.rotate(ang || 0);
    g.fillStyle = 'rgba(60,35,15,0.18)'; rr(g, -5, -10, 14, 44, 4); g.fill();
    const wg = g.createLinearGradient(-7, 0, 7, 0);
    wg.addColorStop(0, '#c79a62'); wg.addColorStop(0.5, '#ecc88f'); wg.addColorStop(1, '#b8874e');
    g.fillStyle = wg;
    rr(g, -7, -14, 6.5, 42, 3); g.fill();
    rr(g, 0.5, -14, 6.5, 42, 3); g.fill();
    g.strokeStyle = 'rgba(90,55,25,0.45)'; g.lineWidth = 0.8;
    rr(g, -7, -14, 6.5, 42, 3); g.stroke(); rr(g, 0.5, -14, 6.5, 42, 3); g.stroke();
    g.fillStyle = '#9ba2a8'; g.fillRect(-8, 2, 16, 4);
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(-8, 2, 16, 1.2);
    g.restore();
  };

  /* ---------- binder clips holding the paper ---------- */
  S.drawClip = function (g, x, y, open) {
    g.save(); g.translate(x, y - open * 10);
    g.fillStyle = 'rgba(40,25,10,0.22)';
    g.beginPath(); g.moveTo(-28, -10); g.lineTo(28, -10); g.lineTo(32, 20); g.lineTo(-24, 20); g.closePath();
    g.save(); g.translate(5, 5); g.fill(); g.restore();
    const bg = g.createLinearGradient(0, -12, 0, 18);
    bg.addColorStop(0, '#4a4f57'); bg.addColorStop(0.4, '#23262b'); bg.addColorStop(1, '#121417');
    g.fillStyle = bg;
    g.beginPath(); g.moveTo(-28, -12); g.lineTo(28, -12); g.lineTo(30, 16); g.lineTo(-30, 16); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(-27, -11, 54, 3);
    // wire handles (two folded loops)
    const up = 30 - open * 12;
    for (const [sx, dx] of [[-1, -3], [1, 3]]) {
      g.save(); g.translate(dx, -12); g.rotate(sx * open * 0.35);
      g.beginPath();
      g.moveTo(sx * 22, 0); g.lineTo(sx * 17, -up + 5); g.quadraticCurveTo(sx * 16, -up, sx * 11, -up);
      g.lineTo(-sx * 3, -up); g.quadraticCurveTo(-sx * 8, -up, -sx * 8, -up + 5); g.lineTo(-sx * 6, 0);
      g.lineWidth = 3.4; g.strokeStyle = '#8f969c'; g.stroke();
      g.lineWidth = 1.4; g.strokeStyle = '#eef1f3'; g.stroke();
      g.restore();
    }
    g.restore();
  };

  /* ---------- little 4-point sparkle ---------- */
  S.drawSparkle = function (g, x, y, s, a) {
    g.globalAlpha = a;
    g.beginPath();
    g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s);
    g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s);
    g.fill();
    g.globalAlpha = 1;
  };
})();
