/* 6つの まる（公園の中の まるい場所）
   どの円も「ローカル座標」で描く：円の半径 = 100。ボールは半径 73 の軌道を転がる。 */
(function () {
  'use strict';
  const D = window.D, TAU = D.TAU, Snd = D.Snd, SP = D.sprite;
  const rnd = Math.random;
  const C = (D.circles = []);
  D.ORB = 73; // ボールの軌道半径
  D.BR = 14;  // ボールの半径

  function mk(id) {
    const c = {
      id, awake: false, wakeT: -99, veil: 1, cx: 0, cy: 0, R: 100, s: 1, q: [],
      after(t, d, fn) { this.q.push({ at: t + d, fn }); },
      runQ(t) {
        for (let i = 0; i < this.q.length; i++) {
          if (this.q[i].at <= t) { const f = this.q[i].fn; this.q.splice(i, 1); i--; f(t); }
        }
      },
      toScreen(x, y) { return [this.cx + x * this.s, this.cy + y * this.s]; },
      toLocal(x, y) { return [(x - this.cx) / this.s, (y - this.cy) / this.s]; },
      baseUpdate(t) {
        this.veil = this.awake ? 1 - D.smooth((t - this.wakeT) / 0.7) : 1;
        this.runQ(t);
      },
      drawOver() {},
      idle() { return false; }
    };
    C[id] = c;
    return c;
  }

  // ---------- 共通の描画ヘルパ ----------
  function rimShadow(g, r) {
    r = r || 100;
    const gr = g.createRadialGradient(5, 7, r * 0.88, 5, 7, r * 1.12);
    gr.addColorStop(0, 'rgba(25,40,10,0.42)');
    gr.addColorStop(1, 'rgba(25,40,10,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(5, 7, r * 1.12, 0, TAU); g.fill();
  }
  function innerShadow(g, r, k) {
    g.save();
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
    const gr = g.createRadialGradient(5, 7, r * 0.8, 5, 7, r * 1.1);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,' + (k || 0.38) + ')');
    g.fillStyle = gr;
    g.fillRect(-r - 12, -r - 12, 2 * r + 24, 2 * r + 24);
    g.restore();
  }
  function speckle(g, R, r0, r1, n, cols, s0, s1) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = Math.sqrt(D.lerp(r0 * r0, r1 * r1, R()));
      const s = s0 + R() * (s1 - s0);
      g.fillStyle = cols[(R() * cols.length) | 0];
      g.fillRect(Math.cos(a) * d - s / 2, Math.sin(a) * d - s / 2, s, s);
    }
  }
  function blob(g, R, x, y, rx, ry, n, jit) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, k = 1 + (R() - 0.5) * jit;
      pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
    }
    g.beginPath();
    D.smoothClosed(g, pts);
  }
  function lightOverlay(g, r0, r1, k) {
    // 左上からの日の光
    g.save();
    g.beginPath(); g.arc(0, 0, r1, 0, TAU);
    if (r0 > 0) g.arc(0, 0, r0, 0, TAU, true);
    g.clip();
    const gr = g.createLinearGradient(-r1, -r1, r1, r1);
    gr.addColorStop(0, 'rgba(255,250,225,' + 0.3 * k + ')');
    gr.addColorStop(0.5, 'rgba(255,255,255,0)');
    gr.addColorStop(1, 'rgba(20,10,0,' + 0.25 * k + ')');
    g.fillStyle = gr;
    g.fillRect(-r1, -r1, 2 * r1, 2 * r1);
    g.restore();
  }
  function leafShape(g, x, y, ang, len, wid, c1, c2) {
    g.save();
    g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(-wid, 0, wid, 0);
    gr.addColorStop(0, c2); gr.addColorStop(0.5, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(wid, -len * 0.3, wid * 0.7, -len * 0.75, 0, -len);
    g.bezierCurveTo(-wid * 0.9, -len * 0.7, -wid, -len * 0.3, 0, 0);
    g.fill();
    g.strokeStyle = 'rgba(220,250,180,0.45)';
    g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(0, -1); g.quadraticCurveTo(wid * 0.1, -len * 0.5, 0, -len * 0.95); g.stroke();
    g.restore();
  }
  // 波紋
  function addRipple(list, x, y, max, life, w) {
    if (list.length > 40) list.shift();
    list.push({ x, y, r: 0.3, max, life, age: 0, w });
  }
  function updRipples(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i];
      r.age += dt;
      if (r.age >= r.life) list.splice(i, 1);
      else r.r = 0.3 + r.max * D.easeOut(r.age / r.life);
    }
  }
  function drawRipples(ctx, list, light, dark) {
    for (const r of list) {
      const a = 1 - r.age / r.life;
      ctx.globalAlpha = a * 0.6;
      ctx.strokeStyle = light;
      ctx.lineWidth = r.w * (0.35 + 0.65 * a);
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
      if (r.r > r.w * 1.5) {
        ctx.globalAlpha = a * 0.3;
        ctx.strokeStyle = dark;
        ctx.beginPath(); ctx.arc(r.x + 0.3, r.y + 0.5, r.r - r.w * 0.9, 0, TAU); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  // 水滴（x,y は地面の位置、z は高さ）
  function addDrop(list, x, y, z, vx, vy, vz, size) {
    if (list.length > 170) return;
    list.push({ x, y, z, vx, vy, vz, size: size || 1 });
  }
  function updDrops(list, dt, g, onLand) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.vz -= g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.z <= (p.floor || 0)) { list.splice(i, 1); onLand(p); }
    }
  }
  function drawDrops(ctx, list) {
    ctx.fillStyle = 'rgba(236,250,255,0.92)';
    for (const p of list) {
      const s = p.size;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - p.z, 0.95 * s, 0.95 * s + Math.min(1.6, Math.abs(p.vz) * 0.02), 0, 0, TAU);
      ctx.fill();
    }
  }
  // ぬれたあと
  function updWet(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) { list[i].age += dt; if (list[i].age > list[i].life) list.splice(i, 1); }
  }
  function drawWet(ctx, list, col) {
    ctx.fillStyle = col;
    for (const w of list) {
      ctx.globalAlpha = 1 - w.age / w.life;
      ctx.beginPath(); ctx.ellipse(w.x, w.y, w.r, w.r * 0.8, w.rot || 0, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* =====================================================================
     0: 花だん — チューリップが さく
     ===================================================================== */
  (function () {
    const c = mk(0);
    const R = D.rng(1001);
    const COLS = [
      ['#e3263a', '#9e0f1d', '#ff8088'], ['#ff7fb4', '#cf3c7c', '#ffd3e6'], ['#ffd02e', '#d39300', '#fff4a8'],
      ['#fff7f3', '#e3a6b6', '#ffffff'], ['#ff8a2a', '#cc520c', '#ffc882'], ['#e3263a', '#9e0f1d', '#ff8088'],
      ['#cf7ae0', '#8a35a4', '#f4cdfb'], ['#ffd02e', '#d39300', '#fff4a8']];
    const POS = [[0, -16], [-33, -4], [33, -4], [-17, 17], [17, 17], [-36, 35], [36, 35], [0, 41]];
    c.tu = POS.map((p, i) => ({
      x: p[0], y: p[1], h: 23 + R() * 5, lean: (R() - 0.5) * 0.18, col: COLS[i], bs: -1, ph: R() * 6, pulseT: -99,
      leaves: [{ a: -(0.42 + R() * 0.3), len: 16 + R() * 5, w: 5.5 + R() * 1.5 }, { a: 0.42 + R() * 0.3, len: 14 + R() * 6, w: 5.5 + R() * 1.5 }]
    }));
    c.order = c.tu.slice().sort((a, b) => a.y - b.y);
    c.bloomOrder = c.tu.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    c.drops = []; c.wet = []; c.petals = []; c.falling = [];
    c.g = null;

    function leafTip(tu, lf) { return [tu.x + Math.sin(lf.a) * lf.len, tu.y - Math.cos(lf.a) * lf.len]; }

    c.drawBase = function (g) {
      const R2 = D.rng(1002);
      rimShadow(g);
      // 目地
      g.fillStyle = '#c9bca9';
      g.beginPath(); g.arc(0, 0, 100, 0, TAU); g.arc(0, 0, 86.5, 0, TAU, true); g.fill();
      // レンガ
      const BR = ['#b5523a', '#a8462f', '#c06045', '#9c4129', '#b85a3f', '#a34d36'];
      const N = 30;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * TAU + 0.013, a1 = ((i + 1) / N) * TAU - 0.013;
        g.beginPath(); g.arc(0, 0, 99.2, a0, a1); g.arc(0, 0, 87.6, a1, a0, true); g.closePath();
        g.fillStyle = BR[(R2() * BR.length) | 0];
        g.fill();
        g.save(); g.clip();
        const am = (a0 + a1) / 2, mx = Math.cos(am) * 93, my = Math.sin(am) * 93;
        for (let k = 0; k < 26; k++) {
          g.fillStyle = R2() < 0.5 ? 'rgba(70,20,10,0.25)' : 'rgba(255,200,170,0.18)';
          g.fillRect(mx + (R2() - 0.5) * 18, my + (R2() - 0.5) * 18, 0.7, 0.7);
        }
        g.restore();
        g.strokeStyle = 'rgba(255,215,190,0.25)'; g.lineWidth = 0.6;
        g.beginPath(); g.arc(0, 0, 98.6, a0 + 0.01, a1 - 0.01); g.stroke();
      }
      lightOverlay(g, 86.5, 100, 1);
      // 土
      const sg = g.createRadialGradient(-20, -25, 5, 0, 0, 88);
      sg.addColorStop(0, '#6f4a31'); sg.addColorStop(1, '#4f3220');
      g.fillStyle = sg;
      g.beginPath(); g.arc(0, 0, 87, 0, TAU); g.fill();
      speckle(g, R2, 0, 86, 2200, ['#7e5638', '#3f2716', '#8d6547', '#5c3b25', '#9a8070', '#36210f'], 0.35, 1.2);
      for (let i = 0; i < 18; i++) {
        const a = R2() * TAU, d = Math.sqrt(R2()) * 80;
        blob(g, R2, Math.cos(a) * d, Math.sin(a) * d, 1.2 + R2() * 1.2, 0.9 + R2(), 7, 0.4);
        g.fillStyle = ['#a39383', '#8d7c6a', '#b7a998'][(R2() * 3) | 0];
        g.fill();
      }
      innerShadow(g, 87, 0.45);
      // 株元の影と葉
      for (const tu of c.order) {
        g.fillStyle = 'rgba(20,10,0,0.25)';
        g.beginPath(); g.ellipse(tu.x + 5, tu.y + 2, 8, 2.6, 0.2, 0, TAU); g.fill();
      }
      for (const tu of c.order) {
        for (const lf of tu.leaves) leafShape(g, tu.x, tu.y, lf.a, lf.len, lf.w, '#78b544', '#3f7a25');
      }
    };

    function petal(ctx, w, h) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(w * 0.62, -h * 0.04, w * 0.6, -h * 0.74, 0, -h);
      ctx.bezierCurveTo(-w * 0.6, -h * 0.74, -w * 0.62, -h * 0.04, 0, 0);
    }
    function buildGrads(ctx) {
      const mkG = (a, b, cc) => {
        const gr = ctx.createLinearGradient(-6, 0, 6, -15);
        gr.addColorStop(0, a); gr.addColorStop(0.55, b); gr.addColorStop(1, cc);
        return gr;
      };
      c.g = { budB: mkG('#3d6f22', '#5f9233', '#86b04a'), budF: mkG('#4f8a2c', '#79a843', '#a8cf66') };
      for (const tu of c.tu) {
        tu.gB = mkG(tu.col[1], tu.col[1], tu.col[0]);
        tu.gF = mkG(tu.col[1], tu.col[0], tu.col[2]);
      }
    }
    function head(ctx, gB, gF, spread, alpha) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = gB;
      for (let sd = -1; sd <= 1; sd += 2) {
        ctx.save(); ctx.translate(sd * 1.5, 0.4); ctx.rotate(sd * (0.13 + spread));
        petal(ctx, 10, 15.5); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = gF;
      petal(ctx, 11.5, 13.4); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(-2.6, -1.5); ctx.quadraticCurveTo(-4.3, -7, -1.4, -11.2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    function bloomOf(tu, t) { return tu.bs < 0 || t < tu.bs ? 0 : D.easeOutBack((t - tu.bs) / 0.75); }
    function headPos(tu, t) {
      const b = bloomOf(tu, t), bc = D.clamp(b, 0, 1);
      let L = tu.lean + Math.sin(t * 1.1 + tu.ph) * 0.035;
      if (t > tu.pulseT) { const u = t - tu.pulseT; L += 0.2 * Math.sin(u * 9) * Math.exp(-u * 2.4); }
      const hh = tu.h * (0.8 + 0.2 * bc);
      return { b, bc, L, hh, hx: tu.x + Math.sin(L) * hh, hy: tu.y - Math.cos(L) * hh };
    }

    c.update = function (dt, t) {
      c.baseUpdate(t);
      for (let i = c.drops.length - 1; i >= 0; i--) {
        const d = c.drops[i];
        if (d.st === 0) {
          d.r = 1.7 * D.smooth((t - d.t0) / 1.8);
          if (t - d.t0 > 2.3) d.st = 1;
        } else {
          d.vy += 260 * dt; d.y += d.vy * dt;
          if (d.y >= d.gy) {
            c.drops.splice(i, 1);
            c.wet.push({ x: d.x, y: d.gy, r: 2.8, age: 0, life: 16 });
            Snd.plip(0.018);
          }
        }
      }
      updWet(c.wet, dt);
      for (let i = c.falling.length - 1; i >= 0; i--) {
        const p = c.falling[i];
        p.age += dt;
        p.y += 14 * dt;
        p.x = p.x0 + Math.sin(p.age * 2.6) * 6;
        p.rot = p.r0 + Math.sin(p.age * 2.6 + 1) * 0.8;
        if (p.y >= p.gy) {
          c.falling.splice(i, 1);
          c.petals.push({ x: p.x, y: p.gy, rot: p.rot, col: p.col });
          if (c.petals.length > 9) c.petals.shift();
        }
      }
    };

    c.draw = function (ctx, t) {
      if (!c.g) buildGrads(ctx);
      drawWet(ctx, c.wet, 'rgba(25,12,4,0.35)');
      for (const p of c.petals) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.62);
        ctx.fillStyle = p.col[0]; petal(ctx, 7.5, 9); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; petal(ctx, 4, 7); ctx.fill();
        ctx.restore();
      }
      for (const tu of c.order) {
        const h = headPos(tu, t);
        ctx.strokeStyle = '#5a9532'; ctx.lineWidth = 2.3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tu.x, tu.y);
        ctx.quadraticCurveTo(tu.x + Math.sin(h.L) * h.hh * 0.15, tu.y - h.hh * 0.55, h.hx, h.hy);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(200,240,150,0.35)'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(tu.x - 0.6, tu.y - 2);
        ctx.quadraticCurveTo(tu.x - 0.6 + Math.sin(h.L) * h.hh * 0.15, tu.y - h.hh * 0.55, h.hx - 0.6, h.hy + 2);
        ctx.stroke();
        ctx.save();
        ctx.translate(h.hx, h.hy); ctx.rotate(h.L * 1.2);
        const sc = 0.72 + 0.5 * h.b;
        ctx.scale(sc, sc);
        const spread = (0.05 + 0.27 * h.bc) + 0.04 * Math.sin(t * 0.9 + tu.ph) * h.bc;
        if (h.bc < 1) head(ctx, c.g.budB, c.g.budF, spread * 0.4, 1);
        if (h.bc > 0) head(ctx, tu.gB, tu.gF, spread, h.bc);
        ctx.restore();
      }
      for (const p of c.falling) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.8);
        ctx.fillStyle = p.col[0]; petal(ctx, 7.5, 9); ctx.fill();
        ctx.restore();
      }
      for (const d of c.drops) {
        ctx.fillStyle = 'rgba(215,238,255,0.85)';
        ctx.beginPath(); ctx.ellipse(d.x, d.y + d.r * 0.2, d.r, d.r * (d.st ? 1.25 : 1.05), 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.arc(d.x - d.r * 0.35, d.y - d.r * 0.2, d.r * 0.32, 0, TAU); ctx.fill();
      }
    };

    c.wake = function (t) {
      c.awake = true; c.wakeT = t;
      c.bloomOrder.forEach((tu, k) => {
        tu.bs = t + 0.7 + k * 0.22;
        c.after(t, 0.7 + k * 0.22, () => Snd.note(2 + k, 0.05));
      });
      return 0.7 + 8 * 0.22 + 0.9;
    };
    c.encore = function (t) {
      c.bloomOrder.forEach((tu, k) => {
        tu.pulseT = t + 0.2 + k * 0.13;
        c.after(t, 0.2 + k * 0.13, () => Snd.note(2 + k, 0.04));
      });
      c.after(t, 1.9, (tt) => {
        const tu = c.tu[(rnd() * c.tu.length) | 0];
        const h = headPos(tu, tt);
        c.falling.push({ x: h.hx, x0: h.hx, y: h.hy - 6, gy: tu.y + 1 + rnd() * 6, age: 0, r0: rnd() * 6, rot: 0, col: tu.col });
      });
      return 2.6;
    };
    c.idle = function (t) {
      if (!c.awake || c.drops.length) return false;
      const tu = c.tu[(rnd() * c.tu.length) | 0], lf = tu.leaves[rnd() < 0.5 ? 0 : 1];
      const tip = leafTip(tu, lf);
      c.drops.push({ x: tip[0], y: tip[1] + 1, r: 0, st: 0, t0: t, vy: 0, gy: tu.y + 3 + rnd() * 4 });
      return true;
    };
  })();

  /* =====================================================================
     1: 池 — 鯉が はねる
     ===================================================================== */
  (function () {
    const c = mk(1);
    c.fish = [
      { kind: 0, cx: -4, cy: 2, rx: 33, ry: 25, w: 0.34, ph: 0.0, fadeT: -1, hidden: true },
      { kind: 1, cx: 5, cy: -3, rx: 26, ry: 31, w: -0.41, ph: 2.1, fadeT: -1, hidden: true },
      { kind: 2, cx: 0, cy: 6, rx: 19, ry: 14, w: 0.55, ph: 4.0, fadeT: -1, hidden: true }];
    c.pads = [{ x: 33, y: -31, r: 12, n: 0.7, fl: true }, { x: -36, y: -24, r: 10, n: 2.5 }, { x: -17, y: 42, r: 13, n: 4.3 }];
    c.shim = [];
    for (let i = 0; i < 6; i++) c.shim.push({ x: (rnd() - 0.5) * 100, y: (rnd() - 0.5) * 100, ax: 6 + rnd() * 8, ay: 4 + rnd() * 6, w: 0.3 + rnd() * 0.3, ph: rnd() * 6, L: 12 + rnd() * 12 });
    c.shim = c.shim.filter((s) => Math.hypot(s.x, s.y) < 62);
    c.drops = []; c.rip = []; c.wet = []; c.J = null;

    function fishPos(f, t) {
      const a = f.w * t + f.ph;
      return [f.cx + f.rx * Math.cos(a) + 3 * Math.sin(t * 0.53 + f.ph), f.cy + f.ry * Math.sin(a) + 3 * Math.cos(t * 0.41 + f.ph)];
    }
    function fishHead(f, t) { const a = fishPos(f, t), b = fishPos(f, t + 0.05); return Math.atan2(b[1] - a[1], b[0] - a[0]); }

    c.drawBase = function (g) {
      const R2 = D.rng(2002);
      rimShadow(g);
      // 水
      const wg = g.createRadialGradient(-26, -30, 4, 0, 0, 92);
      wg.addColorStop(0, '#8fd3cb'); wg.addColorStop(0.45, '#53a6a6'); wg.addColorStop(1, '#2b6a73');
      g.fillStyle = wg;
      g.beginPath(); g.arc(0, 0, 92, 0, TAU); g.fill();
      for (let i = 0; i < 10; i++) {
        const a = R2() * TAU, d = R2() * 55, r = 14 + R2() * 20;
        const gr = g.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d, 0, Math.cos(a) * d, Math.sin(a) * d, r);
        gr.addColorStop(0, R2() < 0.6 ? 'rgba(20,70,70,0.16)' : 'rgba(170,230,215,0.12)');
        gr.addColorStop(1, 'rgba(20,70,70,0)');
        g.fillStyle = gr; g.fillRect(-92, -92, 184, 184);
      }
      // 空のうつりこみ
      g.save(); g.beginPath(); g.arc(0, 0, 90, 0, TAU); g.clip();
      const sk = g.createLinearGradient(-70, -70, 30, 30);
      sk.addColorStop(0, 'rgba(255,255,255,0.28)'); sk.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sk; g.fillRect(-92, -92, 184, 184);
      g.restore();
      innerShadow(g, 89, 0.5);
      // 石
      g.fillStyle = '#4c4842';
      g.beginPath(); g.arc(0, 0, 103, 0, TAU); g.arc(0, 0, 86, 0, TAU, true); g.fill();
      const N = 21;
      const SC = ['#aaa497', '#9d978c', '#b4ab9b', '#928e86', '#a59c8d'];
      const stones = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU + (R2() - 0.5) * 0.1, rr = 93.5 + (R2() - 0.5) * 3;
        stones.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, rx: 9 + R2() * 2.5, ry: 7.5 + R2() * 2, col: SC[(R2() * SC.length) | 0] });
      }
      for (const s of stones) {
        g.fillStyle = 'rgba(0,0,0,0.3)';
        blob(g, R2, s.x + 1.5, s.y + 2, s.rx, s.ry, 9, 0.25); g.fill();
      }
      for (const s of stones) {
        const gr = g.createRadialGradient(s.x - s.rx * 0.35, s.y - s.ry * 0.45, 0.5, s.x, s.y, s.rx * 1.15);
        gr.addColorStop(0, '#d8d3c8'); gr.addColorStop(0.55, s.col); gr.addColorStop(1, '#5e5a52');
        g.fillStyle = gr;
        blob(g, R2, s.x, s.y, s.rx, s.ry, 9, 0.25); g.fill();
        for (let k = 0; k < 16; k++) {
          g.fillStyle = R2() < 0.5 ? 'rgba(50,45,40,0.35)' : 'rgba(255,255,250,0.35)';
          g.fillRect(s.x + (R2() - 0.5) * s.rx * 1.3, s.y + (R2() - 0.5) * s.ry * 1.3, 0.6, 0.6);
        }
      }
      g.strokeStyle = 'rgba(20,45,45,0.45)'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, 86.5, 0, TAU); g.stroke();
    };

    function bodyPath(ctx) {
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.bezierCurveTo(13, -3.6, 9, -5.6, 3, -5.4);
      ctx.bezierCurveTo(-3, -5.0, -8, -3.0, -11, -1.2);
      ctx.lineTo(-11, 1.2);
      ctx.bezierCurveTo(-8, 3.0, -3, 5.0, 3, 5.4);
      ctx.bezierCurveTo(9, 5.6, 13, 3.6, 13, 0);
    }
    const BODY = ['#f8f3ea', '#ff8a26', '#f6c22c'], FIN = ['rgba(250,245,235,0.6)', 'rgba(255,150,70,0.6)', 'rgba(255,215,90,0.6)'];
    function koi(ctx, kind, sw) {
      ctx.scale(1.35, 1.35);
      ctx.save(); ctx.translate(-10.5, 0); ctx.rotate(sw);
      ctx.fillStyle = FIN[kind];
      ctx.beginPath(); ctx.moveTo(0, -1.3);
      ctx.quadraticCurveTo(-5, -3.5, -10.5, -7.5); ctx.quadraticCurveTo(-7.5, 0, -10.5, 7.5); ctx.quadraticCurveTo(-5, 3.5, 0, 1.3);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = FIN[kind];
      for (let sd = -1; sd <= 1; sd += 2) {
        ctx.save(); ctx.translate(5, sd * 4.6); ctx.rotate(sd * 0.85 + Math.sin(sw * 3) * 0.2 * sd);
        ctx.beginPath(); ctx.ellipse(-1.8, 0, 3.4, 1.6, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      bodyPath(ctx); ctx.fillStyle = BODY[kind]; ctx.fill();
      ctx.save(); bodyPath(ctx); ctx.clip();
      if (kind === 0) {
        ctx.fillStyle = '#e4431b';
        ctx.beginPath(); ctx.ellipse(6, -0.6, 5.6, 3.9, 0.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(-3.8, 1.3, 4.3, 3.4, -0.3, 0, TAU); ctx.fill();
      } else if (kind === 1) {
        ctx.fillStyle = 'rgba(205,70,10,0.55)';
        ctx.beginPath(); ctx.ellipse(0, 0, 11, 2.3, 0, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,245,190,0.5)';
        ctx.beginPath(); ctx.ellipse(4, 0, 6, 2, 0, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = c.gRound; ctx.fillRect(-12, -6, 26, 12);
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,40,10,0.3)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-8, 0); ctx.stroke();
      ctx.fillStyle = '#1b1b1b';
      ctx.beginPath(); ctx.arc(10, -2.6, 0.75, 0, TAU); ctx.arc(10, 2.6, 0.75, 0, TAU); ctx.fill();
    }
    function pad(ctx, p, t) {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.n + Math.sin(t * 0.4 + p.n) * 0.05);
      ctx.scale(p.r / 12, p.r / 12);
      ctx.fillStyle = 'rgba(0,40,30,0.25)';
      ctx.beginPath(); ctx.moveTo(1, 1.5); ctx.arc(1, 1.5, 12, 0.28, TAU - 0.28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.gPad;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 12, 0.28, TAU - 0.28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(170,215,110,0.35)'; ctx.lineWidth = 0.45;
      ctx.beginPath();
      for (let k = 0; k < 9; k++) { const a = 0.5 + (k / 8) * (TAU - 1); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(40,80,20,0.5)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.arc(0, 0, 11.7, 0.3, TAU - 0.3); ctx.stroke();
      if (p.fl) {
        ctx.rotate(-p.n);
        for (let layer = 0; layer < 2; layer++) {
          const n = 9, L = layer ? 5.2 : 7.6;
          ctx.fillStyle = layer ? '#fff4f8' : '#ffc4da';
          for (let k = 0; k < n; k++) {
            ctx.save(); ctx.rotate((k / n) * TAU + layer * 0.35);
            ctx.beginPath(); ctx.ellipse(0, -L * 0.55, 1.6, L * 0.55, 0, 0, TAU); ctx.fill();
            ctx.restore();
          }
        }
        ctx.fillStyle = '#ffcf33';
        ctx.beginPath(); ctx.arc(0, 0, 1.7, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    c.jump = function (t, big, k) {
      if (c.J) return false;
      if (k == null) {
        const cand = c.fish.filter((f) => !f.hidden && fishAlpha(f, t) > 0.95);
        if (!cand.length) return false;
        k = c.fish.indexOf(cand[(rnd() * cand.length) | 0]);
      }
      const f = c.fish[k];
      const p = fishPos(f, t), hd = fishHead(f, t), dist = big ? 36 : 26;
      let bx = p[0] + Math.cos(hd) * dist, by = p[1] + Math.sin(hd) * dist;
      const m = Math.hypot(bx, by);
      if (m > 44) { bx *= 44 / m; by *= 44 / m; }
      c.J = { k, t0: t, dur: big ? 1.05 : 0.85, ax: p[0], ay: p[1], bx, by, hd: Math.atan2(by - p[1], bx - p[0]), hgt: big ? 26 : 17, big, lastDrip: t };
      f.hidden = true;
      splash(t, p[0], p[1], false);
      return true;
    };
    function splash(t, x, y, big) {
      const n = big ? 18 : 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rnd() * 0.3, sp = (big ? 24 : 13) * (0.55 + rnd() * 0.7);
        addDrop(c.drops, x, y, 1, Math.cos(a) * sp, Math.sin(a) * sp, (big ? 62 : 40) * (0.65 + rnd() * 0.55), 0.9 + rnd() * 0.5);
      }
      addRipple(c.rip, x, y, big ? 58 : 24, big ? 2.6 : 1.5, big ? 1.7 : 1.1);
      if (big) {
        c.after(t, 0.22, () => addRipple(c.rip, x, y, 42, 2.3, 1.3));
        c.after(t, 0.48, () => addRipple(c.rip, x, y, 28, 2.0, 1.0));
      }
      Snd.splash(big ? 1 : 0.45);
    }
    function fishAlpha(f, t) { return f.fadeT < 0 ? 0 : D.smooth((t - f.fadeT) / 1.6); }

    c.update = function (dt, t) {
      c.baseUpdate(t);
      if (c.J) {
        const J = c.J, p = (t - J.t0) / J.dur;
        if (p > 0.08 && p < 0.92 && t - J.lastDrip > 0.05) {
          J.lastDrip = t;
          const gx = D.lerp(J.ax, J.bx, p), gy = D.lerp(J.ay, J.by, p);
          addDrop(c.drops, gx + (rnd() - 0.5) * 4, gy + (rnd() - 0.5) * 3, J.hgt * Math.sin(Math.PI * p), (rnd() - 0.5) * 6, (rnd() - 0.5) * 6, 0, 0.8);
        }
        if (p >= 1) {
          splash(t, J.bx, J.by, J.big);
          const f = c.fish[J.k];
          f.hidden = false;
          if (J.big) { for (const ff of c.fish) { ff.hidden = false; ff.fadeT = t + 0.6 + rnd() * 0.5; } }
          else f.fadeT = t + 0.8;
          c.J = null;
        }
      }
      updDrops(c.drops, dt, 210, (p) => {
        const r = Math.hypot(p.x, p.y);
        if (r < 86) { addRipple(c.rip, p.x, p.y, 5 + p.size * 3, 0.8, 0.7); Snd.plip(0.016); }
        else if (r < 104) c.wet.push({ x: p.x, y: p.y, r: 1.6 + rnd() * 1.4, age: 0, life: 9 + rnd() * 4, rot: rnd() * 3 });
      });
      updRipples(c.rip, dt);
      updWet(c.wet, dt);
    };

    c.draw = function (ctx, t) {
      if (!c.gRound) {
        c.gRound = ctx.createLinearGradient(0, -5.6, 0, 5.6);
        c.gRound.addColorStop(0, 'rgba(0,0,0,0.3)'); c.gRound.addColorStop(0.3, 'rgba(255,255,255,0.1)');
        c.gRound.addColorStop(0.5, 'rgba(255,255,255,0.22)'); c.gRound.addColorStop(0.72, 'rgba(255,255,255,0.05)');
        c.gRound.addColorStop(1, 'rgba(0,0,0,0.3)');
        c.gPad = ctx.createRadialGradient(-3, -4, 1, 0, 0, 12);
        c.gPad.addColorStop(0, '#7dba4a'); c.gPad.addColorStop(0.7, '#529034'); c.gPad.addColorStop(1, '#3a7224');
      }
      // 水の中の鯉
      for (const f of c.fish) {
        if (f.hidden) continue;
        const a = fishAlpha(f, t);
        if (a <= 0) continue;
        const p = fishPos(f, t), hd = fishHead(f, t);
        ctx.save();
        ctx.translate(p[0], p[1]); ctx.rotate(hd);
        const k = 0.85 + 0.15 * a;
        ctx.scale(k, k);
        ctx.globalAlpha = 0.88 * a;
        koi(ctx, f.kind, Math.sin(t * 6 + f.ph) * 0.32);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(45,125,135,0.17)';
      ctx.beginPath(); ctx.arc(0, 0, 87, 0, TAU); ctx.fill();
      // 跳ねている鯉の影
      if (c.J) {
        const J = c.J, p = D.clamp((t - J.t0) / J.dur, 0, 1), h = Math.sin(Math.PI * p);
        const gx = D.lerp(J.ax, J.bx, p), gy = D.lerp(J.ay, J.by, p);
        ctx.save(); ctx.translate(gx + 3 * h, gy + 4 * h); ctx.rotate(J.hd);
        ctx.globalAlpha = 0.25 * (1 - 0.4 * h);
        ctx.fillStyle = '#0d3036';
        ctx.beginPath(); ctx.ellipse(0, 0, 12, 4.5, 0, 0, TAU); ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1;
      }
      // 波紋ときらめき
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, 86.5, 0, TAU); ctx.clip();
      drawRipples(ctx, c.rip, 'rgba(235,255,255,1)', 'rgba(20,70,80,1)');
      for (const s of c.shim) {
        ctx.save();
        ctx.translate(s.x + s.ax * Math.sin(t * s.w + s.ph), s.y + s.ay * Math.cos(t * s.w * 0.8 + s.ph));
        ctx.rotate(-0.55);
        ctx.globalAlpha = 0.16 + 0.1 * Math.sin(t * 0.9 + s.ph);
        ctx.drawImage(SP.soft, -s.L / 2, -2.2, s.L, 4.4);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      for (const p of c.pads) pad(ctx, p, t);
      drawWet(ctx, c.wet, 'rgba(45,38,30,0.5)');
    };
    c.drawOver = function (ctx, t) {
      if (c.J) {
        const J = c.J, p = D.clamp((t - J.t0) / J.dur, 0, 1), h = Math.sin(Math.PI * p);
        const gx = D.lerp(J.ax, J.bx, p), gy = D.lerp(J.ay, J.by, p);
        const vx = J.bx - J.ax, vy = (J.by - J.ay) - J.hgt * Math.PI * Math.cos(Math.PI * p);
        ctx.save();
        ctx.translate(gx, gy - J.hgt * h);
        ctx.rotate(Math.atan2(vy, vx));
        const k = 1 + 0.25 * h;
        ctx.scale(k, k);
        koi(ctx, c.fish[J.k].kind, Math.sin(t * 16) * 0.45);
        ctx.restore();
      }
      drawDrops(ctx, c.drops);
    };

    c.wake = function (t) {
      c.awake = true; c.wakeT = t;
      c.after(t, 0.85, (tt) => c.jump(tt, true, 0));
      return 3.9;
    };
    c.encore = function (t) {
      c.after(t, 0.3, (tt) => { if (!c.jump(tt, true)) c.jump(tt, true, 0); });
      return 3.0;
    };
    c.idle = function (t) { return c.awake && c.jump(t, false); };
  })();

  /* =====================================================================
     2: すなば — バケツで 砂のプリン
     ===================================================================== */
  (function () {
    const c = mk(2);
    const K = 1.6; // バケツや砂のプリンは大きめに（内側の座標 × K）
    c.spots = [[-15, 3], [9, 5], [-4, -18]];
    c.pud = []; c.mounds = []; c.grains = []; c.dust = []; c.specks = [];
    c.rest = [18, 21];
    c.bk = { x: 18, y: 21, rot: 0, lift: 0, an: null };
    c.next = 0;
    const WET = D.hex('#c6a06a'), DRY = D.hex('#e2c896');

    c.drawBase = function (g) {
      const R2 = D.rng(3003);
      rimShadow(g);
      g.fillStyle = '#3b2816';
      g.beginPath(); g.arc(0, 0, 101.5, 0, TAU); g.arc(0, 0, 87, 0, TAU, true); g.fill();
      // 砂
      const sg = g.createRadialGradient(-22, -26, 4, 0, 0, 90);
      sg.addColorStop(0, '#f2e0b8'); sg.addColorStop(0.6, '#e4cb9b'); sg.addColorStop(1, '#d3b480');
      g.fillStyle = sg;
      g.beginPath(); g.arc(0, 0, 89, 0, TAU); g.fill();
      for (let i = 0; i < 26; i++) {
        const a = R2() * TAU, d = Math.sqrt(R2()) * 75, r = 8 + R2() * 16;
        const x = Math.cos(a) * d, y = Math.sin(a) * d;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, R2() < 0.5 ? 'rgba(255,248,225,0.22)' : 'rgba(150,115,60,0.14)');
        gr.addColorStop(1, 'rgba(150,115,60,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      speckle(g, R2, 0, 88, 3000, ['#c9ab76', '#f7ead0', '#b8965f', '#dcc08e', '#a88958', '#fff6e2'], 0.3, 0.85);
      // 指でかいた跡・小さなくぼみ
      g.lineCap = 'round';
      const marks = [[[-50, 30], [-30, 52], [-6, 56]], [[40, -48], [55, -30], [58, -8]]];
      for (const m of marks) {
        g.strokeStyle = 'rgba(130,95,50,0.28)'; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(m[0][0], m[0][1]); g.quadraticCurveTo(m[1][0], m[1][1], m[2][0], m[2][1]); g.stroke();
        g.strokeStyle = 'rgba(255,250,235,0.5)'; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(m[0][0] - 1, m[0][1] - 1); g.quadraticCurveTo(m[1][0] - 1, m[1][1] - 1, m[2][0] - 1, m[2][1] - 1); g.stroke();
      }
      for (const d of [[46, 14], [-50, -2], [6, -52]]) {
        const gr = g.createRadialGradient(d[0] + 0.6, d[1] + 0.8, 0, d[0], d[1], 3.2);
        gr.addColorStop(0, 'rgba(120,85,40,0.35)'); gr.addColorStop(0.7, 'rgba(120,85,40,0.15)'); gr.addColorStop(1, 'rgba(255,250,230,0.35)');
        g.fillStyle = gr; g.beginPath(); g.arc(d[0], d[1], 3.2, 0, TAU); g.fill();
      }
      innerShadow(g, 89, 0.36);
      // スコップ（さしてある）
      g.save(); g.translate(-8, 50); g.rotate(-0.55); g.scale(1.35, 1.35);
      g.fillStyle = 'rgba(80,55,20,0.25)'; g.beginPath(); g.ellipse(6, 3, 9, 2.5, 0.5, 0, TAU); g.fill();
      g.fillStyle = '#2f9ad8'; g.beginPath(); g.moveTo(-4.5, 0); g.quadraticCurveTo(-4.2, -9, 0, -10); g.quadraticCurveTo(4.2, -9, 4.5, 0); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(-1.8, -5, 1, 3.5, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffd33d'; g.fillRect(-1.3, -24, 2.6, 15);
      g.fillStyle = '#f0b800'; g.beginPath(); g.ellipse(0, -25, 3.2, 2.2, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(200,170,120,0.85)'; g.beginPath(); g.ellipse(0, 0.5, 5.5, 1.8, 0, 0, TAU); g.fill();
      g.restore();
      // 丸太のふち
      const N = 34;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU, x = Math.cos(a) * 95, y = Math.sin(a) * 95;
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x + 1.3, y + 1.8, 5.6, 0, TAU); g.fill();
      }
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU, x = Math.cos(a) * 95, y = Math.sin(a) * 95, r = 5.3 + R2() * 0.6;
        g.fillStyle = '#5a3a1f'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        const wg = g.createRadialGradient(x - 1.2, y - 1.5, 0.3, x, y, r - 1);
        wg.addColorStop(0, '#e2b77d'); wg.addColorStop(0.7, '#c49158'); wg.addColorStop(1, '#a87342');
        g.fillStyle = wg; g.beginPath(); g.arc(x, y, r - 1.1, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(110,65,30,0.4)'; g.lineWidth = 0.35;
        for (let k = 1; k <= 3; k++) { g.beginPath(); g.arc(x + 0.2, y + 0.2, (r - 1.1) * k / 4 + R2() * 0.3, 0, TAU); g.stroke(); }
        g.strokeStyle = 'rgba(80,45,20,0.5)'; g.lineWidth = 0.4;
        const ca = R2() * TAU;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ca) * (r - 1.5), y + Math.sin(ca) * (r - 1.5)); g.stroke();
        g.strokeStyle = 'rgba(255,235,200,0.35)'; g.lineWidth = 0.6;
        g.beginPath(); g.arc(x, y, r - 0.6, Math.PI * 1.05, Math.PI * 1.6); g.stroke();
      }
    };

    function bucket(ctx, b) {
      const gy = b.y;
      // 影
      const sh = D.clamp(1 - b.lift / 40, 0.3, 1);
      ctx.fillStyle = 'rgba(80,50,15,' + 0.25 * sh + ')';
      ctx.beginPath(); ctx.ellipse(b.x + 4 + b.lift * 0.15, gy + 1.5 + b.lift * 0.2, 11 * sh + 2, 3.2 * sh + 0.5, 0, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(b.x, gy - b.lift - 9.5); ctx.rotate(b.rot); ctx.translate(0, 9.5);
      // 本体
      ctx.fillStyle = c.gBk;
      ctx.beginPath();
      ctx.moveTo(-10.5, -19); ctx.lineTo(-7.5, 0);
      ctx.ellipse(0, 0, 7.5, 2.2, 0, Math.PI, 0, true);
      ctx.lineTo(10.5, -19); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(0, -15.5, 9.9, 2.7, 0, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.moveTo(-7.5, -17); ctx.lineTo(-5.4, -2.5); ctx.lineTo(-4, -2.5); ctx.lineTo(-5.8, -17); ctx.closePath(); ctx.fill();
      // 口
      ctx.fillStyle = Math.cos(b.rot) > 0 ? '#b52c66' : '#d9467f';
      ctx.beginPath(); ctx.ellipse(0, -19, 10.5, 3, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff9fc8'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(0, -19, 10.5, 3, 0, 0, TAU); ctx.stroke();
      // 取っ手
      ctx.strokeStyle = '#e8508e'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-10.3, -17.5); ctx.bezierCurveTo(-8, -7, 8, -7, 10.3, -17.5); ctx.stroke();
      ctx.restore();
    }
    function pudding(ctx, p, t) {
      const dry = D.clamp((t - p.t0) / 50, 0, 1);
      const sq = p.sq, cr = p.cr;
      const h = 15 * (1 - 0.8 * sq), wt = 9 * (1 + 0.35 * sq), wb = 11 * (1 + 0.38 * sq);
      const x = p.x, y = p.y;
      ctx.fillStyle = 'rgba(100,70,25,0.22)';
      ctx.beginPath(); ctx.ellipse(x + 4, y + 1.6, wb + 2.5, 3.8, 0, 0, TAU); ctx.fill();
      const base = [D.lerp(WET[0], DRY[0], dry), D.lerp(WET[1], DRY[1], dry), D.lerp(WET[2], DRY[2], dry)];
      const gr = ctx.createLinearGradient(x - wb, 0, x + wb, 0);
      gr.addColorStop(0, D.mix(base, [255, 245, 220], 0.35)); gr.addColorStop(0.45, D.mix(base, base, 0)); gr.addColorStop(1, D.mix(base, [70, 45, 15], 0.3));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(x - wt, y - h);
      ctx.lineTo(x - wb, y);
      ctx.ellipse(x, y, wb, 3.6, 0, Math.PI, 0, true);
      const by = y - h + 7.5 * cr;
      ctx.lineTo(x + D.lerp(wb, wt, 1 - 7.5 * cr / Math.max(h, 1)), by);
      ctx.quadraticCurveTo(x + wt - 1.5 - 2 * cr, y - h + 5.5 * cr, x + wt - 8 * cr, y - h);
      ctx.closePath(); ctx.fill();
      // バケツのみぞ
      ctx.strokeStyle = 'rgba(80,50,15,0.13)'; ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let k = -2; k <= 2; k++) {
        if (k === 2 && cr > 0.2) continue;
        const u = k / 2.7;
        ctx.moveTo(x + u * wt, y - h + 1.5); ctx.lineTo(x + u * wb, y + 3.6 * Math.sqrt(1 - u * u) - 0.5);
      }
      ctx.stroke();
      // 上の面
      ctx.save();
      if (cr > 0) { ctx.beginPath(); ctx.rect(x - wt - 2, y - h - 5, 2 * wt + 2 - 8 * cr, 10); ctx.clip(); }
      ctx.fillStyle = D.mix(base, [255, 248, 228], 0.28);
      ctx.beginPath(); ctx.ellipse(x, y - h, wt, 3.1 * (1 - 0.3 * sq), 0, 0, TAU); ctx.fill();
      ctx.restore();
      if (cr > 0.03) {
        ctx.strokeStyle = D.mix(base, [60, 40, 10], 0.35); ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(x + D.lerp(wb, wt, 1 - 7.5 * cr / Math.max(h, 1)), by);
        ctx.quadraticCurveTo(x + wt - 1.5 - 2 * cr, y - h + 5.5 * cr, x + wt - 8 * cr, y - h); ctx.stroke();
      }
      // ざらざら
      ctx.fillStyle = 'rgba(90,60,20,0.18)';
      for (let i = 0; i < p.tex.length; i += 2) ctx.fillRect(x + p.tex[i] * wb * 0.85, y - h + 2 + p.tex[i + 1] * h * 0.8, 0.6, 0.6);
      // くずれた砂の山
      if (p.pile.length) {
        const n = p.pile.length;
        const rx = Math.min(1.6 + n * 0.28, 7.5);
        ctx.fillStyle = D.mix(base, [255, 250, 230], 0.12);
        ctx.beginPath(); ctx.ellipse(x + wb + 1.5, y + 0.8, rx, rx * 0.42, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = D.mix(base, [70, 45, 15], 0.2);
        for (const q of p.pile) ctx.fillRect(x + q[0] - 0.4, y + q[1] - 0.4, 0.8, 0.8);
      }
    }
    function mound(ctx, m) {
      const gr = ctx.createRadialGradient(m.x - 3, m.y - 3, 0.5, m.x, m.y - 1, 15);
      gr.addColorStop(0, '#ecd7ab'); gr.addColorStop(0.7, '#d6b884'); gr.addColorStop(1, 'rgba(205,175,125,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.ellipse(m.x, m.y - 1, 15, 6.5, 0, 0, TAU); ctx.fill();
    }
    function moveBucket(t, fx, fy, tx, ty, r0, r1, dur, lift) {
      c.bk.an = { t0: t, fx, fy, tx, ty, r0, r1, dur, lift };
    }
    function newPud(k, t) {
      const sp = c.spots[k];
      const tex = [];
      for (let i = 0; i < 26; i++) tex.push(rnd() * 2 - 1, rnd());
      const p = { k, x: sp[0], y: sp[1], t0: t, cr: 0, crT: 0, sq: 0, colT: -1, tex, pile: [], lastG: 0 };
      c.pud.push(p);
      c.pud.sort((a, b) => a.y - b.y);
      return p;
    }
    function dustBurst(x, y) {
      for (let i = 0; i < 16; i++) {
        const a = rnd() * TAU, sp = 12 + rnd() * 18;
        c.dust.push({ x: x + Math.cos(a) * 9, y: y + Math.sin(a) * 3, z: 1, vx: Math.cos(a) * sp * 0.7, vy: Math.sin(a) * sp * 0.35, vz: 12 + rnd() * 14 });
      }
    }
    function makePudding(t) {
      const k = c.next;
      c.next = (c.next + 1) % c.spots.length;
      const sp = c.spots[k];
      let d0 = 0;
      const old = c.pud.find((p) => p.k === k);
      if (old) { old.colT = t; d0 = 1.5; Snd.trickle(1.1); }
      c.after(t, d0, (tt) => moveBucket(tt, c.rest[0], c.rest[1], sp[0], sp[1], 0, Math.PI, 0.85, 20));
      c.after(t, d0 + 0.85, (tt) => {
        Snd.thump();
        dustBurst(sp[0], sp[1]);
        newPud(k, tt);
        c.bk.x = sp[0]; c.bk.y = sp[1]; c.bk.rot = Math.PI; c.bk.lift = 0;
      });
      c.after(t, d0 + 1.45, (tt) => { Snd.pop(); moveBucket(tt, sp[0], sp[1], c.rest[0], c.rest[1], Math.PI, Math.PI * 2, 1.1, 24); });
      c.after(t, d0 + 2.9, (tt) => {
        const p = c.pud.find((q) => q.k === k && q.colT < 0);
        if (p) { p.crT = 0.5; Snd.trickle(1.2); }
      });
      return d0 + 3.9;
    }

    c.update = function (dt, t) {
      c.baseUpdate(t);
      const b = c.bk;
      if (b.an) {
        const a = b.an, p = D.clamp((t - a.t0) / a.dur, 0, 1), e = D.easeInOut(p);
        b.x = D.lerp(a.fx, a.tx, e); b.y = D.lerp(a.fy, a.ty, e);
        b.rot = D.lerp(a.r0, a.r1, D.easeInOut(D.clamp(p * 1.25 - 0.1, 0, 1)));
        b.lift = Math.sin(Math.PI * p) * a.lift;
        if (p >= 1) { b.an = null; b.rot = b.rot % TAU; b.lift = 0; }
      }
      for (let i = c.pud.length - 1; i >= 0; i--) {
        const p = c.pud[i];
        if (p.cr < p.crT) {
          p.cr = Math.min(p.crT, p.cr + dt * 0.45);
          if (t - p.lastG > 0.07) {
            p.lastG = t;
            const h = 15;
            c.grains.push({ p, x: p.x + 9 - 6 * p.cr, y: p.y - h + 3 * p.cr, vx: 5 + rnd() * 9, vy: -4 + rnd() * 3, gy: p.y + 0.3 + rnd() * 2.6 });
          }
        }
        if (p.colT >= 0) {
          p.sq = D.smooth((t - p.colT) / 1.3);
          if (rnd() < 0.5) c.grains.push({ p: null, x: p.x + (rnd() - 0.5) * 22, y: p.y - 15 * (1 - p.sq), vx: (rnd() - 0.5) * 14, vy: -2, gy: p.y + (rnd() - 0.3) * 4 });
          if (p.sq >= 1) { c.mounds.push({ x: p.x, y: p.y }); if (c.mounds.length > 3) c.mounds.shift(); c.pud.splice(i, 1); }
        }
      }
      for (let i = c.grains.length - 1; i >= 0; i--) {
        const g = c.grains[i];
        g.vy += 140 * dt; g.x += g.vx * dt; g.y += g.vy * dt;
        if (g.y >= g.gy && g.vy > 0) {
          c.grains.splice(i, 1);
          if (g.p && c.pud.includes(g.p)) { g.p.pile.push([g.x - g.p.x, g.gy - g.p.y]); if (g.p.pile.length > 45) g.p.pile.shift(); }
          else { c.specks.push({ x: g.x, y: g.gy, age: 0 }); }
        }
      }
      for (let i = c.dust.length - 1; i >= 0; i--) {
        const d = c.dust[i];
        d.vz -= 120 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.vx *= 1 - dt * 1.5; d.vy *= 1 - dt * 1.5;
        if (d.z <= 0) { c.dust.splice(i, 1); c.specks.push({ x: d.x, y: d.y, age: 0 }); }
      }
      for (let i = c.specks.length - 1; i >= 0; i--) { c.specks[i].age += dt; if (c.specks[i].age > 40) c.specks.splice(i, 1); }
      if (c.specks.length > 160) c.specks.splice(0, c.specks.length - 160);
    };

    c.draw = function (ctx, t) {
      if (!c.gBk) {
        c.gBk = ctx.createLinearGradient(-10.5, 0, 10.5, 0);
        c.gBk.addColorStop(0, '#ff9cc6'); c.gBk.addColorStop(0.4, '#ff5f9e'); c.gBk.addColorStop(1, '#c42f6d');
      }
      ctx.save(); ctx.scale(K, K);
      ctx.fillStyle = 'rgba(150,115,65,0.55)';
      for (const s of c.specks) { ctx.globalAlpha = 1 - s.age / 40; ctx.fillRect(s.x - 0.45, s.y - 0.45, 0.9, 0.9); }
      ctx.globalAlpha = 1;
      for (const m of c.mounds) mound(ctx, m);
      // 奥から順に
      const items = c.pud.map((p) => ({ y: p.y, p }));
      items.push({ y: c.bk.y + (c.bk.an || c.bk.lift > 0 ? 0.5 : 0), b: true });
      items.sort((a, b) => a.y - b.y);
      for (const it of items) { if (it.b) bucket(ctx, c.bk); else pudding(ctx, it.p, t); }
      ctx.fillStyle = '#c9a56d';
      for (const g of c.grains) ctx.fillRect(g.x - 0.5, g.y - 0.5, 1, 1);
      ctx.fillStyle = 'rgba(205,175,125,0.95)';
      for (const d of c.dust) ctx.fillRect(d.x - 0.55, d.y - d.z - 0.55, 1.1, 1.1);
      ctx.restore();
    };
    c.wake = function (t) {
      c.awake = true; c.wakeT = t;
      return 0.6 + makePuddingLater(t, 0.6);
    };
    function makePuddingLater(t, d) {
      // 先に所要時間を計算するため、その場で予約する
      const k = c.next;
      const has = c.pud.some((p) => p.k === k);
      c.after(t, d, (tt) => makePudding(tt));
      return (has ? 1.5 : 0) + 3.9;
    }
    c.encore = function (t) { return 0.3 + makePuddingLater(t, 0.3); };
    c.idle = function (t) {
      if (!c.awake) return false;
      const cand = c.pud.filter((p) => p.colT < 0 && p.cr >= p.crT && p.crT < 0.95);
      if (!cand.length) return false;
      const p = cand[(rnd() * cand.length) | 0];
      p.crT = Math.min(1, p.crT + 0.12);
      Snd.trickle(0.5);
      return true;
    };
  })();

  /* =====================================================================
     3: きりかぶ — すずめが くる
     ===================================================================== */
  (function () {
    const c = mk(3);
    const R = D.rng(4004);
    const K = 1.7; // すずめと種は大きめに（内側の座標 × K）
    c.seeds = [];
    function sprinkle(n, R0, fall) {
      for (let i = 0; i < n; i++) {
        const a = R0() * TAU, d = 5 + Math.sqrt(R0()) * 22;
        c.seeds.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.95, rot: R0() * TAU, st: 0, z: fall ? 30 + R0() * 25 : 0, vz: 0, tg: null });
      }
      if (c.seeds.length > 40) c.seeds.splice(0, c.seeds.length - 40);
    }
    sprinkle(14, R, false);
    c.birds = [];

    c.drawBase = function (g) {
      const R2 = D.rng(4005);
      // 根っこ
      const roots = [0.35, 1.45, 2.55, 3.75, 4.95];
      for (const a0 of roots) {
        const a = a0 + (R2() - 0.5) * 0.3, len = 109 + R2() * 6, w = 15 + R2() * 4;
        g.save(); g.rotate(a);
        g.fillStyle = 'rgba(20,35,10,0.3)';
        g.beginPath(); g.moveTo(80, -w + 3); g.bezierCurveTo(96, -w * 0.8 + 3, len - 2, -5, len + 2, 3);
        g.bezierCurveTo(len - 2, 10, 96, w * 0.8 + 3, 80, w + 3); g.closePath(); g.fill();
        const gr = g.createLinearGradient(80, 0, len + 1, 0);
        gr.addColorStop(0, '#4d3524'); gr.addColorStop(0.65, '#5a412e'); gr.addColorStop(1, 'rgba(90,70,45,0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(80, -w); g.bezierCurveTo(96, -w * 0.8, len - 3, -6, len, 0);
        g.bezierCurveTo(len - 3, 6, 96, w * 0.8, 80, w); g.closePath(); g.fill();
        const hl = g.createLinearGradient(0, -w, 0, w);
        hl.addColorStop(0, 'rgba(255,230,190,0.18)'); hl.addColorStop(0.5, 'rgba(255,230,190,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.18)');
        g.fillStyle = hl;
        g.beginPath(); g.moveTo(80, -w); g.bezierCurveTo(96, -w * 0.8, len - 3, -6, len, 0);
        g.bezierCurveTo(len - 3, 6, 96, w * 0.8, 80, w); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(30,20,10,0.35)'; g.lineWidth = 0.6;
        for (let k = 0; k < 6; k++) { const yy = (R2() - 0.5) * w * 1.4; g.beginPath(); g.moveTo(84, yy); g.quadraticCurveTo(96, yy * 0.7, len - 6, yy * 0.25); g.stroke(); }
        // 先は土と草にもぐる
        g.lineCap = 'round';
        for (let k = 0; k < 14; k++) {
          const x = len - 10 + R2() * 10, y = (R2() - 0.5) * 9, aa = R2() * TAU;
          g.strokeStyle = ['#5b8f2e', '#77ad40', '#4d7f26'][(R2() * 3) | 0]; g.lineWidth = 0.9;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(aa) * 3, y + Math.sin(aa) * 3); g.stroke();
        }
        g.restore();
      }
      rimShadow(g, 101);
      // 樹皮（外周）
      const pts = [];
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * TAU;
        const r = 100 + Math.sin(a * 7 + 1) * 0.9 + Math.sin(a * 13) * 0.7 + (R2() - 0.5) * 1.6;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      g.fillStyle = '#4a3322';
      g.beginPath(); D.smoothClosed(g, pts); g.fill();
      g.lineCap = 'round';
      for (let i = 0; i < 380; i++) {
        const a = R2() * TAU, r0 = 88.5 + R2() * 9, l = 1.5 + R2() * 4;
        g.strokeStyle = R2() < 0.55 ? 'rgba(25,15,8,0.6)' : 'rgba(120,90,62,0.55)';
        g.lineWidth = 0.5 + R2() * 0.8;
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        g.lineTo(Math.cos(a + 0.004) * (r0 + l), Math.sin(a + 0.004) * (r0 + l)); g.stroke();
      }
      for (let i = 0; i < 40; i++) {
        const a = -0.6 + R2() * 2.2, r0 = 90 + R2() * 9;
        g.fillStyle = ['rgba(110,145,55,0.75)', 'rgba(135,165,70,0.7)', 'rgba(85,120,40,0.7)'][(R2() * 3) | 0];
        g.beginPath(); g.arc(Math.cos(a) * r0, Math.sin(a) * r0, 1 + R2() * 2.2, 0, TAU); g.fill();
      }
      // 辺材
      g.fillStyle = '#e8cd9c';
      g.beginPath(); g.arc(0, 0, 89.5, 0, TAU); g.fill();
      // 心材
      const hg = g.createRadialGradient(-3, 2, 2, 0, 0, 86);
      hg.addColorStop(0, '#b98549'); hg.addColorStop(0.35, '#cf9f63'); hg.addColorStop(1, '#ddb57c');
      g.fillStyle = hg;
      g.beginPath(); g.arc(0, 0, 85.5, 0, TAU); g.fill();
      // 年輪
      for (let k = 0; k < 25; k++) {
        const rr = 3 + k * 3.35 + R2() * 0.8;
        g.strokeStyle = 'rgba(125,72,30,' + (0.22 + R2() * 0.2) + ')';
        g.lineWidth = 0.45 + R2() * 0.55;
        g.beginPath();
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * TAU;
          const w = rr + Math.sin(a * 3 + k) * 0.6 * (rr / 40) + Math.sin(a * 5 + k * 2) * 0.4 * (rr / 40);
          const x = -3 * (1 - rr / 90) + Math.cos(a) * w, y = 2 * (1 - rr / 90) + Math.sin(a) * w;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      // のこぎりの跡
      g.strokeStyle = 'rgba(255,240,210,0.09)'; g.lineWidth = 1.6;
      for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(-160, 40 + k * 2, 160 + k * 9, -0.55, 0.55); g.stroke(); }
      // ひび
      for (const ca of [0.9, 3.9]) {
        g.strokeStyle = 'rgba(70,40,18,0.75)'; g.lineWidth = 1.0;
        g.beginPath();
        let x = Math.cos(ca) * 8, y = Math.sin(ca) * 8;
        g.moveTo(x, y);
        for (let k = 1; k < 9; k++) {
          const d = 8 + k * 6, a = ca + (R2() - 0.5) * 0.08;
          x = Math.cos(a) * d; y = Math.sin(a) * d; g.lineTo(x, y);
        }
        g.stroke();
      }
      g.fillStyle = '#7d5129'; g.beginPath(); g.arc(-3, 2, 2.4, 0, TAU); g.fill();
      lightOverlay(g, 0, 101, 0.8);
    };

    function sparrow(ctx, flap, flying) {
      ctx.fillStyle = '#5b3c22';
      ctx.beginPath(); ctx.moveTo(-6, -8.5); ctx.lineTo(-15.5, -6.6); ctx.lineTo(-15, -4.2); ctx.lineTo(-5.5, -5.6); ctx.closePath(); ctx.fill();
      if (!flying) {
        ctx.strokeStyle = '#9b7456'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-0.5, -4.5); ctx.lineTo(-1.6, 0); ctx.moveTo(1.5, -4.5); ctx.lineTo(1.9, 0); ctx.stroke();
      }
      if (flying) {
        ctx.save(); ctx.translate(-1, -11.5); ctx.rotate(-0.4 + Math.sin(flap) * 0.95);
        ctx.fillStyle = '#5e3c20'; ctx.beginPath(); ctx.ellipse(-6.5, 0, 8.5, 3, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = c.gBody;
      ctx.beginPath(); ctx.ellipse(-1, -9, 8.6, 5.6, -0.12, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(50,30,15,0.6)'; ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(-6, -12); ctx.lineTo(-3, -13.2); ctx.moveTo(-5, -10.5); ctx.lineTo(-1.5, -12); ctx.moveTo(-1, -13.5); ctx.lineTo(1.5, -14);
      ctx.stroke();
      if (!flying) {
        ctx.fillStyle = '#7b4e2b';
        ctx.beginPath(); ctx.ellipse(-3.2, -10, 6.8, 3.5, -0.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(235,215,180,0.75)'; ctx.lineWidth = 0.55;
        ctx.beginPath(); ctx.moveTo(-6.5, -9.6); ctx.lineTo(-1, -10.8); ctx.stroke();
        ctx.strokeStyle = 'rgba(40,25,12,0.6)';
        ctx.beginPath(); ctx.moveTo(-8.5, -8.6); ctx.lineTo(-4, -9.2); ctx.moveTo(-8, -7.6); ctx.lineTo(-3.5, -8); ctx.stroke();
      }
      ctx.fillStyle = '#7a4120'; ctx.beginPath(); ctx.arc(6, -14, 4.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f4efe4'; ctx.beginPath(); ctx.ellipse(6.3, -12.4, 3.8, 2.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a17';
      ctx.beginPath(); ctx.ellipse(6.2, -12.2, 1.2, 0.9, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(8.6, -10.5, 1.9, 1.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3b3532'; ctx.beginPath(); ctx.moveTo(9.8, -15.2); ctx.lineTo(13.4, -14.1); ctx.lineTo(9.8, -13.0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(8.2, -15.0, 0.85, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(8.45, -15.25, 0.3, 0, TAU); ctx.fill();
      if (flying) {
        ctx.save(); ctx.translate(-1, -10.5); ctx.rotate(-0.25 + Math.sin(flap) * 1.0);
        ctx.fillStyle = '#7b4e2b'; ctx.beginPath(); ctx.ellipse(-6.5, 0, 9, 3.3, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(235,215,180,0.7)'; ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(-12, 0.5); ctx.lineTo(-2, -0.5); ctx.stroke();
        ctx.restore();
      }
    }

    function addBird(t, delay) {
      const id = c.birds.length;
      const spots = [[-12, -4], [12, 2], [-4, 16]];
      const tgt = spots[id % 3];
      // 画面の外（上の方）から飛んでくる
      const V = D.view;
      const sx = id % 2 === 0 ? -60 : V.W + 60, sy = -80 - id * 30;
      const L0 = c.toLocal(sx, sy), L = [L0[0] / K, L0[1] / K];
      const b = { x: L[0], y: L[1], z: 0, face: L[0] < tgt[0] ? 1 : -1, st: 'wait', t0: t + delay, dur: 1.6, fx: L[0], fy: L[1], tx: tgt[0], ty: tgt[1], next: 0, tilt: 0, goal: null, ph: rnd() * 6 };
      c.birds.push(b);
      return b;
    }
    function nearestSeed(b) {
      let best = null, bd = 1e9;
      for (const s of c.seeds) {
        if (s.st || s.z > 0 || (s.tg && s.tg !== b)) continue;
        const d = Math.hypot(s.x - b.x, s.y - b.y);
        if (d < bd) { bd = d; best = s; }
      }
      return best;
    }
    // ほかのすずめと重ならないように
    function crowded(b, x, y) {
      for (const o of c.birds) {
        if (o === b || o.st === 'wait' || o.st === 'fly') continue;
        const ox = o.st === 'hop' ? o.fin[0] : o.x, oy = o.st === 'hop' ? o.fin[1] : o.y;
        if (Math.abs(ox - x) < 22 && Math.abs(oy - y) < 14) return true;
      }
      return false;
    }
    function startHop(b, t, tx, ty) {
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
      const step = Math.min(d, 6);
      b.st = 'hop'; b.t0 = t; b.dur = 0.2;
      b.fx = b.x; b.fy = b.y;
      b.tx = b.x + (d > 0 ? dx / d * step : 0); b.ty = b.y + (d > 0 ? dy / d * step : 0);
      b.fin = [tx, ty];
      if (Math.abs(dx) > 0.5) b.face = dx > 0 ? 1 : -1;
    }

    c.update = function (dt, t) {
      c.baseUpdate(t);
      for (const s of c.seeds) {
        if (s.z > 0 || s.vz) {
          s.vz -= 160 * dt; s.z += s.vz * dt;
          if (s.z <= 0) { s.z = 0; s.vz = Math.abs(s.vz) > 20 ? -s.vz * 0.3 : 0; }
        }
      }
      for (const b of c.birds) {
        if (b.st === 'wait') { if (t >= b.t0) b.st = 'fly'; else continue; }
        if (b.st === 'fly') {
          const p = D.clamp((t - b.t0) / b.dur, 0, 1), e = D.easeOut(p);
          b.x = D.lerp(b.fx, b.tx, e); b.y = D.lerp(b.fy, b.ty, e);
          b.z = Math.max(0, (1 - e) * 40 + Math.sin(Math.PI * p) * 10 - (p > 0.92 ? 0 : 0));
          if (p >= 1) { b.st = 'stand'; b.z = 0; b.next = t + 0.5; Snd.chirp(2); }
        } else if (b.st === 'hop') {
          const p = D.clamp((t - b.t0) / b.dur, 0, 1);
          b.x = D.lerp(b.fx, b.tx, p); b.y = D.lerp(b.fy, b.ty, p);
          b.z = Math.sin(Math.PI * p) * 3.5;
          if (p >= 1) {
            b.z = 0;
            if (Math.hypot(b.fin[0] - b.x, b.fin[1] - b.y) > 1.5) startHop(b, t + 0.05, b.fin[0], b.fin[1]);
            else { b.st = 'stand'; b.next = t + 0.15 + rnd() * 0.3; b.wantPeck = !!b.goal; }
          }
        } else if (b.st === 'peck') {
          const p = D.clamp((t - b.t0) / b.dur, 0, 1);
          b.tilt = 0.6 * Math.abs(Math.sin(p * TAU));
          if (p > 0.25 && b.goal && !b.goal.st) {
            if (Math.hypot(b.goal.x - b.x, b.goal.y - b.y) < 10) b.goal.st = 1;
          }
          if (p >= 1) { b.tilt = 0; b.st = 'stand'; b.next = t + 0.3 + rnd() * 0.8; b.goal = null; }
        } else if (b.st === 'stand') {
          if (t >= b.next) {
            const r = rnd();
            if (crowded(b, b.x, b.y)) {
              // となりと近すぎたら少しはなれる
              for (let k = 0; k < 10; k++) {
                const a = rnd() * TAU, d = rnd() * 24, x = Math.cos(a) * d, y = Math.sin(a) * d;
                if (!crowded(b, x, y)) { startHop(b, t, x, y); break; }
              }
              if (b.st === 'stand') b.next = t + 0.5;
            } else if (b.wantPeck || r < 0.3) { b.wantPeck = false; b.st = 'peck'; b.t0 = t; b.dur = 0.55; }
            else if (r < 0.75) {
              const s = rnd() < 0.75 ? nearestSeed(b) : null;
              let tx, ty;
              if (s) { ty = s.y; tx = s.x + (s.x > b.x ? -8 : 8); }
              if (!s || crowded(b, tx, ty)) {
                tx = null;
                for (let k = 0; k < 8; k++) {
                  const a = rnd() * TAU, d = rnd() * 24, x = Math.cos(a) * d, y = Math.sin(a) * d;
                  if (!crowded(b, x, y)) { tx = x; ty = y; break; }
                }
              } else { s.tg = b; b.goal = s; }
              if (tx === null) { b.face = -b.face; b.next = t + 0.8; }
              else startHop(b, t, tx, ty);
            } else { b.face = -b.face; b.next = t + 0.6 + rnd() * 1.2; }
          }
        }
      }
      // 食べられた種はからに
      for (const s of c.seeds) if (s.st === 1 && !s.husk) { s.husk = true; }
    };

    c.draw = function (ctx, t) {
      if (!c.gBody) {
        c.gBody = ctx.createLinearGradient(0, -15, 0, -3);
        c.gBody.addColorStop(0, '#83532d'); c.gBody.addColorStop(0.45, '#a57a4f');
        c.gBody.addColorStop(0.7, '#e6dbc6'); c.gBody.addColorStop(1, '#d6c8af');
      }
      ctx.save(); ctx.scale(K, K);
      for (const s of c.seeds) {
        ctx.save(); ctx.translate(s.x, s.y - s.z); ctx.rotate(s.rot);
        if (s.husk) {
          ctx.fillStyle = 'rgba(150,140,125,0.55)';
          ctx.beginPath(); ctx.ellipse(-0.7, 0.35, 1.5, 0.5, 0.3, 0, TAU); ctx.ellipse(0.8, -0.35, 1.4, 0.45, -0.2, 0, TAU); ctx.fill();
        } else {
          if (s.z === 0) { ctx.fillStyle = 'rgba(40,20,5,0.25)'; ctx.beginPath(); ctx.ellipse(0.5, 0.6, 2.1, 1.2, 0, 0, TAU); ctx.fill(); }
          ctx.fillStyle = '#353535';
          ctx.beginPath(); ctx.ellipse(0, 0, 2.1, 1.1, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(240,240,235,0.85)'; ctx.lineWidth = 0.35;
          ctx.beginPath(); ctx.moveTo(-1.6, -0.35); ctx.lineTo(1.6, -0.35); ctx.moveTo(-1.6, 0.4); ctx.lineTo(1.6, 0.4); ctx.stroke();
        }
        ctx.restore();
      }
      const list = c.birds.filter((b) => b.st !== 'wait' && b.st !== 'fly').sort((a, b) => a.y - b.y);
      for (const b of list) {
        ctx.fillStyle = 'rgba(40,20,5,0.28)';
        ctx.beginPath(); ctx.ellipse(b.x + 2, b.y + 0.8, 8, 2.4, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(b.x, b.y - b.z); ctx.scale(b.face, 1); ctx.rotate(b.tilt);
        sparrow(ctx, 0, false);
        ctx.restore();
      }
      ctx.restore();
    };
    c.drawOver = function (ctx, t) {
      ctx.save(); ctx.scale(K, K);
      for (const b of c.birds) {
        if (b.st !== 'fly') continue;
        if (b.z < 25) {
          ctx.fillStyle = 'rgba(40,20,5,' + 0.25 * (1 - b.z / 25) + ')';
          ctx.beginPath(); ctx.ellipse(b.x + 2 + b.z * 0.2, b.y + 0.8 + b.z * 0.25, 8, 2.4, 0, 0, TAU); ctx.fill();
        }
        ctx.save(); ctx.translate(b.x, b.y - b.z); ctx.scale(b.face, 1);
        sparrow(ctx, t * 26 + b.ph, b.z > 2);
        ctx.restore();
      }
      ctx.restore();
    };
    c.wake = function (t) {
      c.awake = true; c.wakeT = t;
      addBird(t, 0.7);
      addBird(t, 1.05);
      return 3.6;
    };
    c.encore = function (t) {
      const left = c.seeds.filter((s) => !s.st).length;
      if (left < 8) { sprinkle(10, rnd, true); Snd.trickle(0.5); }
      if (c.birds.length < 3) { addBird(t, 0.8); return 3.2; }
      c.after(t, 0.5, () => Snd.chirp(3));
      for (const b of c.birds) if (b.st === 'stand') b.next = t + 0.5;
      return 2.4;
    };
    c.idle = function (t) {
      if (!c.awake || !c.birds.length) return false;
      Snd.chirp(2 + (rnd() < 0.5 ? 1 : 0));
      const b = c.birds[(rnd() * c.birds.length) | 0];
      if (b.st === 'stand') { b.face = -b.face; b.next = t + 0.3; }
      return true;
    };
  })();

  /* =====================================================================
     4: たんぽぽの しばふ — わたげが とぶ
     ===================================================================== */
  (function () {
    const c = mk(4);
    const R = D.rng(5005);
    const K = 1.2; // 内側の座標 × K
    const P = [['p', -26, 8], ['p', -4, -12], ['f', 21, 0], ['p', 25, 24], ['f', -14, 28], ['p', 6, 22], ['f', -24, -12]];
    c.pl = P.map((p) => ({ type: p[0], x: p[1], y: p[2], h: 21 + R() * 5, lean: (R() - 0.5) * 0.2, ph: R() * 6, amt: 1, rel: null, open: 0, openT: -1 }));
    c.order = c.pl.slice().sort((a, b) => a.y - b.y);
    c.gust = 0;

    c.drawBase = function (g) {
      const R2 = D.rng(5006);
      rimShadow(g);
      g.fillStyle = '#5a4a32';
      g.beginPath(); g.arc(0, 0, 101, 0, TAU); g.arc(0, 0, 87, 0, TAU, true); g.fill();
      // 草
      const gg = g.createRadialGradient(-22, -26, 4, 0, 0, 90);
      gg.addColorStop(0, '#8cc958'); gg.addColorStop(0.6, '#6eaa3f'); gg.addColorStop(1, '#558f30');
      g.fillStyle = gg;
      g.beginPath(); g.arc(0, 0, 89, 0, TAU); g.fill();
      g.lineCap = 'round';
      const GC = ['#9bd462', '#6aa83a', '#4f8a2c', '#a9dc70', '#5d9a33', '#3f7424'];
      for (let i = 0; i < 1600; i++) {
        const a = R2() * TAU, d = Math.sqrt(R2()) * 87, x = Math.cos(a) * d, y = Math.sin(a) * d;
        const ang = R2() * TAU, l = 1.8 + R2() * 2.8;
        g.strokeStyle = GC[(R2() * GC.length) | 0]; g.lineWidth = 0.45 + R2() * 0.5;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l); g.stroke();
      }
      // クローバー
      for (let i = 0; i < 22; i++) {
        const a = R2() * TAU, d = 10 + Math.sqrt(R2()) * 74, x = Math.cos(a) * d, y = Math.sin(a) * d, r0 = R2() * TAU;
        for (let k = 0; k < 3; k++) {
          const la = r0 + (k / 3) * TAU;
          g.save(); g.translate(x, y); g.rotate(la);
          g.fillStyle = '#4c9433';
          g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-2.4, -1.2, -2.6, -3.6, -0.9, -3.8); g.quadraticCurveTo(0, -3.4, 0, -2.6);
          g.quadraticCurveTo(0, -3.4, 0.9, -3.8); g.bezierCurveTo(2.6, -3.6, 2.4, -1.2, 0, 0); g.fill();
          g.strokeStyle = 'rgba(210,240,190,0.55)'; g.lineWidth = 0.35;
          g.beginPath(); g.moveTo(-1.2, -2.2); g.lineTo(0, -1.6); g.lineTo(1.2, -2.2); g.stroke();
          g.restore();
        }
      }
      // しろつめくさの花
      for (let i = 0; i < 5; i++) {
        const a = R2() * TAU, d = 30 + R2() * 50, x = Math.cos(a) * d, y = Math.sin(a) * d;
        g.fillStyle = 'rgba(40,60,20,0.3)'; g.beginPath(); g.arc(x + 0.8, y + 1, 3, 0, TAU); g.fill();
        for (let k = 0; k < 22; k++) {
          const aa = R2() * TAU, dd = R2() * 2.6;
          g.fillStyle = R2() < 0.25 ? '#f1e6ea' : '#ffffff';
          g.beginPath(); g.ellipse(x + Math.cos(aa) * dd, y + Math.sin(aa) * dd, 0.9, 0.5, aa, 0, TAU); g.fill();
        }
      }
      innerShadow(g, 89, 0.3);
      // たんぽぽの葉（ロゼット）
      g.save(); g.scale(K, K);
      for (const p of c.order) {
        const n = 6;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU + R2() * 0.4, len = 12 + R2() * 6;
          g.save(); g.translate(p.x, p.y); g.rotate(a); g.scale(1, 0.55);
          g.fillStyle = k % 2 ? '#4f8f2d' : '#5e9e35';
          g.beginPath(); g.moveTo(0, 0);
          for (let s = 1; s <= 4; s++) { const u = s / 4.4; g.lineTo(len * u - 1.5, -3.4 * (1 - u * 0.6)); g.lineTo(len * u, -1.4 * (1 - u * 0.5)); }
          g.lineTo(len, 0);
          for (let s = 4; s >= 1; s--) { const u = s / 4.4; g.lineTo(len * u, 1.4 * (1 - u * 0.5)); g.lineTo(len * u - 1.5, 3.4 * (1 - u * 0.6)); }
          g.closePath(); g.fill();
          g.strokeStyle = 'rgba(210,235,170,0.5)'; g.lineWidth = 0.5;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke();
          g.restore();
        }
      }
      g.restore();
      // 小石のふち
      const PC = ['#e8e4da', '#d6d0c4', '#c9c2b4', '#f1ede4', '#ddd6c8'];
      for (let row = 0; row < 2; row++) {
        const N = row ? 46 : 40, rr = row ? 97.3 : 91.3;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU + row * 0.04 + (R2() - 0.5) * 0.04;
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr, r = (row ? 3.1 : 3.5) + R2() * 0.9;
          g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x + 0.8, y + 1.1, r, r * 0.85, a, 0, TAU); g.fill();
          const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 0.2, x, y, r * 1.1);
          gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, PC[(R2() * PC.length) | 0]); gr.addColorStop(1, '#9e978a');
          g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.85, a, 0, TAU); g.fill();
        }
      }
    };

    function headOf(p, t) {
      let L = p.lean + Math.sin(t * 1.3 + p.ph) * 0.03 + c.gust * (0.32 + 0.08 * Math.sin(t * 7 + p.ph));
      return { L, hx: p.x + Math.sin(L) * p.h, hy: p.y - Math.cos(L) * p.h };
    }
    function release(t, minAmt, perPuff) {
      let n = 0;
      for (const p of c.pl) {
        if (p.type !== 'p' || p.amt < minAmt) continue;
        const cnt = Math.round(perPuff * p.amt);
        p.rel = { t0: t, from: p.amt, to: Math.max(0.05, p.amt - cnt / perPuff), dur: 0.8 };
        for (let i = 0; i < cnt; i++) c.after(t, 0.05 + rnd() * 0.75, (tt) => spawnSeed(p, tt));
        n += cnt;
      }
      return n;
    }
    function spawnSeed(p, t) {
      const h = headOf(p, t);
      const a = rnd() * TAU, r = 5 + rnd() * 3;
      const s = c.toScreen((h.hx + Math.cos(a) * r) * K, (h.hy + Math.sin(a) * r) * K);
      const arr = D.fx.seeds;
      if (arr.length > 110) arr.shift();
      arr.push({ x: s[0], y: s[1], vx: 8 + rnd() * 70, vy: -8 - rnd() * 55, ph: rnd() * TAU, age: 0, life: 9 + rnd() * 8,
        sz: 0.7 + rnd() * 0.35, landed: false, la: 0, rot: (rnd() - 0.5) * 0.5, wv: 8 + rnd() * 26, rise: -(3 + rnd() * 11), wa: 8 + rnd() * 16 });
    }

    c.update = function (dt, t) {
      c.baseUpdate(t);
      c.gust *= Math.exp(-dt * 1.1);
      for (const p of c.pl) {
        if (p.type === 'p') {
          if (p.rel) {
            const u = D.clamp((t - p.rel.t0) / p.rel.dur, 0, 1);
            p.amt = D.lerp(p.rel.from, p.rel.to, D.easeOut(u));
            if (u >= 1) p.rel = null;
          } else if (c.awake && p.amt < 1) {
            p.amt = Math.min(1, p.amt + dt / (p.fast ? 1.2 : 26));
            if (p.amt >= 1) p.fast = false;
          }
        } else if (p.openT >= 0) p.open = D.easeOutBack((t - p.openT) / 0.9);
      }
    };
    c.draw = function (ctx, t) {
      ctx.save(); ctx.scale(K, K);
      for (const p of c.order) {
        const h = headOf(p, t);
        ctx.fillStyle = 'rgba(30,50,10,0.22)';
        ctx.beginPath(); ctx.ellipse(p.x + 5, p.y + 1.5, 6, 2, 0.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#7fa64c'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + Math.sin(h.L) * p.h * 0.2, p.y - p.h * 0.55, h.hx, h.hy); ctx.stroke();
        ctx.strokeStyle = 'rgba(230,245,200,0.4)'; ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(p.x - 0.4, p.y - 1);
        ctx.quadraticCurveTo(p.x - 0.4 + Math.sin(h.L) * p.h * 0.2, p.y - p.h * 0.55, h.hx - 0.4, h.hy + 1); ctx.stroke();
        if (p.type === 'p') {
          ctx.fillStyle = '#8e8a4a';
          ctx.beginPath(); ctx.arc(h.hx, h.hy, 1.8, 0, TAU); ctx.fill();
          if (p.amt > 0.02) {
            const sz = 19 * (0.4 + 0.6 * p.amt);
            ctx.globalAlpha = D.clamp(p.amt * 1.4, 0, 1);
            ctx.drawImage(SP.puff, h.hx - sz / 2, h.hy - sz / 2, sz, sz);
            ctx.globalAlpha = 1;
          }
        } else {
          const o = D.clamp(p.open, 0, 1.2);
          if (o < 1) {
            ctx.save(); ctx.translate(h.hx, h.hy); ctx.rotate(h.L);
            ctx.fillStyle = '#5f9532';
            ctx.beginPath(); ctx.ellipse(0, -2.5, 2.6 + o * 2, 4.4, 0, 0, TAU); ctx.fill();
            ctx.fillStyle = '#f2c21a';
            ctx.beginPath(); ctx.ellipse(0, -5.4, 1.5 + o * 2, 1.5 + o, 0, 0, TAU); ctx.fill();
            ctx.restore();
          }
          if (o > 0) {
            const sz = 15 * o;
            ctx.save(); ctx.translate(h.hx, h.hy - 1); ctx.rotate(h.L * 0.6); ctx.scale(1, 0.86);
            ctx.globalAlpha = D.clamp(o * 1.5, 0, 1);
            ctx.drawImage(SP.dflower, -sz / 2, -sz / 2, sz, sz);
            ctx.restore(); ctx.globalAlpha = 1;
          }
        }
      }
      ctx.restore();
    };
    c.wake = function (t) {
      c.awake = true; c.wakeT = t;
      c.after(t, 0.7, (tt) => { c.gust = 1; Snd.whoosh(2.0, 0.045); release(tt + 0.15, 0.3, 14); });
      c.after(t, 1.2, () => Snd.sparkle(6));
      c.pl.filter((p) => p.type === 'f').forEach((p, i) => {
        p.openT = t + 3.2 + i * 0.25;
        c.after(t, 3.2 + i * 0.25, () => Snd.note(4 + i, 0.03));
      });
      return 4.2;
    };
    c.encore = function (t) {
      const ok = c.pl.some((p) => p.type === 'p' && p.amt > 0.35);
      let d = 0.3;
      if (!ok) { for (const p of c.pl) if (p.type === 'p') { p.fast = true; p.rel = null; } d = 1.6; }
      c.after(t, d, (tt) => { c.gust = 1; Snd.whoosh(1.8, 0.04); release(tt + 0.1, 0.3, 12); });
      c.after(t, d + 0.5, () => Snd.sparkle(5));
      return d + 2.3;
    };
    c.idle = function (t) {
      if (!c.awake) return false;
      const cand = c.pl.filter((p) => p.type === 'p' && p.amt > 0.6 && !p.rel);
      if (!cand.length) return false;
      const p = cand[(rnd() * cand.length) | 0];
      c.gust = Math.max(c.gust, 0.35);
      p.rel = { t0: t, from: p.amt, to: p.amt - 0.25, dur: 0.6 };
      for (let i = 0; i < 3; i++) c.after(t, 0.1 + i * 0.15, (tt) => spawnSeed(p, tt));
      Snd.whoosh(1.0, 0.02);
      return true;
    };
  })();

  /* =====================================================================
     5: ふんすい — 水が ふきあがって にじ
     ===================================================================== */
  (function () {
    const c = mk(5);
    const K = 1.45, WATER = 86.5 / K, RIMO = 101 / K; // 噴水まわりは大きめに（内側の座標 × K）
    c.H = 0; c.Ht = 0; c.boostUntil = 0; c.rain = 0; c.rainT = 0;
    c.drops = []; c.rip = []; c.wet = []; c.emit = 0; c.drip = 0;
    c.shim = [];
    for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU, d = (30 + rnd() * 30) / K;
      c.shim.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, ax: (5 + rnd() * 6) / K, ay: (4 + rnd() * 5) / K, w: 0.35 + rnd() * 0.3, ph: rnd() * 6, L: (10 + rnd() * 10) / K });
    }
    const BOWL_H = 21, BOWL_R = 19;

    c.drawBase = function (g) {
      const R2 = D.rng(6006);
      rimShadow(g);
      // 池の底（タイル）
      g.save();
      g.beginPath(); g.arc(0, 0, 87, 0, TAU); g.clip();
      g.fillStyle = '#a6dced'; g.fillRect(-90, -90, 180, 180);
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.6;
      for (let k = -90; k <= 90; k += 9) { g.beginPath(); g.moveTo(k, -90); g.lineTo(k, 90); g.moveTo(-90, k); g.lineTo(90, k); g.stroke(); }
      // コイン
      for (const cn of [[-44, 30, '#c98a3c'], [52, 22, '#c9c9c2'], [-20, -56, '#c98a3c'], [36, -46, '#d9d6cf']]) {
        g.fillStyle = cn[2]; g.beginPath(); g.ellipse(cn[0], cn[1], 3, 2.6, 0.4, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.4; g.beginPath(); g.ellipse(cn[0], cn[1], 2.2, 1.8, 0.4, 0, TAU); g.stroke();
      }
      // 水の色
      const wg = g.createRadialGradient(-20, -24, 5, 0, 0, 90);
      wg.addColorStop(0, 'rgba(70,175,215,0.32)'); wg.addColorStop(0.7, 'rgba(40,140,195,0.5)'); wg.addColorStop(1, 'rgba(25,105,160,0.65)');
      g.fillStyle = wg; g.fillRect(-90, -90, 180, 180);
      // 底のゆらめき模様
      g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 0.7;
      for (let i = 0; i < 150; i++) {
        const x = (R2() - 0.5) * 170, y = (R2() - 0.5) * 170, a = R2() * TAU, l = 4 + R2() * 6;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.8) * l * 0.6, y + Math.sin(a + 0.8) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      g.restore();
      innerShadow(g, 87, 0.42);
      // 御影石のふち
      const rg = g.createLinearGradient(-100, -100, 100, 100);
      rg.addColorStop(0, '#efece6'); rg.addColorStop(1, '#bdb8ae');
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, 100, 0, TAU); g.arc(0, 0, 86.5, 0, TAU, true); g.fill();
      speckle(g, R2, 87, 99.6, 1900, ['#8a8780', '#5f5d58', '#fbfaf7', '#a9a59c', '#3e3c38', '#c8c3ba'], 0.3, 0.8);
      g.strokeStyle = 'rgba(70,65,58,0.45)'; g.lineWidth = 1;
      g.beginPath(); g.arc(0, 0, 99.6, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1;
      g.beginPath(); g.arc(0, 0, 88, Math.PI * 0.85, Math.PI * 1.75); g.stroke();
      g.strokeStyle = 'rgba(60,70,80,0.45)'; g.lineWidth = 1.2;
      g.beginPath(); g.arc(0, 0, 86.8, 0, TAU); g.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + 0.2;
        g.strokeStyle = 'rgba(90,85,78,0.35)'; g.lineWidth = 0.5;
        g.beginPath(); g.moveTo(Math.cos(a) * 86.8, Math.sin(a) * 86.8); g.lineTo(Math.cos(a) * 99.6, Math.sin(a) * 99.6); g.stroke();
      }
    };

    function pedestal(ctx, t) {
      // 台座の足もとの水の影
      ctx.fillStyle = 'rgba(20,70,110,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 1, 10, 3.6, 0, 0, TAU); ctx.fill();
      // 柱
      ctx.fillStyle = c.gCol;
      ctx.beginPath();
      ctx.moveTo(-6.5, 0); ctx.quadraticCurveTo(-3.2, -6, -4.2, -BOWL_H + 4); ctx.lineTo(4.2, -BOWL_H + 4); ctx.quadraticCurveTo(3.2, -6, 6.5, 0);
      ctx.ellipse(0, 0, 6.5, 2.2, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
      // 鉢の外側
      ctx.fillStyle = c.gBowl;
      ctx.beginPath();
      ctx.moveTo(-BOWL_R, -BOWL_H); ctx.quadraticCurveTo(-BOWL_R * 0.8, -BOWL_H + 7, 0, -BOWL_H + 7.5);
      ctx.quadraticCurveTo(BOWL_R * 0.8, -BOWL_H + 7, BOWL_R, -BOWL_H); ctx.closePath(); ctx.fill();
      // 鉢のふちと水
      ctx.fillStyle = '#e9e6df';
      ctx.beginPath(); ctx.ellipse(0, -BOWL_H, BOWL_R, 5.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c.awake ? '#7fcbe6' : '#8fc3d3';
      ctx.beginPath(); ctx.ellipse(0, -BOWL_H + 0.3, BOWL_R - 2, 4.3, 0, 0, TAU); ctx.fill();
      if (c.awake) {
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.5;
        const k = (t * 1.6) % 1;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath(); ctx.ellipse(0, -BOWL_H + 0.3, 3 + k * 13, 0.9 + k * 3, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
        // ふちからあふれる水の膜
        ctx.fillStyle = 'rgba(220,245,255,0.35)';
        ctx.beginPath(); ctx.moveTo(-BOWL_R, -BOWL_H); ctx.quadraticCurveTo(0, -BOWL_H + 9, BOWL_R, -BOWL_H);
        ctx.quadraticCurveTo(0, -BOWL_H + 11, -BOWL_R, -BOWL_H); ctx.fill();
      }
      // ノズル
      ctx.fillStyle = '#b8b2a6';
      ctx.fillRect(-1.2, -BOWL_H - 3, 2.4, 3);
    }

    c.update = function (dt, t) {
      c.baseUpdate(t);
      if (c.awake) {
        const target = t < c.boostUntil ? c.Ht * 1.5 : c.Ht;
        c.H += (target - c.H) * Math.min(1, dt * 2.2);
        c.rain += ((t > c.rainT ? 1 : 0) * (0.55 + (t < c.boostUntil ? 0.45 : 0)) - c.rain) * Math.min(1, dt * 1.2);
        // 噴水のしぶき
        c.emit += dt * 26 * (c.H / 45);
        while (c.emit > 1) {
          c.emit -= 1;
          const a = rnd() * TAU, sp = 10 + rnd() * 22 * (c.H / 45);
          addDrop(c.drops, (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.5, BOWL_H + 3 + c.H * (0.85 + rnd() * 0.15), Math.cos(a) * sp, Math.sin(a) * sp * 0.8, -2 + rnd() * 10, 0.9 + rnd() * 0.5);
        }
        // 鉢のふちから垂れる
        c.drip += dt * 7;
        while (c.drip > 1) {
          c.drip -= 1;
          const a = rnd() * Math.PI;
          const p = { x: Math.cos(a) * BOWL_R, y: Math.sin(a) * 5.6, z: BOWL_H - 0.5, vx: Math.cos(a) * 3, vy: Math.sin(a) * 2, vz: 0, size: 0.75, drip: true };
          if (c.drops.length < 170) c.drops.push(p);
        }
      }
      // 鉢の中に落ちたしずくは鉢の水にとけこむ
      for (let i = c.drops.length - 1; i >= 0; i--) {
        const p = c.drops[i];
        if (!p.drip && p.vz < 0 && p.z <= BOWL_H && p.z > BOWL_H - 5 && Math.hypot(p.x, p.y / 0.3) < BOWL_R) c.drops.splice(i, 1);
      }
      updDrops(c.drops, dt, 150, (p) => {
        const r = Math.hypot(p.x, p.y);
        if (r < WATER) {
          addRipple(c.rip, p.x, p.y, p.drip ? 4 : 2.5 + p.size * 2.5, p.drip ? 0.9 : 0.75, 0.45);
          if (!p.drip && rnd() < 0.12) Snd.plip(0.01);
        } else if (r < RIMO) c.wet.push({ x: p.x, y: p.y, r: 1.2 + rnd(), age: 0, life: 8 + rnd() * 5, rot: rnd() * 3 });
      });
      updRipples(c.rip, dt);
      updWet(c.wet, dt);
      if (c.wet.length > 60) c.wet.splice(0, c.wet.length - 60);
    };

    c.draw = function (ctx, t) {
      if (!c.gCol) {
        c.gCol = ctx.createLinearGradient(-6, 0, 6, 0);
        c.gCol.addColorStop(0, '#f2efe8'); c.gCol.addColorStop(0.5, '#d6d1c6'); c.gCol.addColorStop(1, '#a7a196');
        c.gBowl = ctx.createLinearGradient(-BOWL_R, 0, BOWL_R, 0);
        c.gBowl.addColorStop(0, '#f1eee7'); c.gBowl.addColorStop(0.5, '#d2cdc2'); c.gBowl.addColorStop(1, '#9e988c');
      }
      ctx.save(); ctx.scale(K, K);
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, WATER, 0, TAU); ctx.clip();
      drawRipples(ctx, c.rip, 'rgba(240,255,255,1)', 'rgba(20,80,120,1)');
      for (const s of c.shim) {
        ctx.save();
        ctx.translate(s.x + s.ax * Math.sin(t * s.w + s.ph), s.y + s.ay * Math.cos(t * s.w * 0.8 + s.ph));
        ctx.rotate(-0.55);
        ctx.globalAlpha = 0.2 + 0.1 * Math.sin(t + s.ph);
        ctx.drawImage(SP.soft, -s.L / 2, -2, s.L, 4);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      drawWet(ctx, c.wet, 'rgba(70,75,80,0.4)');
      pedestal(ctx, t);
      ctx.restore();
    };
    c.drawOver = function (ctx, t) {
      ctx.save(); ctx.scale(K, K);
      if (c.H > 0.5) {
        const top = -BOWL_H - 3 - c.H, base = -BOWL_H - 3;
        const w0 = 1.9, w1 = 3.4 + c.H * 0.04;
        const gr = ctx.createLinearGradient(0, base, 0, top);
        gr.addColorStop(0, 'rgba(240,252,255,0.95)'); gr.addColorStop(1, 'rgba(240,252,255,0.35)');
        ctx.fillStyle = gr;
        const wob = Math.sin(t * 23) * 0.3;
        ctx.beginPath();
        ctx.moveTo(-w0, base); ctx.quadraticCurveTo(-w1 * 0.7 + wob, (base + top) / 2, -w1, top);
        ctx.quadraticCurveTo(0, top - 3, w1, top); ctx.quadraticCurveTo(w1 * 0.7 - wob, (base + top) / 2, w0, base);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.drawImage(SP.soft, -10, top - 9, 20, 16);
        ctx.globalAlpha = 0.18;
        ctx.drawImage(SP.soft, -24, top - 4, 48, 34);
        ctx.globalAlpha = 1;
        if (c.rain > 0.02) {
          ctx.globalAlpha = Math.min(1, c.rain * 0.95);
          const w = 34 + c.H * 0.35, h = w * 0.56;
          ctx.drawImage(SP.miniRainbow, 6 - w * 0.2, top + 8 - h * 0.6, w, h);
          ctx.globalAlpha = 1;
        }
      }
      drawDrops(ctx, c.drops);
      ctx.restore();
    };
    c.wake = function (t) {
      c.awake = true; c.wakeT = t;
      c.after(t, 0.7, () => { c.Ht = 40; Snd.rush(2.4, 0.05); });
      c.rainT = t + 2.4;
      c.after(t, 2.5, () => Snd.sparkle(7));
      return 3.9;
    };
    c.encore = function (t) {
      c.after(t, 0.3, (tt) => { c.boostUntil = tt + 3.2; Snd.rush(2.6, 0.05); });
      c.after(t, 1.4, () => Snd.sparkle(7));
      return 3.0;
    };
    c.idle = function (t) {
      if (!c.awake) return false;
      c.boostUntil = t + 1.6;
      Snd.rush(1.4, 0.025);
      return true;
    };
  })();
})();
