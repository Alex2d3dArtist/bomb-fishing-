// "Off the Hook" — 32 bars, 94 BPM. Steps are sixteenth notes.
// Each voicing is bass, fifth and four upper voices.
const changes = [
  [38,45,53,57,60,64], [36,43,52,55,59,62],
  [34,41,53,57,60,62], [33,40,52,55,58,61],
  [41,48,52,55,57,60], [40,47,50,55,59,62],
  [31,38,53,57,58,62], [36,43,52,57,58,62]
];
const form = [
  0,1,2,3, 0,1,2,3, 0,1,2,3, 0,1,6,7,
  4,5,0,0, 2,4,6,3, 0,1,2,3, 6,0,2,3
];
const phrases = {
  3:[[14,64,1],[15,67,1]],
  4:[[0,69,5],[6,72,2],[9,74,4],[14,72,2]],
  5:[[2,67,6],[10,64,2],[12,62,3]],
  6:[[3,65,2],[6,69,2],[8,72,6]],
  7:[[6,70,2],[8,69,2],[11,64,2],[14,61,2]],
  8:[[0,62,7],[10,65,2],[12,69,5]],
  10:[[0,74,4],[6,72,2],[9,69,3],[12,65,2]],
  11:[[0,64,7],[14,67,1],[15,68,1]],
  12:[[0,69,5],[6,72,2],[9,76,4],[14,74,2]],
  13:[[2,72,5],[9,67,3]],
  14:[[0,65,4],[6,67,2],[9,69,4]],
  15:[[0,67,7]],
  18:[[2,57,3],[6,60,2],[8,62,6]],
  20:[[0,65,6],[9,62,3],[12,60,4]],
  22:[[3,62,2],[6,65,2],[9,69,5]],
  23:[[6,64,4],[13,61,3]],
  24:[[0,62,6],[8,69,4],[14,72,2]],
  25:[[2,71,4],[6,67,2],[9,64,5]],
  26:[[3,65,2],[6,69,2],[8,72,6]],
  27:[[0,73,6],[9,69,3],[14,64,2]],
  28:[[0,65,4],[6,67,2],[9,70,5]],
  29:[[0,69,8],[10,65,2],[12,62,4]],
  30:[[3,60,4],[8,62,6]]
};

export function startGroove(ctx, output, noise) {
  const step=60/94/4, cache=new Map();
  const send=ctx.createGain(), echo=ctx.createDelay(), tone=ctx.createBiquadFilter();
  echo.delayTime.value=3*step;
  tone.frequency.value=2700;
  send.gain.value=.24;
  send.connect(echo).connect(tone).connect(output);
  tone.connect(send);

  // Render a short sample per pitch. Higher string partials go flat in
  // amplitude faster than the fundamental. The tine has a softer FM attack.
  function sample(voice,n){
    const key=voice+n;
    if(cache.has(key))return cache.get(key);
    const bass=voice==='bass', keys=voice==='keys';
    const rate=24000, f=440*2**((n-69)/12);
    const buf=ctx.createBuffer(1,rate*2,rate), a=buf.getChannelData(0);
    for(let i=0;i<a.length;i++){
      const t=i/rate, phase=2*Math.PI*f*t;
      const p=phase+.09*(1-Math.exp(-55*t))+.032*Math.sin(32*t)*Math.min(1,t*4);
      let v;
      if(keys){
        v=.82*Math.sin(p+.62*Math.exp(-6*t)*Math.sin(p*2.003))
          +.18*Math.sin(phase*1.004);
      }else{
        v=.75*Math.sin(p)+.28*Math.sin(p*2.001)*Math.exp(-3*t)
          +.16*Math.sin(p*3.003)*Math.exp(-5*t);
        if(!bass)v+=.20*Math.sin(p*4.007)*Math.exp(-8*t)
          +.095*Math.sin(p*6.015)*Math.exp(-12*t)
          +.13*(Math.random()-.5)*Math.exp(-125*t);
      }
      a[i]=Math.tanh(v*1.25)*Math.min(1,t*(keys?65:280))*Math.exp(-t*(keys?1.4:bass?1.8:2.9));
    }
    cache.set(key,buf);
    return buf;
  }

  function play(at,buf,len,level,pan=0,wet=false){
    const src=ctx.createBufferSource(), g=ctx.createGain(), stereo=ctx.createStereoPanner();
    src.buffer=buf;
    stereo.pan.value=pan;
    g.gain.setValueAtTime(level,at);
    g.gain.setTargetAtTime(0,at+len,.022);
    src.connect(g).connect(stereo).connect(output);
    if(wet)stereo.connect(send);
    src.start(at);src.stop(at+len+.14);
  }

  function drum(kind){
    const rate=32000, buf=ctx.createBuffer(1,rate*.5,rate);
    const a=buf.getChannelData(0), hiss=noise.getChannelData(0);
    let low=0,mid=0;
    for(let i=0;i<a.length;i++){
      const t=i/rate,x=hiss[i];
      low+=.18*(x-low);mid+=.66*(x-mid);
      if(kind==='kick')a[i]=Math.tanh(1.65*Math.sin(6.283*(51*t+2.7*(1-Math.exp(-48*t))))*Math.exp(-14*t));
      if(kind==='snare')a[i]=.55*Math.sin(6.283*183*t)*Math.exp(-31*t)+(mid-low)*Math.exp(-18*t);
      if(kind==='hat')a[i]=(x-mid)*Math.exp(-50*t);
      if(kind==='wash')a[i]=(x-mid)*Math.exp(-8*t);
    }
    return buf;
  }
  const kick=drum('kick'), snare=drum('snare'), hat=drum('hat'), wash=drum('wash');
  const transport={tempo:1};
  let next=ctx.currentTime+.10, cursor=0;
  function schedule(){
    const now=ctx.currentTime;
    if(next<now)next=now+.025;
    while(next<now+.34){
      const bar=Math.floor(cursor/16)%32, i=cursor%16;
      const at=next+(i%2)*.015;
      const [root,fifth,...chord]=changes[form[bar]];
      const sparse=bar<2||bar===31||bar===16||bar===17;
      const bridge=bar>=16&&bar<24;
      if(i===0||(!sparse&&i===(bridge?10:6))){
        chord.forEach((n,j)=>play(at+j*.012,sample('keys',n),step*(sparse?10:4),.032,(j-1.5)*.25));
      }
      if(i===0||(!sparse&&[6,10,14].includes(i))){
        const n=i===6?fifth:i===10?root+12:i===14?form[(bar+1)%32]===3?34:root+2:root;
        play(at,sample('bass',n),step*(i===0?4.8:i===10?1.5:1.1),i===0?.123:.086);
      }
      if(!sparse){
        if(i===0||i===10||(!bridge&&i===7))play(at,kick,.32,i===7?.085:.155);
        if(i===4||i===12)play(at+.009,snare,.25,.118,-.09);
        if(i%2===0)play(at,i===14&&bar%4===3?wash:hat,.33,i%4?.082:.042,.34);
        if(!bridge&&(i===3||i===11||i===14)){
          chord.slice(1).forEach((n,j)=>play(at+j*.008,sample('string',n),.065,.023,-.42));
        }
      }
      for(const [start,n,len] of phrases[bar]||[]){
        if(start===i)play(at,sample('string',n),len*step,.062,.18,true);
      }
      cursor++;next+=step/transport.tempo;
    }
  }
  schedule();
  setInterval(schedule,65);
  return transport;
}
