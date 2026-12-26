import seaUrl from './sea.wav';
import {startGroove} from './groove.js';
// Procedural Web Audio sound engine (zero external assets required)
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this._createNoiseBuffer(); this.setupMix();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  _createNoiseBuffer() {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setupMix() {
    const ctx=this.ctx;
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-15;
    limiter.ratio.value=6;
    limiter.attack.value=.004;
    // Roll transient peaks into a soft ceiling while keeping quiet notes linear.
    const ceiling=ctx.createWaveShaper(), trim=ctx.createGain();
    trim.gain.value=.5;
    ceiling.curve=Float32Array.from({length:4097},(_,i)=>.93*Math.tanh((i/2048-1)*2.14));
    limiter.connect(trim).connect(ceiling).connect(ctx.destination);
    this.fx=ctx.createGain();
    this.music=ctx.createGain();
    this.duck=ctx.createGain();
    this.fx.connect(limiter);
    this.world=ctx.createBiquadFilter();
    this.world.frequency.value=19000;
    this.world.connect(this.fx);
    this.echo=ctx.createDelay();
    this.echo.delayTime.value=.29;
    this.echoLevel=ctx.createGain();
    this.echoLevel.gain.value=0;
    this.world.connect(this.echo).connect(this.echoLevel).connect(this.fx);
    this.scoreFilter=ctx.createBiquadFilter();
    this.scoreFilter.frequency.value=17000;
    this.scoreFilter.connect(this.music);
    this.tension=ctx.createBiquadFilter();
    this.tension.type='peaking';
    this.tension.frequency.value=125;
    this.tension.connect(this.scoreFilter);
    this.playAmbience();
    this.music.connect(this.duck).connect(limiter);
    this.fx.gain.value=this.muted?0:1;
    this.music.gain.value=this.quiet?0:1;
    const surf=ctx.createBufferSource();
    surf.buffer=this.noiseBuffer;
    surf.loop=true;
    const filter=ctx.createBiquadFilter(), volume=ctx.createGain();
    filter.frequency.value=690;
    volume.gain.value=.042;
    const tide=ctx.createOscillator(), depth=ctx.createGain();
    tide.frequency.value=.136;
    depth.gain.value=.019;
    tide.connect(depth).connect(volume.gain);
    tide.start();
    surf.connect(filter).connect(volume).connect(this.world);
    surf.start();
    // Procedural outboard diesel engine rumble routed through world filter (muffles underwater/slowmo)
    const engineOsc = ctx.createOscillator();
    const engineSub = ctx.createOscillator();
    const engineFilter = ctx.createBiquadFilter();
    const engineGain = ctx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 34;
    engineSub.type = 'triangle';
    engineSub.frequency.value = 17;
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 180;
    engineGain.gain.value = 0.0001;
    engineOsc.connect(engineFilter);
    engineSub.connect(engineFilter);
    engineFilter.connect(engineGain).connect(this.world);
    engineOsc.start();
    engineSub.start();
    this.engineOsc = engineOsc;
    this.engineSub = engineSub;
    this.engineFilter = engineFilter;
    this.engineGain = engineGain;
    this.groove=startGroove(ctx,this.tension,this.noiseBuffer);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)ctx.suspend();
      else ctx.resume();
    });
  }

  async playAmbience(){
    const ctx=this.ctx;
    try {
      const response=await fetch(seaUrl);
      if(!response.ok)throw new Error(response.statusText);
      const loop=ctx.createBufferSource();
      loop.buffer=await ctx.decodeAudioData(await response.arrayBuffer());
      loop.loop=true;
      const gain=ctx.createGain();
      gain.gain.setValueAtTime(0,ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1.65,ctx.currentTime+1);
      loop.connect(gain).connect(this.world);
      loop.start();
      this.sea=loop;
    } catch(error){
      console.warn('Sea ambience failed to load',error);
    }
  }

  spatial(pos){
    if(!pos)return this.world;
    const pan=this.ctx.createPanner();
    pan.panningModel='HRTF';
    pan.distanceModel='inverse';
    pan.refDistance=5;
    pan.rolloffFactor=.44;
    pan.positionX.value=pos.x;
    pan.positionY.value=pos.y;
    pan.positionZ.value=pos.z;
    pan.connect(this.world);
    return pan;
  }

  updateMix(camera,lit,slow,underwater){
    if(!this.ctx)return;
    const {listener,currentTime:now}=this.ctx;
    const m=camera.matrixWorld.elements;
    for(const [key,x,y,z] of [
      ['position',m[12],m[13],m[14]],['forward',-m[8],-m[9],-m[10]],['up',m[4],m[5],m[6]]
    ]){
      if(listener[key+'X']){
        listener[key+'X'].setTargetAtTime(x,now,.016);
        listener[key+'Y'].setTargetAtTime(y,now,.016);
        listener[key+'Z'].setTargetAtTime(z,now,.016);
      }else if(key==='position')listener.setPosition(x,y,z);
      else if(key==='forward')listener.setOrientation(x,y,z,m[4],m[5],m[6]);
    }
    const urgency=lit ? 1-Math.min(1,lit.fuseLeft/lit.fuseTotal) : 0;
    const nearBlast=lit && lit.fuseLeft<.43;
    this.slow=slow;
    this.world.frequency.setTargetAtTime(underwater ? 780 : slow ? 2800 : 19000,now,.11);
    this.echoLevel.gain.setTargetAtTime(slow ? .24 : .015,now,.11);
    this.sea?.playbackRate.setTargetAtTime(slow ? .56 : 1,now,.2);
    this.groove.tempo=slow ? .76 : 1+urgency*.22;
    this.tension.gain.setTargetAtTime(urgency*6,now,.12);
    this.scoreFilter.frequency.setTargetAtTime(slow ? 920 : 17000-urgency*14700,now,.15);
    const level=nearBlast ? .035 : slow ? .24 : 1;
    this.duck.gain.setTargetAtTime(level,now,level<1 ? .055 : .32);
  }

  toggle(music){
    const key=music?'quiet':'muted';
    this[key]=!this[key];
    const bus=music?this.music:this.fx;
    if(bus)bus.gain.setTargetAtTime(this[key]?0:1,this.ctx.currentTime,.025);
    return !this[key];
  }

  note(at,hz,end,length,level,bus=this.fx,type='sine'){
    const osc=this.ctx.createOscillator(), env=this.ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(hz,at);
    osc.frequency.exponentialRampToValueAtTime(end,at+length*.75);
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+.006);
    env.gain.exponentialRampToValueAtTime(.0001,at+length);
    osc.connect(env).connect(bus);
    osc.start(at); osc.stop(at+length+.01);
  }

  rush(at,from,to,length,level,bus=this.fx){
    const src=this.ctx.createBufferSource(), env=this.ctx.createGain(), eq=this.ctx.createBiquadFilter();
    src.buffer=this.noiseBuffer;
    eq.type='bandpass';
    eq.frequency.setValueAtTime(from,at);
    eq.frequency.exponentialRampToValueAtTime(to,at+length);
    env.gain.setValueAtTime(level,at);
    env.gain.exponentialRampToValueAtTime(.0001,at+length);
    src.connect(eq).connect(env).connect(bus);
    src.start(at,Math.random()*.35); src.stop(at+length);
  }

  reward(points){
    if(!this.ctx)return;
    const at=this.ctx.currentTime+.58;
    const notes=points>=100?[587,740,880,1175,1480]:points?[587,740,880]:[330,220];
    notes.forEach((n,i)=>this.note(at+i*.102,n,n,.46,.105));
  }

  fuse(active,urgent,pos){
    if(!this.ctx||!active||this.ctx.currentTime<this.nextFizz)return;
    this.nextFizz=this.ctx.currentTime+.077;
    this.rush(this.ctx.currentTime,3000+Math.random()*4000,1350,.21,urgent ? 0.098:.055,this.spatial(pos));
  }

  playClick(freq = 520) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.06);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPickup() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playFuseTick(urgent = false, pos) {
    if (!this.ctx) return;
    const bus=this.spatial(pos);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(urgent ? 1280 : 880, now);
    gain.gain.setValueAtTime(urgent ? 0.12 : 0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.045);

    // Subtle sizzle burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 3200;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.04, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      src.connect(filter).connect(ng).connect(bus);
      src.start(now);
      src.stop(now + 0.1);
    }
  }

  playThrow(power = 0.5) {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300 + power * 400, now);
    filter.frequency.exponentialRampToValueAtTime(1200, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter).connect(gain).connect(this.fx);
    src.start(now);
    src.stop(now + 0.26);
  }

  playSplash(intensity = 0.6, pos) {
    if (!this.ctx || !this.noiseBuffer) return;
    const bus=this.spatial(pos);
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const lvl = Math.max(0.12, Math.min(1.0, intensity));
    const jitter = (0.85 + Math.random() * 0.34) * (this.slow ? .66 : 1);
    const offset = Math.random() * Math.max(0, this.noiseBuffer.duration - 0.7);

    // 1. Real water cavity "plop" (short upward chirp, like a bubble closing in water)
    const plopOsc = ctx.createOscillator();
    const plopGain = ctx.createGain();
    const baseF = (170 + (1 - lvl) * 140) * jitter;
    plopOsc.type = 'sine';
    plopOsc.frequency.setValueAtTime(baseF, now);
    plopOsc.frequency.exponentialRampToValueAtTime(baseF * 2.15, now + 0.055 + lvl * 0.03);
    plopGain.gain.setValueAtTime(0.0001, now);
    plopGain.gain.linearRampToValueAtTime(0.075 * lvl + 0.02, now + 0.008);
    plopGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08 + lvl * 0.05);
    plopOsc.connect(plopGain).connect(bus);
    plopOsc.start(now);
    plopOsc.stop(now + 0.16);

    // 2. Crisp water-surface slap transient (mid-high bandpass noise burst)
    const slapSrc = ctx.createBufferSource();
    slapSrc.buffer = this.noiseBuffer;
    const slapBP = ctx.createBiquadFilter();
    slapBP.type = 'bandpass';
    slapBP.frequency.setValueAtTime((950 + lvl * 600) * jitter, now);
    slapBP.frequency.exponentialRampToValueAtTime(420 * jitter, now + 0.11 + lvl * 0.08);
    slapBP.Q.value = 1.15;
    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(0.0001, now);
    slapGain.gain.linearRampToValueAtTime(0.11 * lvl + 0.03, now + 0.007);
    slapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13 + lvl * 0.14);
    slapSrc.connect(slapBP).connect(slapGain).connect(bus);
    slapSrc.start(now, offset, 0.35);

    // 3. Soft spray / foam fizz tail (filtered noise, scales gently with splash size)
    const tailDur = (0.22 + lvl * 0.38) * (this.slow ? 1.65 : 1);

    const tailSrc = ctx.createBufferSource();
    tailSrc.buffer = this.noiseBuffer;
    if(this.slow)tailSrc.playbackRate.value=.66;
    const tailBP = ctx.createBiquadFilter();
    tailBP.type = 'bandpass';
    tailBP.frequency.setValueAtTime((2400 - lvl * 700) * jitter, now + 0.02);
    tailBP.frequency.exponentialRampToValueAtTime(680, now + tailDur);
    tailBP.Q.value = 0.65;
    const tailGain = ctx.createGain();
    tailGain.gain.setValueAtTime(0.0001, now);
    tailGain.gain.linearRampToValueAtTime(0.055 * lvl + 0.012, now + 0.03);
    tailGain.gain.exponentialRampToValueAtTime(0.0001, now + tailDur);
    tailSrc.connect(tailBP).connect(tailGain).connect(bus);
    tailSrc.start(now, (offset + 0.4) % (this.noiseBuffer.duration - 0.7), tailDur + 0.05);

    // 4. Tiny secondary droplet blips for authentic bubbly water texture
    const drops = lvl > 0.5 ? 3 : 1;
    for (let i = 0; i < drops; i++) {
      const dt = 0.05 + i * 0.055 + Math.random() * 0.04;
      const dOsc = ctx.createOscillator();
      const dGain = ctx.createGain();
      const df = (420 + Math.random() * 520) * (1 - lvl * 0.2);
      dOsc.type = 'sine';
      dOsc.frequency.setValueAtTime(df, now + dt);
      dOsc.frequency.exponentialRampToValueAtTime(df * 1.65, now + dt + 0.035);
      dGain.gain.setValueAtTime(0.0001, now + dt);
      dGain.gain.linearRampToValueAtTime(0.022 * lvl + 0.006, now + dt + 0.005);
      dGain.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.045);
      dOsc.connect(dGain).connect(bus);
      dOsc.start(now + dt);
      dOsc.stop(now + dt + 0.055);
    }
  }

  playExplosion(packs = 1, pos) {
    if (!this.ctx || !this.noiseBuffer) return;
    const bus=this.spatial(pos);
    const now = this.ctx.currentTime;
    const scale = packs === 0 ? 0.22 : Math.min(1.6, 0.55 + packs * 0.11);

    this.rush(now,3400,290,.27,.59*scale,bus);
    this.note(now,196,39,.49,.53*scale,bus);
    if(packs){
      this.rush(now+.085,750,230,1.5,.76*scale,bus);
      this.rush(now+.28,1900,520,1.6,.36*scale,bus);
      for(let i=0;i<23;i++){
        const hz=160+Math.random()*440;
        this.note(now+.33+Math.random()*1.72,hz,hz*1.8,.126,.047,bus);
      }
    }
    // Sub-bass boom
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(packs === 0 ? 220 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + (packs === 0 ? 0.18 : 1.4));
    og.gain.setValueAtTime(0.55 * scale, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + (packs === 0 ? 0.2 : 1.6));
    osc.connect(og).connect(bus);
    osc.start(now);
    osc.stop(now + 1.65);

    // Slow-mo water roar
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(packs === 0 ? 1500 : 900, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + (packs === 0 ? 0.25 : 2.1));
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.45 * scale, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + (packs === 0 ? 0.28 : 2.2));
    src.connect(filter).connect(ng).connect(bus);
    src.start(now);
    src.stop(now + 2.3);
  }

  playSharkTaunt(pos) {
    if (!this.ctx) return;
    const bus=this.spatial(pos);
    const now = this.ctx.currentTime;
    [92, 98, 92, 98].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.22);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      gain.gain.setValueAtTime(0.22, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.19);
      osc.connect(filter).connect(gain).connect(bus);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.2);
    });
  }

  playSharkBite() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  playBoatShatter() {
    if (!this.ctx || !this.noiseBuffer) return;
    const bus=this.spatial({x:0,y:.5,z:0});
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 500 + i * 320;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.25, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.32);
      src.connect(filter).connect(gain).connect(bus);
      src.start(now + i * 0.06);
      src.stop(now + i * 0.06 + 0.35);
    }
  }

  playHullCreak(intensity = 0.6) {
    if (!this.ctx) return;
    const bus=this.spatial({x:0,y:.5,z:0});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(72 + intensity * 24, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.38);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    gain.gain.setValueAtTime(0.14 * Math.min(1.4, intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(filter).connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  updateEngine(speed, throttle, active) {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    const absSpd = Math.abs(speed || 0);
    const absThr = Math.abs(throttle || 0);
    if (active && (absThr !== 0 || absSpd > 0.35)) {
      const freq = 34 + absSpd * 6.2 + absThr * 7;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
      this.engineSub.frequency.setTargetAtTime(freq * 0.5, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(140 + absSpd * 28, now, 0.1);
      const gain = absThr !== 0 ? 0.032 + absThr * 0.016 : Math.min(0.025, absSpd * 0.004);
      this.engineGain.gain.setTargetAtTime(gain, now, 0.09);
    } else {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.14);
    }
  }

  playGearClunk(gear = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const isRev = gear < 0;
    const baseHz = isRev ? 135 : 190 + gear * 48;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isRev ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.42, now + 0.075);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.095);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isRev ? 620 : 1050 + gear * 160;
      bp.Q.value = 3.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.11, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
      src.connect(bp).connect(ng).connect(this.fx);
      src.start(now, Math.random() * 0.4);
      src.stop(now + 0.06);
    }
  }

  playChargeTick(step = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const hz = step >= 3 ? 980 : step === 2 ? 700 : 500;
    const endHz = step >= 3 ? 1240 : hz * 1.12;
    this.note(now, hz, endHz, step >= 3 ? 0.16 : 0.085, step >= 3 ? 0.12 : 0.075, this.fx, step >= 3 ? 'triangle' : 'sine');
  }

  playHeartbeat(intensity = 0.6) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.06, Math.min(0.28, 0.22 * intensity));
    this.note(now, 62, 42, 0.13, vol, this.fx, 'sine');
    this.note(now + 0.17, 58, 38, 0.16, vol * 0.78, this.fx, 'sine');
  }
}

export const sound = new SoundEngine();

