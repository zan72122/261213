// キャンバスで作る質感テクスチャ（画像ファイルなしで軽く）
import * as THREE from '../lib/three.module.min.js';

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function tex(c, aniso = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// 木の板（メープル）を縦に並べる
function drawBoards(g, W, H, boards, r, base, opt = {}) {
  const bw = W / boards;
  for (let i = 0; i < boards; i++) {
    const tone = 0.92 + r() * 0.13;
    const warm = (r() - 0.5) * 10;
    g.fillStyle = `rgb(${Math.min(255, base[0] * tone + warm) | 0},${Math.min(255, base[1] * tone) | 0},${Math.min(255, base[2] * tone - warm) | 0})`;
    g.fillRect(Math.floor(i * bw), 0, Math.ceil(bw) + 1, H);
    // 木目
    const n = 5 + (r() * 6) | 0;
    for (let k = 0; k < n; k++) {
      g.strokeStyle = `rgba(150,95,45,${0.035 + r() * 0.07})`;
      g.lineWidth = 0.5 + r() * 1.1;
      const x0 = i * bw + r() * bw;
      const ph = r() * 10;
      g.beginPath();
      g.moveTo(x0, 0);
      for (let y = 0; y <= H; y += 64) {
        g.lineTo(x0 + Math.sin(y * 0.004 + ph) * bw * 0.18, y);
      }
      g.stroke();
    }
    // 板のつなぎ目（ところどころ）
    if (opt.joints) {
      let y = r() * H * 0.3;
      while (y < H) {
        g.fillStyle = 'rgba(120,75,35,0.18)';
        g.fillRect(i * bw, y, bw, 1.2);
        y += H * (0.25 + r() * 0.35);
      }
    }
  }
  // 板のすき間
  for (let i = 0; i <= boards; i++) {
    g.fillStyle = 'rgba(105,62,28,0.32)';
    g.fillRect(Math.floor(i * bw), 0, 1, H);
  }
}

// レーン（ファウルライン〜ピット）
export function laneTexture(L, aniso) {
  const W = 512, H = 4096;
  const c = mk(W, H), g = c.getContext('2d');
  const r = rng(11);
  const zToY = (z) => (1 - (z - L.z0) / (L.z1 - L.z0)) * H;
  const xToX = (x) => (x / L.width + 0.5) * W;
  drawBoards(g, W, H, 39, r, [228, 186, 128], { joints: true });
  // 中ほどは少しだけ色の違うパイン材
  const yA = zToY(L.z0 + (L.z1 - L.z0) * 0.22);
  const yB = zToY(L.deckZ);
  const grad = g.createLinearGradient(0, yB, 0, yA);
  grad.addColorStop(0, 'rgba(225,170,95,0.10)');
  grad.addColorStop(0.5, 'rgba(225,170,95,0.14)');
  grad.addColorStop(1, 'rgba(225,170,95,0.0)');
  g.fillStyle = grad;
  g.fillRect(0, yB, W, yA - yB);
  // ピンデッキは明るめ
  g.fillStyle = 'rgba(255,240,215,0.16)';
  g.fillRect(0, 0, W, yB);
  g.fillStyle = 'rgba(110,70,30,0.22)';
  g.fillRect(0, yB, W, 2);

  // スパット（三角の矢印）
  const bw = W / 39;
  const arrowBoards = [5, 10, 15, 20, 25, 30, 35];
  for (const b of arrowBoards) {
    const k = Math.abs(b - 20) / 5; // 中央ほど奥
    const z = L.arrowZ + (3 - k) * 0.11;
    const y = zToY(z);
    const x = (b - 0.5) * bw;
    const len = (0.46 / (L.z1 - L.z0)) * H;
    g.fillStyle = '#5a2a1c';
    g.beginPath();
    g.moveTo(x, y - len);
    g.lineTo(x - bw * 0.95, y);
    g.lineTo(x + bw * 0.95, y);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath();
    g.moveTo(x, y - len * 0.8);
    g.lineTo(x - bw * 0.35, y - len * 0.15);
    g.lineTo(x + bw * 0.12, y - len * 0.15);
    g.closePath();
    g.fill();
  }
  // ガイドの点
  for (const b of [3, 5, 8, 11, 14, 26, 29, 32, 35, 37]) {
    const x = (b - 0.5) * bw;
    const y = zToY(L.dotZ);
    g.fillStyle = '#4a2a1e';
    g.beginPath();
    g.ellipse(x, y, bw * 0.32, (0.05 / (L.z1 - L.z0)) * H, 0, 0, Math.PI * 2);
    g.fill();
  }
  // ピンの位置の印
  for (const p of L.spots) {
    const x = xToX(p.x), y = zToY(p.z);
    g.fillStyle = 'rgba(70,40,25,0.55)';
    g.beginPath();
    g.ellipse(x, y, (0.05 / L.width) * W, (0.05 / (L.z1 - L.z0)) * H, 0, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c, aniso);
}

// アプローチ（ボールを投げる前の床）1レーン分
export function approachTexture(A, aniso) {
  const W = 1024, H = 1024;
  const c = mk(W, H), g = c.getContext('2d');
  const r = rng(23);
  const zToY = (z) => (1 - (z - A.z0) / (A.z1 - A.z0)) * H;
  const xToX = (x) => (x / A.width + 0.5) * W;
  drawBoards(g, W, H, 56, r, [232, 196, 146], { joints: true });
  // レーンの外は少し色を変える
  const lx0 = xToX(-A.laneHalf - A.gut), lx1 = xToX(A.laneHalf + A.gut);
  g.fillStyle = 'rgba(160,110,60,0.16)';
  g.fillRect(0, 0, lx0, H);
  g.fillRect(lx1, 0, W - lx1, H);
  // ファウルライン
  const fy = zToY(A.z1);
  g.fillStyle = '#2b2b33';
  g.fillRect(lx0, fy, lx1 - lx0, (0.07 / (A.z1 - A.z0)) * H);
  // 立ち位置の点
  for (const dz of A.dotZs) {
    const y = zToY(dz);
    for (const dx of [-0.9, -0.55, -0.2, 0.2, 0.55, 0.9]) {
      if (Math.abs(dx) < 0.1) continue;
      g.fillStyle = '#4b2c1e';
      g.beginPath();
      g.arc(xToX(dx), y, 5, 0, Math.PI * 2);
      g.fill();
    }
  }
  return tex(c, aniso);
}

// マスキングユニットの絵（空・にじ・くも・おか）
export function muralTexture(aniso) {
  const W = 3072, H = 352;
  const c = mk(W, H), g = c.getContext('2d');
  const r = rng(5);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#6cc2ff');
  sky.addColorStop(0.75, '#bfe7ff');
  sky.addColorStop(1, '#e8f7ff');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // 虹
  const cols = ['#ff7b7b', '#ffb36b', '#ffe56b', '#8ee07a', '#73c6ff', '#a08bff'];
  g.globalAlpha = 0.6;
  for (let i = 0; i < cols.length; i++) {
    g.strokeStyle = cols[i];
    g.lineWidth = 15;
    g.beginPath();
    g.arc(W / 2, H * 1.75, H * 1.42 - i * 15, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
  }
  g.globalAlpha = 1;
  // 雲
  function cloud(x, y, s) {
    g.fillStyle = 'rgba(255,255,255,0.96)';
    const parts = [[0, 0, 1], [0.9, 0.12, 0.8], [-0.9, 0.15, 0.75], [0.4, -0.45, 0.85], [-0.4, -0.35, 0.7], [1.6, 0.3, 0.5], [-1.6, 0.32, 0.5]];
    for (const [dx, dy, rr] of parts) {
      g.beginPath();
      g.arc(x + dx * s, y + dy * s, rr * s, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(200,225,245,0.5)';
    g.fillRect(x - 1.8 * s, y + 0.55 * s, 3.6 * s, 0.25 * s);
  }
  for (let i = 0; i < 14; i++) {
    cloud((i + 0.3 + r() * 0.4) * (W / 14), H * (0.42 + r() * 0.16), 20 + r() * 12);
  }
  // 丘
  function hill(color, base, amp, f, ph) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) {
      g.lineTo(x, H - base - Math.sin(x * f + ph) * amp - Math.sin(x * f * 2.3 + ph * 2) * amp * 0.35);
    }
    g.lineTo(W, H);
    g.closePath();
    g.fill();
  }
  hill('#a6e08f', 70, 16, 0.0042, 1.3);
  hill('#7fcf6c', 42, 13, 0.0061, 0.2);
  // 小さな花
  const flowerCols = ['#ffffff', '#ffd1e6', '#fff3a0', '#ffc0c0'];
  for (let i = 0; i < 160; i++) {
    const x = r() * W, y = H - 5 - r() * 30;
    g.fillStyle = flowerCols[(r() * 4) | 0];
    g.beginPath();
    g.arc(x, y, 2.4 + r() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c, aniso);
}

// ピット奥のカーテン（ひだ）
export function curtainTexture() {
  const W = 256, H = 64;
  const c = mk(W, H), g = c.getContext('2d');
  for (let x = 0; x < W; x++) {
    const s = 0.5 + 0.5 * Math.sin((x / W) * Math.PI * 2 * 6);
    const v = 22 + s * 22;
    g.fillStyle = `rgb(${v * 0.75 | 0},${v * 0.82 | 0},${v * 1.35 | 0})`;
    g.fillRect(x, 0, 1, H);
  }
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// ピン（縦方向 v=高さ）。本体色と首のストライプ
const pinCache = new Map();
export function pinTexture(body, stripe) {
  const key = body + '|' + stripe;
  if (pinCache.has(key)) return pinCache.get(key);
  const W = 8, H = 512;
  const c = mk(W, H), g = c.getContext('2d');
  g.fillStyle = body;
  g.fillRect(0, 0, W, H);
  const y = (h) => (1 - h) * H;
  // 底のプラスチック
  g.fillStyle = 'rgba(90,90,95,0.55)';
  g.fillRect(0, y(0.018), W, H);
  // ストライプ（首に2本）
  g.fillStyle = stripe;
  g.fillRect(0, y(0.665), W, y(0.628) - y(0.665));
  g.fillRect(0, y(0.725), W, y(0.69) - y(0.725));
  const t = tex(c);
  pinCache.set(key, t);
  return t;
}

// ボール（マーブル模様＋指穴）
export function ballTexture(colA, colB, colC, seed) {
  const W = 1024, H = 512;
  const c = mk(W, H), g = c.getContext('2d');
  const r = rng(seed);
  g.fillStyle = colA;
  g.fillRect(0, 0, W, H);
  // うねる模様
  const layers = [[colB, 0.55], [colC, 0.45], ['rgba(255,255,255,0.5)', 0.25]];
  for (const [col, a] of layers) {
    g.strokeStyle = col;
    g.globalAlpha = a;
    for (let k = 0; k < 26; k++) {
      g.lineWidth = 6 + r() * 30;
      const y0 = r() * H;
      const f1 = 1 + ((r() * 3) | 0), f2 = 2 + ((r() * 4) | 0);
      const p1 = r() * 6.28, p2 = r() * 6.28;
      const a1 = 30 + r() * 70, a2 = 10 + r() * 40;
      g.beginPath();
      for (let x = -20; x <= W + 20; x += 12) {
        const t = (x / W) * Math.PI * 2;
        const yy = y0 + Math.sin(t * f1 + p1) * a1 + Math.sin(t * f2 + p2) * a2;
        if (x < 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  // 指穴（赤道付近）
  const holes = [[0.25, 0.42, 26], [0.235, 0.58, 22], [0.268, 0.58, 22]];
  for (const [u, v, rad] of holes) {
    const x = u * W, y = v * H;
    const gr = g.createRadialGradient(x, y, rad * 0.2, x, y, rad);
    gr.addColorStop(0, '#0c0c10');
    gr.addColorStop(0.75, '#1d1d24');
    gr.addColorStop(1, 'rgba(255,255,255,0.35)');
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x, y, rad, rad * 1.0, 0, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c, 4);
}

// やわらかい丸い影
export function blobTexture() {
  const W = 128;
  const c = mk(W, W), g = c.getContext('2d');
  const gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0.5)');
  gr.addColorStop(0.5, 'rgba(0,0,0,0.25)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, W);
  return tex(c, 1, false);
}
