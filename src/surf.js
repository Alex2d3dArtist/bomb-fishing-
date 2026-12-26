import * as THREE from 'three';

// Keep the CPU wave geometry for boat impulses. Shade smaller ripples per pixel.
export function oceanMaterial() {
  return new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide,
    uniforms:{
      time:{value:0},
      boatPos:{value:new THREE.Vector2(0,0)},
      boatYaw:{value:0},
      boatAlive:{value:1},
    },
    vertexShader:`
      varying vec3 p, surfaceNormal;
      void main(){
        p=position;surfaceNormal=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 p, surfaceNormal;
      uniform float time;
      uniform vec2 boatPos;
      uniform float boatYaw;
      uniform float boatAlive;
      float hash(vec2 v){
        vec3 q=fract(v.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 v){
        vec2 i=floor(v), f=fract(v);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 v=normalize(cameraPosition-p);
        float d=length(cameraPosition-p);
        vec2 uv=p.xz*vec2(.85,1.65);
        float a=noise(uv+vec2(time*.41,0.));
        float b=noise(uv*2.7-a+vec2(0.,time*.62));
        float c=noise(uv*6.+b-time*.8);
        vec3 n=normalize(surfaceNormal);
        if(n.y<0.) n=-n;
        n=normalize(n+vec3(a-.5,0.,b-.5)*.32+vec3(c-.5,0.,a-.5)*.14);
        float edge=pow(1.-clamp(abs(v.y),0.,1.),3.);
        float sheen=pow(1.-clamp(abs(dot(n,v)),0.,1.),4.);
        float glint=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.42,.52,-.73)))),90.);
        float foam=smoothstep(.39,1.8,p.y+.65*b+.21*c-.52)*(.46+.54*b)
                  +smoothstep(.81,.96,.55*a+.32*b+.13*c);
        // Fake SDF boat-hull contact foam & pulsing outward ripple following moving/rotating boat!
        vec2 rel=p.xz-boatPos;
        float cs=cos(boatYaw), sn=sin(boatYaw);
        vec2 localXZ=vec2(rel.x*cs-rel.y*sn, rel.x*sn+rel.y*cs);
        vec2 bp=vec2(abs(localXZ.x),abs(localXZ.y+0.35));
        vec2 bq=bp-vec2(2.6,4.95);
        float hullDist=length(max(bq,0.))+min(max(bq.x,bq.y),0.);
        float hullEdge=1.-smoothstep(-0.12,0.48+b*0.24,hullDist);
        float hullWave=sin(hullDist*5.2-time*2.6+a*2.2)*0.5+0.5;
        float hullRip=smoothstep(0.62,0.92,hullWave)*(1.-smoothstep(0.0,2.2,hullDist))*smoothstep(-0.15,0.1,hullDist);
        float boatFoam=clamp(hullEdge*(0.5+0.45*c)+hullRip*0.45,0.,1.)*boatAlive;
        vec3 col=mix(vec3(.04,.46,.52),vec3(.02,.18,.34),edge);
        col+=vec3(.34,.48,.52)*sheen+vec3(.72,.76,.74)*foam+vec3(.93,.97,1.)*boatFoam*.85+vec3(1.,.95,.78)*glint*2.3;
        col=mix(col,vec3(.54,.84,.96),smoothstep(45.,150.,d));
        gl_FragColor=vec4(col,min(1.,.20+.72*edge+.20*sheen+foam+boatFoam*.65+glint+smoothstep(28.,75.,d)));
      }`
  });
}

// One draw call for all the jets, spray, incandescent fragments and bubbles.
export function burst(scene, origin, packs, entry=false) {
  const scale=entry ? 0.19:packs?1+packs*.105:.32;
  const count=entry?105:packs?1430+packs*100:160;
  const data=[], colors=[], motion=[], sizes=[];
  const rand=Math.random;
  for(let i=0;i<count;i++){
    const jet=i%23, angle=jet*2.4+rand()*.15;
    const t=rand(), spray=i<count*.34, hot=!entry&&i>count*.82;
    const bubble=!entry&&!hot&&i>count*.68;
    const radial=spray?2+rand()*15:hot?rand()*14:bubble?rand()*6:(2+jet%6)*t;
    const lift=spray?4+rand()*19:hot?rand()*24-9:bubble?rand()*12:(18+6*Math.sin(jet*8))*t;
    const jitter=spray ? 0.12:.37;
    data.push((rand()-.5)*jitter,hot||bubble?origin.y:rand()*.28,(rand()-.5)*jitter);
    motion.push(Math.cos(angle)*radial,lift,Math.sin(angle)*radial);
    sizes.push(spray ? 0.035+rand()*.11:hot ? 0.065+rand()*.24:bubble ? 0.05+rand()*.19:.31+rand()*.72,
      hot?1:bubble?2:spray?3:0,rand());
    colors.push(...(hot?[1,.42+rand()*.54,.09]:[.42+t*.57,.85+t*.15,1]));
  }
  const geo=new THREE.BufferGeometry();
  for(const [key,list] of Object.entries({position:data,tint:colors,motion,params:sizes}))
    geo.setAttribute(key,new THREE.Float32BufferAttribute(list,3));
  const mat=new THREE.ShaderMaterial({
    uniforms:{age:{value:0},size:{value:scale},pixels:{value:window.innerHeight*window.devicePixelRatio}},
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 motion,params,tint;
      uniform float size,age,pixels;
      varying vec3 col;
      varying float alpha,kind;
      void main(){
        kind=params.y;
        float t=age/sqrt(size);
        bool fire=kind==1., air=kind==2.;
        float travel=air||fire?(1.-exp(-t*4.))*.32:t;
        vec3 p=position+motion*travel*size;
        if(air) p.y+=age*3.;
        else if(!fire) p.y-=11.*age*age;
        float life=fire ? 0.16+params.z*.29:air?1.5:kind==3.?2.2:1.25;
        alpha=1.-smoothstep(life*.32,life,t);
        if(!fire&&!air) alpha*=smoothstep(-.35,.1,p.y);
        if(air) alpha*=1.-smoothstep(-.2,.3,p.y);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(pixels*params.x*size*(.72+min(t,1.))/max(.2,-mv.z),1.,145.);
        col=tint;
      }`,
    fragmentShader:`
      varying vec3 col;
      varying float alpha,kind;
      void main(){
        float r=length(2.*gl_PointCoord-1.);
        if(r>1.||alpha<.01)discard;
        float a=1.-smoothstep(.5,1.,r);
        if(kind==0.) a=.72*(1.-smoothstep(.1,1.,r));
        if(kind==2.) a*=.21+.79*smoothstep(.45,.74,r);
        gl_FragColor=vec4(col+max(0.,.52-r)*.45,a*alpha);
      }`
  });
  const cloud=new THREE.Points(geo,mat);
  cloud.position.set(origin.x,0,origin.z);
  cloud.frustumCulled=false;
  cloud.renderOrder=4;
  scene.add(cloud);
  const shell=new THREE.Mesh(new THREE.SphereGeometry(1,48,28),
    new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      uniforms:{progress:{value:0}},
      vertexShader:`varying float rim;
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          rim=1.-abs(dot(normalMatrix*normal,normalize(mv.xyz)));
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`varying float rim; uniform float progress;
        void main(){
          vec3 color=mix(vec3(1.,.53,.12),vec3(.34,.91,1.),smoothstep(.1,.48,progress));
          gl_FragColor=vec4(color,(pow(rim,2.)+.75*exp(-progress*9.))*(1.-progress));
        }`
    }));
  shell.position.copy(origin);
  shell.renderOrder=5;
  if(!entry)scene.add(shell);
  const rays=!entry && packs ? aftershock(origin,packs,scale) : null;
  if(rays)scene.add(rays);
  return {
    tick(dt){
      const age=mat.uniforms.age.value+=dt;
      if(rays)rays.material.uniforms.clock.value=age;
      const k=Math.min(1,age/.69);
      shell.material.uniforms.progress.value=k;
      shell.scale.setScalar((.08+7*k)*scale);
      shell.visible=k<1;
      return age<2.75*Math.sqrt(scale);
    },
    dispose(){
      for(const obj of [cloud,shell,rays].filter(Boolean)){
        scene.remove(obj);
        obj.geometry.dispose();
        obj.material.dispose();
      }
    }
  };
}

// One instanced batch for ballistic streaks, secondary jets and the foam skirt.
// Stretch particles along their projected velocities so they turn on descent.
function aftershock(origin, packs, scale){
  const geometry=new THREE.InstancedBufferGeometry();
  const quad=new THREE.PlaneGeometry(2,2);
  geometry.index=quad.index;
  geometry.attributes.position=quad.attributes.position;
  const speeds=[], seeds=[];
  const n=1800+packs*210;
  for(let i=0;i<n;i++){
    const r=Math.random(), k=Math.random(), lane=i%29;
    const type=i<n*.18?0:i<n*.58?1:i<n*.85?2:3;
    const angle=type===1?lane*2.4+k*.065:Math.random()*Math.PI*2;
    const speed=[9+19*k,(4+lane%9)*(.4+.6*r),9+k*15,4+8*k][type];
    const lift=[5+24*r,(16+11*Math.cos(lane*4))*(.38+.62*r),1.5+r*5,6+8*r][type];
    const delay=[.01+k*.11,.07+.22*(lane%4)/3+k*.055,k*.19,.26+k*.37][type];
    speeds.push(speed*Math.cos(angle),lift,speed*Math.sin(angle));
    seeds.push(type,r,delay,Math.random());
  }
  geometry.setAttribute('flight',new THREE.InstancedBufferAttribute(new Float32Array(speeds),3));
  geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(seeds),4));
  geometry.instanceCount=n;
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},power:{value:scale},depth:{value:origin.y}},
    vertexShader:`
      uniform float clock,power,depth;
      attribute vec3 flight;
      attribute vec4 seed;
      varying vec2 q;
      varying float kind,fade,shine;
      void main(){
        q=position.xy;
        kind=seed.x;
        float t=clock/sqrt(power)-seed.z;
        shine=seed.w;
        float drag=kind==0.?2.6:kind==1. ? 0.52:kind==2.?1.15:1.7;
        float decay=exp(-drag*max(0.,t));
        float g=kind==3.?3.2:kind==2.?7.:10.;
        vec3 center=flight*(1.-decay)/drag;
        center.y-=g*t*t;
        center*=power;
        if(kind==0.&&seed.w<.46)center.y+=depth;
        if(kind==2.)center.y+=.12;
        float life=kind==0. ? 0.35+.46*seed.y:kind==3.?1.62:2.35;
        fade=smoothstep(0.,.034,t)*(1.-smoothstep(life*.47,life,t));
        if(kind!=0.)fade*=smoothstep(-.18,.12,center.y);
        vec4 eye=modelViewMatrix*vec4(center,1.);
        fade*=smoothstep(.75,3.2,-eye.z);
        if(fade<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 speed=mat3(modelViewMatrix)*(flight*decay-vec3(0.,2.*g*t,0.));
        vec2 dir=normalize(speed.xy+vec2(.0001));
        float width=(.014+.038*seed.w)*power;
        float len=width*(1.+min(length(speed.xy),30.)*(kind==0. ? 0.55:.23));
        if(kind==3.){
          len=width=(.15+.53*t)*power*(.35+seed.w);
          fade*=.17;
        }
        eye.xy+=dir*len*q.y+vec2(dir.y,-dir.x)*width*q.x;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 q;
      varying float kind,fade,shine;
      void main(){
        float d=dot(q,q);
        if(d>1.)discard;
        vec3 c=mix(vec3(.30,.87,1.),vec3(1.),shine);
        if(kind==0.) c=mix(vec3(1.,.26,.018),vec3(1.,.97,.57),shine);
        float a=kind==3.?pow(1.-d,2.):1.-smoothstep(.07,1.,d);
        gl_FragColor=vec4(c+.26*a,fade*a);
      }`
  });
  const rays=new THREE.Mesh(geometry,material);
  rays.position.set(origin.x,0,origin.z);
  rays.frustumCulled=false;
  rays.renderOrder=6;
  return rays;
}

