'use strict';
// ---- 蝋の物理: 厚み h（流れる）、型 r（残る）、温度 T、色、マーブル位相 ph ----
const Wax = (() => {
  const gw = WAX.gw, gh = WAX.gh, N = gw * gh;
  const h = new Float32Array(N), r = new Float32Array(N), T = new Float32Array(N);
  const cr = new Float32Array(N), cg = new Float32Array(N), cb = new Float32Array(N), ph = new Float32Array(N);
  const mob = new Float32Array(N), out = new Float32Array(N), inM = new Float32Array(N);
  const inR = new Float32Array(N), inG = new Float32Array(N), inB = new Float32Array(N), inT = new Float32Array(N);
  // 変形用コピー
  const th = new Float32Array(N), tr = new Float32Array(N), tT = new Float32Array(N);
  const tcr = new Float32Array(N), tcg = new Float32Array(N), tcb = new Float32Array(N);
  const EPS = 0.0015;
  let bx0 = gw, by0 = gh, bx1 = -1, by1 = -1;
  let meanCol = [0.8, 0.3, 0.3];
  const st = { coolMul: 1, D: 0.075 };

  function softOf(t) { const u = clamp((t - 0.22) / 0.4, 0, 1); return u * u * (3 - 2 * u); }
  function expand(x0, y0, x1, y1) {
    bx0 = Math.max(1, Math.min(bx0, Math.floor(x0)));
    by0 = Math.max(1, Math.min(by0, Math.floor(y0)));
    bx1 = Math.min(gw - 2, Math.max(bx1, Math.ceil(x1)));
    by1 = Math.min(gh - 2, Math.max(by1, Math.ceil(y1)));
  }

  // 流動（多孔質媒体方程式: ∂h/∂t = ∇·(m h ∇h)）＋ 冷却
  function step(dt) {
    if (bx1 < bx0) return;
    const x0 = Math.max(1, bx0 - 2), x1 = Math.min(gw - 2, bx1 + 2);
    const y0 = Math.max(1, by0 - 2), y1 = Math.min(gh - 2, by1 + 2);
    const Dk = st.D * dt * 60;
    for (let y = y0; y <= y1; y++) {
      let i = y * gw + x0;
      for (let x = x0; x <= x1; x++, i++) {
        out[i] = 0; inM[i] = 0; inR[i] = 0; inG[i] = 0; inB[i] = 0; inT[i] = 0;
        mob[i] = h[i] > EPS ? softOf(T[i]) : 0;
      }
    }
    const LIM = 0.12;
    for (let y = y0; y <= y1; y++) {
      let i = y * gw + x0;
      for (let x = x0; x < x1; x++, i++) {
        const j = i + 1, hi = h[i], hj = h[j];
        if (hi + hj < EPS) continue;
        let F = Dk * (hi * hi - hj * hj);
        if (F > 0) {
          F *= mob[i]; if (F > hi * LIM) F = hi * LIM; if (F <= 0) continue;
          out[i] += F; inM[j] += F; inR[j] += F * cr[i]; inG[j] += F * cg[i]; inB[j] += F * cb[i]; inT[j] += F * T[i];
        } else {
          F = -F * mob[j]; if (F > hj * LIM) F = hj * LIM; if (F <= 0) continue;
          out[j] += F; inM[i] += F; inR[i] += F * cr[j]; inG[i] += F * cg[j]; inB[i] += F * cb[j]; inT[i] += F * T[j];
        }
      }
    }
    for (let y = y0; y < y1; y++) {
      let i = y * gw + x0;
      for (let x = x0; x <= x1; x++, i++) {
        const j = i + gw, hi = h[i], hj = h[j];
        if (hi + hj < EPS) continue;
        let F = Dk * (hi * hi - hj * hj);
        if (F > 0) {
          F *= mob[i]; if (F > hi * LIM) F = hi * LIM; if (F <= 0) continue;
          out[i] += F; inM[j] += F; inR[j] += F * cr[i]; inG[j] += F * cg[i]; inB[j] += F * cb[i]; inT[j] += F * T[i];
        } else {
          F = -F * mob[j]; if (F > hj * LIM) F = hj * LIM; if (F <= 0) continue;
          out[j] += F; inM[i] += F; inR[i] += F * cr[j]; inG[i] += F * cg[j]; inB[i] += F * cb[j]; inT[i] += F * T[j];
        }
      }
    }
    let nx0 = gw, ny0 = gh, nx1 = -1, ny1 = -1;
    const cool = 0.0052 * dt * st.coolMul;
    for (let y = y0; y <= y1; y++) {
      let i = y * gw + x0;
      for (let x = x0; x <= x1; x++, i++) {
        const hi = h[i], m = inM[i];
        if (hi <= 0 && m <= 0) continue;
        const rem = hi - out[i], tot = rem + m;
        if (m > 0) {
          const k = 1 / tot;
          cr[i] = (cr[i] * rem + inR[i]) * k; cg[i] = (cg[i] * rem + inG[i]) * k; cb[i] = (cb[i] * rem + inB[i]) * k;
          T[i] = (T[i] * rem + inT[i]) * k;
        }
        if (tot > EPS) {
          h[i] = tot;
          if (x < nx0) nx0 = x; if (x > nx1) nx1 = x; if (y < ny0) ny0 = y; if (y > ny1) ny1 = y;
          let t = T[i] - cool / (tot + 0.12); T[i] = t < 0 ? 0 : t;
          const mb = mob[i];
          if (mb > 0) { ph[i] += dt * mb * 0.35; r[i] *= 1 - 0.006 * dt * mb; }
        } else if (tot < 1e-5) { h[i] = 0; T[i] = 0; } else { h[i] = tot; T[i] *= 0.98; }
      }
    }
    if (nx1 < 0) { bx0 = gw; by0 = gh; bx1 = -1; by1 = -1; }
    else { bx0 = Math.max(1, nx0); by0 = Math.max(1, ny0); bx1 = Math.min(gw - 2, nx1); by1 = Math.min(gh - 2, ny1); }
  }

  function copyAll() { th.set(h); tr.set(r); tT.set(T); tcr.set(cr); tcg.set(cg); tcb.set(cb); }
  // セル中心基準の双一次補間（コピー配列から）
  let sI = 0, sA = 0, sB = 0, sC = 0, sD = 0;
  function prep(fx, fy) {
    fx -= 0.5; fy -= 0.5;
    let x = Math.floor(fx), y = Math.floor(fy);
    let u = fx - x, v = fy - y;
    if (x < 0) { x = 0; u = 0; } if (x > gw - 2) { x = gw - 2; u = 1; }
    if (y < 0) { y = 0; v = 0; } if (y > gh - 2) { y = gh - 2; v = 1; }
    sI = y * gw + x; sA = (1 - u) * (1 - v); sB = u * (1 - v); sC = (1 - u) * v; sD = u * v;
  }
  function smp(a) { return a[sI] * sA + a[sI + 1] * sB + a[sI + gw] * sC + a[sI + gw + 1] * sD; }

  // 落ちたしずくが既存の蝋を外へ押しやる（年輪のようなマーブル）
  function pushRadial(gx, gy, R, disp) {
    copyAll();
    const x0 = Math.max(1, Math.floor(gx - R)), x1 = Math.min(gw - 2, Math.ceil(gx + R));
    const y0 = Math.max(1, Math.floor(gy - R)), y1 = Math.min(gh - 2, Math.ceil(gy + R));
    const a = R * 0.25, b = R;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - gx, dy = y + 0.5 - gy, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= R) continue;
        const i = y * gw + x;
        let u = clamp((d - a) / (b - a), 0, 1);
        const g = 1 - u * u * (3 - 2 * u);
        const gp = (d > a && d < b) ? (6 * u - 6 * u * u) / (b - a) : 0;
        const s = d - disp * g;
        if (s <= 0.3) { h[i] = 0; r[i] = 0; continue; }
        const ds = 1 + disp * gp;
        const k = s / Math.max(d, 0.001);
        prep(gx + dx * k, gy + dy * k);
        const hs = smp(th);
        if (hs <= EPS) { h[i] = 0; continue; }
        h[i] = hs * k * ds;
        r[i] = smp(tr); T[i] = smp(tT);
        cr[i] = smp(tcr); cg[i] = smp(tcg); cb[i] = smp(tcb);
      }
    }
  }

  // しずくを置く
  function deposit(gx, gy, R, amt, col) {
    if (bx1 >= bx0) pushRadial(gx, gy, R * 1.9, R * 0.8);
    const RR = R * 1.3;
    const x0 = Math.max(1, Math.floor(gx - RR)), x1 = Math.min(gw - 2, Math.ceil(gx + RR));
    const y0 = Math.max(1, Math.floor(gy - RR)), y1 = Math.min(gh - 2, Math.ceil(gy + RR));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - gx, dy = y + 0.5 - gy;
        const d2 = (dx * dx + dy * dy) / (RR * RR);
        if (d2 >= 1) continue;
        const i = y * gw + x;
        const add = amt * Math.pow(1 - d2, 0.55);
        const nh = h[i] + add, k = add / nh;
        cr[i] += (col[0] - cr[i]) * k; cg[i] += (col[1] - cg[i]) * k; cb[i] += (col[2] - cb[i]) * k;
        T[i] += (1 - T[i]) * k; r[i] *= 1 - k * 0.8;
        h[i] = nh;
      }
    }
    expand(x0, y0, x1, y1);
  }

  // 指で押す（くぼみ＋外へ押し広げる）
  function press(gx, gy, R, str, dt) {
    const Ro = R + 6;
    const x0 = Math.max(1, Math.floor(gx - Ro)), x1 = Math.min(gw - 2, Math.ceil(gx + Ro));
    const y0 = Math.max(1, Math.floor(gy - Ro)), y1 = Math.min(gh - 2, Math.ceil(gy + Ro));
    let rem = 0, rR = 0, rG = 0, rB = 0, rT = 0, sumW = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * gw + x;
        const dx = x + 0.5 - gx, dy = y + 0.5 - gy, d = Math.sqrt(dx * dx + dy * dy);
        if (d < R) {
          if (h[i] <= EPS) continue;
          const sf = softOf(T[i]); if (sf <= 0) continue;
          const q = d / R, w = 1 - q * q;
          const target = -0.24 * str * w * sf;
          if (r[i] > target) r[i] += (target - r[i]) * Math.min(1, dt * 5);
          const avail = h[i] - 0.07;
          if (avail > 0) {
            const take = avail * Math.min(0.5, dt * 1.5 * str * w * sf);
            h[i] -= take; rem += take; rR += take * cr[i]; rG += take * cg[i]; rB += take * cb[i]; rT += take * T[i];
          }
        } else if (d < Ro) {
          if (h[i] > EPS && softOf(T[i]) < 0.15) continue; // 固まった所には流れない
          const z = (d - R - 2) / 2.2;
          sumW += Math.exp(-z * z) * (h[i] > EPS ? 1 : 0.3);
        }
      }
    }
    if (rem <= 0 || sumW <= 0) return 0;
    const iR = rR / rem, iG = rG / rem, iB = rB / rem, iT = rT / rem;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * gw + x;
        const dx = x + 0.5 - gx, dy = y + 0.5 - gy, d = Math.sqrt(dx * dx + dy * dy);
        if (d < R || d >= Ro) continue;
        if (h[i] > EPS && softOf(T[i]) < 0.15) continue;
        const z = (d - R - 2) / 2.2;
        const add = rem * Math.exp(-z * z) * (h[i] > EPS ? 1 : 0.3) / sumW;
        const nh = h[i] + add, k = add / nh;
        if (h[i] <= EPS) { cr[i] = iR; cg[i] = iG; cb[i] = iB; T[i] = iT; r[i] = 0; }
        else { cr[i] += (iR - cr[i]) * k; cg[i] += (iG - cg[i]) * k; cb[i] += (iB - cb[i]) * k; T[i] += (iT - T[i]) * k; }
        h[i] = nh;
        if (r[i] < 0.07) r[i] += 0.5 * k * (0.07 - r[i]);
      }
    }
    expand(x0, y0, x1, y1);
    return rem;
  }

  // 指でなぞる（色が引きのばされてマーブルに）
  function smear(gx, gy, dx, dy, R) {
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.01) return;
    const n = Math.ceil(len / (R * 0.3));
    dx /= n; dy /= n;
    for (let s = 0; s < n; s++) {
      const cx = gx - dx * (n - 1 - s), cy = gy - dy * (n - 1 - s);
      copyAll();
      const x0 = Math.max(1, Math.floor(cx - R)), x1 = Math.min(gw - 2, Math.ceil(cx + R));
      const y0 = Math.max(1, Math.floor(cy - R)), y1 = Math.min(gh - 2, Math.ceil(cy + R));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * gw + x;
          const ex = x + 0.5 - cx, ey = y + 0.5 - cy, q2 = (ex * ex + ey * ey) / (R * R);
          if (q2 >= 1) continue;
          if (h[i] > EPS && softOf(T[i]) < 0.1) continue;
          const w = (1 - q2) * (1 - q2);
          prep(x + 0.5 - dx * w, y + 0.5 - dy * w);
          const hs = smp(th);
          if (hs <= EPS && h[i] <= EPS) continue;
          if (smp(tT) < 0.2 && hs > EPS && h[i] <= EPS) continue;
          h[i] = hs; r[i] = smp(tr); T[i] = smp(tT);
          cr[i] = smp(tcr); cg[i] = smp(tcg); cb[i] = smp(tcb);
        }
      }
      expand(x0, y0, x1, y1);
    }
  }

  // 型（花びら）を押し当てる
  function stamp(gx, gy, sv, rim, sw, sh, amt) {
    const ox = Math.round(gx - sw / 2), oy = Math.round(gy - sh / 2);
    let hit = 0;
    for (let sy = 0; sy < sh; sy++) {
      const y = oy + sy; if (y < 1 || y > gh - 2) continue;
      for (let sx = 0; sx < sw; sx++) {
        const x = ox + sx; if (x < 1 || x > gw - 2) continue;
        const i = y * gw + x;
        if (h[i] <= 0.01) continue;
        const sf = softOf(T[i]); if (sf <= 0.02) continue;
        const k = sy * sw + sx, v = sv[k];
        if (v > 0.01) {
          const target = -0.3 * v * amt * sf;
          if (r[i] > target) { r[i] = target; hit++; }
        } else if (rim[k] > 0.01) {
          const tg = rim[k] * 0.06 * amt * sf;
          if (r[i] < tg) r[i] = tg;
        }
      }
    }
    return hit;
  }

  // 風が通った行から固くする
  function hardenRows(rowEnd) {
    const ye = Math.min(gh - 1, Math.floor(rowEnd));
    for (let y = 0; y <= ye; y++) {
      let i = y * gw;
      for (let x = 0; x < gw; x++, i++) T[i] = 0;
    }
  }

  function idx(gx, gy) {
    const x = Math.floor(gx), y = Math.floor(gy);
    if (x < 0 || y < 0 || x >= gw || y >= gh) return -1;
    return y * gw + x;
  }
  function hAt(gx, gy) { const i = idx(gx, gy); return i < 0 ? 0 : h[i]; }
  function softAt(gx, gy) { const i = idx(gx, gy); return i < 0 || h[i] <= 0.01 ? 0 : softOf(T[i]); }
  // 近くに蝋があるか（半径内の最大の厚み）
  function nearWax(gx, gy, rad) {
    let best = 0;
    for (let a = 0; a < 12; a++) {
      const ang = a / 12 * Math.PI * 2;
      for (let k = 0; k <= 2; k++) {
        const rr = rad * k / 2;
        best = Math.max(best, hAt(gx + Math.cos(ang) * rr, gy + Math.sin(ang) * rr));
      }
    }
    return best;
  }

  function stats() {
    let m = 0, sx = 0, sy = 0, area = 0, sr = 0, sg = 0, sb = 0, softA = 0;
    for (let y = by0; y <= by1; y++) {
      let i = y * gw + bx0;
      for (let x = bx0; x <= bx1; x++, i++) {
        const v = h[i]; if (v <= 0.004) continue;
        m += v; sx += v * x; sy += v * y; area++;
        sr += v * cr[i]; sg += v * cg[i]; sb += v * cb[i];
        if (T[i] > 0.4) softA++;
      }
    }
    if (m > 0) meanCol = [sr / m, sg / m, sb / m];
    return { mass: m, cx: m ? sx / m + 0.5 : gw / 2, cy: m ? sy / m + 0.5 : gh / 2, area, radius: Math.sqrt(area / Math.PI), softArea: softA };
  }
  function tightBox(th0) {
    let x0 = gw, y0 = gh, x1 = -1, y1 = -1;
    for (let y = by0; y <= by1; y++) {
      let i = y * gw + bx0;
      for (let x = bx0; x <= bx1; x++, i++) {
        if (h[i] > th0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  }
  // 柔らかい場所をさがす（花を自動で押すとき）
  function findSoftSpot() {
    if (bx1 < bx0) return null;
    let best = null, bs = 0;
    for (let k = 0; k < 260; k++) {
      const x = Math.floor(rand(bx0, bx1 + 1)), y = Math.floor(rand(by0, by1 + 1));
      const i = y * gw + x;
      if (h[i] < 0.08) continue;
      const s = softOf(T[i]) * Math.min(h[i], 0.6) * (0.6 + Math.random() * 0.4);
      if (s > bs) { bs = s; best = [x + 0.5, y + 0.5]; }
    }
    return bs > 0.05 ? best : null;
  }
  // 型の起伏が大きい場所（きらめきの候補）
  function sparkleSpots(n) {
    const res = [];
    if (bx1 < bx0) return res;
    for (let k = 0; k < n * 40 && res.length < n; k++) {
      const x = Math.floor(rand(bx0 + 1, bx1)), y = Math.floor(rand(by0 + 1, by1));
      const i = y * gw + x;
      if (h[i] < 0.03) continue;
      const g = Math.abs(r[i + 1] - r[i - 1]) + Math.abs(r[i + gw] - r[i - gw]) + Math.abs(h[i + 1] - h[i - 1]) * 0.5 + Math.abs(h[i + gw] - h[i - gw]) * 0.5;
      if (g > 0.05 || Math.random() < 0.08) res.push([x + 0.5, y + 0.5]);
    }
    return res;
  }
  function clear() {
    h.fill(0); r.fill(0); T.fill(0); ph.fill(0);
    bx0 = gw; by0 = gh; bx1 = -1; by1 = -1;
  }
  function empty() { return bx1 < bx0; }
  function box() { return { x0: bx0, y0: by0, x1: bx1, y1: by1 }; }

  // GPU へ送るデータを詰める
  function fill(A, C, x0, y0, x1, y1) {
    const mr = Math.round(meanCol[0] * 255), mg = Math.round(meanCol[1] * 255), mbb = Math.round(meanCol[2] * 255);
    for (let y = y0; y <= y1; y++) {
      let i = y * gw + x0, k = i * 4;
      for (let x = x0; x <= x1; x++, i++, k += 4) {
        A[k] = h[i]; A[k + 1] = r[i]; A[k + 2] = T[i]; A[k + 3] = ph[i];
        if (h[i] > 0.003) {
          C[k] = cr[i] * 255; C[k + 1] = cg[i] * 255; C[k + 2] = cb[i] * 255;
        } else { C[k] = mr; C[k + 1] = mg; C[k + 2] = mbb; }
        C[k + 3] = 255;
      }
    }
  }

  return {
    gw, gh, N, h, r, T, st, step, deposit, press, smear, stamp, hardenRows,
    hAt, softAt, nearWax, stats, tightBox, findSoftSpot, sparkleSpots, clear, empty, box, fill, softOf,
  };
})();
