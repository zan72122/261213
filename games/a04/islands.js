/* The headlands are built on the same water plane as the dolphin.
   All plants and rocks on a shore are batched, including the little reef. */
'use strict';
Reef.islands=function(world,effects,camera){
  const {T,PI,TAU,sin,cos,sqrt,hypot,exp,abs,max,min,pow,atan2,floor,clamp,mix,smooth,v,seed,col,tint,blend,Geo,add}=Reef;
  const rand=seed(152153);
  const r=(a,b)=>mix(a,b,rand()),pick=a=>a[floor(rand()*a.length)];
  const stone=new Geo(), leaves=new Geo(), sky=new Geo(), reef=new Geo();
  // Irregular rings with ridges continuing up the sides, so the rocky masses
  // have different silhouettes from the low hills behind them.
  function lump(g,x,y,z,rx,h,rz,rings,colors,n=9,skew=0,jag=.16){
    const flutes=Array.from({length:n},()=>r(1-jag,1+jag));
    const start=rand()*TAU;
    const rows=rings.map(([w,up],i)=>Array.from({length:n},(_,j)=>{
      let a=start+TAU*j/n+.084*i;
      let rad=w*flutes[j]*r(1-jag*.4,1+jag*.4);
      return v(x+rx*(cos(a)*rad+up*skew),y+h*(up+r(-.07,.07)*w),z+rz*sin(a)*rad);
    }));
    const variation=rows.map(()=>Array.from({length:n},()=>r(.88,1.09)));
    g.loft(rows,(i,j,ring,face)=>tint(colors[i],variation[ring][face]));
  }
  const layers=[[.9,-.25],[1,.18],[.81,.78],[.49,.96],[.001,1]];
  function crag(x,y,z,w,h,d,lean=0,peach=0){
    const colors=peach?[0x443960,0x854965,0xc2706d,0xff996f,0xffbf83]:
                         [0x36406a,0x674461,0x92556b,0xcb796b,0xe69471];
    lump(stone,x,y,z,w,h,d,layers,colors,8,lean);
  }
  function sand(x,z,rx,rz,h,lean=0) {
    lump(stone,x,-.15,z,rx,h,rz,[[1,-.27],[.99,.17],[.84,.49],[.66,.76],[0,1]],
      [0xc59573,0xffd89c,0xffda93,0xe9a16d,0xe89166],18,lean,.061);
  }
  function mountain(x,z,rx,h,rz,palette,lean) {
    lump(stone,x,-1.,z,rx,h,rz,[[.96,-.1],[1,.15],[.68,.34],[.51,.69],[.28,.9],[.01,1.03]],
      palette,10,lean,.32);
  }
  const far=[0x61437a,0x75377c,0x864882,0x8a477c,0x914473,0xe8807b];
  const mid=[0x243d63,0x354664,0x424168,0x645274,0x966478,0xcd777a];
  for(let [x,z,w,h,d,a] of [[-44,-67,29,18,16,.02],[-27,-66,18,9,13,-.09],[-18,-62,12,5.4,8,.21],
    [-8,-65,7,5.3,8,.27],[22,-70,14,7.6,14,-.08],[35,-61,18,17,9,.03],[50,-65,24,14,20,-.19]])
    mountain(x,z,w,h,d,far,a);
  for(let [x,z,w,h,d,a] of [[-23,-39,13,10,7,.21],[-15,-45,8,6.5,8,.08],[-12,-39,6,3.6,6,-.12],
    [18,-44,7.5,6.4,6,.19],[23,-43,9,9,8,-.09],[27,-41,9,8,8,.15]])
    mountain(x,z,w,h,d,mid,a);

  const greens=[0x086764,0x219064,0x55ac52,0xa9c447];
  const limes=[0x24705d,0x5b9f48,0x93bb46,0xf7d952];
  const blues=[0x174166,0x065e6c,0x1a8b75,0x58ae5d];
  function bush(x,y,z,w,h,colors=greens){
    lump(leaves,x,y,z,w,h,w*.83,[[.86,-.23],[1,.4],[.64,.82],[.035,1]],colors,7,r(-.2,.2),.22);
  }
  function palm(x,y,z,h,lean,scale=1) {
    const path=[], rad=[];
    for(let i=0;i<=7;i++){
      let a=i/7;
      path.push(v(x+lean*(a*.56+a*a*.44)+.18*sin(a*PI),y+h*a,z+.28*sin(a*PI)));
      rad.push(h*(.037-.022*a+.003*(i%2)));
    }
    leaves.tube(path,rad,(i,j,k,l)=>tint(l%3===0?0x854657:0xab5951,.86+.2*(k%2)+i*.024),7);
    const root=path[path.length-1];
    let count=10, base=rand()*TAU;
    for (let k=0;k<count;k++){
      const a=k*TAU/count+base+r(-.12,.12), length=h*r(.45,.73)*scale;
      const across=v(-sin(a),0,cos(a)), dir=v(cos(a),0,sin(a));
      const rise=(k%2?1.28:.74)+r(-.12,.18);
      const sag=r(1.04,1.53),size=r(.12,.2);
      let c=pick([0x109365,0x5eb941,0x228f49,0x087761,0x80b840]);
      function blade(t,w,q=0){
        let p=root.clone().addScaledVector(dir,(t+q)*length);
        p.y+=(rise*t-sag*t*t-.08*abs(w))*length;
        p.addScaledVector(across,(w*size*pow(max(.006,sin(PI*t)),.67)+.06*t*t)*length);
        return p;
      }
      for(let j=0;j<6;j++) for(let sign of [-1,1]){
        let t0=j/6,t1=(j+1)/6;
        const b0=blend(c,0x064f54,.6*(1.-t0)),b1=blend(c,0xd7ef50,.43*t1);
        let crease=tint(b0,sign===1?.90:1.18);
        leaves.tag=.3+.65*t1;
        const edge0=blade(t0,sign*(j>0?.93:.05),0);
        const edge1=blade(t1,sign,(j<5?.09:.05));
        leaves.quad(blade(t0,0),edge0,edge1,blade(t1,0),b0,crease,b1,tint(b1,.89));
      }
    }
    leaves.tag=0;
    for(let j=-1;j<=1;j++)leaves.ball(root.x+.18*j,root.y-.17-abs(j)*.055,root.z+.14,.19,.24,.19,0x924236,6,4,.0);
  }

  // The great window rock. The ring on each side has a different outline.
  function arch(x,z,s){
    const profile=[
      [-7.6,-.8,-3.8,-.8],[-7,1.25,-3.75,.76],[-6.8,3.,-3.36,2.24],[-6.,5.22,-2.78,3.32],
      [-4.5,7.38,-1.67,4.12],[-2.23,7.51,-.37,4.49],[-.62,7.16,.76,4.32],
      [1.03,6.86,2.16,3.66],[2.8,5.53,2.86,2.44],[4.09,3.86,3.08,1.72],
      [5.33,1.41,3.27,.58],[5.75,-.9,3.1,-.9]
    ];
    const rows=profile.map(([ax,ay,bx,by],i)=>{
      const p=(d,l,u)=>v(x+s*(mix(ax,bx,d)+u),s*mix(ay,by,d),z+l*s);
      return [p(0,-1.43,-.23),p(.04,.86,.18),p(.29,1.79,r(-.25,.25)),p(.73,2.17,r(-.15,.29)),p(1.,1.27,0),p(.99,-1.41,.05)];
    });
    const stoneTone=[0xf9a774,0xd57868,0x975361,0x6d405e,0x443455,0x743855];
    const tones=rows.map(()=>stoneTone.map(c=>tint(c,r(.84,1.17))));
    stone.loft(rows,(i,j,k,l)=>tint(tones[k][l],.67+.047*rows[i][j].y));
  }
  arch(-13.9,-23.2,1.02);
  sand(-17.6,-21.8,6.3,3.5,1.75);
  sand(-9.36,-22.3,2.27,2.31,.78);
  crag(-19.8,-.1,-21.2,4.91,7.5,3.47,-.13);
  crag(-17.8,.0,-20.7,2.44,4.41,2.8,.13,1);
  crag(-16.6,.27,-19.7,1.5,2.,1.24,-.11);
  crag(-9.2,0,-21.,1.38,1.76,1.26,-.34);
  crag(-7.74,-.1,-22.,.77,1.09,.92,-.36,1);
  crag(-6.4,-.14,-22.32,.47,.65,.55,-.14);
  for(let i=0;i<17;i++){
    let t=i/16,x=-19.7+t*7.78;
    let u=x+17.2,y=7.1+min(0,u*.74)-u*u*.051;
    bush(x,y,-23.26+r(-.31,.41),r(.77,1.45),r(.65,1.62),pick([greens,blues,limes]));
  }
  for(let i=0;i<14;i++)bush(-17+r(-3.3,1.71),r(1.,1.88),-18.9+r(-.64,.25),r(.64,1.38),r(.59,1.61),pick([greens,blues,limes]));
  bush(-9.28,1.25,-20.5,.86,.82,greens);
  bush(-8.61,1.,-20.37,.57,.45,limes);
  palm(-16.6,7.45,-23.5,3.3,1.06,1.34);
  palm(-17.3,7.27,-23.,2.24,-.54,1.35);
  palm(-14.95,1.3,-20.3,4.28,1.35,1.02);
  palm(-15.37,1.3,-20.,3.42,-.36,.94);

  // The low beach on the other side.
  sand(16.76,-19.4,9.18,5.91,2.12,-.1);
  sand(11.1,-18.54,4.4,2.5,1.02);
  crag(19.56,.36,-21.94,4.83,7.37,3.56,-.1);
  crag(15.2,.35,-21.88,3.18,5.47,3.17,.14);
  crag(13.27,.16,-21.72,1.99,4.12,2.41,-.05,1);
  crag(10.58,.34,-20.66,1.53,2.48,1.29,.12);
  crag(20.,-.32,-15.63,3.86,4.68,2.46,-.13);
  crag(7.64,0,-19.5,1.14,1.16,1.02,.27);
  for(let i=0;i<6;i++)crag(5.25+i*.79,-.09,-19.88+r(-.8,.5),r(.32,.7),r(.32,.92),r(.45,.81),.2);
  for(let i=0;i<42;i++){
    const u=i/42;
    let x=mix(8.62,20.,u);
    let z=r(-18.32,-16.8);
    bush(x,.61+u*.84,z,r(.62,1.42),r(.72,1.56)+u*.97,pick([greens,limes,blues]));
  }
  for(let i=0;i<13;i++)bush(13+r(0.,6.83),r(2.8,4.1),r(-20.1,-19.37),r(1.09,2.),r(1.39,2.55),pick([blues,greens]));
  for(let i=0;i<7;i++)crag(13+i*.97,-.05,-14.54+r(-1.2,.32),r(.59,1.35),r(.64,1.65),r(.62,1.14));
  palm(12.37,1.25,-17.88,6.36,-2.64,1.06);
  palm(12.66,1.2,-17.2,4.69,1.11,1.02);
  palm(10.53,.78,-18.15,3.83,-1.62,1.08);
  palm(16.77,1.81,-18.33,7.47,-1.04,1.09);
  palm(17.61,2.09,-19.4,5.11,1.,1.2);
  // Two outcrops frame the near corners of the lagoon.
  for (let side of [-1,1]) {
    const x=side*12,z=side<0?-9.86:-10.05;
    sand(x+side*2.1,z,4.5,3.2,.77);
    for(let i=0;i<7;i++)crag(x+side*r(.3,2.8),-.16,z+r(-.41,2.28),r(.93,1.81),r(1.,3.7),r(1.02,1.5),-.08*side);
    for(let i=0;i<6;i++)crag(x+side*r(-2.4,-.47),-.24,z+r(-.31,.98),r(.29,.79),r(.43,1.13),r(.42,.79),.11*side);
    for(let i=0;i<9;i++)bush(x+side*r(-.19,2.3),r(.88,2.07),z-.26,r(.81,1.9),r(.83,2.),pick([greens,blues]));
  }
  // Sea gardens. The branches and broad kelp blades are fully submerged.
  function fan(x,y,z,h,c){
    function limb(p,angle,len,w,depth){
      const axis=v(sin(angle)*len,cos(angle)*len,r(-.12,.12)*len);
      const mid=p.clone().addScaledVector(axis,.49);
      mid.x+=r(-.13,.13)*len;
      let end=p.clone().add(axis);
      reef.tube([p,mid,end],[w,w*.83,w*.55],(i)=>blend(c,0xffdfac,i*.19),5);
      if(depth<=0)return;
      limb(end,angle*.69+r(-.18,.16),len*.65,w*.75,depth-1);
      limb(mid,angle*.59+r(.39,.94),len*r(.51,.97),w*.75,depth-1);
      limb(mid,angle*.53-r(.33,.91),len*.76,w*.73,depth-1);
    }
    limb(v(x,y,z),r(-.46,.46),h*.5,.081*h,2);
  }
  function grass(x,y,z,h){
    for(let j=0;j<7;j++){
      const a=r(-1.2,1.2),l=r(.42,1.21)*h,w=l*.12;
      const c=pick([0x159a75,0x338f69,0x96c74c,0x41c07c,0x61bd96]);
      let rows=[];
      for(let k=0;k<=3;k++){
        const u=k/3,off=sin(a)*u*l;
        let p=v(x+off+.07*sin(u*4),y+l*cos(a)*u,z+off*.38);
        let s=w*[.04,.88,.6,.005][k];
        rows.push([v(p.x-s,p.y,p.z),v(p.x,p.y,p.z+s),v(p.x+s,p.y,p.z)]);
      }
      reef.loft(rows,(i,j)=>tint(c,.56+i*.23+j*.09),0,false);
    }
  }
  for(let side of [-1,1]){
    let x=side*4.97;
    for(let i=0;i<8;i++){
      let z=r(.95,3.2);
      lump(reef,x+side*r(-1.59,.76),-1.93,z,r(.58,1.09),r(.6,1.16),.61,layers,
        [0x19375d,0x204871,0x366088,0x67818c,0x929488],7,.04);
    }
    for(let i=0;i<4;i++)grass(x+side*r(-1.46,.35),-1.25,r(.92,2.7),r(.62,1.27));
    fan(x-side*.68,-1.28,1.5,1.03,side===1?0xff7157:0xff525e);
    fan(x-side*1.38,-1.19,2.28,.69,side===1?0xfea849:0xff957a);
  }
  const grounds=add(world,stone.mesh());
  const palms=add(world,leaves.mesh(5));
  const lagoon=add(world,reef.mesh(8));

  // Puffs on broad, tapered bases, gathered away from the sun.
  function cloud(x,y,z,w,h){
    let n=7;
    for(let i=0;i<n;i++){
      let u=i/(n-1),k=sin(PI*u);
      let a=w*(u-.5),breadth=w*r(.14,.23);
      let l=h*r(.49,1.12)*(.35+.80*k);
      lump(sky,x+a,y-.14,z+r(-.63,.63),breadth,l,breadth*.38,
        [[.39,-.13],[1,.14],[.78,.65],[.38,.93],[.04,1]],
        [0x130000,0x440000,0xaa0000,0xfb0000,0xff0000],9,-.07,.11);
    }
    for(let i=0;i<2;i++){
      let q=r(.51,.73);
      sky.ball(x+w*r(-.12,.12),y-.63*i,z+.34,w*q,.44,.61,(j)=>v(.13+.129*j,0,0),9,4,0);
    }
  }
  cloud(-56,17,-103,32,13);
  cloud(-34,13,-104,26,8.5);
  cloud(48,15,-99,31,12);
  cloud(32,10.1,-102,18,4.66);
  cloud(-10,10.52,-106,12,2.26);
  cloud(-42,29,-101,12,2.17);
  const clouds=add(world,sky.mesh(7));

  for(const object of [grounds,palms,clouds,lagoon])object.layers.set(1);
  const wing=new Geo(),c=0x563559;
  for(let s of [-1,1]){
    const root=v(0,0,.14),tip=v(.86*s,.086,-.21),a=v(.42*s,.24,.12),b=v(.45*s,.17,-.14);
    wing.quad(root,a,b,v(.04*s,-.065,-.2),c,c,0x9d6679,c);
    wing.tri(a,tip,b,0x763e59,c,c);
  }
  const birds=add(world,new T.InstancedMesh(wing.build(),Reef.painted(6),6));
  birds.frustumCulled=false;
  const dummy=new T.Object3D();
  function update(time,dt,night) {
    clouds.position.x=sin(time*.031)*5.;
    for(let i=0;i<birds.count;i++){
      const u=time*.056+i*.029+(.09*(i%2));
      const x=-8+21*sin(u-.72),z=-36-5*cos(u)-i*.72;
      dummy.scale.setScalar((.53+.24*(i%3))*(1.-smooth(.27,.87,night)));
      dummy.position.set(x+i*1.18,9.45+.74*sin(time*.79+i*.83)+i*.63,z);
      dummy.rotation.set(.02,sin(u)*.75,.18*cos(u*5.+i*.52));
      dummy.updateMatrix();birds.setMatrixAt(i,dummy.matrix);
    }
    birds.instanceMatrix.needsUpdate=true;
    birds.visible=night<.87;
  }
  return {update,grounds,palms,clouds,lagoon};
};
