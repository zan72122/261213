'use strict';
(()=>{
  const {T,sin,cos,sqrt,abs,max,min,pow,clamp,smooth,damp,light}=Reef;
  const canvas=document.getElementById('lagoon');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',stencil:false});
  renderer.autoClear=false;
  renderer.info.autoReset=false;
  const camera=new T.PerspectiveCamera(47,1,.09,240);
  const world=new T.Scene(), effects=new T.Scene();
  let time=0, frame=0, last=null, quality=0, active=true, lift=0, track=0, near=0;
  const water=Reef.ocean(renderer,camera,world);
  const land=Reef.islands(world,effects,camera);
  const animals=Reef.animals(world,effects,camera);
  const shine=Reef.sparkles(world,effects,camera);
  for(const m of [land.grounds,land.palms,animals.dolphin,animals.turtle])m.layers.enable(2);
  const music=Reef.song();
  const swim=Reef.swim(camera,canvas,animals,shine,music);
  function resize(){
    let w=max(1,canvas.clientWidth),h=max(1,canvas.clientHeight);
    let res=min(devicePixelRatio||1,1.38,sqrt(1580000/(w*h)));
    if(quality===1)res=min(res,1.04);
    if(quality===2)res=min(res,.97,sqrt(1070000/(w*h)));
    if(quality===3)res=min(res,.76,sqrt(600000/(w*h)));
    if(quality===4)res=min(res,.63,sqrt(386000/(w*h)));
    renderer.setPixelRatio(res);
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.fov=clamp(47*pow(1.38/camera.aspect,.33),43,68);
    camera.updateProjectionMatrix();water.size(w*res,h*res);
  }
  resize();window.addEventListener('resize',resize);
  function update(dt){
    const count=max(1,Math.ceil(dt*60));
    for(let i=0;i<count;i++){
      time+=dt/count;
      swim.step(time,dt/count);
      lift=damp(lift,clamp((swim.hero.y-.74)/3.84),5.9,dt/count);
      near=damp(near,smooth(-2.33,-.72,swim.hero.z),5.08,dt/count);
      track=damp(track,swim.hero.x*.138*smooth(.91,3.1,abs(swim.hero.x)),3.08,dt/count);
    }
    const n=light(time);
    camera.position.set(track+.069*sin(.36*time),4.67+.032*cos(.74*time),10+.26*lift+.63*near);
    camera.rotation.x=-.182+.0012*sin(time*.55)+.028*lift-.015*near;
    camera.updateMatrixWorld(true);
    land.update(time,dt,n);
    shine.update(time,dt,n,animals,swim.hero,swim.target());
  }
  let handle=0,samples=0,cost=0,slow=0;
  function budget(dt){
    if(frame<2||dt<=.001||quality>=4)return;
    if(dt>.095)slow++;else slow=max(0,slow-1);
    cost+=min(.22,dt);samples++;
    if(slow>=4||(slow>=2&&dt>.24)||samples>=48){
      let next=quality;
      const avg=cost/samples;
      if(avg>.159)next=4;
      else if(slow>=4||avg>.067)next=max(next,3);
      else if(avg>.037)next=max(next,2);
      else if(avg>.026)next=max(next,1);
      if(next!==quality){
        quality=next;
        resize();
      }
      samples=0;cost=0;slow=0;
    }
  }
  function draw(now){
    if(!active)return;
    // Don't burn a second frame at 120 Hz. The simulation uses the actual interval.
    if(last!==null&&now-last<10){handle=requestAnimationFrame(draw);return;}
    const dt=last===null?0:clamp((now-last)*.001,0,.48);
    last=now;
    budget(dt);
    update(dt);
    renderer.info.reset();
    water.paint(effects,frame++,quality);
    handle=requestAnimationFrame(draw);
  }
  function pause(){
    active=false;
    cancelAnimationFrame(handle);swim.cancel();music.pause();last=null;
  }
  function resume(){
    if(active||document.hidden)return;
    active=true;last=null;music.resume();resize();handle=requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange',()=>document.hidden?pause():resume());
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',resume);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();});
  canvas.addEventListener('webglcontextrestored',resume);
  handle=requestAnimationFrame(draw);
  // Test tools can subscribe before this script runs, without adding a HUD.
  if(window.__measureLagoon)window.__measureLagoon({renderer,camera,world,effects,animals,land,shine,swim,water,music,
    get time(){return time;},get frame(){return frame;},get quality(){return quality;},update});
})();
