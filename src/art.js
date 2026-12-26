import * as THREE from 'three';

function psxTex(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Crisp chunky pixels up close, smooth mipmaps at angles/distance (no dizzy shimmering!)
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function addGrain(c, w, h, amt = 7) {
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amt * 2;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  c.putImageData(img, 0, 0);
}

// Low-res PS1/PS2 weathered, wet, moldy fishing-boat deck planks
export function planks() {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d');
  const tones = ['#7d654d', '#6f5943', '#8a7055', '#65513d', '#77634d'];
  for (let x = 0; x < S; x += 16) {
    c.fillStyle = tones[(Math.random() * tones.length) | 0];
    c.fillRect(x, 0, 16, S);
    for (let j = 0; j < 26; j++) {
      const u = x + Math.random() * 15, y = Math.random() * S;
      c.fillStyle = j % 3 ? 'rgba(22,16,10,0.28)' : 'rgba(130,118,96,0.16)';
      c.fillRect(u | 0, y | 0, 1, 8 + ((Math.random() * 24) | 0));
    }
    c.fillStyle = '#1b140e';
    c.fillRect(x, 0, 2, S);
    c.fillStyle = 'rgba(28,36,24,0.35)';
    c.fillRect(x + 2, 0, 2, S);
    for (let y = ((x / 16) % 3) * 28; y < S; y += 64) {
      c.fillStyle = '#1b140e';
      c.fillRect(x, y, 16, 1);
      c.fillStyle = '#2d1c12';
      c.fillRect(x + 3, y + 2, 2, 2);
      c.fillRect(x + 12, y + 2, 2, 2);
    }
  }
  for (let i = 0; i < 18; i++) {
    c.fillStyle = i % 2 ? 'rgba(32,42,26,0.26)' : 'rgba(26,18,12,0.25)';
    c.beginPath();
    c.arc(Math.random() * S, Math.random() * S, 6 + Math.random() * 14, 0, 7);
    c.fill();
  }
  addGrain(c, S, S, 7);
  return psxTex(canvas, 2, 3);
}

// Low-res gritty chipped paint / rusted metal / stained hull texture
export function grimeTex(baseHex, stainHex = '#4a2b18', repeatX = 1, repeatY = 1) {
  const S = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d');
  c.fillStyle = baseHex;
  c.fillRect(0, 0, S, S);
  for (let i = 0; i < 28; i++) {
    c.fillStyle = stainHex;
    c.globalAlpha = 0.14 + Math.random() * 0.34;
    c.fillRect((Math.random() * S) | 0, (Math.random() * S) | 0, 1 + ((Math.random() * 4) | 0), 6 + ((Math.random() * 24) | 0));
  }
  for (let i = 0; i < 16; i++) {
    c.fillStyle = i % 2 ? stainHex : '#1e2224';
    c.globalAlpha = 0.12 + Math.random() * 0.22;
    c.beginPath();
    c.arc(Math.random() * S, Math.random() * S, 3 + Math.random() * 9, 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
  addGrain(c, S, S, 8);
  return psxTex(canvas, repeatX, repeatY);
}

function skin(type) {
  const W = 128, H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  const blue = type === 'tuna', mola = type === 'sunfish', shark = type === 'shark';
  const puffer = type === 'puffer', oar = type === 'oarfish', angler = type === 'angler';
  const grad = c.createLinearGradient(0, 0, 0, H);
  if (angler) {
    grad.addColorStop(0, '#14181f');
    grad.addColorStop(0.5, '#2b323d');
    grad.addColorStop(0.8, '#464e59');
    grad.addColorStop(1, '#262b33');
  } else if (puffer) {
    grad.addColorStop(0, '#4d5c1e');
    grad.addColorStop(0.48, '#9aa33e');
    grad.addColorStop(0.68, '#dcd89e');
    grad.addColorStop(1, '#f0edd0');
  } else if (oar) {
    grad.addColorStop(0, '#2a4058');
    grad.addColorStop(0.35, '#8faac2');
    grad.addColorStop(0.7, '#cfdce6');
    grad.addColorStop(1, '#e6eef2');
  } else {
    grad.addColorStop(0, shark ? '#272f34' : mola ? '#42423d' : blue ? '#182836' : '#26373b');
    grad.addColorStop(0.45, blue ? '#354e61' : mola ? '#6b6c63' : shark ? '#4e585e' : '#63787d');
    grad.addColorStop(0.65, shark ? '#8d9491' : '#9aa39e');
    grad.addColorStop(1, '#c8c8bc');
  }
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);

  if (angler) {
    // Riveted iron armor plates & glowing abyssal scars
    c.strokeStyle = 'rgba(10,12,16,0.85)';
    c.lineWidth = 2;
    for (let x = 16; x < 104; x += 22) {
      c.beginPath();
      c.moveTo(x, 4);
      c.lineTo(x - 4, 58);
      c.stroke();
      c.fillStyle = '#7e8896';
      for (let y = 10; y < 56; y += 12) {
        c.fillRect(x + 2, y, 3, 3);
      }
    }
    // Jagged white fangs near mouth
    c.fillStyle = '#e8e4d5';
    for (let fx = 104; fx < 126; fx += 5) {
      c.beginPath();
      c.moveTo(fx, 38);
      c.lineTo(fx + 2.5, 47);
      c.lineTo(fx + 5, 38);
      c.fill();
    }
  } else if (puffer) {
    // Dark olive spots on upper back & tiny belly prickles
    for (let i = 0; i < 24; i++) {
      c.fillStyle = 'rgba(38,46,14,0.55)';
      c.beginPath();
      c.arc(10 + Math.random() * 92, 6 + Math.random() * 28, 2 + Math.random() * 3.2, 0, 7);
      c.fill();
    }
    c.fillStyle = 'rgba(120,112,72,0.55)';
    for (let x = 12; x < 105; x += 6) {
      for (let y = 42; y < 60; y += 6) {
        c.fillRect(x, y, 2, 2);
      }
    }
  } else if (oar) {
    // Iridescent silver scales & dark oblique tiger bars
    c.fillStyle = 'rgba(28,44,64,0.45)';
    for (let x = 8; x < 102; x += 10) {
      c.fillRect(x, 8 + (x % 3) * 4, 3, 16);
      c.fillRect(x + 4, 26, 2, 12);
    }
    c.fillStyle = '#d93848';
    c.fillRect(0, 0, 115, 4);
  } else if (!shark) {
    for (let x = 0; x < 92; x += 4) {
      for (let y = 6; y < 48; y += 5) {
        c.fillStyle = mola
          ? `rgba(45,42,34,${0.12 + Math.random() * 0.28})`
          : `rgba(215,222,216,${Math.random() * 0.22})`;
        c.fillRect(x + (y % 2) * 2, y, mola ? 3 : 2, mola ? 3 : 1);
      }
    }
    c.fillStyle = blue ? '#9c8b4e' : '#aebdb8';
    c.fillRect(0, 30, 90, blue ? 2 : 1);
    for (let i = 0; i < 9; i++) {
      c.fillStyle = 'rgba(18,28,36,0.38)';
      c.fillRect(10 + i * 9, 20, 2, blue ? 8 : 3);
    }
  } else {
    c.strokeStyle = 'rgba(190,185,175,0.45)';
    c.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const sx = 24 + Math.random() * 68, sy = 14 + Math.random() * 26;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx + 8, sy + (Math.random() - 0.5) * 6);
      c.stroke();
    }
  }

  c.lineWidth = 1.5;
  c.strokeStyle = 'rgba(20,24,26,0.75)';
  for (let i = 0; i < (shark ? 5 : 1); i++) {
    c.beginPath();
    c.arc(105 - i * 3, 30, 12, 2.5, 3.75);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(110, 38);
  c.quadraticCurveTo(119, 42, 128, 36);
  c.stroke();

  const eyeX = 107, eyeY = 24;
  if (shark) {
    c.fillStyle = '#090b0c';
    c.beginPath();
    c.arc(eyeX, eyeY, 3.5, 0, 7);
    c.fill();
  } else if (angler) {
    c.fillStyle = '#b8ff4d';
    c.beginPath();
    c.arc(eyeX, eyeY - 2, 4.6, 0, 7);
    c.fill();
    c.fillStyle = '#142406';
    c.fillRect(eyeX - 1, eyeY - 5, 2, 6);
  } else {
    c.fillStyle = '#252926';
    c.beginPath();
    c.arc(eyeX, eyeY, puffer ? 5.2 : 4.2, 0, 7);
    c.fill();
    c.fillStyle = puffer ? '#fff5c0' : '#b4b89e';
    c.beginPath();
    c.arc(eyeX, eyeY, puffer ? 4.0 : 3.2, 0, 7);
    c.fill();
    c.fillStyle = '#090c0e';
    c.beginPath();
    c.arc(eyeX, eyeY, 2.0, 0, 7);
    c.fill();
    c.fillStyle = '#d8e0dc';
    c.fillRect(eyeX + 1, eyeY - 1, 1, 1);
  }

  addGrain(c, W, H, 6);
  return psxTex(canvas);
}

const templates = new Map();

function getTemplate(type, finColor) {
  if (templates.has(type)) return templates.get(type);
  const mola = type === 'sunfish', shark = type === 'shark';
  const puffer = type === 'puffer', oar = type === 'oarfish', angler = type === 'angler';
  const [w, h, l] = mola ? [.195, .748, .618]
    : shark ? [.95, .91, 2.6]
    : puffer ? [.32, .31, .39]
    : oar ? [.085, .21, 1.16]
    : angler ? [.42, .45, .72]
    : [.144, .208, .528];

  // Build skinnable body geometry along Z in [-l, +l]
  const geo = new THREE.SphereGeometry(1, 18, 12);
  const { position, uv } = geo.attributes;
  const skinIndices = [];
  const skinWeights = [];
  const zHead = 0.55 * l;
  const zSpan = 1.45 * l;

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const taper = (mola || puffer) ? 1 : oar ? (1.06 + 0.14 * z - 0.12 * z * z) : angler ? (1 + 0.42 * z - 0.22 * z * z) : (1 + .31 * z - .18 * z * z);
    const pz = z * l;
    position.setXYZ(i, x * w * taper, y * h * taper, pz);
    uv.setXY(i, z * .5 + .5, y * .5 + .5);

    // Smooth linear blend weights across 4 spine bones (0:head -> 3:tail)
    const u = THREE.MathUtils.clamp((zHead - pz) / zSpan, 0, 1);
    const t = u * 3;
    const i0 = Math.min(2, Math.floor(t));
    const i1 = i0 + 1;
    const w1 = t - i0;
    const w0 = 1 - w1;
    skinIndices.push(i0, i1, 0, 0);
    skinWeights.push(w0, w1, 0, 0);
  }
  geo.computeVertexNormals();
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const bodyMat = new THREE.MeshStandardMaterial({
    map: skin(type),
    roughness: angler ? 0.42 : 0.58,
    metalness: angler ? 0.45 : oar ? 0.26 : 0.12,
  });
  const mutedFin = new THREE.Color(finColor).lerp(new THREE.Color(0x4a524f), oar ? 0.18 : 0.55);
  const finMat = new THREE.MeshStandardMaterial({ color: mutedFin, side: THREE.DoubleSide, roughness: .72 });

  const makeFinGeo = (vertices) => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geom.computeVertexNormals();
    return geom;
  };

  // Prebuild fin geometries relative to their parent bones (b1 at z=+0.05*l, b3 at z=-0.90*l)
  const b1z = 0.05 * l;
  const b3z = -0.90 * l;
  const midFins = [];
  const tailFins = [];
  for (const s of [-1, 1]) {
    if (!mola) {
      const reach = shark ? 1.28 : .37;
      // Tail fin attached to b3
      tailFins.push(makeFinGeo([
        0, 0, l * .21 - (b3z + l * .82), 0, s * h * .38, -(b3z + l * .82), 0, s * h * 1.47, -reach - (b3z + l * .82),
        0, 0, l * .21 - (b3z + l * .82), 0, 0, -reach * .55 - (b3z + l * .82), 0, s * h * 1.47, -reach - (b3z + l * .82),
      ]));
    }
    if (mola || s === 1) {
      midFins.push(makeFinGeo([
        0, s * h * .62, l * .28 - b1z,
        0, s * h * .74, -l * .55 - b1z,
        0, s * h * (mola ? 1.9 : 2), -l * .48 - b1z,
      ]));
    }
    midFins.push(makeFinGeo([
      w * .84 * s, 0, l * .38 - b1z,
      w * .84 * s, -h * .39, l * .08 - b1z,
      w * 2.2 * s, -h * .67, -l * .39 - b1z,
    ]));
  }

  const tpl = { geo, bodyMat, finMat, midFins, tailFins, l, w, h, mola, shark, puffer, oar, angler };
  templates.set(type, tpl);
  return tpl;
}

export function swimmer(type, scale, finColor) {
  const tpl = getTemplate(type, finColor);
  const { l, w, h, mola, puffer, oar, angler } = tpl;
  const g = new THREE.Group();

  // 4-bone spine chain: Head -> Upper Body -> Lower Body -> Tail
  const b0 = new THREE.Bone(); b0.position.set(0, 0, 0.55 * l);
  const b1 = new THREE.Bone(); b1.position.set(0, 0, -0.50 * l);
  const b2 = new THREE.Bone(); b2.position.set(0, 0, -0.50 * l);
  const b3 = new THREE.Bone(); b3.position.set(0, 0, -0.45 * l);
  b0.add(b1); b1.add(b2); b2.add(b3);

  const skinned = new THREE.SkinnedMesh(tpl.geo, tpl.bodyMat);
  skinned.frustumCulled = false;
  skinned.add(b0);
  const skeleton = new THREE.Skeleton([b0, b1, b2, b3]);
  skinned.updateMatrixWorld(true);
  skinned.bind(skeleton);
  g.add(skinned);

  // Attach fins directly to spine bones so they flex naturally with the skeleton
  for (const fg of tpl.midFins) b1.add(new THREE.Mesh(fg, tpl.finMat));
  const tailGroup = new THREE.Group();
  tailGroup.name = 'tail';
  for (const fg of tpl.tailFins) tailGroup.add(new THREE.Mesh(fg, tpl.finMat));
  b3.add(tailGroup);

  if (puffer) {
    // Spiky puffer cones sticking out around the body!
    const spikeGeo = new THREE.ConeGeometry(0.036, 0.11, 5);
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0xe8dfa8, roughness: 0.6 });
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const sp = new THREE.Mesh(spikeGeo, spikeMat);
      sp.position.set(Math.cos(ang) * w * 0.96, Math.sin(ang) * h * 0.96, -0.04);
      sp.rotation.z = ang - Math.PI / 2;
      b1.add(sp);
    }
  } else if (oar) {
    // Iconic crimson crown crest plumes above the oarfish head
    const crestMat = new THREE.MeshStandardMaterial({ color: 0xff2947, emissive: 0x3b0510, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.48 - i * 0.08, 5), crestMat);
      ray.position.set(0, h * 1.15, 0.28 - i * 0.12);
      ray.rotation.x = -0.35 - i * 0.18;
      b0.add(ray);
    }
  } else if (angler) {
    // Armored dorsal spikes + glowing bioluminescent esca lantern dangling ahead of its jaws!
    const rodMat = new THREE.MeshStandardMaterial({ color: 0x39444f, metalness: 0.5, roughness: 0.5 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.026, 0.62, 6), rodMat);
    rod.position.set(0, h * 0.85, 0.26);
    rod.rotation.x = Math.PI * 0.34;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x7effd4 })
    );
    bulb.name = 'lureBulb';
    bulb.position.set(0, h * 0.62, 0.56);
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x38ffc2, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    bulb.add(halo);
    b0.add(rod, bulb);
  }

  g.userData.bones = [b0, b1, b2, b3];
  g.userData.isMola = mola;
  g.userData.baseScale = 3 * scale;
  g.scale.setScalar(3 * scale);
  return g;
}

// Drive natural S-wave swimming, wild blasted mid-air ragdoll curving, or limp floating dead curve
export function poseSwimmer(mesh, mode, t, phase, dt = 0.016, bend = null) {
  const bones = mesh?.userData?.bones;
  if (!bones) return;
  const [b0, b1, b2, b3] = bones;
  const mola = mesh.userData.isMola;

  if (mode === 'swim') {
    const k = mola ? 0.42 : 1.0;
    b0.rotation.set(0, Math.sin(t + phase) * 0.09 * k, 0);
    b1.rotation.set(0, Math.sin(t + phase - 0.85) * 0.24 * k, 0);
    b2.rotation.set(0, Math.sin(t + phase - 1.75) * 0.38 * k, 0);
    b3.rotation.set(0, Math.sin(t + phase - 2.65) * 0.55 * k, 0);
  } else if (mode === 'blast' && bend) {
    // Exaggerated flopping C/S-curve while blasted through the air!
    const w = t * bend.speed + phase;
    const k = mola ? 0.55 : 1.0;
    const lerpK = Math.min(1, dt * 14);
    b0.rotation.y = THREE.MathUtils.lerp(b0.rotation.y, Math.sin(w) * 0.25 * k, lerpK);
    b1.rotation.y = THREE.MathUtils.lerp(b1.rotation.y, (Math.sin(w - 0.7) * bend.y * 0.75 + bend.dir * 0.36) * k, lerpK);
    b2.rotation.y = THREE.MathUtils.lerp(b2.rotation.y, (Math.sin(w - 1.4) * bend.y * 1.05 + bend.dir * 0.52) * k, lerpK);
    b3.rotation.y = THREE.MathUtils.lerp(b3.rotation.y, (Math.sin(w - 2.1) * bend.y * 1.25 + bend.dir * 0.62) * k, lerpK);

    b1.rotation.x = THREE.MathUtils.lerp(b1.rotation.x, Math.cos(w * 0.8) * bend.x * 0.55 * k, lerpK);
    b2.rotation.x = THREE.MathUtils.lerp(b2.rotation.x, Math.cos(w * 0.8 - 0.7) * bend.x * 0.85 * k, lerpK);
    b3.rotation.x = THREE.MathUtils.lerp(b3.rotation.x, Math.cos(w * 0.8 - 1.4) * bend.x * 0.95 * k, lerpK);
  } else if (mode === 'float' && bend) {
    // Relaxed dead-fish posture: tail ALWAYS droops DOWN into the water!
    // In Three.js XYZ order with yaw (Y) and side roll φ (Z ≈ ±π/2):
    // worldY of a tail bent by bone rotation.y = θ is -sin(θ) * sin(φ),
    // so matching sign(θ) to sign(sin(φ)) always bends the tail downward.
    const k = mola ? 0.5 : 1.0;
    const droopSign = bend.floatSign ?? (Math.sin(mesh.rotation.z) >= 0 ? 1 : -1);
    const sway = Math.sin(t * 1.6 + phase) * 0.05 * k;
    const lerpK = Math.min(1, dt * 4.5);
    b0.rotation.y = THREE.MathUtils.lerp(b0.rotation.y, 0.06 * droopSign * k, lerpK);
    b1.rotation.y = THREE.MathUtils.lerp(b1.rotation.y, (0.24 * droopSign + sway) * k, lerpK);
    b2.rotation.y = THREE.MathUtils.lerp(b2.rotation.y, (0.38 * droopSign + sway * 1.3) * k, lerpK);
    b3.rotation.y = THREE.MathUtils.lerp(b3.rotation.y, (0.48 * droopSign + sway * 1.6) * k, lerpK);
    b0.rotation.x = THREE.MathUtils.lerp(b0.rotation.x, 0, lerpK);
    b1.rotation.x = THREE.MathUtils.lerp(b1.rotation.x, sway * 0.6, lerpK);
    b2.rotation.x = THREE.MathUtils.lerp(b2.rotation.x, sway * 0.9, lerpK);
    b3.rotation.x = THREE.MathUtils.lerp(b3.rotation.x, sway * 1.1, lerpK);
  }
}

// Measure blast distance in the animal's local frame, including the tail and fins.
export function touches(mesh, point, radius, type) {
  const p = point.clone().sub(mesh.position).applyQuaternion(mesh.quaternion.clone().invert());
  const s = mesh.scale.x;
  const [w, h, back, front] = type === 'sunfish' ? [.195, .76, .62, .62]
    : type === 'shark' ? [.95, .92, 3.4, 2.6]
    : type === 'puffer' ? [.34, .34, .46, .42]
    : type === 'oarfish' ? [.11, .24, 1.48, 1.18]
    : type === 'angler' ? [.46, .48, .92, .78]
    : [.144, .208, .805, .528];
  const dz = Math.max(0, p.z - front * s, -back * s - p.z);
  const dy = Math.max(0, Math.abs(p.y) - h * s);
  const dx = Math.max(0, Math.abs(p.x) - w * s);
  if (dx * dx + dy * dy + dz * dz <= radius * radius) return true;
  if (type === 'sunfish') {
    p.z += .2 * s;
    p.y -= THREE.MathUtils.clamp(p.y, -1.42 * s, 1.42 * s);
    return p.length() <= radius + .09 * s;
  }
  return false;
}
