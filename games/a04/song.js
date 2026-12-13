/* Tiny tide instruments. Safari can start sound in a user gesture. The
   simulation never waits for an audio context and also plays in silence. */
'use strict';
Reef.song=function(){
  const {clamp,mix}=Reef;
  let ctx,out,noise,previous=-2,track=0;
  const scores=[0,2,4,7,9,12,14,16,19,21,24];
  function start() {
    try{
      if(!ctx){
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!Audio)return;
        ctx=new Audio();
        out=ctx.createGain();out.gain.value=.44;out.connect(ctx.destination);
        noise=ctx.createBuffer(1,Math.ceil(2.7*ctx.sampleRate),ctx.sampleRate);
        let arr=noise.getChannelData(0),a=0;
        for(let i=0;i<arr.length;i++){
          a=a*.81+(Math.random()*2-1)*.19;
          arr[i]=a;
        }
        // Two slow bands of surf. The envelope length is unrelated to the
        // time of day, so the sound doesn't restart when the sky changes.
        const bed=ctx.createBufferSource();
        bed.buffer=noise;bed.loop=true;
        const filter=ctx.createBiquadFilter(),level=ctx.createGain();
        filter.type='lowpass';filter.frequency.value=810;
        level.gain.value=.053;
        const lfo=ctx.createOscillator(),amp=ctx.createGain();
        lfo.frequency.value=.127;amp.gain.value=.038;
        lfo.connect(amp);amp.connect(level.gain);lfo.start();
        bed.connect(filter);filter.connect(level);level.connect(out);bed.start();
      }
      if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
    }catch(e){ctx=null;out=null;}
  }
  function frequency(i){return 293.665*2**(scores[i%scores.length]/12);}
  function tone(hz,delay=.0,length=.62,vol=.17,endHz=hz,shape='sine'){
    if(!ctx||!out)return;
    const source=ctx.createOscillator(),g=ctx.createGain();
    let t=ctx.currentTime+delay;
    source.type=shape;source.frequency.setValueAtTime(hz,t);
    if(hz!==endHz)source.frequency.exponentialRampToValueAtTime(endHz,t+length*.73);
    g.gain.setValueAtTime(.0001,t);
    g.gain.linearRampToValueAtTime(vol,t+.009);
    g.gain.exponentialRampToValueAtTime(.0001,t+length);
    source.connect(g);g.connect(out);
    source.start(t);source.stop(t+length+.04);
  }
  function bell(i,delay=.0,loud=1){
    const f=frequency(i);
    tone(f,delay,1.34,.20*loud);
    tone(f*2.004,delay,.43,.069*loud);
    tone(f*.5,delay+.008,.92,.087*loud);
    tone(f*1.5,delay+.178,1.23,.048*loud);
  }
  function note(x,soft=false){
    if(!ctx)return;
    const t=ctx.currentTime;
    if(t-previous<(soft?.118:.049))return;
    const k=Math.round(clamp(x)*6)+1;
    if(soft&&track===k&&t-previous<.28)return;
    previous=t;track=k;
    bell(k,.0,soft?.45:.88);
    if(!soft)tone(342,.004,.17,.138,930);
  }
  function water(big=false){
    if(!ctx||!out||!noise)return;
    const t=ctx.currentTime,source=ctx.createBufferSource();
    const filter=ctx.createBiquadFilter(),level=ctx.createGain();
    source.buffer=noise;
    filter.type='bandpass';filter.Q.value=.45;
    filter.frequency.setValueAtTime(big?1190:920,t);
    filter.frequency.exponentialRampToValueAtTime(324,t+1.31);
    level.gain.setValueAtTime(.0001,t);
    level.gain.linearRampToValueAtTime(big?.74:.48,t+.061);
    level.gain.exponentialRampToValueAtTime(.0001,t+(big?1.72:1.04));
    source.connect(filter);filter.connect(level);level.connect(out);
    source.start(t);source.stop(t+1.75);
    if(big)for(let i=0;i<5;i++)tone(230+i*76,i*.057+.08,.15,.051,530+82*i);
  }
  function leap(i){
    if(!ctx)return;
    water(false);
    tone(590,.07,.48,.103,1290);
    tone(834,.192,.38,.052,1370);
    [0,2,4,5].forEach((d,j)=>bell(d+(i%3),.08+.094*j,.52+.053*j));
  }
  function wish(i){
    bell(5+i%3,.07,.83);
    bell(7+i%3,.206,.75);
    bell(8+i%3,.42,.54);
  }
  function greet(friend){
    tone(friend===1?321:421,.12,.49,.11,702);
    tone(712,.255,.44,.102,525);
  }
  function pause(){
    if(ctx?.state==='running')ctx.suspend().catch(()=>{});
  }
  function resume(){
    if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
  }
  return {start,note,water,leap,wish,greet,pause,resume,get state(){return ctx?.state;}};
};
