/* Navigation is continuous. There are no rounds, timers or misses.
   The position of every tap is obtained by intersecting a camera ray
   with the water. Targets near the shore slide back into the channel. */
'use strict';
Reef.swim=function(camera,canvas,friends,shine,song){
  const {T,PI,TAU,sin,cos,hypot,abs,max,min,pow,atan2,floor,clamp,mix,smooth,damp,wrap,v,seed}=Reef;
  const {dolphin,turtle,ray,fish,motion,blink}=friends;
  const hero={
    x:-1.17,z:-2.36,y:.13,angle:.36,pitch:.1,roll:0,phase:1.92,scale:1,
    speed:.15,bend:0,leap:null,lastLand:-10,lastPop:-10,lastJump:-20
  };
  const size=z=>clamp(pow((10-z)/12.4,.69),.82,1.32);
  const tmp=v(),front=v();
  let now=0, taps=0, jumps=0, nextBubble=0, wakeAt=2.88;
  let goal={x:3.53,z:.056,y:.978,index:0,visible:true,born:-5,scale:1,auto:true,jump:true};
  let pointer=null, dragging=false, touchX=0,touchY=0, lastStamp=-10, stampX=0,stampZ=0, dragStart=0;
  let coast=null;
  const follow=[];
  let animator=0,autoIndex=0;
  const trail=[],school=[],dummy=new T.Object3D();
  friends.school=school;
  // The school follows actual, distance-sampled tracks. Frames with a tight
  // turn cannot make the fish teleport from one side of the body to the other.
  const scatter=[
    [2.75,.75,.83],[2.89,-.48,.73],[3.27,1.39,.91],[3.62,.19,.76],
    [3.96,-1.47,.72],[4.04,.88,.69],[4.41,1.84,.78],[4.80,-.45,.95],
    [4.75,-1.74,.66],[5.13,.32,.72],[5.54,1.26,.82],[5.61,-1.04,.84],
    [6.10,.04,.75],[6.39,-.86,.68]
  ];
  for(let i=0;i<150;i++){
    const d=.096*i,h=smooth(0,5,d);
    trail.push({x:hero.x-d*.818+.045*d*d,z:hero.z+.374*d*h+.097*d,angle:hero.angle-.63*h});
  }
  for(let i=0;i<fish.count;i++)school.push({x:0,y:0,z:0,angle:.2,pitch:0,hop:false});
  function width(z){
    return (10.35-z)*Math.tan(camera.fov*PI/360)*camera.aspect;
  }
  function limit(z,who=false){
    const w=width(z),s=size(z);
    const margin=s*(3.34+.38*clamp(camera.aspect-1.,0.,1.5));
    const body=max(.97,min(w-margin,w*.68,6.91));
    return who?body:min(body+1.37*s,w*.83,7.6);
  }
  function clip(x,z,who=false) {
    z=clamp(z,-10.43,who?-.63:.61);
    const bound=limit(z,who);
    return {x:clamp(x,-bound,bound),z};
  }
  function xy(x,y,z) {
    tmp.set(x,y,z).project(camera);
    return [(tmp.x*.5+.5)*canvas.clientWidth,(.5-.5*tmp.y)*canvas.clientHeight];
  }
  function atTap(x,y){
    let w=canvas.clientWidth,h=canvas.clientHeight;
    tmp.set(2*x/w-1,1-2*max(.493,y/h),.1).unproject(camera).sub(camera.position);
    let b=(.04-camera.position.y)/min(-.0001,tmp.y);
    return clip(camera.position.x+tmp.x*b,camera.position.z+tmp.z*b);
  }
  function near(x,y,p,span){
    const [u,w]=xy(p.x,p.y,p.z);
    return hypot(x-u,y-w)<min(canvas.clientHeight,canvas.clientWidth)*span;
  }
  function midairGlow(x,y,color) {
    // Even a touch high on the sky sparkles under the finger.
    tmp.set(2*x/canvas.clientWidth-1,1-2*y/canvas.clientHeight,.1).unproject(camera).sub(camera.position);
    tmp.multiplyScalar(-10./tmp.z).add(camera.position);
    for(let j=0;j<8;j++){
      const a=j*TAU/8;
      shine.speck(tmp.x,tmp.y,tmp.z,.82*cos(a),.82*sin(a)+.27,0,.11,1,color,.56,2.31);
    }
  }
  function invite(x,z,jump,auto=false) {
    const p=clip(x,z);
    goal={...p,index:(taps+autoIndex)%6,born:now,scale:1,y:.97,visible:true,jump,auto};
    return goal;
  }
  function send(x,y) {
    const star=goal&&goal.visible&&near(x,y,goal,.128);
    const me=near(x,y,dolphin.position,.135);
    let p=star?{x:goal.x,z:goal.z}:atTap(x,y);
    let friend=0;
    if(!star&&!me){
      if(near(x,y,turtle.position,.109))friend=1;
      else if(near(x,y,ray.position,.123))friend=2;
      if(friend){
        let a=friend===1?turtle:ray;
        p=clip(a.position.x,a.position.z+.5);
        a.userData.greet=now;
        shine.halo(p.x,p.z,1.32);song.greet(friend);
      }
    }
    taps++;wakeAt=now;coast=null;
    let jump=star||me||taps===1||taps%3===0||y<canvas.clientHeight*.43||now-hero.lastJump>8.1;
    if(me&&!star){
      const d=cos(hero.angle)>0?1:-1;
      p=clip(hero.x+d*1.13,hero.z-.46);
    }
    if(star) {
      goal.jump=true;goal.auto=false;
    }else invite(p.x,p.z,jump);
    goal.friend=friend;
    goal.self=me;
    if(y<canvas.clientHeight*.43&&!star)goal.drop={x:x/canvas.clientWidth,y:y/canvas.clientHeight};
    stampX=p.x;stampZ=p.z;lastStamp=now-.17;
    midairGlow(x,y,shine.hue(goal.index));
    shine.tap(p.x,p.z,goal.index);
    song.note(x/canvas.clientWidth);
  }
  function drag(x,y) {
    const p=atTap(x,y);
    if(!dragging)dragStart=now;
    dragging=true;coast=null;
    if(!goal)invite(p.x,p.z,true);
    goal.auto=false;goal.self=false;goal.drop=null;
    let gap=hypot(p.x-stampX,p.z-stampZ);
    goal.x=p.x;goal.z=p.z;
    if(gap>.138) {
      if(!follow.length||hypot(follow[follow.length-1].x-p.x,follow[follow.length-1].z-p.z)>.53){
        follow.push(p);
        if(follow.length>12)follow.shift();
      }
      if(now-lastStamp>.054||gap>.89){
        let count=min(7,Math.ceil(gap/.52));
        for(let j=1;j<=count;j++){
          shine.path(mix(stampX,p.x,j/count),mix(stampZ,p.z,j/count),(taps+floor(animator++/3))%6,taps);
        }
        stampX=p.x;stampZ=p.z;
        song.note(x/canvas.clientWidth,true);
        lastStamp=now;
      }
    }
  }
  const onDown=e=>{
    if(e.cancelable)e.preventDefault();
    if(pointer!==null||e.button>0)return;
    song.start();
    pointer=e.pointerId;dragging=false;follow.length=0;
    touchX=e.clientX;touchY=e.clientY;
    try{canvas.setPointerCapture(pointer);}catch(_){}
    send(touchX,touchY);
  };
  const onMove=e=>{
    if(e.pointerId!==pointer)return;
    if(e.cancelable)e.preventDefault();
    if(!dragging&&hypot(e.clientX-touchX,e.clientY-touchY)<9)return;
    drag(e.clientX,e.clientY);
  };
  const onUp=e=>{
    if(e&&e.pointerId!==pointer)return;
    if(e?.cancelable)e.preventDefault();
    if(dragging&&goal){
      if(e?.type==="pointerup")drag(e.clientX,e.clientY);
      goal.born=now-.29;
      goal.jump=goal.jump||now-hero.lastJump>3.63;
      goal.auto=false;
    }
    pointer=null;dragging=false;follow.length=0;
  };
  canvas.addEventListener('pointerdown',onDown,{passive:false});
  canvas.addEventListener('pointermove',onMove,{passive:false});
  for(let event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,onUp,{passive:false});
  window.addEventListener('blur',()=>onUp());
  for(let event of ['gesturestart','gesturechange','gestureend','contextmenu','dblclick','touchmove']){
    document.addEventListener(event,e=>{if(e.cancelable)e.preventDefault();},{passive:false});
  }

  function pushTrail() {
    const last=trail[0];
    let dx=hero.x-last.x,dz=hero.z-last.z,d=hypot(dx,dz);
    let count=min(12,floor(d/.096));
    for(let i=1;i<=count;i++){
      let k=i*.096/d;
      let back=trail.pop();
      back.x=last.x+dx*k;back.z=last.z+dz*k;back.angle=atan2(dz,dx);trail.unshift(back);
    }
  }
  function tip(x=2.19,y=0,z=0){
    return front.set(x,y,z).applyQuaternion(dolphin.quaternion).multiplyScalar(hero.scale).add(dolphin.position);
  }
  function pop(p,index) {
    shine.launchStar(p.x,p.y,p.z,index);
    song.wish(index);
    hero.lastPop=now;nextBubble=now+1.77;
  }
  function jump(){
    const h=hero;
    jumps++;
    let dx=goal.x-h.x,dz=goal.z-h.z;
    let distance=hypot(dx,dz);
    let a=distance>.6?atan2(dz,dx):h.angle;
    let s=size(goal.z);
    let end=clip(goal.x+1.64*s*cos(a),goal.z+1.44*s*sin(a),true);
    if(hypot(end.x-h.x,end.z-h.z)<1.27){
      let k=h.x>0?-1:1;
      end=clip(h.x+k*2.46*s,h.z-.33,true);
    }
    let acrobat=jumps%3===0;
    const dir=atan2(end.z-h.z,end.x-h.x);
    const side=cos(dir)>=0?1:-1;
    const pose=side===1 ? .235 : PI-.235;
    let high=clamp((10.-(end.z+h.z)*.5)*.388,3.82,6.48);
    if(acrobat)high*=1.063;
    let obj=goal;
    goal=null;
    h.lastJump=now;
    h.leap={start:now,duration:acrobat?2.03:1.81,sx:h.x,sz:h.z,ex:end.x,ez:end.z,
      dir,pose,side,init:h.angle,high,acrobat,index:obj.index,target:obj,trail:[],u:0};
    h.speed=0;
  }
  function airborne(dt){
    const h=hero,j=h.leap;
    let elapsed=now-j.start;
    let u=(elapsed-.202)/j.duration;
    if(u<0){
      const q=elapsed/.202;
      h.y=.11-.38*smooth(0,.90,q);
      h.pitch=-.16*sin(q*PI)+1.09*pow(q,2.4);
      h.angle=j.init+wrap(j.dir-j.init)*smooth(0,1,q);
      h.phase+=dt*7.8;
      return;
    }
    u=j.u=clamp(u);
    if(!j.started){
      j.started=true;
      shine.splash(h.x,h.z,1.06,h.angle);
      song.leap(j.index);
    }
    h.x=mix(j.sx,j.ex,u);
    h.z=mix(j.sz,j.ez,u);
    const arc=4.*u*(1.-u);
    h.y=-.27+arc*(j.high+.27);
    h.pitch=1.13*(1.-2.*u)+.083*sin(PI*u);
    h.angle=j.dir+wrap(j.pose-j.dir)*arc*.88;
    h.roll=(j.acrobat?TAU*smooth(.145,.824,u):.39*arc)*j.side;
    h.phase+=dt*3.08;h.scale=size(h.z);
    h.bend=damp(h.bend,0,7,dt);
    if(u>=1.){
      h.leap=null;h.lastLand=now;coast=null;
      h.speed=1.82;h.roll=0;h.pitch=-.54;
      shine.splash(h.x,h.z,1.47,j.dir,true);
      song.water(true);
      if(!goal){wakeAt=now+.89;nextBubble=now+1.43;}
    }
  }
  function releaseStar(dt){
    const h=hero,j=h.leap;
    if(!j)return;
    const a=j.target;
    let p=tip(-2.59,-.084+.389*sin(h.phase-3.26)-dolphin.material.uniforms.flex.value,h.bend*.52);
    if(j.u>.048&&p.y>.07&&(!j.trail.length||now-j.trail[j.trail.length-1].t>.031)){
      j.trail.push({x:p.x,y:p.y,z:p.z,t:now,heading:h.angle});
    }
    if(j.u>.014&&!j.sent){
      const point=tip(2.41,.46,0);
      const k=smooth(.014,.263,j.u);
      a.flyX=mix(a.x,point.x,k);a.flyY=mix(a.y,point.y,k);a.flyZ=mix(a.z,point.z,k);
      a.carry=k;
      if(j.u>.401){
        j.sent=true;
        pop(point,j.index);a.visible=false;
      }
    }
  }
  function cruise(dt){
    const h=hero;
    const sinceLanding=now-h.lastLand;
    const recovering=sinceLanding<.66;
    let dash=goal&&!goal.auto;
    if(!goal&&now>=nextBubble) {
      autoIndex++;
      const side=h.x>.42?-1:h.x<-.42?1:(autoIndex%2?1:-1);
      const z=[-2.09,-4.47,-.07,-1.97][autoIndex%4];
      invite(side*min(3.84+.68*sin(autoIndex),limit(z)*.91),z,true,true);
      wakeAt=now+5.4;
    }
    let move=!!goal&&now>=wakeAt&&!recovering;
    if(!move&&!coast&&now-h.lastPop>.33&&now>3.21&&!recovering){
      coast=clip(-1.35*sin(now*.411),-2.93+.96*sin(now*.66),true);
    }
    let dest=move?goal:coast;
    if(move&&dragging){
      while(follow.length>0&&hypot(follow[0].x-h.x,follow[0].z-h.z)<1.32*h.scale)follow.shift();
      while(follow.length>1&&hypot(goal.x-h.x,goal.z-h.z)>5.1)follow.shift();
      if(follow.length)dest=follow[0];
    }
    let targetSpeed=.119,desired=.35+.09*cos(now*.88),distance=6;
    let dx,dz;
    if(dest){
      dx=dest.x-h.x;dz=dest.z-h.z;distance=hypot(dx,dz);
      desired=distance>.2?atan2(dz,dx):h.angle;
      targetSpeed=move?(dash?5.69:2.15)*size(h.z):.83;
      if(dragging)targetSpeed*=1.18;
      if(!move&&distance<.8){coast=null;targetSpeed=.45;desired=h.angle;}
      if(dragging&&distance<.93*h.scale&&dest===goal){targetSpeed=0;desired=h.angle;}
      if(move&&(dragging||!goal.jump))targetSpeed*=.04+.96*smooth(.81,3.15,distance/h.scale);
    }else if(now>3.1)desired=h.angle;
    const delta=wrap(desired-h.angle);
    let turnSpeed=move?(dash?5.61:2.76):1.42;
    if(recovering){turnSpeed=.86;targetSpeed=.47;}
    h.angle=wrap(h.angle+clamp(delta*(1.-Math.exp(-(dash?10:4.8)*dt)),-turnSpeed*dt,turnSpeed*dt));
    h.bend=damp(h.bend,clamp(delta,-1,1),6,dt);
    targetSpeed*=mix(.038,1,clamp((cos(delta)+.09)*.93));
    h.speed=damp(h.speed,targetSpeed,move?6.47:3.9,dt);
    let p=clip(h.x+dt*h.speed*cos(h.angle),h.z+dt*h.speed*sin(h.angle),true);
    h.x=p.x;h.z=p.z;h.scale=size(h.z);
    h.phase+=dt*(3.57+min(h.speed,6.)*.93);
    let dive=clamp(1.-sinceLanding/.69);
    const nod=.18*expPulse(now-h.lastPop,.53);
    const breathing=.092*sin(now*2.24+.1)+.02*sin(h.phase);
    h.y=(.108+breathing-.041*min(h.speed,4.61)+nod-dive*.48)*h.scale;
    h.pitch=.088+.042*sin(now*2.38)-.035*min(h.speed,4)+nod-.59*dive;
    h.roll=-.36*h.bend+.041*sin(now*1.86);
    if(!move)return;
    const dist=hypot(goal.x-h.x,goal.z-h.z);
    const elapsed=now-goal.born;
    const touchingShore=abs(h.x)>=limit(h.z,true)-.04||h.z>-.69||h.z<-10.35;
    // A little one may leave a finger on the glass. Catch up and leap
    // at a pause in the stroke; a very long continuous trail gets a leap too.
    const held=dragging&&(now-lastStamp>.94||(now-dragStart>5.8&&now-h.lastJump>8.));
    if(held)goal.jump=true;
    const ready=(!dragging||held)&&elapsed>.2&&(abs(delta)<.62||dist<1.08*h.scale||elapsed>3.2);
    if(goal.jump&&ready&&now-h.lastLand>.78&&dist<3.71*h.scale){
      jump();
    }else if(!goal.jump&&ready&&(dist<1.67*h.scale||(touchingShore&&dist<2.67*h.scale))){
      shine.splash(goal.x,goal.z,.57,h.angle,true);
      pop(v(goal.x,goal.y,goal.z),goal.index);
      goal=null;wakeAt=now+1.41;coast=null;
    }
  }
  function expPulse(t,duration){
    return t<0||t>duration?0:sin(t*PI/duration);
  }

  function guideFish(dt){
    const tail=trail[0];
    const shift=hypot(hero.x-tail.x,hero.z-tail.z);
    
    const atRest=hero.speed<1.14&&!hero.leap;
    for(let i=0;i<school.length;i++){
      const f=school[i], [delay,side,scale]=scatter[i];
      const scatterFactor=.92+.025*sin(now*1.22+i*.43);
      let d=delay*hero.scale*scatterFactor+.33;
      const offset=clamp((d-shift)/.096,0,trail.length-2);
      const at=floor(offset),k=offset-at,p=trail[at],q=trail[at+1];
      let x=mix(p.x,q.x,k),z=mix(p.z,q.z,k);
      const theta=p.angle+wrap(q.angle-p.angle)*k;
      let sway=side*(.79+.11*hero.scale)+.15*sin(now*1.96+i*.73);
      x-=sin(theta)*sway;z+=cos(theta)*sway;
      if(atRest){
        x+=.22*cos(i+now*1.59);
        z+=.22*sin(3*i+now*1.25);
      }
      z=clamp(z,-10.92,1.59+.07*cos(i));
      const w=width(z)*.921;
      x=clamp(x,-w,w);
      // Give neighbours some room when tracks bend back on themselves.
      // Relax in an ellipse, because distance along the view is foreshortened.
      for(let pass=0;pass<2;pass++){
        for(let k=0;k<i;k++){
          const other=school[k];
          let dx=x-other.x,dz=(z-other.z)*.72,d=hypot(dx,dz);
          if(d>.69)continue;
          let push=(.69-d)*.78/max(.01,d);
          x+=dx*push;z+=dz*push*1.19;
        }
      }
      const toX=x-hero.x,toZ=z-hero.z;
      let nose=cos(hero.angle)*toX+sin(hero.angle)*toZ;
      let across=-sin(hero.angle)*toX+cos(hero.angle)*toZ;
      if(!hero.leap&&nose>-2.47*hero.scale&&nose<2.08*hero.scale){
        let space=1.29*hero.scale*(.79+.21*cos(nose));
        if(abs(across)<space){
          let shift=(across>0?1:-1)*(space-abs(across));
          x-=shift*sin(hero.angle);z+=shift*cos(hero.angle);
        }
      }
      z=clamp(z,-10.64,1.59+.09*sin(i));
      x=clamp(x,-w,w);
      const aim=hypot(x-f.x,z-f.z);
      let theta2=aim>.32&&now>.2?atan2(z-f.z,x-f.x):theta;
      if(aim<.67)theta2=theta+wrap(theta2-theta)*smooth(.12,.67,aim);
      if(!f.init){
        f.x=x;f.z=z;f.angle=theta;f.init=true;
      }else{
        f.x=damp(f.x,x,4.74,dt);f.z=damp(f.z,z,4.74,dt);
        f.angle+=wrap(theta2-f.angle)*min(1,dt*6.73);
      }
      f.y=-.212-.081*(i%3)+.124*sin(now*2.68+i)+.047*sin(now*5+i*.39);
      f.pitch=.1*cos(now*1.88+i*.81);
      // Like skipping stones, the fish break the surface in a travelling wave.
      const elapsed=now-hero.lastJump;
      const hop=(elapsed-.72-.074*i)/(.81+.085*sin(i*.48));
      if(hop>0&&hop<1){
        let u=sin(hop*PI);
        f.y+=u*(.76+.49*(i%3===0?1:.44));
        f.pitch=cos(hop*PI)*.85;f.hop=true;
      }else if(f.hop) {
        f.hop=false;
        shine.ripple(f.x,f.z,.28,0xf2ffef,0,.87);
        shine.speck(f.x,.04,f.z,.22,.89,.23,.068,0,0xffebbb,.65,4.82);
      }
      dummy.position.set(f.x,f.y,f.z);
      dummy.rotation.set(.06*sin(now*1.8+i),-f.angle+.096*sin(8*now+i),f.pitch,'YZX');
      dummy.scale.setScalar(scale*clamp(size(f.z),.88,1.19));
      dummy.updateMatrix();fish.setMatrixAt(i,dummy.matrix);
    }
    fish.instanceMatrix.needsUpdate=true;
  }
  let nextPuff=3.6,nextBubbleTrail=0,nextSpray=0;
  function neighbours(dt){
    // Both passing animals move at their own pace. They can dive underneath
    // one another and surface to answer a touch with a flipper beat.
    let i=now*.174;
    let x=4.73*cos(i)-.69*sin(i*1.72),z=-6.87+1.88*sin(i*1.82-1.22);
    const hello=expPulse(now-(turtle.userData.greet??-20),3.6);
    let avoid=(1.-smooth(.42,3.4,hypot(x-hero.x,z-hero.z)))*(hero.leap?.u>.13?0:1);
    let ty=-.086+.071*sin(now*1.69+.30)+hello*.36-avoid*.85;
    turtle.position.set(x,ty,z);
    let dir=atan2(.596*cos(i*1.82-1.22),-.82*sin(i)-.206*cos(i*1.72));
    turtle.rotation.set(.095*sin(now*1.56)-.19*hello,-dir,.073*sin(now*1.7)+.204*hello,'YZX');
    motion(turtle).set(.36*sin(2.49*now-.49)+hello*(.61+.23*sin(now*5.06)),
      cos(now*2.49),blink((now+1.8)%5.15-.4),0);
    i=now*.154;
    let rx=-5.55*cos(i)+.86*sin(i*1.84),rz=-7.62+1.42*sin(i*1.55-.42);
    const happy=expPulse(now-(ray.userData.greet??-20),3.4);
    const crossing=1.-smooth(1.,4.5,hypot(rx-x,rz-z));
    avoid=1.-smooth(.9,3.36,hypot(rx-hero.x,rz-hero.z));
    const ry=-.46+.112*sin(now*1.54-.71)+happy*.49-1.24*crossing-1.46*avoid;
    ray.position.set(rx,ry,rz);
    const angle=atan2(.34*cos(i*1.55-.42),.86*sin(i)+.24*cos(i*1.84));
    ray.rotation.set(.16*cos(now*1.09),-angle,.063*cos(now*2.1)+happy*.146,'YZX');
    motion(ray).set(now*1.81+1.92+.63*happy,.79+.13*happy-.58*max(crossing,avoid),0,0);
    if(nextPuff<now){
      nextPuff=now+3.94+.97*sin(now);
      const obj=sin(now*1.41)>.24?ray:turtle;
      for(let k=0;k<5;k++){
        shine.speck(obj.position.x+.25*sin(k*7),.07,obj.position.z+.23*cos(k*3),
          .03,.38+.11*k,.06,.061+.018*k,2,0xffffff,1.84,0);
      }
    }
    if(nextBubbleTrail<now&&hero.y<.37){
      nextBubbleTrail=now+.079+.112/(hero.speed+.56);
      let p=tip(-2.19,.02,.34*cos(13.7*now));
      shine.speck(p.x,.037,p.z,.036,.18+.31*abs(sin(now*4.8)),.06,.054+.022*cos(now*1.61),2,0x91fff9,.87,.25);
      if(hero.speed>.74)shine.ripple(p.x,p.z,.46,0xd1ffff,0,1.24);
    }
    if(hero.speed>1.75&&nextSpray<now&&!hero.leap){
      nextSpray=now+.042;
      for(let side of [-1,1]){
        const p=tip(.95,.03,side*.69);
        shine.speck(p.x,.07,p.z,-.49*cos(hero.angle)-.67*side*sin(hero.angle),
          .97+.32*sin(now*13.25),-.42*sin(hero.angle)+.66*side*cos(hero.angle),.047,0,0xffffff,.55,4.47);
      }
    }
  }
  function step(t,dt) {
    now=t;
    if(hero.leap)airborne(dt);else cruise(dt);
    const h=hero;
    pushTrail();
    dolphin.position.set(h.x,h.y,h.z);
    dolphin.scale.setScalar(h.scale);
    dolphin.rotation.set(h.roll,-h.angle,h.pitch,'YZX');
    const flutter=h.leap ? .22 : .29+.54*clamp(h.speed/5.);
    dolphin.material.uniforms.flex.value=h.leap ? .32*sin(PI*h.leap.u)*sin(1.32*PI*h.leap.u) : 0;
    motion(dolphin).set(h.phase,flutter,blink((now+1.7)%4.94-.45),h.bend);
    releaseStar(dt);
    guideFish(dt);
    neighbours(dt);
    if(goal){
      const b=goal, a=now-b.born;
      b.scale=size(b.z)*(.92+.043*sin(now*2.76))*mix(.30,1.,smooth(0,.22,a))*(dragging ? .61 : 1.);
      b.y=(.918+.107*sin(now*2.19)+.045*cos(now*3.74))*size(b.z);
      if(b.drop){
        tmp.set(b.drop.x*2-1,1-2*b.drop.y,.1).unproject(camera).sub(camera.position);
        let height=tmp.y*(b.z-camera.position.z)/tmp.z+camera.position.y;
        b.y=mix(height,b.y,smooth(.01,.56,a));
        if(a>=.56)b.drop=null;
      }
    }
  }
  function target(){
    let active=hero.leap?.target;
    if(active?.visible)return active;
    return goal;
  }
  return {hero,step,target,atTap,xy,get goal(){return goal;},get jumps(){return jumps;},
    get taps(){return taps;},get dragging(){return dragging;},cancel:()=>onUp()};
};
