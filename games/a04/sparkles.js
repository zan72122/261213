/* Only three dynamic buffers for all the little surface shadows, wake
   ribbons and camera-facing drops. Nothing is allocated per draw call. */
'use strict';
Reef.sparkles=function(world,effects,camera) {
  const {T,PI,TAU,sin,cos,sqrt,hypot,exp,abs,max,min,pow,atan2,floor,
    clamp,mix,smooth,damp,wrap,v,seed,col,tint,blend,attr,U,common,lighting,Geo,add,board}=Reef;
  const random=seed(273205);
  const choose=(a,b)=>mix(a,b,random()),tmp=v();
  const gold=0xffdf63, seafoam=0xeaffff, electric=0x75fff8;
  const skyTints=[0xffec7a,0xffba61,0xff8492,0x90ffdb,0xa4dfff,0xe1b6ff];
  const hue=i=>skyTints[i%skyTints.length];
  let now=0,n=0;

  // Batches keep their GPU storage. 'used' counts quads.
  function batch(count,vs,fs,priority,blendMode=T.NormalBlending) {
    const g=new T.BufferGeometry();
    const set=(name,size)=>{
      const a=new T.BufferAttribute(new Float32Array(count*4*size),size);
      g.setAttribute(name,a);a.setUsage(T.DynamicDrawUsage);return a;
    };
    const pos=set('position',3),base=set('uv',2),tint=set('rgba',4),aux=set('aux',2);
    const index=[];
    for(let i=0;i<count;i++){
      let j=i*4;
      index.push(j,j+1,j+2,j,j+2,j+3);
      base.setXY(j,-1,-1);base.setXY(j+1,1,-1);base.setXY(j+2,1,1);base.setXY(j+3,-1,1);
    }
    g.setIndex(index);
    const m=board(effects,g,vs,fs,{}, {side:T.DoubleSide,transparent:true,blending:blendMode,forceSinglePass:true});
    m.renderOrder=priority;
    const b={pos,tint,aux,m,used:0,count,finish(){
      m.visible=b.used>0;
      for(let a of [pos,tint,aux]){
        a.clearUpdateRanges();
        if(b.used)a.addUpdateRange(0,b.used*4*a.itemSize);
        a.needsUpdate=true;
      }
      g.setDrawRange(0,b.used*6);b.used=0;
    }};
    return b;
  }
  const vs=`
    attribute vec4 rgba;
    attribute vec2 aux;
    varying vec2 tc;
    varying vec4 ink;
    varying float style;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      tc=uv;ink=rgba;style=aux.y;
      p.xy+=uv*aux.x;
      gl_Position=projectionMatrix*p;
    }`;
  const dots=batch(850,vs,lighting+`
    varying vec2 tc;
    varying vec4 ink;
    varying float style;
    void main(){
      float rr=dot(tc,tc);
      if(rr>1.)discard;
      float d=sqrt(rr);
      vec3 c=ink.rgb;
      float a=ink.a;
      if(style<.5){ // sunlit water drops
        float b=1.-smoothstep(.03,.34,length(tc-vec2(-.26,.31)));
        float s=1.-smoothstep(.11,.93,d);
        c=mix(ink.rgb,c*.75+vec3(.10,.26,.38),.73-s*.68);
        c+=b*.64;
        a*=1.-smoothstep(.67,1.,d);
      }else if(style<1.5){ // open four-point star
        vec2 f=abs(tc);
        float z=(f.x+.065)*(f.y+.083);
        float k=(1.-smoothstep(.075,.098,z))*(1.-smoothstep(.62,.99,d));
        c=mix(ink.rgb,vec3(1.),k*.92);
        a*=max(k,.34*pow(1.-d,2.));
      }else if(style<2.5){ // air bubbles with reflected sunset and a curved catchlight
        vec2 q=tc;
        float outer=smoothstep(.76,.99,d),inner=smoothstep(.5,.93,d);
        float shine=1.-smoothstep(.021,.078,abs(d-.82));
        float high=smoothstep(.47,.78,dot(q,vec2(-.67,.735)));
        float low=smoothstep(.55,.78,dot(q,vec2(.46,-.88)));
        c=mix(vec3(.16,.78,.97),vec3(1.,.69,.65),.5+q.x*q.y);
        c=mix(c,vec3(1.,.97,.83),smoothstep(.03,.6,q.y));
        c=mix(c,vec3(.32,1.,.97),smoothstep(.12,.79,-q.y));
        float spot=1.-smoothstep(.074,.125,length((q-vec2(-.39,.56))*vec2(.9,1.12)));
        float dot2=1.-smoothstep(.02,.046,length(q-vec2(-.14,.693)));
        float edge=smoothstep(.932,.968,d);
        c+=vec3(.24,.22,.29)*inner;
        float bright=sat(spot+dot2+shine*(high+low)*1.27);
        c=mix(c,vec3(1.),bright);
        a*=(.078+.14*inner+.32*outer+.48*edge+bright*.89)*(1.-smoothstep(.974,1.,d));
      }else if(style<3.5){
        a*=exp(-4.9*rr)*(1.-smoothstep(.68,1.,d));
      }else{
        a*=1.-smoothstep(.43,1.,d);
      }
      gl_FragColor=vec4(c,sat(a));
    }`,5);
  const shade=batch(52,vs,`
    varying vec2 tc;
    varying vec4 ink;
    void main(){float t=max(0.,1.-dot(tc,tc));gl_FragColor=vec4(ink.rgb,ink.a*t*t);}
  `,1);
  const strands=batch(3600,vs,`
    varying vec4 ink;
    void main(){gl_FragColor=ink;}
  `,3);

  function dot(x,y,z,r,c,a=1,style=0) {
    if(a<.006||r<.0001||dots.used>=dots.count)return;
    c=col(c);
    const j=4*dots.used++;
    for(let i=j;i<j+4;i++){
      dots.pos.setXYZ(i,x,y,z);dots.tint.setXYZW(i,c.x,c.y,c.z,a);dots.aux.setXY(i,r,style);
    }
  }
  function shadow(x,y,z,rx,rz,angle,opacity=.38,color=0x062f62){
    if(shade.used>=shade.count||opacity<=0)return;
    const j=4*shade.used++,k=cos(angle),s=sin(angle),c=col(color);
    for(let i=0;i<4;i++){
      let u=i===0||i===3?-rx:rx,w=i<2?-rz:rz;
      shade.pos.setXYZ(j+i,x+k*u-s*w,y,z+s*u+k*w);
      shade.tint.setXYZW(i+j,c.x,c.y,c.z,opacity);
    }
  }
  let fromX,fromZ,fromY,fromDX,fromDZ,fromDY,fromA;
  function thread(first,x,y,z,dx,dy,dz,color,alpha){
    const b=strands;
    if(!first&&b.used<b.count&&(alpha>0.003||fromA>0.003)){
      const j=b.used++*4,c=col(color);
      b.pos.setXYZ(j,fromX+fromDX,fromY+fromDY,fromZ+fromDZ);
      b.pos.setXYZ(j+1,fromX-fromDX,fromY-fromDY,fromZ-fromDZ);
      b.pos.setXYZ(j+2,x-dx,y-dy,z-dz);
      b.pos.setXYZ(j+3,x+dx,y+dy,z+dz);
      b.tint.setXYZW(j,c.x,c.y,c.z,fromA);b.tint.setXYZW(j+1,c.x,c.y,c.z,fromA);
      b.tint.setXYZW(j+2,c.x,c.y,c.z,alpha);b.tint.setXYZW(j+3,c.x,c.y,c.z,alpha);
    }
    fromX=x;fromZ=z;fromY=y;fromDX=dx;fromDZ=dz;fromDY=dy;fromA=alpha;
  }
  function ring(x,z,r,width,color,alpha,phase=0,broken=.2,skew=1){
    if(alpha<=.015||width<.001)return;
    const segments=r<.45?17:r<1.6?35:51;
    for(let i=0;i<=segments;i++){
      const q=i*TAU/segments;
      const edge=sin(3*q-phase)*.03+cos(8*q+phase*.93)*.012;
      const noise=clamp(1.-broken+broken*(sin(5*q+phase)*.8+cos(2*q-phase)*.81),.05,1.3);
      let rr=r*(1.+edge),w=width*noise;
      let k=cos(q),s=sin(q);
      thread(i===0,x+k*rr,.057+.018*sin(3*q+phase),z+skew*s*rr,w*k,0,w*s,color,alpha*noise);
    }
  }

  const particles=[],ripples=[],comets=[],skyLights=[],fountains=[],track=[];
  function ripple(x,z,s=1,c=seafoam,age=0,speed=1.47) {
    if(ripples.length>=26)ripples.shift();
    ripples.push({x,z,s,c,age,speed});
  }
  function speck(x,y,z,dx,dy,dz,r,style,c,life,g,alpha=1) {
    if(particles.length>=426)particles.shift();
    particles.push({x,y,z,dx,dy,dz,r,style,c,life,g,alpha,age:0});
  }
  function splash(x,z,size=1,angle=0,brilliant=false){
    const c=brilliant?0xfff1a4:seafoam;
    if(size>.82)fountains.push({x,z,size,angle,age:0,brilliant});
    for(let i=0;i<floor(53*size);i++){
      let a=random()*TAU,d=choose(.35,1.31)*size;
      let s=sin(a),k=cos(a);
      let h=choose(1.54,5.04)*sqrt(size);
      speck(x+.46*k*size,.053,z+.44*s*size,
        cos(angle)*.38+d*k,h,d*s+sin(angle)*.42,choose(.022,.085)*size,
        i%5===0&&brilliant?1:i%9===0?2:0,i%4?seafoam:c,.44+h*.134,10);
    }
    ripple(x,z,1.46*size,c,.03);
    ripple(x,z,1.18*size,seafoam,-.166);
    ripple(x,z,1.24*size,electric,-.41);
  }
  // Arcing sheets peel away from the crown of the splash. Fresh water is
  // moving faster than the older spray above it, so each sheet narrows
  // into a droplet, falls under gravity, then leaves a fading surface ring.
  function sprayCrown(dt){
    for(let i=fountains.length-1;i>=0;i--){
      const q=fountains[i],k=sqrt(q.size),t=(q.age+=dt)/k;
      if(t>1.18){fountains.splice(i,1);continue;}
      const settle=1.-smooth(.29,.94,t);
      for(let j=0;j<16;j++){
        const a=q.angle+j*TAU/16+.127*sin(j*17.7);
        const u=cos(a),w=sin(a);
        const height=(4.26+1.86*cos(j*4.73)+.69*sin(j*7.13))*(q.brilliant?1.03:1.13);
        const spin=.18*sin(j*47.41);
        const push=1.44+.89*sin(j*1.93);
        let px,py,pz;
        for(let b=0;b<=8;b++){
          const f=b/8;
          const h=t*f;
          let radius=.38+push*h+spin*f;
          px=q.x+k*(u*radius+.33*t*cos(q.angle));
          pz=q.z+k*(w*radius+.33*t*sin(q.angle));
          py=.04+k*max(0,h*(height-5.31*h));
          const width=k*(.023+.147*(1-f))*(1.-smooth(.5,1.,t))*(.81+.36*sin(j*9.11));
          const alpha=settle*(.81-.53*f)*(.65+.35*cos(j*.89));
          thread(b===0,px,py,pz,-w*width,0,u*width,j%4?seafoam:electric,alpha);
        }
        let opacity=1.-smooth(.6,1.1,t);
        if(py>.05){
          dot(px,py,pz,k*(.045+.026*settle),seafoam,opacity,0);
          if(j%3===0)dot(px,py,pz,k*.167,j%2?gold:seafoam,opacity,1);
          dot(px+.067*u,py+.21*k,pz+.078*w,.032*k,seafoam,opacity,0);
        }
      }
      let radius=(.42+1.21*t)*k;
      ring(q.x,q.z,radius,k*(.094-.059*t),seafoam,.88*settle,now*3.63,.48);
      for(let j=0;j<34;j++){
        const a=j*TAU/34+.12*sin(j*13);
        let r=radius+.22*cos(now*4.12+j*1.891);
        dot(q.x+r*cos(a),.131+.171*settle*(1.+cos(j*1.72)),q.z+r*sin(a),k*(.062+.079*settle),seafoam,.85*settle,0);
      }
    }
  }
  function tap(x,z,index=0){
    const tone=hue(index);
    ripple(x,z,.93,tone);
    ripple(x,z,.67,seafoam,-.122);
    for(let i=0;i<15;i++){
      const a=i*TAU/15,r=choose(.4,1.33);
      speck(x,.11,z,r*cos(a),choose(1.15,2.16),r*sin(a),i%3?.043:.102,i%3?0:1,
        i%4?tone:seafoam,.6,3.5);
    }
  }
  function path(x,z,index,stroke){
    if(track.length>60)track.shift();
    track.push({x,z,c:hue(index),born:now,stroke});
    if(track.length%2===0)ripple(x,z,.317,hue(index),0,1.38);
    speck(x,.067,z,0,.33,0,.089,1,hue(index),1.,.25);
    speck(x,.064,z,.11,.21,.13,.07,2,seafoam,.92,0);
  }
  function drawing(){
    while(track.length&&now-track[0].born>1.78)track.shift();
    for(let layer of [1,0]){
      for(let i=0;i<track.length;i++){
        let p=track[i],prev=track[i-1],next=track[i+1];
        let a=(now-p.born)/1.78;
        const start=!prev||prev.stroke!==p.stroke||hypot(prev.x-p.x,prev.z-p.z)>1.31;
        const end=!next||next.stroke!==p.stroke;
        let from=start?p:prev,to=end?p:next;
        let dir=atan2(to.z-from.z,to.x-from.x),rx=sin(dir),rz=-cos(dir);
        let swell=.038*sin(i*1.3+now*6.)*a;
        let width=(layer?.112:.034)*(1.-.65*a);
        const opacity=(1.-smooth(.04,1.,a))*(layer?.28:.83);
        thread(start,p.x+rx*swell,.061,p.z+rz*swell,width*rx,.009,width*rz,p.c,opacity);
        if(layer===0)dot(p.x,.095,p.z,.101*(1.-a),seafoam,opacity,i%3?0:1);
      }
    }
  }
  function halo(x,z,amount=1) {
    for(let i=0;i<12;i++){
      let a=i*TAU/12;
      speck(x+.65*cos(a),.06,z+.68*sin(a),cos(a)*.52,choose(.52,1.28)*amount,sin(a)*.52,.12,2,gold,1.8,.4);
    }
  }

  // Five plump arms, bevels on both sides. This little star is the only
  // object inviting a tap. Its colour also tints the next trail of foam.
  function makeStar(){
    const g=new Geo(),points=[];
    for(let j=0;j<5;j++){
      for(let [da,r] of [[-.35,.57],[-.11,.953],[0,1.],[.11,.953],[.35,.57],[.5,.501]]){
        const a=PI/2+(j+da)*TAU/5;
        points.push(v(r*cos(a),r*sin(a),0));
      }
    }
    for(let s of [-1,1]){
      const rows=[[.001,.38],[.67,.274],[.91,.146],[1,0]].map(([scale,z])=>
        points.map(p=>v(p.x*scale,p.y*scale,s*z*(1.05-.34*p.lengthSq()*scale))));
      g.loft(rows,(i,j)=>[0xfffdd7,0xffdf49,0xffae2d,0xff8732][i],.54);
    }
    const star=board(effects,g.build(),`
      attribute vec3 paint;
      varying vec3 base,N;
      void main(){
        base=paint;N=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,`
      varying vec3 base,N;
      uniform vec3 gift;
      void main(){
        vec3 norm=normalize(N)*sign(N.z);
        float top=dot(norm,vec3(-.47,.68,.56));
        vec3 c=mix(base,base*gift*vec3(1.,1.35,1.65),.68);
        c+=vec3(.38,.34,.2)*max(0.,top-.26);
        c+=vec3(.61,.72,.613)*pow(max(0.,top),18.);
        gl_FragColor=vec4(c,1.);
      }`,{gift:U(v(1,1,1))},{side:T.DoubleSide,depthWrite:true});
    return star;
  }
  const star=makeStar();
  let focus={x:3.84,y:.976,z:-1.2,scale:1,index:0,visible:true};
  function bubble(target){
    star.visible=target.visible;
    if(!star.visible)return;
    const {x:groundX,z:groundZ,scale:s,index}=target;
    const x=target.flyX??groundX,y=target.flyY??target.y,z=target.flyZ??groundZ;
    const carry=target.carry||0;
    const a=now*2.37;
    const c=hue(index);
    const R=.716*s;
    star.position.set(x,y,z);
    star.scale.setScalar(.481*s);
    star.quaternion.copy(camera.quaternion);
    star.rotateY(.47*sin(now*1.76)+.13);
    star.rotateZ(.20*sin(now*1.93)+.16);
    star.material.uniforms.gift.value.copy(col(c));
    shadow(x,-.38,z,.99*s,.79*s,0,.36*(1.-carry));
    // The back glow and coloured shards are separated in depth, so the star
    // is freely occluded by the dolphin as it swims through.
    dot(x,y,z-.08,1.29*s,0xffe972,.33,3);
    dot(x,y,z+.089,R,c,1.-carry,2);
    dot(x-R*.758,y+R*.696,z+.21,.151*s,0xfffbe8,.71+.28*sin(a),1);
    dot(x+R*.863,y-R*.40,z+.21,.09*s,c,.63+.23*cos(a),1);
    if(carry>.07)return;
    for(let j=0;j<2;j++){
      let t=(now*.71+j*.5)%1;
      ring(x,z,(.386+t*.77)*s,(.021+.011*sin(t*PI))*s,j?c:seafoam,(1.-t)*.81,now*1.89+j,.49);
    }
    dot(x,.16,z,.41*s,c,.36,3);
    for(let j=0;j<5;j++){
      let q=now*1.7+TAU*j/5,t=(now*.74+j*.73)%1;
      dot(x+.276*cos(q),.03+t*.51,z+.224*sin(q),(.047+t*.035)*s,c,.83*sin(t*PI),j%2?1:0);
    }
  }
  // Stars stay high over the channel. Together their lights trace a
  // second dolphin; each leap plays through the shape again.
  const shape=[[-.058,.168],[-.118,.211],[-.183,.209],[-.206,.234],[-.202,.2],
    [-.247,.158],[-.27,.109],[-.306,.11],[-.279,.09],[-.265,.063],[-.259,.113],
    [-.2,.157],[-.168,.155],[-.179,.125],[-.142,.15],[-.096,.148],[-.042,.153]];
  let starCount=0, complete=-50;
  function launchStar(x,y,z,index=0){
    const id=starCount++%shape.length;
    const c=hue(index);
    comets.push({x,y,z,id,c,age:0,life:1.31+.06*(id%3)});
    for(let i=0;i<26;i++){
      const q=TAU*i/26,speed=choose(.68,2.87);
      speck(x,y,z,cos(q)*speed,sin(q)*speed+1.22,choose(-1.71,1.71),choose(.041,.19),
        i%2?1:0,i%4?c:seafoam,choose(.53,1.34),3.85);
    }
  }
  const skyPoint=i=>{
    const [a,b]=shape[i], depth=42;
    let swim=skyLights.length===shape.length?sin(now*2.83+a*19.)*(.12+.49*smooth(0,1,1.-(now-complete)/2.6))*smooth(-.05,-.26,a):0;
    return v((a+.007)*depth+camera.position.x,4.67+(.011+.724*b)*depth+swim,10-depth);
  };
  function stars(dt){
    for(let j=comets.length-1;j>=0;j--){
      const p=comets[j],k=clamp((p.age+=dt)/p.life),end=skyPoint(p.id);
      for(let i=0;i<18;i++){
        let a=max(0,k-i*.013),u=a*(1.45-.45*a),b=sin(PI*a);
        let x=mix(p.x,end.x,u)+b*2.46,y=mix(p.y,end.y,u)+b*2.43;
        let z=mix(p.z,end.z,u);
        let factor=(10.-z)/15;
        if(i===0){
          dot(x,y,z,factor*.355,p.c,.95,3);
          dot(x,y,z,factor*.236,0xfffaa0,1,1);
        }
        dot(x,y,z,factor*(.067-.0032*i),i%4?p.c:seafoam,1-i/18.,0);
        if(i%4===0)dot(x+.21*sin(j+i+k*17),y+.223*cos(i+k*14),z,.056*factor,p.c,.83,1);
      }
      if(k>=1){
        skyLights[p.id]={color:p.c,born:now};
        if(skyLights.length===shape.length)complete=now;
        comets.splice(j,1);
      }
    }
    for(let i=0;i<skyLights.length;i++){
      if(!skyLights[i])continue;
      const {color,born}=skyLights[i];
      const p=skyPoint(i),age=now-born,f=exp(-age*3.8);
      const pulse=max(0.,1.-abs(now-complete-i*.064)*3.);
      const r=(.182+.042*sin(now*3+i)+.44*f+.19*pulse)*(1.+.24*n);
      dot(p.x,p.y,p.z,r*2.,color,.43+.27*n,3);
      dot(p.x,p.y,p.z,r,color,.9,1);
      if(f>.033)for(let j=0;j<6;j++){
        let a=TAU*j/6;
        dot(p.x+cos(a)*(1.-f),p.y+sin(a)*(1.-f),p.z,.162*f,color,.96,1);
      }
      const k=(i+1)%shape.length;
      if(!skyLights[k])continue;
      const q=skyPoint(k),ink=0xffefc2;
      let alpha=(.27+.48*n)*smooth(0,.47,min(age,now-skyLights[k].born));
      const width=.023,h=atan2(q.y-p.y,q.x-p.x);
      thread(true,p.x,p.y,p.z,-sin(h)*width,cos(h)*width,0,ink,alpha);
      thread(false,q.x,q.y,q.z,-sin(h)*width,cos(h)*width,0,ink,alpha);
    }
  }
  // Small caustic flashes have fixed locations in the water, with varying
  // phases rather than per-frame noise. They light up again at night.
  const flickers=Array.from({length:154},(_,i)=>{
    const z=choose(-17,2.6),w=(10-z)*.55;
    return {x:choose(-w,w),z,a:random()*TAU,r:choose(.035,.131),speed:choose(.67,2.38)};
  });
  function glitter(){
    for(let i=0;i<flickers.length;i++){
      const f=flickers[i],a=now*f.speed+f.a;
      let alpha=pow(max(0,cos(a)),8.);
      if(alpha<.014)continue;
      let r=f.r*(.54+.69*alpha);
      const c=i%4?(n>.58?electric:seafoam):0xffef97;
      dot(f.x+.12*sin(a),.12+.024*cos(f.a+now*2.13),f.z,r,c,.97*alpha,i%3?1:4);
      if(n>.01||r>.091)dot(f.x,.08,f.z,2.28*r,c,(.14+.26*n)*alpha,3);
    }
    if(n>.03){
      for(let i=0;i<46;i++){
        let f=flickers[i],k=f.a+.91*now;
        let x=(i%2?1:-1)*(9.5+6*abs(cos(f.a)))+sin(k)*.426,z=-15.5+cos(f.a*1.34)*2.8;
        let a=n*(.46+.43*sin(k*1.5));
        let y=1.44+1.16*abs(sin(f.a))+.315*sin(k);
        dot(x,y,z,.38,0xffd860,a*.52,3);
        dot(x,y,z,.064,0xfff6aa,a,0);
      }
    }
  }
  function wakes(friends,hero){
    if(!friends)return;
    const {dolphin,turtle,ray,school}=friends;
    let {x,y,z}=dolphin.position;
    let k=dolphin.scale.x;
    let a=-dolphin.rotation.y,c=cos(a),s=sin(a);
    let rise=clamp((y-.23)/3.7);
    shadow(x+.29*k*c,-.63,z+.31*k*s,2.86*k,1.43*k,a,(.77-rise*.54));
    shadow(x+.61*k*c,-.17,z+.61*k*s,1.93*k,1.08*k,a,.38*(1.-rise));
    const speed=hero?.speed||.52;
    const flow=clamp(speed/5);
    let wake=(1.-smooth(.39,.88,y))*(1.-smooth(-.24,-.64,y));
    if(wake>.01)for(let side of [-1,1]){
      // Gently breaking bow waves that curve around the melon, then flare
      // behind the tail. Separate ribbons for the inner and outer lips.
      for(let i=0;i<3;i++){
        for(let j=0;j<=28;j++){
          let u=j/28;
          let along=(1.38-3.57*u-flow*1.86*u-i*.46)*k;
          let edge=.14+.68*(1.-exp(-13*u))-.18*u+.31*u*u+.49*flow*u;
          if(i>0)edge+=.22*i*(.46+u);
          let curl=sin(now*4.3+i+u*21.+side*1.5);
          let off=side*k*(edge+.058*curl+.021*cos(now*3.05+27.1*u));
          let w=k*(.039+.022*flow)*pow(max(0.,sin(u*PI)),.72)*(1.+.8*curl)/(1.+i*.52);
          const x0=x+c*along-s*off,z0=z+s*along+c*off;
          const alpha=clamp(1.-u*.73+.197*curl-.18*i)*wake*smooth(.01,.127,u);
          let col=i===0?common.foam.value:n>.32?electric:seafoam;
          thread(j===0,x0,.049+.029*cos(u*13.28-now*2.8),z0,-w*s,w*.15,w*c,col,alpha);
          if(j%3===2&&i===0)dot(x0,.097+.042*curl,z0,k*(.022+flow*.028),col,alpha,0);
        }
      }
    }
    if(hero?.leap){
      const jump=hero.leap;
      // Droplets peel off the flukes, tracing the actual jump trajectory.
      const line=jump.trail;
      // Water streams briefly hold the shape of the flukes' curved path.
      if(line.length>2)for(let s of [-1,1]){
        let first=true;
        for(let j=0;j<line.length;j++){
          const p=line[j],u=(now-p.t)/.82;
          if(u>1.)continue;
          let q=sin(u*6.13+p.t*8.5+s);
          const dist=.43+u*(.29+.26*q),height=p.y-.83*u*u+.068*q;
          const x=p.x+dist*s*sin(p.heading)-u*.22*jump.side;
          const z=p.z-dist*s*cos(p.heading);
          const r=(.058+.046*q)*(1.-u*u)*(.63+.48*sin(PI*u));
          const color=jump.acrobat?hue(jump.index+(s===1?1:0)):s===1?electric:0xfff4be;
          thread(first,x,height,z,r*.84,.26*r,r*.22,color,.73*(1.-u*u));
          first=false;
          const w=.37*u*sin(p.t*23.4+s*3.72);
          if((j+1)%3===0)dot(x+w,height+.083*q,z,.086+.079*(1.-u),color,.91*(1.-u*u),1);
          dot(x-w*.99,height-u*.35,z+u*.18,.043+.021*q,seafoam,.91*(1.-u*u),0);
        }
      }
      if(line.length>2)for(let j=0;j<line.length;j++){
        const p=line[j],u=(now-p.t)/.68;if(u>=1)continue;
        const a=1.-u*u;
        for(let s of [-1,1]){
          let xx=p.x+.43*s*sin(p.heading),zz=p.z-.43*s*cos(p.heading);
          dot(xx,p.y-.84*u*u,zz,.064*(1.+sin(u*26.+j)*.46),j%4?seafoam:hue(jump.index),a,j%3?0:1);
          if(j%2===0)dot(xx,p.y-.78*u*u,zz,.145,hue(jump.index),a*.4,3);
        }
      }
    }
    for(let friend of [turtle,ray]){
      const p=friend.position,m=friend===turtle,angle=-friend.rotation.y;
      shadow(p.x,p.y-1.08,p.z,1.98,m?1.47:2.77,angle,m?.41:.47);
      if(p.y>-.39){
        ring(p.x,p.z,m?1.24:1.82,.028,seafoam,.67*clamp(1.+2.*p.y),now*2.13,.47,.78);
        if(m)ring(p.x,p.z,1.58,.017,electric,.51,now*2.,.66,.87);
      }
    }
    if(school) for(const f of school)shadow(f.x,-.85,f.z,.49,.249,f.angle,.29);
  }
  function spray(dt) {
    for(let j=ripples.length-1;j>=0;j--){
      const p=ripples[j],t=(p.age+=dt)/p.speed;
      if(t<0)continue;
      if(t>=1){ripples.splice(j,1);continue;}
      const r=(.089+2.31*t-.53*t*t)*p.s;
      const size=(.009+.046*(1.-t))*p.s;
      ring(p.x,p.z,r,size,p.c,.93*(1.-t*t),p.age*2.+j,.27+.32*t);
    }
    for(let j=particles.length-1;j>=0;j--){
      let p=particles[j],a=p.age+=dt,u=a/p.life;
      let y=p.y+p.dy*a-.5*p.g*a*a;
      if(u>=1||y<-.13){particles.splice(j,1);continue;}
      const r=p.r*(1.-.57*u*u),x=p.x+p.dx*a,z=p.z+p.dz*a;
      dot(x,y,z,r,p.c,p.alpha*(1.-u*u),p.style);
      if(p.style===1&&r>.07)dot(x,y,z,r*1.8,p.c,(1.-u)*.33,3);
    }
  }
  function update(time,dt,night,friends,hero,goal=focus){
    now=time;n=night;
    if(goal)bubble(goal);else star.visible=false;
    stars(dt);glitter();drawing();wakes(friends,hero);sprayCrown(dt);spray(dt);
    shade.finish();strands.finish();dots.finish();
  }
  return {update,ripple,splash,speck,launchStar,tap,path,halo,hue,get count(){return starCount;},star,focus};
};
