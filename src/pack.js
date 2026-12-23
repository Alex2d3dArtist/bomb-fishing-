import * as THREE from 'three';

// Shared wrap, folded ends, canvas binding and twisted wick.
function paper(w,h,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d');
  paint(c,w,h);
  const img=c.getImageData(0,0,w,h);
  for(let i=0;i<img.data.length;i+=4){
    const grain=(Math.random()-.5)*24;
    for(let j=0;j<3;j++)img.data[i+j]+=grain;
  }
  c.putImageData(img,0,0);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;
  return new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:.0012,roughness:.69});
}

const wrap=paper(768,768,(c,w,h)=>{
  c.fillStyle='#ea3925';c.fillRect(0,0,w,h);
  for(let i=0;i<1500;i++){
    c.fillStyle=i%2?'#5c0b1224':'#ffe79422';
    c.fillRect(Math.random()*w,Math.random()*h,Math.random()*4,Math.random()*145);
  }
  for(const y of [22,711]){
    c.fillStyle='#531d19';c.fillRect(0,y,w,35);
    c.fillStyle='#ffbf45';c.fillRect(0,y+5,w,25);
    c.fillStyle='#32232a';
    for(let x=-20;x<w;x+=48){
      c.beginPath();c.moveTo(x,y+5);c.lineTo(x+24,y+5);
      c.lineTo(x+7,y+30);c.lineTo(x-17,y+30);c.fill();
    }
  }
  c.textAlign='center';
  for(let x=64;x<w;x+=256){
    c.fillStyle='#6b1214';c.fillRect(x-102,284,204,200);
    c.fillStyle='#ffdf93';c.fillRect(x-96,290,192,188);
    c.fillStyle='#321d21';c.font='1000 84px Arial Black, sans-serif';
    c.fillText('TNT',x,401,180);
    c.font='bold 22px Arial';c.fillText('★  BLAST  ★',x,443);
    c.fillRect(x-79,308,158,6);
    c.fillStyle='#ffe7b2';c.font='bold 21px monospace';
    c.fillText('BF • 07',x,130);
  }
  for(let i=0;i<340;i++){
    c.fillStyle='#ffddb36b';c.fillRect(Math.random()*w,Math.random()*h,Math.random()*8,Math.random()*4);
  }
});
const cap=paper(256,256,c=>{
  c.translate(128,128);
  for(let i=0;i<28;i++){
    c.rotate(Math.PI/14);
    c.fillStyle=i%2?'#bc2d1e':'#ed5131';
    c.beginPath();c.moveTo(0,0);c.lineTo(160,-20);c.lineTo(160,20);c.fill();
  }
  c.fillStyle='#8a231e';c.beginPath();c.arc(0,0,53,0,7);c.fill();
});
export const strap=paper(1024,96,(c,w,h)=>{
  c.fillStyle='#282938';c.fillRect(0,0,w,h);
  for(let i=0;i<h;i+=5){
    c.fillStyle='#4c4650';c.fillRect(0,i,w,1);
  }
  c.fillStyle='#dec18a';
  for(let i=0;i<w;i+=24)for(const y of [9,80])c.fillRect(i,y,14,4);
});
export const twine=paper(768,128,(c,w,h)=>{
  c.fillStyle='#603725';c.fillRect(0,0,w,h);
  for(let i=-64;i<w;i+=32){
    const grad=c.createLinearGradient(i,0,i+26,-13);
    grad.addColorStop(0,'#95522f');grad.addColorStop(.55,'#ffe1a0');grad.addColorStop(1,'#ac6a38');
    c.fillStyle=grad;c.beginPath();c.moveTo(i,0);c.lineTo(i+28,0);
    c.lineTo(i+92,h);c.lineTo(i+64,h);c.fill();
  }
});
const brass=new THREE.MeshStandardMaterial({color:0xffad37,metalness:.32,roughness:.37});
const stickGeo=new THREE.CylinderGeometry(1,1,1,24);
const materials=[wrap,cap,cap];
export function stickMesh(radius,height){
  const stick=new THREE.Mesh(stickGeo,materials);
  stick.scale.set(radius,height,radius);
  stick.rotation.y=-Math.PI/6;
  return stick;
}

export function bind(group,radius,height,count){
  const bandGeo=new THREE.CylinderGeometry(radius+.006,radius+.006,.042,40,1,true);
  for(const y of [.24,.76]){
    const belt=new THREE.Mesh(bandGeo,strap);
    belt.position.y=height*y;
    const buckle=new THREE.Mesh(new THREE.BoxGeometry(.047,.048,.012),brass);
    buckle.position.z=radius+.008;
    const slot=new THREE.Mesh(new THREE.BoxGeometry(.027,.024,.014),strap);
    slot.position.z=radius+.01;
    belt.add(buckle,slot);
    belt.rotation.y=.3;
    group.add(belt);
  }
  if(count>1){
    const center=stickMesh(count>3 ? .043 : .02,height);
    center.position.y=height/2;
    group.add(center);
  }
  const socket=new THREE.Mesh(new THREE.CylinderGeometry(.023,.032,.027,16),brass);
  socket.position.y=height+.008;
  group.add(socket);
}

