'use strict';
// ---- 舞台: 窓辺の木の机。背景（静的）、窓の外（動く）、カーテン・風・ほこり ----
const Scene = (() => {
  const bg = document.getElementById('bg'), bgx = bg.getContext('2d');
  const os = document.getElementById('outside'), osx = os.getContext('2d');

  function setVT(ctx, dpr) { const k = G.S * dpr; ctx.setTransform(k, 0, 0, k, G.ox * dpr, G.oy * dpr); }

  // 木目（1回だけ生成）
  function woodColor(vx, vy, out) {
    const dy = vy - DESK_Y;
    const plank = Math.floor(dy / 148);
    const py = dy - plank * 148;
    const o = plank * 37.17;
    const warp = Noise.fbm(vx * 0.0035 + o, vy * 0.018 + o, 3);
    const v = (vy + warp * 60 + Math.sin(vx * 0.003 + o) * 10) * 0.16;
    const ring = Math.abs(((v % 1) + 1) % 1 - 0.5) * 2;           // 0..1
    const ringL = Math.pow(1 - ring, 6);
    const fib = Noise.n2(vx * 0.012 + o * 3, vy * 0.7);
    const fib2 = Noise.n2(vx * 0.05, vy * 1.9 + o);
    const tint = Noise.n2(plank * 3.1, 0.5) * 0.1 - 0.05;
    let r = 214, g = 172, b = 124;
    const dk = ringL * 0.17 + (fib - 0.5) * 0.08 + (fib2 - 0.5) * 0.04 + tint;
    r *= 1 - dk; g *= 1 - dk * 1.1; b *= 1 - dk * 1.25;
    // 板の継ぎ目
    if (py < 2.2) { const s = py < 1.1 ? 0.62 : 0.85; r *= s; g *= s; b *= s; }
    else if (py < 4) { r *= 1.05; g *= 1.05; b *= 1.04; }
    // 窓に近い奥ほど明るく
    const lt = 1.06 - clamp((vy - DESK_Y) / 900, 0, 1) * 0.12;
    out[0] = r * lt; out[1] = g * lt; out[2] = b * lt;
  }

  function drawBG() {
    const dpr = G.dpr;
    bg.width = Math.round(G.W * dpr); bg.height = Math.round(G.H * dpr);
    bg.style.width = G.W + 'px'; bg.style.height = G.H + 'px';
    // 木目
    const q = Math.min(dpr, 1.25);
    const iw = Math.round(G.W * q), ih = Math.round(G.H * q);
    const tmp = document.createElement('canvas'); tmp.width = iw; tmp.height = ih;
    const tx = tmp.getContext('2d');
    const img = tx.createImageData(iw, ih), d = img.data, c = [0, 0, 0];
    for (let y = 0; y < ih; y++) {
      const vy = (y / q - G.oy) / G.S;
      if (vy < DESK_Y - 4) continue;
      for (let x = 0; x < iw; x++) {
        const vx = (x / q - G.ox) / G.S;
        woodColor(vx, vy, c);
        const k = (y * iw + x) * 4;
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      }
    }
    tx.putImageData(img, 0, 0);
    bgx.setTransform(1, 0, 0, 1, 0, 0);
    bgx.imageSmoothingEnabled = true;
    bgx.drawImage(tmp, 0, 0, bg.width, bg.height);
    setVT(bgx, dpr);
    const X0 = G.vx0 - 10, X1 = G.vx1 + 10, Y0 = G.vy0 - 10, Y1 = G.vy1 + 10;

    // 壁
    let gr = bgx.createLinearGradient(0, Y0, 0, DESK_Y);
    gr.addColorStop(0, '#efe6d8'); gr.addColorStop(1, '#f6efe4');
    bgx.fillStyle = gr; bgx.fillRect(X0, Y0, X1 - X0, DESK_Y - Y0);
    // 壁のやわらかな凹凸
    for (let k = 0; k < 260; k++) {
      bgx.fillStyle = 'rgba(180,160,130,' + rand(0.015, 0.035) + ')';
      bgx.beginPath(); bgx.arc(rand(X0, X1), rand(Y0, DESK_Y - 20), rand(2, 9), 0, 7); bgx.fill();
    }
    // 窓から壁への光
    gr = bgx.createRadialGradient(600, 110, 60, 600, 110, 520);
    gr.addColorStop(0, 'rgba(255,250,235,0.55)'); gr.addColorStop(1, 'rgba(255,250,235,0)');
    bgx.fillStyle = gr; bgx.fillRect(X0, Y0, X1 - X0, DESK_Y - Y0);

    // 窓枠（白い木）
    const fx = WIN.x - 16, fy = WIN.y - 14, fw = WIN.w + 32, fh = WIN.h + 18;
    bgx.fillStyle = 'rgba(120,100,80,0.18)'; bgx.fillRect(fx + 6, fy + 8, fw, fh);
    gr = bgx.createLinearGradient(0, fy, 0, fy + fh);
    gr.addColorStop(0, '#fbfaf6'); gr.addColorStop(1, '#e9e5dc');
    bgx.fillStyle = gr; bgx.fillRect(fx, fy, fw, fh);
    // ガラス部分をくり抜く（外の景色が見える）
    bgx.save(); bgx.globalCompositeOperation = 'destination-out';
    bgx.fillRect(WIN.x, WIN.y, WIN.w, WIN.h); bgx.restore();
    // 内側の影
    gr = bgx.createLinearGradient(0, WIN.y, 0, WIN.y + 16);
    gr.addColorStop(0, 'rgba(90,80,70,0.25)'); gr.addColorStop(1, 'rgba(90,80,70,0)');
    bgx.fillStyle = gr; bgx.fillRect(WIN.x, WIN.y, WIN.w, 16);
    // 桟（十字）
    const mx = WIN.x + WIN.w / 2, my = WIN.y + WIN.h * 0.44;
    bgx.fillStyle = '#f4f2ec';
    bgx.fillRect(mx - 7, WIN.y, 14, WIN.h); bgx.fillRect(WIN.x, my - 6, WIN.w, 12);
    bgx.fillStyle = 'rgba(120,110,100,0.25)';
    bgx.fillRect(mx + 7, WIN.y, 3, WIN.h); bgx.fillRect(WIN.x, my + 6, WIN.w, 3);
    // 窓台
    gr = bgx.createLinearGradient(0, WIN.y + WIN.h - 2, 0, DESK_Y + 2);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#f1eee7'); gr.addColorStop(1, '#d9d3c7');
    bgx.fillStyle = gr; bgx.fillRect(fx - 20, WIN.y + WIN.h - 2, fw + 40, DESK_Y - (WIN.y + WIN.h) + 4);
    // 机の奥の影
    gr = bgx.createLinearGradient(0, DESK_Y, 0, DESK_Y + 26);
    gr.addColorStop(0, 'rgba(70,45,20,0.45)'); gr.addColorStop(1, 'rgba(70,45,20,0)');
    bgx.fillStyle = gr; bgx.fillRect(X0, DESK_Y, X1 - X0, 26);

    // 机に落ちる日だまり（窓の形、ぼかし）
    bgx.save();
    bgx.globalCompositeOperation = 'lighter';
    const P = [[300, 226], [900, 226], [1000, 700], [400, 700]];
    for (let k = 0; k < 10; k++) {
      const ins = k * 6;
      bgx.fillStyle = 'rgba(255,214,150,0.018)';
      bgx.beginPath();
      bgx.moveTo(P[0][0] + ins, P[0][1] + ins * 0.3); bgx.lineTo(P[1][0] - ins, P[1][1] + ins * 0.3);
      bgx.lineTo(P[2][0] - ins, P[2][1] - ins); bgx.lineTo(P[3][0] + ins, P[3][1] - ins);
      bgx.closePath(); bgx.fill();
    }
    bgx.restore();
    // 桟の影
    bgx.save();
    bgx.fillStyle = 'rgba(80,50,20,0.035)';
    bgx.beginPath(); bgx.moveTo(592, 226); bgx.lineTo(612, 226); bgx.lineTo(712, 700); bgx.lineTo(684, 700); bgx.closePath(); bgx.fill();
    bgx.beginPath(); bgx.moveTo(336, 440); bgx.lineTo(950, 440); bgx.lineTo(954, 458); bgx.lineTo(340, 458); bgx.closePath(); bgx.fill();
    bgx.restore();

    // 小皿
    drawDish(bgx);
    // 手前の机の角（まるいフチ）
    gr = bgx.createLinearGradient(0, Y1 - 24, 0, Y1);
    gr.addColorStop(0, 'rgba(255,235,200,0)'); gr.addColorStop(0.6, 'rgba(255,235,200,0.25)'); gr.addColorStop(1, 'rgba(110,70,35,0.35)');
    bgx.fillStyle = gr; bgx.fillRect(X0, Y1 - 24, X1 - X0, 24);
  }

  function drawDish(c) {
    const { x, y, rx, ry } = DISH;
    // 影
    c.save();
    c.fillStyle = 'rgba(80,45,15,0.22)';
    c.beginPath(); c.ellipse(x + 12, y + 16, rx + 4, ry + 4, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(80,45,15,0.12)';
    c.beginPath(); c.ellipse(x + 18, y + 22, rx + 12, ry + 10, 0, 0, 7); c.fill();
    c.restore();
    // ふち
    let gr = c.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#efebe4'); gr.addColorStop(1, '#d9d2c6');
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
    // 内側のくぼみ
    gr = c.createRadialGradient(x - 20, y - 24, 10, x, y, rx * 0.8);
    gr.addColorStop(0, '#fbfaf7'); gr.addColorStop(0.8, '#ece7de'); gr.addColorStop(1, '#ddd6ca');
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y + 2, rx * 0.76, ry * 0.74, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(150,135,115,0.35)'; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(x, y + 2, rx * 0.76, ry * 0.74, 0, 0, 7); c.stroke();
    // 青い縁取り（和食器らしい細い線）
    c.strokeStyle = 'rgba(70,100,160,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(x, y, rx - 7, ry - 6, 0, 0, 7); c.stroke();
    // つや
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3;
    c.beginPath(); c.ellipse(x, y, rx - 3, ry - 3, 0, Math.PI * 1.05, Math.PI * 1.5); c.stroke();
  }

  // ---- 窓の外 ----
  const clouds = [{ x: 330, y: 55, s: 1 }, { x: 700, y: 40, s: 0.8 }, { x: 980, y: 70, s: 1.1 }];
  const blobs = [];
  (function makeTree() {
    let s = 99;
    const rr = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    // 右の木
    for (let k = 0; k < 26; k++) {
      blobs.push({ x: 760 + rr() * 210, y: 30 + rr() * 120, r: 18 + rr() * 26, c: rr(), ph: rr() * 6, amp: 1 + rr() });
    }
    // 左の木
    for (let k = 0; k < 16; k++) {
      blobs.push({ x: 240 + rr() * 150, y: 60 + rr() * 100, r: 16 + rr() * 22, c: rr(), ph: rr() * 6, amp: 1 + rr() });
    }
    // 生け垣
    for (let k = 0; k < 24; k++) {
      blobs.push({ x: 250 + k * 30 + rr() * 10, y: 178 + rr() * 8, r: 16 + rr() * 10, c: rr() * 0.6, ph: rr() * 6, amp: 0.4, hedge: 1 });
    }
  })();

  function resizeOutside() {
    const dpr = Math.min(G.dpr, 1.5);
    const x = G.ox + WIN.x * G.S, y = G.oy + WIN.y * G.S, w = WIN.w * G.S, h = WIN.h * G.S;
    os.style.left = x + 'px'; os.style.top = y + 'px'; os.style.width = w + 'px'; os.style.height = h + 'px';
    os.width = Math.round(w * dpr); os.height = Math.round(h * dpr);
    os._k = dpr;
  }
  function drawOutside(t, wind) {
    const k = os._k * G.S;
    osx.setTransform(k, 0, 0, k, -WIN.x * k, -WIN.y * k);
    let gr = osx.createLinearGradient(0, WIN.y, 0, WIN.y + WIN.h);
    gr.addColorStop(0, '#86c3f0'); gr.addColorStop(0.7, '#cfe8f8'); gr.addColorStop(1, '#e6f3fa');
    osx.fillStyle = gr; osx.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
    // 太陽の光
    gr = osx.createRadialGradient(420, 10, 5, 420, 10, 260);
    gr.addColorStop(0, 'rgba(255,255,240,0.9)'); gr.addColorStop(1, 'rgba(255,255,240,0)');
    osx.fillStyle = gr; osx.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
    // 雲
    for (const c of clouds) {
      const cx = ((c.x + t * (4 + wind * 30) - 200) % 1000 + 1000) % 1000 + 150;
      osx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let j = 0; j < 4; j++) {
        osx.beginPath(); osx.ellipse(cx + (j - 1.5) * 26 * c.s, c.y + Math.sin(j * 2) * 5, 30 * c.s, 15 * c.s, 0, 0, 7); osx.fill();
      }
    }
    // 遠くの山なみ
    osx.fillStyle = '#a9cbb4';
    osx.beginPath(); osx.moveTo(WIN.x, 170);
    for (let x = WIN.x; x <= WIN.x + WIN.w; x += 20) osx.lineTo(x, 150 + Math.sin(x * 0.01) * 10 + Math.sin(x * 0.027) * 6);
    osx.lineTo(WIN.x + WIN.w, 200); osx.lineTo(WIN.x, 200); osx.fill();
    // 木と生け垣
    const greens = ['#4f8f3d', '#5f9f45', '#6fae4e', '#3f7d35', '#82bb5a'];
    for (const b of blobs) {
      const sw = Math.sin(t * (1.1 + wind * 3) + b.ph) * (1.2 + wind * 9) * b.amp;
      const x = b.x + sw * (b.hedge ? 0.5 : 1), y = b.y + Math.cos(t * 0.9 + b.ph) * 0.8;
      osx.fillStyle = greens[Math.floor(b.c * greens.length)];
      osx.beginPath(); osx.arc(x, y, b.r, 0, 7); osx.fill();
      osx.fillStyle = 'rgba(220,255,170,0.18)';
      osx.beginPath(); osx.arc(x - b.r * 0.3, y - b.r * 0.35, b.r * 0.55, 0, 7); osx.fill();
    }
    // 木の幹
    osx.fillStyle = '#6b4a32';
    osx.fillRect(862, 120, 10, 70); osx.fillRect(312, 130, 8, 60);
    // ガラスの反射
    osx.fillStyle = 'rgba(255,255,255,0.10)';
    osx.beginPath(); osx.moveTo(WIN.x + 40, WIN.y); osx.lineTo(WIN.x + 120, WIN.y); osx.lineTo(WIN.x + 40, WIN.y + WIN.h); osx.lineTo(WIN.x - 40, WIN.y + WIN.h); osx.fill();
  }

  // ---- カーテン（レース）----
  function drawCurtain(c, x0, w, side, t, wind) {
    const strips = 9, segs = 12;
    const top = WIN.y - 16, len = DESK_Y - top + 4;
    const pts = [];
    for (let s = 0; s <= strips; s++) {
      const col = [];
      for (let k = 0; k <= segs; k++) {
        const v = k / segs;
        const yy = top + v * len * (1 + wind * 0.35 * v);
        const base = x0 + (s / strips) * w;
        const sway = Math.sin(t * 0.8 + s * 0.6 + v * 2) * 3 * v;
        const billow = wind * v * v * (90 + 30 * Math.sin(t * 5 + s * 0.8 + v * 4)) * side;
        const flap = wind * Math.sin(t * 7 + s * 1.3 + v * 5) * 10 * v;
        col.push([base + sway + billow + flap, yy]);
      }
      pts.push(col);
    }
    for (let s = 0; s < strips; s++) {
      const a = pts[s], b = pts[s + 1];
      const lightK = 0.5 + 0.5 * Math.sin(s * 1.9 + 0.5);
      c.fillStyle = 'rgba(255,255,255,' + (0.42 + lightK * 0.22).toFixed(3) + ')';
      c.beginPath(); c.moveTo(a[0][0], a[0][1]);
      for (let k = 1; k <= segs; k++) c.lineTo(a[k][0], a[k][1]);
      for (let k = segs; k >= 0; k--) c.lineTo(b[k][0] + 0.6, b[k][1]);
      c.closePath(); c.fill();
      c.strokeStyle = 'rgba(200,195,185,0.35)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(b[0][0], b[0][1]);
      for (let k = 1; k <= segs; k++) c.lineTo(b[k][0], b[k][1]);
      c.stroke();
    }
    // すそのレース
    c.fillStyle = 'rgba(255,255,255,0.7)';
    for (let s = 0; s <= strips; s++) {
      const p = pts[s][segs];
      c.beginPath(); c.arc(p[0], p[1], 3.2, 0, 7); c.fill();
    }
    // カーテンレール
    c.fillStyle = '#d8d0c2';
    c.fillRect(x0 - 8, top - 6, w + 16, 7);
  }

  // ---- 風のすじ・葉っぱ・ほこり ----
  const streaks = [];
  const leaves = [];
  const motes = [];
  for (let k = 0; k < 34; k++) motes.push({ x: rand(320, 980), y: rand(240, 680), vx: rand(-3, 3), vy: rand(-4, 2), ph: rand(0, 6), s: rand(0.8, 2) });

  function startWind() {
    streaks.length = 0;
    for (let k = 0; k < 9; k++) {
      const x = rand(280, 920);
      streaks.push({
        x0: x, y0: rand(120, 190), x1: x + rand(-120, 140), y1: rand(820, 900),
        bend: rand(-160, 160), w: rand(10, 26), delay: k * 0.12 + rand(0, 0.25), len: rand(180, 320),
      });
    }
    leaves.length = 0;
    for (let k = 0; k < 3; k++) {
      leaves.push({ x: rand(400, 800), y: 150, vx: rand(-60, 80), vy: rand(220, 300), rot: rand(0, 6), vr: rand(-4, 4), delay: 0.3 + k * 0.35, s: rand(0.8, 1.2), hue: k });
    }
  }
  function drawWind(c, wt) { // wt: 風が吹き始めてからの秒
    c.save();
    c.lineCap = 'round';
    for (const s of streaks) {
      const t = wt - s.delay; if (t < 0 || t > 2.2) continue;
      const a = Math.sin(clamp(t / 2.2, 0, 1) * Math.PI);
      c.setLineDash([s.len, 4000]);
      c.lineDashOffset = -(t * 900 - s.len);
      c.beginPath(); c.moveTo(s.x0, s.y0);
      c.quadraticCurveTo((s.x0 + s.x1) / 2 + s.bend, (s.y0 + s.y1) / 2, s.x1, s.y1);
      c.strokeStyle = 'rgba(215,236,255,' + (0.07 * a).toFixed(3) + ')'; c.lineWidth = s.w * 3.2; c.stroke();
      c.strokeStyle = 'rgba(225,242,255,' + (0.10 * a).toFixed(3) + ')'; c.lineWidth = s.w * 1.6; c.stroke();
      c.strokeStyle = 'rgba(240,250,255,' + (0.16 * a).toFixed(3) + ')'; c.lineWidth = s.w * 0.5; c.stroke();
    }
    c.setLineDash([]);
    for (const l of leaves) {
      const t = wt - l.delay; if (t < 0) continue;
      const x = l.x + l.vx * t + Math.sin(t * 5 + l.rot) * 30, y = l.y + l.vy * t;
      if (y > 1000) continue;
      c.save(); c.translate(x, y); c.rotate(l.rot + l.vr * t); c.scale(l.s, l.s * (0.6 + 0.4 * Math.abs(Math.sin(t * 6))));
      c.fillStyle = l.hue === 1 ? '#7fb04a' : '#5e9a3c';
      c.beginPath(); c.moveTo(-16, 0); c.quadraticCurveTo(0, -11, 16, 0); c.quadraticCurveTo(0, 11, -16, 0); c.fill();
      c.strokeStyle = 'rgba(230,255,200,0.6)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(-16, 0); c.lineTo(16, 0); c.stroke();
      c.restore();
    }
    c.restore();
  }
  function drawMotes(c, t, dt, wind) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const m of motes) {
      m.x += (m.vx + wind * 60 + Math.sin(t * 0.5 + m.ph) * 3) * dt;
      m.y += (m.vy + wind * 90 + Math.cos(t * 0.4 + m.ph) * 2) * dt;
      if (m.y > 700) { m.y = 240; m.x = rand(320, 980); }
      if (m.y < 230) m.y = 690;
      if (m.x < 300) m.x = 980; if (m.x > 1000) m.x = 310;
      const a = 0.25 + 0.25 * Math.sin(t * 1.7 + m.ph * 3);
      c.fillStyle = 'rgba(255,240,200,' + a.toFixed(3) + ')';
      c.beginPath(); c.arc(m.x, m.y, m.s, 0, 7); c.fill();
    }
    c.restore();
  }

  return { drawBG, resizeOutside, drawOutside, drawCurtain, startWind, drawWind, drawMotes, setVT };
})();
