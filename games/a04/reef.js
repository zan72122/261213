/* ほしをとばす イルカ — small mesh tools and shared light. Coordinates are in metres.
   The camera looks down -Z. A swimmer's local +X points from tail to nose. */
'use strict';
const Reef = (() => {
  const T = THREE, PI = Math.PI, TAU = PI * 2;
  const { sin, cos, sqrt, hypot, exp, abs, max, min, pow, atan2, floor, random } = Math;
  const clamp = (x, lo=0, hi=1) => min(hi, max(lo,x));
  const mix = (a,b,r) => a+(b-a)*r;
  const smooth = (a,b,x) => { const r=clamp((x-a)/(b-a)); return r*r*(3-2*r); };
  const damp = (x,y,k,dt) => mix(x,y,1-exp(-k*dt));
  const wrap = a => atan2(sin(a),cos(a));
  const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
  const seed = (n=4671) => () => ((n = (Math.imul(1664525,n)+1013904223) >>> 0) / 4294967296);
  const palette = new Map();
  // Work in display colours, with a deliberately soft, painted lighting curve.
  function col(hex) {
    if (typeof hex !== 'number') return hex;
    if (!palette.has(hex)) palette.set(hex, v((hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255));
    return palette.get(hex);
  }
  const tint = (c,s) => col(c).clone().multiplyScalar(s);
  const blend = (a,b,k) => col(a).clone().lerp(col(b),k);
  const attr = (array,size=3) => new T.Float32BufferAttribute(array,size);
  const U = value => ({value});
  const common = {
    time:U(0), night:U(0), pink:U(0), mirror:U(0),
    sun:U(v()), moon:U(v()), keyLight:U(v()), horizon:U(v()), air:U(v()),
    zenith:U(v()), cloud:U(v()), cloudShadow:U(v()),
    foam:U(v()), deep:U(v()), shallows:U(v()), facet:U(null),
    lightColor:U(v()), sunColor:U(v()), reflection:U(null)
  };
  function light(time) {
    // The light returns very slowly, without a cut at the end of a cycle.
    let phase = .5-.5*cos(time*TAU/148);
    let evening=smooth(.00,.43,phase);
    let n=smooth(.19,.82,phase);
    let rose=evening*(1-n);
    common.time.value=time;
    common.night.value=n;
    common.pink.value=rose;
    const grade = (key,a,b,c) => common[key].value.copy(col(a)).lerp(col(b),evening).lerp(col(c),n);
    grade('zenith',0x4d66c6,0x4836a1,0x10173f);
    grade('air',0xff9e84,0xed659c,0x404594);
    grade('horizon',0xffdf99,0xff9a77,0x817eCA);
    grade('cloud',0xfff1b2,0xffbb84,0x9a92d6);
    grade('cloudShadow',0xf08e9d,0xac548b,0x393e84);
    grade('lightColor',0xffd29c,0xffac92,0x8aeaff);
    grade('sunColor',0xfffcd6,0xffde98,0xeee6ff);
    grade('foam',0xd8fffc,0xfadffa,0x77ebff);
    grade('deep',0x08679e,0x16578e,0x102863);
    grade('shallows',0x22d5cc,0x1bbabf,0x066d91);
    common.sun.value.set(.132-.045*phase,.098-.18*evening,-1);
    common.moon.value.set(.049+.033*phase,-.10+.224*smooth(.27,.86,phase),-1);
    common.keyLight.value.set(.42-.78*n,.55+.10*n,-.84).normalize();
    return n;
  }

  // Compact triangle builder. The ring loft also allows partially smoothed
  // normals, preserving the silhouette and small flat planes on the animals.
  class Geo {
    constructor() { this.p=[]; this.n=[]; this.c=[]; this.tags=[]; this.tag=0; this.transform=null; }
    tri(a,b,c,ca,cb=ca,cc=ca,na,nb,nc,soft=0) {
      const face=v().subVectors(b,a).cross(v().subVectors(c,a)).normalize();
      if (face.lengthSq()<1e-9) return;
      const put=(p,rgb,normal) => {
        const color=col(rgb);
        const norm=normal && soft ? face.clone().multiplyScalar(1-soft).addScaledVector(normal,normal.dot(face)>0?soft:-soft).normalize() : face;
        const pt=this.transform?this.transform(p):p;
        this.p.push(pt.x,pt.y,pt.z);
        this.c.push(color.x,color.y,color.z);
        this.n.push(norm.x,norm.y,norm.z);
        this.tags.push(this.tag);
      };
      put(a,ca,na);put(b,cb,nb);put(c,cc,nc);
    }
    quad(a,b,c,d,ca,cb=ca,cc=ca,cd=ca) {
      this.tri(a,b,c,ca,cb,cc);this.tri(a,c,d,ca,cc,cd);
    }
    // rows run along the length, columns around the body.
    loft(rows,colors,soft=0,closed=true) {
      const nr=rows.length, nc=rows[0].length;
      const get=(i,j)=>rows[clamp(i,0,nr-1)][closed?(j+nc)%nc:clamp(j,0,nc-1)];
      const normal=soft?rows.map((row,i)=>row.map((p,j)=>{
        const a=v().subVectors(get(i+1,j),get(i-1,j));
        const b=v().subVectors(get(i,j+1),get(i,j-1));
        return a.cross(b).normalize();
      })):null;
      for (let i=0;i<nr-1;i++) for(let j=0;j<nc-(closed?0:1);j++) {
        let k=(j+1)%nc;
        const a=rows[i][j],b=rows[i+1][j],c=rows[i+1][k],d=rows[i][k];
        const fill=(ii,jj) => typeof colors==='function'?colors(ii,jj,i,j):colors;
        let ca=fill(i,j),cb=fill(i+1,j),cc=fill(i+1,k),cd=fill(i,k);
        if(soft){
          let A=normal[i][j],B=normal[i+1][j],C=normal[i+1][k],D=normal[i][k];
          this.tri(a,b,c,ca,cb,cc,A,B,C,soft);this.tri(a,c,d,ca,cc,cd,A,C,D,soft);
        } else this.quad(a,b,c,d,ca,cb,cc,cd);
      }
      return this;
    }
    ball(x,y,z,rx,ry,rz,color,n=10,m=6,soft=.22,rot=null) {
      const rows=[];
      for(let i=0;i<=m;i++){
        const row=[],a=PI*(i/m-.5),w=max(.001,cos(a));
        for(let j=0;j<n;j++) {
          let q=TAU*j/n;
          let p=v(rx*w*cos(q),ry*sin(a),rz*w*sin(q));
          if (rot) p.applyEuler(rot);
          p.x+=x;p.y+=y;p.z+=z;row.push(p);
        }
        rows.push(row);
      }
      return this.loft(rows,color,soft);
    }
    tube(path,radii,color,n=6,soft=0) {
      let rows=[],last;
      for(let i=0;i<path.length;i++){
        const tangent=v().subVectors(path[min(path.length-1,i+1)],path[max(0,i-1)]).normalize();
        const u=v().crossVectors(tangent,last || (abs(tangent.z)>.89?v(1,0,0):v(0,0,1))).normalize();
        const w=v().crossVectors(u,tangent).normalize();
        last=w;
        const r=Array.isArray(radii)?radii[i]:radii;
        const row=[];
        for(let j=0;j<n;j++){
          let a=TAU*j/n;
          row.push(path[i].clone().addScaledVector(u,r*cos(a)).addScaledVector(w,r*sin(a)));
        }
        rows.push(row);
      }
      return this.loft(rows,color,soft);
    }
    build(){
      const g = new T.BufferGeometry();
      g.setAttribute('position',attr(this.p));g.setAttribute('normal',attr(this.n));
      g.setAttribute('paint',attr(this.c));g.setAttribute('tag',attr(this.tags,1));
      return g;
    }
    mesh(kind=0,extra={}) { return new T.Mesh(this.build(),painted(kind,extra)); }
  }

  const lighting = `
    uniform float time, night, pink, mirror;
    uniform vec3 sun, moon, keyLight, horizon, air, zenith, lightColor, sunColor;
    uniform vec3 cloud, cloudShadow, foam, deep, shallows;
    uniform sampler2D facet;
    float sat(float x){return clamp(x,0.,1.);}
    float sq(float x){return x*x;}
    float wave(vec2 p) {
      return .037*sin(dot(p,vec2(1.39,.71))+time*1.63)
          +.025*sin(dot(p,vec2(-.85,2.13))-time*1.94);
    }
  `;
  const skinVertex = lighting + `
    attribute vec3 paint;
    attribute float tag;
    uniform vec4 motion;
    uniform float flex;
    uniform float kind;
    varying vec3 wp, norm, color;
    varying float mark;
    void main(){
      vec3 p=position, N=normal;
      color=paint;
      mark=tag;
      if(kind == 1.0){ // dolphin — vertical travelling wave, flexing its tail stock
        float back=smoothstep(.48,2.95,-p.x);
        float phase=motion.x+1.26*p.x;
        float u=back*(.25+.57*motion.y)*sin(phase);
        float slope=back*motion.y*cos(phase)*.65;
        if(tag>1.5&&tag<2.5) p.y=.246+(p.y-.246)*motion.z;
        if(tag>3.5&&tag<4.5) p.y+=(abs(p.z)-.46)*(.11*sin(motion.x*.57)-.10);
        p.y+=u-flex*back;
        N.x-=flex*back*.55*N.y;
        N.x-=slope*N.y;
        p.z+=back*motion.w*.63;
      } else if(kind == 2.0){ // fish
        #ifdef USE_INSTANCING
          float t=instanceMatrix[3][0]*1.7+instanceMatrix[3][2]*.61;
          p.z+=smoothstep(-.1,.55,-p.x)*.13*sin(time*12.+t+5.*p.x);
          #ifdef USE_INSTANCING_COLOR
          if(tag<.5) color*=mix(instanceColor,vec3(1.),step(.84,paint.b)*.83);
          #endif
        #endif
      } else if(kind == 3.0){ // turtle
        if(tag>.5&&tag<1.5){
          float f=max(0.,abs(p.z)-.39);
          p.y+=motion.x*f;
          p.x+=motion.y*f*.29;
          N.z-=sign(p.z)*motion.x*N.y;
        }
        if(tag>1.5&&tag<2.5) p.y=.156+(p.y-.156)*motion.z;
      } else if(kind == 4.0){ // ray
        float a=abs(p.z);
        float k=motion.x-a*1.1;
        p.y+=a*a*.235*sin(k)*motion.y;
        N.z-=N.y*sign(p.z)*.43*a*sin(k)*motion.y;
        if(p.x<-.95) p.z+=.12*sin(p.x*2.+motion.x)*(-p.x-.95);
      } else if(kind == 5.0){ // palms and shore plants
        p.x+=tag*.14*sin(time*1.37+p.z*.62+p.x*.39);
        p.y+=tag*.10*sin(time*1.05+p.x*1.1);
      } else if(kind == 6.0){ // wings
        #ifdef USE_INSTANCING
          p.y+=abs(p.x)*.46*sin(time*4.3+instanceMatrix[3][0]*.58+abs(p.x));
        #endif
      }
      #ifdef USE_INSTANCING
        p=(instanceMatrix*vec4(p,1.)).xyz;
        N=mat3(instanceMatrix)*N;
      #endif
      wp=(modelMatrix*vec4(p,1.)).xyz;
      norm=normalize(mat3(modelMatrix)*N);
      vec3 pos=wp;
      if(mirror>.5) pos.y=-pos.y;
      else if(wp.y<0. && kind>0. && kind<4.5) {
        float w=1.-smoothstep(-.85,0.,wp.y);
        pos.x+=.024*w*sin(wp.z*5.2+time*2.8);
        pos.y+=w*(.08+.027*sin(wp.x*4.1+time*2.));
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }
  `;
  const skinFragment = lighting + `
    uniform float kind;
    varying vec3 wp,norm,color;
    varying float mark;
    void main(){
      if(mirror>.5&&wp.y<-.015)discard;
      vec3 V=cameraPosition-wp;
      float dist=length(V);
      V/=dist;
      vec3 N=normalize(norm);
      if(dot(N,V)<0.)N=-N;
      if(kind==7.){
        float light=sat(.19+color.r*.71+.26*dot(keyLight,N)+.14*N.y);
        vec3 g=mix(cloudShadow,cloud,light);
        float veil=exp(-9.*max(0.,(wp.y-4.8)/dist));
        gl_FragColor=vec4(mix(g,mix(horizon,air,.66),.35*veil),1.);
        return;
      }
      float nl=dot(N,keyLight);
      float fres=sq(1.-sat(dot(N,V)));
      float top=sat(.47+.53*N.y);
      vec3 tint=mix(vec3(.91,.93,1.07),vec3(1.06,.93,.86),top);
      vec3 shade=color*tint*(.64+.31*top+.18*max(0.,nl)) + vec3(.012,.052,.091)*(1.-top);
      float creature=step(.5,kind)*(1.-step(4.5,kind));
      float eye=creature*step(1.5,mark)*(1.-step(3.5,mark));
      if(creature>.0){
        float shine=max(0.,dot(reflect(-V,N),keyLight));
        float rim=fres*(.18+.73*max(0.,nl+.28));
        shade=color*mix(vec3(.67,.91,1.1),vec3(1.08,1.03,1.),top)*(.89+.15*top+.13*nl)
             + (1.-top)*vec3(.005,.054,.083);
        shade+=lightColor*(rim+.56*pow(shine,27.))*(1.-eye);
        shade+=vec3(.128,.19,.23)*pow(sat(N.y),7.)*(1.-eye);
        if(eye>.5)shade=color*(.85+.19*top);
        shade=mix(shade,shade*vec3(.65,.82,1.03)+vec3(.015,.04,.094)*top,night*.80);
      } else {
        shade+=lightColor*(.155*max(0.,nl)+.19*fres*max(0.,nl));
        shade*=mix(vec3(1.),vec3(.95,.77,.99),pink*.52);
        shade=mix(shade,shade*vec3(.24,.39,.65)+vec3(.022,.026,.095),night*.94);
      }
      if(kind==0.&&wp.y<-.26)discard;
      // Warm haze gathers on the ridges that face the setting sun.
      float scatter=sat(1.-length((V+normalize(sun))*vec3(4.,3.,1.)));
      shade+=vec3(.148,.057,.012)*scatter*(1.-night)*smoothstep(13.,38.,dist);
      float waterline=wp.y-wave(wp.xz);
      if(waterline<.065 && mirror<.5){
        float wet=1.-smoothstep(-.07,.016,waterline);
        vec2 uv=wp.xz*.058;
        float light=texture2D(facet,uv+vec2(.02,-.014)*time).b;
        vec3 blue=mix(deep,shallows,.54+.16*N.y);
        float haze=sat(-waterline*.38+.10);
        if(kind==0.) haze=sat(.4-waterline*2.4);
        if(kind==8.) haze=sat(.085-waterline*.184);
        if(kind==2.) haze*=.66;
        shade=mix(shade,mix(shade*vec3(.86,.99,1.07),blue,haze)+foam*light*.11,wet);
        if(eye<.5 && kind!=4. && kind!=2.)shade=mix(shade,foam,(1.-smoothstep(.004,.043,abs(waterline)))*(.69-.43*creature));
      }
      float fog=smoothstep(18.,85.,dist);
      vec3 mist=mix(mix(horizon,air,.42),vec3(.40,.43,.71),night*.50);
      shade=mix(shade,mist,.94*fog);
      float alpha=1.;
      if(creature>.5 && mirror<.5) {
        alpha=1.-smoothstep(.42,2.30,-waterline);
        if(alpha<.018)discard;
      }
      gl_FragColor=vec4(shade,alpha);
    }
  `;
  function painted(kind=0,extra={}) {
    return new T.ShaderMaterial({
      vertexShader:skinVertex,fragmentShader:skinFragment,
      uniforms:{...common,kind:U(kind),flex:U(0),motion:U(new T.Vector4()),...extra}, side:T.DoubleSide,transparent:kind>0&&kind<5,forceSinglePass:true
    });
  }
  function add(scene,obj,x=0,y=0,z=0){
    scene.add(obj);obj.position.set(x,y,z);return obj;
  }
  function board(scene,geo,vs,fs,uni,opt={}){
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
      uniforms:{...common,...uni},vertexShader:vs,fragmentShader:fs,
      depthWrite:false,...opt
    }));
    mesh.frustumCulled=false;scene.add(mesh);return mesh;
  }
  // Defer all random choices in the models to local seeded generators.
  return { T,PI,TAU,sin,cos,sqrt,hypot,exp,abs,max,min,pow,atan2,floor,random,
    clamp,mix,smooth,damp,wrap,v,seed,col,tint,blend,attr,U,common,light,Geo,lighting,painted,add,board };
})();
