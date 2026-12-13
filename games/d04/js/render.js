'use strict';
// ---- 蝋の描画（WebGL2）: 高さから法線を作り、窓の映り込み・光沢で「柔らかい」と「宝石」を描き分ける ----
const Render = (() => {
  const cv = document.getElementById('gl');
  let gl = null, prog = null, texA = null, texC = null, U = {};
  const gw = WAX.gw, gh = WAX.gh;
  const A = new Float32Array(gw * gh * 4), C = new Uint8Array(gw * gh * 4);
  let last = null; // 前回送った範囲
  let ok = false;
  let fb = null; // WebGL2 が使えないときの 2D 描画

  const VS = `#version 300 es
  in vec2 aP; out vec2 vUV;
  void main(){ vUV = vec2(aP.x*0.5+0.5, 0.5-aP.y*0.5); gl_Position = vec4(aP,0.,1.); }`;

  const FS = `#version 300 es
  precision highp float;
  in vec2 vUV; out vec4 o;
  uniform sampler2D uA; uniform sampler2D uC;
  uniform vec2 uGrid; uniform float uTime; uniform float uSweep; uniform float uGemAll;
  uniform float uNoShadow; uniform float uGlint; uniform vec4 uRip[4]; uniform float uCool; uniform float uFlash;
  float gemAt(vec2 uv){ return max(uGemAll, clamp((uSweep - uv.y)*9., 0., 1.)); }
  float rip(vec2 p){
    float s = 0.;
    for(int k=0;k<4;k++){
      vec4 R = uRip[k];
      if(R.w<=0.) continue;
      float d = length(p-R.xy);
      float front = R.z*16.+3.;
      s += R.w*exp(-R.z*2.2)*sin(d*0.85-R.z*11.)*smoothstep(front, front-6., d)*exp(-d*0.03);
    }
    return s;
  }
  float surf(vec2 p, float gem){
    vec4 a = texture(uA, p/uGrid);
    float h = a.x;
    float rr = max(a.y, -0.85*h);
    float soft = smoothstep(0.32,0.85,a.z)*(1.-gem);
    float wob = 0.03*soft*sin(p.x*0.21+uTime*1.3+sin(p.y*0.13+uTime*0.7)*2.)*sin(p.y*0.19-uTime*1.05+p.x*0.05);
    float base = 0.62*sqrt(max(h,0.));
    return base + rr*1.7 + (wob + rip(p)*soft)*smoothstep(0.,0.12,h);
  }
  float winEnv(vec3 R, vec2 uv, float s){
    if(R.z<=0.02) return 0.1;
    vec2 d = R.xy/R.z + (uv-0.5)*vec2(-2.6,-2.4);
    float x0=0.08, x1=0.34, y0=-0.30, y1=-0.06;
    float wx = smoothstep(x0-s,x0+s,d.x)*(1.-smoothstep(x1-s,x1+s,d.x));
    float wy = smoothstep(y0-s,y0+s,d.y)*(1.-smoothstep(y1-s,y1+s,d.y));
    float bw = 0.014;
    float mx = smoothstep(bw-s*0.6, bw+s*0.6, abs(d.x-0.21));
    float my = smoothstep(bw-s*0.6, bw+s*0.6, abs(d.y+0.18));
    float win = wx*wy*mix(0.2,1.,mx*my)*0.85;
    float sky = 0.06 + 0.08*smoothstep(0.2,-0.9,d.y);
    return win + sky;
  }
  void main(){
    vec2 p = vUV*uGrid;
    float gem = gemAt(vUV);
    vec4 a = texture(uA, vUV);
    float h = a.x, T = a.z;
    float hs = texture(uA, (p - vec2(1.6,2.6))/uGrid).x;
    float shA = (1.-uNoShadow)*smoothstep(0.0,0.1,hs)*0.30;
    float al = smoothstep(0.004, 0.03, h);
    if(al<=0.001 && shA<=0.001){ o = vec4(0.); return; }
    vec3 lit = vec3(0.);
    if(al>0.001){
      // 法線
      float e = 0.85;
      float hx = surf(p+vec2(e,0.),gem) - surf(p-vec2(e,0.),gem);
      float hy = surf(p+vec2(0.,e),gem) - surf(p-vec2(0.,e),gem);
      vec3 N = normalize(vec3(-hx*2.4/(2.*e), -hy*2.4/(2.*e), 1.));
      // マーブル（色の領域をゆらす）
      float ph = a.w;
      float wk = smoothstep(0.02,0.2,h);
      vec2 q = p + wk*4.0*vec2(sin(p.y*0.13+ph*1.7+cos(p.x*0.08)*1.5), cos(p.x*0.14-ph*1.3+sin(p.y*0.06)*1.5));
      q += wk*1.8*vec2(sin(q.y*0.37+ph*2.1), cos(q.x*0.33-ph*1.9));
      vec3 col = texture(uC, q/uGrid).rgb;
      float soft = smoothstep(0.32,0.85,T)*(1.-gem);
      float thin = 1.-smoothstep(0.0,0.22,h);
      vec3 L = normalize(vec3(-0.3,-0.62,0.72));
      vec3 V = normalize(vec3(0.,0.42,1.));
      float dif = max(dot(N,L),0.);
      vec3 hardCol = pow(col, vec3(1.22))*1.06;
      vec3 c = mix(col, hardCol, gem);
      // とけた蝋: あたたかく、少し透ける
      c = mix(c, c*1.15+vec3(0.05,0.025,0.0), soft*(0.15+0.45*thin));
      lit = c*(0.40 + 0.62*dif);
      // 冷えかけ: しっとりマット
      float setv = (1.-smoothstep(0.32,0.85,T))*(1.-gem);
      vec3 frost = mix(vec3(dot(lit,vec3(0.33))), lit, 0.75)*0.92 + vec3(0.05);
      lit = mix(lit, frost, setv*0.75);
      // 涼しい風の青み
      lit += vec3(-0.02,0.0,0.03)*uCool;
      // 映り込み
      vec3 R = reflect(-V, N);
      float sharp = mix(0.14, 0.01, gem);
      float env = winEnv(R, vUV, sharp);
      float fres = 0.05 + 0.95*pow(1.-max(dot(N,V),0.),5.);
      float ra = mix(0.10 + 0.16*soft, 0.62, gem);
      lit += vec3(1.,0.98,0.94)*env*ra*(0.45+fres);
      // ハイライト
      vec3 H = normalize(L+V);
      float nh = max(dot(N,H),0.);
      float spS = pow(nh, 10.)*0.07*(1.-soft) + pow(nh, 60.)*0.6*soft;
      float spG = pow(nh, 300.)*1.8 + pow(nh, 46.)*0.18;
      lit += vec3(1.,0.97,0.9)*mix(spS, spG, gem);
      // 宝石: 薄い所が色ごと光る
      lit += c*gem*thin*0.3;
      // きらっと走る光
      float band = exp(-pow((vUV.x*0.8+vUV.y*0.6-uGlint)*9.,2.));
      lit += vec3(1.,0.98,0.92)*band*gem*0.55;
      lit += vec3(1.,0.99,0.95)*uFlash*(0.25+0.5*fres);
      lit = clamp(lit, 0., 1.);
    }
    vec3 sh = vec3(0.23,0.13,0.05);
    float oa = al + shA*(1.-al);
    vec3 orgb = lit*al + sh*shA*(1.-al);
    o = vec4(orgb, oa);
  }`;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  function init() {
    if (/nogl/.test(location.search)) return initFallback();
    try {
      gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
    } catch (e) { gl = null; }
    if (!gl) return initFallback();
    const vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return false; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aP');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    texA = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.FLOAT, A);
    setParams();
    texC = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texC);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, C);
    setParams();
    ['uA', 'uC', 'uGrid', 'uTime', 'uSweep', 'uGemAll', 'uNoShadow', 'uGlint', 'uRip', 'uCool', 'uFlash'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    gl.uniform1i(U.uA, 0); gl.uniform1i(U.uC, 1);
    gl.uniform2f(U.uGrid, gw, gh);
    ok = true;
    return true;
  }
  function initFallback() {
    const x = cv.getContext('2d');
    if (!x) return false;
    const small = document.createElement('canvas'); small.width = gw; small.height = gh;
    const sx = small.getContext('2d');
    fb = { x, small, sx, img: sx.createImageData(gw, gh) };
    ok = true;
    return true;
  }
  function draw2D(p) {
    const b = Wax.box();
    const d = fb.img.data;
    d.fill(0);
    if (b.x1 >= b.x0) {
      const x0 = Math.max(1, b.x0 - 1), y0 = Math.max(1, b.y0 - 1), x1 = Math.min(gw - 2, b.x1 + 1), y1 = Math.min(gh - 2, b.y1 + 1);
      Wax.fill(A, C, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
      const sf = (k) => 0.62 * Math.sqrt(Math.max(A[k], 0)) + Math.max(A[k + 1], -0.85 * A[k]) * 1.7;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * gw + x, k = i * 4, h = A[k];
          if (h < 0.004) continue;
          const nx = -(sf(k + 4) - sf(k - 4)) * 1.2, ny = -(sf(k + gw * 4) - sf(k - gw * 4)) * 1.2;
          const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
          const dif = Math.max(0, (nx * -0.3 + ny * -0.62 + 0.72) * inv);
          const gem = p.gemAll || (p.sweep - y / gh) > 0 ? 1 : 0;
          const hz = clamp((nx * -0.15 + ny * -0.1 + 0.98) * inv, 0, 1);
          const spec = gem ? Math.pow(hz, 120) * 1.4 : Math.pow(hz, 30) * 0.3;
          const l = 0.42 + 0.62 * dif;
          const al = smooth(0.004, 0.03, h);
          d[k] = clamp(C[k] / 255 * l + spec, 0, 1) * 255; d[k + 1] = clamp(C[k + 1] / 255 * l + spec, 0, 1) * 255;
          d[k + 2] = clamp(C[k + 2] / 255 * l + spec, 0, 1) * 255; d[k + 3] = al * 255;
        }
      }
    }
    fb.sx.putImageData(fb.img, 0, 0);
    fb.x.setTransform(1, 0, 0, 1, 0, 0);
    fb.x.clearRect(0, 0, cv.width, cv.height);
    fb.x.imageSmoothingEnabled = true;
    fb.x.drawImage(fb.small, 0, 0, cv.width, cv.height);
  }
  function setParams() {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function resize() {
    const dpr = Math.min(G.dpr, 1.75);
    const cssW = WAX.w * G.S, cssH = WAX.h * G.S;
    cv.style.left = (G.ox + WAX.x * G.S) + 'px';
    cv.style.top = (G.oy + WAX.y * G.S) + 'px';
    cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    if (gl) gl.viewport(0, 0, cv.width, cv.height);
  }

  function upload() {
    const b = Wax.box();
    let x0, y0, x1, y1;
    if (b.x1 >= b.x0) { x0 = Math.max(0, b.x0 - 6); y0 = Math.max(0, b.y0 - 6); x1 = Math.min(gw - 1, b.x1 + 6); y1 = Math.min(gh - 1, b.y1 + 6); }
    else { x0 = 0; y0 = 0; x1 = -1; y1 = -1; }
    if (last) { // 前回の範囲も含めて送り、消えた部分を確実に消す
      if (x1 < 0) { x0 = last.x0; y0 = last.y0; x1 = last.x1; y1 = last.y1; }
      else { x0 = Math.min(x0, last.x0); y0 = Math.min(y0, last.y0); x1 = Math.max(x1, last.x1); y1 = Math.max(y1, last.y1); }
    }
    if (x1 < 0) return;
    Wax.fill(A, C, x0, y0, x1, y1);
    const w = x1 - x0 + 1, hh = y1 - y0 + 1;
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, gw);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, hh, gl.RGBA, gl.FLOAT, A);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texC);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, C);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    last = (b.x1 >= b.x0) ? { x0: Math.max(0, b.x0 - 6), y0: Math.max(0, b.y0 - 6), x1: Math.min(gw - 1, b.x1 + 6), y1: Math.min(gh - 1, b.y1 + 6) } : null;
  }

  const ripArr = new Float32Array(16);
  // p: { time, sweep(0..1 縦位置), gemAll, noShadow, glint, cool, ripples:[{x,y,age,amp}] }
  function draw(p) {
    if (!ok) return;
    if (fb) { draw2D(p); return; }
    upload();
    gl.uniform1f(U.uTime, p.time);
    gl.uniform1f(U.uSweep, p.sweep);
    gl.uniform1f(U.uGemAll, p.gemAll ? 1 : 0);
    gl.uniform1f(U.uNoShadow, p.noShadow ? 1 : 0);
    gl.uniform1f(U.uGlint, p.glint);
    gl.uniform1f(U.uCool, p.cool || 0);
    gl.uniform1f(U.uFlash, p.flash || 0);
    ripArr.fill(0);
    const rs = p.ripples || [];
    for (let k = 0; k < Math.min(4, rs.length); k++) {
      ripArr[k * 4] = rs[k].x; ripArr[k * 4 + 1] = rs[k].y; ripArr[k * 4 + 2] = rs[k].age; ripArr[k * 4 + 3] = rs[k].amp;
    }
    gl.uniform4fv(U.uRip, ripArr);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // メダルとして切り出す（グリッド範囲 → 2D キャンバス）
  function capture(bx) {
    const sx = cv.width / gw, sy = cv.height / gh;
    const px0 = Math.max(0, Math.floor((bx.x0 - 2) * sx)), py0 = Math.max(0, Math.floor((bx.y0 - 2) * sy));
    const px1 = Math.min(cv.width, Math.ceil((bx.x1 + 3) * sx)), py1 = Math.min(cv.height, Math.ceil((bx.y1 + 3) * sy));
    const c = document.createElement('canvas');
    c.width = Math.max(1, px1 - px0); c.height = Math.max(1, py1 - py0);
    c.getContext('2d').drawImage(cv, px0, py0, c.width, c.height, 0, 0, c.width, c.height);
    return {
      canvas: c,
      vx: WAX.x + px0 / sx * WAX.cell, vy: WAX.y + py0 / sy * WAX.cell,
      vw: c.width / sx * WAX.cell, vh: c.height / sy * WAX.cell,
    };
  }

  return { init, resize, draw, capture, get ok() { return ok; } };
})();
