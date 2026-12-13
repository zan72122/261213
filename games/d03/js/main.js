/* ぬりえ オルゴール — main: states, touch input, the little music box
   conductor, brush / jar / picture-line animation and rendering. */
(function () {
  'use strict';
  const NM = window.NM, A = NM.audio, S = NM.scene, LY = NM.LAYOUT, Paint = NM.Paint;
  const { W, H, PX, PY, PW, PH, TW, TH } = LY;
  const GW = Paint.GW, CELL = Paint.CELL, PAL = Paint.PAL;
  const TAU = Math.PI * 2;
  const SCALE = [0, 2, 4, 7, 9];                 // major pentatonic
  const PAN_NOTE = [67, 69, 72, 74, 76, 79, 81, 60];
  const BRISTLE = [204, 168, 122];

  const bgc = document.getElementById('bg');
  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d');
  let dpr = 1, scale = 1, offX = 0, offY = 0;
  const Lr = {};
  const paint = new Paint();

  const G = {
    t: 0, state: 'boot', st: 0,
    picN: 0, pic: null, regMidi: [], regDeg: [],
    color: 2,
    lastInput: 0, everInput: false, lastNoteT: -10, lastPhraseEnd: 0, changed: false, demoN: 0,
    phrase: null,
    paperDY: 900, paperRot: 0, paperShown: true, lineA: 0, clipsOpen: 1,
    flight: null, snap: null, garSteps: null,
    garland: [], garTurn: 0,
    rings: [], sparks: [], halos: [],
    progress: 0, paintedN: 0, statsT: 0,
    mixPending: [],
  };
  NM.G = G; NM.paint = paint;

  const pans = PAL.map(() => ({ rip: 1, wet: 0 }));
  const brush = { x: LY.PANS[2][0] - 4, y: LY.PANS[2][1] + 4, ang: -1.12, tip: PAL[2].slice(), tipC: 2, load: 1, seg: null, queue: [], lastUse: -10, follow: null, atRest: true };
  const jar = { slosh: 0, sv: 0, parts: [], ripples: [], sed: [], tint: [190, 205, 200], tintA: 0, sprites: PAL.map(S.makeDyeSprite) };
  const motes = [];
  for (let i = 0; i < 28; i++) motes.push({ x: Math.random() * W, y: Math.random() * 300, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 4, ph: Math.random() * 10, s: 0.8 + Math.random() * 1.4 });

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function panOf(x) { return clamp((x - W / 2) / (W / 2), -1, 1) * 0.6; }
  function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function degMidi(base, d) { const o = Math.floor(d / 5), s = ((d % 5) + 5) % 5; return base + 12 * o + SCALE[s]; }
  function slotX(k) { return LY.SLOT0 + k * LY.SLOTD; }

  /* ---------------- layers / resize ---------------- */
  function buildLines() {
    Lr.lines = S.makeLayer(PX, PY, PW, PH, (g) => { g.translate(PX, PY); g.scale(PW / 800, PH / 600); NM.drawPicture(g, G.pic, 'display'); });
    // shadow + paper + lines in one layer (paint is laid over it with multiply,
    // tinting the pen lines a little, like watercolour over ink)
    Lr.sheet = S.makeLayer(PX - 30, PY - 30, PW + 70, PH + 70, (g) => { S.blit(g, Lr.pshadow); S.blit(g, Lr.paper); S.blit(g, Lr.lines); });
  }
  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    scale = Math.min(vw / W, vh / H);
    offX = (vw - W * scale) / 2; offY = (vh - H * scale) / 2;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    bgc.width = cv.width; bgc.height = cv.height;
    S.setScale(scale * dpr);
    const lx = -offX / scale, ly = -offY / scale, lw = vw / scale, lh = vh / scale;
    const bg = bgc.getContext('2d');
    bg.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    S.drawBackground(bg, lx, ly, lw, lh);
    Lr.paper = S.makeLayer(PX, PY, PW, PH, S.drawPaperTexture);
    S.grainPaper(Lr.paper);
    Lr.pshadow = S.makeLayer(PX - 30, PY - 30, PW + 70, PH + 70, S.drawPaperShadow);
    Lr.light = S.makeLight();
    Lr.leaves = S.makeLeaves();
    Lr.tshadow = S.makeLayer(0, 0, TW + 40, TH + 40, (g) => {
      g.shadowColor = 'rgba(60,35,10,0.38)'; g.shadowBlur = 7 * scale * dpr; g.shadowOffsetX = -1000 * scale * dpr;
      g.fillStyle = '#000'; g.fillRect(1020, 20, TW, TH);
    });
    if (G.pic) buildLines();
  }

  /* ---------------- pictures ---------------- */
  function loadPicture(n) {
    const f = NM.pictureFactories[n % NM.pictureFactories.length];
    G.pic = f();
    paint.load(G.pic);
    G.regDeg = paint.regions.map((R) => { let d = Math.round((1 - R.cy / PH) * 9); if (R.big) d -= 5; return d; });
    G.regMidi = G.regDeg.map((d) => degMidi(G.pic.base, d));
    buildLines();
    G.changed = false; G.progress = 0; G.paintedN = 0; G.mixPending = [];
  }

  /* ---------------- brush ---------------- */
  function panPose(c) { const [x, y] = LY.PANS[c]; return { x: x - 4, y: y + 4, ang: -1.12 }; }
  function jarPose() { return { x: LY.JAR.cx - 8, y: LY.JAR.wl + 38, ang: -1.28 }; }
  function brushGo(pose, dur, onArrive, lift) { brush.queue.push({ pose, dur, onArrive, lift: lift == null ? 1 : lift }); }
  function brushUpdate(dt) {
    brush.load = Math.max(0, brush.load);
    if (brush.follow) {
      const f = brush.follow, k = Math.min(1, dt * 28);
      brush.x += (f.x - brush.x) * k; brush.y += (f.y - brush.y) * k;
      brush.ang += (0.62 - brush.ang) * Math.min(1, dt * 12);
      return;
    }
    if (!brush.seg && brush.queue.length) {
      const q = brush.queue.shift();
      brush.seg = Object.assign({ fx: brush.x, fy: brush.y, fa: brush.ang, k: 0 }, q);
      brush.atRest = false;
    }
    if (brush.seg) {
      const s = brush.seg;
      s.k += dt / s.dur;
      const k = Math.min(1, s.k), e = ease(k);
      brush.x = s.fx + (s.pose.x - s.fx) * e;
      brush.y = s.fy + (s.pose.y - s.fy) * e - Math.sin(Math.PI * k) * 26 * s.lift;
      brush.ang = s.fa + (s.pose.ang - s.fa) * e;
      if (s.k >= 1) { brush.seg = null; if (s.onArrive) s.onArrive(); }
      return;
    }
    if (!brush.atRest && G.t - brush.lastUse > 1.4) {
      brushGo(panPose(G.color), 0.5, () => { brush.atRest = true; }, 1.5);
    }
  }
  function rinse() {
    const J = LY.JAR;
    if (brush.tipC >= 0) spawnDye(brush.tipC, brush.x, brush.y, 12);
    jar.ripples.push({ x: J.cx - 6, r: 4, k: 0 });
    jar.sv -= 6;
    brush.tipC = -1; brush.tip = BRISTLE.slice(); brush.load = 0;
    A.plip(0.5);
  }
  function dip(c) {
    brush.tipC = c; brush.tip = PAL[c].slice(); brush.load = 1;
    pans[c].rip = 0; pans[c].wet = 1;
  }
  function selectColor(c, demo) {
    const prev = G.color;
    G.color = c;
    if (!demo) A.note(c, PAN_NOTE[c], 0.5, panOf(LY.PANS[c][0]));
    pans[c].rip = 0; pans[c].wet = Math.max(pans[c].wet, 0.6);
    brush.queue.length = 0; brush.seg = null; brush.follow = null; brush.atRest = false;
    brush.lastUse = G.t;
    if (prev !== c && brush.tipC >= 0 && brush.tipC !== c) brushGo(jarPose(), 0.22, rinse, 1);
    brushGo(panPose(c), 0.24, () => dip(c), 1);
  }

  /* ---------------- painting ---------------- */
  function inPaper(x, y, m) { m = m || 0; return x >= PX - m && x <= PX + PW + m && y >= PY - m && y <= PY + PH + m; }
  function paintAt(x, y, isTap) {
    const res = paint.addDrop(clamp(x - PX, 0, PW - 1), clamp(y - PY, 0, PH - 1), G.color);
    if (!res) return -1;
    const r = res.region;
    if (G.t - G.lastNoteT > 0.09) { A.note(G.color, G.regMidi[r], isTap ? 0.55 : 0.42, panOf(x)); G.lastNoteT = G.t; }
    G.rings.push({ x, y, c: G.color, k: 0 });
    G.changed = true;
    brush.tipC = G.color; brush.tip = PAL[G.color].slice(); brush.load = Math.max(0.35, brush.load - 0.06);
    brush.lastUse = G.t; brush.atRest = false;
    return r;
  }

  /* ---------------- water jar ---------------- */
  function spawnDye(c, x, y, n) {
    const J = LY.JAR;
    for (let k = 0; k < n; k++) {
      jar.parts.push({ c, x: clamp(x + rnd(-6, 6), J.x0 + 10, J.x1 - 10), y: Math.max(J.wl + 8, y + rnd(-4, 6)), vx: rnd(-16, 16), vy: rnd(6, 26), r: rnd(5, 9), a: rnd(0.45, 0.7), seed: Math.random() * 10 });
    }
  }
  function sedHeight() { let h = 0; for (const L of jar.sed) h += L.th; return h; }
  function deposit(p) {
    const top = jar.sed[jar.sed.length - 1];
    const c = PAL[p.c].map((v) => v * 0.82);
    if (top && top.ci === p.c && top.th < 3.5) top.th += 0.3;
    else jar.sed.push({ c, ci: p.c, th: 0.3 });
    while (sedHeight() > 20 && jar.sed.length > 2) {
      const a = jar.sed.shift(), b = jar.sed.shift();
      const w = a.th + b.th;
      jar.sed.unshift({ c: a.c.map((v, i) => (v * a.th + b.c[i] * b.th) / w), ci: -1, th: w * 0.92 });
    }
    jar.tintA = Math.min(0.16, jar.tintA + 0.002);
    for (let i = 0; i < 3; i++) jar.tint[i] += (PAL[p.c][i] - jar.tint[i]) * 0.04;
  }
  function stirJar() {
    const J = LY.JAR;
    jar.sv += 40;
    jar.ripples.push({ x: J.cx, r: 6, k: 0 });
    // the paint that piled up at the bottom swirls up again
    let take = 4;
    while (take > 0 && jar.sed.length) {
      const L = jar.sed[jar.sed.length - 1];
      const d = Math.min(L.th, take);
      L.th -= d; take -= d;
      const n = Math.ceil(d * 3);
      const ci = L.ci >= 0 ? L.ci : Math.floor(Math.random() * 8);
      for (let k = 0; k < n; k++) jar.parts.push({ c: ci, x: rnd(J.x0 + 14, J.x1 - 14), y: J.bot - 8 - sedHeight(), vx: rnd(-30, 30), vy: rnd(-70, -30), r: rnd(6, 10), a: 0.5, seed: Math.random() * 10 });
      if (L.th <= 0.01) jar.sed.pop();
    }
    for (const p of jar.parts) { p.vx += rnd(-40, 40); p.vy -= rnd(10, 30); }
    A.swish(0.5);
  }
  function jarUpdate(dt) {
    const J = LY.JAR;
    jar.sv += (-46 * jar.slosh - 3.2 * jar.sv) * dt;
    jar.slosh += jar.sv * dt;
    jar.slosh = clamp(jar.slosh, -8, 8);
    const floor = J.bot - 6 - sedHeight();
    for (let i = jar.parts.length - 1; i >= 0; i--) {
      const p = jar.parts[i];
      p.vy += 5 * dt;
      p.vx += Math.sin(G.t * 1.1 + p.seed + p.y * 0.05) * 12 * dt;
      p.vx *= 1 - dt * 0.7; p.vy *= 1 - dt * 0.35;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.r = Math.min(26, p.r + dt * 2.6);
      p.a -= dt * 0.012;
      if (p.x < J.x0 + 8) { p.x = J.x0 + 8; p.vx = Math.abs(p.vx); }
      if (p.x > J.x1 - 8) { p.x = J.x1 - 8; p.vx = -Math.abs(p.vx); }
      if (p.y < J.wl + 6) { p.y = J.wl + 6; p.vy = Math.abs(p.vy) * 0.5; }
      if (p.y > floor) { deposit(p); jar.parts.splice(i, 1); continue; }
      if (p.a <= 0) jar.parts.splice(i, 1);
    }
    for (let i = jar.ripples.length - 1; i >= 0; i--) {
      const r = jar.ripples[i]; r.k += dt / 0.9; r.r = 4 + 52 * r.k;
      if (r.k >= 1) jar.ripples.splice(i, 1);
    }
  }

  /* ---------------- the music box conductor ---------------- */
  function buildSteps(interval) {
    const list = [];
    paint.regions.forEach((R, r) => { if (R.cov >= 0.3 && R.dom >= 0) list.push({ R, r }); });
    list.sort((a, b) => a.R.cx - b.R.cx);
    const order = list.filter((o) => o.R.big).concat(list.filter((o) => !o.R.big));
    const steps = [];
    let t = 0;
    order.forEach((o, k) => {
      steps.push({ t, r: o.r, inst: o.R.dom, midi: G.regMidi[o.r], mix: o.R.mix, mixMidi: degMidi(G.pic.base, G.regDeg[o.r] + 2), x: o.R.cx, y: o.R.cy, big: o.R.big });
      t += interval * (k % 2 ? 0.86 : 1.14);
    });
    return steps;
  }
  function playPaperPhrase() {
    const steps = buildSteps(0.34);
    if (!steps.length) return;
    G.phrase = { steps, i: 0, t: 0, target: 'paper', vel: 0.5, endT: steps[steps.length - 1].t + 1.2 };
  }
  function playGarland(it) {
    if (!it || !it.steps.length) return;
    G.phrase = { steps: it.steps, i: 0, t: 0, target: it, vel: 0.42, endT: it.steps[it.steps.length - 1].t + 1.2 };
  }
  function stopPhrase() {
    if (G.phrase && G.state === 'paint') { G.phrase = null; G.lastPhraseEnd = G.t; }
  }
  function sparkBurst(x, y, n, spread, col) {
    for (let k = 0; k < n; k++) {
      const a = rnd(0, TAU), v = rnd(10, 40) * spread;
      G.sparks.push({ x: x + Math.cos(a) * rnd(0, 14) * spread, y: y + Math.sin(a) * rnd(0, 10) * spread, vx: Math.cos(a) * v * 0.6, vy: Math.sin(a) * v * 0.5 - 22, k: 0, life: rnd(0.8, 1.4), s: rnd(4, 8), col });
    }
  }
  function fireStep(P, s) {
    const vel = P.vel;
    if (s.chord) {
      // the finishing chord: every part of the picture lights up together
      const base = G.pic.base;
      const pitches = [base, base + 7, base + 16];
      s.chord.forEach((inst, k) => A.note(inst, pitches[k % 3], 0.34, (k - 1) * 0.3, k * 0.05));
      paint.regions.forEach((R, r) => { if (R.cov >= 0.3) paint.glow[r] = 1; });
      sparkBurst(PX + PW / 2, PY + PH / 2, 26, 6);
      return;
    }
    if (P.target === 'paper') {
      paint.glow[s.r] = 1;
      const x = PX + s.x, y = PY + s.y;
      const R = paint.regions[s.r];
      G.halos.push({ x, y, rad: Math.min(170, Math.sqrt(R.area) * CELL * 0.55 + 26), k: 0, c: s.inst });
      sparkBurst(x, y, s.big ? 3 : 5, 1);
      A.note(s.inst, s.midi, s.big ? vel * 0.8 : vel, panOf(x));
      if (s.mix >= 0) A.note(s.mix, s.mixMidi, vel * 0.72, panOf(x), 0.03);
    } else {
      const it = P.target;
      const pt = garPoint(it, s.u, s.v);
      it.glows.push({ u: s.u, v: s.v, k: 0, c: s.inst });
      it.av += (Math.random() < 0.5 ? -1 : 1) * 0.35;
      sparkBurst(pt.x, pt.y, 3, 0.6);
      A.note(s.inst, s.midi, vel, panOf(pt.x));
      if (s.mix >= 0) A.note(s.mix, s.mixMidi, vel * 0.72, panOf(pt.x), 0.03);
    }
  }
  function phraseUpdate(dt) {
    const P = G.phrase;
    P.t += dt;
    while (P.i < P.steps.length && P.steps[P.i].t <= P.t) { fireStep(P, P.steps[P.i]); P.i++; G.lastNoteT = G.t; }
    if (P.i >= P.steps.length && P.t > P.endT) {
      G.phrase = null; G.lastPhraseEnd = G.t;
      if (P.onEnd) P.onEnd();
    }
  }
  function runDemo() {
    const d = G.pic.demo && G.pic.demo[G.demoN];
    G.demoN++;
    if (!d) return;
    const x = PX + d.x * (PW / 800), y = PY + d.y * (PH / 600);
    selectColor(d.c, true);
    brushGo({ x, y, ang: 0.62 }, 0.8, () => {
      if (G.everInput || G.state !== 'paint') return;
      paintAt(x, y, true);
    }, 2.2);
  }
  function conductor(dt) {
    if (G.phrase) { phraseUpdate(dt); return; }
    if (G.state !== 'paint') return;
    const idle = G.t - G.lastInput;
    const busy = paint.activeCount();
    if (!busy && G.paintedN > 0 && ((G.progress >= 0.9 && idle > 2.2) || (G.progress >= 0.6 && idle > 16))) { startFinale(); return; }
    if (!G.everInput && G.demoN < 2 && G.t > 6 + G.demoN * 12 && !brush.seg && !brush.queue.length) { runDemo(); return; }
    if (idle < 2.6 || busy) return;
    const since = G.t - G.lastPhraseEnd;
    if (G.changed && G.paintedN > 0 && since > 1.2) { G.changed = false; playPaperPhrase(); return; }
    const gap = 12 + Math.min(16, idle / 12);
    if (since > gap) {
      const wantWall = G.garland.length && (G.paintedN === 0 || (idle > 20 && G.garTurn++ % 2 === 0));
      if (wantWall) playGarland(G.garland[Math.floor(Math.random() * G.garland.length)]);
      else if (G.paintedN > 0) playPaperPhrase();
      else G.lastPhraseEnd = G.t;
    }
  }
  function handleMixEvents() {
    while (paint.events.length) { const e = paint.events.shift(); e.t = G.t; G.mixPending.push(e); }
    if (!G.mixPending.length) return;
    if (G.phrase || G.state !== 'paint') { G.mixPending.length = 0; return; }
    if (G.t - G.lastNoteT < 0.55) return;
    const e = G.mixPending.shift();
    G.mixPending = G.mixPending.filter((m) => G.t - m.t < 1.4).slice(0, 2);
    if (G.t - e.t > 1.8) return;
    const x = PX + ((e.cell % GW) + 0.5) * CELL, y = PY + (((e.cell / GW) | 0) + 0.5) * CELL;
    const r = e.region;
    A.note(e.a, G.regMidi[r], 0.42, panOf(x));
    A.note(e.b, degMidi(G.pic.base, G.regDeg[r] + 2), 0.36, panOf(x), 0.025);
    G.lastNoteT = G.t;
    G.rings.push({ x, y, c: e.a, c2: e.b, k: 0, mix: true });
    sparkBurst(x, y, 3, 0.5);
  }
  function updateStats() {
    paint.stats();
    let sig = 0, done = 0, painted = 0;
    for (const R of paint.regions) {
      if (R.sig) { sig++; if (R.cov >= 0.55) done++; }
      if (R.cov >= 0.3) painted++;
    }
    G.progress = sig ? done / sig : 0;
    G.paintedN = painted;
  }

  /* ---------------- finishing: to the picture line ---------------- */
  function startFinale() {
    G.state = 'finale'; G.st = 0;
    updateStats();
    const steps = buildSteps(0.4);
    G.garSteps = buildSteps(0.3).map((s) => ({ t: s.t, u: s.x / PW, v: s.y / PH, inst: s.inst, midi: s.midi, mix: s.mix, mixMidi: s.mixMidi }));
    const used = [...new Set(steps.map((s) => s.inst))].slice(0, 3);
    const lastT = steps.length ? steps[steps.length - 1].t + 0.7 : 0;
    steps.push({ t: lastT, chord: used });
    G.phrase = { steps, i: 0, t: 0, target: 'paper', vel: 0.5, endT: lastT + 1.8, onEnd: startLift };
  }
  function makeSnapshot() {
    paint.render(true);
    G.dirtyPaint = true;
    const snap = S.makeLayer(PX, PY, PW, PH, (g) => {
      S.blit(g, Lr.paper); S.blit(g, Lr.lines);
      g.globalCompositeOperation = 'multiply'; g.drawImage(paint.canvas, PX, PY, PW, PH);
      g.globalCompositeOperation = 'source-over';
    });
    let src = snap.canvas;
    const tw = TW * 2, th = TH * 2;
    while (src.width / 2 > tw) {
      const c = document.createElement('canvas');
      c.width = Math.round(src.width / 2); c.height = Math.round(src.height / 2);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      src = c;
    }
    const thumb = document.createElement('canvas'); thumb.width = tw; thumb.height = th;
    thumb.getContext('2d').drawImage(src, 0, 0, tw, th);
    return { snap, thumb };
  }
  function startLift() {
    G.state = 'unclip'; G.st = 0;
    G.snap = makeSnapshot();
    A.click(-0.4); A.click(0.1, 0.06);
  }
  function startFlight() {
    G.state = 'fly'; G.st = 0;
    let n = G.garland.filter((it) => it.slot >= 0).length;
    if (n >= LY.SLOTS) { for (const it of G.garland) it.slot -= 1; n = LY.SLOTS - 1; }
    G.flight = { slot: n, k: 0 };
    G.paperShown = false;
    A.rustle(0);
  }
  function endFlight() {
    const slot = G.flight.slot;
    G.garland.push({ canvas: G.snap.thumb, slot, x: slotX(slot), ang: 0.22, av: -0.6, steps: G.garSteps, glows: [], ph: Math.random() * TAU });
    G.flight = null; G.snap = null;
    A.click(panOf(slotX(slot)));
    G.state = 'rest'; G.st = 0;
  }
  function nextPicture() {
    G.picN++;
    loadPicture(G.picN);
    startArrive();
  }
  function startArrive() {
    G.state = 'arrive'; G.st = 0;
    G.paperShown = true; G.paperDY = 900; G.clipsOpen = 1; G.lineA = 0;
    G.lastPhraseEnd = G.t;
    A.rustle(-0.3);
  }
  function garPoint(it, u, v) {
    const py = S.stringY(it.x, G.t);
    const lx = -TW / 2 + u * TW, ly = 8 + v * TH;
    const c = Math.cos(it.ang), s = Math.sin(it.ang);
    return { x: it.x + lx * c - ly * s, y: py + lx * s + ly * c };
  }

  /* ---------------- input ---------------- */
  const ptrs = new Map();
  function toLogical(e) { return [(e.clientX - offX) / scale, (e.clientY - offY) / scale]; }
  function hitPan(x, y) {
    let best = -1, bd = 1e9;
    LY.PANS.forEach(([px, py], i) => { const d = ((x - px) / 1.15) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = i; } });
    return bd < 58 * 58 ? best : -1;
  }
  function hitJar(x, y) { const J = LY.JAR; return x > J.x0 - 10 && x < J.x1 + 10 && y > J.top - 10 && y < J.bot + 10; }
  function hitGarland(x, y) {
    for (const it of G.garland) {
      const py = S.stringY(it.x, G.t);
      if (x > it.x - TW / 2 - 8 && x < it.x + TW / 2 + 8 && y > py - 10 && y < py + 8 + TH + 8) return it;
    }
    return null;
  }
  function onDown(e) {
    e.preventDefault();
    A.unlock();
    const [x, y] = toLogical(e);
    G.everInput = true; G.lastInput = G.t;
    const pan = hitPan(x, y);
    if (pan >= 0) {
      stopPhrase();
      selectColor(pan);
      ptrs.set(e.pointerId, { mode: 'pal', lastR: -1, lx: x, ly: y });
      return;
    }
    if (inPaper(x, y, 16)) {
      if (G.state === 'paint') {
        stopPhrase();
        brush.queue.length = 0; brush.seg = null;
        const r = paintAt(x, y, true);
        brush.follow = { x, y };
        brush.x = x + 30; brush.y = y + 24; brush.ang = 0.62;
        ptrs.set(e.pointerId, { mode: 'paint', lastR: r, lx: x, ly: y });
      } else {
        sparkBurst(x, y, 4, 0.6);
      }
      return;
    }
    if (hitJar(x, y)) { stopPhrase(); stirJar(); return; }
    const it = hitGarland(x, y);
    if (it) {
      if (!G.phrase || G.state === 'paint') { G.phrase = null; playGarland(it); }
      return;
    }
    sparkBurst(x, y, 3, 0.5);
  }
  function onMove(e) {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const [x, y] = toLogical(e);
    G.lastInput = G.t;
    if (G.state !== 'paint') return;
    if (inPaper(x, y, 8)) {
      const r = paint.regionAt(clamp(x - PX, 0, PW - 1), clamp(y - PY, 0, PH - 1));
      const moved = Math.hypot(x - p.lx, y - p.ly);
      if (r >= 0 && (r !== p.lastR || moved > 90)) {
        if (p.mode === 'pal') { brush.queue.length = 0; brush.seg = null; }
        p.mode = 'paint';
        paintAt(x, y, false);
        p.lastR = r; p.lx = x; p.ly = y;
      }
      if (p.mode === 'paint') brush.follow = { x, y };
    }
  }
  function onUp(e) {
    const p = ptrs.get(e.pointerId);
    ptrs.delete(e.pointerId);
    A.unlock();
    if (p && p.mode === 'paint') { brush.follow = null; brush.lastUse = G.t; }
  }
  cv.addEventListener('pointerdown', onDown, { passive: false });
  cv.addEventListener('pointermove', onMove, { passive: false });
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  for (const ev of ['touchstart', 'touchend']) document.addEventListener(ev, () => A.unlock(), { passive: true });
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', resize);

  /* ---------------- update ---------------- */
  function update(dt) {
    G.t += dt; G.st += dt;
    paint.step(dt);
    G.statsT -= dt;
    if (G.statsT <= 0) { G.statsT = 0.3; updateStats(); }
    // colours breathe slowly, a gentle wave moving across the picture
    const br = paint.breath, gl = paint.glow;
    for (let r = 0; r < paint.regions.length; r++) {
      const R = paint.regions[r];
      br[r] = 0.88 + 0.12 * Math.sin(G.t * 1.12 - R.cx * 0.006 + R.cy * 0.002);
      gl[r] *= Math.exp(-dt * 1.8);
    }
    handleMixEvents();
    conductor(dt);
    brushUpdate(dt);
    jarUpdate(dt);

    // states
    if (G.state === 'boot') { if (G.st > 0.5) startArrive(); }
    else if (G.state === 'arrive') {
      const k = Math.min(1, G.st / 1.15);
      const c1 = 1.5, c3 = c1 + 1;
      const e = 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
      G.paperDY = 900 * (1 - e);
      G.paperRot = (1 - k) * 0.05;
      if (k >= 1) {
        const k2 = (G.st - 1.15) / 0.25;
        if (G.clipsOpen === 1 && k2 > 0) { A.click(-0.3); A.click(0.3, 0.05); }
        G.clipsOpen = Math.max(0, 1 - k2);
        G.lineA = clamp((G.st - 1.3) / 0.9, 0, 1);
        if (G.st > 2.2) { G.state = 'paint'; G.st = 0; G.lineA = 1; G.lastPhraseEnd = G.t; }
      }
    } else if (G.state === 'unclip') {
      G.clipsOpen = Math.min(1, G.st / 0.35);
      G.paperDY = -Math.min(1, G.st / 0.5) * 8;
      if (G.st > 0.55) startFlight();
    } else if (G.state === 'fly') {
      G.flight.k = Math.min(1, G.st / 2.0);
      if (G.flight.k >= 1) endFlight();
    } else if (G.state === 'rest') {
      if (G.st > 1.0) nextPicture();
    }

    // garland
    for (let i = G.garland.length - 1; i >= 0; i--) {
      const it = G.garland[i];
      const tx = slotX(it.slot);
      it.x += (tx - it.x) * Math.min(1, dt * 2.2);
      const wind = Math.sin(G.t * 0.6 + it.ph) * 0.35 + Math.sin(G.t * 1.7 + it.ph * 2) * 0.12;
      it.av += (-9 * it.ang - 1.3 * it.av + wind * 0.4) * dt;
      it.ang += it.av * dt;
      for (let k = it.glows.length - 1; k >= 0; k--) { it.glows[k].k += dt / 1.1; if (it.glows[k].k >= 1) it.glows.splice(k, 1); }
      if (it.slot < -1 && it.x < -150) G.garland.splice(i, 1);
    }
    // effects
    for (let i = G.rings.length - 1; i >= 0; i--) { G.rings[i].k += dt / (G.rings[i].mix ? 1.0 : 0.65); if (G.rings[i].k >= 1) G.rings.splice(i, 1); }
    for (let i = G.halos.length - 1; i >= 0; i--) { G.halos[i].k += dt / 1.1; if (G.halos[i].k >= 1) G.halos.splice(i, 1); }
    for (let i = G.sparks.length - 1; i >= 0; i--) {
      const s = G.sparks[i]; s.k += dt / s.life;
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - dt; s.vy *= 1 - dt;
      if (s.k >= 1) G.sparks.splice(i, 1);
    }
    if (G.sparks.length > 160) G.sparks.splice(0, G.sparks.length - 160);
    for (const p of pans) { p.rip = Math.min(1, p.rip + dt / 0.7); p.wet = Math.max(0, p.wet - dt / 6); }
    for (const m of motes) {
      m.x += (m.vx + Math.sin(G.t * 0.3 + m.ph) * 3) * dt;
      m.y += (m.vy + Math.cos(G.t * 0.23 + m.ph) * 2) * dt;
      if (m.x < -10) m.x = W + 10; if (m.x > W + 10) m.x = -10;
      if (m.y < -10) m.y = 300; if (m.y > 310) m.y = -10;
    }
    A.tick();
  }

  /* ---------------- render ---------------- */
  function inLight(x, y, dx) {
    if (y < -30 || y > 214) return 0;
    const u = (y + 30) / 244;
    for (const [a, b] of [[250, 520], [566, 836], [882, 1150]]) {
      const l = a + dx + u * 200, r = b + dx + u * 200;
      if (x > l && x < r) return Math.min(1, Math.min(x - l, r - x) / 30);
    }
    return 0;
  }
  function render() {
    const t = G.t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);

    // sunlight from the window, leaf shadows swaying in it
    const ldx = Math.sin(t * 0.025) * 40;
    ctx.save();
    ctx.globalAlpha = 0.42 + 0.05 * Math.sin(t * 0.17);
    ctx.drawImage(Lr.light.canvas, Lr.light.x + ldx, Lr.light.y, Lr.light.w, Lr.light.h);
    ctx.restore();
    ctx.save();
    S.panesPath(ctx, ldx); ctx.clip();
    ctx.globalAlpha = 0.07;
    const sw = Math.sin(t * 0.7) * 8 + Math.sin(t * 1.31) * 3;
    ctx.drawImage(Lr.leaves.canvas, Lr.leaves.x + ldx + sw, Lr.leaves.y + Math.sin(t * 0.9) * 3, Lr.leaves.w, Lr.leaves.h);
    ctx.restore();

    // picture line
    S.drawString(ctx, t);
    const used = new Set(G.garland.map((it) => it.slot));
    if (G.flight) used.add(G.flight.slot);
    for (let k = 0; k < LY.SLOTS; k++) if (!used.has(k)) S.drawPeg(ctx, slotX(k), S.stringY(slotX(k), t) + 2, Math.sin(t * 0.8 + k) * 0.04);
    for (const it of G.garland) {
      const py = S.stringY(it.x, t);
      ctx.save();
      ctx.translate(it.x, py); ctx.rotate(it.ang);
      ctx.drawImage(Lr.tshadow.canvas, -TW / 2 - 20 + 5, 8 - 20 + 7, Lr.tshadow.w, Lr.tshadow.h);
      ctx.drawImage(it.canvas, -TW / 2, 8, TW, TH);
      const b = 0.05 + 0.05 * Math.sin(t * 1.1 + it.ph);
      ctx.fillStyle = `rgba(255,248,230,${b})`; ctx.fillRect(-TW / 2, 8, TW, TH);
      if (it.glows.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (const gw of it.glows) {
          const x = -TW / 2 + gw.u * TW, y = 8 + gw.v * TH, a = Math.sin(Math.PI * Math.min(1, gw.k * 1.6)) * 0.7;
          const gr = ctx.createRadialGradient(x, y, 0, x, y, 32);
          gr.addColorStop(0, `rgba(255,236,180,${a})`); gr.addColorStop(1, 'rgba(255,236,180,0)');
          ctx.fillStyle = gr; ctx.fillRect(x - 32, y - 32, 64, 64);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
      S.drawPeg(ctx, it.x, py + 2, it.ang * 0.4);
    }

    // paper on the board
    if (G.paperShown) {
      ctx.save();
      const cx = PX + PW / 2, cy = PY + PH / 2;
      ctx.translate(cx, cy + G.paperDY); ctx.rotate(G.paperRot); ctx.translate(-cx, -cy);
      if (G.lineA >= 1) S.blit(ctx, Lr.sheet);
      else {
        S.blit(ctx, Lr.pshadow);
        S.blit(ctx, Lr.paper);
        if (G.lineA > 0) { ctx.globalAlpha = G.lineA; S.blit(ctx, Lr.lines); ctx.globalAlpha = 1; }
      }
      if (G.state !== 'arrive' || G.st > 1.0) {
        if ((G.frame & 1) === 0 || G.dirtyPaint) { paint.render(false); G.dirtyPaint = false; }
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(paint.canvas, PX, PY, PW, PH);
        ctx.globalCompositeOperation = 'source-over';
      }
      // singing parts glow softly
      if (G.halos.length) {
        ctx.globalCompositeOperation = 'screen';
        for (const h of G.halos) {
          const a = Math.sin(Math.PI * Math.min(1, h.k * 1.4)) * 0.42;
          const c = PAL[h.c];
          const gr = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.rad);
          gr.addColorStop(0, `rgba(255,246,220,${a})`);
          gr.addColorStop(0.5, `rgba(${(c[0] + 255) >> 1},${(c[1] + 255) >> 1},${(c[2] + 255) >> 1},${a * 0.45})`);
          gr.addColorStop(1, 'rgba(255,246,220,0)');
          ctx.fillStyle = gr; ctx.fillRect(h.x - h.rad, h.y - h.rad, h.rad * 2, h.rad * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
    }
    S.drawClip(ctx, PX + 190, PY + 2 + Math.min(0, G.paperDY * 0), G.clipsOpen);
    S.drawClip(ctx, PX + PW - 190, PY + 2, G.clipsOpen);

    // palette: wet sheen, ripples, chosen colour
    LY.PANS.forEach(([px, py], i) => {
      const p = pans[i];
      if (i === G.color) {
        const a = 0.55 + 0.2 * Math.sin(t * 1.6);
        ctx.beginPath(); ctx.ellipse(px, py, 57, 45, 0, 0, TAU);
        ctx.lineWidth = 8; ctx.strokeStyle = `rgba(255,214,120,${a * 0.5})`; ctx.stroke();
        ctx.lineWidth = 3; ctx.strokeStyle = `rgba(255,255,255,${a + 0.2})`; ctx.stroke();
      }
      if (p.wet > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${0.42 * p.wet})`;
        ctx.beginPath(); ctx.ellipse(px - 10, py - 6, 17, 6, -0.25, 0, TAU); ctx.fill();
        const c = PAL[i];
        ctx.fillStyle = `rgba(${c[0] * 0.8 | 0},${c[1] * 0.8 | 0},${c[2] * 0.8 | 0},${0.25 * p.wet})`;
        ctx.beginPath(); ctx.ellipse(px + 4, py + 7, 20, 13, 0, 0, TAU); ctx.fill();
      }
      if (p.rip < 1) {
        ctx.beginPath(); ctx.ellipse(px + 2, py + 4, 6 + 34 * p.rip, (6 + 34 * p.rip) * 0.74, 0, 0, TAU);
        ctx.lineWidth = 2; ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - p.rip)})`; ctx.stroke();
      }
    });
    S.drawJar(ctx, jar, t);

    // paint drop rings
    for (const r of G.rings) {
      const c = PAL[r.c];
      const rad = (r.mix ? 10 : 6) + (r.mix ? 46 : 30) * Math.sqrt(r.k);
      ctx.lineWidth = 1 + 3 * (1 - r.k);
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.6 * (1 - r.k)})`;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
      if (r.mix) {
        const d = PAL[r.c2];
        ctx.strokeStyle = `rgba(${d[0]},${d[1]},${d[2]},${0.6 * (1 - r.k)})`;
        ctx.beginPath(); ctx.arc(r.x, r.y, rad * 0.72, 0, TAU); ctx.stroke();
      }
    }
    // sparkles
    if (G.sparks.length) {
      for (const s of G.sparks) {
        const a = Math.sin(Math.PI * s.k);
        ctx.fillStyle = '#ffd77a';
        S.drawSparkle(ctx, s.x, s.y, s.s * (0.6 + 0.4 * a), a * 0.9);
        ctx.fillStyle = '#ffffff';
        S.drawSparkle(ctx, s.x, s.y, s.s * 0.45 * (0.6 + 0.4 * a), a);
      }
    }

    // brush
    const bob = brush.atRest ? Math.sin(t * 1.3) * 0.02 : 0;
    S.drawBrush(ctx, brush.x, brush.y, brush.ang + bob, brush.tip, brush.load);

    // paper flying to the picture line
    if (G.flight && G.snap) {
      const kk = G.flight.k, k = ease(kk);
      const sx = PX + PW / 2, sy = PY + PH / 2 - 8;
      const ex = slotX(G.flight.slot), ey = S.stringY(ex, t) + 8 + TH / 2;
      const mx = (sx + ex) / 2, my = Math.min(sy, ey) + 40;
      const x = (1 - k) * (1 - k) * sx + 2 * k * (1 - k) * mx + k * k * ex;
      const y = (1 - k) * (1 - k) * sy + 2 * k * (1 - k) * my + k * k * ey;
      const ks = 1 - Math.pow(1 - kk, 2.4);           // shrinks early, then travels
      const sc = 1 + (TW / PW - 1) * ks;
      const lift = Math.sin(Math.PI * kk);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(Math.sin(kk * Math.PI * 2) * 0.08);
      ctx.scale(sc, sc);
      ctx.translate(-(PX + PW / 2), -(PY + PH / 2));
      ctx.globalAlpha = 0.6 + 0.4 * lift;
      ctx.drawImage(Lr.pshadow.canvas, Lr.pshadow.x + 18 * lift / sc * 0.3, Lr.pshadow.y + 24 * lift / sc * 0.3, Lr.pshadow.w, Lr.pshadow.h);
      ctx.globalAlpha = 1;
      ctx.drawImage(G.snap.snap.canvas, PX, PY, PW, PH);
      ctx.restore();
    }

    // dust in the sunbeam
    ctx.fillStyle = '#fffaf0';
    for (const m of motes) {
      const l = inLight(m.x, m.y, ldx);
      const a = (0.08 + 0.6 * l) * (0.6 + 0.4 * Math.sin(t * 1.7 + m.ph));
      if (a < 0.03) continue;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.s, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- start ---------------- */
  resize();
  loadPicture(0);
  PAN_NOTE.forEach((m, i) => A.warm(i, m));
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    G.frame = (G.frame || 0) + 1;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // small hooks used only for automated screenshots / tests
  NM.debug = {
    tapAt(x, y) { onDown({ preventDefault() {}, clientX: x * scale + offX, clientY: y * scale + offY, pointerId: 99 }); onUp({ pointerId: 99 }); },
    regions() {
      return paint.regions.map((R) => {
        let best = R.cells[0], bd = 1e9;
        for (const c of R.cells) { const x = (c % GW + 0.5) * CELL, y = (((c / GW) | 0) + 0.5) * CELL, d = (x - R.cx) ** 2 + (y - R.cy) ** 2; if (d < bd) { bd = d; best = c; } }
        return { area: R.area, x: (best % GW + 0.5) * CELL + PX, y: (((best / GW) | 0) + 0.5) * CELL + PY, big: R.big, cov: R.cov };
      });
    },
    load(n) { G.picN = n; loadPicture(n); G.state = 'paint'; G.paperDY = 0; G.clipsOpen = 0; G.lineA = 1; G.paperShown = true; },
    state() { return { state: G.state, progress: G.progress, painted: G.paintedN, garland: G.garland.length, phrase: !!G.phrase, pic: G.pic.name }; },
  };
})();
