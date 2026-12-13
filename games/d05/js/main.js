// d05 となりの レーンまで たおれる ピン
// ボウリング場。ボールをドラッグして転がすと、ピンがたおれ、
// たおれたピンがとなりのレーンのピンを次々たおしていく。
import * as THREE from '../lib/three.module.min.js';
import { Sound } from './audio.js';
import * as TX from './textures.js';

const QS = new URLSearchParams(location.search);
const MANUAL = QS.has('manual');
const NO_MIRROR = QS.has('nomirror');

// ===== 寸法（ピンの高さ = 1） =====
const NL = 5, MID = 2, P = 3.4;
const CELL = P / 2;
const LANE_HALF = 1.25, GUT_W = 0.36, GUT_R = 0.18;
const FOUL_Z = 1.75, HEAD_Z = 6.6, FS = 0.9, SP = 0.8 * FS, ROWD = SP * Math.sqrt(3) / 2;
const DECK_Z = HEAD_Z - 0.5;
const PIT_Z = HEAD_Z + 3 * ROWD + 1.35;
const CURTAIN_Z = PIT_Z + 1.2;
const MASK_Z = HEAD_Z - 0.95, MASK_Y0 = 2.95, MASK_Y1 = 4.95, MASK_TILT = 0.3;
const BALL_R = 0.5;
const READY = new THREE.Vector3(0, BALL_R, 0.85);
const HOOD = { x: -4.15, z: 1.05 }; // 画面右下（画面の右 = ワールドの -x）
const GRAV = 17;
const COM = 0.38;
const LIE_TILT = 0.12, LIE_Y = 0.17, LIE_BASE_Y = LIE_Y + COM * Math.sin(LIE_TILT);
const GUT_Y = -0.05;
const STEP = 1 / 120;
const WALL_X = NL * P / 2 + 0.4;

const laneX = (i) => (i - MID) * P;
const laneOf = (x) => Math.max(0, Math.min(NL - 1, Math.round(x / P) + MID));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pan = (x) => clamp(-x / 9, -1, 1);
const toward0 = (v, d) => (v > d ? v - d : v < -d ? v + d : 0);
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const UP = new THREE.Vector3(0, 1, 0);

function regionAt(x, z) {
  if (z > PIT_Z) return 'pit';
  if (z < FOUL_Z) return 'floor';
  const ax = Math.abs(x - laneX(laneOf(x)));
  if (ax <= LANE_HALF + 0.06) return 'floor';
  if (ax <= LANE_HALF + GUT_W) return 'gutter';
  return 'floor';
}

function onLaneFloor(x, z) {
  if (z > PIT_Z - 0.1) return false;
  if (z < FOUL_Z) return true;
  const ax = Math.abs(x - laneX(laneOf(x)));
  return ax < LANE_HALF - 0.05 || ax > LANE_HALF + GUT_W + 0.1;
}

// ===== レンダラー =====
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const maxPR = Math.min(window.devicePixelRatio || 1, 2);
let pr = Math.min(maxPR, 1.6);
renderer.setPixelRatio(pr);
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf1ebe2);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);

const CAM = { y: 7.0, z: -3.0, pitch: 42, fov: 50, hfov: 26 };
if (QS.get('cam')) { const c = QS.get('cam').split(',').map(Number); CAM.y = c[0]; CAM.z = c[1]; CAM.pitch = c[2]; CAM.fov = c[3]; if (c[4]) CAM.hfov = c[4]; }
function layout() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 横の見える幅を一定に（iPad 11/12.9 どちらでも5レーン見える）
  const hHalf = Math.atan(Math.tan(THREE.MathUtils.degToRad(CAM.hfov)) * 1.43);
  const vFov = 2 * Math.atan(Math.tan(hHalf) / camera.aspect);
  camera.fov = clamp(THREE.MathUtils.radToDeg(vFov), CAM.fov, CAM.fov + 14);
  camera.position.set(0, CAM.y, CAM.z);
  const pitch = THREE.MathUtils.degToRad(CAM.pitch);
  camera.lookAt(0, CAM.y - Math.sin(pitch) * 10, CAM.z + Math.cos(pitch) * 10);
  camera.updateProjectionMatrix();
}
layout();
window.addEventListener('resize', layout);

// ===== 映り込み用の環境マップ（天井の照明） =====
function buildEnv() {
  const es = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(60, 14, 80), new THREE.MeshBasicMaterial({ color: 0x77716a, side: THREE.BackSide }));
  room.position.set(0, 5, 10);
  es.add(room);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 80), new THREE.MeshBasicMaterial({ color: 0x6a5038 }));
  fl.rotation.x = -Math.PI / 2;
  fl.position.set(0, -1.9, 10);
  es.add(fl);
  const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.5, 7.8) });
  for (let i = -3; i <= 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 46), lm);
    s.position.set(i * P, 11.8, 10);
    es.add(s);
  }
  for (let j = 0; j < 5; j++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(40, 0.1, 0.4), lm);
    s.position.set(0, 11.8, -8 + j * 9);
    es.add(s);
  }
  const far = new THREE.Mesh(new THREE.PlaneGeometry(60, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.6, 2.2) }));
  far.position.set(0, 4.5, 49);
  far.rotation.y = Math.PI;
  es.add(far);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(es, 0.02);
  pm.dispose();
  return rt.texture;
}
scene.environment = buildEnv();
if (QS.has('dbgshadow')) scene.environment = null;

// ===== 光 =====
const hemi = new THREE.HemisphereLight(0xfff7ec, 0xb08f6a, 0.8);
scene.add(hemi);
if (QS.has('dbgshadow')) hemi.intensity = 0.05;
const sun = new THREE.DirectionalLight(0xfff1de, 3.3);
sun.position.set(2.5, 11, -7);
sun.target.position.set(0, 0, 6);
scene.add(sun, sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
{
  const sc = sun.shadow.camera;
  sc.left = -11; sc.right = 11; sc.top = 9; sc.bottom = -9; sc.near = 2; sc.far = 40;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
}
const fill = new THREE.DirectionalLight(0xe9f1ff, 0.55);
fill.position.set(-2, 5, -6);
fill.target.position.set(0, 0, 8);
scene.add(fill, fill.target);

// ===== 形を作る道具 =====
function floorQuad(x0, x1, z0, z1, y, mat, uv = [0, 1, 0, 1]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([uv[0], uv[2], uv[1], uv[2], uv[1], uv[3], uv[0], uv[3]]), 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
// カメラの方（-z）を向いた縦の板。uは画面の左→右
function wallQuad(x0, x1, y0, y1, z, mat, uv = [0, 1, 0, 1], tilt = 0) {
  const g = new THREE.BufferGeometry();
  const z1 = z + (y1 - y0) * Math.tan(tilt);
  const ny = Math.sin(tilt), nz = -Math.cos(tilt);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z1, x0, y1, z1]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, ny, nz, 0, ny, nz, 0, ny, nz, 0, ny, nz]), 3));
  // 画面の右 = -x なので u を反転
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([uv[1], uv[2], uv[0], uv[2], uv[0], uv[3], uv[1], uv[3]]), 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const m = new THREE.Mesh(g, mat);
  scene.add(m);
  return m;
}

// ===== 床の映り込み（ピンとボールを上下反転で描く） =====
const mirrorRoot = new THREE.Group();
mirrorRoot.scale.set(1, -1, 1);
if (!NO_MIRROR) scene.add(mirrorRoot);
const FLOOR_OPACITY = NO_MIRROR ? 1 : 0.84;
if (!NO_MIRROR) {
  const under = new THREE.MeshBasicMaterial({ color: 0x6f5034 });
  const u = new THREE.Mesh(new THREE.PlaneGeometry(NL * P + 8, 26), under);
  u.rotation.x = -Math.PI / 2;
  u.position.set(0, -1.35, 4);
  scene.add(u);
}

// ===== レーン =====
const TRI10 = [];
for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) TRI10.push([(k - r / 2) * 0.8, r * 0.8 * Math.sqrt(3) / 2]);

const laneTex = TX.laneTexture({
  width: LANE_HALF * 2, z0: FOUL_Z, z1: PIT_Z, deckZ: DECK_Z,
  arrowZ: FOUL_Z + 1.7, dotZ: FOUL_Z + 0.55,
  spots: TRI10.map(([x, z]) => ({ x: -x * FS, z: HEAD_Z + z * FS })),
}, aniso);
const laneMat = new THREE.MeshStandardMaterial({
  map: laneTex, roughness: 0.16, metalness: 0, envMapIntensity: 0.55,
  transparent: !NO_MIRROR, opacity: FLOOR_OPACITY,
});
const apTex = TX.approachTexture({ width: P, z0: -8, z1: FOUL_Z, laneHalf: LANE_HALF, gut: GUT_W, dotZs: [FOUL_Z - 0.75, FOUL_Z - 2.9] }, aniso);
const apMat = new THREE.MeshStandardMaterial({
  map: apTex, roughness: 0.3, metalness: 0, envMapIntensity: 0.45,
  transparent: !NO_MIRROR, opacity: FLOOR_OPACITY,
});
const gutGeo = new THREE.CylinderGeometry(GUT_R, GUT_R, PIT_Z - FOUL_Z + 0.25, 16, 1, true, -Math.PI / 2, Math.PI);
gutGeo.rotateX(Math.PI / 2);
const gutMat = new THREE.MeshStandardMaterial({ color: 0x4c535f, roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide, envMapIntensity: 0.8 });
const capW = CELL - LANE_HALF - GUT_W;
const capGeo = new THREE.BoxGeometry(capW * 2, 0.06, PIT_Z - FOUL_Z);
const capMat = new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: 0.38, metalness: 0.05 });

for (let i = 0; i < NL; i++) {
  const x = laneX(i);
  floorQuad(x - LANE_HALF, x + LANE_HALF, FOUL_Z, PIT_Z, 0, laneMat);
  floorQuad(x - CELL, x + CELL, -8, FOUL_Z, 0, apMat);
  for (const s of [-1, 1]) {
    const g = new THREE.Mesh(gutGeo, gutMat);
    g.position.set(x + s * (LANE_HALF + GUT_R), 0, (FOUL_Z + PIT_Z) / 2 + 0.12);
    g.receiveShadow = true;
    scene.add(g);
  }
}
for (let i = 0; i <= NL; i++) {
  const c = new THREE.Mesh(capGeo, capMat);
  c.position.set(laneX(0) - CELL + i * P, 0.0, (FOUL_Z + PIT_Z) / 2);
  c.receiveShadow = true;
  scene.add(c);
}
// 両はしの床
{
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xcdb08a, roughness: 0.5 });
  floorQuad(-WALL_X - 6, -NL * P / 2, -8, CURTAIN_Z, 0.0, sideMat);
  floorQuad(NL * P / 2, WALL_X + 6, -8, CURTAIN_Z, 0.0, sideMat);
  // 両はしの低いかべ
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe3d0, roughness: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x7fb8e6, roughness: 0.5 });
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.5, CURTAIN_Z + 9), wallMat);
    w.position.set(sx * (WALL_X + 0.12), 0.75, (CURTAIN_Z - 9) / 2 + 0.5);
    w.receiveShadow = true;
    scene.add(w);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, CURTAIN_Z + 9), trimMat);
    t.position.set(sx * (WALL_X + 0.12), 1.5, (CURTAIN_Z - 9) / 2 + 0.5);
    scene.add(t);
  }
}

// ピット（奥のくぼみ）とカーテン
{
  const pitMat = new THREE.MeshStandardMaterial({ color: 0x1a1c24, roughness: 0.9 });
  floorQuad(-WALL_X - 6, WALL_X + 6, PIT_Z, CURTAIN_Z + 0.6, -1.6, pitMat);
  // デッキの奥のふち（少し明るい金属）
  const edge = new THREE.Mesh(new THREE.BoxGeometry(NL * P, 0.05, 0.06), new THREE.MeshStandardMaterial({ color: 0x8b8f98, metalness: 0.6, roughness: 0.35 }));
  edge.position.set(0, -0.01, PIT_Z + 0.03);
  scene.add(edge);
}
const curtainW = NL * P + 6, curtainH = 5.0;
const curtainGeo = new THREE.PlaneGeometry(curtainW, curtainH, 168, 10);
const curtainBase = Float32Array.from(curtainGeo.attributes.position.array);
{
  const ct = TX.curtainTexture();
  ct.repeat.set(curtainW / 2.2, 1);
  const cm = new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95, color: 0xffffff });
  const c = new THREE.Mesh(curtainGeo, cm);
  c.rotation.y = Math.PI;
  c.position.set(0, -1.6 + curtainH / 2, CURTAIN_Z);
  scene.add(c);
}
const ripples = [];
function curtainHit(x, y, amp) {
  if (ripples.length > 12) ripples.shift();
  ripples.push({ x, y, t0: now, amp });
}
function updateCurtain() {
  if (!ripples.length) return;
  const pos = curtainGeo.attributes.position;
  const arr = pos.array;
  const cy = -1.6 + curtainH / 2;
  for (let i = 0; i < pos.count; i++) {
    // ローカル x は回転で反転
    const lx = curtainBase[i * 3], ly = curtainBase[i * 3 + 1];
    const wx = -lx, wy = ly + cy;
    let dz = 0;
    for (const r of ripples) {
      const age = now - r.t0;
      const dx = wx - r.x, dy = (wy - r.y) * 0.6;
      const d2 = dx * dx + dy * dy;
      if (d2 > 9) continue;
      const d = Math.sqrt(d2);
      dz += r.amp * Math.exp(-age * 1.8) * Math.exp(-d2 * 0.5) * Math.sin(age * 11 - d * 4.5);
    }
    arr[i * 3 + 2] = dz;
  }
  pos.needsUpdate = true;
  curtainGeo.computeVertexNormals();
  while (ripples.length && now - ripples[0].t0 > 2.6) ripples.shift();
  if (!ripples.length) {
    for (let i = 0; i < pos.count; i++) arr[i * 3 + 2] = 0;
    pos.needsUpdate = true;
    curtainGeo.computeVertexNormals();
  }
}

// マスキングユニット（ピンの上の絵の板）
const muralTex = TX.muralTexture(aniso);
const panelMats = [];
for (let i = 0; i < NL; i++) {
  const x = laneX(i);
  const u0 = 1 - (i + 1) / NL, u1 = 1 - i / NL; // 画面の左から右へ絵がつながる
  const m = new THREE.MeshStandardMaterial({
    map: muralTex, emissiveMap: muralTex, emissive: 0xffffff, emissiveIntensity: 0.5,
    roughness: 0.85, metalness: 0,
  });
  panelMats.push(m);
  wallQuad(x - CELL, x + CELL, MASK_Y0, MASK_Y1, MASK_Z, m, [u0, u1, 0, 1], MASK_TILT);
}
{
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b4150, roughness: 0.5, metalness: 0.3 });
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(NL * P + 0.2, 0.16, 0.3), frameMat);
  bottom.position.set(0, MASK_Y0 - 0.05, MASK_Z);
  scene.add(bottom);
  // ピンを照らすライトの光る帯
  const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(NL * P, 0.04, 0.16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.05, 1.8) }));
  lightStrip.position.set(0, MASK_Y0 - 0.14, MASK_Z + 0.02);
  scene.add(lightStrip);
  // マスキングの上の天井
  const ceil = new THREE.MeshStandardMaterial({ color: 0xf4efe8, roughness: 0.9 });
  wallQuad(-WALL_X - 6, WALL_X + 6, MASK_Y1, MASK_Y1 + 6, MASK_Z + 0.05, ceil);
}

// ボールリターン（ボールが出てくるところ）
const hoodGroup = new THREE.Group();
const hoodDir = new THREE.Vector2(READY.x - HOOD.x, READY.z - HOOD.z).normalize();
{
  const outerMat = new THREE.MeshStandardMaterial({ color: 0x5f7fc4, roughness: 0.22, metalness: 0.15, envMapIntensity: 1.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.95, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.72, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), outerMat);
  dome.scale.set(1.0, 1.05, 1.3);
  dome.castShadow = true;
  hoodGroup.add(dome);
  // 前の出口（アーチ）
  const archLen = 0.5, aR = 0.55, aIn = 0.47;
  const ag = new THREE.CylinderGeometry(aR, aR, archLen, 28, 1, true, Math.PI / 2, Math.PI);
  ag.rotateX(Math.PI / 2);
  const arch = new THREE.Mesh(ag, outerMat);
  arch.position.z = -0.78;
  arch.castShadow = true;
  hoodGroup.add(arch);
  const ig = new THREE.CylinderGeometry(aIn, aIn, archLen + 0.6, 24, 1, true, Math.PI / 2, Math.PI);
  ig.rotateX(Math.PI / 2);
  const inner = new THREE.Mesh(ig, darkMat);
  inner.position.z = -0.55;
  hoodGroup.add(inner);
  const rim = new THREE.Mesh(new THREE.RingGeometry(aIn, aR, 28, 1, 0, Math.PI), outerMat);
  rim.rotation.y = Math.PI;
  rim.position.z = -0.78 - archLen / 2;
  hoodGroup.add(rim);
  const backDisc = new THREE.Mesh(new THREE.CircleGeometry(aIn, 24, 0, Math.PI), darkMat);
  backDisc.position.z = -0.3;
  hoodGroup.add(backDisc);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.86, 0.08, 32), new THREE.MeshStandardMaterial({ color: 0x3f5288, roughness: 0.35 }));
  base.scale.z = 1.3;
  base.position.y = 0.04;
  base.receiveShadow = true;
  hoodGroup.add(base);
  hoodGroup.position.set(HOOD.x, 0, HOOD.z);
  hoodGroup.scale.setScalar(0.86);
  hoodGroup.rotation.y = Math.atan2(-hoodDir.x, -hoodDir.y); // ローカル -z が待つ場所を向く
  scene.add(hoodGroup);
}
const hoodIn = new THREE.Vector3(HOOD.x + hoodDir.x * 0.3, BALL_R, HOOD.z + hoodDir.y * 0.3);
const hoodOut = new THREE.Vector3(HOOD.x + hoodDir.x * 1.3, BALL_R, HOOD.z + hoodDir.y * 1.3);

// ===== ピンの形 =====
function makePinGeometry() {
  // 実物のピンの輪郭（インチ：高さ, 半径）
  const T = [[0, 1.016], [0.3, 1.22], [0.75, 1.414], [1.5, 1.72], [2.25, 1.953], [3.375, 2.255], [4.5, 2.383],
    [5.875, 2.282], [7.25, 1.852], [8.625, 1.236], [9.375, 0.983], [10.0, 0.899], [10.875, 0.935],
    [11.75, 1.099], [12.625, 1.255], [13.5, 1.274], [14.1, 1.13], [14.55, 0.88], [14.85, 0.52], [15, 0]];
  const curve = new THREE.SplineCurve(T.map(([h, r]) => new THREE.Vector2(r / 15, h / 15)));
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(1.0 / 15, 0)];
  const N = 70;
  for (let i = 1; i <= N; i++) {
    const p = curve.getPoint(i / N);
    pts.push(new THREE.Vector2(Math.max(0, p.x), p.y));
  }
  pts[pts.length - 1].x = 0;
  const geo = new THREE.LatheGeometry(pts, 26);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i));
  return geo;
}
const pinGeo = makePinGeometry();

const THEMES = [
  { body: '#fbfaf6', stripe: '#d42a2f' },
  { body: '#ffb3cf', stripe: '#ffffff' },
  { body: '#9fd4ff', stripe: '#ffffff' },
  { body: '#fff27a', stripe: '#ff8a1f' },
  { body: '#b4f0c6', stripe: '#2f9e5b' },
  { body: '#d5c0ff', stripe: '#7b4fd6' },
  { body: '#ffc49a', stripe: '#ffffff' },
  { body: '#f3cf6a', stripe: '#fff6d8', metal: true },
  { rainbow: ['#ff9aa8', '#ffc46b', '#fff07a', '#9de58a', '#8fd0ff', '#c6a6ff'], stripe: '#ffffff' },
  { body: '#ffffff', stripe: '#2d6fe0' },
  { body: '#ff8fb1', stripe: '#ffe14d' },
];
const matCache = new Map();
function pinMats(theme, k) {
  const th = THEMES[theme];
  const body = th.rainbow ? th.rainbow[k % th.rainbow.length] : th.body;
  const key = body + th.stripe + (th.metal ? 'm' : '');
  if (!matCache.has(key)) {
    const map = TX.pinTexture(body, th.stripe);
    const m = new THREE.MeshStandardMaterial({
      map, roughness: th.metal ? 0.28 : 0.2, metalness: th.metal ? 0.55 : 0.0, envMapIntensity: 0.6,
    });
    const mm = new THREE.MeshBasicMaterial({ map, color: 0xa89f96 });
    matCache.set(key, [m, mm]);
  }
  return matCache.get(key);
}

// ===== 並べ方 =====
const FORMS = [
  () => TRI10.map((p) => p.slice()),
  () => { // ダイヤ（9ピン）
    const out = [];
    [1, 2, 3, 2, 1].forEach((n, r) => { for (let k = 0; k < n; k++) out.push([(k - (n - 1) / 2) * 0.78, r * 0.52]); });
    return out;
  },
  () => [[0, 0], [-0.55, 0.62], [0.55, 0.62], [-1.1, 1.24], [1.1, 1.24]], // V
  () => { const o = []; for (let r = 0; r < 3; r++) for (let k = 0; k <= r; k++) o.push([(k - r / 2) * 0.8, 0.45 + r * 0.693]); return o; },
  () => [[0, 0], [-0.42, 0.42], [0.42, 0.42], [-0.85, 0.85], [0.85, 0.85], [-0.95, 1.45], [0.95, 1.45], [-0.45, 1.78], [0.45, 1.78], [0, 1.35]], // ハート
  () => { const o = []; for (let k = 0; k < 6; k++) o.push([(k - 2.5) * 0.44, 1.0]); return o; },
  () => { const o = []; for (let k = 0; k < 4; k++) { o.push([(k - 1.5) * 0.7, 0.5]); o.push([(k - 1.5) * 0.7, 1.4]); } return o; },
  () => TRI10.map(([x, z]) => [x, 2.078 - z]),
  () => { const o = []; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; o.push([Math.cos(a) * 0.82, 1.05 + Math.sin(a) * 0.82]); } return o; },
  () => [[0, 0], [-0.42, 0.45], [0.42, 0.45], [-0.82, 0.92], [0.82, 0.92], [-1.06, 1.45], [1.06, 1.45]],
  () => [[0, 0.2], [-0.5, 0.75], [0.5, 0.75], [0, 1.3], [-1.0, 1.3], [1.0, 1.3], [-0.5, 1.85], [0.5, 1.85]],
];

// ===== ピン =====
const S = { OFF: 0, STAND: 1, TIP: 2, FLY: 3, LIE: 4, RISE: 5, GUT: 6, PIT: 7, TABLE: 8 };
const U = new THREE.Vector3();
function axisOf(a, psi, out) {
  const s = Math.sin(a);
  return out.set(s * Math.cos(psi), Math.cos(a), s * Math.sin(psi));
}
const isBaseState = (st) => st === S.STAND || st === S.TIP || st === S.RISE || st === S.TABLE;

let now = 0;

class Pin {
  constructor() {
    this.mesh = new THREE.Mesh(pinGeo);
    this.mesh.castShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.mm = new THREE.Mesh(pinGeo);
    this.mm.visible = false;
    mirrorRoot.add(this.mm);
    this.state = S.OFF;
    this.p = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.u = new THREE.Vector3(0, 1, 0);
    this.a = 0; this.av = 0; this.psi = 0; this.psiv = 0;
    this.bx = 0; this.by = 0; this.bz = 0; this.bvx = 0; this.bvz = 0;
    this.wob = 0; this.wobv = 0;
    this.rest = 0; this.riseDelay = 4; this.t = 0; this.bounces = 0;
    this.wave = null; this.lane = 0; this.carry = null;
  }
  look(theme, k) {
    const [m, mm] = pinMats(theme, k);
    this.mesh.material = m;
    this.mm.material = mm;
  }
  stand(x, z, y = 0) {
    this.state = S.STAND;
    this.bx = x; this.bz = z; this.by = y;
    this.a = 0; this.av = 0; this.wob = 0; this.wobv = 0;
    this.psi = rand(0, Math.PI * 2);
    this.wave = null; this.carry = null; this.rest = 0;
    this.lane = laneOf(x);
    this.mesh.visible = true;
  }
  comFromBase() {
    axisOf(this.a, this.psi, this.u);
    this.p.set(this.bx + this.u.x * COM, this.by + this.u.y * COM, this.bz + this.u.z * COM);
  }
  sync() {
    if (this.state === S.OFF) return;
    axisOf(this.a, this.psi, this.u);
    const u = this.u;
    if (isBaseState(this.state)) {
      this.p.set(this.bx + u.x * COM, this.by + u.y * COM, this.bz + u.z * COM);
      this.mesh.position.set(this.bx, this.by, this.bz);
    } else {
      this.mesh.position.set(this.p.x - u.x * COM, this.p.y - u.y * COM, this.p.z - u.z * COM);
    }
    this.mesh.quaternion.setFromUnitVectors(UP, u);
    let showM = this.state !== S.GUT && this.state !== S.PIT && this.state !== S.TABLE && this.p.z < PIT_Z && this.p.y > -0.2;
    if (showM && this.state !== S.STAND) {
      // 映り込みが溝やピット側にはみ出して見えないよう、両端がレーンの内側にある時だけ映す
      const mp = this.mesh.position;
      if (!onLaneFloor(mp.x, mp.z) || !onLaneFloor(mp.x + u.x, mp.z + u.z)) showM = false;
    }
    this.mm.visible = showM;
    if (showM) {
      this.mm.position.copy(this.mesh.position);
      this.mm.quaternion.copy(this.mesh.quaternion);
    }
  }
  off() {
    this.state = S.OFF;
    this.mesh.visible = false;
    this.mm.visible = false;
    this.carry = null;
    this.wave = null;
  }
}

const pins = [];
for (let i = 0; i < 130; i++) pins.push(new Pin());
function freePin() {
  for (const p of pins) if (p.state === S.OFF) return p;
  return null;
}

// ===== レーン（ピンセッター・パネル） =====
const barGeo = new THREE.BoxGeometry(CELL * 2 - 0.16, 0.44, 0.1);
const barMat = new THREE.MeshStandardMaterial({ color: 0xa4acb6, metalness: 0.7, roughness: 0.3, envMapIntensity: 1.0 });
const tableMat = new THREE.MeshStandardMaterial({ color: 0x8a919c, metalness: 0.65, roughness: 0.32, envMapIntensity: 1.0 });
function makeTable() {
  // ピンをつかむ金属のわく（中が見える）
  const g = new THREE.Group();
  const W = 2.5, D = 2.3, T = 0.09;
  const parts = [
    [W, T, T, 0, 0, -D / 2], [W, T, T, 0, 0, D / 2], [T, T, D, -W / 2, 0, 0], [T, T, D, W / 2, 0, 0],
    [W, T * 0.7, T * 0.7, 0, 0, -D / 6], [W, T * 0.7, T * 0.7, 0, 0, D / 6],
    [T * 0.7, T * 0.7, D, 0, 0, 0],
  ];
  for (const [w, h, d, x, y, z] of parts) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tableMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  }
  // つり下げの棒
  for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 8), tableMat);
    r.position.set(sx * W * 0.35, 1.55, 0);
    g.add(r);
  }
  return g;
}
const BAR_UP = 5.2, TABLE_UP = 5.2, BAR_Z0 = HEAD_Z - 0.36, TABLE_Z = HEAD_Z + 1.2;

class Lane {
  constructor(i) {
    this.i = i;
    this.x = laneX(i);
    this.fresh = true;
    this.lastDisturb = -99;
    this.lastRise = -99;
    this.setAt = 0;
    this.form = 0;
    this.theme = 0;
    this.glow = 0;
    this.refresh = null;
    this.staleAfter = rand(55, 85);
    this.bar = new THREE.Mesh(barGeo, barMat);
    this.bar.castShadow = true;
    this.barY = BAR_UP; this.barZ = BAR_Z0;
    this.bar.position.set(this.x, this.barY + 0.22, this.barZ);
    scene.add(this.bar);
    this.table = makeTable();
    this.tableY = TABLE_UP;
    this.table.position.set(this.x, this.tableY + 1.06, TABLE_Z);
    scene.add(this.table);
    this.newPins = [];
  }
}
const lanes = [];
for (let i = 0; i < NL; i++) lanes.push(new Lane(i));

function setPins(lane, form, theme, onTable) {
  lane.form = form;
  lane.theme = theme;
  const pts = FORMS[form]();
  lane.newPins = [];
  pts.forEach(([dx, dz], k) => {
    const q = freePin();
    if (!q) return;
    // 画面の右 = -x なので左右を反転して置く
    q.stand(lane.x - dx * FS, HEAD_Z + dz * FS, onTable ? lane.tableY : 0);
    q.look(theme, k);
    if (onTable) q.state = S.TABLE;
    lane.newPins.push(q);
    q.sync();
  });
}

function pickTheme(lane) {
  const used = new Set([lane.theme]);
  if (lanes[lane.i - 1]) used.add(lanes[lane.i - 1].theme);
  if (lanes[lane.i + 1]) used.add(lanes[lane.i + 1].theme);
  let t;
  let guard = 0;
  do { t = (Math.random() * THEMES.length) | 0; } while (used.has(t) && guard++ < 30);
  return t;
}
function pickForm(lane) {
  let f;
  let guard = 0;
  do { f = (Math.random() * FORMS.length) | 0; } while (f === lane.form && guard++ < 30);
  return f;
}

// はじめの並び（全部きちんとした三角）
const START_THEMES = [4, 1, 0, 3, 2];
lanes.forEach((L, i) => setPins(L, 0, START_THEMES[i], false));

// ===== ボール =====
const ballGeo = new THREE.SphereGeometry(BALL_R, 48, 32);
function ballMaterial(tex) {
  return new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.18, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.2 });
}
const qTmp = new THREE.Quaternion();
const vTmp = new THREE.Vector3();

class Ball {
  constructor(tex, player) {
    this.mat = ballMaterial(tex);
    this.mesh = new THREE.Mesh(ballGeo, this.mat);
    this.mesh.castShadow = true;
    scene.add(this.mesh);
    this.mm = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ map: tex, color: 0x9a9490 }));
    mirrorRoot.add(this.mm);
    this.p = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.player = player;
    this.state = player ? 'ready' : 'off';
    this.lane = MID;
    this.targetX = 0;
    this.wave = null;
    this.hitOnce = false;
    this.goneAt = 0;
    this.t = 0;
    this.hx = 0; this.hz = 0;
    if (player) this.p.copy(READY);
    this.mesh.quaternion.setFromEuler(new THREE.Euler(0.4, 1.2, 0.2));
    this.mesh.visible = player;
    this.mm.visible = player;
  }
  spin(dx, dz) {
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) return;
    vTmp.set(dz / d, 0, -dx / d);
    qTmp.setFromAxisAngle(vTmp, d / BALL_R);
    this.mesh.quaternion.premultiply(qTmp);
  }
  sync() {
    this.mesh.position.copy(this.p);
    const show = this.mesh.visible && this.p.y > 0.2 && this.p.z < PIT_Z;
    this.mm.visible = show;
    if (show) {
      this.mm.position.copy(this.p);
      this.mm.quaternion.copy(this.mesh.quaternion);
    }
  }
}
const playerBall = new Ball(TX.ballTexture('#ff7fb5', '#ffc1dc', '#b46cff', 3), true);
const otherBalls = [
  new Ball(TX.ballTexture('#3a7bff', '#8fd6ff', '#1d3fa8', 8), false),
  new Ball(TX.ballTexture('#ffb02e', '#ffe28a', '#ff6a3d', 13), false),
  new Ball(TX.ballTexture('#35c48a', '#b6f5d3', '#1d7f8a', 21), false),
];
const balls = [playerBall, ...otherBalls];

// ===== 連鎖 =====
let waveCount = 0;
let lastWaveAct = -99;
let firstBig = false;
const timers = [];
function later(dt, fn) { timers.push({ t: now + dt, fn }); }

function newWave(lane) {
  waveCount++;
  let E;
  if (waveCount === 1) E = 6; // さいしょは必ず全部のレーンへ
  else if (waveCount === 2) E = 3;
  else { const r = Math.random(); E = r < 0.28 ? 1 : r < 0.62 ? 2 : r < 0.88 ? 3 : 6; }
  return { E0: E, origin: lane, laneE: new Map(), order: [] };
}

function activateLane(L, wave, E, dir) {
  if (wave.laneE.has(L)) return;
  wave.laneE.set(L, E);
  wave.order.push(L);
  lastWaveAct = now;
  lanes[L].glow = 1;
  Sound.chime(wave.order.length - 1, pan(laneX(L)));
  if (wave.order.length >= 3) firstBig = true;
  if (E >= 1) {
    const dirs = dir === 0 ? [-1, 1] : [dir];
    for (const d of dirs) {
      const L2 = L + d;
      if (L2 < 0 || L2 >= NL) continue;
      later(rand(0.28, 0.4), () => launchCarrier(L, d, wave, E - 1, 0));
      if (E >= 2 && dir !== 0) later(rand(0.46, 0.56), () => launchCarrier(L, d, wave, E - 1, 1));
    }
  }
}

function pinX(q) { return isBaseState(q.state) ? q.bx : q.p.x; }
function pinZ(q) { return isBaseState(q.state) ? q.bz : q.p.z; }

// となりのレーンへピンを飛ばす
function launchCarrier(L, d, wave, E2, nth) {
  const L2 = L + d;
  if (lanes[L2].refresh) return;
  if (nth === 0 && wave.laneE.has(L2)) return;
  const edgeX = laneX(L) + d * CELL;
  let T = null, best = 1e9;
  for (const q of pins) {
    if (q.state !== S.STAND || laneOf(q.bx) !== L2) continue;
    if (q.bz < DECK_Z - 0.8 || q.bz > PIT_Z - 0.1) continue;
    // 2本目は少し奥（真ん中寄り）をねらう
    const want = nth ? HEAD_Z + 1.3 : HEAD_Z + 0.6;
    const sc = Math.abs(q.bx - edgeX) * (nth ? 0.4 : 1) + 0.5 * Math.abs(q.bz - want);
    if (sc < best) { best = sc; T = q; }
  }
  if (!T) return;
  let C = null, cb = -1e9;
  for (const q of pins) {
    if (q.carry) continue;
    if (!(q.state === S.STAND || q.state === S.TIP || q.state === S.FLY || q.state === S.LIE)) continue;
    const x = pinX(q), z = pinZ(q);
    if (laneOf(x) !== L || Math.abs(x - laneX(L)) > LANE_HALF + 0.05) continue;
    if (z > PIT_Z - 0.25 || z < DECK_Z - 1.2) continue;
    if (q.state === S.FLY && (q.p.y > 1.4 || q.v.z > 7)) continue;
    const sc = d * (x - laneX(L)) - 0.25 * Math.abs(z - T.bz) + (q.state === S.STAND ? 0 : 0.55);
    if (sc > cb) { cb = sc; C = q; }
  }
  if (!C) return;
  if (isBaseState(C.state)) C.comFromBase();
  const x0 = C.p.x, z0 = C.p.z;
  const y0 = Math.max(C.p.y, 0.3);
  const tx = T.bx - d * 0.3, ty = 0.42, tz = T.bz + rand(-0.12, 0.12);
  const dist = Math.hypot(tx - x0, tz - z0);
  const tau = clamp(dist / 6.5, 0.4, 0.64);
  C.state = S.FLY;
  C.p.y = y0;
  C.v.set((tx - x0) / tau, (ty - y0 + 0.5 * GRAV * tau * tau) / tau, (tz - z0) / tau);
  C.av = rand(9, 12.5) * (Math.random() < 0.5 ? 1 : -1);
  C.psiv = rand(-1, 1);
  C.bounces = 0;
  C.wave = wave;
  C.lane = L;
  C.carry = { L2, E: E2, d, T, tEnd: now + tau + 0.06 };
  lanes[L].fresh = false;
  lanes[L].lastDisturb = now;
  Sound.clack(0.8, pan(x0), 1.1);
}

function deliverCarry(q) {
  const c = q.carry;
  q.carry = null;
  if (c.T.state === S.STAND) {
    const sp = Math.max(4.2, Math.hypot(q.v.x, q.v.z) * 0.8);
    const dx = c.T.bx - q.p.x, dz = c.T.bz - q.p.z;
    const dd = Math.hypot(dx, dz) || 1;
    knock(c.T, (dx / dd) * sp, (dz / dd) * sp, { wave: q.wave, hopE: c.E, dir: c.d });
    q.v.x *= 0.5; q.v.z *= 0.5;
  } else if (q.wave && !q.wave.laneE.has(c.L2)) {
    activateLane(c.L2, q.wave, c.E, c.d);
  }
}

// 倒れる向きを、近くの立っているピンへ少し寄せる（気持ちよく倒れるように）
function assistTarget(s, dx, dz) {
  let best = null, bd = 1e9;
  for (const o of pins) {
    if (o.state !== S.STAND || o === s) continue;
    const ox = o.bx - s.bx, oz = o.bz - s.bz;
    const d = Math.hypot(ox, oz);
    if (d > 1.9 || d < 0.01) continue;
    const cos = (ox * dx + oz * dz) / d;
    if (cos < 0.25) continue;
    const sc = d * (1.7 - cos);
    if (sc < bd) { bd = sc; best = o; }
  }
  return best;
}

function knock(s, vx, vz, src) {
  if (!isBaseState(s.state) || s.state === S.TABLE) return;
  let sp = Math.hypot(vx, vz);
  if (sp < 1e-4) { vx = 0; vz = 1; sp = 1; }
  let dx = vx / sp, dz = vz / sp;
  if (src.assist !== false && Math.random() < (src.wave ? 0.95 : 0.6)) {
    const t = assistTarget(s, dx, dz);
    if (t) {
      const tx = t.bx - s.bx, tz = t.bz - s.bz, d = Math.hypot(tx, tz);
      dx = dx * 0.35 + (tx / d) * 0.65;
      dz = dz * 0.35 + (tz / d) * 0.65;
      const n = Math.hypot(dx, dz);
      dx /= n; dz /= n;
    }
  }
  // うしろ（手前）へは飛ばない
  if (dz < -0.35) { dz = -0.35; const n = Math.hypot(dx, dz); dx /= n; dz /= n; }
  const L = laneOf(s.bx);
  s.lane = L;
  lanes[L].fresh = false;
  lanes[L].lastDisturb = now;
  if (src.wave) {
    s.wave = src.wave;
    if (!src.wave.laneE.has(L)) activateLane(L, src.wave, Math.max(0, src.hopE || 0), src.dir || 0);
  } else s.wave = null;
  if (s.state === S.STAND && Math.abs(s.wob) > 0.001) {
    // ゆれていた分の向きをそろえる
    if (s.wob < 0) { s.psi += Math.PI; }
    s.a = Math.abs(s.wob);
  }
  if (s.state === S.RISE) s.by = 0;
  sp = Math.min(sp, 8);
  if (sp < 3.2 && s.state !== S.RISE) {
    s.state = S.TIP;
    s.psi = Math.atan2(dz, dx);
    s.a = Math.max(0.07, s.a);
    s.av = 0.9 + sp * 0.75;
    s.bvx = dx * sp * 0.12;
    s.bvz = dz * sp * 0.12;
  } else {
    s.comFromBase();
    s.state = S.FLY;
    s.bounces = 0;
    s.v.set(dx * sp, Math.min(3.6, sp * rand(0.1, 0.28)), dz * sp);
    // 回転の向き（縦にくるくる）
    const fwd = Math.atan2(dz, dx) + rand(-0.3, 0.3);
    if (s.a < 0.2) { s.psi = fwd; }
    s.av = sp * rand(0.8, 1.45) * (Math.random() < 0.8 ? 1 : -1);
    s.psiv = rand(-2.2, 2.2);
  }
  s.wob = 0; s.wobv = 0;
}

function toLie(q, x, z, yaw, vx, vz) {
  q.state = S.LIE;
  q.p.set(x, LIE_Y, z);
  q.a = Math.PI / 2 + LIE_TILT;
  q.psi = yaw;
  q.v.set(vx, 0, vz);
  q.rest = 0;
  q.riseDelay = rand(3.4, 5.6);
  q.carry = null;
  const reg = regionAt(x, z);
  if (reg === 'gutter') toGut(q);
  else if (reg === 'pit') toPit(q);
}
function toGut(q) {
  axisOf(q.a, q.psi, U);
  let yaw = Math.atan2(U.z, U.x);
  if (U.x * U.x + U.z * U.z < 0.02) yaw = q.psi;
  q.state = S.GUT;
  q.a = Math.PI / 2;
  q.psi = yaw;
  q.v.z = Math.max(q.v.z, 1.4);
  q.carry = null;
  Sound.thud(0.35, pan(q.p.x));
}
function toPit(q) {
  q.state = S.PIT;
  q.v.y = Math.min(q.v.y, 0);
  q.v.z = Math.max(q.v.z, 0.9);
  if (Math.abs(q.av) < 1) q.av = rand(2, 4) * (Math.random() < 0.5 ? 1 : -1);
  q.carry = null;
}
function toFlyFromBase(q) {
  q.comFromBase();
  axisOf(q.a, q.psi, U);
  const s = q.av * COM;
  q.v.set(q.bvx + Math.cos(q.a) * Math.cos(q.psi) * s, -Math.sin(q.a) * s, q.bvz + Math.cos(q.a) * Math.sin(q.psi) * s);
  q.state = S.FLY;
  q.bounces = 0;
  q.psiv = 0;
}

// ===== ピンの動き =====
function stepPin(q, dt) {
  switch (q.state) {
    case S.STAND: {
      if (q.wob !== 0 || q.wobv !== 0) {
        q.wobv += (-55 * q.wob - 3.4 * q.wobv) * dt;
        q.wob += q.wobv * dt;
        if (Math.abs(q.wob) < 0.0005 && Math.abs(q.wobv) < 0.004) { q.wob = 0; q.wobv = 0; }
        q.a = q.wob;
        if (Math.abs(q.wob) > 0.55) {
          q.state = S.TIP;
          if (q.wob < 0) q.psi += Math.PI;
          q.a = Math.abs(q.wob);
          q.av = 0.8;
          q.bvx = 0; q.bvz = 0;
          q.wob = 0; q.wobv = 0;
        }
      }
      break;
    }
    case S.TIP: {
      q.av += 33 * Math.sin(q.a) * dt;
      q.a += q.av * dt;
      q.bx += q.bvx * dt; q.bz += q.bvz * dt;
      const f = Math.max(0, 1 - 5 * dt);
      q.bvx *= f; q.bvz *= f;
      const reg = regionAt(q.bx, q.bz);
      if (reg === 'pit') { toFlyFromBase(q); break; }
      if (reg === 'gutter') { q.comFromBase(); toGut(q); break; }
      if (q.a >= Math.PI / 2 + LIE_TILT) {
        const hv = q.av * COM * 0.3;
        const cx = Math.cos(q.psi), cz = Math.sin(q.psi);
        const cl = COM * Math.cos(LIE_TILT);
        toLie(q, q.bx + cx * cl, q.bz + cz * cl, q.psi, cx * hv + q.bvx, cz * hv + q.bvz);
        Sound.thud(0.45 + Math.min(0.5, q.av * 0.06), pan(q.p.x));
      }
      break;
    }
    case S.FLY: {
      q.v.y -= GRAV * dt;
      q.p.addScaledVector(q.v, dt);
      q.a += q.av * dt;
      q.psi += q.psiv * dt;
      q.av *= 1 - 0.12 * dt;
      if (q.p.z > CURTAIN_Z - 0.3) {
        q.p.z = CURTAIN_Z - 0.3;
        if (q.v.z > 1) { curtainHit(q.p.x, q.p.y, Math.min(0.12, q.v.z * 0.02)); Sound.soft(pan(q.p.x), 0.8); }
        q.v.z = -Math.abs(q.v.z) * 0.08;
        q.v.x *= 0.5;
        q.av *= 0.5;
      }
      if (Math.abs(q.p.x) > WALL_X) { q.p.x = Math.sign(q.p.x) * WALL_X; q.v.x *= -0.4; }
      if (q.p.y > 2.6 && q.v.y > 0) q.v.y *= 0.5;
      if (q.carry) {
        if (now > q.carry.tEnd) deliverCarry(q);
        if (q.p.y < 0.28) q.p.y = 0.28;
        break;
      }
      const reg = regionAt(q.p.x, q.p.z);
      if (reg === 'pit') { if (q.p.y < 0.25) toPit(q); break; }
      if (reg === 'gutter' && q.p.y < 0.32 && q.v.y < 0) { toGut(q); break; }
      axisOf(q.a, q.psi, U);
      const sa = Math.abs(Math.sin(q.a));
      const yb = q.p.y - U.y * COM - 0.07 * sa;
      const ybl = q.p.y + U.y * (0.3 - COM) - 0.158;
      const yh = q.p.y + U.y * (0.88 - COM) - 0.088;
      const low = Math.min(yb, ybl, yh);
      if (low < 0) {
        q.p.y -= low;
        if (q.v.y < -2.4 && q.bounces < 2) {
          q.v.y = -q.v.y * 0.3;
          q.v.x *= 0.72; q.v.z *= 0.72;
          q.av = q.av * 0.5 + rand(-2, 2);
          q.psiv *= 0.5;
          q.bounces++;
          Sound.thud(Math.min(1, q.v.y * 0.3), pan(q.p.x));
        } else if (Math.cos(q.a) > 0.93 && Math.hypot(q.v.x, q.v.z) < 2.5) {
          // まっすぐ着地したら立つ
          q.state = S.STAND;
          q.bx = q.p.x - U.x * COM; q.bz = q.p.z - U.z * COM; q.by = 0;
          q.psi = Math.atan2(U.z, U.x);
          q.wob = Math.acos(clamp(U.y, -1, 1));
          q.wobv = 0; q.a = q.wob;
          q.lane = laneOf(q.bx);
          Sound.tok(pan(q.bx));
        } else {
          let yaw = Math.atan2(U.z, U.x);
          if (U.x * U.x + U.z * U.z < 0.01) yaw = q.psi;
          toLie(q, q.p.x, q.p.z, yaw, q.v.x * 0.42, q.v.z * 0.42);
          if (q.state === S.LIE) { q.psiv = 0; Sound.thud(0.6, pan(q.p.x)); }
        }
      }
      break;
    }
    case S.LIE: {
      const cx = Math.cos(q.psi), cz = Math.sin(q.psi);
      let vpar = q.v.x * cx + q.v.z * cz;
      let vperp = -q.v.x * cz + q.v.z * cx;
      vpar = toward0(vpar, 7.0 * dt);
      vperp = toward0(vperp, 2.1 * dt);
      q.psiv = -vperp / 1.21;
      q.psi += q.psiv * dt;
      q.v.x = vpar * cx - vperp * cz;
      q.v.z = vpar * cz + vperp * cx;
      q.p.x += q.v.x * dt;
      q.p.z += q.v.z * dt;
      q.p.y = LIE_Y;
      if (q.p.z < -2.5) { q.p.z = -2.5; q.v.z = Math.abs(q.v.z) * 0.3; }
      if (Math.abs(q.p.x) > WALL_X) { q.p.x = Math.sign(q.p.x) * WALL_X; q.v.x *= -0.3; }
      if (q.v.x * q.v.x + q.v.z * q.v.z < 0.0025) { q.v.x = 0; q.v.z = 0; q.rest += dt; } else q.rest = 0;
      const reg = regionAt(q.p.x, q.p.z);
      if (reg === 'gutter') toGut(q);
      else if (reg === 'pit') toPit(q);
      break;
    }
    case S.RISE: {
      q.t += dt / 0.7;
      const k = q.t >= 1 ? 1 : easeInOut(q.t);
      q.a = (Math.PI / 2 + LIE_TILT) * (1 - k);
      q.by = LIE_BASE_Y * (1 - k);
      if (q.t >= 1) {
        q.state = S.STAND;
        q.by = 0; q.a = 0;
        q.wob = -0.11; q.wobv = 0;
        Sound.tok(pan(q.bx), 0.8);
      }
      break;
    }
    case S.GUT: {
      const L = laneOf(q.p.x);
      const side = Math.sign(q.p.x - laneX(L)) || 1;
      const gx = laneX(L) + side * (LANE_HALF + GUT_R);
      const k = Math.min(1, 10 * dt);
      q.p.x += (gx - q.p.x) * k;
      q.p.y += (GUT_Y - q.p.y) * k;
      q.a += (Math.PI / 2 - q.a) * k;
      const tgt = Math.sin(q.psi) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      q.psi += wrapPi(tgt - q.psi) * Math.min(1, 6 * dt);
      q.v.z = Math.max(1.4, q.v.z * (1 - 0.6 * dt));
      q.p.z += q.v.z * dt;
      if (q.p.z > PIT_Z + 0.15) toPit(q);
      break;
    }
    case S.PIT: {
      q.v.y -= GRAV * dt;
      q.p.addScaledVector(q.v, dt);
      q.a += q.av * dt;
      if (q.p.z > CURTAIN_Z - 0.3) {
        q.p.z = CURTAIN_Z - 0.3;
        if (q.v.z > 1.2) { curtainHit(q.p.x, q.p.y, Math.min(0.1, q.v.z * 0.02)); Sound.soft(pan(q.p.x), 0.6); }
        q.v.z = 0;
      }
      if (q.p.y < -1.5) q.off();
      break;
    }
  }
}

// ===== ぶつかり =====
const SAMP = [[0.07, 0.08], [0.3, 0.158], [0.6, 0.095], [0.88, 0.088]];
const SBUF = SAMP.map(() => ({ x: 0, y: 0, z: 0, r: 0, vx: 0, vz: 0 }));
const dA = new THREE.Vector3(), dP = new THREE.Vector3();
function samplesOf(m) {
  axisOf(m.a, m.psi, U);
  const sa = Math.sin(m.a), ca = Math.cos(m.a), sp = Math.sin(m.psi), cp = Math.cos(m.psi);
  dA.set(ca * cp, -sa, ca * sp);
  dP.set(-sa * sp, 0, sa * cp);
  let bx, by, bz, vx, vz, off;
  if (m.state === S.TIP) {
    bx = m.bx; by = m.by; bz = m.bz; vx = m.bvx; vz = m.bvz; off = 0;
  } else {
    bx = m.p.x - U.x * COM; by = m.p.y - U.y * COM; bz = m.p.z - U.z * COM;
    vx = m.v.x; vz = m.v.z; off = COM;
  }
  const av = m.state === S.LIE ? 0 : m.av;
  const pv = m.psiv;
  for (let i = 0; i < SAMP.length; i++) {
    const s = SAMP[i][0], o = SBUF[i];
    o.x = bx + U.x * s; o.y = by + U.y * s; o.z = bz + U.z * s; o.r = SAMP[i][1];
    const lev = s - off;
    o.vx = vx + (dA.x * av + dP.x * pv) * lev;
    o.vz = vz + (dA.z * av + dP.z * pv) * lev;
  }
  return SAMP.length;
}

function hitStanding(m, s, sp, nx, nz, vn) {
  const spd = Math.hypot(sp.vx, sp.vz) || 1;
  const out = Math.max(m.wave ? 3.6 : 2.6, vn * 0.9 + spd * 0.2);
  let kx = nx * 0.7 + (sp.vx / spd) * 0.3, kz = nz * 0.7 + (sp.vz / spd) * 0.3;
  const kn = Math.hypot(kx, kz) || 1;
  kx /= kn; kz /= kn;
  const Ls = laneOf(s.bx);
  let hopE = 0, dir = 0;
  if (m.wave) {
    if (m.carry && m.carry.L2 === Ls) { hopE = m.carry.E; dir = m.carry.d; m.carry = null; }
    else {
      const Em = m.wave.laneE.has(m.lane) ? m.wave.laneE.get(m.lane) : 0;
      if (Ls === m.lane) hopE = Em;
      else { hopE = Math.max(0, Em - 1); dir = Math.sign(Ls - m.lane); }
    }
  }
  knock(s, kx * out, kz * out, { wave: m.wave, hopE, dir });
  if (m.state === S.FLY || m.state === S.LIE) {
    m.v.x -= nx * vn * 0.3;
    m.v.z -= nz * vn * 0.3;
  } else if (m.state === S.TIP) m.av *= 0.75;
  Sound.clack(clamp(vn / 6, 0.15, 1), pan(s.bx), 1);
}

const standing = [], movers = [], lying = [];
const CIR = [[0.15, 0.11], [0.42, 0.155], [0.78, 0.09]];
const cA = [{}, {}, {}], cB = [{}, {}, {}];
function lieCircles(q, out) {
  const cx = Math.cos(q.psi), cz = Math.sin(q.psi);
  const bx = q.p.x - cx * COM, bz = q.p.z - cz * COM;
  for (let i = 0; i < 3; i++) { out[i].x = bx + cx * CIR[i][0]; out[i].z = bz + cz * CIR[i][0]; out[i].r = CIR[i][1]; }
}

function collide() {
  standing.length = 0; movers.length = 0; lying.length = 0;
  for (const q of pins) {
    switch (q.state) {
      case S.STAND: standing.push(q); break;
      case S.FLY: movers.push(q); break;
      case S.TIP: if (q.av > 0.6) movers.push(q); break;
      case S.LIE:
        lying.push(q);
        if (q.v.x * q.v.x + q.v.z * q.v.z > 0.09) movers.push(q);
        break;
    }
  }
  // 動いているピン → 立っているピン
  for (const m of movers) {
    if (m.state === S.OFF) continue;
    const n = samplesOf(m);
    const mx = m.state === S.TIP ? m.bx : m.p.x, mz = m.state === S.TIP ? m.bz : m.p.z;
    for (const s of standing) {
      if (s.state !== S.STAND || s === m) continue;
      const dx0 = s.bx - mx, dz0 = s.bz - mz;
      if (dx0 * dx0 + dz0 * dz0 > 1.9 * 1.9) continue;
      for (let i = 0; i < n; i++) {
        const sp = SBUF[i];
        if (sp.y > 1.02 || sp.y < -0.1) continue;
        const dx = s.bx - sp.x, dz = s.bz - sp.z;
        const rr = sp.r + (m.state === S.FLY ? 0.17 : 0.135);
        const d2 = dx * dx + dz * dz;
        if (d2 > rr * rr) continue;
        const d = Math.sqrt(d2) || 1e-3, nx = dx / d, nz = dz / d;
        const vn = sp.vx * nx + sp.vz * nz;
        if (vn > 0.9) {
          hitStanding(m, s, sp, nx, nz, vn);
          if (m.state === S.FLY) samplesOf(m);
        } else {
          if (vn > 0.1 && Math.abs(s.wob) < 0.03) {
            s.psi = Math.atan2(nz, nx);
            s.wobv += vn * 0.7;
          }
          if (m.state === S.LIE) {
            const push = rr - d;
            m.p.x -= nx * push; m.p.z -= nz * push;
            const vv = m.v.x * nx + m.v.z * nz;
            if (vv > 0) { m.v.x -= nx * vv * 1.3; m.v.z -= nz * vv * 1.3; }
          }
        }
        break;
      }
    }
  }
  // 寝ているピンどうし
  for (let i = 0; i < lying.length; i++) {
    const a = lying[i];
    if (a.state !== S.LIE) continue;
    for (let j = i + 1; j < lying.length; j++) {
      const b = lying[j];
      if (b.state !== S.LIE) continue;
      const dx0 = b.p.x - a.p.x, dz0 = b.p.z - a.p.z;
      if (dx0 * dx0 + dz0 * dz0 > 1.15 * 1.15) continue;
      const av2 = a.v.x * a.v.x + a.v.z * a.v.z, bv2 = b.v.x * b.v.x + b.v.z * b.v.z;
      lieCircles(a, cA); lieCircles(b, cB);
      let best = 0, nx = 0, nz = 0;
      for (const ca of cA) for (const cb of cB) {
        const dx = cb.x - ca.x, dz = cb.z - ca.z, rr = ca.r + cb.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 1e-3;
          const ov = rr - d;
          if (ov > best) { best = ov; nx = dx / d; nz = dz / d; }
        }
      }
      if (best <= 0) continue;
      const wa = av2 + 0.001, wb = bv2 + 0.001;
      const fa = wa / (wa + wb);
      a.p.x -= nx * best * fa; a.p.z -= nz * best * fa;
      b.p.x += nx * best * (1 - fa); b.p.z += nz * best * (1 - fa);
      const vrel = (b.v.x - a.v.x) * nx + (b.v.z - a.v.z) * nz;
      if (vrel < 0) {
        const j2 = -1.3 * vrel / 2;
        a.v.x -= nx * j2; a.v.z -= nz * j2;
        b.v.x += nx * j2; b.v.z += nz * j2;
        a.rest = 0; b.rest = 0;
        if (-vrel > 1.2) Sound.clack(Math.min(0.6, -vrel * 0.12), pan(a.p.x), 0.85);
      }
    }
  }
  // ボール
  for (const b of balls) if (b.state === 'roll') ballHits(b);
}

function ballHits(b) {
  const bs = Math.hypot(b.v.x, b.v.z) || 1;
  for (const s of pins) {
    if (s.state === S.STAND || s.state === S.TIP || s.state === S.RISE) {
      const dx = s.bx - b.p.x, dz = s.bz - b.p.z;
      const rr = BALL_R * 0.96 + 0.15;
      if (dx * dx + dz * dz < rr * rr) {
        const d = Math.hypot(dx, dz) || 1e-3, nx = dx / d, nz = dz / d;
        const vn = Math.max(0, b.v.x * nx + b.v.z * nz);
        const sp = Math.max(3.8, Math.min(5.6, vn * 0.7 + 1.4));
        let kx = nx * 0.85 + (b.v.x / bs) * 0.15, kz = nz * 0.85 + (b.v.z / bs) * 0.15;
        const kn = Math.hypot(kx, kz);
        kx /= kn; kz /= kn;
        const L = laneOf(s.bx);
        const hopE = L === b.lane ? b.wave.E0 : Math.max(0, b.wave.E0 - 1);
        if (s.state === S.TIP) s.av = Math.max(s.av, 2);
        knock(s, kx * sp, kz * sp, { wave: b.wave, hopE, dir: L === b.lane ? 0 : Math.sign(L - b.lane) });
        b.v.x -= nx * vn * 0.2;
        b.v.z -= nz * vn * 0.2;
        b.v.z = Math.max(b.v.z, 4.5);
        if (!b.hitOnce) { b.hitOnce = true; Sound.strike(1, pan(s.bx)); }
        else Sound.clack(0.8, pan(s.bx), 0.9);
      }
    } else if (s.state === S.LIE || (s.state === S.FLY && s.p.y < 0.6 && !s.carry)) {
      const dx = s.p.x - b.p.x, dz = s.p.z - b.p.z;
      const rr = BALL_R + 0.17;
      if (dx * dx + dz * dz < rr * rr) {
        const d = Math.hypot(dx, dz) || 1e-3, nx = dx / d, nz = dz / d;
        const vn = (b.v.x - s.v.x) * nx + (b.v.z - s.v.z) * nz;
        if (vn > 0) {
          s.v.x += nx * vn * 0.55;
          s.v.z += nz * vn * 0.55;
          if (s.state === S.LIE && vn > 6) {
            s.state = S.FLY;
            s.p.y = LIE_Y + 0.03;
            s.v.y = rand(1.2, 2.4);
            s.av = rand(-6, 6);
            s.psiv = rand(-3, 3);
            s.bounces = 0;
          }
          s.rest = 0;
          Sound.clack(Math.min(0.7, vn * 0.1), pan(s.p.x), 0.9);
        }
        s.p.x = b.p.x + nx * rr;
        s.p.z = b.p.z + nz * rr;
      }
    }
  }
}

// ===== ボールの動き =====
function standingInLane(L) {
  const out = [];
  for (const q of pins) if (q.state === S.STAND && laneOf(q.bx) === L && q.bz > DECK_Z - 1.0) out.push(q);
  return out;
}

let lastBallTime = -99;
let throws = 0;
function throwBall(b, lane, aim, speed) {
  b.lane = lane;
  b.state = 'roll';
  b.v.set(0, 0, speed);
  b.hitOnce = false;
  // 投げた先にピンが無ければ、ピンセッターが急いで並べる（必ず何本か倒れるように）
  if (b.player && !lanes[lane].refresh && standingInLane(lane).length < 3) startRefresh(lanes[lane], true);
  const st = lanes[lane].refresh && lanes[lane].refresh.phase !== 'lift' ? [] : standingInLane(lane);
  let cx = laneX(lane), minx = cx - 0.6, maxx = cx + 0.6;
  if (st.length) {
    cx = 0; minx = 1e9; maxx = -1e9;
    for (const q of st) { cx += q.bx; minx = Math.min(minx, q.bx); maxx = Math.max(maxx, q.bx); }
    cx /= st.length;
  }
  b.targetX = clamp(cx + aim, minx - 0.08, maxx + 0.08);
  b.aim = aim;
  b.wave = newWave(lane);
  const r = lanes[lane].refresh;
  if (r) r.speed = r.phase === 'lift' ? 3 : 7;
  lastBallTime = now;
}

function aimBall(b) {
  const st = standingInLane(b.lane);
  if (!st.length) return;
  let cx = 0, minx = 1e9, maxx = -1e9;
  for (const q of st) { cx += q.bx; minx = Math.min(minx, q.bx); maxx = Math.max(maxx, q.bx); }
  cx /= st.length;
  b.targetX = clamp(cx + (b.aim || 0), minx - 0.08, maxx + 0.08);
}

function stepBall(b, dt) {
  switch (b.state) {
    case 'held': {
      const k = Math.min(1, 22 * dt);
      const nx = b.p.x + (b.hx - b.p.x) * k, nz = b.p.z + (b.hz - b.p.z) * k;
      b.spin(nx - b.p.x, nz - b.p.z);
      b.p.x = nx; b.p.z = nz;
      break;
    }
    case 'roll': {
      if (b.p.z < HEAD_Z - 0.9) {
        const tt = Math.max(0.2, (HEAD_Z - b.p.z) / Math.max(3, b.v.z));
        const want = (b.targetX - b.p.x) / tt;
        b.v.x += (want - b.v.x) * Math.min(1, 3.5 * dt);
      }
      b.v.z = Math.max(4.5, b.v.z - 0.25 * dt);
      b.p.x += b.v.x * dt;
      b.p.z += b.v.z * dt;
      if (b.p.z > FOUL_Z - 0.3 && b.p.z < PIT_Z) {
        const lx = b.p.x - laneX(b.lane), lim = LANE_HALF - BALL_R * 0.55;
        if (Math.abs(lx) > lim) { b.p.x = laneX(b.lane) + Math.sign(lx) * lim; b.v.x *= 0.3; }
      }
      b.spin(b.v.x * dt, b.v.z * dt);
      if (b.p.z > PIT_Z + 0.15) { b.state = 'pit'; b.v.y = 0; }
      break;
    }
    case 'pit': {
      b.v.y -= GRAV * dt;
      b.p.y += b.v.y * dt;
      b.p.z += b.v.z * dt;
      b.p.x += b.v.x * dt;
      if (b.p.z > CURTAIN_Z - BALL_R) {
        b.p.z = CURTAIN_Z - BALL_R;
        if (b.v.z > 1) { curtainHit(b.p.x, b.p.y, 0.22); Sound.soft(pan(b.p.x), 1); Sound.thud(0.6, pan(b.p.x)); }
        b.v.z = 0;
      }
      if (b.p.y < -1.4) {
        b.state = 'gone';
        b.goneAt = now;
        b.mesh.visible = false;
      }
      break;
    }
    case 'ret': {
      b.t += dt / 1.5;
      const t = Math.min(1, b.t);
      const ox = b.p.x, oz = b.p.z;
      if (t < 0.25) {
        const k = easeOut(t / 0.25);
        b.p.x = hoodIn.x + (hoodOut.x - hoodIn.x) * k;
        b.p.z = hoodIn.z + (hoodOut.z - hoodIn.z) * k;
        b.p.y = BALL_R + 0.05 * (1 - k);
      } else {
        const k = easeOut((t - 0.25) / 0.75);
        b.p.x = hoodOut.x + (READY.x - hoodOut.x) * k;
        b.p.z = hoodOut.z + (READY.z - hoodOut.z) * k;
        b.p.y = BALL_R;
      }
      b.spin(b.p.x - ox, b.p.z - oz);
      if (b.t >= 1) {
        b.state = 'ready';
        b.p.copy(READY);
      }
      break;
    }
  }
}

// ===== ピンセッター（掃除して、新しいピンを置く） =====
let nextRefreshOK = 0;
function startRefresh(L, hurry) {
  L.refresh = { phase: 'down', t: 0, speed: hurry ? 7 : 1 };
  if (!hurry) nextRefreshOK = now + 1.5;
  Sound.mech(1.9, pan(L.x));
}
const PH = { down: 0.5, sweep: 1.1, up: 0.45, set: 1.35, place: 0.3, lift: 0.7 };
function refreshStep(L, dt) {
  const R = L.refresh;
  R.t += (dt * R.speed) / PH[R.phase];
  const t = Math.min(1, R.t);
  switch (R.phase) {
    case 'down':
      L.barZ = BAR_Z0;
      L.barY = BAR_UP + (0.02 - BAR_UP) * easeInOut(t);
      if (R.t >= 1) next('sweep');
      break;
    case 'sweep': {
      const z0 = BAR_Z0, z1 = PIT_Z + 0.3;
      const prevZ = L.barZ;
      L.barZ = z0 + (z1 - z0) * easeInOut(t);
      const vz = (L.barZ - prevZ) / Math.max(1e-4, dt) + 0.3;
      for (const q of pins) {
        if (q.state === S.OFF || q.state === S.TABLE || q.state === S.PIT || q.state === S.GUT) continue;
        const x = pinX(q), z = pinZ(q);
        const outer = (L.i === 0 && x < L.x) || (L.i === NL - 1 && x > L.x);
        if (!outer && Math.abs(x - L.x) > CELL - 0.05) continue;
        if (z < DECK_Z - 0.6) continue;
        if (q.state === S.STAND || q.state === S.RISE) {
          if (z < L.barZ + 0.24) {
            if (q.state === S.RISE) q.by = 0;
            q.state = S.TIP;
            q.psi = Math.PI / 2;
            q.a = 0.12;
            q.av = 2.5;
            q.bvx = 0;
            q.bvz = vz;
            q.wave = null;
            Sound.tok(pan(x), 0.5);
          }
        } else if (q.state === S.TIP) {
          if (q.bz < L.barZ + 0.22) q.bz = L.barZ + 0.22;
        } else if (q.p.y < 0.9) {
          if (q.p.z < L.barZ + 0.3) { q.p.z = L.barZ + 0.3; q.v.z = Math.max(q.v.z, vz); q.rest = 0; q.wave = null; q.carry = null; }
        }
      }
      if (R.t >= 1) next('up');
      break;
    }
    case 'up':
      L.barY = 0.02 + (BAR_UP - 0.02) * easeInOut(t);
      if (R.t >= 1) {
        L.barZ = BAR_Z0;
        next('set');
        setPins(L, pickForm(L), pickTheme(L), true);
        Sound.mech(1.5, pan(L.x));
      }
      break;
    case 'set':
      L.tableY = TABLE_UP * (1 - easeOut(t));
      for (const q of L.newPins) if (q.state === S.TABLE) q.by = L.tableY;
      if (R.t >= 1) next('place');
      break;
    case 'place':
      if (R.t >= 1) {
        for (const q of L.newPins) if (q.state === S.TABLE) {
          q.state = S.STAND;
          q.by = 0;
          q.wob = rand(-0.06, 0.06);
          q.wobv = 0;
        }
        Sound.tok(pan(L.x), 1);
        later(0.06, () => Sound.tok(pan(L.x), 0.7));
        later(0.13, () => Sound.tok(pan(L.x), 0.6));
        L.fresh = true;
        L.setAt = now;
        for (const b of balls) if (b.state === 'roll' && b.lane === L.i && b.p.z < HEAD_Z - 1) aimBall(b, 0);
        L.staleAfter = rand(55, 85);
        next('lift');
      }
      break;
    case 'lift':
      L.tableY = TABLE_UP * easeInOut(t);
      if (R.t >= 1) { L.refresh = null; L.tableY = TABLE_UP; }
      break;
  }
  function next(ph) { R.phase = ph; R.t = 0; }
}

function laneStatus(L) {
  let moving = 0, waiting = 0, standingN = 0;
  for (const q of pins) {
    if (q.state === S.OFF || q.state === S.PIT) continue;
    const x = pinX(q);
    if (Math.abs(x - L.x) > CELL) continue;
    switch (q.state) {
      case S.STAND: if (pinZ(q) > DECK_Z - 0.6) standingN++; if (Math.abs(q.wob) > 0.05) moving++; break;
      case S.LIE: if (q.v.x * q.v.x + q.v.z * q.v.z > 0.003) moving++; else waiting++; break;
      default: moving++;
    }
  }
  let ball = false;
  for (const b of balls) if ((b.state === 'roll' || b.state === 'pit') && b.lane === L.i) ball = true;
  return { moving, waiting, standing: standingN, ball };
}

let lastInput = -99;
function scheduleRefresh() {
  if (now < nextRefreshOK || now - lastWaveAct < 2.0) return;
  let active = 0;
  for (const L of lanes) if (L.refresh) active++;
  if (active >= 2) return;
  let pick = null, pickQ = -1;
  for (const L of lanes) {
    if (L.refresh) continue;
    const st = laneStatus(L);
    if (st.moving || st.ball) continue;
    const quiet = now - L.lastDisturb;
    let want = false;
    if (!L.fresh && st.waiting === 0 && quiet > 6.5 && now - L.lastRise > 4) want = true;
    if (st.standing < 4 && st.waiting === 0 && quiet > 2.5 && now - L.lastRise > 1.5) want = true;
    if (L.fresh && now - L.setAt > L.staleAfter && now - lastInput > 4) want = true;
    if (want && quiet > pickQ) { pick = L; pickQ = quiet; }
  }
  if (pick) startRefresh(pick);
}

// たおれたピンが、ひとつずつ起き上がる
let nextRise = 0;
function scheduleRise() {
  if (now < nextRise) return;
  let best = null, bestOver = 0;
  for (const q of pins) {
    if (q.state !== S.LIE || q.rest < q.riseDelay) continue;
    const L = lanes[laneOf(q.p.x)];
    if (L.refresh || now - L.lastDisturb < 2.5) continue;
    const over = q.rest - q.riseDelay;
    if (over > bestOver || !best) { bestOver = over; best = q; }
  }
  if (!best) return;
  const q = best;
  const cx = Math.cos(q.psi), cz = Math.sin(q.psi);
  const cl = COM * Math.cos(LIE_TILT);
  let bx = q.p.x - cx * cl, bz = q.p.z - cz * cl;
  // 立っているピンと重ならないように
  for (let it = 0; it < 3; it++) {
    for (const o of pins) {
      if (o === q || !(o.state === S.STAND || o.state === S.RISE)) continue;
      const dx = bx - o.bx, dz = bz - o.bz, d = Math.hypot(dx, dz);
      if (d < 0.36) { const k = (0.36 - d) / (d || 1); bx += dx * k + (d ? 0 : 0.36); bz += dz * k; }
    }
  }
  // みぞやピットの上なら、レーンの内側へずらして立つ
  if (bz > PIT_Z - 0.2) bz = PIT_Z - 0.2;
  if (regionAt(bx, bz) !== 'floor') {
    const lx = laneX(laneOf(bx));
    bx = lx + clamp(bx - lx, -(LANE_HALF - 0.12), LANE_HALF - 0.12);
  }
  if (bz < FOUL_Z && bz > FOUL_Z - 0.5) bz = FOUL_Z - 0.5;
  q.state = S.RISE;
  q.t = 0;
  q.bx = bx; q.bz = bz; q.by = LIE_BASE_Y;
  q.lane = laneOf(bx);
  const L = lanes[q.lane];
  L.fresh = false;
  L.lastRise = now;
  nextRise = now + 0.24;
  Sound.pop(pan(bx));
}

// ===== となりの人のボール（ほうっておいても世界がうごく） =====
let bigScheduled = false;
function anyBallRolling() {
  for (const b of balls) if (b.state === 'roll' || b.state === 'pit') return true;
  return false;
}
function calm() {
  if (now - lastWaveAct < 2.5) return false;
  let m = 0;
  for (const q of pins) if (q.state === S.FLY || q.state === S.TIP || q.state === S.RISE || (q.state === S.LIE && q.v.lengthSq() > 0.01)) m++;
  return m <= 1;
}
function neighborBall(lane, E) {
  const b = otherBalls.find((o) => o.state === 'off' || o.state === 'gone');
  if (!b) return;
  b.p.set(laneX(lane) + rand(-0.3, 0.3), BALL_R, -5.8);
  b.mesh.visible = true;
  throwBall(b, lane, rand(-0.25, 0.25), rand(8.5, 10));
  if (E !== undefined) b.wave.E0 = E;
}
function pickNeighborLane() {
  const cands = [];
  for (const L of lanes) {
    if (L.i === playerBall.lane && playerBall.state !== 'ready') continue;
    if (L.refresh) continue;
    const n = standingInLane(L.i).length;
    if (n >= 4) cands.push([L.i, n + (L.i === MID ? -3 : 0) + Math.random() * 3]);
  }
  cands.sort((a, b) => b[1] - a[1]);
  return cands.length ? cands[0][0] : -1;
}
function scheduleNeighbors() {
  if (anyBallRolling()) return;
  if (!firstBig && !bigScheduled && now > 15 && now - lastInput > 5) {
    bigScheduled = true;
    const lane = Math.random() < 0.5 ? MID - 1 : MID + 1;
    neighborBall(lane, 6);
    return;
  }
  if (now > 24 && now - lastInput > 13 && now - lastBallTime > 13 && calm()) {
    const lane = pickNeighborLane();
    if (lane >= 0) neighborBall(lane);
    else lastBallTime = now - 6; // すこし待ってから
  }
}

// ===== 入力 =====
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let held = null; // {id, samples: []}
function pointerWorld(ev, zFix) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  // まず高さ BALL_R の面
  let t = (BALL_R - o.y) / d.y;
  let z = o.z + d.z * t;
  const zc = clamp(z, READY.z - 0.3, READY.z + 0.45);
  if (zFix !== undefined) z = zFix; else z = zc;
  // その奥行きでの左右位置
  t = (z - o.z) / d.z;
  const x = o.x + d.x * t;
  return { x, z };
}
function clampHeld(x, z) {
  x = clamp(x, -2.9, 2.9);
  const dx = x - HOOD.x, dz = z - HOOD.z, d = Math.hypot(dx, dz);
  if (d < 1.35) { x = HOOD.x + (dx / (d || 1)) * 1.35; z = HOOD.z + (dz / (d || 1)) * 1.35; }
  return { x, z };
}
function onDown(ev) {
  Sound.init();
  lastInput = now;
  hideHint();
  if (held) return;
  if (playerBall.state === 'ready') {
    ev.preventDefault();
    held = { id: ev.pointerId, samples: [{ x: ev.clientX, y: ev.clientY, t: performance.now() }] };
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
    playerBall.state = 'held';
    const w = pointerWorld(ev);
    const c = clampHeld(w.x, w.z);
    playerBall.hx = c.x; playerBall.hz = c.z;
    Sound.grab();
  } else {
    poke(ev);
  }
}
function onMove(ev) {
  if (!held || ev.pointerId !== held.id) return;
  lastInput = now;
  held.samples.push({ x: ev.clientX, y: ev.clientY, t: performance.now() });
  if (held.samples.length > 12) held.samples.shift();
  const w = pointerWorld(ev);
  const c = clampHeld(w.x, w.z);
  playerBall.hx = c.x; playerBall.hz = c.z;
}
function onUp(ev) {
  if (!held || ev.pointerId !== held.id) return;
  lastInput = now;
  const tnow = performance.now();
  held.samples.push({ x: ev.clientX, y: ev.clientY, t: tnow });
  const sm = held.samples;
  let first = sm[sm.length - 1];
  for (let i = sm.length - 1; i >= 0; i--) { if (tnow - sm[i].t <= 110) first = sm[i]; else break; }
  const last = sm[sm.length - 1];
  const dtm = Math.max(0.016, (last.t - first.t) / 1000);
  const vx = (last.x - first.x) / dtm, vy = (last.y - first.y) / dtm;
  const up = -vy;
  let speed = 7.6, aim = 0;
  if (up > 60) {
    speed = clamp(7.6 + (up - 100) / 420, 7.6, 12);
    aim = -clamp((vx / Math.max(up, 250)) * 1.4, -0.7, 0.7); // 画面の右 = -x
  }
  held = null;
  const lane = clamp(laneOf(playerBall.p.x), MID - 1, MID + 1);
  throwBall(playerBall, lane, aim, speed);
  throws++;
}
function poke(ev) {
  // ボールが無いときは、ピンをちょんとさわると ゆらゆら
  const r = canvas.getBoundingClientRect();
  let best = null, bd = 48 * 48;
  for (const q of pins) {
    if (q.state !== S.STAND) continue;
    vTmp.set(q.bx, 0.55, q.bz).project(camera);
    const sx = (vTmp.x * 0.5 + 0.5) * r.width + r.left, sy = (-vTmp.y * 0.5 + 0.5) * r.height + r.top;
    const d2 = (sx - ev.clientX) ** 2 + (sy - ev.clientY) ** 2;
    if (d2 < bd) { bd = d2; best = q; }
  }
  if (best) {
    if (Math.abs(best.wob) < 0.03) best.psi = rand(0, Math.PI * 2);
    best.wobv += 1.6;
    Sound.tok(pan(best.bx), 0.9);
  }
}
canvas.addEventListener('pointerdown', onDown, { passive: false });
canvas.addEventListener('pointermove', onMove);
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
// iOS の音のロック解除の保険
const unlock = () => Sound.init();
window.addEventListener('touchend', unlock, { passive: true });
window.addEventListener('click', unlock);
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// ===== 手のヒント =====
const hintEl = document.getElementById('hint');
let hintOn = false, hintT = 0;
function hideHint() { hintOn = false; hintEl.style.opacity = '0'; }
function updateHint(dt) {
  const idle = now - lastInput;
  const want = playerBall.state === 'ready' && (throws === 0 ? idle > 2.0 && now > 1.5 : idle > 10);
  if (!want) { if (hintOn) hideHint(); return; }
  if (!hintOn) { hintOn = true; hintT = 0; }
  hintT += dt;
  const ph = (hintT % 2.4) / 2.4;
  vTmp.copy(playerBall.p).project(camera);
  const r = canvas.getBoundingClientRect();
  const sx = (vTmp.x * 0.5 + 0.5) * r.width, sy = (-vTmp.y * 0.5 + 0.5) * r.height;
  const k = ph < 0.2 ? 0 : ph < 0.75 ? easeInOut((ph - 0.2) / 0.55) : 1;
  const op = ph < 0.12 ? ph / 0.12 : ph < 0.75 ? 1 : Math.max(0, 1 - (ph - 0.75) / 0.18);
  const lift = r.height * 0.28;
  hintEl.style.transform = `translate(${sx - 30}px, ${sy - 8 - k * lift}px) scale(${ph < 0.2 ? 1 - 0.06 * Math.sin((ph / 0.2) * Math.PI) : 1})`;
  hintEl.style.opacity = String(op * 0.92);
}

// ===== 毎ステップ =====
function physicsStep(dt) {
  now += dt;
  for (let i = timers.length - 1; i >= 0; i--) {
    if (timers[i].t <= now) { const f = timers[i].fn; timers.splice(i, 1); f(); }
  }
  for (const b of balls) stepBall(b, dt);
  for (const L of lanes) if (L.refresh) refreshStep(L, dt);
  for (const q of pins) if (q.state !== S.OFF) stepPin(q, dt);
  collide();
}

function frameUpdate(dt) {
  // ボールがもどる
  if (playerBall.state === 'gone' && now - playerBall.goneAt > 0.9 && now - lastWaveAct > 0.8) {
    playerBall.state = 'ret';
    playerBall.t = 0;
    playerBall.p.copy(hoodIn);
    playerBall.mesh.visible = true;
    Sound.ret(pan(HOOD.x));
  }
  for (const b of otherBalls) if (b.state === 'gone') { b.state = 'off'; b.mesh.visible = false; }
  scheduleRise();
  scheduleRefresh();
  scheduleNeighbors();
  // 音：ころがり
  let lvl = 0, px = 0;
  for (const b of balls) if (b.state === 'roll' && b.p.z > -3) { const s = Math.hypot(b.v.x, b.v.z) / 13; if (s > lvl) { lvl = s; px = b.p.x; } }
  Sound.roll(lvl, pan(px));
  // 見た目
  for (const q of pins) if (q.state !== S.OFF) q.sync();
  for (const b of balls) b.sync();
  for (const L of lanes) {
    L.bar.position.set(L.x, L.barY + 0.22, L.barZ);
    L.bar.visible = L.barY < BAR_UP - 0.01;
    L.table.position.set(L.x, L.tableY + 1.06, TABLE_Z);
    L.table.visible = L.tableY < TABLE_UP - 0.01;
    if (L.glow > 0) L.glow = Math.max(0, L.glow - dt * 0.6);
    panelMats[L.i].emissiveIntensity = 0.5 + L.glow * 0.42;
  }
  updateCurtain();
  updateHint(dt);
}

let acc = 0;
function update(dt) {
  acc += dt;
  if (acc > 0.1) acc = 0.1;
  let n = 0;
  while (acc >= STEP && n < 12) { physicsStep(STEP); acc -= STEP; n++; }
  frameUpdate(dt);
}

// ===== ループ（重いときは解像度を少し下げる） =====
let lastT = performance.now();
let ftSum = 0, ftN = 0, lastAdj = performance.now();
function loop(t) {
  const raw = (t - lastT) / 1000;
  lastT = t;
  const dt = Math.min(0.05, Math.max(0, raw));
  update(dt);
  renderer.render(scene, camera);
  ftSum += raw; ftN++;
  if (t - lastAdj > 2500 && ftN > 40) {
    const avg = ftSum / ftN;
    if (avg > 0.025 && pr > 0.9) { pr = Math.max(0.9, pr - 0.2); renderer.setPixelRatio(pr); layout(); }
    ftSum = 0; ftN = 0; lastAdj = t;
  }
  requestAnimationFrame(loop);
}

// 最初の表示
for (const q of pins) q.sync();
for (const b of balls) b.sync();
frameUpdate(0);

if (MANUAL) {
  renderer.render(scene, camera);
} else {
  requestAnimationFrame((t) => { lastT = t; loop(t); });
}

// テスト用（?manual のとき時間を手で進める）
window.G = {
  step(sec) { const n = Math.round(sec / STEP); for (let i = 0; i < n; i++) { physicsStep(STEP); if (i % 4 === 3) frameUpdate(STEP * 4); } frameUpdate(0); },
  render() { renderer.render(scene, camera); },
  throw(lane = MID, aim = 0, speed = 11) { if (playerBall.state === 'ready' || playerBall.state === 'held') { lastInput = now; throws++; throwBall(playerBall, lane, aim, speed); } },
  neighbor(lane, E) { neighborBall(lane, E); },
  idle(v) { lastInput = v; },
  info() {
    const c = {};
    for (const k in S) c[k] = 0;
    const names = Object.keys(S);
    for (const q of pins) c[names[q.state]]++;
    const lie = lanes.map(() => 0);
    for (const q of pins) if (q.state === S.LIE) lie[laneOf(q.p.x)]++;
    return { now: +now.toFixed(2), counts: c, lie, ball: playerBall.state, firstBig, waveCount, lanes: lanes.map((L) => ({ fresh: L.fresh, refresh: L.refresh ? L.refresh.phase : null, standing: standingInLane(L.i).length })) };
  },
  get now() { return now; },
  get firstBig() { return firstBig; },
};
