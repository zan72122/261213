// とうだいの ある みなと — Three.js サンドボックス（5さい向け・文字なし）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SND from './audio.js';
import { Decals, Particles } from './fx.js';
import { U, makeSky, makeWaterMaterial, makeBeach, makeRainbow, makeBeamMaterial, makeGlowTexture, makeWaveTexture, addSandGrain, addPlanks, makePuffTexture } from './env.js';

const sm = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ======================================================================
// レンダラー・シーン
// ======================================================================
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const MAX_PR = Math.min(window.devicePixelRatio || 1, 2);
let pixelRatio = MAX_PR;
renderer.setPixelRatio(pixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.8, 700);

// 昼の色 と 灯台がともる時の夕方っぽい色（明るさは保つ）
const PAL = {
  dayTop: new THREE.Color(0x4f9fe2), dayHor: new THREE.Color(0xd9eefb),
  duskTop: new THREE.Color(0x6f86c9), duskHor: new THREE.Color(0xffd3a4),
  sunDay: new THREE.Color(0xfff2de), sunDusk: new THREE.Color(0xffbf86),
};

const sky = makeSky();
sky.uniforms.uTop.value.copy(PAL.dayTop);
sky.uniforms.uHorizon.value.copy(PAL.dayHor);
scene.add(sky.mesh);
scene.fog = new THREE.Fog(PAL.dayHor.clone(), 42, 160);

// 環境光（空のグラデーションから一度だけ作る）
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const s2 = makeSky();
  s2.uniforms.uTop.value.copy(PAL.dayTop);
  s2.uniforms.uHorizon.value.copy(PAL.dayHor);
  envScene.add(s2.mesh);
  const g = new THREE.Mesh(new THREE.CircleGeometry(300, 24), new THREE.MeshBasicMaterial({ color: 0x5e9fbe }));
  g.rotation.x = -Math.PI / 2; g.position.y = -4;
  envScene.add(g);
  const rt = pmrem.fromScene(envScene, 0.03, 0.1, 1000);
  scene.environment = rt.texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
}

const hemi = new THREE.HemisphereLight(0xd8ecff, 0xf2ddb0, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(PAL.sunDay.clone(), 2.7);
sun.position.set(-7, 15, 9.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.025;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

// 灯台のランプのあかり（いつもシーンに置いておき、強さだけ変える＝シェーダー再コンパイルなし）
const LAMP = new THREE.Vector3(-3.4, 3.62, -2.8);
const lampLight = new THREE.PointLight(0xffd27a, 0, 11, 1.6);
lampLight.position.copy(LAMP);
scene.add(lampLight);
const halo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeGlowTexture(), color: 0xffffff, transparent: true, depthWrite: false,
  blending: THREE.AdditiveBlending, opacity: 0,
}));
halo.position.copy(LAMP);
halo.scale.setScalar(0.01);
halo.renderOrder = 6;
scene.add(halo);

// 海（GLB の Sea のまわりに広がる外海。水平線までつなぐ）
U.uWaveTex.value = makeWaveTexture(128);
const waterMat = makeWaterMaterial();
const ocean = new THREE.Mesh(new THREE.RingGeometry(8.9, 260, 96, 6).rotateX(-Math.PI / 2), waterMat);
ocean.position.y = 0.11; // GLB の Sea の上面と同じ高さ（Sea の側面が見えない）
ocean.name = 'Ocean';
ocean.receiveShadow = true;
scene.add(ocean);

const beach = makeBeach();
scene.add(beach.mesh);
const rainbow = makeRainbow();
rainbow.mesh.position.set(1.5, -5.7, -19);
scene.add(rainbow.mesh);

// エフェクト
const ripples = new Decals(scene, { count: 110, kind: 'ripple', color: 0xeefaff, renderOrder: 2 });
const foams = new Decals(scene, { count: 170, kind: 'foam', color: 0xffffff, renderOrder: 2, tex: U.uWaveTex.value });
const wets = new Decals(scene, { count: 130, kind: 'wet', color: 0x7f6036, renderOrder: 0, tex: U.uWaveTex.value });
const grooves = new Decals(scene, { count: 260, kind: 'groove', color: 0xa88a58, color2: 0xfff3d2, renderOrder: 0 });
const glows = new Decals(scene, { count: 12, kind: 'glow', color: 0xffd9e8, additive: true, renderOrder: 3 });
const drops = new Particles(scene, { count: 700, additive: false });
const sparks = new Particles(scene, { count: 260, additive: true });

// ======================================================================
// 地面の高さ・水か砂か
// ======================================================================
const GY = { y: 0, water: false };
function groundY(x, z) {
  if (Math.abs(x) <= 8.5 && z >= 5.3 && z <= 9.9) { GY.y = 0.11; GY.water = true; return GY; }
  if (x * x + z * z >= 8.9 * 8.9) { GY.y = 0.11; GY.water = true; return GY; }
  GY.y = 0; GY.water = false; return GY;
}
function onSand(x, z) { return !groundY(x, z).water && x * x + z * z < 8.6 * 8.6; }

// ======================================================================
// 状態
// ======================================================================
const NAMES = ['Ground', 'Sea', 'Dock', 'LighthouseBody', 'LighthouseRoof', 'Lamp', 'LightBeam',
  'Boat_1', 'Boat_2', 'Boat_3', 'Buoy_1', 'Buoy_2', 'Shell_1', 'Shell_2', 'Shell_3', 'Shell_4', 'Shell_5',
  'Starfish_1', 'Starfish_2', 'Tree_1', 'Tree_2', 'Tree_3', 'Cloud_1', 'Cloud_2', 'Cloud_3', 'Rocks', 'Seaweed'];
const NAMESET = new Set([...NAMES, 'Ocean']);
const N = {};
let root = null;
let ready = false;
const boats = [], buoys = [], shells = [], stars = [], trees = [], clouds = [];
let lampMat = null, beamNode = null, beamU = null, dock = null, weedU = null;

const lh = { active: false, t: 0, end: 0, offPlayed: false, target: new THREE.Vector3(), frozen: false, flash: 0, idle: 0 };
let dusk = 0;
let rain = null;
const beachState = { phase: 0.3, period: 7, maxR: 0.9, reach: 0, wetReach: 0.6, wet: 0.6, peaked: false, n: 0 };

// ======================================================================
// GLB 読み込み
// ======================================================================
const loader = new GLTFLoader();
loader.load('./assets/scene.glb', (gltf) => {
  root = gltf.scene;
  scene.add(root);
  for (const n of NAMES) N[n] = root.getObjectByName(n);
  setupScene();
  ready = true;
  window.D08.ready = true;
  document.getElementById('loading').classList.add('hide');
  setTimeout(() => document.getElementById('loading').remove(), 1500);
}, undefined, (err) => { console.error(err); });

function eachMesh(o, fn) { o.traverse((c) => { if (c.isMesh) fn(c); }); }

// GLB のヒトデは腕が5本とも同じ向き（平行）に並んでいるので、読み込み時に放射状へ並べ直す（三角形数はそのまま）
function fixStarfish(mesh) {
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  const arms = [];
  for (let k = 0; k < 5; k++) {
    const a = THREE.MathUtils.degToRad(k * 72);
    arms.push({ cx: Math.cos(a) * 0.17, cz: -Math.sin(a) * 0.17, beta: Math.atan2(Math.cos(a), -Math.sin(a)) });
  }
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // 中心の円盤（ico 半径0.13, 高さ方向 0.5 倍）
    const dc = Math.hypot(v.x, (v.y - 0.06) / 0.5, v.z);
    if (Math.abs(dc - 0.13) < 0.02) continue;
    let best = 0, bestErr = 1e9;
    for (let k = 0; k < 5; k++) {
      const A = arms[k];
      const rz = v.z - A.cz;
      if (rz < -0.24 || rz > 0.24) continue;
      const expected = lerp(0.10, 0.02, (rz + 0.21) / 0.42);
      const d = Math.hypot(v.x - A.cx, v.y - 0.05);
      const err = Math.abs(d - expected);
      if (err < bestErr) { bestErr = err; best = k; }
    }
    const A = arms[best];
    const lx = v.x - A.cx, ly = (v.y - 0.05) * 0.55, lz = (v.z - A.cz) + 0.21 + 0.05;
    const cb = Math.cos(A.beta), sb = Math.sin(A.beta);
    pos.setXYZ(i, lx * cb + lz * sb, ly + 0.045, -lx * sb + lz * cb);
  }
  pos.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.computeBoundingBox();
}

// GLB の船首（四角すい）は上向きに立っているので、前（+X）へ向けて船体の高さに合わせる（三角形数はそのまま）
function fixBow(mesh) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    if (Math.abs(Math.abs(x) - 0.675) < 1e-3) continue; // 船体の箱
    const dx = x - 0.88, dy = y - 0.16;
    p.setXY(i, 0.88 + dy, 0.16 - dx * 0.58);
  }
  p.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.computeBoundingBox();
}

function smoothNormals(mesh, angle) {
  const g = toCreasedNormals(mesh.geometry, angle);
  mesh.geometry.dispose();
  mesh.geometry = g;
}

function setupScene() {
  // --- 共通：マテリアルを個別にして、影の設定 ---
  const CAST = /^(LighthouseBody|LighthouseRoof|Boat_|Buoy_|Tree_|Dock|Rocks|Shell_|Starfish_)/;
  const RECV = /^(Ground|Dock|LighthouseBody|Boat_|Rocks|Tree_|Buoy_)/;
  for (const name of NAMES) {
    const node = N[name];
    if (!node) { console.warn('missing node', name); continue; }
    eachMesh(node, (m) => {
      m.material = m.material.clone();
      m.castShadow = CAST.test(name);
      m.receiveShadow = RECV.test(name);
    });
  }

  // --- 形の調整（三角形数は変えない） ---
  for (const k of [1, 2]) eachMesh(N['Starfish_' + k], (m) => { fixStarfish(m); smoothNormals(m, 1.25); });
  for (const k of [1, 2, 3]) eachMesh(N['Boat_' + k], (m) => { if (m.geometry.attributes.position.count === 48) fixBow(m); });
  const SMOOTH = { Lamp: Math.PI, Rocks: Math.PI, LighthouseBody: 0.7, LighthouseRoof: 0.7, Ground: 0.7 };
  for (let i = 1; i <= 5; i++) SMOOTH['Shell_' + i] = Math.PI;
  for (let i = 1; i <= 3; i++) { SMOOTH['Cloud_' + i] = Math.PI; SMOOTH['Tree_' + i] = 0.7; SMOOTH['Boat_' + i] = 0.5; }
  for (let i = 1; i <= 2; i++) SMOOTH['Buoy_' + i] = 0.7;
  for (const [name, ang] of Object.entries(SMOOTH)) eachMesh(N[name], (m) => smoothNormals(m, ang));

  // --- 質感 ---
  eachMesh(N.Ground, (m) => { m.material.roughness = 0.96; if (m.material.name === 'Sand') addSandGrain(m.material); });
  eachMesh(N.Dock, (m) => { if (m.material.name === 'ChestWood') addPlanks(m.material); });
  eachMesh(N.Boat_3, (m) => { if (m.material.name === 'Emerald') { m.material.emissiveIntensity = 0.18; m.material.roughness = 0.35; } });
  eachMesh(N.Boat_2, (m) => { if (m.material.name === 'Gold') { m.material.roughness = 0.38; m.material.metalness = 0.6; } });
  for (let i = 1; i <= 3; i++) {
    eachMesh(N['Cloud_' + i], (m) => {
      m.material.emissive = new THREE.Color(0xffffff);
      m.material.emissiveIntensity = 0.14;
      m.material.roughness = 1;
    });
  }

  // --- 海：GLB の Sea を波の出る水面に ---
  eachMesh(N.Sea, (m) => {
    if (m.material.name === 'Sea') {
      m.material = waterMat;
      m.receiveShadow = true;
    } else {
      // SeaLight（明るい帯の板）は水面シェーダーの波の模様に置きかえるので表示しない
      m.visible = false;
    }
  });

  // --- 灯台 ---
  eachMesh(N.Lamp, (m) => { lampMat = m.material; lampMat.emissiveIntensity = 0.35; lampMat.roughness = 0.15; });
  beamNode = N.LightBeam;
  const bm = makeBeamMaterial();
  beamU = bm.uniforms;
  eachMesh(beamNode, (m) => {
    // GLB の光の帯はランプ側が太いので、ランプ側を細く・海側を広くなるよう向きを入れかえる
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 3.6 - p.getZ(i));
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.geometry.computeBoundingSphere();
    m.material = bm.mat;
    m.renderOrder = 4;
    m.castShadow = false; m.receiveShadow = false;
    m.frustumCulled = false;
  });
  beamNode.rotation.order = 'YXZ';
  beamNode.visible = false;

  // --- 船 ---
  const BOAT_PATHS = [
    [[-0.6, 6.9], [0.7, 7.25], [2.4, 7.65], [4.6, 7.95], [7.2, 8.2], [10.3, 7.1], [12.8, 4.2], [13.8, -0.5], [12.7, -6.0],
      [8.8, -10.6], [2.5, -13.2], [-4.5, -12.8], [-10.3, -9.4], [-13.4, -4.0], [-13.6, 2.0], [-11.6, 7.0], [-8.2, 9.2],
      [-5.3, 8.7], [-3.4, 7.1], [-1.8, 6.75], [-0.6, 6.9]],
    [[4.9, 6.2], [6.2, 6.4], [8.2, 7.3], [11.2, 7.9], [14.6, 5.2], [16.3, -0.5], [15.2, -7.5], [10.8, -13.0], [3.5, -15.8],
      [-4.5, -15.6], [-11.5, -12.2], [-15.6, -5.8], [-16.2, 1.5], [-13.8, 7.8], [-8.5, 11.0], [-2.0, 11.4], [3.5, 10.8],
      [6.6, 9.3], [7.5, 7.4], [6.4, 6.3], [4.9, 6.2]],
    [[-4.6, 6.0], [-3.5, 6.45], [-3.6, 8.3], [-2.4, 9.3], [0.0, 9.9], [2.5, 10.0], [6.0, 9.7], [9.8, 8.8], [13.2, 5.6],
      [15.0, 0.0], [14.0, -6.8], [9.8, -12.0], [2.8, -14.6], [-4.8, -14.2], [-11.0, -10.8], [-14.6, -4.8], [-14.8, 2.2],
      [-12.4, 7.2], [-9.4, 8.4], [-7.0, 7.0], [-5.8, 6.1], [-4.6, 6.0]],
  ];
  for (let i = 1; i <= 3; i++) {
    const node = N['Boat_' + i];
    node.rotation.order = 'YXZ';
    const pts = BOAT_PATHS[i - 1].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    boats.push({
      i, node, home: node.position.clone(), scale: node.scale.x, curve, len: curve.getLength(),
      state: 'home', t: 0, s: 0, yaw: 0, yawRate: 0, phase: rand(0, TAU),
      wob: { x: 0, v: 0 }, wakeT: 0, pivot: null, lastYaw: 0, speed: 0,
    });
  }

  // --- ブイ ---
  for (let i = 1; i <= 2; i++) {
    const node = N['Buoy_' + i];
    buoys.push({ i, node, base: node.position.clone(), phase: rand(0, TAU), push: { x: 0, v: 0 }, tilt: { x: 0, v: 0 } });
  }
  // --- 貝がら ---
  for (let i = 1; i <= 5; i++) {
    const node = N['Shell_' + i];
    const mats = [];
    eachMesh(node, (m) => { m.material.emissive = new THREE.Color(0xffe4ef); m.material.emissiveIntensity = 0; mats.push(m.material); });
    shells.push({ i, node, base: node.position.clone(), rotY: rand(0, TAU), mats, glowT: 99, hopT: 99, glowDecal: null });
    node.rotation.y = shells[i - 1].rotY;
  }
  // --- ヒトデ ---
  for (let i = 1; i <= 2; i++) {
    const node = N['Starfish_' + i];
    stars.push({ i, node, pos: node.position.clone(), rot: rand(0, TAU), phase: rand(0, TAU), wigT: 99, crawl: null, trailD: 0, lastTrail: null });
  }
  // --- 木 ---
  for (let i = 1; i <= 3; i++) {
    const node = N['Tree_' + i];
    trees.push({ i, node, phase: rand(0, TAU), sx: { x: 0, v: 0 }, sz: { x: 0, v: 0 } });
  }
  // --- 雲 ---
  const puffTex = makePuffTexture();
  for (let i = 1; i <= 3; i++) {
    const node = N['Cloud_' + i];
    const mats = [];
    eachMesh(node, (m) => mats.push(m.material));
    // ふちのぼかし（雲本体のうしろに見えるやわらかい白）
    const puffs = [];
    for (const [x, y, sx, sy] of [[-0.6, 0.02, 1.5, 1.0], [0, 0.1, 1.9, 1.25], [0.6, 0.05, 1.5, 1.0]]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
      sp.position.set(x, y, 0);
      sp.scale.set(sx, sy, 1);
      sp.raycast = () => {};
      sp.renderOrder = 1;
      node.add(sp);
      puffs.push(sp.material);
    }
    mats.push(...puffs);
    clouds.push({
      i, node, base: node.position.clone(), target: node.position.clone(), scale: node.scale.x,
      phase: rand(0, TAU), jig: { x: 0, v: 0 }, dark: 0, mats, dragging: false,
    });
  }
  // --- 桟橋 ---
  dock = { node: N.Dock, base: N.Dock.position.clone(), dip: { x: 0, v: 0 } };

  // --- 海藻：頂点シェーダーでゆらゆら ---
  weedU = { uTime: U.uTime, uImp: { value: 0 }, uImpC: { value: new THREE.Vector2() }, uImpR: { value: 0 } };
  eachMesh(N.Seaweed, (m) => {
    m.castShadow = false;
    m.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, weedU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uImp; uniform vec2 uImpC; uniform float uImpR;')
        .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
          {
            float hh = clamp(transformed.y / 0.42, 0.0, 1.0); hh *= hh;
            vec2 w = transformed.xz;
            float ring = length(w - uImpC) - uImpR;
            float imp = uImp * exp(-ring * ring * 1.2);
            float sw = sin(uTime * 1.5 + w.x * 0.9 + w.y * 1.3) * (0.06 + imp) + sin(uTime * 2.6 + w.x * 2.3) * 0.015;
            transformed.x += sw * hh;
            transformed.z += sw * 0.45 * hh;
          }`);
    };
  });

  // 当たり判定用：小さいものは画面上で近ければ拾う
  onResize();
}

// ======================================================================
// カメラ
// ======================================================================
const CAM = { target: new THREE.Vector3(0.4, 1.1, 1.6), pitch: THREE.MathUtils.degToRad(22.5), dist: 24, fov: 46, needW: 20.5, needH: 14 };
{
  const q = new URLSearchParams(location.search);
  if (q.has('pitch')) CAM.pitch = THREE.MathUtils.degToRad(+q.get('pitch'));
  if (q.has('fov')) CAM.fov = +q.get('fov');
  if (q.has('ty')) CAM.target.y = +q.get('ty');
  if (q.has('tz')) CAM.target.z = +q.get('tz');
  if (q.has('w')) CAM.needW = +q.get('w');
}
let introT = 0;
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = CAM.fov;
  const tv = Math.tan(THREE.MathUtils.degToRad(CAM.fov / 2));
  const needW = CAM.needW, needH = CAM.needH;
  CAM.dist = Math.max((needW / 2) / (tv * camera.aspect), (needH / 2) / tv);
  camera.updateProjectionMatrix();
  const db = renderer.getDrawingBufferSize(new THREE.Vector2());
  const sc = db.y / (2 * tv);
  drops.uScale.value = sc; sparks.uScale.value = sc;
}
window.addEventListener('resize', onResize);
onResize();

function placeCamera(t) {
  const ip = 1 - sm(introT, 0, 4.5);
  const pitch = CAM.pitch + ip * 0.16 + Math.sin(t * 0.045) * 0.008;
  const yaw = Math.sin(t * 0.031) * 0.03 + ip * -0.08;
  const d = CAM.dist * (1 + ip * 0.22);
  const T = CAM.target;
  camera.position.set(T.x + d * Math.cos(pitch) * Math.sin(yaw), T.y + d * Math.sin(pitch), T.z + d * Math.cos(pitch) * Math.cos(yaw));
  camera.lookAt(T);
}

// ======================================================================
// できごとの順番係（刺激は一度にひとつ・あいだに間をおく）
// ======================================================================
const director = { focus: null, queued: null, gapUntil: 0, lastEnd: 0, bigCount: 0, autoIdx: 0 };
let clockT = 0;
let lastInput = -100;

function request(key, kind, startFn, ackFn) {
  const t = clockT;
  const f = director.focus;
  if (f && f.key === key) {
    const d = startFn(true);
    f.until = Math.max(f.until, t + d);
    return;
  }
  if (!f && t >= director.gapUntil && !director.queued) { begin(key, kind, startFn); return; }
  if (ackFn) ackFn();
  director.queued = { key, kind, startFn };
}
function begin(key, kind, fn) {
  const d = fn(false);
  director.focus = { key, kind, until: clockT + d };
  if (kind === 'big') director.bigCount++;
}
function updateDirector() {
  const t = clockT;
  const f = director.focus;
  if (f && t >= f.until) {
    director.focus = null;
    director.gapUntil = t + (f.kind === 'big' ? 1.3 : 0.55);
    director.lastEnd = t;
  }
  if (director.focus || t < director.gapUntil) return;
  if (director.queued) { const q = director.queued; director.queued = null; begin(q.key, q.kind, q.startFn); return; }
  // はじめの大きな変化（60秒以内に必ず）：6.5秒たったら灯台がともる
  if (director.bigCount === 0) { if (t > 6.5) reqLighthouse(); return; }
  // 放っておいても、ときどき何かが起こる
  if (t - lastInput > 8 && t - director.lastEnd > 5.5) autoEvent();
}

const AUTO = ['boat', 'shell', 'lighthouse', 'buoy', 'rain', 'starfish', 'boat', 'tree', 'lighthouse', 'shell', 'rain', 'dock', 'buoy', 'starfish'];
function autoEvent() {
  const k = AUTO[director.autoIdx % AUTO.length];
  director.autoIdx++;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  switch (k) {
    case 'boat': {
      const home = boats.filter((b) => b.state === 'home');
      if (home.length && !boats.some((b) => b.state === 'out')) reqBoat(pick(home)); else reqBuoy(pick(buoys));
      break;
    }
    case 'shell': reqShell(pick(shells)); break;
    case 'lighthouse': reqLighthouse(); break;
    case 'buoy': reqBuoy(pick(buoys)); break;
    case 'rain': reqRain(pick(clouds)); break;
    case 'starfish': reqStar(pick(stars)); break;
    case 'tree': reqTree(pick(trees)); break;
    case 'dock': reqDock(); break;
  }
}

// ======================================================================
// 小さな道具
// ======================================================================
function kick(s, v) { s.v += v; }
function spring(s, k, c, dt) { s.v += (-s.x * k - s.v * c) * dt; s.x += s.v * dt; }
const waterY = (x, z) => groundY(x, z).y;

function rippleAt(x, z, { s0 = 0.1, s1 = 1.4, life = 1.6, a0 = 0.7, delay = 0 } = {}) {
  ripples.spawn({ x, y: waterY(x, z) + 0.008, z, s0, s1, life, a0, delay });
}
function splashDrops(x, z, n = 10, power = 1, color = 0xdff6ff) {
  const y = waterY(x, z) + 0.05;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(0.4, 1.2) * power;
    drops.spawn({ x, y, z, vx: Math.cos(a) * sp, vy: rand(1.8, 3.2) * power, vz: Math.sin(a) * sp,
      life: 1.6, size: rand(0.05, 0.09), color, shape: 0, gravity: 9, land: 4, alpha: 0.95 });
  }
}
function sandPuff(x, z, n = 14, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(0.3, 1.1) * power;
    drops.spawn({ x, y: 0.05, z, vx: Math.cos(a) * sp, vy: rand(1.2, 2.4) * power, vz: Math.sin(a) * sp,
      life: 3.5, size: rand(0.035, 0.06), color: Math.random() < 0.5 ? 0xe9cf98 : 0xd6b67a, shape: 0, gravity: 9, land: 2, alpha: 1 });
  }
}
function sparkle(x, y, z, n = 10, spread = 0.35, color = 0xfff6d8, up = 0.8) {
  for (let i = 0; i < n; i++) {
    sparks.spawn({ x: x + rand(-spread, spread), y: y + rand(0, spread * 0.6), z: z + rand(-spread, spread),
      vx: rand(-0.15, 0.15), vy: rand(0.2, 1) * up, vz: rand(-0.15, 0.15),
      life: rand(0.8, 1.5), size: rand(0.12, 0.22), color, shape: 2, gravity: 0, drag: 1.5, land: 0, alpha: 0.9 });
  }
}

// パーティクルが着地したとき：水なら波紋、砂ならぬれ跡
function onLand(kind, x, z, water, i, blockedHit) {
  if (kind === 1) { // 雨つぶ
    if (blockedHit) { if (Math.random() < 0.4) sparks.spawn({ x, y: 0.2, z, life: 0.2, size: 0.05, shape: 0, gravity: 0, alpha: 0 }); return; }
    if (water) ripples.spawn({ x, y: waterY(x, z) + 0.008, z, s0: 0.04, s1: rand(0.35, 0.6), life: 0.9, a0: 0.55 });
    else wets.spawn({ x, y: 0.004, z, s0: rand(0.14, 0.2), s1: rand(0.26, 0.38), life: rand(11, 15), hold: 0.4, a0: 0.62, fadeIn: 0.02 });
  } else if (kind === 4) { // しぶき
    if (water) ripples.spawn({ x, y: waterY(x, z) + 0.008, z, s0: 0.03, s1: 0.3, life: 0.7, a0: 0.45 });
    else wets.spawn({ x, y: 0.004, z, s0: 0.06, s1: 0.12, life: 6, hold: 0.3, a0: 0.5 });
  }
}
// 雨つぶが灯台や木の中を通り抜けない
function blocked(x, y, z) {
  const dx = x + 3.4, dz = z + 2.8;
  if (y < 4.6 && dx * dx + dz * dz < 0.85 * 0.85) return true;
  for (const tr of trees) {
    const p = tr.node.position, s = tr.node.scale.x;
    const h = 2.95 * s;
    if (y < h) {
      const r = 0.95 * s * (1 - Math.max(0, y - 0.8 * s) / (h - 0.8 * s));
      const ex = x - p.x, ez = z - p.z;
      if (ex * ex + ez * ez < r * r) return true;
    }
  }
  if (x > 2.05 && x < 3.55 && z > 2.5 && z < 6.7 && y < 0.36) return true;
  return false;
}

// ======================================================================
// できごと
// ======================================================================
// ---- 灯台 ----
function reqLighthouse() {
  request('lighthouse', 'big', (again) => {
    if (lh.active && !lh.offPlayed) {
      lh.end = Math.min(lh.end + 2.5, lh.t + 8);
      lh.flash = 1;
      SND.twinkle();
      return lh.end - lh.t + 1;
    }
    lh.active = true; lh.t = 0; lh.end = 8.8; lh.offPlayed = false; lh.frozen = false; lh.flash = 1;
    SND.lighthouseOn();
    return 10;
  }, () => { lh.flash = 0.6; SND.twinkle(); });
}
const tmpV = new THREE.Vector3();
function updateLighthouse(dt, t) {
  let on = 0, beam = 0, duskT = 0;
  lh.flash = Math.max(0, lh.flash - dt * 1.5);
  if (lh.active) {
    lh.t += dt;
    const a = lh.t, E = lh.end;
    on = sm(a, 0, 0.8) * (1 - sm(a, E, E + 1.0));
    beam = sm(a, 0.5, 1.8) * (1 - sm(a, E - 1.3, E));
    duskT = 0.62 * sm(a, 0, 1.8) * (1 - sm(a, E - 0.6, E + 2.2));
    if (a >= E && !lh.offPlayed) { lh.offPlayed = true; SND.lighthouseOff(); }
    if (a > E + 2.4) lh.active = false;
    // 光の帯が海をなでるように左右へ動く
    if (!lh.frozen) {
      const tau = Math.max(0, a - 1.8);
      const w = (1.5 * Math.PI) / 6.0;
      lh.target.set(-7.2 * Math.cos(w * tau), 0.11, 7.7 + 0.9 * Math.sin(2 * w * tau));
      if (a > E - 1.3) lh.frozen = true;
    }
  }
  // ランプのやさしい呼吸（消えている時もガラスが少し光る＝さわってみたくなる）
  lh.idle += dt;
  const invite = (lh.active || director.focus) ? 0 : Math.pow(Math.max(0, Math.sin(lh.idle * 0.7)), 16) * 0.8;
  if (lampMat) lampMat.emissiveIntensity = 0.35 + invite + on * 4.2 + lh.flash * 2.5;
  lampLight.intensity = on * 22 + lh.flash * 8;
  halo.material.opacity = Math.min(1, on * 0.95 + invite * 0.35 + lh.flash * 0.6);
  halo.scale.setScalar(0.6 + on * (2.4 + 0.25 * Math.sin(t * 3)) + invite * 0.6 + lh.flash * 1.2);
  dusk += (duskT - dusk) * Math.min(1, dt * 2.5);

  if (beamNode) {
    beamNode.visible = beam > 0.002;
    if (beamNode.visible) {
      tmpV.copy(lh.target).sub(LAMP);
      const dist = tmpV.length();
      beamNode.rotation.y = Math.atan2(tmpV.x, tmpV.z);
      beamNode.rotation.x = Math.atan2(-tmpV.y, Math.hypot(tmpV.x, tmpV.z));
      const len = dist * 0.97 * (0.15 + 0.85 * sm(beam, 0, 1));
      beamNode.scale.set(1.15, 1.15, len / 3.6);
      beamU.uK.value = beam;
    }
    U.uPool.value.set(lh.target.x, lh.target.z);
    U.uPoolK.value = beam * sm(beam, 0.6, 1.0) * 1.0;
    if (beam > 0.8 && Math.random() < dt * 9) {
      sparks.spawn({ x: lh.target.x + rand(-1.2, 1.2), y: 0.16, z: lh.target.z + rand(-0.9, 0.9), life: rand(0.4, 0.8),
        size: rand(0.14, 0.24), color: 0xfff1c4, shape: 2, gravity: 0, alpha: 0.9 });
    }
  }
}

// ---- 船 ----
function reqBoat(b) {
  if (b.state !== 'home') { // 海に出ている船：ぽっと鳴らすだけ
    b.wob.v += 1.2; SND.tootShort();
    return;
  }
  request('boat' + b.i, 'big', (again) => {
    if (again || b.state !== 'home') { b.wob.v += 1.0; SND.tootShort(); return 1; }
    b.state = 'leaving'; b.t = 0; b.s = 0;
    b.wob.v += 2.2;
    SND.toot();
    rippleAt(b.home.x, b.home.z, { s1: 2.0, life: 2.0, a0: 0.6 });
    rippleAt(b.home.x, b.home.z, { s1: 1.4, life: 1.6, a0: 0.5, delay: 0.3 });
    return 5.5;
  }, () => { b.wob.v += 1.4; });
}
// 港の近くではゆっくり（出航・帰港がよく見える）、沖ではすいすい
function boatSpeed(b) {
  const L = b.len, s = b.s;
  const start = sm(b.t, 0.5, 3.0);
  const far = sm(s, 5, 16) * sm(L - s, 5, 16);
  const end = 0.12 + 0.88 * sm(L - s, 0, 3.2);
  return (1.8 + 3.6 * far) * start * end;
}
const bp = new THREE.Vector3(), bt = new THREE.Vector3();
function updateBoats(dt, t) {
  for (const b of boats) {
    spring(b.wob, 14, 2.2, dt);
    const bob = Math.sin(t * 1.4 + b.phase) * 0.035;
    const roll = Math.sin(t * 1.1 + b.phase) * 0.05 + b.wob.x * 0.22;
    const pitch = Math.sin(t * 0.9 + b.phase * 1.7) * 0.03 + b.wob.x * 0.08;
    const n = b.node;
    if (b.state === 'home') {
      n.position.set(b.home.x, b.home.y - 0.06 + bob, b.home.z);
      n.rotation.set(roll, 0, pitch);
      continue;
    }
    if (b.state === 'pivot') {
      b.pivot.t += dt;
      const k = sm(b.pivot.t, 0, b.pivot.dur);
      const yaw = b.pivot.from + (b.pivot.to - b.pivot.from) * k;
      n.position.set(b.home.x, b.home.y - 0.06 + bob, b.home.z);
      n.rotation.set(roll + Math.sin(k * Math.PI) * 0.06, yaw, pitch);
      if (b.pivot.t > b.pivot.dur + 0.2) { b.state = 'home'; }
      continue;
    }
    // 'leaving' → 海を一周してもどる
    b.t += dt;
    const sPrev = b.s;
    b.s = Math.min(b.len, b.s + boatSpeed(b) * dt);
    const u = clamp(b.s / b.len, 0, 1);
    b.curve.getPointAt(u, bp);
    b.curve.getTangentAt(Math.min(u, 0.9999), bt);
    const yaw = Math.atan2(-bt.z, bt.x);
    let dy = yaw - b.lastYaw;
    while (dy > Math.PI) dy -= TAU;
    while (dy < -Math.PI) dy += TAU;
    b.yawRate += ((dt > 0 ? dy / dt : 0) - b.yawRate) * Math.min(1, dt * 4);
    b.lastYaw = yaw;
    const speed = dt > 0 ? (b.s - sPrev) / dt : 0;
    b.speed = speed;
    const lean = clamp(-b.yawRate * speed * 0.03, -0.18, 0.18);
    n.position.set(bp.x, b.home.y - 0.06 + bob * 1.2, bp.z);
    n.rotation.set(roll + lean, yaw, pitch - Math.min(speed, 5) * 0.012);
    // 航跡：白い泡が広がって消える
    b.wakeT += dt;
    if (speed > 0.4 && b.wakeT > 0.07) {
      b.wakeT = 0;
      const sx = bp.x - bt.x * 0.75 * b.scale, sz = bp.z - bt.z * 0.75 * b.scale;
      const side = (Math.random() < 0.5 ? -1 : 1) * 0.16 * b.scale;
      foams.spawn({ x: sx - bt.z * side, y: waterY(sx, sz) + 0.01, z: sz + bt.x * side,
        s0: 0.25 * b.scale, s1: 1.25 * b.scale, life: 3.4, a0: 0.62, fadeIn: 0.05, rot: rand(0, TAU) });
      if (Math.random() < 0.25) {
        const fx = bp.x + bt.x * 0.95 * b.scale, fz = bp.z + bt.z * 0.95 * b.scale;
        drops.spawn({ x: fx, y: waterY(fx, fz) + 0.08, z: fz, vx: -bt.z * rand(-0.8, 0.8), vy: rand(0.8, 1.5), vz: bt.x * rand(-0.8, 0.8),
          life: 1, size: 0.05, color: 0xe8f8ff, shape: 0, gravity: 9, land: 4, alpha: 0.9 });
      }
    }
    if (b.s >= b.len - 0.02) {
      // 帰ってきた：ゆらっとして、向きが逆ならくるっと回る
      b.wob.v += 1.6;
      rippleAt(b.home.x, b.home.z, { s1: 1.8, life: 1.8, a0: 0.55 });
      if (!director.focus) SND.tootShort();
      const homeYaw = 0;
      let diff = homeYaw - yaw;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      b.state = 'pivot';
      b.pivot = { t: 0, from: yaw, to: yaw + diff, dur: 0.8 + 1.8 * Math.abs(diff) / Math.PI };
    }
  }
}

// ---- ブイ ----
function reqBuoy(b) {
  request('buoy' + b.i, 'small', () => {
    kick(b.push, -1.6); kick(b.tilt, rand(-1.5, 1.5));
    SND.bell(b.i === 1 ? 1 : 1.19);
    const p = b.base;
    splashDrops(p.x, p.z, 14, 1.1);
    rippleAt(p.x, p.z, { s1: 2.0, life: 2.0, a0: 0.75 });
    rippleAt(p.x, p.z, { s1: 1.5, life: 1.8, a0: 0.6, delay: 0.35 });
    rippleAt(p.x, p.z, { s1: 1.1, life: 1.6, a0: 0.5, delay: 0.7 });
    return 2.2;
  }, () => { kick(b.tilt, 0.6); });
}
function updateBuoys(dt, t) {
  for (const b of buoys) {
    spring(b.push, 18, 2.4, dt);
    spring(b.tilt, 12, 1.8, dt);
    const n = b.node;
    n.position.set(b.base.x, b.base.y - 0.02 + Math.sin(t * 1.7 + b.phase) * 0.045 + b.push.x * 0.25, b.base.z);
    n.rotation.set(Math.sin(t * 1.1 + b.phase * 1.3) * 0.07 + b.tilt.x * 0.18, 0, Math.sin(t * 1.3 + b.phase) * 0.08 + b.tilt.x * 0.1);
  }
}

// ---- 貝がら ----
function reqShell(s) {
  request('shell' + s.i, 'small', () => {
    s.glowT = 0; s.hopT = 0;
    SND.chime(s.i - 1);
    sparkle(s.base.x, 0.12, s.base.z, 12, 0.28, 0xfff0f6, 1);
    if (!s.glowDecal || !s.glowDecal.live) {
      s.glowDecal = glows.spawn({ x: s.base.x, y: 0.02, z: s.base.z, s0: 1.4, s1: 1.4, life: 6, hold: 0.15, a0: 0.75, fadeIn: 0.05 });
    } else { s.glowDecal.age = 0; }
    return 2.0;
  }, () => { s.hopT = 0.25; });
}
let shellGlintT = 0;
function updateShells(dt) {
  shellGlintT += dt;
  if (shellGlintT > 6.5) { // ときどき、どれかがキラッ
    shellGlintT = 0;
    const s = shells[Math.floor(Math.random() * shells.length)];
    sparks.spawn({ x: s.base.x, y: 0.14, z: s.base.z, life: 0.7, size: 0.22, color: 0xffffff, shape: 2, gravity: 0, alpha: 0.8 });
  }
  for (const s of shells) {
    s.glowT += dt; s.hopT += dt;
    const g = sm(s.glowT, 0, 0.25) * (1 - sm(s.glowT, 1.0, 5.5));
    for (const m of s.mats) m.emissiveIntensity = g * 1.5;
    const h = s.hopT < 0.55 ? Math.sin(Math.PI * s.hopT / 0.55) * 0.16 : 0;
    s.node.position.y = s.base.y + h;
    s.node.rotation.set(h * 1.2, s.rotY + (s.hopT < 0.55 ? s.hopT * 3 : 0.55 * 3) * (s.glowT < 99 ? 1 : 0), 0);
  }
}

// ---- ヒトデ ----
function reqStar(s) {
  request('star' + s.i, 'small', () => {
    s.wigT = 0;
    SND.pop(s.i);
    // すこし歩く先（砂の上だけ）
    let to = null;
    for (let k = 0; k < 12; k++) {
      const a = rand(0, TAU), d = rand(0.6, 0.9);
      const x = s.pos.x + Math.cos(a) * d, z = s.pos.z + Math.sin(a) * d;
      if (onSand(x, z) && z < 4.6 && Math.hypot(x + 3.4, z + 2.8) > 1.4 && !(x > 1.8 && x < 3.8 && z > 2.2)) { to = new THREE.Vector3(x, 0, z); break; }
    }
    if (to) s.crawl = { from: s.pos.clone(), to, t: -1.0, dur: 3.2, rot0: s.rot, rot1: s.rot + rand(-0.8, 0.8) };
    return 2.6;
  }, () => { s.wigT = 0.9; });
}
function updateStars(dt, t) {
  for (const s of stars) {
    s.wigT += dt;
    const w = s.wigT < 1.4 ? Math.sin(s.wigT * 13) * (1 - s.wigT / 1.4) : 0;
    if (s.crawl) {
      const c = s.crawl;
      c.t += dt;
      const k = sm(c.t, 0, c.dur);
      const prev = s.pos.clone();
      s.pos.lerpVectors(c.from, c.to, k);
      s.rot = lerp(c.rot0, c.rot1, k);
      s.trailD += prev.distanceTo(s.pos);
      if (s.trailD > 0.05) { // 砂に小さな跡（腕の先が砂をなでた跡）
        s.trailD = 0;
        for (const side of [-1, 1]) {
          const ox = -Math.sin(s.rot) * 0.12 * side, oz = -Math.cos(s.rot) * 0.12 * side;
          grooves.spawn({ x: s.pos.x + ox + rand(-0.03, 0.03), y: 0.005, z: s.pos.z + oz + rand(-0.03, 0.03), s0: 0.15, s1: 0.15, life: 18, hold: 0.5, a0: 0.85, fadeIn: 0.1 });
        }
      }
      if (c.t > c.dur) s.crawl = null;
    }
    const n = s.node;
    const walk = s.crawl && s.crawl.t > 0 ? Math.sin(s.crawl.t * 9) : 0;
    n.position.set(s.pos.x, s.pos.y + Math.abs(w) * 0.05, s.pos.z);
    n.rotation.set(walk * 0.04, s.rot + Math.sin(t * 0.55 + s.phase) * 0.07 + w * 0.35 + walk * 0.05, w * 0.12);
    const sc = 1 + Math.abs(w) * 0.12;
    n.scale.set(sc, 1, sc);
  }
}

// ---- 木 ----
function reqTree(tr) {
  request('tree' + tr.i, 'small', () => {
    const a = rand(0, TAU);
    kick(tr.sx, Math.cos(a) * 0.9); kick(tr.sz, Math.sin(a) * 0.9);
    SND.rustle();
    const p = tr.node.position, s = tr.node.scale.x;
    for (let i = 0; i < 9; i++) {
      const r = rand(0.2, 0.8) * s, aa = rand(0, TAU);
      drops.spawn({ x: p.x + Math.cos(aa) * r, y: rand(1.2, 2.4) * s, z: p.z + Math.sin(aa) * r, vx: rand(-0.3, 0.3), vy: rand(-0.2, 0.3), vz: rand(-0.3, 0.3),
        life: 9, size: rand(0.1, 0.14), color: Math.random() < 0.5 ? 0x3f8a38 : 0x8a6a3a, shape: 3, gravity: 1.2, drag: 2.2, land: 3, alpha: 1 });
    }
    return 1.8;
  }, () => { kick(tr.sx, 0.3); });
}
function updateTrees(dt, t) {
  for (const tr of trees) {
    spring(tr.sx, 9, 1.4, dt); spring(tr.sz, 9, 1.4, dt);
    const breeze = Math.sin(t * 0.8 + tr.phase) * 0.012 + Math.sin(t * 1.9 + tr.phase) * 0.005;
    tr.node.rotation.set(tr.sz.x * 0.12, 0, breeze + tr.sx.x * 0.12);
  }
}

// ---- 雲と雨と虹 ----
function reqRain(c) {
  request('rain' + c.i, 'big', (again) => {
    kick(c.jig, 2.5); SND.squish();
    if (again || rain) return 1;
    rain = { c, t: 0, soundOn: false, bowChime: false };
    return 12.5;
  }, () => { kick(c.jig, 1.6); SND.squish(); });
}
let surfT = 0;
function updateClouds(dt, t) {
  for (const c of clouds) {
    spring(c.jig, 16, 2.0, dt);
    if (!c.dragging) { // ゆらゆら
      c.target.x = c.base.x + Math.sin(t * 0.07 + c.phase) * 1.3;
      c.target.z = c.base.z + Math.sin(t * 0.05 + c.phase * 2) * 0.4;
    }
    const n = c.node;
    n.position.x += (c.target.x - n.position.x) * Math.min(1, dt * (c.dragging ? 10 : 1.5));
    n.position.z += (c.target.z - n.position.z) * Math.min(1, dt * (c.dragging ? 10 : 1.5));
    n.position.y = c.base.y + Math.sin(t * 0.35 + c.phase) * 0.1;
    const br = 1 + Math.sin(t * 0.5 + c.phase) * 0.02;
    const j = c.jig.x * 0.12;
    n.scale.set(c.scale * br * (1 + j * 0.6), c.scale * br * (1 - j), c.scale * br * (1 + j * 0.6));
    const dark = rain && rain.c === c ? sm(rain.t, 0, 1.0) * (1 - sm(rain.t, 5.8, 7.4)) : 0;
    c.dark = dark;
    for (const m of c.mats) {
      m.color.setRGB(1 - dark * 0.5, 1 - dark * 0.45, 1 - dark * 0.34);
      if (m.isMeshStandardMaterial) m.emissiveIntensity = 0.14 * (1 - dark * 0.8);
    }
  }
  let bowA = 0;
  if (rain) {
    rain.t += dt;
    const r = rain, c = r.c, p = c.node.position;
    if (r.t > 0.7 && !r.soundOn) { r.soundOn = true; SND.rain(5.4); }
    if (r.t > 0.7 && r.t < 5.9) {
      const rate = 85 * sm(r.t, 0.7, 1.5) * (1 - sm(r.t, 5.2, 5.9));
      let n = rate * dt;
      while (n > 0) {
        if (Math.random() < n) {
          const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * 1.3 * c.scale;
          drops.spawn({ x: p.x + Math.cos(a) * rr * 1.3, y: p.y - 0.35 - Math.random() * 0.3, z: p.z + Math.sin(a) * rr * 0.75,
            vx: 0.25, vy: -8.5, vz: 0, life: 2, size: rand(0.3, 0.42), color: 0xf2f9ff, shape: 1, gravity: 2, land: 1, alpha: 0.95 });
        }
        n -= 1;
      }
    }
    if (r.t > 7.0 && !r.bowChime) { r.bowChime = true; SND.rainbow(); }
    bowA = sm(r.t, 7.0, 8.8) * (1 - sm(r.t, 11.8, 14.0));
    if (r.t > 14.2) rain = null;
  }
  rainbow.uniforms.uA.value = bowA;
  rainbow.mesh.visible = bowA > 0.002;
}

// ---- 桟橋・海藻・岩 ----
function reqDock() {
  request('dock', 'small', () => {
    kick(dock.dip, -0.9); SND.knock(150);
    for (const x of [2.2, 3.4]) rippleAt(x, 6.4, { s1: 1.3, life: 1.6, a0: 0.6 });
    rippleAt(2.8, 6.75, { s1: 1.8, life: 1.9, a0: 0.5, delay: 0.25 });
    return 1.3;
  });
}
function reqWeed(p) {
  request('weed', 'small', (again) => {
    weedU.uImp.value = 0.3; weedU.uImpC.value.set(p.x, p.z); weedU.uImpR.value = 0;
    SND.swish();
    return 1.5;
  });
}
function reqRock(p) {
  request('rock', 'small', () => { SND.knock(300); sandPuff(p.x, p.z, 8, 0.7); return 0.7; });
}

// ---- 海をさわる・砂をさわる（すぐ反応する） ----
let plipT = 0, scratchT = 0;
function touchWater(p, strong = true) {
  if (strong) {
    SND.splash(1);
    rippleAt(p.x, p.z, { s1: 2.0, life: 2.0, a0: 0.8 });
    rippleAt(p.x, p.z, { s1: 1.4, life: 1.8, a0: 0.6, delay: 0.25 });
    rippleAt(p.x, p.z, { s1: 0.9, life: 1.5, a0: 0.45, delay: 0.5 });
    splashDrops(p.x, p.z, 12, 1);
  } else {
    rippleAt(p.x, p.z, { s0: 0.1, s1: 1.1, life: 1.5, a0: 0.6 });
    if (clockT - plipT > 0.16) { plipT = clockT; SND.plip(rand(0.85, 1.2)); }
    if (Math.random() < 0.3) splashDrops(p.x, p.z, 2, 0.6);
  }
}
function touchSand(p, strong = true) {
  if (strong) {
    SND.sand();
    sandPuff(p.x, p.z, 14, 1);
    grooves.spawn({ x: p.x, y: 0.005, z: p.z, s0: 0.3, s1: 0.36, life: 16, hold: 0.55, a0: 0.9, fadeIn: 0.05 });
  } else {
    grooves.spawn({ x: p.x, y: 0.005, z: p.z, s0: 0.24, s1: 0.24, life: 22, hold: 0.6, a0: 0.85, fadeIn: 0.03 });
    if (clockT - scratchT > 0.09) { scratchT = clockT; SND.sandScratch(); }
    if (Math.random() < 0.25) sandPuff(p.x, p.z, 2, 0.5);
  }
}

// ---- 波打ち際 ----
function updateBeach(dt) {
  const B = beachState;
  B.phase += dt / B.period;
  if (B.phase >= 1) {
    B.phase -= 1; B.n++;
    B.maxR = B.n % 4 === 3 ? rand(1.25, 1.4) : rand(0.55, 1.05);
    B.period = rand(6.2, 7.8);
    B.peaked = false;
  }
  const p = B.phase;
  if (p < 0.42) B.reach = B.maxR * Math.sin((p / 0.42) * Math.PI / 2);
  else B.reach = B.maxR * (1 - sm(p, 0.42, 1.0));
  if (p >= 0.42 && !B.peaked) {
    B.peaked = true;
    const visibleWet = B.wetReach * Math.min(1, B.wet * 1.5);
    if (B.maxR > visibleWet - 0.05) B.wetReach = B.maxR;
    B.wet = 1;
    // 波が届いたところの砂の跡は、波に消されていく
    const R = B.maxR;
    const hit = (it) => Math.abs(it.x) < 8.4 && it.z > 5.3 - R - 0.05 && it.z < 5.5;
    grooves.hasten(hit, 1.3);
    wets.hasten(hit, 1.0);
  }
  B.wet = Math.max(0, B.wet - dt / 10);
  beach.uniforms.uReach.value = B.reach;
  beach.uniforms.uWetReach.value = B.wetReach;
  beach.uniforms.uWet.value = B.wet;
  surfT += dt;
  if (surfT > 0.2) { surfT = 0; SND.setSurf(p < 0.42 ? p / 0.42 : 1 - (p - 0.42) / 0.58); }
}

// ======================================================================
// タップ・ドラッグ
// ======================================================================
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const SKIP = new Set(['LightBeam']);
const BACKGROUND = new Set(['Ground', 'Sea', 'Ocean', 'Seaweed', 'Rocks', 'Dock']);

function resolveName(o) {
  while (o) {
    if (NAMESET.has(o.name)) return o.name;
    o = o.parent;
  }
  return null;
}
function setNdc(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
}
function pick(x, y) {
  setNdc(x, y);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([root, ocean], true);
  let res = null;
  for (const h of hits) {
    const name = resolveName(h.object);
    if (!name || SKIP.has(name)) continue;
    res = { name, point: h.point.clone() };
    break;
  }
  // 小さいもの（貝・ヒトデ・ブイ・船）は、だいたいの所をさわっても拾う
  if (!res || BACKGROUND.has(res.name)) {
    const near = nearestSmall(x, y);
    if (near) res = { name: near, point: N[near].getWorldPosition(new THREE.Vector3()) };
  }
  return res;
}
const sv = new THREE.Vector3();
function nearestSmall(x, y) {
  const r = canvas.getBoundingClientRect();
  const R = Math.max(38, Math.min(r.width, r.height) * 0.055);
  let best = null, bd = R;
  const cands = [...shells.map((s) => s.node), ...stars.map((s) => s.node), ...buoys.map((b) => b.node), ...boats.map((b) => b.node)];
  for (const n of cands) {
    n.getWorldPosition(sv);
    sv.y += 0.15;
    sv.project(camera);
    const sx = (sv.x * 0.5 + 0.5) * r.width + r.left, sy = (-sv.y * 0.5 + 0.5) * r.height + r.top;
    const d = Math.hypot(sx - x, sy - y);
    if (d < bd) { bd = d; best = n.name; }
  }
  return best;
}
function rayToPlane(x, y, h, out) {
  setNdc(x, y);
  raycaster.setFromCamera(ndc, camera);
  const r = raycaster.ray;
  if (Math.abs(r.direction.y) < 1e-4) return null;
  const t = (h - r.origin.y) / r.direction.y;
  if (t < 0) return null;
  return out.copy(r.origin).addScaledVector(r.direction, t);
}

function handleTap(name, point) {
  if (name === 'Lamp' || name === 'LighthouseBody' || name === 'LighthouseRoof') return reqLighthouse();
  let m;
  if ((m = name.match(/^Boat_(\d)$/))) return reqBoat(boats[+m[1] - 1]);
  if ((m = name.match(/^Buoy_(\d)$/))) return reqBuoy(buoys[+m[1] - 1]);
  if ((m = name.match(/^Shell_(\d)$/))) return reqShell(shells[+m[1] - 1]);
  if ((m = name.match(/^Starfish_(\d)$/))) return reqStar(stars[+m[1] - 1]);
  if ((m = name.match(/^Tree_(\d)$/))) return reqTree(trees[+m[1] - 1]);
  if ((m = name.match(/^Cloud_(\d)$/))) return reqRain(clouds[+m[1] - 1]);
  if (name === 'Dock') return reqDock();
  if (name === 'Seaweed') return reqWeed(point);
  if (name === 'Rocks') return reqRock(point);
  if (name === 'Sea' || name === 'Ocean') return touchWater(point, true);
  if (name === 'Ground') {
    if (groundY(point.x, point.z).water) return touchWater(point, true);
    return touchSand(point, true);
  }
}

const pointers = new Map();
const pv = new THREE.Vector3();
function onDown(e) {
  SND.unlock();
  lastInput = clockT;
  if (!ready) return;
  e.preventDefault();
  const hit = pick(e.clientX, e.clientY);
  const P = { x0: e.clientX, y0: e.clientY, moved: false, mode: 'draw', last: null, cloud: null, grab: null, t0: clockT, name: hit && hit.name };
  if (hit) {
    const cm = hit.name.match(/^Cloud_(\d)$/);
    if (cm) {
      const c = clouds[+cm[1] - 1];
      P.mode = 'cloud'; P.cloud = c;
      kick(c.jig, 0.8);
      const gp = rayToPlane(e.clientX, e.clientY, c.base.y, pv);
      P.grab = gp ? new THREE.Vector3(c.target.x - gp.x, 0, c.target.z - gp.z) : new THREE.Vector3();
    } else {
      handleTap(hit.name, hit.point);
      if (hit.name === 'Sea' || hit.name === 'Ocean' || hit.name === 'Ground') P.last = hit.point.clone();
    }
  }
  pointers.set(e.pointerId, P);
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
}
function onMove(e) {
  const P = pointers.get(e.pointerId);
  if (!P) return;
  e.preventDefault();
  lastInput = clockT;
  if (!P.moved && Math.hypot(e.clientX - P.x0, e.clientY - P.y0) > 12) P.moved = true;
  if (!P.moved) return;
  if (P.mode === 'cloud') {
    const c = P.cloud;
    const gp = rayToPlane(e.clientX, e.clientY, c.base.y, pv);
    if (gp) {
      c.dragging = true;
      c.target.x = clamp(gp.x + P.grab.x, -9, 9);
      c.target.z = clamp(gp.z + P.grab.z, -7, 6.5);
    }
    return;
  }
  // 指でなぞる：水なら波紋、砂ならみぞ
  const p = rayToPlane(e.clientX, e.clientY, 0.05, pv);
  if (!p || p.x * p.x + p.z * p.z > 30 * 30) return;
  if (!P.last) { P.last = p.clone(); return; }
  const water = groundY(p.x, p.z).water;
  const step = water ? 0.45 : 0.11;
  let d = P.last.distanceTo(p);
  if (d < step) return;
  const dir = p.clone().sub(P.last).normalize();
  let guard = 0;
  while (d >= step && guard++ < 40) {
    P.last.addScaledVector(dir, step);
    d -= step;
    const w = groundY(P.last.x, P.last.z).water;
    if (w) touchWater(P.last, false);
    else if (onSand(P.last.x, P.last.z)) touchSand(P.last, false);
  }
}
function onUp(e) {
  const P = pointers.get(e.pointerId);
  if (!P) return;
  pointers.delete(e.pointerId);
  if (P.mode === 'cloud') {
    const c = P.cloud;
    if (c.dragging) {
      // 置いたところでまたゆらゆら（ゆっくり）
      c.base.x = c.target.x - Math.sin(clockT * 0.07 + c.phase) * 1.3;
      c.base.z = c.target.z - Math.sin(clockT * 0.05 + c.phase * 2) * 0.4;
      c.dragging = false;
      kick(c.jig, 1);
    } else if (!P.moved) {
      reqRain(c);
    }
  }
}
canvas.addEventListener('pointerdown', onDown, { passive: false });
canvas.addEventListener('pointermove', onMove, { passive: false });
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
// iOS で音を確実に起こすため、いろいろな最初の操作で unlock
for (const ev of ['touchstart', 'touchend', 'mousedown', 'keydown', 'click']) window.addEventListener(ev, () => SND.unlock(), { passive: true });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) SND.suspend(); else SND.resume(); });

// ======================================================================
// 毎フレーム
// ======================================================================
const clock = new THREE.Clock();
let glintT = 0;
let perf = { acc: 0, n: 0, checkAt: 4 };
function applyDusk() {
  const k = dusk;
  sky.uniforms.uTop.value.lerpColors(PAL.dayTop, PAL.duskTop, k);
  sky.uniforms.uHorizon.value.lerpColors(PAL.dayHor, PAL.duskHor, k);
  scene.fog.color.copy(sky.uniforms.uHorizon.value);
  sun.color.lerpColors(PAL.sunDay, PAL.sunDusk, k);
  sun.intensity = 2.7 - 1.0 * k;
  hemi.intensity = 1.05 - 0.4 * k;
  scene.environmentIntensity = 0.55 - 0.2 * k;
  renderer.toneMappingExposure = 1.0 - 0.08 * k;
}

const MAXDT = (() => { const q = new URLSearchParams(location.search); return q.has('maxdt') ? +q.get('maxdt') : 0.1; })();

// 動きの更新（重いフレームでも 1/30 秒ずつに分けて計算するので、ばねや粒が暴れない）
function step(dt) {
  clockT += dt;
  const t = clockT;
  U.uTime.value = t;
  if (ready) {
    introT += dt;
    updateDirector();
    updateLighthouse(dt, t);
    updateBoats(dt, t);
    updateBuoys(dt, t);
    updateShells(dt);
    updateStars(dt, t);
    updateTrees(dt, t);
    updateClouds(dt, t);
    updateBeach(dt);
    spring(dock.dip, 30, 4, dt);
    dock.node.position.y = dock.base.y + dock.dip.x * 0.05;
    weedU.uImpR.value += dt * 3.2;
    weedU.uImp.value *= Math.exp(-dt * 0.9);
    // 水面のきらめき（静かに、ずっと）
    glintT += dt;
    if (glintT > 0.3) {
      glintT = 0;
      const x = rand(-9, 9), z = rand(5.8, 11);
      sparks.spawn({ x, y: waterY(x, z) + 0.03, z, life: rand(0.35, 0.6), size: rand(0.1, 0.16), color: 0xffffff, shape: 2, gravity: 0, alpha: 0.65 });
    }
  }
  ripples.update(dt); foams.update(dt); wets.update(dt); grooves.update(dt); glows.update(dt);
  drops.update(dt, groundY, onLand, blocked);
  sparks.update(dt, groundY, null, null);
}

let debugPaused = false;
function tick() {
  const raw = clock.getDelta();
  if (debugPaused) { requestAnimationFrame(tick); return; }
  let rem = Math.min(raw, MAXDT);
  while (rem > 1e-6) {
    const dt = Math.min(rem, 1 / 30);
    step(dt);
    rem -= dt;
  }
  if (ready) applyDusk();
  placeCamera(clockT);
  renderer.render(scene, camera);

  // 重い端末では解像度を少し下げる（なめらかさ優先）
  if (ready && clockT > perf.checkAt) {
    perf.acc += Math.min(raw, 0.25); perf.n++;
    if (perf.n >= 90) {
      const avg = perf.acc / perf.n;
      if (avg > 1 / 45 && pixelRatio > 1 && MAXDT <= 0.1) {
        pixelRatio = Math.max(1, pixelRatio - 0.25);
        renderer.setPixelRatio(pixelRatio);
        onResize();
      }
      perf.acc = 0; perf.n = 0; perf.checkAt = clockT + 2;
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// テスト・確認用（遊びには影響しない）
window.D08 = {
  ready: false, scene, camera, N, director, boats, clouds, lh, beach: beach.mesh, ocean, rainbow: rainbow.mesh, THREE, CAM,
  screenOf(name) {
    const n = N[name]; if (!n) return null;
    const v = n.getWorldPosition(new THREE.Vector3()); v.y += 0.15; v.project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * r.width + r.left, y: (-v.y * 0.5 + 0.5) * r.height + r.top };
  },
  screenOfWorld(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * r.width + r.left, y: (-v.y * 0.5 + 0.5) * r.height + r.top };
  },
  pickAt(x, y) { const h = pick(x, y); return h && h.name; },
  audio() { return SND.state(); },
  pause(v) { debugPaused = !!v; },
  tap(name, x = 0, y = 0, z = 0) { handleTap(name, new THREE.Vector3(x, y, z)); },
  info() {
    return { pr: pixelRatio, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, focus: director.focus && director.focus.key, t: clockT };
  },
};
