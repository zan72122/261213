// 軽いエフェクト：水面の波紋・泡・砂の跡（インスタンス平面）と、しぶき・雨・きらきら（Points）
import * as THREE from 'three';

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

const DECAL_VS = /* glsl */`
attribute float aAlpha;
attribute float aSeed;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
void main() {
  vUv = uv; vAlpha = aAlpha; vSeed = aSeed;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const DECAL_FS = {
  // 波紋：外側の明るい輪 + 内側のうすい輪
  ripple: /* glsl */`
    float r = length(vUv - 0.5) * 2.0;
    float ring = smoothstep(0.10, 0.0, abs(r - 0.84));
    float ring2 = smoothstep(0.08, 0.0, abs(r - 0.62)) * 0.45;
    float a = (ring + ring2) * vAlpha;
    vec3 col = uColor;`,
  // 泡：ふちがもこもこした白
  foam: /* glsl */`
    float r = length(vUv - 0.5) * 2.0;
    float n = texture2D(uTex, vUv * 0.45 + vSeed * 7.0).b - 0.5;
    float n2 = texture2D(uTex, vUv * 1.3 + vSeed * 3.0).b - 0.5;
    float a = smoothstep(1.0, 0.25, r + n * 0.7) * (0.7 + n2 * 0.9) * vAlpha;
    vec3 col = uColor;`,
  // 砂のぬれ跡：まるく暗い
  wet: /* glsl */`
    float r = length(vUv - 0.5) * 2.0;
    float n = texture2D(uTex, vUv * 0.35 + vSeed * 5.0).b - 0.5;
    float a = smoothstep(1.0, 0.35, r + n * 0.35) * vAlpha;
    vec3 col = uColor;`,
  // 指でなぞった砂のみぞ：まんなか暗く、ふちが少し盛り上がって明るい
  groove: /* glsl */`
    float r = length(vUv - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.75, r) * vAlpha;
    vec3 col = mix(uColor, uColor2, smoothstep(0.35, 0.85, r));
    a *= mix(0.75, 0.55, smoothstep(0.35, 0.85, r));`,
  // やわらかい光だまり（加算）
  glow: /* glsl */`
    float r = length(vUv - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - r), 2.0) * vAlpha;
    vec3 col = uColor;`,
};

export class Decals {
  constructor(scene, { count = 64, kind = 'ripple', color = 0xffffff, color2 = 0xffffff, additive = false, renderOrder = 2, tex = null }) {
    this.count = count;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.alpha = new Float32Array(count);
    this.seed = new Float32Array(count);
    for (let i = 0; i < count; i++) this.seed[i] = Math.random();
    this.aAlpha = new THREE.InstancedBufferAttribute(this.alpha, 1);
    this.aAlpha.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', this.aAlpha);
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(this.seed, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uColor2: { value: new THREE.Color(color2) },
        uTex: { value: tex },
      },
      vertexShader: DECAL_VS,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform vec3 uColor2; uniform sampler2D uTex;
        varying vec2 vUv; varying float vAlpha; varying float vSeed;
        void main() {
          ${DECAL_FS[kind]}
          if (a < 0.003) discard;
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.mesh.raycast = () => {};
    scene.add(this.mesh);
    this.items = [];
    for (let i = 0; i < count; i++) this.items.push({ live: false });
    this.next = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, zero);
    this.anyLive = false;
  }

  // o: { x, y, z, s0, s1, life, a0, delay, hold, sx (横長), rot, fadeIn }
  spawn(o) {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    const it = this.items[i];
    it.live = true;
    it.x = o.x; it.y = o.y; it.z = o.z;
    it.s0 = o.s0 ?? 0.2; it.s1 = o.s1 ?? 1.5;
    it.life = o.life ?? 2.0; it.age = 0; it.delay = o.delay ?? 0;
    it.a0 = o.a0 ?? 0.8; it.hold = o.hold ?? 0; it.sx = o.sx ?? 1;
    it.rot = o.rot ?? Math.random() * Math.PI * 2;
    it.fadeIn = o.fadeIn ?? 0.04;
    it.vx = o.vx ?? 0; it.vz = o.vz ?? 0;
    it.fixed = false;
    this.anyLive = true;
    return it;
  }

  // 条件に合う跡を早めに消す（波が砂の跡を消す等）
  hasten(fn, remain = 1.2) {
    for (const it of this.items) {
      if (!it.live) continue;
      if (fn(it)) {
        const left = it.life - (it.age - it.delay);
        if (left > remain) {
          // 現在の見た目を保ったまま、残り時間だけ短くする
          it.a0 *= this._fade(it, (it.age - it.delay) / it.life);
          it.hold = 0; it.fadeIn = 0;
          it.life = remain; it.age = it.delay; it.s0 = it.s1 = this._scale(it, 1); it.fixed = true;
        }
      }
    }
  }

  _scale(it, t) { return it.s0 + (it.s1 - it.s0) * easeOut(Math.min(1, t)); }
  _fade(it, t) {
    const fi = it.fadeIn > 0 ? Math.min(1, t / it.fadeIn) : 1;
    const fo = t < it.hold ? 1 : Math.pow(1 - (t - it.hold) / (1 - it.hold), 1.6);
    return fi * Math.max(0, fo);
  }

  update(dt) {
    if (!this.anyLive) return;
    let live = false;
    const m = this._m;
    for (let i = 0; i < this.count; i++) {
      const it = this.items[i];
      if (!it.live) continue;
      it.age += dt;
      if (it.age < it.delay) { this.alpha[i] = 0; continue; }
      const t = (it.age - it.delay) / it.life;
      if (t >= 1) {
        it.live = false;
        this.alpha[i] = 0;
        m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, m);
        continue;
      }
      live = true;
      it.x += it.vx * dt; it.z += it.vz * dt;
      const s = it.fixed ? it.s1 : this._scale(it, t);
      this._q.setFromAxisAngle(this._up, it.rot);
      this._p.set(it.x, it.y, it.z);
      this._s.set(s * it.sx, 1, s);
      m.compose(this._p, this._q, this._s);
      this.mesh.setMatrixAt(i, m);
      this.alpha[i] = it.a0 * this._fade(it, t);
    }
    this.anyLive = live;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
  }
}

// ---------------- Points ----------------
const P_VS = /* glsl */`
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
attribute float aShape;
uniform float uScale;
varying vec3 vColor; varying float vAlpha; varying float vShape;
void main() {
  vColor = aColor; vAlpha = aAlpha; vShape = aShape;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aAlpha > 0.001 ? aSize * uScale / -mv.z : 0.0;
}`;

const P_FS = /* glsl */`
varying vec3 vColor; varying float vAlpha; varying float vShape;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p);
  float a;
  if (vShape < 0.5) {            // まるい粒
    a = smoothstep(0.5, 0.28, d);
  } else if (vShape < 1.5) {     // 雨のすじ
    a = smoothstep(0.1, 0.02, abs(p.x)) * smoothstep(0.5, 0.1, abs(p.y));
  } else if (vShape < 2.5) {     // きらきら（十字の星）
    float sx = smoothstep(0.07, 0.0, abs(p.x)) * smoothstep(0.5, 0.0, abs(p.y));
    float sy = smoothstep(0.07, 0.0, abs(p.y)) * smoothstep(0.5, 0.0, abs(p.x));
    a = max(max(sx, sy), smoothstep(0.22, 0.0, d));
  } else {                       // 松の葉（細長い）
    a = smoothstep(0.08, 0.0, abs(p.x + p.y * 0.6)) * smoothstep(0.45, 0.2, abs(p.y));
  }
  a *= vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Particles {
  constructor(scene, { count = 400, additive = false }) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.shape = new Float32Array(count);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.age = new Float32Array(count);
    this.grav = new Float32Array(count);
    this.drag = new Float32Array(count);
    this.a0 = new Float32Array(count);
    this.land = new Uint8Array(count); // 0:消える 1:水に落ちたら波紋/砂ならぬれ跡 2:着地して少し残る 3:ふわっと漂う
    this.landed = new Float32Array(count);
    this.liveFlag = new Uint8Array(count);
    const geo = new THREE.BufferGeometry();
    const mk = (arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aPos = mk(this.pos, 3); this.aCol = mk(this.col, 3); this.aSize = mk(this.size, 1);
    this.aAlpha = mk(this.alpha, 1); this.aShape = mk(this.shape, 1);
    geo.setAttribute('position', this.aPos);
    geo.setAttribute('aColor', this.aCol);
    geo.setAttribute('aSize', this.aSize);
    geo.setAttribute('aAlpha', this.aAlpha);
    geo.setAttribute('aShape', this.aShape);
    this.uScale = { value: 600 };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: this.uScale },
      vertexShader: P_VS, fragmentShader: P_FS,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.raycast = () => {};
    scene.add(this.points);
    this.next = 0;
    this.anyLive = false;
    this._c = new THREE.Color();
  }

  // o: { x,y,z, vx,vy,vz, life, size, color, shape, gravity, drag, alpha, land }
  spawn(o) {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    const i3 = i * 3;
    this.pos[i3] = o.x; this.pos[i3 + 1] = o.y; this.pos[i3 + 2] = o.z;
    this.vel[i3] = o.vx ?? 0; this.vel[i3 + 1] = o.vy ?? 0; this.vel[i3 + 2] = o.vz ?? 0;
    this._c.set(o.color ?? 0xffffff);
    this.col[i3] = this._c.r; this.col[i3 + 1] = this._c.g; this.col[i3 + 2] = this._c.b;
    this.size[i] = o.size ?? 0.08;
    this.shape[i] = o.shape ?? 0;
    this.life[i] = o.life ?? 1.5;
    this.age[i] = 0;
    this.grav[i] = o.gravity ?? 9.8;
    this.drag[i] = o.drag ?? 0.0;
    this.a0[i] = o.alpha ?? 1;
    this.alpha[i] = this.a0[i];
    this.land[i] = o.land ?? 0;
    this.landed[i] = -1;
    this.liveFlag[i] = 1;
    this.anyLive = true;
  }

  // groundY(x,z) → 地面の高さ。onLand(kind, x, z, isWater, i)
  update(dt, groundY, onLand, blocked) {
    if (!this.anyLive) return;
    let live = false;
    for (let i = 0; i < this.count; i++) {
      if (!this.liveFlag[i]) continue;
      const i3 = i * 3;
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) { this.liveFlag[i] = 0; this.alpha[i] = 0; continue; }
      live = true;
      if (this.landed[i] >= 0) {
        // 着地後：その場でゆっくり消える
        this.landed[i] += dt;
        this.alpha[i] = this.a0[i] * Math.max(0, 1 - this.landed[i] / 2.5);
        if (this.alpha[i] <= 0) { this.liveFlag[i] = 0; }
        continue;
      }
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 2] *= dr;
      this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt;
      if (this.land[i] === 3) { // 葉っぱ：ひらひら
        this.vel[i3] += Math.sin(this.age[i] * 5 + i) * 0.6 * dt;
      }
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const x = this.pos[i3], y = this.pos[i3 + 1], z = this.pos[i3 + 2];
      // 灯台などの中を通り抜けないように
      if (blocked && this.vel[i3 + 1] < 0 && blocked(x, y, z)) {
        if (onLand) onLand(this.land[i], x, z, false, i, true);
        this.liveFlag[i] = 0; this.alpha[i] = 0;
        continue;
      }
      const gy = groundY(x, z);
      if (this.vel[i3 + 1] < 0 && y <= gy.y) {
        if (onLand) onLand(this.land[i], x, z, gy.water, i, false);
        if ((this.land[i] === 2 || this.land[i] === 3) && !gy.water) {
          this.pos[i3 + 1] = gy.y + 0.01;
          this.landed[i] = 0;
        } else {
          this.liveFlag[i] = 0; this.alpha[i] = 0;
        }
        continue;
      }
      // 終わりぎわにふわっと消える
      this.alpha[i] = this.a0[i] * Math.min(1, (1 - t) * 4);
    }
    this.anyLive = live;
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
    this.aShape.needsUpdate = true;
  }
}
