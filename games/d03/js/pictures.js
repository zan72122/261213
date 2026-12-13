/* ぬりえ オルゴール — line-art pictures (800 x 600 picture units)
   Each picture is an ordered list of shapes. A shape with fill:true hides
   (erases) the lines drawn before it inside its area, like a real drawing
   where front objects cover back objects. */
(function () {
  'use strict';
  const NM = (window.NM = window.NM || {});
  const TAU = Math.PI * 2;

  function circle(cx, cy, r) { const p = new Path2D(); p.arc(cx, cy, r, 0, TAU); p.closePath(); return p; }
  function ellipse(cx, cy, rx, ry, rot) { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU); p.closePath(); return p; }
  function rect(x, y, w, h) { const p = new Path2D(); p.rect(x, y, w, h); return p; }
  function poly(pts) { const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); return p; }
  function svg(d) { return new Path2D(d); }
  // cloud / tree-crown outline: an ellipse made of soft bumps
  function bumpy(cx, cy, rx, ry, n, amp, rot) {
    const p = new Path2D();
    rot = rot || 0;
    for (let k = 0; k <= n; k++) {
      const a = rot + (k / n) * TAU;
      const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
      if (k === 0) { p.moveTo(x, y); continue; }
      const am = rot + ((k - 0.5) / n) * TAU;
      const cxp = cx + rx * (1 + amp * 2) * Math.cos(am), cyp = cy + ry * (1 + amp * 2) * Math.sin(am);
      p.quadraticCurveTo(cxp, cyp, x, y);
    }
    p.closePath();
    return p;
  }
  function rays(cx, cy, r1, r2, n, a0) {
    const p = new Path2D();
    for (let k = 0; k < n; k++) {
      const a = a0 + (k * TAU) / n;
      p.moveTo(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a));
      p.lineTo(cx + r2 * Math.cos(a), cy + r2 * Math.sin(a));
    }
    return p;
  }
  function tufts(list) {
    const p = new Path2D();
    for (const [x, y] of list) {
      p.moveTo(x - 7, y); p.quadraticCurveTo(x - 9, y - 8, x - 12, y - 15);
      p.moveTo(x, y); p.lineTo(x + 1, y - 19);
      p.moveTo(x + 7, y); p.quadraticCurveTo(x + 9, y - 8, x + 12, y - 14);
    }
    return p;
  }
  const F = (path, o) => Object.assign({ path, fill: true, w: 7.5 }, o || {});
  const L = (path, o) => Object.assign({ path, fill: false, w: 6 }, o || {});

  /* ---------- 1. はな (flower + butterfly) ---------- */
  function flower() {
    const S = [];
    S.push(L(svg('M -20 455 C 140 428 290 476 420 452 S 690 420 820 446'), { w: 7.5 }));
    S.push(L(tufts([[92, 524], [184, 566], [560, 548], [700, 514], [748, 580], [262, 506]]), { w: 5 }));
    S.push(F(circle(112, 108, 48)));
    S.push(L(rays(112, 108, 62, 86, 8, 0.39), { w: 6.5 }));
    S.push(F(svg('M 520 128 C 488 128 486 92 518 90 C 520 62 566 54 580 78 C 596 56 640 64 638 92 C 668 92 670 128 640 130 Z')));
    // leaves (behind the stem)
    S.push(F(svg('M 398 486 C 352 478 306 446 286 404 C 340 402 384 434 398 486 Z')));
    S.push(L(svg('M 392 476 C 368 454 342 434 316 419'), { w: 5 }));
    S.push(F(svg('M 402 432 C 450 424 494 394 514 352 C 462 352 418 382 402 432 Z')));
    S.push(L(svg('M 408 424 C 432 404 458 384 486 368'), { w: 5 }));
    // stem
    S.push(F(svg('M 389 250 C 384 360 394 470 388 576 L 412 576 C 418 470 408 360 411 250 Z')));
    // petals + center
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * TAU) / 5;
      S.push(F(ellipse(400 + 80 * Math.cos(a), 215 + 80 * Math.sin(a), 56, 37, a)));
    }
    S.push(F(circle(400, 215, 44)));
    // butterfly
    S.push(F(ellipse(658, 244, 31, 22, -0.55)));
    S.push(F(ellipse(706, 244, 31, 22, 0.55)));
    S.push(F(ellipse(664, 282, 19, 15, 0.6)));
    S.push(F(ellipse(700, 282, 19, 15, -0.6)));
    S.push(F(ellipse(682, 262, 7, 29)));
    S.push(L(svg('M 679 235 Q 672 216 662 210 M 685 235 Q 692 216 702 210'), { w: 5 }));
    return { name: 'flower', base: 60, shapes: S, demo: [{ x: 400, y: 215, c: 2 }, { x: 400, y: 132, c: 6 }] };
  }

  /* ---------- 2. おうち (house) ---------- */
  function house() {
    const S = [];
    S.push(L(svg('M -20 476 C 200 452 560 492 820 466'), { w: 7.5 }));
    S.push(L(tufts([[56, 520], [610, 556], [724, 522], [770, 584], [536, 520]]), { w: 5 }));
    S.push(F(circle(700, 98, 42)));
    S.push(L(rays(700, 98, 56, 78, 8, 0.2), { w: 6.5 }));
    S.push(F(svg('M 92 132 C 60 132 60 94 92 94 C 96 66 140 60 152 82 C 166 62 208 68 206 96 C 236 96 238 132 208 134 Z')));
    S.push(F(circle(504, 84, 13)));
    S.push(F(circle(526, 52, 17)));
    S.push(F(rect(472, 112, 42, 140)));
    S.push(F(poly([[300, 470], [366, 470], [432, 640], [228, 640]])));
    S.push(F(rect(640, 330, 36, 170)));
    S.push(F(bumpy(658, 282, 80, 68, 9, 0.16, 0.3)));
    S.push(F(rect(232, 262, 296, 230)));
    S.push(F(poly([[202, 274], [380, 120], [558, 274]])));
    S.push(F(circle(380, 214, 24)));
    S.push(F(svg('M 298 492 L 298 398 Q 298 362 334 362 Q 370 362 370 398 L 370 492 Z')));
    S.push(F(circle(356, 430, 5), { w: 5 }));
    S.push(F(rect(414, 338, 94, 82)));
    S.push(L(svg('M 461 338 L 461 420 M 414 379 L 508 379'), { w: 6 }));
    for (const [x, y] of [[92, 548], [144, 534], [194, 552]]) {
      S.push(L(svg(`M ${x} ${y} L ${x} ${y + 60}`), { w: 5 }));
      S.push(F(svg(`M ${x - 15} ${y - 6} C ${x - 17} ${y - 22} ${x - 13} ${y - 30} ${x - 9} ${y - 33} L ${x - 3} ${y - 22} L ${x + 3} ${y - 35} L ${x + 9} ${y - 22} L ${x + 15} ${y - 31} C ${x + 18} ${y - 20} ${x + 17} ${y - 8} ${x + 13} ${y - 1} C ${x + 7} ${y + 8} ${x - 9} ${y + 8} ${x - 15} ${y - 6} Z`)));
    }
    return { name: 'house', base: 62, shapes: S, demo: [{ x: 700, y: 98, c: 2 }, { x: 380, y: 200, c: 0 }] };
  }

  /* ---------- 3. りんごのき と にじ (apple tree + rainbow) ---------- */
  function tree() {
    const S = [];
    const sky = svg('M -30 -30 L 830 -30 L 830 474 C 560 500 240 460 -30 486 Z');
    S.push(L(svg('M -20 486 C 240 460 560 500 820 474'), { w: 7.5 }));
    S.push(L(tufts([[70, 540], [150, 580], [640, 586], [720, 534], [420, 560]]), { w: 5 }));
    const arcs = new Path2D();
    for (const r of [356, 318, 280, 242]) { arcs.moveTo(400 - r, 520); arcs.arc(400, 520, r, Math.PI, TAU); }
    S.push(L(arcs, { w: 7, clip: sky }));
    S.push(F(bumpy(704, 70, 62, 30, 7, 0.2, 0.4)));
    S.push(F(svg('M 360 500 C 370 440 368 380 356 320 L 444 320 C 432 380 430 440 440 500 Z')));
    S.push(L(svg('M 412 470 C 414 440 410 420 404 400'), { w: 4.5 }));
    S.push(F(bumpy(400, 236, 160, 118, 11, 0.12, 0.2)));
    for (const [x, y] of [[318, 210], [452, 186], [398, 278], [310, 296], [494, 284], [388, 160]]) {
      S.push(F(circle(x, y, 18)));
      S.push(L(svg(`M ${x} ${y - 15} Q ${x + 3} ${y - 25} ${x + 9} ${y - 28}`), { w: 4.5 }));
    }
    S.push(F(circle(548, 540, 18)));
    S.push(F(circle(262, 548, 18)));
    return { name: 'tree', base: 57, shapes: S, demo: [{ x: 400, y: 236, c: 3 }, { x: 452, y: 186, c: 0 }] };
  }

  /* ---------- 4. ねこ (cat on a cushion) ---------- */
  function cat() {
    const S = [];
    S.push(L(svg('M -20 434 L 820 434'), { w: 7.5 }));
    S.push(F(rect(64, 58, 212, 160)));
    S.push(L(svg('M 170 58 L 170 218 M 64 138 L 276 138'), { w: 6 }));
    S.push(F(rect(50, 218, 240, 16)));
    S.push(F(rect(600, 70, 120, 96)));
    S.push(F(rect(616, 86, 88, 64), { w: 5.5 }));
    S.push(F(ellipse(420, 508, 206, 58)));
    S.push(F(svg('M 486 472 C 590 474 624 402 598 352 C 590 336 568 342 574 360 C 596 404 574 448 486 450 Z')));
    S.push(F(svg('M 336 494 C 300 422 322 334 400 324 C 478 334 500 422 464 494 Z')));
    S.push(F(ellipse(372, 492, 28, 15)));
    S.push(F(ellipse(428, 492, 28, 15)));
    S.push(F(poly([[326, 232], [336, 150], [388, 198]])));
    S.push(F(poly([[474, 232], [464, 150], [412, 198]])));
    S.push(F(poly([[338, 226], [344, 166], [381, 200]]), { w: 5 }));
    S.push(F(poly([[462, 226], [456, 166], [419, 200]]), { w: 5 }));
    S.push(F(ellipse(400, 262, 86, 70)));
    S.push(F(svg('M 334 320 Q 400 346 466 320 L 468 337 Q 400 364 332 337 Z')));
    S.push(F(circle(400, 362, 12)));
    S.push(L(svg('M 354 258 Q 369 245 384 258 M 416 258 Q 431 245 446 258'), { w: 5.5 }));
    S.push(F(poly([[391, 276], [409, 276], [400, 286]]), { w: 4.5 }));
    S.push(L(svg('M 400 286 Q 394 298 384 294 M 400 286 Q 406 298 416 294'), { w: 4.5 }));
    S.push(L(svg('M 350 284 L 298 276 M 350 294 L 300 302 M 450 284 L 502 276 M 450 294 L 500 302'), { w: 4 }));
    S.push(F(circle(150, 500, 46)));
    S.push(L(svg('M 122 476 C 142 468 166 476 178 494 M 120 506 C 142 496 166 504 180 522 M 138 466 C 128 490 136 514 156 536'), { w: 4.5 }));
    S.push(L(svg('M 195 512 C 232 544 262 472 302 500'), { w: 4.5 }));
    return { name: 'cat', base: 65, shapes: S, demo: [{ x: 400, y: 262, c: 1 }, { x: 420, y: 540, c: 6 }] };
  }

  /* ---------- 5. きんぎょばち (goldfish bowl) ---------- */
  function goldfish() {
    const S = [];
    S.push(L(svg('M -20 472 L 820 472'), { w: 7.5 }));
    S.push(F(rect(40, 40, 150, 118)));
    S.push(L(svg('M 115 40 L 115 158 M 40 99 L 190 99'), { w: 6 }));
    S.push(F(ellipse(672, 376, 26, 44, -0.4)));
    S.push(F(ellipse(716, 372, 26, 44, 0.4)));
    S.push(F(ellipse(694, 352, 22, 44, 0)));
    S.push(F(poly([[650, 432], [738, 432], [726, 510], [662, 510]])));
    S.push(F(rect(640, 418, 108, 22)));
    const bowl = svg('M 292 130 C 140 178 150 472 330 504 L 470 504 C 650 472 660 178 508 130 Z');
    S.push(F(bowl));
    S.push(L(svg('M 140 198 C 300 218 500 218 660 198'), { clip: bowl, w: 6.5 }));
    S.push(L(svg('M 140 444 C 250 428 330 458 400 442 S 560 428 660 448'), { clip: bowl, w: 6.5 }));
    S.push(F(svg('M 238 450 C 216 384 262 334 238 268 C 266 318 286 378 268 450 Z'), { clip: bowl }));
    S.push(F(svg('M 562 452 C 586 396 548 350 572 294 C 542 338 536 396 534 452 Z'), { clip: bowl }));
    for (const [x, y, r] of [[298, 474, 13], [352, 478, 11], [450, 474, 14], [506, 476, 11], [400, 480, 10]]) S.push(F(circle(x, y, r)));
    S.push(F(svg('M 464 300 L 526 262 C 512 290 512 312 526 340 Z')));
    S.push(F(svg('M 398 272 Q 418 240 448 276 Z'), { w: 6 }));
    S.push(F(ellipse(418, 300, 56, 32)));
    S.push(F(circle(388, 292, 5), { w: 5 }));
    S.push(F(svg('M 292 382 L 248 356 C 257 373 257 391 248 408 Z')));
    S.push(F(ellipse(322, 382, 38, 22)));
    S.push(F(circle(342, 376, 4), { w: 4.5 }));
    S.push(F(circle(372, 252, 10)));
    S.push(F(circle(356, 230, 7), { w: 6 }));
    return { name: 'goldfish', base: 64, shapes: S, demo: [{ x: 418, y: 300, c: 1 }, { x: 400, y: 330, c: 4 }] };
  }

  NM.pictureFactories = [flower, house, tree, cat, goldfish];
  NM.LINE_COLOR = '#45362d';

  // Draw a picture. ctx must already be transformed into picture units.
  NM.drawPicture = function (ctx, pic, mode) {
    const grid = mode === 'grid';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of pic.shapes) {
      ctx.save();
      if (s.clip) ctx.clip(s.clip);
      if (s.fill) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000';
        ctx.fill(s.path);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.lineWidth = s.w * (grid ? 1.06 : 1);
      ctx.strokeStyle = grid ? '#000' : NM.LINE_COLOR;
      ctx.stroke(s.path);
      ctx.restore();
    }
  };
})();
