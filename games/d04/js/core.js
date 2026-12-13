'use strict';
// ---- 共通: 仮想座標 1200x840 に全てを配置し、画面に合わせて拡大縮小する ----
const VW = 1200, VH = 840;
const G = {
  W: 0, H: 0, dpr: 1, S: 1, ox: 0, oy: 0,
  vx0: 0, vy0: 0, vx1: VW, vy1: VH,   // 画面端の仮想座標
  time: 0,
};

// レイアウト
const WAX = { x: 110, y: 236, w: 740, h: 500, cell: 2.5 };      // 蝋が広がる作業エリア
WAX.gw = Math.round(WAX.w / WAX.cell);
WAX.gh = Math.round(WAX.h / WAX.cell);
const WIN = { x: 250, y: 22, w: 700, h: 172 };                      // 窓（ガラス部分）
const DESK_Y = 214;                                                 // 机の奥の端
const DISH = { x: 1040, y: 470, rx: 120, ry: 104 };                 // 小皿
const ROW = { y: 776, x0: 66, size: 104, gap: 116 };                  // メダルを並べる列

function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function rand(a, b) { return a + Math.random() * (b - a); }
function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function hexRGB(h) {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function rgbCss(c, a) {
  return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + (a == null ? 1 : a) + ')';
}
function shade(c, k) { return [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)]; }
function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

// 値ノイズ（背景の木目用）
const Noise = (() => {
  const P = new Uint8Array(512), V = new Float32Array(256);
  let s = 1234567;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 256; i++) { P[i] = i; V[i] = rnd(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = V[P[P[X] + Y]], b = V[P[P[X + 1] + Y]], c = V[P[P[X] + Y + 1]], d = V[P[P[X + 1] + Y + 1]];
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  function fbm(x, y, o) {
    let a = 0, f = 1, amp = 0.5;
    for (let i = 0; i < o; i++) { a += amp * n2(x * f, y * f); f *= 2.03; amp *= 0.5; }
    return a;
  }
  return { n2, fbm };
})();

// 仮想座標 ⇔ 画面座標
function toVirtual(cx, cy) { return [(cx - G.ox) / G.S, (cy - G.oy) / G.S]; }
// 仮想座標 ⇔ 蝋グリッド座標
function toGrid(vx, vy) { return [(vx - WAX.x) / WAX.cell, (vy - WAX.y) / WAX.cell]; }
function fromGrid(gx, gy) { return [WAX.x + gx * WAX.cell, WAX.y + gy * WAX.cell]; }
