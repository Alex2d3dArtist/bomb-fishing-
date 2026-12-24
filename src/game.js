import { createLens } from './lens.js';
import { plume } from './plume.js';
import {stickMesh,strap,twine,bind} from './pack.js';
import {oceanMaterial,burst} from './surf.js';
import {planks,grimeTex,swimmer,poseSwimmer,touches} from './art.js';
import * as THREE from 'three';
import { sound } from './audio.js';
import { stages, shopItems, loadProgress, saveProgress, isStageUnlocked, settleStage } from './campaign.js';

// ============================================================
// Constants & Tuning
// ============================================================
const BOAT_HALF_W = 2.6;
const BOAT_HALF_L = 4.6;
const DECK_Y = 0.65;
const SEA_Y = 0.0;
const SEABED_Y = -24.0;
const EYE_HEIGHT = 1.65;
const DROWNING_TIME = 5.0;

// Editable Developer Console Config (live-tuned in game!)
const DEFAULT_DEV_CONFIG = {
  fuseOptions: [1, 3, 5, 7, 9],
  startFuses: 5,
  startPacks: 10,
  maxChargeTime: 3.0,
  throwBaseSpeed: 6.5,
  throwPowerSpeed: 23.0,
  blastBaseRadius: 4.2,
  blastRadiusPerPack: 1.45,
  sinkBaseRate: 0.9,
  sinkPerPack: 0.42,
  slowmoDuration: 5.0, // real seconds
  slowmoScale: 0.18,
  moveSpeed: 5.2,
  periscopeMoveSpeed: 6.0,
  periscopeMinY: -22.5,
  periscopeMaxY: -1.0,
  sharkTauntDuration: 8.0,
  sharkAttackEnabled: false, // OFF by default (toggleable in dev console)
  autoTrackBomb: true, // Default ON: 3rd-person follow cam after throwing, press Space to stop
};

const DEV_CONFIG = {
  ...DEFAULT_DEV_CONFIG,
  fuseOptions: [...DEFAULT_DEV_CONFIG.fuseOptions],
};

// Depth bands: shallow 0-5m, mid 5-12m, deep 12-22m, seabed 22m+
const SPECIES_CONFIG = {
  sardine: {
    name: '沙丁魚',
    count: 85,
    depthMin: -4.2,
    depthMax: -1.4,
    schoolRadius: 3.6,
    speed: 4.8,
    score: 1,
    color: 0xd6e8f2,
    finColor: 0x6ba6c4,
    scale: 0.9,
  },
  tuna: {
    name: '黃鰭鮪魚',
    count: 24,
    depthMin: -10.8,
    depthMax: -6.2,
    schoolRadius: 4.2,
    speed: 5.5,
    score: 15,
    color: 0x3b6ea5,
    finColor: 0xffd43b,
    scale: 1.85,
  },
  sunfish: {
    name: '翻車魚',
    count: 8,
    depthMin: -17.8,
    depthMax: -14.2,
    schoolRadius: 5.0,
    speed: 1.9,
    score: 120,
    color: 0x8da1b5,
    finColor: 0x667c94,
    scale: 2.8,
  },
};
const SHARK_BOUNTY = 800;

// ============================================================
// DOM refs
// ============================================================
const container = document.getElementById('game-container');
const flashOverlay = document.getElementById('flash-overlay');

const slowmoOverlay = document.getElementById('slowmo-overlay');
const periscopeOverlay = document.getElementById('periscope-overlay');
const periscopeDepthEl = document.getElementById('periscope-depth');
const drowningOverlay = document.getElementById('drowning-overlay');
const drownTimerEl = document.getElementById('drown-timer');
const drownDepthEl = document.getElementById('drown-depth');

const hudScore = document.getElementById('hud-score');
const hudFuses = document.getElementById('hud-fuses');
const hudPacks = document.getElementById('hud-packs');
const hudTable = document.getElementById('hud-table');
const hudShark = document.getElementById('hud-shark');
const sharkAlert = document.getElementById('shark-alert');
const sharkCountdownEl = document.getElementById('shark-countdown');
const interactPrompt = document.getElementById('interact-prompt');
const heldPanel = document.getElementById('held-panel');
const heldInfo = document.getElementById('held-info');
const fuseStatus = document.getElementById('fuse-status');
const chargeBarWrap = document.getElementById('charge-bar-wrap');
const chargeBarFill = document.getElementById('charge-bar-fill');
const chargeLabel = document.getElementById('charge-label');
const workbenchUI = document.getElementById('workbench-ui');
const wbFuseEl = document.getElementById('wb-fuse');
const wbPacksEl = document.getElementById('wb-packs');
const wbFuseMinusBtn = document.getElementById('wb-fuse-minus');
const wbFusePlusBtn = document.getElementById('wb-fuse-plus');
const wbPacksMinusBtn = document.getElementById('wb-packs-minus');
const wbPacksPlusBtn = document.getElementById('wb-packs-plus');
const wbCraftBtn = document.getElementById('wb-craft-btn');
const wbExitBtn = document.getElementById('wb-exit-btn');

const devToggleBtn = document.getElementById('dev-toggle-btn');
const devConsole = document.getElementById('dev-console');
const devCloseBtn = document.getElementById('dev-close-btn');
const devApplyBtn = document.getElementById('dev-apply-btn');
const devResetGameBtn = document.getElementById('dev-reset-game-btn');
const devDefaultsBtn = document.getElementById('dev-defaults-btn');
const trackBadgeEl = document.getElementById('track-badge');
const returnNoticeEl = document.getElementById('return-notice');
const howtoBtn = document.getElementById('howto-btn');
const howtoScreen = document.getElementById('howto-screen');
const howtoCloseBtn = document.getElementById('howto-close-btn');
const lootPopupEl = document.getElementById('loot-popup');
const toastEl = document.getElementById('toast');

const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const endScreen = document.getElementById('end-screen');
const endStamp = document.getElementById('end-stamp');
const endTitle = document.getElementById('end-title');
const endDesc = document.getElementById('end-desc');
const endReceipt = document.getElementById('end-receipt');
const endScore = document.getElementById('end-score');
const endFish = document.getElementById('end-fish');
const endShark = document.getElementById('end-shark');
const restartBtn = document.getElementById('restart-btn');
const portScreen = document.getElementById('port-screen');
const stageGrid = document.getElementById('stage-grid');
const shopGrid = document.getElementById('shop-grid');
const nextStageBtn = document.getElementById('next-stage-btn');
// Some browsers deny localStorage for file:// pages. Session progress still works.
let campaignStorage;
try { campaignStorage = window.localStorage; } catch {}
const progress = loadProgress(campaignStorage);
let currentStage = stages[0];
let endingTimeout;

function starText(count) {
  return '★'.repeat(count) + '☆'.repeat(3 - count);
}

function showPort(tab = 'stages') {
  clearTimeout(endingTimeout);
  clearMovementKeys();
  state.phase = 'port';
  state.devOpen = false;
  devConsole.classList.add('hidden');
  endScreen.classList.add('hidden');
  startScreen.classList.add('hidden');
  portScreen.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  const shopping = tab === 'shop';
  document.getElementById('port-title').textContent = shopping ? '港口商店' : '選擇關卡';
  document.getElementById('port-description').textContent = shopping
    ? '商品預覽 · 功能開發中'
    : '完成一星配額即可解鎖下一關。';
  document.getElementById('port-wallet').textContent = '$' + progress.wallet;
  stageGrid.classList.toggle('hidden', shopping);
  shopGrid.classList.toggle('hidden', !shopping);
  document.getElementById('port-stages-btn').classList.toggle('selected-tab', !shopping);
  document.getElementById('port-shop-btn').classList.toggle('selected-tab', shopping);
  stageGrid.innerHTML = stages.map((stage, index) => {
    const unlocked = isStageUnlocked(stage, progress);
    const status = !stage.playable ? '規劃中' : unlocked ? '出海 ▶' : '尚未解鎖';
    return `<button type="button" class="stage-card" data-stage="${stage.id}" ${unlocked ? '' : 'disabled'}>
      <span class="stage-number">STAGE ${index + 1}</span>
      <strong>${stage.title}</strong>
      <span class="stage-card-stars">${starText(progress.bestStars[stage.id] || 0)}</span>
      <span class="stage-card-quota">${stage.playable ? stage.starScores.map((score, i) => '★'.repeat(i + 1) + ' $' + score).join('<br>') : '開發中'}</span>
      <span class="stage-card-status">${status}</span></button>`;
  }).join('');
  shopGrid.innerHTML = shopItems.map(item => `<div class="shop-item">
    <span class="shop-icon">${item.icon}</span><div><strong>${item.name}</strong>
    <p>${item.description}</p><span class="shop-planned">待定 · 即將推出</span></div>
  </div>`).join('');
}

function beginStage(stage) {
  if (!stage || !isStageUnlocked(stage, progress)) return;
  currentStage = stage;
  sound.unlock();
  resetGame();
  safeLockPointer();
}

// ============================================================
// Three.js Scene Setup
// ============================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6ec6ff);
scene.fog = new THREE.FogExp2(0x8bd8f5, 0.013);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 400);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
container.appendChild(renderer.domElement);
const lens = createLens(renderer);
const fuseLight = new THREE.PointLight(0xff8021, 0, 1.8, 1.6);
scene.add(fuseLight);

// Bright crisp afternoon sunlight over gritty weathered boat
const hemiLight = new THREE.HemisphereLight(0xe4f5ff, 0x1e5c78, 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4d4, 2.55);
sunLight.position.set(28, 48, 22);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 140;
sunLight.shadow.camera.left = -35;
sunLight.shadow.camera.right = 35;
sunLight.shadow.camera.top = 35;
sunLight.shadow.camera.bottom = -35;
scene.add(sunLight);

// Bright underwater caustic fill light
const underLight = new THREE.DirectionalLight(0x6ee4ff, 0.95);
underLight.position.set(-15, -5, -18);
scene.add(underLight);

// Sky Dome (bright sunny sky with crisp clouds)
function createSkyDome() {
  const geo = new THREE.SphereGeometry(220, 28, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color(0x1f76d0) },
      horizonColor: { value: new THREE.Color(0xc4ebff) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = smoothstep(-0.08, 0.55, h);
        vec3 dir=normalize(vWorldPos);
        vec2 uv=dir.xz/max(.045,h)*2.8;
        float haze=0.;
        float strength=.5;
        for(int i=0;i<5;i++){
          haze+=strength*(.5+.5*sin(uv.x+sin(uv.y))*cos(uv.y));
          uv=mat2(1.74,1.12,-1.12,1.74)*uv+4.3;
          strength*=.52;
        }
        float cloud=smoothstep(.55,.78,haze)*smoothstep(.045,.17,h)*(1.-smoothstep(.32,.77,h));
        gl_FragColor = vec4(mix(mix(horizonColor, topColor, t),vec3(.96,.98,1.),cloud*.78), 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(geo, mat));

  // Sun disc
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(6, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff5cc })
  );
  sunDisc.position.set(85, 115, 65);
  scene.add(sunDisc);
}
createSkyDome();

// ============================================================
// Transparent Sea Surface & Depth Color Layers
// ============================================================
let waterMesh;
const waterGeo = new THREE.PlaneGeometry(320, 320, 72, 72);
waterGeo.rotateX(-Math.PI / 2);
// Concentrate the grid around the play area, keeping a wide horizon.
const grid = waterGeo.attributes.position;
const stretch = v => .32*v + .68*v*(v/160)**6;
for(let i=0;i<grid.count;i++){
  grid.setXYZ(i,stretch(grid.getX(i)),0,stretch(grid.getZ(i)));
}
const waterMat = oceanMaterial();
waterMesh = new THREE.Mesh(waterGeo, waterMat);
waterMesh.position.y = SEA_Y;
scene.add(waterMesh);

// Transparent horizontal depth band tint planes for crystal-clear depth reading
const depthBands = [
  { y: -5.0, color: 0x22e3c8, opacity: 0.13 },   // shallow -> mid boundary
  { y: -12.0, color: 0x1673e6, opacity: 0.17 },  // mid -> deep boundary
  { y: -22.0, color: 0x3b2cb8, opacity: 0.2 },   // deep -> seabed boundary
];
depthBands.forEach((b) => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.MeshBasicMaterial({
      color: b.color,
      transparent: true,
      opacity: b.opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = b.y;
  scene.add(m);
});

// Subtle colored depth ring walls around play area so depth layers read from deck
[
  { y: -2.5, h: 5, color: 0x2ef2d0 },
  { y: -8.5, h: 7, color: 0x288dff },
  { y: -17.0, h: 10, color: 0x4b3fd6 },
].forEach((band) => {
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(58, 58, band.h, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color: band.color,
      transparent: true,
      opacity: 0.09,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  ring.position.y = band.y;
  scene.add(ring);
});

// Sandy Seabed
const seabed = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180, 24, 24),
  new THREE.MeshStandardMaterial({ color: 0x265b63, roughness: 0.95 })
);
seabed.rotation.x = -Math.PI / 2;
seabed.position.y = SEABED_Y;
seabed.receiveShadow = true;
scene.add(seabed);

// Seabed rocks & depth poles for visual reference
const rockMat = new THREE.MeshStandardMaterial({ color: 0x3b4d52, roughness: 0.9 });
for (let i = 0; i < 24; i++) {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 + Math.random() * 2.2, 0), rockMat);
  const angle = Math.random() * Math.PI * 2;
  const dist = 10 + Math.random() * 32;
  r.position.set(Math.cos(angle) * dist, SEABED_Y + 0.5, Math.sin(angle) * dist);
  r.scale.y = 0.65;
  scene.add(r);
}

// Physical depth-marker buoy lines (5m / 12m / 22m color-coded floats)
function createDepthMarkerLine(x, z) {
  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, Math.abs(SEABED_Y), 6),
    new THREE.MeshBasicMaterial({ color: 0xe6f2ff, transparent: true, opacity: 0.45 })
  );
  rope.position.set(x, SEABED_Y / 2, z);
  scene.add(rope);

  [
    { y: 0, color: 0xff6b35, size: 0.42 },      // surface buoy
    { y: -5, color: 0x2ef2d0, size: 0.34 },     // 5m shallow/mid
    { y: -12, color: 0x288dff, size: 0.38 },    // 12m mid/deep
    { y: -22, color: 0x7b5bff, size: 0.42 },    // 22m seabed boundary
  ].forEach((m) => {
    const f = new THREE.Mesh(
      new THREE.SphereGeometry(m.size, 10, 8),
      new THREE.MeshBasicMaterial({ color: m.color })
    );
    f.position.set(x, m.y, z);
    scene.add(f);
  });
}
createDepthMarkerLine(6.2, -5.5);
createDepthMarkerLine(-6.5, -10.0);

// ============================================================
// Underwater Easter Eggs
// ============================================================
const easterEggs = [];

function createEasterEggs() {
  easterEggs.length = 0;
  // 1. Sunken Toilet
  const toilet = new THREE.Group();
  const porcel = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.25 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.55, 0.9, 12), porcel);
  base.position.y = 0.45;
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.1, 0.45), porcel);
  tank.position.set(0, 1.05, -0.45);
  const bowl = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.14, 10, 18), porcel);
  bowl.rotation.x = Math.PI / 2;
  bowl.position.set(0, 0.92, 0.15);
  toilet.add(base, tank, bowl);
  toilet.position.set(-9, SEABED_Y, -14);
  toilet.rotation.y = 0.6;
  scene.add(toilet);
  easterEggs.push({ mesh: toilet, type: 'toilet', vel: new THREE.Vector3(), angVel: new THREE.Vector3(), launched: false, name: '沉沒的馬桶', bonus: 150 });

  // 2. Old Sofa
  const sofa = new THREE.Group();
  const fabric = new THREE.MeshStandardMaterial({ color: 0xa64b3b, roughness: 0.95 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 1.25), fabric);
  seat.position.y = 0.35;
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 0.35), fabric);
  back.position.set(0, 1.0, -0.45);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.95, 1.25), fabric);
  armL.position.set(-1.55, 0.6, 0);
  const armR = armL.clone();
  armR.position.x = 1.55;
  sofa.add(seat, back, armL, armR);
  sofa.position.set(12, SEABED_Y, -11);
  sofa.rotation.y = -0.8;
  scene.add(sofa);
  easterEggs.push({ mesh: sofa, type: 'sofa', vel: new THREE.Vector3(), angVel: new THREE.Vector3(), launched: false, name: '舊沙發', bonus: 180 });

  // 3. Sunglasses Crab
  const crab = new THREE.Group();
  const crabMat = new THREE.MeshStandardMaterial({ color: 0xff5a36, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), crabMat);
  body.scale.set(1.3, 0.6, 0.9);
  body.position.y = 0.55;
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.2), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  glasses.position.set(0, 0.85, 0.72);
  crab.add(body, glasses);
  crab.position.set(2, SEABED_Y, -18);
  scene.add(crab);
  easterEggs.push({ mesh: crab, type: 'crab', vel: new THREE.Vector3(), angVel: new THREE.Vector3(), launched: false, name: '墨鏡螃蟹', bonus: 250 });

  // 4. Fake Treasure Chest (spawns rubber ducks!)
  const chest = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 0.7, roughness: 0.3 });
  const cBox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 1.2), wood);
  cBox.position.y = 0.5;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 1.26), gold);
  trim.position.y = 0.95;
  chest.add(cBox, trim);
  chest.position.set(-4, SEABED_Y, -23);
  scene.add(chest);
  easterEggs.push({ mesh: chest, type: 'chest', vel: new THREE.Vector3(), angVel: new THREE.Vector3(), launched: false, name: '橡膠鴨假寶箱', bonus: 500 });
}
createEasterEggs();

function spawnRubberDucks(origin) {
  const duckMat = new THREE.MeshStandardMaterial({ color: 0xffe63b, roughness: 0.35 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xff7b00 });
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), duckMat);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), duckMat);
    h.position.set(0, 0.32, 0.18);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 6), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.32, 0.4);
    g.add(b, h, beak);
    g.position.copy(origin);
    scene.add(g);
    debris.push({
      mesh: g,
      vel: new THREE.Vector3((Math.random() - 0.5) * 14, 14 + Math.random() * 14, (Math.random() - 0.5) * 14),
      angVel: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      life: 9999,
      buoyant: true,
      persistFloat: true,
      floatPhase: Math.random() * Math.PI * 2,
    });
  }
  showToast('🦆 假寶箱噴出滿滿橡膠鴨！+$500');
}

// ============================================================
// Boat, Workbench, Periscope & Steering Wheel
// ============================================================
const boatGroup = new THREE.Group();
scene.add(boatGroup);

const woodMat = new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.92 });
const darkWoodMat = new THREE.MeshStandardMaterial({ map: grimeTex('#36291e', '#17120d', 2, 2), roughness: 0.95 });
const metalMat = new THREE.MeshStandardMaterial({ map: grimeTex('#495054', '#592e18', 2, 2), metalness: 0.45, roughness: 0.72 });
const railMat = new THREE.MeshStandardMaterial({ map: grimeTex('#8b8678', '#52321b', 4, 1), roughness: 0.88 });

let workbenchMesh, periscopeMesh, wheelMesh, wheelSpokes;
const tableSupplyGroup = new THREE.Group();

function buildBoat() {
  boatGroup.clear();
  boatGroup.visible = true;
  boatGroup.position.set(0, 0, 0);
  boatGroup.rotation.set(0, 0, 0);

  // Main deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(BOAT_HALF_W * 2, 0.25, BOAT_HALF_L * 2), woodMat);
  deck.position.y = DECK_Y - 0.125;
  deck.receiveShadow = true;
  deck.castShadow = true;
  boatGroup.add(deck);

  // Hull below deck
  const hull = new THREE.Mesh(new THREE.BoxGeometry(BOAT_HALF_W * 1.9, 1.0, BOAT_HALF_L * 1.92), darkWoodMat);
  hull.position.y = DECK_Y - 0.75;
  boatGroup.add(hull);

  // Flatten the bow so the deck has a clear sightline.
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1, 2.2, 4), darkWoodMat);
  bow.geometry.rotateY(Math.PI/4);
  bow.scale.set(3.55,1,.61);
  bow.rotation.x=-Math.PI/2;
  bow.position.set(0, DECK_Y-.45,-BOAT_HALF_L-1.03);
  boatGroup.add(bow);
  const brass=new THREE.MeshStandardMaterial({map:grimeTex('#7e6839','#332813'),roughness:.62,metalness:.4});
  const paint=new THREE.MeshStandardMaterial({map:grimeTex('#2c474a','#5a2e18',6,1),roughness:.85});
  const buoyMat=new THREE.MeshStandardMaterial({map:grimeTex('#8c3824','#3d2214',2,1),roughness:.85});
  for(const side of [-1,1]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(.19,.085,9.2),paint);
    rail.position.set(side*2.53,1.21,0);
    boatGroup.add(rail);
    for(let i=-4;i<=4;i+=2){
      const post=new THREE.Mesh(new THREE.BoxGeometry(.18,.58,.14),darkWoodMat);
      post.position.set(side*2.44,.93,i);
      boatGroup.add(post);
    }
    const buoy=new THREE.Mesh(new THREE.TorusGeometry(.38,.094,8,16),buoyMat);
    buoy.position.set(side*1.67,1.04,-4.39);
    boatGroup.add(buoy);
    for(let i=0;i<4;i++){
      const stripe=new THREE.Mesh(new THREE.TorusGeometry(.38,.097,10,6,.39),railMat);
      stripe.rotation.z=i*Math.PI/2-.195;
      buoy.add(stripe);
    }
  }
  // Low railings (easy to jump over!)
  const railH = 0.55;
  const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(0.14, railH, BOAT_HALF_L * 2), railMat);
  sideRailL.position.set(-BOAT_HALF_W + 0.07, DECK_Y + railH / 2, 0);
  const sideRailR = sideRailL.clone();
  sideRailR.position.x = BOAT_HALF_W - 0.07;
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(BOAT_HALF_W * 2, railH, 0.14), railMat);
  backRail.position.set(0, DECK_Y + railH / 2, BOAT_HALF_L - 0.07);
  const frontRail = backRail.clone();
  frontRail.position.z = -BOAT_HALF_L + 0.07;
  boatGroup.add(sideRailL, sideRailR, backRail, frontRail);

  // --- Workbench (Left side of deck) ---
  const wbGroup = new THREE.Group();
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 2.4), woodMat);
  tableTop.position.y = 0.92;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  wbGroup.add(tableTop);
  const legGeo = new THREE.BoxGeometry(0.12, 0.9, 0.12);
  [[-0.6, -1.05], [0.6, -1.05], [-0.6, 1.05], [0.6, 1.05]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(legGeo, darkWoodMat);
    leg.position.set(x, 0.45, z);
    wbGroup.add(leg);
  });
  wbGroup.add(tableSupplyGroup);
  wbGroup.position.set(-1.65, DECK_Y, -0.6);
  boatGroup.add(wbGroup);
  workbenchMesh = wbGroup;

  // --- Inverted Periscope (Right front side of deck) ---
  const periGroup = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 2.4, 12), metalMat);
  post.position.y = 0.6;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.46), metalMat);
  head.position.set(0, 1.75, 0);
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: 0x5beeff, emissive: 0x165e70 })
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 1.75, 0.24);
  const shaftDown = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.8, 10), metalMat);
  shaftDown.position.set(0.55, -1.2, 0);
  const elbow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 0.16), metalMat);
  elbow.position.set(0.28, 0.2, 0);
  for(const y of [.45,1.44,1.56]){
    const ring=new THREE.Mesh(new THREE.CylinderGeometry(.156,.156,.055,20),brass);
    ring.position.y=y;
    periGroup.add(ring);
  }
  periGroup.add(post, head, lens, shaftDown, elbow);
  periGroup.position.set(1.7, DECK_Y, -1.8);
  boatGroup.add(periGroup);
  periscopeMesh = periGroup;

  // --- Steering Wheel (Rear center) ---
  const wheelGroup = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.05, 0.45), darkWoodMat);
  stand.position.y = 0.52;
  wheelSpokes = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 18), woodMat);
  wheelSpokes.add(rim);
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.96, 6), woodMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    wheelSpokes.add(spoke);
  }
  wheelSpokes.position.set(0, 1.12, -0.26);
  wheelGroup.add(stand, wheelSpokes);
  wheelGroup.position.set(0, DECK_Y, 3.35);
  boatGroup.add(wheelGroup);
  wheelMesh = wheelGroup;
}
buildBoat();

const glow=document.createElement('canvas');
glow.width=glow.height=96;
const brush=glow.getContext('2d');
const glowGradient=brush.createRadialGradient(48,48,0,48,48,48);
glowGradient.addColorStop(0,'#ffffce');
glowGradient.addColorStop(.21,'#ffad20cc');
glowGradient.addColorStop(1,'#ff5a0000');
brush.fillStyle=glowGradient;
brush.fillRect(0,0,96,96);
const glowMat=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(glow),blending:THREE.AdditiveBlending,depthWrite:false});
const handGlow=glowMat.clone();
handGlow.depthTest=false;
handGlow.opacity=.22;
// Create a 3D bomb mesh with scaled dynamite sticks & Western-style rope fuse
function createBombMesh(packs, fuseLen, isBurning = false) {
  const g = new THREE.Group();

  if (packs === 0) {
    // Just a lonely Western rope fuse!
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), strap);
    g.add(cap);
  } else {
    const count = Math.min(packs, 10);
    const radius = count===1 ? 0.049:count<=4 ? 0.105:count<=7 ? 0.138:.168;
    const height = 0.28 + packs * 0.016;
    for (let i = 0; i < count; i++) {
      const stick = stickMesh(.048,height);
      if (count === 1) {
        stick.position.set(0, height / 2, 0);
      } else {
        const angle = (i / count) * Math.PI * 2;
        const ringR = count <= 4 ? 0.062 : count <= 7 ? 0.095 : 0.125;
        stick.position.set(Math.cos(angle) * ringR, height / 2, Math.sin(angle) * ringR);
      }
      stick.castShadow = true;
      g.add(stick);
    }
    bind(g,radius,height,count);
  }

  // Western-style fuse rope: longer fuse = genuinely longer winding/coiled wire (NOT a scaled-up stub!)
  const baseY = packs === 0 ? 0.06 : 0.28 + packs * 0.016;
  const minFuse = Math.min(...DEV_CONFIG.fuseOptions);
  const maxFuse = Math.max(...DEV_CONFIG.fuseOptions);
  const fuseT = maxFuse > minFuse ? THREE.MathUtils.clamp((fuseLen - minFuse) / (maxFuse - minFuse), 0, 1) : 0.5;
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.015, 0.07, 0.01)];
  const totalLen = 0.14 + fuseLen * 0.088; // ~0.23m for 1s up to ~0.93m for 9s!
  const steps = Math.max(6, Math.round(6 + fuseLen * 2.2));
  let curY = 0.07;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    // Start compactly rising, then wind outward in natural floppy cowboy coils
    const coils = 0.35 + fuseT * 2.9;
    const theta = u * coils * Math.PI * 2;
    const r = (0.025 + Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5) * (0.06 + fuseT * 0.11)) * (0.75 + 0.35 * Math.sin(u * 9.0));
    curY += (totalLen / steps) * (0.34 - 0.16 * u) * (fuseT > 0.35 ? 0.85 : 1.0);
    // Keep overall height reasonable while extra wire coils around sideways
    const droop = u > 0.65 && fuseT > 0.45 ? -(u - 0.65) * 0.14 * fuseT : 0;
    pts.push(new THREE.Vector3(
      Math.cos(theta) * r + u * 0.05,
      Math.min(0.42, curY) + droop,
      Math.sin(theta) * r
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const ropePivot = new THREE.Group();
  ropePivot.name = 'fuseRope';
  ropePivot.position.set(0, baseY, 0);
  const tubularSegs = Math.max(24, Math.round(28 + fuseLen * 11));
  const radialSegs = 10;
  const ropeGeo = new THREE.TubeGeometry(curve, tubularSegs, 0.013, radialSegs, false);
  const rope = new THREE.Mesh(ropeGeo, twine);
  rope.name = 'fuseMesh';
  const endCap = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), twine);
  endCap.position.copy(curve.getPointAt(1));
  endCap.name = 'fuseCap';
  const charTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x221a14 })
  );
  charTip.position.copy(curve.getPointAt(1));
  charTip.visible = isBurning;
  charTip.name = 'fuseChar';
  ropePivot.add(rope, endCap, charTip);
  g.add(ropePivot);

  // Dramatic burning spark assembly (white core + orange halo + flare cross + tiny flicker light)
  const spark = new THREE.Group();
  spark.name = 'spark';
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff9e32 })
  );
  const halo = new THREE.Sprite(glowMat);
  halo.name='fuseGlow';
  halo.scale.setScalar(.46);
  const flareMat = new THREE.MeshBasicMaterial({ color: 0xffb442, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  const flare1 = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.013), flareMat);
  const flare2 = flare1.clone();
  flare2.rotation.z = Math.PI / 2;
  const flare3 = flare1.clone();
  flare3.rotation.y = Math.PI / 2;
  const flare4 = flare1.clone();
  flare4.rotation.set(Math.PI / 4, 0, Math.PI / 4);
  // Draw the halo after translucent smoke.
  halo.position.z=.012;
  halo.renderOrder=8;
  spark.add(core, halo, flare1, flare2, flare3, flare4);

  const tip = curve.getPointAt(1);
  spark.position.set(tip.x, baseY + tip.y, tip.z);
  spark.visible = isBurning;
  g.add(spark);
  g.userData.fuseBaseY = baseY;
  g.userData.fuseCurve = curve;
  g.userData.fuseTubularSegs = tubularSegs;
  g.userData.fuseRadialSegs = radialSegs;
  g.userData.fuseTip = tip.clone();

  return g;
}

// Refresh workbench tabletop raw supplies
function refreshWorkbenchSupplies() {
  tableSupplyGroup.clear();

  // Remaining dynamite packs pile
  for (let i = 0; i < state.packsLeft; i++) {
    const stick = stickMesh(.055,.32);
    const col = i % 5;
    const row = Math.floor(i / 5);
    stick.position.set(-0.42 + col * 0.12, 1.04 + row * 0.11, 0.72);
    stick.rotation.x = Math.PI / 2;
    tableSupplyGroup.add(stick);
  }

  // Remaining Western fuses coiled on table
  for (let i = 0; i < state.fusesLeft; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 14), twine);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.32 + i * 0.18, 1.0, 0.25);
    tableSupplyGroup.add(coil);
  }

  // Preview bomb in workbench mode
  if (state.mode === 'workbench' && state.fusesLeft > 0) {
    const fuseLen = DEV_CONFIG.fuseOptions[state.wbFuseIdx];
    const preview = createBombMesh(state.wbPacks, fuseLen, false);
    preview.position.set(0.15, 0.98, -0.15);
    tableSupplyGroup.add(preview);
  }
}

// Handheld bomb viewmodel attached to camera
let handBombMesh = null;
function updateHandBombMesh() {
  if (handBombMesh) {
    camera.remove(handBombMesh);
    handBombMesh = null;
  }
  if (state.heldBomb) {
    handBombMesh = createBombMesh(state.heldBomb.packs, state.heldBomb.fuseTotal, state.heldBomb.lit);
    handBombMesh.position.set(0.36, -0.34, -0.68);
    handBombMesh.rotation.set(0.12, -0.35, 0.08);
    handBombMesh.getObjectByName('fuseGlow').material=handGlow;
    camera.add(handBombMesh);
  }
}

// ============================================================
// Schooling Fish (3 Real-World Species) & Great White Shark
// ============================================================
const fishes = [];


function spawnAllFish() {
  fishes.forEach((f) => scene.remove(f.mesh));
  fishes.length = 0;

  Object.entries(SPECIES_CONFIG).forEach(([species, cfg]) => {
    const schoolCenter = new THREE.Vector3(
      (Math.random() - 0.5) * 14,
      (cfg.depthMin + cfg.depthMax) / 2,
      -10 - Math.random() * 14
    );
    for (let i = 0; i < cfg.count; i++) {
      const mesh = swimmer(species,cfg.scale,cfg.finColor);
      const pos = schoolCenter.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * cfg.schoolRadius * (1.9+cfg.scale),
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * cfg.schoolRadius * (1.9+cfg.scale)
        )
      );
      mesh.position.copy(pos);
      scene.add(mesh);
      fishes.push({
        species,
        tail:mesh.getObjectByName("tail"),phase:Math.random()*6.28,
        mesh,
        pos,
        vel: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(cfg.speed),
        angVel: new THREE.Vector3(),
        ragdoll: false,
        alive: true,
        scored: false,
        inBoat: false,
      });
    }
  });
}

// Great White Shark
const shark = {
  mesh: null,
  pos: new THREE.Vector3(16, -8, -16),
  vel: new THREE.Vector3(-4, 0, 0),
  angVel: new THREE.Vector3(),
  alive: true,
  ragdoll: false,
  state: 'patrol', // patrol | taunt | lunge
  stateTimer: 16,
  orbitAngle: 0,
  orbitRadius: 15,
};

function createShark() {
  if (shark.mesh) scene.remove(shark.mesh);
  const g=swimmer('shark',1,0x345167);
  shark.tail=g.getObjectByName('tail');
  shark.mesh = g;
  shark.pos.set(15, -7, -14);
  shark.vel.set(-5, 0, 0);
  shark.angVel.set(0, 0, 0);
  shark.alive = true;
  shark.ragdoll = false;
  shark.floating = false;
  shark.state = 'patrol';
  shark.stateTimer = 15;
  shark.orbitAngle = 0;
  shark.mesh.position.copy(shark.pos);
  scene.add(g);
}

// ============================================================
// Goofy Player Ragdoll (shown on death / boat shatter)
// ============================================================
let playerRagdoll = null;
function spawnPlayerRagdoll(origin, launchVel) {
  if (playerRagdoll) scene.remove(playerRagdoll.mesh);
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: 0xffb703 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x264653 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf4c7a1 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.3), shirt);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin);
  head.position.y = 0.6;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.18), skin);
  armL.position.set(-0.42, 0.25, 0);
  armL.rotation.z = 2.4;
  const armR = armL.clone();
  armR.position.x = 0.42;
  armR.rotation.z = -2.4;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), pants);
  legL.position.set(-0.18, -0.68, 0);
  legL.rotation.z = 0.35;
  const legR = legL.clone();
  legR.position.x = 0.18;
  legR.rotation.z = -0.35;
  g.add(torso, head, armL, armR, legL, legR);
  g.position.copy(origin);
  scene.add(g);
  playerRagdoll = {
    mesh: g,
    vel: launchVel.clone(),
    angVel: new THREE.Vector3(6 + Math.random() * 5, 4 + Math.random() * 6, 8 + Math.random() * 4),
  };
}

// ============================================================
// Particles, Plumes, Debris & Game Bombs
// ============================================================
const activeBombs = []; // { mesh, packs, fuseTotal, fuseLeft, lit, pos, vel, angVel, state: 'table'|'deck'|'air'|'water', lastTick }
const bursts = [];
const debris = [];

const shockRings = [];
const waterImpulses = []; // { x, z, age, strength, radius, speed, hitBoat }

// Spring-damper boat physics for dramatic explosion heave/pitch/roll
const boatPhys = {
  heaveY: 0,
  heaveVel: 0,
  pitch: 0,
  pitchVel: 0,
  roll: 0,
  rollVel: 0,
};

// ============================================================
// Game State
// ============================================================
const state = {
  phase: 'start', // start | port | playing | ended
  mode: 'deck',   // deck | workbench | periscope
  score: 0,
  fishKilled: 0,
  killsBySpecies: { sardine: 0, tuna: 0, sunfish: 0 },
  eggsHit: [],
  packsLeft: DEV_CONFIG.startPacks,
  fusesLeft: DEV_CONFIG.startFuses,
  wbFuseIdx: 0,
  wbPacks: 1,
  wbReturnState: null,
  devOpen: false,
  trackingBomb: null,
  trackBlastPos: null,
  trackYaw: 0,
  trackPitch: 0.38,
  trackDist: 6.5,
  heldBomb: null,
  charging: false,
  chargeTime: 0,
  slowmoTimer: 0,
  hitStopTimer: 0,
  fovPunch: 0,
  boatAlive: true,
  inWater: false,
  drownTimer: DROWNING_TIME,
  shakeAmt: 0,
  pointerLocked: false,
  endingTriggered: false,
  emptyFuseKill: false,
  toastTimer: 0,
  lootTimer: 0,
};

const player = {
  pos: new THREE.Vector3(0, DECK_Y, 1.4),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: -0.18,
  onGround: true,
  periYaw: 0,
  periPitch: -0.55,
  periY: -2.5,
};

const keys = {};
scene.add(camera);

// Subtle charge trajectory arc & landing ring (helps gauge weight while keeping funny mishaps!)
const aimGroup = new THREE.Group();
aimGroup.visible = false;
const AIM_DOT_COUNT = 16;
const aimDots = [];
const aimDotGeo = new THREE.SphereGeometry(0.09, 6, 6);
for (let i = 0; i < AIM_DOT_COUNT; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffe600,
    transparent: true,
    opacity: (1 - i / AIM_DOT_COUNT) * 0.9,
    depthWrite: false,
  });
  const dot = new THREE.Mesh(aimDotGeo, mat);
  aimDots.push(dot);
  aimGroup.add(dot);
}
const aimRing = new THREE.Mesh(
  new THREE.RingGeometry(0.55, 0.96, 32),
  new THREE.MeshBasicMaterial({
    color: 0xffe600,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
);
aimRing.rotation.x = -Math.PI / 2;
const aimInnerDot = new THREE.Mesh(
  new THREE.CircleGeometry(0.24, 16),
  new THREE.MeshBasicMaterial({
    color: 0xffe600,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
);
aimRing.add(aimInnerDot);
aimGroup.add(aimRing);
scene.add(aimGroup);

function updateAimPreview() {
  if (
    state.phase !== 'playing' ||
    state.mode !== 'deck' ||
    !state.charging ||
    !state.heldBomb ||
    state.trackingBomb ||
    state.trackBlastPos ||
    state.inWater
  ) {
    aimGroup.visible = false;
    return;
  }

  const b = state.heldBomb;
  const power = Math.min(1, state.chargeTime / DEV_CONFIG.maxChargeTime);
  const weightPenalty = 1.0 - Math.min(b.packs, 10) * 0.044;
  const speed = (DEV_CONFIG.throwBaseSpeed + power * DEV_CONFIG.throwPowerSpeed) * weightPenalty;

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = Math.max(dir.y, 0.22);
  dir.normalize();

  const startPos = camera.position.clone().add(dir.clone().multiplyScalar(0.8));
  const v0 = dir.multiplyScalar(speed);
  const g = 18;

  // Solve when parabola hits SEA_Y: startPos.y + v0.y * t - 0.5 * g * t^2 = SEA_Y
  const disc = v0.y * v0.y + 2 * g * Math.max(0, startPos.y - SEA_Y);
  const tHit = (v0.y + Math.sqrt(disc)) / g;

  const hitX = startPos.x + v0.x * tHit;
  const hitZ = startPos.z + v0.z * tHit;
  const blastR = b.packs === 0 ? 2.2 : DEV_CONFIG.blastBaseRadius + b.packs * DEV_CONFIG.blastRadiusPerPack;
  const boatDist = Math.hypot(hitX, hitZ);
  const isDanger = b.packs > 0 && boatDist < Math.max(3.6, blastR * 0.62);

  aimGroup.visible = true;
  const tint = isDanger ? 0xff2a1a : 0xffe600;
  for (let i = 0; i < AIM_DOT_COUNT; i++) {
    // Only draw ~72% of the arc so players still eyeball the final splash!
    const t = ((i + 1) / (AIM_DOT_COUNT + 1)) * tHit * 0.72;
    const dot = aimDots[i];
    dot.position.set(
      startPos.x + v0.x * t,
      startPos.y + v0.y * t - 0.5 * g * t * t,
      startPos.z + v0.z * t
    );
    dot.scale.setScalar(0.85 + (1 - i / AIM_DOT_COUNT) * 0.45);
    dot.material.color.setHex(tint);
    dot.material.opacity = (1 - (i / AIM_DOT_COUNT) * 0.55) * 0.92;
  }

  // High-contrast landing ring on water (bright yellow = safe, vivid red = too close to boat!)
  const pulse = 1 + Math.sin(waveTime * (isDanger ? 14 : 6)) * 0.1;
  aimRing.position.set(hitX, SEA_Y + 0.24, hitZ);
  aimRing.scale.setScalar(pulse * (0.95 + Math.min(b.packs, 10) * 0.09));
  aimRing.material.color.setHex(tint);
  aimRing.material.opacity = isDanger ? 0.95 : 0.88;
  aimInnerDot.material.color.setHex(tint);
  aimInnerDot.material.opacity = isDanger ? 0.85 : 0.75;
}

function showToast(msg, duration = 2.6) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  state.toastTimer = duration;
}

function showLootPopup(lootBySpecies, lootEggs, lootShark, lootTotal, isEmpty) {
  const parts = [];
  let totalFish = 0;
  Object.entries(SPECIES_CONFIG).forEach(([species, cfg]) => {
    const qty = lootBySpecies[species] || 0;
    if (qty > 0) {
      parts.push(`${cfg.name} ×${qty}`);
      totalFish += qty;
    }
  });
  lootEggs.forEach((name) => parts.push(`${name} ×1`));
  if (lootShark) parts.push('大白鯊 ×1');

  let rank = '';
  let cls = '';
  if (parts.length === 0) {
    cls = 'loot-empty';
    rank = isEmpty ? '空引信' : '空爆';
    lootPopupEl.innerHTML = `<div class="loot-items">${isEmpty ? '空引信放煙火…' : '炸了個寂寞…'}</div><div class="loot-total">$0</div>`;
  } else {
    if (lootShark || totalFish >= 22 || lootTotal >= 900) {
      rank = lootShark ? '🦈 獵鯊傳奇！' : '👑 傳奇炸魚王！';
      cls = 'loot-legendary';
    } else if (totalFish >= 12 || lootTotal >= 300) {
      rank = '🔥 大豐收！';
    } else if (totalFish >= 5) {
      rank = '💥 漂亮一發！';
    } else {
      rank = '小試身手';
    }
    lootPopupEl.innerHTML = `<div class="loot-rank">${rank}</div><div class="loot-items">${parts.join(' · ')}</div><div class="loot-total">+$${lootTotal}</div>`;
  }
  lootPopupEl.className = cls;
  // Restart pop animation cleanly
  lootPopupEl.style.animation = 'none';
  void lootPopupEl.offsetWidth;
  lootPopupEl.style.animation = '';
  state.lootTimer = 4.6;
}

function spookFishNear(origin, radius, duration = 2.2) {
  for (const f of fishes) {
    if (!f.alive || f.ragdoll) continue;
    const d = f.pos.distanceTo(origin);
    if (d < radius) {
      f.spookTimer = Math.max(f.spookTimer || 0, duration * (1 - d / (radius * 1.3)));
      const away = f.pos.clone().sub(origin);
      away.y *= 0.25;
      if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      f.spookDir = away.normalize();
    }
  }
}

function flashScreen(opacity = 0.85) {
  flashOverlay.style.opacity = String(opacity);
  setTimeout(() => (flashOverlay.style.opacity = '0'), 140);
}


// ============================================================
// Reset / Start Game
// ============================================================
function resetGame() {
  clearTimeout(endingTimeout);
  clearMovementKeys();
  // Clear dynamic objects
  activeBombs.forEach((b) => {
    if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
  });
  activeBombs.length = 0;
  bursts.forEach(b=>b.dispose());
  bursts.length=0;
  debris.forEach(d=>scene.remove(d.mesh));
  debris.length=0;
  shockRings.forEach(r=>removeRing(r.mesh));
  shockRings.length=0;
  waterImpulses.length = 0;
  boatPhys.heaveY = 0;
  boatPhys.heaveVel = 0;
  boatPhys.pitch = 0;
  boatPhys.pitchVel = 0;
  boatPhys.roll = 0;
  boatPhys.rollVel = 0;
  if (playerRagdoll) {
    scene.remove(playerRagdoll.mesh);
    playerRagdoll = null;
  }
  easterEggs.forEach((e) => scene.remove(e.mesh));
  createEasterEggs();

  buildBoat();
  spawnAllFish();
  createShark();

  state.phase = 'playing';
  state.toastTimer=0; toastEl.classList.add('hidden');
  flashOverlay.style.opacity='0';
  lens.clear();
  fuseLight.intensity=0;
  for(const puff of smokePool)puff.visible=false;
  state.mode = 'deck';
  state.score = 0;
  state.fishKilled = 0;
  state.killsBySpecies = { sardine: 0, tuna: 0, sunfish: 0 };
  state.eggsHit = [];
  state.packsLeft = DEV_CONFIG.startPacks;
  state.fusesLeft = DEV_CONFIG.startFuses;
  state.wbFuseIdx = Math.min(1,DEV_CONFIG.fuseOptions.length-1);
  state.wbPacks = 1;
  state.wbReturnState = null;
  state.trackingBomb = null;
  state.trackBlastPos = null;
  trackBadgeEl.classList.add('hidden');
  returnNoticeEl.classList.add('hidden');
  lootPopupEl.classList.add('hidden');
  state.lootTimer = 0;
  state.heldBomb = null;
  state.charging = false;
  state.chargeTime = 0;
  state.slowmoTimer = 0;
  state.hitStopTimer = 0;
  state.fovPunch = 0;
  state.boatAlive = true;
  state.inWater = false;
  state.drownTimer = DROWNING_TIME;
  state.shakeAmt = 0;
  state.endingTriggered = false;
  state.emptyFuseKill = false;
  updateHandBombMesh();
  refreshWorkbenchSupplies();

  player.pos.set(0, DECK_Y, 1.4);
  player.vel.set(0, 0, 0);
  player.yaw = .53;
  player.pitch = -.26;
  player.onGround = true;
  player.periYaw = 0;
  player.periPitch = -0.55;
  player.periY = -2.5;

  endScreen.classList.add('hidden');
  startScreen.classList.add('hidden');
  portScreen.classList.add('hidden');
  periscopeOverlay.classList.remove('active');
  drowningOverlay.classList.remove('active');
  slowmoOverlay.classList.remove('active');
  workbenchUI.classList.add('hidden');
  document.getElementById('hud-stage').textContent = 'STAGE ' + (stages.indexOf(currentStage) + 1);
  document.getElementById('hud-quota').textContent = '$' + currentStage.starScores[0];
  updateHUD();
}

function buildReceiptHTML() {
  const rows = [];
  Object.entries(SPECIES_CONFIG).forEach(([species, cfg]) => {
    const qty = state.killsBySpecies[species] || 0;
    if (qty > 0) {
      rows.push(
        `<div class="receipt-row"><span>${cfg.name} × ${qty}（$${cfg.score}/條）</span><b>+$${qty * cfg.score}</b></div>`
      );
    }
  });
  if (!shark.alive) {
    rows.push(`<div class="receipt-row shark"><span>大白鯊懸賞 × 1</span><b>+$${SHARK_BOUNTY}</b></div>`);
  }
  if (state.eggsHit.length > 0) {
    rows.push('<div class="receipt-divider"></div>');
    state.eggsHit.forEach((egg) => {
      rows.push(`<div class="receipt-row egg"><span>海底彩蛋：${egg.name}</span><b>+$${egg.bonus}</b></div>`);
    });
  }
  if (rows.length === 0) {
    return '<div class="receipt-row empty">這一趟什麼都沒炸到……</div>';
  }
  return rows.join('');
}

function triggerEnding(title, desc, stamp = '結局', escaped = false) {
  if (state.endingTriggered) return;
  state.endingTriggered = true;
  state.phase = 'ended';
  state.mode = 'deck';
  state.trackingBomb = null;
  state.trackBlastPos = null;
  trackBadgeEl.classList.add('hidden');
  returnNoticeEl.classList.add('hidden');
  lootPopupEl.classList.add('hidden');
  state.lootTimer = 0;
  periscopeOverlay.classList.remove('active');
  drowningOverlay.classList.remove('active');
  workbenchUI.classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();

  const result = settleStage(currentStage, progress, state.score, escaped);
  saveProgress(campaignStorage, progress);
  const nextStage = stages[stages.indexOf(currentStage) + 1];
  const receipt = buildReceiptHTML();
  const score = state.score;
  const fishKilled = state.fishKilled;
  const sharkAlive = shark.alive;
  endingTimeout = setTimeout(() => {
    document.getElementById('end-stage').textContent = currentStage.title + ' · ' +
      (result.stars ? '過關' : escaped ? '未達成配額' : '撤離失敗');
    document.getElementById('end-stars').textContent = starText(result.stars);
    document.getElementById('end-reward').textContent =
      '新星級獎金 +$' + result.reward + ' · 港口資金 $' + progress.wallet;
    nextStageBtn.classList.toggle('hidden', !nextStage || !isStageUnlocked(nextStage, progress));
    endStamp.textContent = stamp;
    endTitle.textContent = title;
    endDesc.textContent = desc;
    endReceipt.innerHTML = receipt;
    endScore.textContent = `$${score}`;
    endFish.textContent = String(fishKilled);
    endShark.textContent = sharkAlive ? '存活' : '已炸飛';
    endScreen.classList.remove('hidden');
  }, state.boatAlive && !playerRagdoll ? 250 : 1200);
}

// ============================================================
// Interaction & Workbench Logic
// ============================================================
const raycaster = new THREE.Raycaster();
const centerNDC = new THREE.Vector2(0, 0);

function getLookTarget() {
  if (state.mode !== 'deck' || !state.boatAlive) return null;
  raycaster.setFromCamera(centerNDC, camera);

  // 1. Check bombs on table or deck (highest priority for F pickup)
  if (!state.heldBomb) {
    let bestBomb = null;
    let bestDist = 4.4;
    const lookDir = new THREE.Vector3();
    camera.getWorldDirection(lookDir);
    const bp = new THREE.Vector3();
    for (const b of activeBombs) {
      if (b.state !== 'table' && b.state !== 'deck') continue;
      b.mesh.getWorldPosition(bp);
      bp.y += 0.14;
      const dist = camera.position.distanceTo(bp);
      if (dist > 4.4) continue;
      const dir = bp.clone().sub(camera.position).normalize();
      if (dir.dot(lookDir) > 0.90 && dist < bestDist) {
        bestDist = dist;
        bestBomb = b;
      }
    }
    if (bestBomb) {
      return {
        kind: 'bomb',
        bomb: bestBomb,
        text: `按 F 拿起炸彈（${bestBomb.packs} 包 · ${Math.ceil(bestBomb.fuseLeft)}s）`,
      };
    }
  }

  // 2. Workbench (empty hands)
  if (!state.heldBomb && workbenchMesh) {
    const wp = new THREE.Vector3();
    workbenchMesh.getWorldPosition(wp);
    wp.y += 1.0;
    const dist = camera.position.distanceTo(wp);
    if (dist < 3.8) {
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      if (wp.clone().sub(camera.position).normalize().dot(lookDir) > 0.84) {
        return { kind: 'workbench', text: '按 F 使用炸彈工作台' };
      }
    }
  }

  // 3. Inverted Periscope (empty hands)
  if (!state.heldBomb && periscopeMesh) {
    const pp = new THREE.Vector3();
    periscopeMesh.getWorldPosition(pp);
    pp.y += 1.5;
    const dist = camera.position.distanceTo(pp);
    if (dist < 3.8) {
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      if (pp.clone().sub(camera.position).normalize().dot(lookDir) > 0.86) {
        return { kind: 'periscope', text: '按 F 查看逆向潛望鏡（看水下爆炸）' };
      }
    }
  }

  // 4. Steering Wheel (empty hands)
  if (!state.heldBomb && wheelMesh) {
    const sp = new THREE.Vector3();
    wheelMesh.getWorldPosition(sp);
    sp.y += 1.1;
    const dist = camera.position.distanceTo(sp);
    if (dist < 3.8) {
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      if (sp.clone().sub(camera.position).normalize().dot(lookDir) > 0.86) {
        return { kind: 'wheel', text: '按 F 轉動船舵（撤離結算）' };
      }
    }
  }

  return null;
}

function placeBombOnTable(packs, fuseLen) {
  const existingOnTable = activeBombs.filter((b) => b.state === 'table').length;
  // Neat shelf row along the right edge of the workbench tabletop (never overlaps raw supplies!)
  const slotZ = -1.62 + (existingOnTable % 5) * 0.44;
  const localPos = new THREE.Vector3(-1.22, DECK_Y + 0.99, slotZ);
  const mesh = createBombMesh(packs, fuseLen, false);
  mesh.position.copy(localPos);
  boatGroup.add(mesh);

  activeBombs.push({
    mesh,
    packs,
    fuseTotal: fuseLen,
    fuseLeft: fuseLen,
    lit: false,
    pos: localPos.clone(),
    vel: new THREE.Vector3(),
    angVel: new THREE.Vector3(),
    state: 'table',
    lastTick: fuseLen,
  });
}

function clearMovementKeys() {
  keys['KeyW'] = false;
  keys['KeyA'] = false;
  keys['KeyS'] = false;
  keys['KeyD'] = false;
}

function exitWorkbench(lockPointer = true) {
  state.mode = 'deck';
  workbenchUI.classList.add('hidden');
  clearMovementKeys();
  if (state.wbReturnState) {
    player.pos.copy(state.wbReturnState.pos);
    player.yaw = state.wbReturnState.yaw;
    player.pitch = state.wbReturnState.pitch;
    player.vel.set(0, 0, 0);
    const boatOffsetY = !state.inWater && state.boatAlive && player.onGround ? boatGroup.position.y : 0;
    camera.position.set(player.pos.x, player.pos.y + boatOffsetY + EYE_HEIGHT, player.pos.z);
    camera.rotation.set(0,0,0,'YXZ');
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    state.wbReturnState = null;
  state.trackingBomb = null;
  state.trackBlastPos = null;
  trackBadgeEl.classList.add('hidden');
  returnNoticeEl.classList.add('hidden');
  lootPopupEl.classList.add('hidden');
  state.lootTimer = 0;
  }
  refreshWorkbenchSupplies();
  if (lockPointer && !state.devOpen && state.phase === 'playing') {
    safeLockPointer();
  }
}

function enterWorkbench() {
  state.wbReturnState = {
    pos: player.pos.clone(),
    yaw: player.yaw,
    pitch: player.pitch,
  };
  clearMovementKeys();
  state.mode = 'workbench';
  state.wbFuseIdx = THREE.MathUtils.clamp(state.wbFuseIdx, 0, DEV_CONFIG.fuseOptions.length - 1);
  state.wbPacks = Math.min(Math.max(0, state.wbPacks), state.packsLeft);
  workbenchUI.classList.remove('hidden');
  refreshWorkbenchSupplies();
  if (document.pointerLockElement) document.exitPointerLock();
  sound.playClick(520);
}

function craftFromWorkbench() {
  if (state.fusesLeft <= 0) {
    showToast('引信已經全部用光了！');
    return;
  }
  const fuseLen = DEV_CONFIG.fuseOptions[state.wbFuseIdx];
  const packs = Math.min(state.wbPacks, state.packsLeft);
  state.fusesLeft -= 1;
  state.packsLeft -= packs;
  state.wbPacks = Math.min(state.wbPacks, state.packsLeft);
  placeBombOnTable(packs, fuseLen);
  sound.playPickup();
  showToast(`已做好：${packs} 包 · ${fuseLen} 秒引信（擺上桌了！）`);
  exitWorkbench(true);
}

function handleInteract() {
  if (state.phase !== 'playing' || state.inWater) return;

  if (state.mode === 'periscope') {
    state.mode = 'deck';
    periscopeOverlay.classList.remove('active');
    sound.playClick(380);
    return;
  }

  if (state.mode === 'workbench') {
    craftFromWorkbench();
    return;
  }

  const target = getLookTarget();
  if (!target) {
    if (state.heldBomb) showToast('雙手拿著炸彈呢！按 G 放下才能互動');
    return;
  }

  if (target.kind === 'bomb') {
    const b = target.bomb;
    if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
    const idx = activeBombs.indexOf(b);
    if (idx !== -1) activeBombs.splice(idx, 1);
    state.heldBomb = {
      packs: b.packs,
      fuseTotal: b.fuseTotal,
      fuseLeft: b.fuseLeft,
      lit: b.lit,
      lastTick: b.lastTick,
    };
    sound.playPickup();
    updateHandBombMesh();
  } else if (target.kind === 'workbench') {
    if (state.fusesLeft <= 0) {
      showToast('桌上沒有剩餘引信了！');
      return;
    }
    enterWorkbench();
  } else if (target.kind === 'periscope') {
    state.mode = 'periscope';
    periscopeOverlay.classList.add('active');
    sound.playClick(600);
  } else if (target.kind === 'wheel') {
    sound.playClick(300);
    if (!shark.alive) {
      triggerEnding('《炸魚之王》', '你一發解決大白鯊，滿載漁獲帥氣開船回家！', '完美凱旋', true);
    } else if (state.emptyFuseKill) {
      triggerEnding('《空引信奇蹟》', '用沒綁炸藥的空引信炸死魚，簡直傳奇。', '神秘成就', true);
    } else {
      triggerEnding('《落跑船長》', '你見好就收（或被鯊魚嚇跑），猛打船舵直接結算！', '主動撤離', true);
    }
  }
}

function dropHeldBomb() {
  if (!state.heldBomb || state.mode !== 'deck') return;
  const b = state.heldBomb;
  // Safely drop on the deck at the player's feet (never accidentally off the boat!)
  const dropX = THREE.MathUtils.clamp(player.pos.x + Math.sin(-player.yaw) * 0.55, -BOAT_HALF_W + 0.4, BOAT_HALF_W - 0.4);
  const dropZ = THREE.MathUtils.clamp(player.pos.z - Math.cos(player.yaw) * 0.55, -BOAT_HALF_L + 0.4, BOAT_HALF_L - 0.4);
  const mesh = createBombMesh(b.packs, b.fuseTotal, b.lit);
  mesh.position.set(dropX, DECK_Y + 0.04, dropZ);
  boatGroup.add(mesh);

  activeBombs.push({
    mesh,
    packs: b.packs,
    fuseTotal: b.fuseTotal,
    fuseLeft: b.fuseLeft,
    lit: b.lit,
    pos: mesh.position.clone(),
    vel: new THREE.Vector3(),
    angVel: new THREE.Vector3(),
    state: 'deck',
    lastTick: b.lastTick,
  });

  state.heldBomb = null;
  state.charging = false;
  state.chargeTime = 0;
  updateHandBombMesh();
  sound.playPickup();
}

function igniteHeldBomb() {
  if (!state.heldBomb || state.heldBomb.lit) return;
  state.heldBomb.lit = true;
  state.heldBomb.lastTick = Math.ceil(state.heldBomb.fuseLeft);
  sound.playFuseTick(false);
  updateHandBombMesh();
  showToast('🔥 引信已點燃！無法熄滅！');
}

function throwHeldBomb() {
  if (!state.heldBomb) return;
  const b = state.heldBomb;
  const power = Math.min(1, state.chargeTime / DEV_CONFIG.maxChargeTime);
  // Weight reduces max throw distance; 10 packs + full charge barely clears danger radius
  const weightPenalty = 1.0 - Math.min(b.packs, 10) * 0.044;
  const speed = (DEV_CONFIG.throwBaseSpeed + power * DEV_CONFIG.throwPowerSpeed) * weightPenalty;

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = Math.max(dir.y, 0.22);
  dir.normalize();

  const startPos = camera.position.clone().add(dir.clone().multiplyScalar(0.8));
  const mesh = createBombMesh(b.packs, b.fuseTotal, b.lit);
  mesh.position.copy(startPos);
  scene.add(mesh);

  const thrownBomb = {
    mesh,
    packs: b.packs,
    fuseTotal: b.fuseTotal,
    fuseLeft: b.fuseLeft,
    lit: b.lit,
    pos: startPos,
    vel: dir.multiplyScalar(speed),
    angVel: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
    state: 'air',
    lastTick: b.lastTick,
  };
  activeBombs.push(thrownBomb);

  if (DEV_CONFIG.autoTrackBomb) {
    state.trackingBomb = thrownBomb;
    state.trackBlastPos = null;
    state.trackYaw = Math.atan2(-dir.x, -dir.z);
    state.trackPitch = 0.35;
    state.trackDist = 5.8;
    trackBadgeEl.classList.remove('hidden');
  }

  sound.playThrow(power);
  state.heldBomb = null;
  state.charging = false;
  state.chargeTime = 0;
  updateHandBombMesh();
}

// ============================================================
// Explosions, Slow-Motion, Boat Shatter & Ragdolls
// ============================================================
function shatterBoat(epicenter) {
  if (!state.boatAlive) return;
  state.boatAlive = false;
  boatGroup.visible = false;
  sound.playBoatShatter();

  // Spawn tons of flying wooden planks & ship parts
  const parts = [
    { geo: new THREE.BoxGeometry(1.6, 0.16, 0.45), mat: woodMat },
    { geo: new THREE.BoxGeometry(0.9, 0.14, 0.35), mat: darkWoodMat },
    { geo: new THREE.BoxGeometry(0.18, 0.9, 0.18), mat: railMat },
    { geo: new THREE.TorusGeometry(0.42, 0.05, 6, 14), mat: woodMat },
  ];
  for (let i = 0; i < 42; i++) {
    const p = parts[i % parts.length];
    const m = new THREE.Mesh(p.geo, p.mat);
    m.position.set(
      (Math.random() - 0.5) * BOAT_HALF_W * 1.8,
      DECK_Y + Math.random() * 0.8,
      (Math.random() - 0.5) * BOAT_HALF_L * 1.8
    );
    const out = m.position.clone().sub(epicenter).normalize();
    scene.add(m);
    debris.push({
      mesh: m,
      vel: new THREE.Vector3(out.x * (8 + Math.random() * 14), 12 + Math.random() * 20, out.z * (8 + Math.random() * 14)),
      angVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
      life: 16,
      buoyant: true,
    });
  }

  // Launch goofy player ragdoll into the stratosphere
  spawnPlayerRagdoll(
    player.pos.clone().add(new THREE.Vector3(0, 0.8, 0)),
    new THREE.Vector3((Math.random() - 0.5) * 10, 22, (Math.random() - 0.5) * 10)
  );
  triggerEnding('《船底開天窗》', '炸藥威力太大或離船太近，整艘小艇炸成滿天木屑！', '慘烈爆笑');
}

function triggerExplosion(pos, packs, heldInHand = false) {
  const isEmpty = packs === 0;
  sound.playExplosion(packs,pos);
  flashScreen(isEmpty ? 0.25 : Math.min(0.95, 0.45 + packs * 0.06));
  state.shakeAmt = isEmpty ? 0.15 : Math.min(1.8, 0.35 + packs * 0.15);

  // Forced slow-motion + micro hit-stop + FOV punch for EVERY explosion!
  if (!isEmpty) {
    state.hitStopTimer = 0.065;
    state.slowmoTimer = DEV_CONFIG.slowmoDuration;
    state.fovPunch = Math.min(20, 7 + packs * 1.4);
    if (DEV_CONFIG.slowmoDuration > 0) slowmoOverlay.classList.add('active');
    const distance=camera.position.distanceTo(pos);
    lens.impact(pos, THREE.MathUtils.clamp((36-distance)/25,0,1));
  }

  // Blast radius
  const radius = isEmpty ? 2.2 : DEV_CONFIG.blastBaseRadius + packs * DEV_CONFIG.blastRadiusPerPack;


  // Inject real traveling radial wave + crater into the sea surface mesh!
  if (!isEmpty) {
    const waveStrength = Math.min(6.5, 1.4 + packs * 0.52);
    waterImpulses.push({
      x: pos.x,
      z: pos.z,
      age: 0,
      strength: waveStrength,
      radius: 4.5 + packs * 1.1,
      speed: 14.0 + packs * 1.15,
      hitBoat: false,
    });
  }

  // Distance-based immediate shockwave kick on the boat hull!
  if (!isEmpty && state.boatAlive) {
    const toBoat = new THREE.Vector3(0 - pos.x, 0, 0 - pos.z);
    const dist = Math.max(2.0, toBoat.length());
    const falloff = Math.min(1.4, (packs * 1.6 + 6.0) / (dist + 3.5));
    if (falloff > 0.08) {
      toBoat.normalize();
      boatPhys.heaveVel += (2.4 + packs * 0.48) * falloff;
      boatPhys.pitchVel += -toBoat.z * (0.65 + packs * 0.14) * falloff;
      boatPhys.rollVel += toBoat.x * (0.75 + packs * 0.16) * falloff;
      sound.playHullCreak(falloff);
    }
  }

  bursts.push(burst(scene,pos,packs));
  if(!isEmpty){
    bursts.push(plume(scene,pos,packs,landing=>{
      spawnWaterRipple(landing.x,landing.z,.48,5.2,1.45,.76);
      sound.playSplash(.68,landing);
    }));
  }
  if(!isEmpty){
    for(const [width,speed,life] of [[.065,18,1.04],[.14,10,1.55]]){
      const ring=new THREE.Mesh(new THREE.RingGeometry(1-width,1,100),
        new THREE.MeshBasicMaterial({color:0xc4ffff,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
      ring.rotation.x=-Math.PI/2;
      ring.position.set(pos.x,.24,pos.z);
      scene.add(ring);
      shockRings.push({mesh:ring,life,maxLife:life,expand:speed+packs});
    }
  }
  // Collect unboxing loot summary for THIS explosion
  const lootBySpecies = { sardine: 0, tuna: 0, sunfish: 0 };
  const lootEggs = [];
  let lootShark = false;
  let lootTotal = 0;

  // Launch fish into slapstick ragdoll!
  for (const f of fishes) {
    if (!f.alive) continue;
    if (touches(f.mesh,pos,radius,f.species)) {
      f.alive = false;
      f.ragdoll = true;
      f.bend = {
        y: 0.45 + Math.random() * 0.42,
        x: 0.25 + Math.random() * 0.35,
        speed: 9 + Math.random() * 8,
        dir: Math.random() < 0.5 ? 1 : -1,
      };
      const out = f.pos.clone().sub(pos).normalize();
      const boost = isEmpty ? 9 : 13 + packs * 1.8;
      f.vel.set(out.x * boost + (Math.random() - 0.5) * 8, Math.sqrt(48*Math.max(0,-f.pos.y)+420) + Math.random() * 12 + packs * 1.4, out.z * boost + (Math.random() - 0.5) * 8);
      f.angVel.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20);
      if (!f.scored) {
        f.scored = true;
        const pts = SPECIES_CONFIG[f.species].score;
        state.fishKilled += 1;
        state.killsBySpecies[f.species] = (state.killsBySpecies[f.species] || 0) + 1;
        state.score += pts;
        lootBySpecies[f.species] = (lootBySpecies[f.species] || 0) + 1;
        lootTotal += pts;
        if (isEmpty) {
          state.emptyFuseKill = true;
          showToast('😲 空引信奇蹟！居然砸暈一條魚！');
        }
      }
    }
  }

  // Easter eggs launch!
  for (const e of easterEggs) {
    if (!e.launched && e.mesh.position.distanceTo(pos) <= radius * 1.25) {
      e.launched = true;
      e.floating = false;
      e.floatPhase = Math.random() * Math.PI * 2;
      e.vel.set((Math.random() - 0.5) * 12, 22 + Math.random() * 10, (Math.random() - 0.5) * 12);
      e.angVel.set(4, 6, 5);
      state.eggsHit.push({ name: e.name, bonus: e.bonus });
      state.score += e.bonus;
      lootEggs.push(e.name);
      lootTotal += e.bonus;
      if (e.type === 'chest') spawnRubberDucks(e.mesh.position.clone());
      else showToast(`🎉 炸飛彩蛋：${e.name}！+$${e.bonus}`);
    }
  }

  // Great White Shark hit check (1 pack at close enough range kills it!)
  if (shark.alive) {
    const sharkDist = shark.pos.distanceTo(pos);
    if (isEmpty && sharkDist <= 9.0) {
      // Empty fuse provokes shark early only if shark attacks are enabled
      if (DEV_CONFIG.sharkAttackEnabled && shark.state === 'patrol') {
        shark.state = 'taunt';
        shark.stateTimer = DEV_CONFIG.sharkTauntDuration;
        sound.playSharkTaunt(shark.pos);
        showToast('🦈 你拿空引信砸怒大白鯊了！');
      }
    } else if (!isEmpty && touches(shark.mesh,pos,radius,'shark')) {
      shark.alive = false;
      shark.ragdoll = true;
      shark.bend = { y: 0.55, x: 0.35, speed: 7.5, dir: Math.random() < 0.5 ? 1 : -1 };
      shark.vel.set((Math.random() - 0.5) * 14, 28, (Math.random() - 0.5) * 14);
      shark.angVel.set(10, 7, 12);
      state.score += SHARK_BOUNTY;
      lootShark = true;
      lootTotal += SHARK_BOUNTY;
      showToast(`🦈💥 一發秒殺大白鯊！+$${SHARK_BOUNTY}（可繼續釣魚）`, 4.0);
    }
  }

  sound.reward(lootTotal);
  // Show unboxing loot popup for this blast!
  showLootPopup(lootBySpecies, lootEggs, lootShark, lootTotal, isEmpty);

  // BIG CATCH bonus juice: extra slow-mo, bigger FOV punch & golden ring!
  const catchCount = Object.values(lootBySpecies).reduce((a, b) => a + b, 0);
  if (!isEmpty && (catchCount >= 12 || lootShark)) {
    state.slowmoTimer = Math.max(state.slowmoTimer, DEV_CONFIG.slowmoDuration + 1.2);
    state.fovPunch = Math.min(24, state.fovPunch + 6);
    const goldRing = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1.0, 72),
      new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    goldRing.rotation.x = -Math.PI / 2;
    goldRing.position.set(pos.x, SEA_Y + 0.34, pos.z);
    scene.add(goldRing);
    shockRings.push({ mesh: goldRing, life: 1.9, maxLife: 1.9, expand: 22 + packs * 1.6 });
  }

  // Push already-floating dead fish outward with the shockwave!
  if (!isEmpty) {
    for (const f of fishes) {
      if (!f.floating) continue;
      const toF = f.pos.clone().sub(pos);
      toF.y = 0;
      const d = toF.length();
      if (d > 0.1 && d < radius * 1.9) {
        const push = (1 - d / (radius * 1.9)) * (6 + packs * 0.9);
        f.vel.addScaledVector(toF.normalize(), push);
      }
    }
  }

  // CHAIN-REACTION! Nearby bombs on table/deck/air/water ignite and go off in rapid domino sequence!
  if (!isEmpty) {
    const chainRadius = Math.max(4.5, radius * 1.15);
    let chained = 0;
    for (const other of activeBombs) {
      const wp = new THREE.Vector3();
      other.mesh.getWorldPosition(wp);
      if (wp.distanceTo(pos) <= chainRadius) {
        other.lit = true;
        other.fuseLeft = Math.min(other.fuseLeft, 0.22 + chained * 0.18 + Math.random() * 0.12);
        other.lastTick = 1;
        if (other.state === 'table' || other.state === 'deck') {
          if (other.mesh.parent) other.mesh.parent.remove(other.mesh);
          other.mesh.position.copy(wp);
          scene.add(other.mesh);
          other.pos.copy(wp);
          other.state = 'air';
          const hop = wp.clone().sub(pos);
          hop.y = 0;
          if (hop.lengthSq() < 0.01) hop.set(Math.random() - 0.5, 0, Math.random() - 0.5);
          hop.normalize();
          other.vel.set(hop.x * (4 + Math.random() * 4), 5 + Math.random() * 4, hop.z * (4 + Math.random() * 4));
          other.angVel.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
        }
        chained++;
      }
    }
    if (chained > 0) {
      showToast(`💥 連環引爆 ×${chained}！快跑！`, 2.6);
    }
  }

  // Self-destruct / Boat shatter checks
  if (heldInHand && !isEmpty) {
    spawnPlayerRagdoll(player.pos.clone(), new THREE.Vector3((Math.random() - 0.5) * 6, 26, (Math.random() - 0.5) * 6));
    shatterBoat(pos);
    triggerEnding('《自爆藝術家》', '引信燒完你還拿在手上，當場原地升天！', '手滑冠軍');
    return;
  }

  // Close blast wrecks the boat!
  const boatDist = new THREE.Vector3(pos.x, DECK_Y, pos.z).distanceTo(new THREE.Vector3(0, DECK_Y, 0));
  if (!isEmpty && state.boatAlive && boatDist < Math.max(3.2, radius * 0.56)) {
    shatterBoat(pos);
  }
}

// ============================================================
// Simulation Update Loop
// ============================================================
let lastTime = performance.now();
let waveTime = 0;
let lastLanding=-1;
let _waterNormalTick = 0;

function updateWater(dt) {
  waveTime += dt;
  waterMat.uniforms.time.value=waveTime;

  // Advance active explosion wave impulses and check delayed impact on boat hull
  for (let i = waterImpulses.length - 1; i >= 0; i--) {
    const imp = waterImpulses[i];
    imp.age += dt;
    const waveFront = imp.age * imp.speed;
    if (!imp.hitBoat && state.boatAlive) {
      const distToBoat = Math.hypot(imp.x, imp.z);
      if (waveFront >= distToBoat - 2.0) {
        imp.hitBoat = true;
        const falloff = Math.max(0.15, Math.min(1.2, imp.strength / (1.5 + distToBoat * 0.08)));
        const dirX = distToBoat > 0.1 ? -imp.x / distToBoat : 0;
        const dirZ = distToBoat > 0.1 ? -imp.z / distToBoat : 1;
        boatPhys.heaveVel += 3.2 * falloff;
        boatPhys.pitchVel += -dirZ * 0.9 * falloff;
        boatPhys.rollVel += dirX * 1.0 * falloff;
        state.shakeAmt = Math.max(state.shakeAmt, 0.25 * falloff);
        sound.playSplash(Math.min(1, 0.4 + falloff * 0.5));
      }
    }
    if (imp.age > 6.5) {
      waterImpulses.splice(i, 1);
    }
  }

  const hasImpulses = waterImpulses.length > 0;
  _waterNormalTick = (_waterNormalTick + 1) & 1;
  if (!hasImpulses && _waterNormalTick === 0) {
    return;
  }

  const posAttr = waterGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    let h =
      Math.sin(x * 0.22 + waveTime * 1.4) * 0.16 +
      Math.cos(z * 0.18 + waveTime * 1.1) * 0.13;

    // Add exaggerated crater + traveling radial waves from explosions
    for (let j = 0; j < waterImpulses.length; j++) {
      const imp = waterImpulses[j];
      const dx = x - imp.x;
      const dz = z - imp.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const fade = Math.exp(-imp.age * 0.65);

      // Deep central crater dropping down then rebounding into a towering mound
      if (dist < imp.radius * 1.4) {
        const cr = Math.cos((dist / (imp.radius * 1.4)) * (Math.PI / 2));
        const rebound = -Math.cos(imp.age * 5.2) * Math.exp(-imp.age * 1.1);
        h += cr * cr * rebound * imp.strength * 1.45;
      }

      // Travelling concentric tsunami ring waves
      const waveFront = imp.age * imp.speed;
      const delta = dist - waveFront;
      if (Math.abs(delta) < 10.0) {
        const env = Math.exp(-(delta * delta) / 14.0);
        h += Math.cos(delta * 0.95) * env * imp.strength * 1.15 * fade;
      }
    }

    posAttr.setY(i, h);
  }
  posAttr.needsUpdate = true;
  waterGeo.computeVertexNormals();
}

function updateBoatPhysics(dt) {
  if (!state.boatAlive) return;
  // Restoring spring + damping for heave, pitch, roll
  const kHeave = 14.0;
  const dHeave = 3.2;
  boatPhys.heaveVel += (-boatPhys.heaveY * kHeave - boatPhys.heaveVel * dHeave) * dt;
  boatPhys.heaveY += boatPhys.heaveVel * dt;

  const kRot = 10.5;
  const dRot = 2.6;
  boatPhys.pitchVel += (-boatPhys.pitch * kRot - boatPhys.pitchVel * dRot) * dt;
  boatPhys.pitch += boatPhys.pitchVel * dt;

  boatPhys.rollVel += (-boatPhys.roll * kRot - boatPhys.rollVel * dRot) * dt;
  boatPhys.roll += boatPhys.rollVel * dt;

  // Apply gentle ambient sea bob + explosion heave/tilt
  const idleHeave = Math.sin(waveTime * 1.25) * 0.06;
  boatGroup.position.y = idleHeave + THREE.MathUtils.clamp(boatPhys.heaveY, -1.8, 3.2);
  boatGroup.rotation.z = Math.sin(waveTime * 1.1) * 0.015 + THREE.MathUtils.clamp(boatPhys.roll, -0.45, 0.45);
  boatGroup.rotation.x = Math.cos(waveTime * 0.85) * 0.012 + THREE.MathUtils.clamp(boatPhys.pitch, -0.38, 0.38);
}

// Invisible boat hull collider so dead fish, shark & eggs bounce off and never clip into the ship!
function bounceOffBoatHull(pos, vel, radius = 0.6, horizontalOnly = false) {
  if (!state.boatAlive) return;
  const minX = -BOAT_HALF_W - radius;
  const maxX = BOAT_HALF_W + radius;
  const minZ = -BOAT_HALF_L - 1.35 - radius; // Covers pointed bow
  const maxZ = BOAT_HALF_L + radius;
  const minY = DECK_Y - 1.35 - radius * 0.45;
  const maxY = horizontalOnly ? DECK_Y + 2.0 : DECK_Y - 0.05;

  if (pos.x <= minX || pos.x >= maxX || pos.z <= minZ || pos.z >= maxZ) return;
  if (pos.y <= minY || pos.y >= maxY) return;

  const dL = pos.x - minX;
  const dR = maxX - pos.x;
  const dF = pos.z - minZ;
  const dB = maxZ - pos.z;
  const dBot = horizontalOnly ? Infinity : pos.y - minY;

  const m = Math.min(dL, dR, dF, dB, dBot);
  const bounce = 0.55;
  if (m === dL) {
    pos.x = minX;
    if (vel.x > 0) vel.x = -vel.x * bounce;
    vel.x -= 0.25;
  } else if (m === dR) {
    pos.x = maxX;
    if (vel.x < 0) vel.x = -vel.x * bounce;
    vel.x += 0.25;
  } else if (m === dF) {
    pos.z = minZ;
    if (vel.z > 0) vel.z = -vel.z * bounce;
    vel.z -= 0.25;
  } else if (m === dB) {
    pos.z = maxZ;
    if (vel.z < 0) vel.z = -vel.z * bounce;
    vel.z += 0.25;
  } else {
    pos.y = minY;
    if (vel.y > 0) vel.y = -vel.y * bounce;
  }
}

const _fishTmpLook = new THREE.Vector3();

function spawnWaterRipple(x, z, innerR = 0.28, expand = 3.2, life = 1.15, opacity = 0.62) {
  if (shockRings.length >= 36) return;
  const geo = new THREE.RingGeometry(innerR, innerR + 0.14, 24);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf4fcff,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, SEA_Y + 0.04, z);
  scene.add(mesh);
  shockRings.push({ mesh, life, maxLife: life, expand, baseOpacity: opacity });
}

const FISH_WATER_PHYS = {
  sardine: { entryY: 0.30, dragY: 0.04, dragXZ: 0.14, dragAng: 0.10, buoyancy: 8.6, maxDepth: 1.5, rollRate: 2.8, wobble: 0.0, bubbles: 2 },
  tuna:    { entryY: 0.45, dragY: 0.09, dragXZ: 0.22, dragAng: 0.16, buoyancy: 5.2, maxDepth: 3.2, rollRate: 1.8, wobble: 0.25, bubbles: 4 },
  sunfish: { entryY: 0.58, dragY: 0.16, dragXZ: 0.34, dragAng: 0.28, buoyancy: 3.0, maxDepth: 5.2, rollRate: 0.95, wobble: 0.65, bubbles: 7 },
};

function spawnSplashBubbles(pos, count, scale = 1.0) {
  for (let i = 0; i < count; i++) {
    if (debris.length >= 195) break;
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    const s = (0.45 + Math.random() * 0.75) * scale;
    b.scale.setScalar(s);
    b.position.set(
      pos.x + (Math.random() - 0.5) * 0.55 * scale,
      Math.min(SEA_Y - 0.08, pos.y + (Math.random() - 0.5) * 0.25),
      pos.z + (Math.random() - 0.5) * 0.55 * scale
    );
    scene.add(b);
    debris.push({
      mesh: b,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 1.1,
        1.6 + Math.random() * 2.2,
        (Math.random() - 0.5) * 1.1
      ),
      angVel: new THREE.Vector3(),
      life: 0.35 + Math.random() * 0.45,
      buoyant: false,
      noGravity: true,
    });
  }
}

function fishBodyRadius(species) {
  return species === 'sunfish' ? 1.55 : species === 'tuna' ? 0.95 : 0.45;
}

function updateFish(dt) {
  const count = fishes.length;
  const maxStepDt = Math.min(dt, 0.05);

  for (let i = 0; i < count; i++) {
    const f = fishes[i];
    if (f.ragdoll) {
      const hullPad = f.species === 'sunfish' ? 1.55 : f.species === 'tuna' ? 0.95 : 0.55;
      if (f.floating) {
        // Bob visibly on the sea surface (belly-up / tilted sideways) so players see tons of dead fish!
        const bob = Math.sin(waveTime * 2.1 + f.floatPhase) * 0.09;
        f.pos.y = THREE.MathUtils.lerp(f.pos.y, SEA_Y + 0.08 + bob, Math.min(1, 3.8 * dt));
        f.pos.x += f.vel.x * dt;
        f.pos.z += f.vel.z * dt;
        f.vel.x *= Math.pow(0.28, dt);
        f.vel.z *= Math.pow(0.28, dt);
        bounceOffBoatHull(f.pos, f.vel, hullPad, true);
        f.mesh.rotation.z = THREE.MathUtils.lerp(f.mesh.rotation.z, f.floatRoll, Math.min(1, 3.0 * dt));
        f.mesh.rotation.x = THREE.MathUtils.lerp(f.mesh.rotation.x, Math.sin(waveTime * 1.4 + f.floatPhase) * 0.08, Math.min(1, 3.0 * dt));
        f.mesh.position.copy(f.pos);
        poseSwimmer(f.mesh, 'float', waveTime, f.phase, dt, f.bend);
        continue;
      }

      if (f.submerged) {
        // Species-tuned fake water physics: sardines pop up fast, sunfish plunge deep & wobble slowly!
        const wp = FISH_WATER_PHYS[f.species] || FISH_WATER_PHYS.tuna;
        const dragY = Math.pow(wp.dragY, dt);
        const dragXZ = Math.pow(wp.dragXZ, dt);
        const dragAng = Math.pow(wp.dragAng, dt);
        f.vel.y = f.vel.y * dragY + wp.buoyancy * dt;
        f.vel.x *= dragXZ;
        f.vel.z *= dragXZ;
        if (wp.wobble > 0) {
          // Gentle falling-leaf / heavy-slab sway while rising
          f.vel.x += Math.sin(waveTime * 2.3 + f.floatPhase) * wp.wobble * dt;
          f.vel.z += Math.cos(waveTime * 1.9 + f.floatPhase) * wp.wobble * dt;
        }
        f.angVel.multiplyScalar(dragAng);
        f.pos.addScaledVector(f.vel, dt);
        if (f.pos.y < SEA_Y - wp.maxDepth) {
          f.pos.y = SEA_Y - wp.maxDepth;
          if (f.vel.y < 0) f.vel.y *= 0.2;
        }
        // Subtle bubble trail while plunging fast underwater
        if (f.vel.y < -0.9 && Math.random() < (f.species === 'sunfish' ? 10 : 5) * dt) {
          spawnSplashBubbles(f.pos, 1, f.species === 'sunfish' ? 1.25 : f.species === 'tuna' ? 0.9 : 0.65);
        }
        bounceOffBoatHull(f.pos, f.vel, hullPad, false);
        f.mesh.rotation.x += f.angVel.x * dt;
        f.mesh.rotation.y += f.angVel.y * dt;
        f.mesh.rotation.z = THREE.MathUtils.lerp(f.mesh.rotation.z, f.floatRoll, Math.min(1, wp.rollRate * dt));
        f.mesh.rotation.x = THREE.MathUtils.lerp(f.mesh.rotation.x, 0, Math.min(1, wp.rollRate * 0.85 * dt));
        f.mesh.position.copy(f.pos);
        poseSwimmer(f.mesh, 'float', waveTime, f.phase, dt, f.bend);
        if (f.vel.y >= 0 && f.pos.y >= SEA_Y - 0.08) {
          f.floating = true;
          f.vel.y = 0;
          const ripScale = f.species === 'sunfish' ? 1.55 : f.species === 'tuna' ? 1.0 : 0.65;
          spawnWaterRipple(f.pos.x, f.pos.z, 0.22 * ripScale, 2.2 * ripScale, 0.95, 0.42);
        }
        continue;
      }

      f.vel.y -= 24 * dt;
      f.pos.addScaledVector(f.vel, dt);
      f.mesh.rotation.x += f.angVel.x * dt;
      f.mesh.rotation.y += f.angVel.y * dt;
      f.mesh.rotation.z += f.angVel.z * dt;
      poseSwimmer(f.mesh, 'blast', waveTime, f.phase, dt, f.bend);

      // Bounce off invisible underside & sides of the boat hull!
      if (f.pos.y < DECK_Y - 0.05) {
        bounceOffBoatHull(f.pos, f.vel, hullPad, false);
      }

      // Chance to land & pile up inside the boat!
      if (
        state.boatAlive &&
        f.vel.y < 0 &&
        Math.abs(f.pos.x) < BOAT_HALF_W - 0.3 &&
        Math.abs(f.pos.z) < BOAT_HALF_L - 0.3 &&
        f.pos.y <= DECK_Y + 0.22 &&
        f.pos.y >= DECK_Y - 0.6
      ) {
        f.pos.y = DECK_Y + 0.22;
        f.vel.multiplyScalar(0.2);
        f.angVel.multiplyScalar(0.2);
      } else if (f.pos.y <= SEA_Y + 0.05 && f.vel.y <= 1.2) {
        // Enter the water smoothly instead of bouncing off a hard floor!
        const wp = FISH_WATER_PHYS[f.species] || FISH_WATER_PHYS.tuna;
        f.submerged = true;
        if(f.pos.y>-.95 && waveTime>lastLanding+.12){
          lastLanding=waveTime;
          sound.playSplash(f.species === 'sunfish' ? 0.55 : f.species === 'tuna' ? 0.36 : 0.22,f.pos);
          bursts.push(burst(scene,f.pos,0,true));
        }
        spawnSplashBubbles(f.pos, wp.bubbles, f.species === 'sunfish' ? 1.5 : f.species === 'tuna' ? 1.0 : 0.7);
        const ripScale = f.species === 'sunfish' ? 1.8 : f.species === 'tuna' ? 1.15 : 0.72;
        spawnWaterRipple(f.pos.x, f.pos.z, 0.26 * ripScale, 3.6 * ripScale, 1.15, f.species === 'sunfish' ? 0.72 : 0.55);
        f.floatPhase = Math.random() * Math.PI * 2;
        f.floatRoll = (Math.random() < 0.5 ? 1 : -1) * (Math.PI * 0.52 + (Math.random() - 0.5) * 0.45);
        if (f.bend) f.bend.floatSign = Math.sin(f.floatRoll) >= 0 ? 1 : -1;
        f.vel.y *= wp.entryY;
        f.vel.x *= 0.65;
        f.vel.z *= 0.65;
        f.angVel.multiplyScalar(0.55);
      }
      f.mesh.position.copy(f.pos);
      continue;
    }

    // Zero-GC Boids schooling behavior with stronger inverse-square separation & cross-species avoidance
    const cfg = SPECIES_CONFIG[f.species];
    const rF = fishBodyRadius(f.species);
    const neighborDist = Math.min(12, 7.5 + cfg.scale);
    const neighborDistSq = neighborDist * neighborDist;
    const fx = f.pos.x, fy = f.pos.y, fz = f.pos.z;

    let alignX = 0, alignY = 0, alignZ = 0;
    let cohX = 0, cohY = 0, cohZ = 0;
    let sepX = 0, sepY = 0, sepZ = 0;
    let neighbors = 0;

    for (let j = 0; j < count; j++) {
      if (j === i) continue;
      const o = fishes[j];
      if (o.ragdoll) continue;

      const dx = fx - o.pos.x;
      const dy = fy - o.pos.y;
      const dz = fz - o.pos.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq <= 0.0001) continue;

      const sameSpecies = o.species === f.species;
      const rO = sameSpecies ? rF : fishBodyRadius(o.species);
      const sepDist = Math.min(9.5, (rF + rO) * 2.35 + (sameSpecies ? 0.55 * cfg.scale : 0.6));
      const sepDistSq = sepDist * sepDist;

      if (dSq < sepDistSq) {
        const d = Math.sqrt(dSq);
        // Stronger inverse-square push as fish get close so they peel apart smoothly instead of overlapping
        const inv = Math.min(6.0, 1.0 / (d * d));
        const nx = dx / d;
        const ny = dy / d;
        const nz = dz / d;
        const weight = sameSpecies ? inv : inv * 1.4;
        sepX += nx * weight;
        sepY += ny * weight * 0.55;
        sepZ += nz * weight;
      }

      if (sameSpecies && dSq < neighborDistSq) {
        alignX += o.vel.x;
        alignY += o.vel.y;
        alignZ += o.vel.z;
        cohX += o.pos.x;
        cohY += o.pos.y;
        cohZ += o.pos.z;
        neighbors++;
      }
    }

    if (neighbors > 0) {
      const aLen = Math.hypot(alignX, alignY, alignZ);
      if (aLen > 0.001) {
        const aScale = cfg.speed / aLen;
        f.vel.x += (alignX * aScale - f.vel.x) * 1.45 * dt;
        f.vel.y += (alignY * aScale - f.vel.y) * 1.45 * dt;
        f.vel.z += (alignZ * aScale - f.vel.z) * 1.45 * dt;
      }
      const cDx = cohX / neighbors - fx;
      const cDy = cohY / neighbors - fy;
      const cDz = cohZ / neighbors - fz;
      const cLen = Math.hypot(cDx, cDy, cDz);
      if (cLen > 0.001) {
        const cScale = (cfg.speed * 0.52) / cLen;
        f.vel.x += cDx * cScale * 0.9 * dt;
        f.vel.y += cDy * cScale * 0.9 * dt;
        f.vel.z += cDz * cScale * 0.9 * dt;
      }
    }

    if (sepX !== 0 || sepY !== 0 || sepZ !== 0) {
      f.vel.x += sepX * 6.8 * dt;
      f.vel.y += sepY * 6.8 * dt;
      f.vel.z += sepZ * 6.8 * dt;
    }

    // Gentle pull toward patrol area around the boat
    const midY = (cfg.depthMin + cfg.depthMax) * 0.5;
    const tcX = -fx;
    const tcY = midY - fy;
    const tcZ = -12 - fz;
    const tcLen = Math.hypot(tcX, tcY, tcZ);
    if (tcLen > 16) {
      const pull = (4.2 * dt) / tcLen;
      f.vel.x += tcX * pull;
      f.vel.y += tcY * pull;
      f.vel.z += tcZ * pull;
    }
    if (f.pos.y > cfg.depthMax) f.vel.y -= 6 * dt;
    if (f.pos.y < cfg.depthMin) f.vel.y += 6 * dt;

    // Panicked burst away when a bomb splashes nearby!
    let speedMul = 1.0;
    let tailRate = 8 / cfg.scale;
    if (f.spookTimer > 0) {
      f.spookTimer -= dt;
      speedMul = 2.45;
      tailRate *= 2.3;
      if (f.spookDir) f.vel.addScaledVector(f.spookDir, 18 * dt);
    }

    const vLen = Math.hypot(f.vel.x, f.vel.y, f.vel.z) || 1;
    const vScale = (cfg.speed * speedMul) / vLen;
    f.vel.x *= vScale;
    f.vel.y = THREE.MathUtils.clamp(f.vel.y * vScale, -cfg.speed * 0.28 * speedMul, cfg.speed * 0.28 * speedMul);
    f.vel.z *= vScale;
    f.pos.addScaledVector(f.vel, dt);
    if (f.pos.y > cfg.depthMax || f.pos.y < cfg.depthMin) {
      f.pos.y = THREE.MathUtils.clamp(f.pos.y, cfg.depthMin, cfg.depthMax);
      f.vel.y *= -0.6;
    }
    f.mesh.position.copy(f.pos);
    _fishTmpLook.set(f.pos.x + f.vel.x, f.pos.y + f.vel.y, f.pos.z + f.vel.z);
    f.mesh.lookAt(_fishTmpLook);
    poseSwimmer(f.mesh, 'swim', waveTime * tailRate, f.phase, dt);
  }

  // Pairwise soft minimum-distance resolution (alive fish + floating dead fish) to eliminate heavy overlap
  const pushFactor = Math.min(1, 7.5 * maxStepDt);
  for (let i = 0; i < count; i++) {
    const a = fishes[i];
    const aAlive = !a.ragdoll;
    const aFloat = a.ragdoll && a.floating;
    if (!aAlive && !aFloat) continue;
    const rA = fishBodyRadius(a.species);

    for (let j = i + 1; j < count; j++) {
      const b = fishes[j];
      const bAlive = !b.ragdoll;
      const bFloat = b.ragdoll && b.floating;
      if (aAlive !== bAlive || aFloat !== bFloat) continue;

      const rB = fishBodyRadius(b.species);
      const minDist = (rA + rB) * (aFloat ? 1.12 : 1.05);
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const dy = aFloat ? 0 : b.pos.y - a.pos.y;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq >= minDist * minDist) continue;

      let nx = 1, ny = 0, nz = 0;
      let d = 0;
      if (dSq > 0.00001) {
        d = Math.sqrt(dSq);
        nx = dx / d;
        ny = dy / d;
        nz = dz / d;
      } else {
        const ang = (i * 1.618 + j * 2.399) % (Math.PI * 2);
        nx = Math.cos(ang);
        nz = Math.sin(ang);
      }
      const overlap = (minDist - d) * 0.5 * pushFactor;
      a.pos.x -= nx * overlap;
      a.pos.z -= nz * overlap;
      b.pos.x += nx * overlap;
      b.pos.z += nz * overlap;
      if (aAlive) {
        const cfgA = SPECIES_CONFIG[a.species];
        const cfgB = SPECIES_CONFIG[b.species];
        a.pos.y = THREE.MathUtils.clamp(a.pos.y - ny * overlap * 0.45, cfgA.depthMin, cfgA.depthMax);
        b.pos.y = THREE.MathUtils.clamp(b.pos.y + ny * overlap * 0.45, cfgB.depthMin, cfgB.depthMax);
      } else {
        // Keep pushed floating dead fish outside the boat hull
        bounceOffBoatHull(a.pos, a.vel, rA + 0.1, true);
        bounceOffBoatHull(b.pos, b.vel, rB + 0.1, true);
      }
      a.mesh.position.copy(a.pos);
      b.mesh.position.copy(b.pos);
    }
  }
}

function updateShark(dt) {
  if (!shark.mesh) return;
  if (shark.ragdoll) {
    if (shark.floating) {
      // Massive Great White trophy bobs belly-up on the sea surface!
      const bob = Math.sin(waveTime * 1.4) * 0.14;
      shark.pos.y = THREE.MathUtils.lerp(shark.pos.y, SEA_Y + 0.12 + bob, Math.min(1, 3.0 * dt));
      shark.pos.x += shark.vel.x * dt;
      shark.pos.z += shark.vel.z * dt;
      shark.vel.x *= Math.pow(0.32, dt);
      shark.vel.z *= Math.pow(0.32, dt);
      bounceOffBoatHull(shark.pos, shark.vel, 2.2, true);
      shark.mesh.rotation.z = THREE.MathUtils.lerp(shark.mesh.rotation.z, shark.floatRoll, Math.min(1, 2.5 * dt));
      shark.mesh.rotation.x = THREE.MathUtils.lerp(shark.mesh.rotation.x, Math.sin(waveTime * 1.1) * 0.06, Math.min(1, 2.5 * dt));
      shark.mesh.position.copy(shark.pos);
      poseSwimmer(shark.mesh, 'float', waveTime, 0, dt, shark.bend);
      return;
    }
    shark.vel.y -= 18 * dt;
    shark.pos.addScaledVector(shark.vel, dt);
    bounceOffBoatHull(shark.pos, shark.vel, 2.0, false);
    shark.mesh.position.copy(shark.pos);
    shark.mesh.rotation.x += shark.angVel.x * dt;
    shark.mesh.rotation.y += shark.angVel.y * dt;
    shark.mesh.rotation.z += shark.angVel.z * dt;
    poseSwimmer(shark.mesh, 'blast', waveTime, 0, dt, shark.bend);
    if (shark.pos.y <= SEA_Y + 0.1 && shark.vel.y <= 0.8) {
      shark.floating = true;
      shark.floatRoll = (Math.random() < 0.5 ? 1 : -1) * Math.PI * 0.54;
      if (shark.bend) shark.bend.floatSign = Math.sin(shark.floatRoll) >= 0 ? 1 : -1;
      shark.vel.y = 0;
      bursts.push(burst(scene, new THREE.Vector3(shark.pos.x, SEA_Y, shark.pos.z), 3, true));
      sound.playSplash(1.0,shark.pos);
    }
    return;
  }

  // If shark attack is disabled, keep patrolling peacefully!
  if (!DEV_CONFIG.sharkAttackEnabled && (shark.state === 'taunt' || shark.state === 'lunge')) {
    shark.state = 'patrol';
    shark.stateTimer = 14.0;
  }

  if (shark.state === 'patrol') {
    if (DEV_CONFIG.sharkAttackEnabled) shark.stateTimer -= dt;
    poseSwimmer(shark.mesh, 'swim', waveTime * 4.2, 0, dt);
    shark.orbitAngle += dt * 0.48;
    // Actively weaves in & out
    const r = 11 + Math.sin(shark.orbitAngle * 2.4) * 8.5;
    const target = new THREE.Vector3(
      Math.cos(shark.orbitAngle) * r,
      -7.4 + Math.sin(shark.orbitAngle * 1.9) * 2.3,
      -6 + Math.sin(shark.orbitAngle) * r
    );
    const dir = target.sub(shark.pos).normalize();
    shark.vel.lerp(dir.multiplyScalar(8.5), 2.8 * dt);
    shark.pos.addScaledVector(shark.vel, dt);
    shark.mesh.position.copy(shark.pos);
    shark.mesh.lookAt(shark.pos.clone().add(shark.vel));

    if (DEV_CONFIG.sharkAttackEnabled && shark.stateTimer <= 0 && state.phase === 'playing') {
      shark.state = 'taunt';
      shark.stateTimer = DEV_CONFIG.sharkTauntDuration;
      sound.playSharkTaunt(shark.pos);
      showToast('⚠️ 大白鯊跳出水面挑釁你！快炸牠！', 3.2);
      // Spawn dramatic breach splash ring at shark position
      const breachRing = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 2.2, 24),
        new THREE.MeshBasicMaterial({ color: 0xe6faff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
      );
      breachRing.rotation.x = -Math.PI / 2;
      breachRing.position.set(shark.pos.x, SEA_Y + 0.16, shark.pos.z);
      scene.add(breachRing);
      shockRings.push({ mesh: breachRing, life: 1.5, maxLife: 1.5, expand: 4.5 });
      sound.playSplash(0.95,shark.pos);
    }
  } else if (shark.state === 'taunt') {
    shark.stateTimer -= dt;
    // Leaps dramatically out of the water and circles close
    const a = shark.stateTimer * 0.9;
    const dist = 10.5;
    const target = new THREE.Vector3(
      Math.sin(a) * dist,
      Math.sin(shark.stateTimer * 2.8) * 3.8 + 0.5,
      -dist * Math.cos(a)
    );
    shark.pos.lerp(target, 3.0 * dt);
    shark.mesh.position.copy(shark.pos);
    shark.mesh.lookAt(player.pos);
    shark.mesh.rotation.z += Math.sin(waveTime * 10) * 0.14;

    if (shark.stateTimer <= 0 && state.phase === 'playing') {
      shark.state = 'lunge';
      sound.playSharkBite();
    }
  } else if (shark.state === 'lunge') {
    const dir = player.pos.clone().sub(shark.pos).normalize();
    shark.pos.addScaledVector(dir, 26 * dt);
    shark.mesh.position.copy(shark.pos);
    shark.mesh.lookAt(player.pos);
    if (shark.pos.distanceTo(player.pos) < 2.2) {
      spawnPlayerRagdoll(player.pos.clone(), new THREE.Vector3(0, 18, 8));
      triggerEnding('《鯊魚外送員》', '大白鯊沒被一發炸死，直接衝上船把你一口吞了！', '慘遭吞食');
    }
  }
}

const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.72 });
const bubbleGeo = new THREE.SphereGeometry(0.11, 6, 6);
const sparkParticleGeo = new THREE.SphereGeometry(0.008, 5, 4);
const sparkMats = [
  new THREE.MeshBasicMaterial({ color: 0xffb540 }),
  new THREE.MeshBasicMaterial({ color: 0xffe45e }),
  new THREE.MeshBasicMaterial({ color: 0xff7b1a }),
];

function emitFuseSparks(worldPos, count = 3, spread = 2.4) {
  for (let s = 0; s < count; s++) {
    const mat = sparkMats[Math.floor(Math.random() * sparkMats.length)];
    const p = new THREE.Mesh(sparkParticleGeo, mat);
    p.position.copy(worldPos);
    p.scale.set(.38,2.45,.38);
    scene.add(p);
    debris.push({
      mesh: p,
      ember: true,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * spread * 2,
        0.55 + Math.random() * spread * .7,
        (Math.random() - 0.5) * spread * 2
      ),
      angVel: new THREE.Vector3(),
      life: 0.08 + Math.random() * 0.12,
      buoyant: false,
    });
  }
}

// A small reusable pool keeps smoke independent of the underwater bubble culling.
const smokeCanvas=document.createElement('canvas');
smokeCanvas.width=smokeCanvas.height=64;
const smokeBrush=smokeCanvas.getContext('2d');
const smokeGradient=smokeBrush.createRadialGradient(32,32,0,32,32,32);
smokeGradient.addColorStop(0,'#e7e2d8');
smokeGradient.addColorStop(1,'#abb6c000');
smokeBrush.fillStyle=smokeGradient;
smokeBrush.fillRect(0,0,64,64);
const smokeTexture=new THREE.CanvasTexture(smokeCanvas);
const smokePool=Array.from({length:42},()=>{
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
    map:smokeTexture,transparent:true,depthWrite:false
  }));
  sprite.visible=false;
  sprite.renderOrder=7;
  scene.add(sprite);
  return sprite;
});
let nextPuff=0;
function driftSmoke(dt){
  for(const puff of smokePool){
    if(!puff.visible)continue;
    const age=puff.userData.age+=dt;
    puff.position.y+=dt*.48;
    puff.position.x+=dt*(.12+.09*Math.sin(age*9+puff.id));
    puff.scale.setScalar(.024+age*.135);
    puff.material.opacity=.26*Math.max(0,1-age/.78);
    puff.visible=age<.78;
  }
}
const emberUp=new THREE.Vector3(0,1,0);
const emberDirection=new THREE.Vector3();

function updateFuseVisuals(bombMesh, fuseLeft, fuseTotal, isUnderwater = false) {
  if (!bombMesh) return;
  const ratio = THREE.MathUtils.clamp(fuseLeft / fuseTotal, 0, 1);
  const curve = bombMesh.userData.fuseCurve;
  const tubularSegs = bombMesh.userData.fuseTubularSegs ?? 48;
  const radialSegs = bombMesh.userData.fuseRadialSegs ?? 10;
  const baseY = bombMesh.userData.fuseBaseY ?? 0.3;

  // Actually shorten the TubeGeometry along the curve (no squishing/scaling!)
  const rope = bombMesh.getObjectByName('fuseRope');
  if (rope) {
    rope.scale.setScalar(1);
    const fuseMesh = rope.getObjectByName('fuseMesh');
    if (fuseMesh && fuseMesh.geometry) {
      const visibleSegs = Math.max(0, Math.round(ratio * tubularSegs));
      fuseMesh.geometry.setDrawRange(0, visibleSegs * radialSegs * 6);
    }
    const endCap = rope.getObjectByName('fuseCap');
    if (endCap) endCap.visible = false;
    const charTip = rope.getObjectByName('fuseChar');
    if (charTip && curve) {
      charTip.visible = ratio > 0.01;
      charTip.position.copy(curve.getPointAt(ratio));
    }
  }

  const spark = bombMesh.getObjectByName('spark');
  if (spark) {
    spark.visible = true;
    if (curve) {
      const tip = curve.getPointAt(ratio);
      spark.position.set(tip.x, baseY + tip.y, tip.z);
    }
    const urgent = fuseLeft < 1.2 ? 1.35 : 1.0;
    const flicker = .95 + .1 * Math.sin(waveTime * 38);
    spark.scale.setScalar(flicker * (bombMesh === handBombMesh ? .24 : urgent));
    spark.rotation.x += Math.random() * 0.8;
    spark.rotation.y += Math.random() * 0.8;
    spark.rotation.z += Math.random() * 0.8;


    if (!isUnderwater) {
      const worldTip = new THREE.Vector3();
      spark.getWorldPosition(worldTip);
      if(!fuseLight.intensity || bombMesh===handBombMesh){
        fuseLight.position.copy(worldTip);
        fuseLight.intensity = .026 * flicker * urgent;
      }
      if(waveTime >= (bombMesh.userData.sparkTime || 0)){
        bombMesh.userData.sparkTime=waveTime+.024;
        emitFuseSparks(worldTip, fuseLeft<1.2 ? 4 : 2, urgent);
      }
      if(waveTime >= (bombMesh.userData.smokeTime || 0)){
        bombMesh.userData.smokeTime=waveTime+.052;
        const puff=smokePool[nextPuff++ % smokePool.length];
        puff.visible=true;
        puff.position.copy(worldTip);
        puff.userData.age=0;
      }

    }
  }
}

function updateBombs(dt) {
  fuseLight.intensity=0;
  driftSmoke(dt);
  // Held bomb countdown
  if (state.heldBomb && state.heldBomb.lit) {
    state.heldBomb.fuseLeft -= dt;
    const t = Math.ceil(state.heldBomb.fuseLeft);
    if (t < state.heldBomb.lastTick && t >= 0) {
      state.heldBomb.lastTick = t;
      sound.playFuseTick(state.heldBomb.fuseLeft < 1.8);
    }
    if (handBombMesh) {
      updateFuseVisuals(handBombMesh, state.heldBomb.fuseLeft, state.heldBomb.fuseTotal, false);
    }
    if (state.heldBomb.fuseLeft <= 0) {
      const p = player.pos.clone();
      const packs = state.heldBomb.packs;
      state.heldBomb = null;
      state.charging = false;
      state.chargeTime = 0;
      updateHandBombMesh();
      triggerExplosion(p, packs, true);
    }
  }

  // World bombs
  for (let i = activeBombs.length - 1; i >= 0; i--) {
    const b = activeBombs[i];
    if (b.lit) {
      b.fuseLeft -= dt;
      const t = Math.ceil(b.fuseLeft);
      if (t < b.lastTick && t >= 0) {
        b.lastTick = t;
        sound.playFuseTick(b.fuseLeft < 1.8,b.pos);
      }
      updateFuseVisuals(b.mesh, b.fuseLeft, b.fuseTotal, b.state === 'water');
    }

    if (b.state === 'air') {
      b.vel.y -= 18 * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.angVel.x * dt;
      b.mesh.rotation.y += b.angVel.y * dt;
      if (b.pos.y <= SEA_Y) {
        b.state = 'water';
        sound.playSplash(Math.min(1, 0.3 + b.packs * 0.1),b.pos);
        bursts.push(burst(scene,b.pos,b.packs,true));
        spookFishNear(b.pos, 13 + b.packs * 1.4, 2.2);
        // Visible entry splash ring so players see exact splashdown spot!
        const entryRing = new THREE.Mesh(
          new THREE.RingGeometry(0.28, 0.65, 18),
          new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
        );
        entryRing.rotation.x = -Math.PI / 2;
        entryRing.position.set(b.pos.x, SEA_Y + 0.14, b.pos.z);
        scene.add(entryRing);
        shockRings.push({ mesh: entryRing, life: 1.0, maxLife: 1.0, expand: 2.2 + b.packs * 0.35 });
      }
    } else if (b.state === 'water') {
      // Heavier bombs sink much faster!
      const sinkRate = b.packs === 0 ? 0.35 : DEV_CONFIG.sinkBaseRate + b.packs * DEV_CONFIG.sinkPerPack;
      const drag=Math.pow(.94,60*dt);
      b.vel.x *= drag;
      b.vel.z *= drag;
      b.vel.y = THREE.MathUtils.lerp(b.vel.y, -sinkRate, 4.0 * dt);
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y < SEABED_Y + 0.3) b.pos.y = SEABED_Y + 0.3;

      // Underwater burning fuse bubble trail + pulsing danger glow!
      if (b.lit) {
        if (!b.uwGlow) {
          b.uwGlow = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 10, 8),
            new THREE.MeshBasicMaterial({ color: 0xff6b1a, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
          );
          b.mesh.add(b.uwGlow);
        }
        const urgency = b.fuseLeft < 1.5 ? 24 : 9;
        const pulse = 0.8 + Math.sin(waveTime * urgency) * 0.45;
        b.uwGlow.scale.setScalar(pulse * (1 + b.packs * 0.08));
        b.uwGlow.material.color.setHex(b.fuseLeft < 1.0 ? 0xff2200 : 0xff7b1a);
        b.uwGlow.material.opacity = b.fuseLeft < 1.0 ? 0.65 : 0.38;
      }
      if (b.lit && Math.random() < 0.55) {
        const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
        bubble.position.set(
          b.pos.x + (Math.random() - 0.5) * 0.25,
          b.pos.y + 0.25,
          b.pos.z + (Math.random() - 0.5) * 0.25
        );
        scene.add(bubble);
        debris.push({
          mesh: bubble,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 3.8 + Math.random() * 1.8, (Math.random() - 0.5) * 0.6),
          angVel: new THREE.Vector3(),
          life: 1.2,
          buoyant: false,
          noGravity: true,
        });
      }
    }

    if (b.state === 'air' || b.state === 'water') {
      b.mesh.position.copy(b.pos);
    }

    if (b.lit && b.fuseLeft <= 0) {
      const blastPos = new THREE.Vector3();
      b.mesh.getWorldPosition(blastPos);
      if (state.trackingBomb === b) {
        state.trackingBomb = null;
        state.trackBlastPos = blastPos.clone();
        state.trackDist = Math.max(14, 12 + b.packs * 2.15);
        state.trackPitch = Math.max(0.43, state.trackPitch);
      }
      if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
      activeBombs.splice(i, 1);
      triggerExplosion(blastPos, b.packs, false);
    }
  }
}

function removeRing(mesh){
  scene.remove(mesh);
  mesh.geometry.dispose();
  mesh.material.dispose();
}

function updateEffects(dt) {
  for(let i=bursts.length-1;i>=0;i--){
    if(!bursts[i].tick(dt)){
      bursts[i].dispose();
      bursts.splice(i,1);
    }
  }
  for (let i = shockRings.length - 1; i >= 0; i--) {
    const r = shockRings[i];
    r.life -= dt;
    const t = 1 - r.life / r.maxLife;
    const ease = 1 - Math.pow(1 - t, 3);
    r.mesh.scale.setScalar(1 + ease * r.expand);
    r.mesh.material.opacity = Math.max(0, (r.baseOpacity ?? 0.9) * (1 - t));
    if (r.life <= 0) {
      removeRing(r.mesh);
      shockRings.splice(i, 1);
    }
  }

  const MAX_DEBRIS = 200;
  if (debris.length > MAX_DEBRIS) {
    for (let i = 0; i < debris.length && debris.length > MAX_DEBRIS; i++) {
      if (debris[i].persistFloat) continue;
      scene.remove(debris[i].mesh);
      debris.splice(i, 1);
      i--;
    }
  }

  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.life -= dt;
    if (!d.noGravity) {
      d.vel.y -= 22 * dt;
    } else if (d.mesh.position.y >= SEA_Y) {
      d.life = 0;
    }
    if(d.ember){
      d.mesh.quaternion.setFromUnitVectors(emberUp,emberDirection.copy(d.vel).normalize());
      d.mesh.scale.y=Math.min(3,d.life*26);
    }
    d.mesh.position.addScaledVector(d.vel, dt);
    d.mesh.rotation.x += d.angVel.x * dt;
    d.mesh.rotation.y += d.angVel.y * dt;
    d.mesh.rotation.z += d.angVel.z * dt;
    if (d.buoyant && d.mesh.position.y < SEA_Y + 0.08) {
      if (d.persistFloat) {
        // Rubber ducks float gently & permanently on the sea surface!
        const bob = Math.sin(waveTime * 2.4 + (d.floatPhase || 0)) * 0.08;
        d.mesh.position.y = THREE.MathUtils.lerp(d.mesh.position.y, SEA_Y + 0.14 + bob, Math.min(1, 4.5 * dt));
        d.vel.y = 0;
        d.vel.x *= Math.pow(0.25, dt);
        d.vel.z *= Math.pow(0.25, dt);
        d.angVel.multiplyScalar(Math.pow(0.2, dt));
      } else {
        d.mesh.position.y = SEA_Y;
        d.vel.y *= -0.25;
        d.vel.multiplyScalar(0.85);
        d.angVel.multiplyScalar(0.85);
      }
    }
    if (d.life <= 0) {
      scene.remove(d.mesh);
      debris.splice(i, 1);
    }
  }

  for (const e of easterEggs) {
    if (!e.launched) continue;
    if (e.floating) {
      // Launched easter eggs (toilet, sofa, crab, chest) bob hilariously on the sea surface!
      const bob = Math.sin(waveTime * 1.9 + (e.floatPhase || 0)) * 0.14;
      e.mesh.position.y = THREE.MathUtils.lerp(e.mesh.position.y, SEA_Y + 0.28 + bob, Math.min(1, 3.6 * dt));
      e.mesh.position.x += e.vel.x * dt;
      e.mesh.position.z += e.vel.z * dt;
      e.vel.x *= Math.pow(0.3, dt);
      e.vel.z *= Math.pow(0.3, dt);
      bounceOffBoatHull(e.mesh.position, e.vel, 1.0, true);
      e.mesh.rotation.z = THREE.MathUtils.lerp(e.mesh.rotation.z, 0.35 + Math.sin(waveTime * 1.2 + (e.floatPhase || 0)) * 0.1, Math.min(1, 2.5 * dt));
      continue;
    }
    e.vel.y -= 18 * dt;
    e.mesh.position.addScaledVector(e.vel, dt);
    e.mesh.rotation.x += e.angVel.x * dt;
    e.mesh.rotation.y += e.angVel.y * dt;
    if (e.mesh.position.y <= SEA_Y + 0.2 && e.vel.y <= 0.5) {
      e.floating = true;
      e.vel.y = 0;
      spawnWaterRipple(e.mesh.position.x, e.mesh.position.z, 0.45, 5.2, 1.35, 0.75);
    }
  }

  if (playerRagdoll) {
    playerRagdoll.vel.y -= 20 * dt;
    playerRagdoll.mesh.position.addScaledVector(playerRagdoll.vel, dt);
    playerRagdoll.mesh.rotation.x += playerRagdoll.angVel.x * dt;
    playerRagdoll.mesh.rotation.y += playerRagdoll.angVel.y * dt;
    playerRagdoll.mesh.rotation.z += playerRagdoll.angVel.z * dt;
  }
}

function updatePlayer(simDt, realDt) {
  if (state.phase !== 'playing') {
    if (playerRagdoll) {
      const look = playerRagdoll.mesh.position.clone();
      camera.position.lerp(look.clone().add(new THREE.Vector3(8, 5, 11)), realDt * 3);
      camera.lookAt(look);
    }
    return;
  }

  if (state.charging) {
    state.chargeTime = Math.min(DEV_CONFIG.maxChargeTime, state.chargeTime + simDt);
  }

  // Third-person bomb-tracking camera (press Space to exit!)
  if (state.trackingBomb || state.trackBlastPos) {
    const focus = state.trackingBomb ? state.trackingBomb.pos.clone() : state.trackBlastPos.clone();
    if(state.trackBlastPos && state.slowmoTimer>0){
      const rise=1-state.slowmoTimer/Math.max(.01,DEV_CONFIG.slowmoDuration);
      focus.y=THREE.MathUtils.lerp(focus.y,5.6,Math.min(1,rise*2.3));
    }
    if(state.trackBlastPos && !state.slowmoTimer){
      state.trackBlastPos.y=THREE.MathUtils.lerp(state.trackBlastPos.y,1.4,Math.min(1,realDt*3));
      focus.y=state.trackBlastPos.y;

    }
    const targetDist = state.trackingBomb
      ? (state.trackingBomb.state === 'water' ? 7.2 : 5.4)
      : state.trackDist;
    const dist = THREE.MathUtils.lerp(state.trackDist, targetDist, Math.min(1, realDt * 4.0));
    state.trackDist = state.trackingBomb ? dist : targetDist;

    const horiz = Math.cos(state.trackPitch) * state.trackDist;
    const desiredCam = new THREE.Vector3(
      focus.x + Math.sin(state.trackYaw) * horiz,
      focus.y + Math.sin(state.trackPitch) * state.trackDist,
      focus.z + Math.cos(state.trackYaw) * horiz
    );
    // Keep camera above seabed
    desiredCam.y = Math.max(SEABED_Y + 1.0, desiredCam.y);

    const sx = (Math.random() - 0.5) * state.shakeAmt;
    const sy = (Math.random() - 0.5) * state.shakeAmt;
    state.shakeAmt = Math.max(0, state.shakeAmt - realDt * 2.1);

    camera.position.lerp(desiredCam, Math.min(1, realDt * 7.5));
    camera.position.x += sx;
    camera.position.y += sy;
    camera.lookAt(focus);

    // Dynamic FOV punch on explosion!
    state.fovPunch = Math.max(0, state.fovPunch - realDt * 28);
    const targetFov = 72 + state.fovPunch;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, realDt * 14);
      camera.updateProjectionMatrix();
    }
    trackBadgeEl.classList.remove('hidden');
    return;
  } else {
    trackBadgeEl.classList.add('hidden');
  }

  if (state.mode === 'periscope') {
    // Inverted periscope camera below the boat — W/S moves camera UP/DOWN!
    if (!state.devOpen) {
      if (keys['KeyW']) player.periY += DEV_CONFIG.periscopeMoveSpeed * realDt;
      if (keys['KeyS']) player.periY -= DEV_CONFIG.periscopeMoveSpeed * realDt;
      player.periY = THREE.MathUtils.clamp(player.periY, DEV_CONFIG.periscopeMinY, DEV_CONFIG.periscopeMaxY);
    }
    camera.position.set(2.25, player.periY, -1.8);
    camera.rotation.set(0,0,0,'YXZ');
    camera.rotation.y = player.periYaw;
    camera.rotation.x = player.periPitch;

    const currentDepth = Math.max(0, SEA_Y - player.periY);
    periscopeDepthEl.textContent = `${currentDepth.toFixed(1)}m`;
    return;
  }

  if (state.mode === 'workbench') {
    // Close-up camera aimed at the tabletop (player.pos stays strictly untouched!)
    camera.position.lerp(new THREE.Vector3(-0.35, DECK_Y + 1.85, -0.45), realDt * 8);
    camera.lookAt(new THREE.Vector3(-1.55, DECK_Y + 1.0, -0.6));
    const idx = THREE.MathUtils.clamp(state.wbFuseIdx, 0, DEV_CONFIG.fuseOptions.length - 1);
    wbFuseEl.textContent = `${DEV_CONFIG.fuseOptions[idx]} 秒`;
    wbPacksEl.textContent = `${Math.min(state.wbPacks, state.packsLeft)} 包`;
    return;
  }

  // Normal deck movement (slowed in slow-mo, camera stays full speed!)
  const moveSpeed = DEV_CONFIG.moveSpeed * (state.slowmoTimer > 0 ? 0.32 : 1.0);
  if (!state.inWater && !state.devOpen) {
    const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const move = new THREE.Vector3();
    if (keys['KeyW']) move.add(forward);
    if (keys['KeyS']) move.sub(forward);
    if (keys['KeyD']) move.add(right);
    if (keys['KeyA']) move.sub(right);
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(moveSpeed * realDt);
      player.pos.add(move);
    }

    // Gravity / jumping
    if (!player.onGround || player.vel.y > 0) {
      player.vel.y -= 18 * simDt;
      player.pos.y += player.vel.y * simDt;
    }

    const overBoat =
      state.boatAlive &&
      Math.abs(player.pos.x) < BOAT_HALF_W + 0.15 &&
      Math.abs(player.pos.z) < BOAT_HALF_L + 0.15;

    if (overBoat && player.pos.y <= DECK_Y && player.vel.y <= 0) {
      player.pos.y = DECK_Y;
      player.vel.y = 0;
      player.onGround = true;
    } else if (!overBoat) {
      player.onGround = false;
      if (player.pos.y < SEA_Y - 0.5) {
        state.inWater = true;
        sound.playSplash(0.8);
        drowningOverlay.classList.add('active');
      }
    }
  } else {
    // Sinks like a brick -> instant death after 5s!
    player.pos.y -= 3.2 * realDt;
    if (player.pos.y < SEABED_Y + 1.0) player.pos.y = SEABED_Y + 1.0;
    state.drownTimer -= realDt;
    drownTimerEl.textContent = `${Math.max(0, state.drownTimer).toFixed(1)}s`;
    drownDepthEl.textContent = `深度 ${Math.max(0, SEA_Y - player.pos.y).toFixed(1)}m`;
    if (state.drownTimer <= 0) {
      triggerEnding('《秤砣轉世》', '你主動跳海後完全不會游泳，像鉛塊一樣沉底結束一生！', '跳海奇才');
    }
  }

  // Camera shake + boat heave feel
  const sx = (Math.random() - 0.5) * state.shakeAmt;
  const sy = (Math.random() - 0.5) * state.shakeAmt;
  state.shakeAmt = Math.max(0, state.shakeAmt - realDt * 2.1);

  const boatOffsetY = !state.inWater && state.boatAlive && player.onGround ? boatGroup.position.y : 0;
  camera.position.set(player.pos.x + sx, player.pos.y + boatOffsetY + EYE_HEIGHT + sy, player.pos.z);
  camera.rotation.set(0,0,0,'YXZ');
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  // Dynamic FOV: subtle zoom-in while charging, dramatic kick-out on blast!
  state.fovPunch = Math.max(0, state.fovPunch - realDt * 28);
  const chargeZoom = state.charging ? -5.5 * (state.chargeTime / DEV_CONFIG.maxChargeTime) : 0;
  const targetFov = 72 + state.fovPunch + chargeZoom;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, realDt * 14);
    camera.updateProjectionMatrix();
  }

  // Only the charge progress moves the held bomb.
  if (handBombMesh) {
    const pRatio = state.charging ? state.chargeTime / DEV_CONFIG.maxChargeTime : 0;
    handBombMesh.position.set(0.36, -0.34 - pRatio * 0.05, -0.68 + pRatio * 0.14);
    handBombMesh.rotation.set(0.12 - pRatio * 0.28, -0.35, 0.08);
  }

  updateAimPreview();
}

const _hudCache = {};

function updateHUD() {
  const scoreStr = `$${state.score}`;
  if (_hudCache.score !== scoreStr) {
    _hudCache.score = scoreStr;
    hudScore.textContent = scoreStr;
  }
  const fusesStr = String(state.fusesLeft);
  if (_hudCache.fuses !== fusesStr) {
    _hudCache.fuses = fusesStr;
    hudFuses.textContent = fusesStr;
  }
  const packsStr = String(state.packsLeft);
  if (_hudCache.packs !== packsStr) {
    _hudCache.packs = packsStr;
    hudPacks.textContent = packsStr;
  }
  let tableCount = 0;
  for (let i = 0; i < activeBombs.length; i++) {
    if (activeBombs[i].state === 'table') tableCount++;
  }
  if (_hudCache.table !== tableCount) {
    _hudCache.table = tableCount;
    hudTable.textContent = String(tableCount);
  }

  let sharkText, sharkCls, showSharkAlert, sharkTimerStr = '';
  if (!shark.alive) {
    sharkText = '已炸飛！';
    sharkCls = 'stat-val shark-dead';
    showSharkAlert = false;
  } else if (shark.state === 'taunt') {
    sharkText = '挑釁中';
    sharkCls = 'stat-val shark-alive';
    showSharkAlert = true;
    sharkTimerStr = Math.max(0, shark.stateTimer).toFixed(1);
  } else {
    sharkText = DEV_CONFIG.sharkAttackEnabled ? '巡邏中' : '巡邏中（和平）';
    sharkCls = 'stat-val shark-alive';
    showSharkAlert = false;
  }
  if (_hudCache.sharkText !== sharkText) {
    _hudCache.sharkText = sharkText;
    hudShark.textContent = sharkText;
  }
  if (_hudCache.sharkCls !== sharkCls) {
    _hudCache.sharkCls = sharkCls;
    hudShark.className = sharkCls;
  }
  if (_hudCache.showSharkAlert !== showSharkAlert) {
    _hudCache.showSharkAlert = showSharkAlert;
    sharkAlert.classList.toggle('hidden', !showSharkAlert);
  }
  if (showSharkAlert && _hudCache.sharkTimerStr !== sharkTimerStr) {
    _hudCache.sharkTimerStr = sharkTimerStr;
    sharkCountdownEl.textContent = sharkTimerStr;
  }

  // Held bomb panel
  const hasHeld = !!state.heldBomb;
  if (_hudCache.hasHeld !== hasHeld) {
    _hudCache.hasHeld = hasHeld;
    heldPanel.classList.toggle('hidden', !hasHeld);
  }
  if (hasHeld) {
    const hInfo = `手持：${state.heldBomb.packs} 包 · ${state.heldBomb.fuseTotal}s 引信`;
    if (_hudCache.hInfo !== hInfo) {
      _hudCache.hInfo = hInfo;
      heldInfo.textContent = hInfo;
    }
    const fTxt = state.heldBomb.lit ? '🔥 盯緊引信繩，放開左鍵投擲！' : 'E 點火 · G 放下';
    const fCls = state.heldBomb.lit ? 'burning' : '';
    if (_hudCache.fTxt !== fTxt) {
      _hudCache.fTxt = fTxt;
      fuseStatus.textContent = fTxt;
    }
    if (_hudCache.fCls !== fCls) {
      _hudCache.fCls = fCls;
      fuseStatus.className = fCls;
    }
    if (_hudCache.charging !== state.charging) {
      _hudCache.charging = state.charging;
      chargeBarWrap.classList.toggle('hidden', !state.charging);
    }
    if (state.charging) {
      const pct = Math.round((state.chargeTime / DEV_CONFIG.maxChargeTime) * 100);
      if (_hudCache.pct !== pct) {
        _hudCache.pct = pct;
        chargeBarFill.style.width = `${pct}%`;
        chargeLabel.textContent = `蓄力 ${pct}%`;
      }
    }
  }

  // Show return-to-wheel notice once all fuses are spent and no bombs remain active
  const outOfFuses = state.phase === 'playing' && state.fusesLeft <= 0 && !state.heldBomb && activeBombs.length === 0;
  if (_hudCache.outOfFuses !== outOfFuses) {
    _hudCache.outOfFuses = outOfFuses;
    returnNoticeEl.classList.toggle('hidden', !outOfFuses);
  }

  // Contextual prompt
  const target = state.phase === 'playing' ? getLookTarget() : null;
  const pText = target ? target.text : '';
  if (_hudCache.pText !== pText) {
    _hudCache.pText = pText;
    if (pText) {
      interactPrompt.textContent = pText;
      interactPrompt.classList.remove('hidden');
    } else {
      interactPrompt.classList.add('hidden');
    }
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const realDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state.phase === 'port') {
    sound.updateMix(camera, null, false, false);
    renderer.render(scene, camera);
    return;
  }

  // Brief impact hit-stop freeze right on explosion detonation
  if (state.hitStopTimer > 0) {
    state.hitStopTimer = Math.max(0, state.hitStopTimer - realDt);
    lens.render(scene,camera,realDt);
    return;
  }

  // Slow-motion timer runs in real seconds!
  let timeScale = 1.0;
  if (state.slowmoTimer > 0) {
    state.slowmoTimer = Math.max(0, state.slowmoTimer - realDt);
    timeScale = DEV_CONFIG.slowmoScale;
    if (state.slowmoTimer === 0) { slowmoOverlay.classList.remove('active'); if(state.trackBlastPos) state.trackBlastPos.y=5.6; }
  }
  const simDt = realDt * timeScale;

  if (state.toastTimer > 0) {
    state.toastTimer -= realDt;
    if (state.toastTimer <= 0) toastEl.classList.add('hidden');
  }
  if (state.lootTimer > 0) {
    state.lootTimer -= realDt;
    if (state.lootTimer <= 0) lootPopupEl.classList.add('hidden');
  }

  if(state.phase==='start'){
    camera.position.set(7+Math.sin(waveTime*.21)*1.1,5.6,8);
    camera.lookAt(-3.7,.55,-1);
  }
  updateWater(simDt);
  updateBoatPhysics(simDt);
  updateFish(simDt);
  updateShark(simDt);
  if (state.phase === 'playing') updateBombs(simDt);
  updateEffects(simDt);
  updatePlayer(simDt, realDt);
  camera.updateMatrixWorld();
  const submerged=camera.position.y<-.18;
  scene.fog.density=submerged ? 0.036:.013;
  scene.fog.color.setHex(submerged?0x0c6f8a:0x8bd8f5);
  const burning=state.heldBomb?.lit ? state.heldBomb : activeBombs.find(b=>b.lit);
  const lit=state.phase==='playing' ? burning : null;
  sound.updateMix(camera,lit,state.slowmoTimer>0,submerged);
  if(lit && lit.state!=='water')sound.fuse(true,lit.fuseLeft<1.25,lit.pos);
  updateHUD();

  lens.render(scene,camera,realDt);
}
requestAnimationFrame(animate);

// ============================================================
// Input Handlers
// ============================================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  // Toggle developer console with Backquote (`/~) or F1
  if (e.code === 'Backquote' || e.code === 'F1') {
    e.preventDefault();
    toggleDevConsole();
    return;
  }
  // Ignore game hotkeys while dev console is open or typing inside an input
  const tag = e.target && e.target.tagName;
  if (state.devOpen || tag === 'INPUT' || tag === 'TEXTAREA') return;

  if(!e.repeat && (e.code==='KeyM'||e.code==='KeyN')){
    const music=e.code==='KeyM';
    const enabled=sound.toggle(music);
    document.querySelector('.mix').textContent='M　音樂'+(sound.quiet?' 關':' 開')+'　　N　音效'+(sound.muted?' 關':' 開');
    showToast((music?'音樂':'音效')+(enabled?'已開啟':'已關閉'),1.4);
    return;
  }
  keys[e.code] = true;
  if (e.code === 'KeyR' && (state.phase === 'playing' || state.phase === 'ended')) {
    resetGame();
    return;
  }
  if (state.phase !== 'playing') return;

  if (e.code === 'Space' && (state.trackingBomb || state.trackBlastPos)) {
    e.preventDefault();
    stopBombTracking();
    return;
  }

  if (e.code === 'KeyF') {
    if (state.trackingBomb || state.trackBlastPos) stopBombTracking();
    handleInteract();
  } else if (e.code === 'KeyE') {
    igniteHeldBomb();
  } else if (e.code === 'KeyG') {
    dropHeldBomb();
  } else if ((e.code === 'Escape' || e.code === 'KeyQ') && state.mode === 'workbench') {
    exitWorkbench(true);
  } else if (state.mode === 'workbench') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      state.wbFuseIdx = (state.wbFuseIdx + DEV_CONFIG.fuseOptions.length - 1) % DEV_CONFIG.fuseOptions.length;
      sound.playClick(460);
      refreshWorkbenchSupplies();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      state.wbFuseIdx = (state.wbFuseIdx + 1) % DEV_CONFIG.fuseOptions.length;
      sound.playClick(560);
      refreshWorkbenchSupplies();
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      state.wbPacks = Math.min(state.packsLeft, state.wbPacks + 1);
      sound.playClick(640);
      refreshWorkbenchSupplies();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      state.wbPacks = Math.max(0, state.wbPacks - 1);
      sound.playClick(400);
      refreshWorkbenchSupplies();
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('wheel', (e) => {
  if (state.phase !== 'playing' || state.mode !== 'workbench') return;
  if (e.deltaY < 0) state.wbPacks = Math.min(state.packsLeft, state.wbPacks + 1);
  else state.wbPacks = Math.max(0, state.wbPacks - 1);
  sound.playClick(e.deltaY < 0 ? 640 : 400);
  refreshWorkbenchSupplies();
});

window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement || state.phase !== 'playing') return;
  const sens = 0.0022;
  if (state.trackingBomb || state.trackBlastPos) {
    state.trackYaw -= e.movementX * sens;
    state.trackPitch = THREE.MathUtils.clamp(state.trackPitch + e.movementY * sens, -0.45, 1.32); return;
  }
  if (state.mode === 'periscope') {
    player.periYaw -= e.movementX * sens;
    player.periPitch = THREE.MathUtils.clamp(player.periPitch - e.movementY * sens, -1.45, -0.05);
  } else if (state.mode === 'deck') {
    player.yaw -= e.movementX * sens;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * sens, -1.35, 1.15);
  }
});

window.addEventListener('mousedown', (e) => {
  if (state.phase !== 'playing') return;
  // Do not hijack clicks on UI overlays (workbench buttons, dev console, toggle button)
  if (state.devOpen || e.target.closest('#workbench-ui, #dev-console, #dev-toggle-btn')) return;

  sound.unlock();
  if (state.mode === 'workbench') {
    // Allow mouse clicks on UI without locking pointer
    return;
  }

  if (document.pointerLockElement !== renderer.domElement) {
    safeLockPointer();
  }

  if (state.mode === 'deck' && state.heldBomb) {
    if (e.button === 0) {
      state.charging = true;
      state.chargeTime = 0;
    } else if (e.button === 2 && state.charging) {
      // Cancel charge WITHOUT extinguishing the fuse!
      state.charging = false;
      state.chargeTime = 0;
      sound.playClick(300);
      showToast('已取消蓄力！（但引信還在繼續燒…）', 1.8);
    }
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && state.charging && state.mode === 'deck' && state.heldBomb) {
    throwHeldBomb();
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

function safeLockPointer() {
  try {
    if (renderer.domElement && typeof renderer.domElement.requestPointerLock === 'function') {
      const res = renderer.domElement.requestPointerLock();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    }
  } catch {
    // Ignore on mobile/touch browsers that do not support Pointer Lock
  }
}

startBtn.addEventListener('click', () => {
  sound.unlock();
  howtoScreen.classList.add('hidden');
  showPort();
});
stageGrid.addEventListener('click', e => {
  const card = e.target.closest('[data-stage]');
  if (card) beginStage(stages.find(stage => stage.id === card.dataset.stage));
});
document.getElementById('port-stages-btn').addEventListener('click', () => showPort());
document.getElementById('port-shop-btn').addEventListener('click', () => showPort('shop'));
document.getElementById('port-home-btn').addEventListener('click', () => {
  state.phase = 'start';
  portScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
});
document.getElementById('result-stages-btn').addEventListener('click', () => showPort());
document.getElementById('result-shop-btn').addEventListener('click', () => showPort('shop'));
nextStageBtn.addEventListener('click', () => beginStage(stages[stages.indexOf(currentStage) + 1]));

howtoBtn.addEventListener('click', () => {
  sound.unlock();
  howtoScreen.classList.remove('hidden');
});

howtoCloseBtn.addEventListener('click', () => {
  howtoScreen.classList.add('hidden');
});

howtoScreen.addEventListener('click', (e) => {
  if (e.target === howtoScreen) howtoScreen.classList.add('hidden');
});

restartBtn.addEventListener('click', () => {
  sound.unlock();
  howtoScreen.classList.add('hidden');
  resetGame();
  safeLockPointer();
});

howtoBtn.addEventListener('click', () => {
  sound.unlock();
  howtoScreen.classList.remove('hidden');
});

howtoCloseBtn.addEventListener('click', () => {
  howtoScreen.classList.add('hidden');
});

howtoScreen.addEventListener('click', (e) => {
  if (e.target === howtoScreen) howtoScreen.classList.add('hidden');
});

// ============================================================
// Workbench Mouse UI Handlers
// ============================================================
workbenchUI.addEventListener('mousedown', (e) => e.stopPropagation());
wbFuseMinusBtn.addEventListener('click', () => {
  sound.unlock();
  state.wbFuseIdx = (state.wbFuseIdx + DEV_CONFIG.fuseOptions.length - 1) % DEV_CONFIG.fuseOptions.length;
  sound.playClick(460);
  refreshWorkbenchSupplies();
});
wbFusePlusBtn.addEventListener('click', () => {
  sound.unlock();
  state.wbFuseIdx = (state.wbFuseIdx + 1) % DEV_CONFIG.fuseOptions.length;
  sound.playClick(560);
  refreshWorkbenchSupplies();
});
wbPacksMinusBtn.addEventListener('click', () => {
  sound.unlock();
  state.wbPacks = Math.max(0, state.wbPacks - 1);
  sound.playClick(400);
  refreshWorkbenchSupplies();
});
wbPacksPlusBtn.addEventListener('click', () => {
  sound.unlock();
  state.wbPacks = Math.min(state.packsLeft, state.wbPacks + 1);
  sound.playClick(640);
  refreshWorkbenchSupplies();
});
wbCraftBtn.addEventListener('click', () => {
  sound.unlock();
  craftFromWorkbench();
});
wbExitBtn.addEventListener('click', () => {
  sound.unlock();
  exitWorkbench(true);
});

// ============================================================
// Developer Console Logic
// ============================================================
function populateDevInputs() {
  for (let i = 0; i < 5; i++) {
    const el = document.getElementById(`dev-fuse-${i}`);
    if (el) el.value = String(DEV_CONFIG.fuseOptions[i]);
  }
  document.getElementById('dev-start-fuses').value = String(DEV_CONFIG.startFuses);
  document.getElementById('dev-start-packs').value = String(DEV_CONFIG.startPacks);
  document.getElementById('dev-max-charge').value = String(DEV_CONFIG.maxChargeTime);
  document.getElementById('dev-throw-base').value = String(DEV_CONFIG.throwBaseSpeed);
  document.getElementById('dev-throw-power').value = String(DEV_CONFIG.throwPowerSpeed);
  document.getElementById('dev-blast-base').value = String(DEV_CONFIG.blastBaseRadius);
  document.getElementById('dev-blast-pack').value = String(DEV_CONFIG.blastRadiusPerPack);
  document.getElementById('dev-sink-base').value = String(DEV_CONFIG.sinkBaseRate);
  document.getElementById('dev-sink-pack').value = String(DEV_CONFIG.sinkPerPack);
  document.getElementById('dev-slowmo-dur').value = String(DEV_CONFIG.slowmoDuration);
  document.getElementById('dev-slowmo-scale').value = String(DEV_CONFIG.slowmoScale);
  document.getElementById('dev-move-speed').value = String(DEV_CONFIG.moveSpeed);
  document.getElementById('dev-peri-speed').value = String(DEV_CONFIG.periscopeMoveSpeed);
  document.getElementById('dev-shark-taunt').value = String(DEV_CONFIG.sharkTauntDuration);
  document.getElementById('dev-shark-attack').checked = DEV_CONFIG.sharkAttackEnabled;
  document.getElementById('dev-auto-track').checked = DEV_CONFIG.autoTrackBomb;
}

function readNum(id, fallback, min = -Infinity, max = Infinity) {
  const el = document.getElementById(id);
  const v = el ? parseFloat(el.value) : NaN;
  if (!Number.isFinite(v)) return fallback;
  return THREE.MathUtils.clamp(v, min, max);
}

function applyDevInputs() {
  DEV_CONFIG.fuseOptions = [0, 1, 2, 3, 4].map((i) =>
    readNum(`dev-fuse-${i}`, DEFAULT_DEV_CONFIG.fuseOptions[i], 0.5, 60)
  );
  DEV_CONFIG.startFuses = Math.round(readNum('dev-start-fuses', DEFAULT_DEV_CONFIG.startFuses, 1, 50));
  DEV_CONFIG.startPacks = Math.round(readNum('dev-start-packs', DEFAULT_DEV_CONFIG.startPacks, 1, 100));
  DEV_CONFIG.maxChargeTime = readNum('dev-max-charge', DEFAULT_DEV_CONFIG.maxChargeTime, 0.5, 15);
  DEV_CONFIG.throwBaseSpeed = readNum('dev-throw-base', DEFAULT_DEV_CONFIG.throwBaseSpeed, 1, 80);
  DEV_CONFIG.throwPowerSpeed = readNum('dev-throw-power', DEFAULT_DEV_CONFIG.throwPowerSpeed, 1, 120);
  DEV_CONFIG.blastBaseRadius = readNum('dev-blast-base', DEFAULT_DEV_CONFIG.blastBaseRadius, 0.5, 40);
  DEV_CONFIG.blastRadiusPerPack = readNum('dev-blast-pack', DEFAULT_DEV_CONFIG.blastRadiusPerPack, 0.1, 10);
  DEV_CONFIG.sinkBaseRate = readNum('dev-sink-base', DEFAULT_DEV_CONFIG.sinkBaseRate, 0.1, 15);
  DEV_CONFIG.sinkPerPack = readNum('dev-sink-pack', DEFAULT_DEV_CONFIG.sinkPerPack, 0, 5);
  DEV_CONFIG.slowmoDuration = readNum('dev-slowmo-dur', DEFAULT_DEV_CONFIG.slowmoDuration, 0, 20);
  DEV_CONFIG.slowmoScale = readNum('dev-slowmo-scale', DEFAULT_DEV_CONFIG.slowmoScale, 0.05, 1);
  DEV_CONFIG.moveSpeed = readNum('dev-move-speed', DEFAULT_DEV_CONFIG.moveSpeed, 1, 25);
  DEV_CONFIG.periscopeMoveSpeed = readNum('dev-peri-speed', DEFAULT_DEV_CONFIG.periscopeMoveSpeed, 1, 25);
  DEV_CONFIG.sharkTauntDuration = readNum('dev-shark-taunt', DEFAULT_DEV_CONFIG.sharkTauntDuration, 1, 60);
  DEV_CONFIG.sharkAttackEnabled = Boolean(document.getElementById('dev-shark-attack').checked);
  DEV_CONFIG.autoTrackBomb = Boolean(document.getElementById('dev-auto-track').checked);
  state.wbFuseIdx = THREE.MathUtils.clamp(state.wbFuseIdx, 0, DEV_CONFIG.fuseOptions.length - 1);
  refreshWorkbenchSupplies();
  updateHUD();
}

function toggleDevConsole(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !state.devOpen;
  state.devOpen = next;
  if (next) {
    clearMovementKeys();
    populateDevInputs();
    devConsole.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    devConsole.classList.add('hidden');
    if (state.phase === 'playing' && state.mode !== 'workbench') {
      safeLockPointer();
    }
  }
}

function stopBombTracking() {
  state.trackingBomb = null;
  state.trackBlastPos = null;
  trackBadgeEl.classList.add('hidden');
  returnNoticeEl.classList.add('hidden');
  lootPopupEl.classList.add('hidden');
  state.lootTimer = 0;
  clearMovementKeys();
  if (state.phase === 'playing' && state.mode === 'deck') {
    const boatOffsetY = !state.inWater && state.boatAlive && player.onGround ? boatGroup.position.y : 0;
    camera.position.set(player.pos.x, player.pos.y + boatOffsetY + EYE_HEIGHT, player.pos.z);
    camera.rotation.set(0,0,0,'YXZ');
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
  }
  sound.playClick(420);
}

devToggleBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleDevConsole();
});
devCloseBtn.addEventListener('click', () => toggleDevConsole(false));
devApplyBtn.addEventListener('click', () => {
  applyDevInputs();
  showToast('✅ 已套用開發者數值', 1.8);
});
devResetGameBtn.addEventListener('click', () => {
  applyDevInputs();
  toggleDevConsole(false);
  resetGame();
  showToast('🔄 已套用數值並重開本局', 2.0);
});
devDefaultsBtn.addEventListener('click', () => {
  Object.assign(DEV_CONFIG, {
    ...DEFAULT_DEV_CONFIG,
    fuseOptions: [...DEFAULT_DEV_CONFIG.fuseOptions],
  });
  populateDevInputs();
  refreshWorkbenchSupplies();
  updateHUD();
  showToast('已還原預設數值', 1.8);
});
devConsole.addEventListener('mousedown', (e) => e.stopPropagation());
devConsole.addEventListener('wheel', (e) => e.stopPropagation());
populateDevInputs();
