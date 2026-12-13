/* Swimmers. Marked vertices on the meshes travel with the body wave,
   flippers or eyelids. No textures or external model files. */
'use strict';
Reef.animals=function(world,effects,camera) {
  const {T,PI,TAU,sin,cos,sqrt,hypot,exp,abs,max,min,pow,atan2,floor,
    clamp,mix,smooth,damp,wrap,v,seed,col,tint,blend,U,common,Geo,add}=Reef;
  // A foil is a series of curved cross sections from the root to the tip.
  function fin(g,sections,top,under,side=0,n=10,soft=.45) {
    const rows=sections.map(([a,b,h,s,w])=>Array.from({length:n},(_,j)=>{
      const q=j*TAU/n,x=mix(a,b,.5+.5*cos(q));
      return side?v(x,h+w*sin(q),s*side):v(x,h,w*sin(q)+s);
    }));
    g.loft(rows,(i,j,k,l)=>tint(l<n/2?top:under,.85+.2*i/(sections.length-1)+.05*cos(TAU*j/n)),soft);
  }
  // A curved patch needs just the visible cap. This keeps the small
  // markings crisp without a separate mesh or a hidden half-sphere.
  function cap(g,p,u,w,n,shade,count=7) {
    let point=a=>p.clone().addScaledVector(u,cos(a)).addScaledVector(w,sin(a));
    let center=p.clone().add(n);
    for(let i=0;i<count;i++)g.tri(center,point(i*TAU/count),point((i+1)*TAU/count),shade);
  }
  function eye(g,x,y,z,r,s,tilt,ring=0x3877a2) {
    const norm=v(sin(tilt),.028,s*cos(tilt)), across=v(cos(tilt),0,-s*sin(tilt));
    const origin=v(x,y,z*s);
    const seg=r>.11?16:10;
    function lens(along,up,out,w,h,lift,color,count=seg){
      const p=origin.clone().addScaledVector(norm,out*r).addScaledVector(across,along*r);
      p.y+=up*r;
      cap(g,p,across.clone().multiplyScalar(r*w),v(0,r*h,0),norm.clone().multiplyScalar(lift*r),color,count);
    }
    g.tag=2;
    lens(0,-.042,-.044,1.18,1.22,.248,ring);
    lens(0,0,.019,1.02,1.113,.37,0x10214a);
    lens(.028,-.16,.155,.837,.883,.274,0x2b5f92);
    lens(.051,.112,.253,.809,.875,.208,0x09152f);
    lens(.207,.427,.45,.346,.342,.054,0xffffff,seg-2);
    lens(-.36,-.31,.41,.129,.138,.02,0xb4f5ff,7);
    g.tag=0;
  }
  function dolphinMesh(){
    const g=new Geo();
    // x, upper and lower contour, half-width, sweep of the white belly.
    const profile=[
      [-2.57,-.035,-.081,.048,-.062],[-2.41,.097,-.205,.14,-.124],
      [-2.18,.172,-.244,.17,-.138],[-1.84,.223,-.277,.201,-.118],
      [-1.47,.313,-.348,.259,-.098],[-1.04,.451,-.43,.37,-.13],
      [-.63,.592,-.513,.478,-.183],[-.18,.708,-.586,.58,-.254],
      [.22,.791,-.632,.68,-.289],[.59,.866,-.631,.739,-.294],
      [.87,.892,-.603,.756,-.219],[1.08,.865,-.562,.715,-.017],
      [1.28,.797,-.50,.644,-.123],[1.45,.683,-.433,.547,-.163],
      [1.57,.514,-.375,.453,-.152],[1.648,.322,-.329,.387,-.115],
      [1.705,.209,-.29,.34,-.092],[1.82,.166,-.242,.306,-.067],
      [2.04,.154,-.164,.249,-.027],[2.20,.165,-.107,.187,.015],
      [2.29,.139,-.062,.124,.038],[2.34,.101,-.011,.067,.045],
      [2.36,.061,.048,.006,.054]
    ];
    const angular=22;
    const rows=profile.map(([x,top,base,width,line])=>{
      const h=(top-base)/2,m=base+h;
      const crease=Math.acos(clamp((line-m)/h,-.99,.99));
      return Array.from({length:angular},(_,j)=>{
        const side=j<12?1:-1,k=min(j,angular-j);
        const q=k<=7?crease*k/7:mix(crease,PI,(k-7)/4);
        return v(x+smooth(1.59,2.36,x)*.105,m+h*cos(q),width*side*sin(q));
      });
    });
    const body=[0x193d89,0x1f4ead,0x2165c9,0x2185df,0x2eaaee,0x48bcf7,0x65d5f8,0xa5eaff];
    g.loft(rows,(i,j,k,l)=>{
      const m=min(j,angular-j);
      if(l>=7&&l<angular-7)return blend(0xfffdf3,0xadf4ff,clamp((m-7)*.14));
      let c=body[min(m,7)];
      let x=profile[i][0];
      if(x>1.5)c=blend(c,0x59c7f1,smooth(1.54,1.93,x)*.77);
      if(x<-1)c=blend(c,0x1276c5,smooth(-1,-2.39,x)*.62);
      return c;
    },.74);
    // Sickle-shaped dorsal fin. The front edge flows into the back.
    fin(g,[[-1.03,.23,.38,0,.135],[-.86,.02,.68,0,.118],[-.73,-.15,.85,0,.089],
      [-.708,-.32,1.08,0,.071],[-.74,-.49,1.23,0,.046],[-.86,-.71,1.34,0,.029],
      [-.921,-.891,1.349,0,.008]],0x1d66bc,0x1853a7);
    for(let s of [-1,1]){
      // Fore flippers angle downwards while the dolphin swims.
      g.tag=4;
      fin(g,[[-.09,.66,-.137,.47,.142],[-.19,.57,-.15,.634,.143],[-.32,.402,-.209,.87,.112],
        [-.54,.167,-.264,1.129,.097],[-.768,-.225,-.341,1.376,.083],[-.88,-.62,-.394,1.49,.039],
        [-.928,-.88,-.406,1.514,.006]],0x147bd1,0x9addf1,s,10,.56);
      g.tag=0;
      fin(g,[[-2.55,-2.06,-.079,0,.095],[-2.775,-2.141,-.097,.23,.135],
        [-2.88,-2.257,-.095,.49,.113],[-2.935,-2.429,-.064,.742,.086],
        [-3.058,-2.697,.02,.981,.052],[-3.137,-3.077,.118,1.194,.009]],0x226ec9,0x82cef2,s);
      // The smile follows the three dimensional seam of the upper and lower jaw.
      let mouth=rows.slice(11).map(row=>row[s===1?7:angular-7].clone());
      mouth.unshift(v(1.024,.03,.722*s));
      mouth=mouth.map((p,i)=>{
        p.z+=s*(i===0?-.002:.009);
        p.y+=i===0?.008:-.003;
        return p;
      });
      mouth.push(v(2.467,.056,0));
      g.tag=3;
      g.tube(mouth,[.005,.026,.027,.027,.024,.022,.021,.020,.019,.018,.017,.016,.014,.01,.007],0x133457,6,.73);
      g.tag=0;
      eye(g,1.203,.246,.671,.157,s,.401,0xc4f1ff);
      // A soft constellation of freckles on the back.
      for(const [i,j,size] of [[5,4,.035],[6,4,.059],[6,3,.038],[7,3,.063],[7,4,.026],[8,3,.04]]){
        let p=rows[i][s>0?j:angular-j];
        const pt=p.clone().add(v(0,.011,s*.009));
        cap(g,pt,v(size*1.25,.23*size,0),v(0,size*.78,-size*.42*s),v(-.004,.012,.007*s),0x95e5ff,8);
      }
    }
    g.tag=3;
    cap(g,v(.565,.874,0),v(.065,.009,0),v(0,0,.051),v(0,.004,0),0x143e79,10);
    return g.mesh(1);
  }

  function turtleMesh(){
    const g=new Geo(), emerald=0x3baf83;
    g.ball(-.012,.014,0,1.03,.294,.81,0xffe89f,13,4,.47);
    g.ball(.86,.104,0,.47,.309,.31,emerald,8,4,.62);
    g.ball(1.182,.115,0,.42,.359,.393,(i,j,k)=>k<3?0xffdd80:0x79ce72,12,6,.68);
    // A dark green dome with raised, honey-coloured seams between the scutes.
    const shell=(a,b,h=.0)=>v(-.092+a*.99,.103+.567*sqrt(max(0,1-a*a-b*b))+h,b*.80);
    const rings=[0,.36,.63,.84,.97,1].map(rad=>Array.from({length:20},(_,j)=>shell(rad*cos(TAU*j/20),rad*sin(TAU*j/20))));
    g.loft(rings,(i,j,k)=>k===4?0xf8cb68:0x315e50,.36);
    // Polygonal plates share their outline and lift out of the shell near the centre.
    function plate(pts,base) {
      const x=pts.reduce((a,b)=>a+b[0],0)/pts.length,y=pts.reduce((a,b)=>a+b[1],0)/pts.length;
      const rows=[.018,.77,.989].map((w,k)=>pts.map(([a,b])=>shell(mix(x,a,w),mix(y,b,w),[.062,.051,.015][k])));
      g.loft(rows,(i,j,k,l)=>blend(base,[0xbadc64,0x9eb945,0x32674e][i],[.34,.2,.65][i]),.16);
    }
    plate([[-.4,0],[-.21,.35],[.21,.35],[.4,0],[.21,-.35],[-.21,-.35]],0x42a064);
    for (let a of [-1,1]){
      plate([[.4*a,0],[.21*a,.35],[.63*a,.45],[.94*a,.15],[.94*a,-.15],[.63*a,-.45],[.21*a,-.35]],0x579553);
      plate([[-.21,.35*a],[.21,.35*a],[.425,.72*a],[.13,.95*a],[-.13,.95*a],[-.425,.72*a]],0x398e4a);
      for(let b of [-1,1]){
        plate([[.21*b,.35*a],[.63*b,.45*a],[.77*b,.57*a],[.48*b,.82*a],[.425*b,.72*a]],0x89ae52);
        plate([[.63*b,.45*a],[.94*b,.15*a],[.91*b,.33*a],[.77*b,.57*a]],0x8eb758);
      }
      g.tag=1;
      fin(g,[[.18,.82,.04,.35,.132],[.15,.84,.02,.71,.11],[.077,.676,.015,1.033,.082],
        [-.08,.29,-.055,1.364,.066],[-.22,-.032,-.101,1.54,.031],[-.25,-.214,-.13,1.56,.006]],0x53bc85,0xfbc973,a,9);
      for(let k=0;k<5;k++)cap(g,v(.59-k*.146,.133-k*.038,(.763+.15*k)*a),v(.056,0,0),v(0,0,.074),v(0,.02,0),0xd3e970,6);
      g.tag=0;
      fin(g,[[-1.06,-.44,.016,.34,.112],[-1.23,-.62,-.035,.616,.076],
        [-1.282,-1.,-.16,.864,.043],[-1.25,-1.208,-.219,.915,.02]],0x55b070,0xffdc89,a,7);
      eye(g,1.337,.156,.349,.091,a,.45,0xc3e77b);
      for(let i=0;i<4;i++)g.ball(1.04+.157*(i%2),.359+.055*(i%2),(.134+.079*floor(i/2))*a,.047,.063,.043,0x389959,5,3);
      g.tube([v(1.44,.058,a*.30),v(1.563,.028,.151*a),v(1.579,.019,0)],.015,0x825c38,5);
    }
    return g.mesh(3);
  }

  function mantaMesh(){
    const g=new Geo(),ink=0x193071, light=0x5794db;
    const wingProfile=[[0,-1.24,1.08,.32,.04],[.22,-1.19,1.13,.34,.035],[.44,-1.03,1.064,.28,.013],
      [.65,-.908,.98,.232,-.021],[.98,-.79,.785,.168,-.045],[1.29,-.75,.489,.101,-.053],
      [1.66,-.778,.162,.066,-.039],[2.04,-.87,-.215,.043,.014],[2.35,-.98,-.58,.027,.105],[2.58,-1.084,-1.05,.004,.193]];
    for(let s of [-1,1]){
      const rows=wingProfile.map(([z,l,r,w,h])=>Array.from({length:12},(_,j)=>{
        const a=TAU*j/12;
        return v(mix(l,r,.5+.5*cos(a)),h+w*sin(a),s*z);
      }));
      g.loft(rows,(i,j,k,l)=>l>5?0xdff8ff:(l===0&&k>=2)?light:blend(ink,0x3274b2,smooth(.3,2.6,wingProfile[i][0])*.73),.64);
      const horn=[v(.759,.007,s*.4),v(1.122,.04,s*.54),v(1.363,.148,s*.468),v(1.43,.201,s*.36)];
      g.tube(horn,[.16,.13,.089,.023],(i,j)=>j<3?0xd8fbff:0x27428b,7);
      g.tag=2;
      g.ball(.899,.106,s*.548,.075,.084,.081,0x0a193c,7,3,.7);
      g.ball(.958,.14,s*.576,.025,.025,.024,0xfffbef,6,3,.8);
      g.tag=0;
      for(let i=1;i<8;i++){
        const [z,l,r,w,h]=wingProfile[i];
        let pos=mix(r,l,.344+.145*sin(i));
        cap(g,v(pos,h+w*.96+.011,z*s),v(.057,0,0),v(0,0,.052),v(.003,.029,0),0xb7e5ff,6);
        if(i<6)cap(g,v(pos-.194,h+w+.011,z*s),v(.042,0,0),v(0,0,.033),v(0,.013,0),0xf3ffff,6);
      }
    }
    g.tube([v(-1,.02,0),v(-1.45,.04,0),v(-2.4,.04,.04),v(-3.26,.099,.07)],[.113,.041,.022,.005],ink,6);
    return g.mesh(4);
  }

  function fishMesh(){
    const g=new Geo();
    let profile=[[-.31,.031,.023],[-.237,.087,.048],[-.142,.144,.069],[.021,.193,.086],[.157,.169,.073],[.285,.12,.056],[.355,.024,.016]];
    g.loft(profile.map(([x,h,b])=>Array.from({length:6},(_,j)=>v(x,h*cos(TAU*j/6),b*sin(TAU*j/6)))),
      (i,j,k,l)=>k===2||k===4?0xffffea:l>1&&l<5?0xffdbaf:0xffcc9c,.3);
    g.tri(v(-.193,0,0),v(-.492,.185,.041),v(-.416,0,.03),0xffc29c);
    g.tri(v(-.193,0,0),v(-.492,-.185,.041),v(-.416,0,.03),0xff926f);
    g.tri(v(-.26,.05,0),v(-.167,.243,0),v(.12,.114,0),0xffb865);
    for(let a of [-1,1]){
      g.tag=1;
      g.tri(v(-.17,.127,.034*a),v(-.152,-.127,.038*a),v(-.12,0,.081*a),0xffeed1);
      g.tag=2;
      cap(g,v(.226,.036,.062*a),v(.035,0,-.012*a),v(0,.039,0),v(.012,.003,.029*a),0x191b43,6);
    }
    const school=new T.InstancedMesh(g.build(),Reef.painted(2),14);
    const colors=[0xffc611,0xff6926,0x8cfae7,0xffbd27,0xff825a,0xffdf12,0xff9b31];
    for(let i=0;i<school.count;i++){
      const c=col(colors[i%colors.length]);
      school.setColorAt(i,new T.Color(c.x,c.y,c.z));
    }
    school.frustumCulled=false;
    return school;
  }

  const dolphin=add(world,dolphinMesh(),-1.085,.215,-2.404);
  const turtle=add(world,turtleMesh(),4.6,.015,-7.83);
  const ray=add(world,mantaMesh(),-5.26,-.46,-7.33);
  const fish=add(world,fishMesh());
  const motion=m=>m.material.uniforms.motion.value;
  const blink=u=>1.-.948*smooth(.113,.01,abs(u));
  return {dolphin,turtle,ray,fish,motion,blink};
};
