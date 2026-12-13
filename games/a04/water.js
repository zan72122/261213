/* A low-resolution planar reflection and one pass for the air, distant water,
   sandy shallows and the moving web of light on the floor. */
'use strict';
Reef.ocean = function(renderer, camera, world) {
  const { T,PI,TAU,sin,cos,sqrt,hypot,exp,abs,max,min,pow,atan2,floor,
    clamp,mix,smooth,v,seed,col,tint,blend,attr,U,common,lighting,board }=Reef;

  function rippleTile(){
    const rand=seed(3817), size=256, bytes=new Uint8Array(size*size*4);
    const fields=[4,8,16,32,64].map(n=>{
      const data=Float32Array.from({length:n*n},rand);
      function at(i,j){return data[(i&(n-1))+n*(j&(n-1))];}
      return (x,y)=>{
        let a=x*n,b=y*n,i=floor(a),j=floor(b);
        let u=smooth(0,1,a-i),v=smooth(0,1,b-j);
        return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v);
      };
    });
    const cells=13,xy=Array.from({length:cells*cells},()=>[.08+.84*rand(),.08+.84*rand()]);
    function web(x,y){
      let a=1e3,b=a;
      const i=floor(x), j=floor(y);
      for(let k=i-1;k<=i+1;k++)for(let l=j-1;l<=j+1;l++){
        let p=xy[(k+cells)%cells+((l+cells)%cells)*cells];
        let d=(k+p[0]-x)**2+(l+p[1]-y)**2;
        if(d<a) {b=a;a=d;} else if(d<b)b=d;
      }
      let z=sqrt(b)-sqrt(a);
      return .76*exp(-16*z)+.24*exp(-4*z);
    }
    for(let j=0;j<size;j++) for(let i=0;i<size;i++){
      const x=i/size,y=j/size,k=(i+j*size)*4;
      const sw=fields[1](x,y),q=fields[1](y+.11,x);
      bytes[k]=255*(fields[2](x,y)*.60+fields[3](x,y)*.28+fields[4](x,y)*.12);
      bytes[k+1]=255*(fields[0](x,y)*.51+sw*.31+fields[2](y,x)*.18);
      bytes[k+2]=255*web(x*cells+sw*.44+.085*sin(y*TAU*9),y*cells+q*.44+.09*cos(x*TAU*7));
      bytes[k+3]=255*rand();
    }
    const tex=new T.DataTexture(bytes,size,size);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
    return tex;
  }
  common.facet.value=rippleTile();
  const backdrop=new T.Scene();
  const target=new T.WebGLRenderTarget(480,336,{depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  common.reflection.value=target.texture;
  const cached=U(false);
  // Keep submerged life and distant clouds out of the mirror pass.
  const mirrorCam=new T.PerspectiveCamera();
  mirrorCam.layers.set(2);
  const saveProjection=U(new T.Matrix4());
  const viewUV=`
    varying vec3 ray;
    varying vec2 nd;
    varying vec2 stillUV;
    uniform mat4 stored;
    void main(){
      nd=position.xy*.5+.5;
      ray=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
      vec4 q=stored*vec4(cameraPosition+ray*(28./-ray.z),1.);
      stillUV=q.xy/q.w*.5+.5;
      gl_Position=vec4(position.xy,1.,1.);
    }`;
  const skyMesh=board(backdrop,new T.PlaneGeometry(2,2),viewUV,lighting+`
    varying vec3 ray;
    varying vec2 nd;
    varying vec2 stillUV;
    uniform bool cached;
    uniform sampler2D reflection;
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float stars(vec2 p, float f) {
      vec2 u=p*f, cell=floor(u);
      float k=hash(cell);
      vec2 o=vec2(k,fract(k*76.633))*.8+.1;
      float star=1.-smoothstep(0.,.06+.13*k,length(fract(u)-o));
      float blink=.7+.30*sin(time*1.8+70.*k);
      return star*step(.79,k)*blink;
    }
    vec3 sky(vec2 p){
      float y=max(0.,p.y);
      float glow=length((p-sun.xy)*vec2(.87,1.12));
      float dist=length(p-sun.xy),luna=length(p-moon.xy);
      vec3 sky=mix(horizon,air,smoothstep(-.004,.148,y));
      sky=mix(sky,zenith,smoothstep(.055-.045*night,.237-.049*night,y));
      sky+=vec3(.18,.102,.023)*(1.-night)*exp(-glow*4.3);
      sky+=vec3(.077,.145,.22)*night*exp(-luna*5.6);
      vec2 uv=p*vec2(.81,2.5)+vec2(-time*.002,0.);
      vec3 w=texture2D(facet,uv*.46).rgb;
      float cirrus=smoothstep(.54,.81,w.g+.07*w.r);
      sky=mix(sky,cloud,.25*cirrus*smoothstep(.04,.12,y));
      if(night>.001){
        vec2 ss=p+vec2(time*.00043,0.);
        
        float glow=exp(-8.*abs(p.y-.245-p.x*.37+.13*(w.g-.5)));
        float dust=texture2D(facet,ss*vec2(.35,1.3)).r;
        float opacity=night*smoothstep(.009,.135,y);
        sky+=vec3(.24,.28,.65)*glow*(.085+dust*dust*.50)*opacity;
        float s=stars(ss,49.)+.65*stars(ss+17.,87.)+.41*stars(ss+3.,138.);
        sky+=vec3(.83,.94,1.)*opacity*s;
        float moonLight=(1.-smoothstep(.033,.0347,luna))*night;
        float cut=1.-smoothstep(.030,.0314,length(p-moon.xy-vec2(.012,.009)));
        sky+=vec3(.36,.57,.74)*(exp(-luna*24.)*.61+exp(-luna*8.)*.11)*night;
        sky=mix(sky,vec3(.99,1.,.91),moonLight*(1.-.91*cut));
      }
      float day=1.-smoothstep(.17,.96,night);
      vec3 gold=vec3(.98,.53,.15);
      sky+=gold*(exp(-19.*glow)*.48+exp(-5.*glow)*.08)*day;
      sky+=vec3(.072,.088,.093)*(1.-smoothstep(.043,.085,dist))*day;
      float disc=1.-smoothstep(.045,.0465,dist);
      sky=mix(sky,sunColor+vec3(.14,.092,.101),disc*day);
      // Long tapered streamers of apricot cloud in front of the sun.
      vec2 c=vec2(p.x*.19-time*.0008,p.y*3.7);
      float a=texture2D(facet,c).r;
      float streak=smoothstep(.63,.71,a)*(1.-smoothstep(.02,.118,y));
      sky=mix(sky,mix(cloudShadow,cloud,.67),streak*(.42+.28*night));
      return sky;
    }
    vec3 sea(vec3 dir) {
      float d=min(490.,-cameraPosition.y/dir.y);
      vec2 p=cameraPosition.xz+dir.xz*d;
      float far=smoothstep(13.,67.,d);
      float coast=1.-smoothstep(8.5,16.,d);
      float t=time;
      vec2 a=p*vec2(.045,.141)+vec2(.014,.018)*t;
      vec2 b=p*vec2(.036,-.078)+vec2(-.008,.032)*t;
      vec3 r=texture2D(facet,a).rgb;
      vec3 s=texture2D(facet,b+r.gr*.065).rgb;
      vec2 q=p*.022+vec2(.06,.009)*r.g;
      vec3 mottle=texture2D(facet,q).rgb;
      float pool=sat(.43+(.59-mottle.g)*1.05+(s.g-.5)*.28+.43*coast-.36*far);
      pool+=.42*smoothstep(5.,11.,abs(p.x))*(1.-far);
      float fac=.53*r.r+.47*s.r;
      float swell=(fac-.5)*1.5+(s.g-.5)*.27;
      // Irregular glints and refracted caustics above a gently sloping lagoon.
      vec3 water=mix(deep,shallows,sat(pool+swell*.19));
      water+=vec3(.024,.078,.056)*(mottle.r-.5)*1.25;
      water+=vec3(.055,.094,.074)*swell;
      vec2 caust=p*vec2(.066,.073)+.029*vec2(s.g,r.g)+.011*vec2(fac,s.r);
      vec3 beam=texture2D(facet,caust+vec2(.0034,-.0041)*t).rgb;
      float net=texture2D(facet,caust.yx*1.08+vec2(.0041,.0016)*t).b;
      float depth=(1.-smoothstep(8.,22.,d));
      float line=pow(sat(beam.b+.44*net),1.54);
      water+=(.48+.58*coast)*vec3(.39,.43,.26)*line*depth*(1.-night*.32);
      water+=vec3(.30,.46,.38)*pow(sat(pool),4.)*.49*(.17+.52*coast)*(.63+.68*mottle.r)*(1.-night*.78);
      vec2 lightPos=mix(sun.xy,moon.xy,night);
      float x=dir.x/(-dir.z);
      float edge=abs(x-lightPos.x);
      
      
      float energy=(.34+.66*sat(.92-night+.2))*(1.-.68*pink);
      float skyAmount=sat(.08+far*.83+pow(sat(1.+dir.y*2.8),4.)*.38+swell*.27);
      vec3 skyColor=mix(mix(air,horizon,.25+far*.50),vec3(.46,.56,.93),night*.52);
      water=mix(water,skyColor,skyAmount*(.74+.17*far));
      vec2 woff=vec2((s.r+r.g-1.)*.023,(fac-.5)*.108+(r.g-.5)*.031);
      vec2 reflectedUV=cached?stillUV:nd;
      vec4 land=texture2D(reflection,clamp(reflectedUV+woff*(1.-far*.55),vec2(.002),vec2(.998)));
      if(cached)land.rgb*=mix(vec3(1.),vec3(.24,.43,.74),night);
      float strength=sat(.28+far*.64+.20*(1.-depth));
      water=water*(1.-land.a*strength)+land.rgb*strength;
      vec3 shine=mix(vec3(1.,.48,.135),vec3(.31,.76,1.),night);
      float path=exp(-edge*(8.7+2.52*far));
      float direct=path*(1.-land.a*.96)*energy*smoothstep(6.6,18.,d);
      float narrow=abs(x-lightPos.x+.018*swell);
      float broad=smoothstep(.40,.77,fac+.09*r.g);
      water=mix(water,mix(air,lightColor,.67),sat((.33+.46*far+.49*broad)*direct));
      float flicker=fac+.21*(s.g-.5)+r.b*.077;
      float trail=1.-smoothstep(.003,.055+.065*(1.-far),narrow);
      float fleck=smoothstep(.587,.63,flicker+.25*trail+.05*far);
      water+=direct*(shine*.64+vec3(.31,.24,.174))*fleck;
      water+=direct*shine*(.081+trail*.31);
      float foamTip=smoothstep(.737,.777,flicker);
      water=mix(water,foam,foamTip*(.72-.32*far));
      float rim=smoothstep(63.,207.,d);
      water=mix(water,mix(horizon,air,.16),rim*.73);
      return mix(water,mix(air,horizon,.86)*.97,smoothstep(202.,480.,d)*.78);
    }
    void main(){
      vec3 dir=normalize(ray);
      vec3 light=dir.y>=-.005 ? sky(ray.xy/(-ray.z)) : sea(dir);
      float vign=dot(nd-.5,nd-.5);
      light*=1.-vign*.184;
      gl_FragColor=vec4(light,1.);
    }
  `,{cached,stored:saveProjection}, {depthTest:false});
  // When a device is slow, keep the coast in a pair of off-screen views.
  // The changing view matrix reprojects them; water, animals and the glints
  // in front still get a full new pose each frame.
  let fresh=false;
  const still=new T.PerspectiveCamera();
  const panorama=new T.Scene();
  const view=()=>new T.WebGLRenderTarget(1,1,{stencilBuffer:false});
  const daylight=view(),moonlight=view(),lagoon=view();
  board(panorama,skyMesh.geometry,viewUV,lighting+`
    varying vec2 nd,stillUV;
    uniform sampler2D daylight,moonlight,lagoon;
    void main(){
      vec2 uv=stillUV;
      uv.x+=.00095*sin(time*1.37+uv.x*32.+uv.y*5.)*smoothstep(.52,.78,uv.y);
      vec4 shore;
      if(night<.001)shore=texture2D(daylight,uv);
      else if(night>.999)shore=texture2D(moonlight,uv);
      else shore=mix(texture2D(daylight,uv),texture2D(moonlight,uv),night);
      shore.rgb*=mix(vec3(1.),vec3(.99,.73,.91),pink);
      vec3 sea=texture2D(lagoon,nd).rgb;
      gl_FragColor=vec4(sea*(1.-shore.a)+shore.rgb,1.);
    }`,{stored:saveProjection,daylight:U(daylight.texture),moonlight:U(moonlight.texture),
       lagoon:U(lagoon.texture)},{depthTest:false});
  function size(width,height) {
    const w=clamp(floor(width*.41),240,555);
    target.setSize(w,max(110,floor(w*height/width)));
    fresh=false;
  }
  function pass(to,scene,cam,alpha=0) {
    renderer.setRenderTarget(to);
    renderer.setClearColor(0,alpha);
    renderer.clear();
    renderer.render(scene,cam);
  }
  function bake(){
    const width=renderer.domElement.width,height=renderer.domElement.height;
    const w=clamp(floor(width*1.18),560,1460),h=floor(w*height/width);
    daylight.setSize(w,h);moonlight.setSize(w,h);
    const t=common.time.value;
    still.fov=2.*Math.atan(Math.tan(camera.fov*PI/360)*1.16)*180/PI;
    still.position.set(0,4.67,10);still.rotation.x=-.182;still.layers.set(1);
    still.aspect=camera.aspect;
    still.updateMatrixWorld();still.updateProjectionMatrix();
    saveProjection.value.multiplyMatrices(still.projectionMatrix,still.matrixWorldInverse);
    Reef.light(0);pass(daylight,world,still);
    common.mirror.value=1;
    pass(target,world,still);
    common.mirror.value=0;
    Reef.light(72);pass(moonlight,world,still);
    Reef.light(t);
    fresh=true;
  }
  function paint(effects,frame,quality=0) {
    cached.value=quality>=2;
    if(cached.value){
      if(!fresh)bake();
      camera.layers.set(0);
      const w=clamp(floor(renderer.domElement.width*(quality>=3 ? .55 : .74)),284,985);
      lagoon.setSize(w,max(160,floor(w/camera.aspect)));
      pass(lagoon,backdrop,camera,1);
      pass(null,panorama,camera,1);
    }else{
      camera.layers.enable(1);
      if(!quality||frame%2===0||!frame){
        common.mirror.value=1;
        mirrorCam.position.copy(camera.position);
        mirrorCam.quaternion.copy(camera.quaternion);
        mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
        mirrorCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        pass(target,world,mirrorCam);
        common.mirror.value=0;
      }
      pass(null,backdrop,camera,1);
    }
    renderer.render(world,camera);
    renderer.render(effects,camera);
  }
  return {paint,size,backdrop};
};
