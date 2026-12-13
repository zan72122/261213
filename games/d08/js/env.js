// 空・海・波打ち際・虹（軽いシェーダーだけで作る）
import * as THREE from 'three';

// すべての水面が共有する uniform
export const U = {
  uTime: { value: 0 },
  uPool: { value: new THREE.Vector2(0, 8) },   // 灯台の光が海を照らす場所
  uPoolK: { value: 0 },
  uDeep: { value: new THREE.Color(0x22649f) },
  uShallow: { value: new THREE.Color(0x46b9c2) },
  uCrest: { value: new THREE.Color(0xa6dcec) },
  uWaveTex: { value: null },
};

// 波の細かい凹凸（タイル状につながるノイズを一度だけ作る）
export function makeWaveTexture(size = 128) {
  const h = new Float32Array(size * size);
  const octs = [[4, 1.0], [8, 0.55], [16, 0.3], [32, 0.15]];
  const sstep = (t) => t * t * (3 - 2 * t);
  for (const [cells, amp] of octs) {
    const lat = new Float32Array(cells * cells);
    for (let i = 0; i < lat.length; i++) lat[i] = Math.random();
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cells, y0 = Math.floor(fy), ty = sstep(fy - y0), y1 = (y0 + 1) % cells;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, x0 = Math.floor(fx), tx = sstep(fx - x0), x1 = (x0 + 1) % cells;
        const a = lat[y0 * cells + x0], b = lat[y0 * cells + x1], c = lat[y1 * cells + x0], d = lat[y1 * cells + x1];
        h[y * size + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
      }
    }
  }
  let mn = 1e9, mx = -1e9;
  for (const v of h) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let i = 0; i < h.length; i++) h[i] = (h[i] - mn) / (mx - mn);
  const data = new Uint8Array(size * size * 4);
  const G = 6.0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const dx = (h[y * size + (x + 1) % size] - h[y * size + (x - 1 + size) % size]) * size / 2 / 32;
      const dy = (h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * size / 2 / 32;
      data[i * 4] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + dx * G * 0.5)));
      data[i * 4 + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + dy * G * 0.5)));
      data[i * 4 + 2] = Math.round(255 * h[i]);
      data[i * 4 + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ---------- 空 ----------
export function makeSky() {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(-0.4, 0.75, 0.5).normalize() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
        vec4 p = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.5));
        float s = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.75) * (pow(s, 8.0) * 0.18);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return { mesh, uniforms };
}

// ---------- 水面（MeshStandardMaterial に波の法線・浅瀬の色・泡・光だまりを足す） ----------
export function makeWaterMaterial() {
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.16, metalness: 0.0, envMapIntensity: 1.0,
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vWP;
        uniform float uTime; uniform vec2 uPool; uniform float uPoolK;
        uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uCrest;
        uniform sampler2D uWaveTex;
        // 岸までの距離：前の海（GLB の Sea）は z=5.3 の砂浜、それ以外は島のふち（半径約9）
        float shoreDist(vec2 p) {
          float dRing = max(length(p) - 8.95, 0.0);
          float dFront = max(p.y - 5.3, 0.0);
          float k = (p.y > 5.0) ? smoothstep(8.5, 7.0, abs(p.x)) : 0.0;
          return mix(dRing, dFront, k);
        }
        vec4 waveA(vec2 p) { return texture2D(uWaveTex, p * 0.085 + vec2(uTime * 0.011, uTime * 0.006)); }
        vec4 waveB(vec2 p) { return texture2D(uWaveTex, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 0.19 + vec2(-uTime * 0.009, uTime * 0.014)); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec2 wp = vWP.xz;
        float sd = shoreDist(wp);
        float t = uTime;
        vec4 wA = waveA(wp), wB = waveB(wp);
        vec3 wc = mix(uShallow, uDeep, smoothstep(0.3, 6.5, sd));
        float crest = smoothstep(1.12, 1.45, wA.b + wB.b);
        wc = mix(wc, uCrest, crest * 0.28 * (1.0 - smoothstep(12.0, 45.0, sd)));
        // 岸の白い泡（寄せては返す）
        float fn = wA.b * 0.6 + wB.b * 0.6;
        float band = 0.26 + 0.14 * sin(t * 0.9 + wp.x * 0.35 + wp.y * 0.21);
        float foam = smoothstep(band, band * 0.25, sd) * smoothstep(0.35, 0.75, fn + 0.25);
        wc = mix(wc, vec3(1.0), foam * 0.85);
        diffuseColor.rgb = wc;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        {
          vec2 p = vWP.xz;
          float fade = 1.0 / (1.0 + length(vWP - cameraPosition) * 0.03);
          vec4 a = waveA(p), b = waveB(p);
          vec2 g = (a.rg - 0.5) * 0.55 + (b.rg - 0.5) * 0.42;
          vec2 d1 = vec2(0.80, 0.60), d2 = vec2(-0.45, 0.89);
          g += 0.035 * d1 * cos(dot(d1, p) * 0.9 - uTime * 1.1);
          g += 0.025 * d2 * cos(dot(d2, p) * 1.6 - uTime * 1.5);
          g *= fade;
          vec3 nW = normalize(vec3(-g.x, 1.0, -g.y));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        {
          vec2 dp = (vWP.xz - uPool) * vec2(0.75, 1.0);
          float pd = dot(dp, dp);
          float pool = uPoolK * exp(-pd * 0.28);
          vec4 ga = waveA(vWP.xz * 2.3), gb = waveB(vWP.xz * 1.7);
          float glint = pow(max(0.0, ga.b + gb.b - 1.0), 2.0) * 7.0;
          totalEmissiveRadiance += vec3(1.0, 0.86, 0.55) * pool * (0.55 + glint * 1.8);
        }`);
  };
  return m;
}

// ---------- 波打ち際（砂浜に寄せる波・ぬれた砂・泡の線） ----------
export function makeBeach() {
  const uniforms = {
    uTime: U.uTime,
    uReach: { value: 0 },
    uWetReach: { value: 0 },
    uWet: { value: 0 },
    uWater: { value: new THREE.Color(0x7fd3e0) },
    uWetSand: { value: new THREE.Color(0x8a6a3e) },
  };
  const geo = new THREE.PlaneGeometry(17.0, 1.9, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.012, 5.3 - 0.9);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec2 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uReach; uniform float uWetReach; uniform float uWet;
      uniform vec3 uWater; uniform vec3 uWetSand;
      varying vec2 vW;
      void main() {
        float d = 5.3 - vW.y;               // 海からどれだけ陸に入ったか
        float wig = 0.09 * sin(vW.x * 1.6 + uTime * 0.5) + 0.05 * sin(vW.x * 3.7 - uTime * 0.8) + 0.03 * sin(vW.x * 9.1);
        float front = uReach + wig;
        float wetLine = uWetReach + wig * 0.9;
        // ぬれた砂（波が引いたあとに残る跡。だんだん乾く）
        float wet = uWet * smoothstep(wetLine + 0.04, wetLine - 0.22, d);
        vec4 col = vec4(uWetSand, 0.42 * wet);
        // うすい水の膜
        float inW = smoothstep(front + 0.015, front - 0.05, d);
        float depth = clamp(1.0 - d / max(front, 0.05), 0.0, 1.0);
        vec4 water = vec4(uWater, 0.35 + 0.35 * depth);
        col = mix(col, water, inW);
        // 波の先の白い泡
        float fz = d - front + 0.03;
        float foam = smoothstep(0.11, 0.0, abs(fz)) * (0.65 + 0.35 * sin(vW.x * 13.0 + uTime * 2.0));
        foam *= smoothstep(0.02, 0.15, uReach);
        col.rgb = mix(col.rgb, vec3(1.0), foam);
        col.a = max(col.a, foam * 0.9);
        // 海側のつなぎ目をなじませる
        col.a *= smoothstep(-0.12, 0.02, d) ;
        col.a *= smoothstep(8.85, 8.6, length(vW));
        if (col.a < 0.004) discard;
        gl_FragColor = col;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  mesh.raycast = () => {};
  return { mesh, uniforms };
}

// ---------- 虹（雨のあとに少しだけ） ----------
export function makeRainbow() {
  const inner = 11.0, outer = 12.4;
  const geo = new THREE.RingGeometry(inner, outer, 96, 1, 0, Math.PI);
  const uniforms = { uA: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying float vR; varying float vH;
      void main() {
        vR = (length(position.xy) - ${inner.toFixed(2)}) / ${(outer - inner).toFixed(2)};
        vH = (modelMatrix * vec4(position, 1.0)).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uA;
      varying float vR; varying float vH;
      vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
      void main() {
        float x = clamp(vR, 0.0, 1.0);
        vec3 c = hue((1.0 - x) * 0.76);
        float a = uA * smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x) * 0.5;
        a *= smoothstep(0.1, 2.2, vH);
        if (a < 0.003) discard;
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  mesh.visible = false;
  mesh.raycast = () => {};
  return { mesh, uniforms };
}

// ---------- 灯台の光の帯 ----------
export function makeBeamMaterial() {
  const uniforms = { uK: { value: 0 }, uColor: { value: new THREE.Color(0xfff0b8) } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying float vL; varying vec3 vN; varying vec3 vV;
      void main() {
        vL = clamp(position.z / 3.6, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uK; uniform vec3 uColor;
      varying float vL; varying vec3 vN; varying vec3 vV;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float a = uK * pow(1.0 - vL, 1.3) * (0.25 + 0.75 * pow(facing, 1.6)) * 0.62;
        a *= smoothstep(0.0, 0.05, vL + 0.02);
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  return { mat, uniforms };
}

// やわらかい丸い光（スプライト用のテクスチャ）
export function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,225,1)');
  gr.addColorStop(0.25, 'rgba(255,230,150,0.75)');
  gr.addColorStop(0.6, 'rgba(255,210,120,0.18)');
  gr.addColorStop(1, 'rgba(255,200,100,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 砂：細かい粒のむら（同じノイズを使い回す）
export function addSandGrain(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWaveTex = U.uWaveTex;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform sampler2D uWaveTex;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float g1 = texture2D(uWaveTex, vWP.xz * 0.9).b;
          float g2 = texture2D(uWaveTex, vWP.xz * 0.13 + 0.37).b;
          float shore = smoothstep(3.2, 5.2, vWP.z) * step(abs(vWP.x), 8.6);
          diffuseColor.rgb *= (0.92 + 0.10 * g1) * (0.95 + 0.08 * g2) * (1.0 - 0.07 * shore);
        }`);
  };
}

// 桟橋の板：板のすき間と、板ごとの色のちがい
export function addPlanks(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float zz = vWP.z / 0.34;
          float id = floor(zz);
          float f = fract(zz);
          float gap = smoothstep(0.035, 0.0, min(f, 1.0 - f));
          float v = fract(sin(id * 12.9898) * 43758.5453);
          float grain = sin(vWP.x * 23.0 + v * 6.0 + sin(vWP.x * 3.0 + id) * 2.0) * 0.5 + 0.5;
          diffuseColor.rgb *= (1.08 + v * 0.22) * (0.94 + grain * 0.08) * (1.0 - gap * 0.6);
        }`);
  };
}

// 雲のふちをやわらかく見せる白いぼかし
export function makePuffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.6)');
  gr.addColorStop(0.75, 'rgba(255,255,255,0.15)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
