/* ぬりえ オルゴール — watercolour on paper.
   The paper is a grid of cells (4 px each). Line art becomes walls; the
   areas between walls are regions. A tap drops paint that spreads outward
   cell by cell as an irregular blob, mixes wet-in-wet with other colours,
   and seeps a little across the line into a painted neighbour while wet. */
(function () {
  'use strict';
  const NM = (window.NM = window.NM || {});
  const CELL = 4, GW = 196, GH = 147, N = GW * GH;
  const PW = GW * CELL, PH = GH * CELL; // 784 x 588 paper pixels
  const MIXR = 9;                        // wet-in-wet bloom radius (cells)

  // watercolour pans: red, orange, yellow, green, sky blue, violet, pink, brown
  const PAL = [[229, 74, 64], [244, 152, 52], [248, 210, 64], [100, 180, 90], [98, 182, 230], [142, 112, 208], [242, 144, 182], [158, 108, 68]];
  const PA = new Float32Array(PAL.length * 3); // absorbance (subtractive mixing)
  PAL.forEach((c, i) => { for (let k = 0; k < 3; k++) PA[i * 3 + k] = -Math.log(Math.max(c[k] / 255, 0.03)); });
  const LUTN = 4096, LUTMAX = 8, LUTS = LUTN / LUTMAX;
  const EXP = new Float32Array(LUTN + 1);
  for (let i = 0; i <= LUTN; i++) EXP[i] = 255 * Math.exp((-i * LUTMAX) / LUTN);

  // mixed colour of a set of (colour, weight) in absorbance space -> rgb
  function mixRGB(list) {
    let a0 = 0, a1 = 0, a2 = 0, w = 0;
    for (const [c, k] of list) { a0 += PA[c * 3] * k; a1 += PA[c * 3 + 1] * k; a2 += PA[c * 3 + 2] * k; w += k; }
    if (w <= 0) return [255, 255, 255];
    return [255 * Math.exp(-a0 / w), 255 * Math.exp(-a1 / w), 255 * Math.exp(-a2 / w)];
  }

  function Paint() {
    this.reg = new Int16Array(N);
    this.c1 = new Uint8Array(N);
    this.c2 = new Uint8Array(N);
    this.mx = new Float32Array(N);
    this.dens = new Float32Array(N);
    this.wet = new Float32Array(N);
    this.owner = new Int32Array(N);
    this.bleed = new Float32Array(N);
    this.bnb = new Int32Array(N);
    this.bw = new Float32Array(N);
    this.wsrc = new Int32Array(N);
    this.noise = new Float32Array(N);
    this.shape = new Float32Array(N);
    this.canvas = document.createElement('canvas');
    this.canvas.width = GW; this.canvas.height = GH;
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx.createImageData(GW, GH);
    this.d32 = new Uint32Array(this.img.data.buffer);
    this.sources = [];
    this.alive = new Set();
    this.sid = 0;
    this.events = [];
    this.pairSeen = new Set();
    this.regions = [];
  }
  Paint.GW = GW; Paint.GH = GH; Paint.CELL = CELL; Paint.PW = PW; Paint.PH = PH;
  Paint.PAL = PAL; Paint.mixRGB = mixRGB;

  Paint.prototype.load = function (pic) {
    const cv = document.createElement('canvas');
    cv.width = GW; cv.height = GH;
    const g = cv.getContext('2d');
    g.setTransform(GW / 800, 0, 0, GH / 600, 0, 0);
    NM.drawPicture(g, pic, 'grid');
    const a = g.getImageData(0, 0, GW, GH).data;
    const wall = new Uint8Array(N);
    for (let i = 0; i < N; i++) wall[i] = a[i * 4 + 3] >= 90 ? 1 : 0;

    // connected regions (4-neighbour)
    const lab = new Int32Array(N).fill(-1);
    const stack = new Int32Array(N);
    const raw = [];
    for (let i = 0; i < N; i++) {
      if (wall[i] || lab[i] >= 0) continue;
      const id = raw.length;
      const cells = [];
      let sp = 0; stack[sp++] = i; lab[i] = id;
      while (sp) {
        const c = stack[--sp]; cells.push(c);
        const x = c % GW;
        if (x > 0 && !wall[c - 1] && lab[c - 1] < 0) { lab[c - 1] = id; stack[sp++] = c - 1; }
        if (x < GW - 1 && !wall[c + 1] && lab[c + 1] < 0) { lab[c + 1] = id; stack[sp++] = c + 1; }
        if (c >= GW && !wall[c - GW] && lab[c - GW] < 0) { lab[c - GW] = id; stack[sp++] = c - GW; }
        if (c < N - GW && !wall[c + GW] && lab[c + GW] < 0) { lab[c + GW] = id; stack[sp++] = c + GW; }
      }
      raw.push(cells);
    }
    const reg = this.reg;
    reg.fill(-1);
    this.regions = [];
    let total = 0;
    for (const cells of raw) {
      if (cells.length < 14) continue;
      const r = this.regions.length;
      let sx = 0, sy = 0;
      for (const c of cells) { reg[c] = r; sx += c % GW; sy += (c / GW) | 0; }
      const area = cells.length;
      total += area;
      this.regions.push({ area, cx: (sx / area + 0.5) * CELL, cy: (sy / area + 0.5) * CELL, cells: Int32Array.from(cells), cov: 0, dom: -1, mix: -1 });
    }
    for (const R of this.regions) { R.big = R.area > total * 0.1; R.sig = R.area >= 40; }
    this.total = total;

    // which painted cell a wall cell borrows its colour from (so paint runs under the line)
    const offs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [-2, 0], [2, 0], [0, -2], [0, 2], [-2, -1], [2, -1], [-2, 1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -2], [2, -2], [-2, 2], [2, 2], [-3, 0], [3, 0], [0, -3], [0, 3]];
    for (let i = 0; i < N; i++) {
      this.wsrc[i] = -1;
      if (reg[i] >= 0) continue;
      const x = i % GW, y = (i / GW) | 0;
      for (const [dx, dy] of offs) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const n = ny * GW + nx;
        if (reg[n] >= 0) { this.wsrc[i] = n; break; }
      }
    }
    // nearest cell of another region just across a line (for seeping)
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]];
    for (let i = 0; i < N; i++) {
      this.bnb[i] = -1; this.bw[i] = 0;
      const r = reg[i];
      if (r < 0) continue;
      const x = i % GW, y = (i / GW) | 0;
      let best = 99, bn = -1;
      for (const [dx, dy, len] of dirs) {
        let passed = false;
        for (let k = 1; k <= 6; k++) {
          const nx = x + dx * k, ny = y + dy * k;
          if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) break;
          const n = ny * GW + nx, rn = reg[n];
          if (rn === r) { if (passed) break; else break; }
          if (rn < 0) { passed = true; continue; }
          if (passed) { const d = k * len; if (d < best) { best = d; bn = n; } }
          break;
        }
      }
      if (bn >= 0) { this.bnb[i] = bn; this.bw[i] = Math.max(0, Math.min(1, (6.6 - best) / 3.6)); }
    }
    // smooth pigment-density variation (watercolour blotches)
    const nz = this.noise; nz.fill(0);
    for (const [sp, amp] of [[14, 0.6], [5, 0.4]]) {
      const gw = Math.ceil(GW / sp) + 2, gh = Math.ceil(GH / sp) + 2;
      const v = new Float32Array(gw * gh);
      for (let k = 0; k < v.length; k++) v[k] = Math.random();
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const fx = x / sp, fy = y / sp, ix = fx | 0, iy = fy | 0;
        let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const a0 = v[iy * gw + ix], a1 = v[iy * gw + ix + 1], b0 = v[(iy + 1) * gw + ix], b1 = v[(iy + 1) * gw + ix + 1];
        nz[y * GW + x] += amp * ((a0 + (a1 - a0) * tx) * (1 - ty) + (b0 + (b1 - b0) * tx) * ty);
      }
    }
    for (let i = 0; i < N; i++) nz[i] = 0.84 + 0.3 * nz[i];
    // low-frequency field that makes each spreading blob irregular
    {
      const sp = 9, gw = Math.ceil(GW / sp) + 2, gh = Math.ceil(GH / sp) + 2;
      const v = new Float32Array(gw * gh);
      for (let k = 0; k < v.length; k++) v[k] = Math.random();
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const fx = x / sp, fy = y / sp, ix = fx | 0, iy = fy | 0;
        let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const a0 = v[iy * gw + ix], a1 = v[iy * gw + ix + 1], b0 = v[(iy + 1) * gw + ix], b1 = v[(iy + 1) * gw + ix + 1];
        this.shape[y * GW + x] = 0.78 + 0.44 * ((a0 + (a1 - a0) * tx) * (1 - ty) + (b0 + (b1 - b0) * tx) * ty);
      }
    }

    this.c1.fill(255); this.c2.fill(255);
    this.mx.fill(0); this.dens.fill(0); this.wet.fill(0); this.bleed.fill(0);
    this.owner.fill(0);
    this.sources = []; this.alive.clear(); this.events = []; this.pairSeen.clear();
    this.breath = new Float32Array(this.regions.length).fill(1);
    this.glow = new Float32Array(this.regions.length);
  };

  // cell under paper point (px, py); lines and tiny gaps snap to nearest region
  Paint.prototype.cellAt = function (px, py) {
    const gx = Math.max(0, Math.min(GW - 1, Math.floor(px / CELL)));
    const gy = Math.max(0, Math.min(GH - 1, Math.floor(py / CELL)));
    const i = gy * GW + gx;
    if (this.reg[i] >= 0) return i;
    for (let rad = 1; rad <= 7; rad++) {
      let best = -1, bd = 1e9;
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const x = gx + dx, y = gy + dy;
        if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
        const n = y * GW + x;
        if (this.reg[n] >= 0) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = n; } }
      }
      if (best >= 0) return best;
    }
    return -1;
  };
  Paint.prototype.regionAt = function (px, py) { const c = this.cellAt(px, py); return c < 0 ? -1 : this.reg[c]; };

  // min-heap per source: cells nearest the drop (with an irregular shape) wet first
  function heapPush(s, k, v) {
    const hk = s.hk, hv = s.hv;
    let i = hk.length; hk.push(k); hv.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
    hk[i] = k; hv[i] = v;
  }
  function heapPop(s) {
    const hk = s.hk, hv = s.hv, top = hv[0];
    const lk = hk.pop(), lv = hv.pop(), n = hk.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && hk[c + 1] < hk[c]) c++;
        if (hk[c] >= lk) break;
        hk[i] = hk[c]; hv[i] = hv[c]; i = c;
      }
      hk[i] = lk; hv[i] = lv;
    }
    return top;
  }

  Paint.prototype.addDrop = function (px, py, color) {
    const cell = this.cellAt(px, py);
    if (cell < 0) return null;
    const r = this.reg[cell];
    const R = this.regions[r];
    const T = Math.max(1.3, Math.min(4.2, 1.1 + Math.sqrt(R.area) / 36));
    const s = { id: ++this.sid, color, region: r, ox: cell % GW, oy: (cell / GW) | 0, hk: [], hv: [], seen: new Uint8Array(N), rate: R.area / T, acc: 4, met: false };
    s.seen[cell] = 1;
    heapPush(s, 0, cell);
    this.sources.push(s);
    this.alive.add(s.id);
    if (this.sources.length > 40) { const old = this.sources.shift(); this.alive.delete(old.id); }
    return { region: r, cell };
  };

  Paint.prototype.process = function (s, i, depth) {
    const col = s.color, cur = this.c1[i], own = this.owner[i];
    if (own === s.id && cur === col) return;
    let nd = 0, expand = true;
    if (cur === 255) {
      this.c1[i] = col; this.c2[i] = 255; this.mx[i] = 0; this.dens[i] = 0.14; this.wet[i] = 1; this.owner[i] = s.id; this.bleed[i] = 0;
    } else if (cur === col && own !== s.id && this.alive.has(own)) {
      // the same colour is already spreading here: the two pools join
      this.wet[i] = 1;
      return;
    } else if (own !== s.id && cur !== col && this.wet[i] > 0.35 && this.alive.has(own)) {
      // two spreading colours meet: a soft wet-in-wet bloom around where they touch
      const dx0 = (i % GW) - s.ox, dy0 = ((i / GW) | 0) - s.oy;
      const dist = Math.sqrt(dx0 * dx0 + dy0 * dy0) * this.shape[i];
      const entry = depth ? (depth - 1) / 4 : dist;
      const over = dist - entry;
      const m = 0.6 * Math.max(0, 1 - over / MIXR);
      if (this.c2[i] === col) this.mx[i] = Math.max(this.mx[i], m); else if (m > this.mx[i] * 0.5) { this.c2[i] = col; this.mx[i] = m; }
      this.wet[i] = 1;
      if (!s.met) { s.met = true; this.events.push({ a: col, b: cur, region: s.region, cell: i }); }
      nd = Math.min(65535, Math.round(entry * 4) + 1);
      if (over >= MIXR) expand = false;
    } else {
      if (cur !== col) {
        const m = 0.12 + 0.3 * this.wet[i];
        this.c2[i] = cur; this.mx[i] = m; this.c1[i] = col;
        if (m > 0.3 && !s.met) { s.met = true; this.events.push({ a: col, b: cur, region: s.region, cell: i }); }
      } else if (this.c2[i] !== 255) this.mx[i] *= 0.5;
      this.dens[i] = Math.min(this.dens[i], 0.5); this.wet[i] = 1; this.owner[i] = s.id; this.bleed[i] *= 0.3;
    }
    if (!expand) return;
    const r = s.region, reg = this.reg, seen = s.seen, shape = this.shape, x = i % GW, y = (i / GW) | 0, e = nd << 16;
    const ox = s.ox, oy = s.oy;
    let n, dx, dy;
    if (x > 0) { n = i - 1; if (reg[n] === r && !seen[n]) { seen[n] = 1; dx = x - 1 - ox; dy = y - oy; heapPush(s, Math.sqrt(dx * dx + dy * dy) * shape[n], n | e); } }
    if (x < GW - 1) { n = i + 1; if (reg[n] === r && !seen[n]) { seen[n] = 1; dx = x + 1 - ox; dy = y - oy; heapPush(s, Math.sqrt(dx * dx + dy * dy) * shape[n], n | e); } }
    if (y > 0) { n = i - GW; if (reg[n] === r && !seen[n]) { seen[n] = 1; dx = x - ox; dy = y - 1 - oy; heapPush(s, Math.sqrt(dx * dx + dy * dy) * shape[n], n | e); } }
    if (y < GH - 1) { n = i + GW; if (reg[n] === r && !seen[n]) { seen[n] = 1; dx = x - ox; dy = y + 1 - oy; heapPush(s, Math.sqrt(dx * dx + dy * dy) * shape[n], n | e); } }
  };

  Paint.prototype.activeCount = function () { return this.sources.length; };

  Paint.prototype.step = function (dt) {
    const src = this.sources;
    for (let k = 0; k < src.length; k++) {
      const s = src[k];
      s.acc += s.rate * dt;
      let n = s.acc | 0;
      s.acc -= n;
      while (n-- > 0 && s.hk.length) {
        const e = heapPop(s);
        this.process(s, e & 0xffff, e >>> 16);
      }
      if (!s.hk.length) s.done = true;
    }
    if (src.some((s) => s.done)) {
      this.sources = src.filter((s) => { if (s.done) this.alive.delete(s.id); return !s.done; });
    }
    // ink settles, dries and seeps across lines while wet
    const c1 = this.c1, dens = this.dens, wet = this.wet, bnb = this.bnb, bleed = this.bleed, bw = this.bw;
    const dd = dt * 1.7, dw = dt * 0.13, db = dt * 0.16;
    for (let i = 0; i < N; i++) {
      const c = c1[i];
      if (c === 255) continue;
      if (dens[i] < 1) dens[i] = Math.min(1, dens[i] + dd);
      if (wet[i] > 0) wet[i] = Math.max(0, wet[i] - dw);
      const nb = bnb[i];
      if (nb < 0) continue;
      const cn = c1[nb];
      if (cn === 255 || cn === c) { if (bleed[i] > 0) bleed[i] = Math.max(0, bleed[i] - dt * 0.5); continue; }
      if (wet[i] > 0.02 || wet[nb] > 0.02) {
        const tgt = 0.42 * bw[i];
        const b = bleed[i];
        if (b < tgt) {
          const nbv = Math.min(tgt, b + db);
          bleed[i] = nbv;
          if (b < 0.12 && nbv >= 0.12) this.seepEvent(i, nb);
        }
      }
    }
  };

  Paint.prototype.seepEvent = function (i, nb) {
    const r1 = this.reg[i], r2 = this.reg[nb], a = this.c1[i], b = this.c1[nb];
    const key = (r1 < r2 ? r1 + '_' + r2 : r2 + '_' + r1) + '_' + Math.min(a, b) + '_' + Math.max(a, b);
    if (this.pairSeen.has(key)) return;
    this.pairSeen.add(key);
    this.events.push({ a, b, region: r1, cell: i });
  };

  // per-region coverage, main colour and the colour mixed into it
  Paint.prototype.stats = function () {
    const R = this.regions.length;
    const painted = new Int32Array(R), col = new Int32Array(R * 8), mix = new Int32Array(R * 8);
    const reg = this.reg, c1 = this.c1, c2 = this.c2, mx = this.mx, bleed = this.bleed, bnb = this.bnb;
    for (let i = 0; i < N; i++) {
      const r = reg[i];
      if (r < 0) continue;
      const c = c1[i];
      if (c === 255) continue;
      painted[r]++; col[r * 8 + c]++;
      const d = c2[i];
      if (d !== 255 && d !== c && mx[i] > 0.18) mix[r * 8 + d]++;
      if (bleed[i] > 0.12) { const cn = c1[bnb[i]]; if (cn !== 255 && cn !== c) mix[r * 8 + cn]++; }
    }
    for (let r = 0; r < R; r++) {
      const G = this.regions[r];
      G.cov = painted[r] / G.area;
      let bc = -1, bv = 0;
      for (let c = 0; c < 8; c++) if (col[r * 8 + c] > bv) { bv = col[r * 8 + c]; bc = c; }
      G.dom = bc;
      let mc = -1, mv = Math.max(3, G.area * 0.04);
      for (let c = 0; c < 8; c++) if (c !== bc && mix[r * 8 + c] >= mv) { mv = mix[r * 8 + c]; mc = c; }
      G.mix = mc;
    }
  };

  Paint.prototype.render = function (clean) {
    const reg = this.reg, c1 = this.c1, c2 = this.c2, mx = this.mx, dens = this.dens, wet = this.wet;
    const bleed = this.bleed, bnb = this.bnb, wsrc = this.wsrc, noise = this.noise, d32 = this.d32;
    const breath = this.breath, glow = this.glow;
    for (let i = 0; i < N; i++) {
      let s = i, r = reg[i];
      if (r < 0) { s = wsrc[i]; if (s < 0) { d32[i] = 0; continue; } r = reg[s]; }
      const ca = c1[s];
      if (ca === 255) { d32[i] = 0; continue; }
      let a0 = PA[ca * 3], a1 = PA[ca * 3 + 1], a2 = PA[ca * 3 + 2];
      const cb = c2[s];
      if (cb !== 255) {
        const m = mx[s];
        if (m > 0) { a0 += (PA[cb * 3] - a0) * m; a1 += (PA[cb * 3 + 1] - a1) * m; a2 += (PA[cb * 3 + 2] - a2) * m; }
      }
      const b = bleed[s];
      if (b > 0.004) {
        const cn = c1[bnb[s]];
        if (cn !== 255) { a0 += (PA[cn * 3] - a0) * b; a1 += (PA[cn * 3 + 1] - a1) * b; a2 += (PA[cn * 3 + 2] - a2) * b; }
      }
      let k = dens[s] * noise[s];
      let gl = 0;
      if (!clean) {
        const w = wet[s];
        k *= breath[r] * (1 + 0.26 * w);
        gl = glow[r];
        if (gl > 0.003) k *= 1 + 0.42 * gl;
      }
      let j0 = (a0 * k * LUTS) | 0, j1 = (a1 * k * LUTS) | 0, j2 = (a2 * k * LUTS) | 0;
      if (j0 > LUTN) j0 = LUTN; if (j1 > LUTN) j1 = LUTN; if (j2 > LUTN) j2 = LUTN;
      let R = EXP[j0], G = EXP[j1], B = EXP[j2];
      if (gl > 0.003) { const q = gl * 0.1; R += (255 - R) * q; G += (255 - G) * q; B += (255 - B) * q; }
      d32[i] = 0xff000000 | ((B | 0) << 16) | ((G | 0) << 8) | (R | 0);
    }
    this.soften();
    this.ctx.putImageData(this.img, 0, 0);
  };

  // light [1 2 1] blur so the coarse cells read as soft watercolour
  Paint.prototype.soften = function () {
    const d = this.img.data;
    const t = this.tmp || (this.tmp = new Uint16Array(N * 4));
    const W4 = GW * 4;
    for (let y = 0; y < GH; y++) {
      const row = y * W4;
      for (let x = 0; x < GW; x++) {
        const i = row + x * 4;
        const l = x > 0 ? i - 4 : i, r = x < GW - 1 ? i + 4 : i;
        t[i] = d[l] + 2 * d[i] + d[r];
        t[i + 1] = d[l + 1] + 2 * d[i + 1] + d[r + 1];
        t[i + 2] = d[l + 2] + 2 * d[i + 2] + d[r + 2];
        t[i + 3] = d[l + 3] + 2 * d[i + 3] + d[r + 3];
      }
    }
    for (let y = 0; y < GH; y++) {
      const row = y * W4, up = y > 0 ? -W4 : 0, dn = y < GH - 1 ? W4 : 0;
      for (let x = 0; x < GW; x++) {
        const i = row + x * 4;
        const a = (t[i + 3 + up] + 2 * t[i + 3] + t[i + 3 + dn]) >> 4;
        if (a === 0) { d[i + 3] = 0; continue; }
        const k = 255 / a / 16;
        d[i] = (t[i + up] + 2 * t[i] + t[i + dn]) * k;
        d[i + 1] = (t[i + 1 + up] + 2 * t[i + 1] + t[i + 1 + dn]) * k;
        d[i + 2] = (t[i + 2 + up] + 2 * t[i + 2] + t[i + 2 + dn]) * k;
        d[i + 3] = a;
      }
    }
  };

  NM.Paint = Paint;
})();
