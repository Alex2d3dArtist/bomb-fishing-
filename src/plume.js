import * as THREE from 'three';

// Clusters of water strands share a launch direction and break apart at the crest.
// The second spray starts at each strand's computed return to sea level.
export function plume(scene, origin, packs, onReturn) {
  const scale = Math.sqrt(1 + packs * .10);
  const positions = [], arcs = [], details = [];
  const events = [];
  const random = Math.random;
  for(let jet=0; jet<24; jet++){
    const angle = 2.4 * jet;
    const outer = jet%3===0;
    const height = (outer ? 3+random()*3 : 8+random()*8) * scale;
    const duration = Math.sqrt(height/5.8);
    const range = (outer ? 5+random()*4 : 2.4+random()*6.8) * scale;
    const delay = .03 + random()*.14;
    if(jet%4===0){
      events.push({
        time: delay + duration,
        pos: new THREE.Vector3(origin.x+Math.cos(angle)*range,0,origin.z+Math.sin(angle)*range)
      });
    }
    for(let i=0; i<108; i++){
      const u = random();
      const a = angle+(random()-.5)*.34;
      const flight = duration*(.65+.35*u);
      const distance = range*(.78+random()*.4);
      positions.push(Math.cos(a)*distance, height*(.45+.55*u), Math.sin(a)*distance);
      arcs.push(delay+random()*.18,flight,random());
      details.push(random(),random(),random());
    }
  }
  const geometry = new THREE.BufferGeometry();
  for(const [key, values] of Object.entries({position:positions,arc:arcs,grain:details})){
    geometry.setAttribute(key,new THREE.Float32BufferAttribute(values,3));
  }
  const material = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{elapsed:{value:0}, pixels:{value:0}},
    vertexShader:`
      uniform float elapsed,pixels;
      attribute vec3 arc,grain;
      varying float opacity, mist;
      varying vec3 tint;
      void main(){
        float t=(elapsed-arc.x)/arc.y;
        float air=clamp(t,0.,1.);
        vec3 p=position*vec3(air,4.*air*(1.-air),air);
        p.xz+=sin(grain.xy*19.+air*7.)*(.1+.44*air);
        mist=step(.42,grain.z);
        float width=mix(.045+.14*arc.z,.38+.76*arc.z,mist);
        opacity=smoothstep(0.,.1,t)*mix(1.,.36,mist);
        if(t>1.){
          float bounce=(elapsed-arc.x-arc.y)/(.35+.49*grain.x);
          p.xz+=normalize(position.xz)*bounce*(.4+2.9*grain.y);
          p.y=4.*bounce*(1.-bounce)*(.28+2.24*arc.z);
          width*=.80;
          opacity*=1.-smoothstep(.2,1.,bounce);
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        opacity*=smoothstep(.6,3.,-eye.z);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(width*pixels/max(.1,-eye.z),1.,104.);
        if(opacity<.001)gl_Position=vec4(2.,2.,2.,1.);
        tint=mix(vec3(.18,.73,.9),vec3(.97,1.,1.),clamp(.052*p.y+grain.z*.39,0.,1.));
      }`,
    fragmentShader:`
      varying float opacity,mist;
      varying vec3 tint;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=dot(q,q);
        if(d>1.)discard;
        float edge=mix(1.-smoothstep(.45,1.,d),pow(1.-d,2.),mist);
        gl_FragColor=vec4(tint,edge*opacity);
      }`
  });
  const jets = new THREE.Points(geometry,material);
  jets.position.set(origin.x,0,origin.z);
  jets.frustumCulled=false;
  jets.renderOrder=3;
  scene.add(jets);
  return {
    tick(dt){
      const t=material.uniforms.elapsed.value+=dt;
      material.uniforms.pixels.value=innerHeight*Math.min(devicePixelRatio,1.5);
      for(let i=events.length-1;i>=0;i--){
        if(t>=events[i].time)onReturn(events.splice(i,1)[0].pos);
      }
      return t<3.4;
    },
    dispose(){
      scene.remove(jets);
      geometry.dispose();
      material.dispose();
    }
  };
}
