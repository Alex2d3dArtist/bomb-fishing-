import * as THREE from 'three';

// Sample only the completed 3D frame. The DOM instruments stay readable.
export function createLens(renderer) {
  const pass = new THREE.Scene();
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const origin = new THREE.Vector3();
  const viewport = new THREE.Vector2();
  const uniforms = {
    frame: { value: null },
    aspect: { value: 1 },
    center: { value: new THREE.Vector2() },
    age: { value: 10 },
    wet: { value: 0 },
    seed: { value: 0 },
    visibleWave: { value: 1 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D frame;
      uniform float aspect, age, wet, seed, visibleWave;
      uniform vec2 center;
      float hash(vec2 p){
        return fract(sin(dot(p,vec2(51.3,97.1))+seed)*4375.3);
      }
      void main(){
        vec2 ratio=vec2(aspect,1.);
        vec2 p=(vUv-center)*ratio;
        float r=length(p);
        float t=clamp((age-.07)/.74,0.,1.);
        float dist=(r-1.4*t)/(.035+.075*t);
        float ring=exp(-dist*dist)*(1.-t)*visibleWave;
        vec2 offset=p/max(.001,r)*dist*ring*.078;
        float light=.16*ring;
        float coat=0.;
        for(int layer=0;layer<2;layer++){
          float grid=layer==0?4.3:9.;
          vec2 cell=vUv*ratio*grid;
          // Each column has its own downward speed. Shift the grid so
          // moving drops can cross cell boundaries without popping.
          float speed=hash(vec2(floor(cell.x),grid));
          float a=max(0.,age-.24);
          cell.y+=(.08+.83*speed)*a*a*.30;
          vec2 id=floor(cell)+grid;
          float k=hash(id);
          if(k<.48)continue;
          vec2 local=fract(cell)-.25-.5*vec2(hash(id+5.),hash(id+2.));
          local.x+=.021*sin(id.y*12.+a*4.);
          float size=.048+.095*hash(id+4.);
          vec2 q=local/size;
          q.y/=1.+.36*speed*a;
          q.x*=1.+.17*q.y;
          float d=length(q);
          float fade=smoothstep(0.,.19,a-(1.-k)*.72)*(1.-smoothstep(1.25+k,3.8,a));
          float mask=(1.-smoothstep(.91,1.,d))*fade*wet;
          mask*=smoothstep(.075,.28,length((vUv-.5)*ratio));
          offset-=q*mask*size/grid*1.12;
          coat+=mask*.28*smoothstep(.58,.98,d);
          light+=mask*(.64*exp(-42.*dot(q-vec2(-.32,.54),q-vec2(-.32,.54)))
                 +.32*smoothstep(.6,.93,d)*max(0.,-q.y));
        }
        vec3 rgb=texture2D(frame,clamp(vUv+offset/ratio,.001,.999)).rgb;
        gl_FragColor=vec4(rgb*(1.-coat)+light*vec3(.86,.96,1.),1.);
      }`
  });
  pass.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material));
  return {
    impact(pos, wetness){
      origin.copy(pos);
      uniforms.wet.value=wetness;
      uniforms.age.value=0;
      uniforms.seed.value=Math.random()*100;
    },
    clear(){ uniforms.age.value=10; },
    render(scene,camera,dt){
      renderer.render(scene,camera);
      const age=uniforms.age.value+=dt;
      if(age>4.1 || (!uniforms.wet.value && age>.82))return;
      renderer.getDrawingBufferSize(viewport);
      const frame=uniforms.frame;
      if(frame.value?.image.width!==viewport.x || frame.value.image.height!==viewport.y){
        frame.value?.dispose();
        frame.value=new THREE.FramebufferTexture(viewport.x,viewport.y);
        frame.value.magFilter=THREE.LinearFilter;
      }
      const clip=origin.clone().project(camera);
      uniforms.visibleWave.value=clip.z<1 && clip.z>-1 ? 1 : 0;
      uniforms.center.value.set(.5+.5*clip.x,.5+.5*clip.y);
      uniforms.aspect.value=viewport.x/viewport.y;
      renderer.copyFramebufferToTexture(frame.value);
      renderer.render(pass,ortho);
    }
  };
}
