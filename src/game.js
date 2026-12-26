import { createLens } from './lens.js';
import { plume } from './plume.js';
import {stickMesh,strap,twine,bind} from './pack.js';
import {oceanMaterial,burst} from './surf.js';
import {planks,grimeTex,swimmer,poseSwimmer,touches} from './art.js';
import * as THREE from 'three';
import { sound } from './audio.js';
import {
  stages,
  shopItems,
  MOD_NONE,
  getShopItem,
  loadProgress,
  saveProgress,
  buyShopItem,
  refundShopItem,
  refundAllShopItems,
  getOwnedLevel,
  getBonusPacks,
  getBonusFuses,
  getBaitBucketCount,
  createStageModStock,
  getAvailableMods,
  isStageUnlocked,
  settleStage,
} from './campaign.js';

// ============================================================
// Constants & Tuning
// ============================================================
const BOAT_HALF_W = 2.6;
const BOAT_HALF_L = 4.6;
const DECK_Y = 0.65;
const SEA_Y = 0.0;
let SEABED_Y = -24.0;
const EYE_HEIGHT = 1.65;
const DROWNING_TIME = 5.0;

// Editable Developer Console Config (live-tuned in game!)
const DEFAULT_DEV_CONFIG = {
  fuseOptions: [1, 3, 5, 7, 9],
  startFuses: 5,
  startPacks: 10,
  maxChargeTime: 3.0,
  throwBaseSpeed: 6.5,
  throwPowerSpeed: 25.0,
  blastBaseRadius: 3.45,
  blastRadiusPerPack: 1.22,
  sinkBaseRate: 0.9,
  sinkPerPack: 0.42,
  slowmoDuration: 5.0, // real seconds
  slowmoScale: 0.18,
  moveSpeed: 5.2,
  periscopeMoveSpeed: 6.5,
  periscopeMinY: -30.5,
  periscopeMaxY: -1.0,
  sharkTauntDuration: 25.0, // 25s enraged surround timer before ramming ship!
  shipMaxHp: 3,
  sharkBaseHp: 100,
  globalFearMult: 1.0, // Multiplier for Stage 2+ global & local fish fear/dodging
  sharkAttackEnabled: false, // OFF by default (only attacks when hurt, unless forced ON)
  autoTrackBomb: true, // Default ON: 3rd-person follow cam after throwing, press Space to stop
};

const DEV_CONFIG = {
  ...DEFAULT_DEV_CONFIG,
  fuseOptions: [...DEFAULT_DEV_CONFIG.fuseOptions],
};

// Depth bands: shallow 0-5m, mid 5-12m, deep 12-22m, seabed 22m+
// Scales are 70% of baseline for crisper sightlines; each species has its own local fear profile!
const SPECIES_CONFIG = {
  sardine: {
    name: '沙丁魚',
    count: 85,
    depthMin: -4.2,
    depthMax: -1.4,
    schoolRadius: 3.0,
    speed: 5.3,
    score: 1,
    color: 0xd6e8f2,
    finColor: 0x6ba6c4,
    scale: 0.63,
    fear: { sensitivity: 1.35, detectRadius: 11.5, fleeSpeed: 2.45, decay: 0.35 },
  },
  puffer: {
    name: '刺河豚',
    count: 0,
    depthMin: -7.2,
    depthMax: -2.6,
    schoolRadius: 3.2,
    speed: 4.3,
    score: 32,
    color: 0xb8b44a,
    finColor: 0xe6d97a,
    scale: 0.805,
    fear: { sensitivity: 1.0, detectRadius: 9.5, fleeSpeed: 1.65, decay: 0.28 },
  },
  tuna: {
    name: '黃鰭鮪魚',
    count: 24,
    depthMin: -10.8,
    depthMax: -6.2,
    schoolRadius: 3.6,
    speed: 6.4,
    score: 22,
    color: 0x3b6ea5,
    finColor: 0xffd43b,
    scale: 1.295,
    fear: { sensitivity: 1.25, detectRadius: 14.5, fleeSpeed: 2.85, decay: 0.24 },
  },
  sunfish: {
    name: '翻車魚',
    count: 8,
    depthMin: -17.8,
    depthMax: -14.2,
    schoolRadius: 4.2,
    speed: 1.9,
    score: 120,
    color: 0x8da1b5,
    finColor: 0x667c94,
    scale: 1.96,
    fear: { sensitivity: 0.55, detectRadius: 8.5, fleeSpeed: 1.35, decay: 0.22 },
  },
  oarfish: {
    name: '深海皇帶魚',
    count: 0,
    depthMin: -27.5,
    depthMax: -19.2,
    schoolRadius: 4.6,
    speed: 4.9,
    score: 190,
    color: 0xb8cce0,
    finColor: 0xff2947,
    scale: 1.575,
    fear: { sensitivity: 1.45, detectRadius: 16.0, fleeSpeed: 2.65, decay: 0.20 },
  },
};
const SHARK_BOUNTY = 800;
const ANGLER_BOUNTY = 650;

// ============================================================
// DOM refs
// ============================================================
const container = document.getElementById('game-container');
const flashOverlay = document.getElementById('flash-overlay');
const panicVignette = document.getElementById('panic-vignette');

const slowmoOverlay = document.getElementById('slowmo-overlay');
const periscopeOverlay = document.getElementById('periscope-overlay');
const periscopeDepthEl = document.getElementById('periscope-depth');
const drowningOverlay = document.getElementById('drowning-overlay');
const drownTimerEl = document.getElementById('drown-timer');
const drownDepthEl = document.getElementById('drown-depth');

const hudScore = document.getElementById('hud-score');
const hudFuses = document.getElementById('hud-fuses');
const hudPacks = document.getElementById('hud-packs');
const hudBuckets = document.getElementById('hud-buckets');
const hudTable = document.getElementById('hud-table');
const hudShip = document.getElementById('hud-ship');
const hudThrottle = document.getElementById('hud-throttle');
const hudShark = document.getElementById('hud-shark');
const hudFearRow = document.getElementById('hud-fear-row');
const hudFear = document.getElementById('hud-fear');
const hudAnglerRow = document.getElementById('hud-angler-row');
const hudAngler = document.getElementById('hud-angler');
const hudIdolRow = document.getElementById('hud-idol-row');
const hudIdol = document.getElementById('hud-idol');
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
const wbModEl = document.getElementById('wb-mod');
const wbModDescEl = document.getElementById('wb-mod-desc');
const wbModMinusBtn = document.getElementById('wb-mod-minus');
const wbModPlusBtn = document.getElementById('wb-mod-plus');
const wbCraftBtn = document.getElementById('wb-craft-btn');
const wbExitBtn = document.getElementById('wb-exit-btn');
const helmHud = document.getElementById('helm-hud');
const helmSpeedEl = document.getElementById('helm-speed');
const helmExitBtn = document.getElementById('helm-exit-btn');
const helmGearBtns = Array.from(document.querySelectorAll('#helm-gears .helm-gear'));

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
const portLoadoutBar = document.getElementById('port-loadout-bar');
const portRefundAllBtn = document.getElementById('port-refund-all-btn');
const devGrantFundsBtn = document.getElementById('dev-grant-funds-btn');
const nextStageBtn = document.getElementById('next-stage-btn');
// Some browsers deny localStorage for file:// pages. Session progress still works.
let campaignStorage;
try { campaignStorage = window.localStorage; } catch {}
const progress = loadProgress(campaignStorage);
let currentStage = stages[0];
let currentPortTab = 'stages';
let endingTimeout;

function starText(count) {
  return '★'.repeat(count) + '☆'.repeat(3 - count);
}

function renderPortLoadout() {
  const totalPacks = DEV_CONFIG.startPacks + getBonusPacks(progress);
  const totalFuses = DEV_CONFIG.startFuses + getBonusFuses(progress);
  const ownedBuckets = getOwnedLevel(progress, 'bait');
  const mods = getAvailableMods(progress).filter((m) => m.id !== 'none');
  const modHtml = mods.length
    ? mods.map((m) => `<span class="loadout-chip">${m.icon} ${m.shortName} ×${getOwnedLevel(progress, m.id)}</span>`).join(' ')
    : '<span style="color:#9ab8c7">尚未購買配件（每買 1 個 = 每關可用 1 個，支援 100% 全額退費）</span>';
  portLoadoutBar.innerHTML = `<span>出航配置：<b>🧨 ${totalPacks} 包炸藥</b> · <b>🔥 ${totalFuses} 條引信</b> · <b>🪣 ${ownedBuckets} 桶誘餌</b></span><span>每關配件庫存：${modHtml}</span>`;
}

function showPort(tab = 'stages') {
  currentPortTab = tab;
  clearTimeout(endingTimeout);
  clearMovementKeys();
  state.phase = 'port';
  state.devOpen = false;
  devConsole.classList.add('hidden');
  helmHud.classList.add('hidden');
  endScreen.classList.add('hidden');
  startScreen.classList.add('hidden');
  portScreen.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  const shopping = tab === 'shop';
  document.getElementById('port-title').textContent = shopping ? '港口軍火與釣具商店' : '選擇出海關卡';
  document.getElementById('port-description').textContent = shopping
    ? '提升出航上限、購買獨立誘餌桶或數量制炸彈配件（買幾個每關就帶幾個）！皆可 100% 免費退費重配。'
    : '完成一星配額即可解鎖下一關；收集更多星星賺取港口資金！';
  document.getElementById('port-wallet').textContent = '$' + progress.wallet;
  const anyOwned = shopItems.some((item) => getOwnedLevel(progress, item.id) > 0);
  portRefundAllBtn.classList.toggle('hidden', !(shopping && anyOwned));
  renderPortLoadout();
  stageGrid.classList.toggle('hidden', shopping);
  shopGrid.classList.toggle('hidden', !shopping);
  document.getElementById('port-stages-btn').classList.toggle('selected-tab', !shopping);
  document.getElementById('port-shop-btn').classList.toggle('selected-tab', shopping);

  stageGrid.innerHTML = stages.map((stage, index) => {
    const unlocked = isStageUnlocked(stage, progress);
    const status = !stage.playable ? '規劃中' : unlocked ? '揚帆出海 ▶' : '需前一關 ★ 解鎖';
    return `<button type="button" class="stage-card" data-stage="${stage.id}" ${unlocked ? '' : 'disabled'}>
      <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:6px">
        <span class="stage-number">STAGE ${index + 1}</span>
        <span class="stage-badge">${stage.badge || ''}</span>
      </div>
      <strong>${stage.title}</strong>
      <p class="stage-subtitle">${stage.subtitle || ''}</p>
      <span class="stage-card-stars">${starText(progress.bestStars[stage.id] || 0)}</span>
      <span class="stage-card-quota">${stage.playable ? stage.starScores.map((score, i) => '★'.repeat(i + 1) + ' $' + score + '（獎金 $' + stage.starRewards[i] + '）').join('<br>') : '開發中'}</span>
      <span class="stage-card-status">${status}</span></button>`;
  }).join('');

  shopGrid.innerHTML = shopItems.map((item) => {
    const level = getOwnedLevel(progress, item.id);
    const maxed = level >= item.maxLevel;
    const canBuy = !maxed && progress.wallet >= item.price;
    const badge = item.kind === 'upgrade'
      ? `等級 ${level}/${item.maxLevel}`
      : item.kind === 'tool'
        ? `每關攜帶 ${level}/${item.maxLevel} 桶`
        : `每關庫存 ${level}/${item.maxLevel} 個`;
    const buyLabel = maxed
      ? '已達上限'
      : `購買 +1（$${item.price}）`;
    return `<div class="shop-item ${level > 0 ? 'owned' : ''}">
      <div class="shop-item-top">
        <span class="shop-icon">${item.icon}</span>
        <div style="width:100%">
          <div class="shop-title-row">
            <strong>${item.name}</strong>
            <span class="shop-tier-badge">${badge}</span>
          </div>
          <p>${item.description}</p>
        </div>
      </div>
      <div class="shop-actions">
        <button type="button" class="shop-buy-btn" data-buy="${item.id}" ${canBuy ? '' : 'disabled'}>${buyLabel}</button>
        ${level > 0 ? `<button type="button" class="shop-refund-btn" data-refund="${item.id}">退 1 個 +$${item.price}</button>` : ''}
      </div>
    </div>`;
  }).join('');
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

// Sky Dome (switches palette per stage!)
let skyMat = null;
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
  skyMat = mat;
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
const seabedRocks = [];
for (let i = 0; i < 24; i++) {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 + Math.random() * 2.2, 0), rockMat);
  const angle = Math.random() * Math.PI * 2;
  const dist = 10 + Math.random() * 32;
  r.position.set(Math.cos(angle) * dist, SEABED_Y + 0.5, Math.sin(angle) * dist);
  r.scale.y = 0.65;
  scene.add(r);
  seabedRocks.push(r);
}

// Physical depth-marker buoy lines (5m / 12m / 22m / 30m color-coded floats)
const depthMarkerGroup = new THREE.Group();
scene.add(depthMarkerGroup);
function rebuildDepthMarkers() {
  depthMarkerGroup.clear();
  for (const [x, z] of [[6.2, -5.5], [-6.5, -10.0]]) {
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, Math.abs(SEABED_Y), 6),
      new THREE.MeshBasicMaterial({ color: 0xe6f2ff, transparent: true, opacity: 0.45 })
    );
    rope.position.set(x, SEABED_Y / 2, z);
    depthMarkerGroup.add(rope);

    const markers = [
      { y: 0, color: 0xff6b35, size: 0.42 },      // surface buoy
      { y: -5, color: 0x2ef2d0, size: 0.34 },     // 5m shallow/mid
      { y: -12, color: 0x288dff, size: 0.38 },    // 12m mid/deep
      { y: -22, color: 0x7b5bff, size: 0.42 },    // 22m deep/abyss
    ];
    if (SEABED_Y <= -29) {
      markers.push({ y: -29, color: 0xff3b9a, size: 0.45 }); // 29m abyss trench marker
    }
    markers.forEach((m) => {
      const f = new THREE.Mesh(
        new THREE.SphereGeometry(m.size, 10, 8),
        new THREE.MeshBasicMaterial({ color: m.color })
      );
      f.position.set(x, m.y, z);
      depthMarkerGroup.add(f);
    });
  }
}
rebuildDepthMarkers();

function applyStageEnvironment() {
  SEABED_Y = currentStage.seabedY ?? -24.0;
  seabed.position.y = SEABED_Y;
  seabed.material.color.setHex(currentStage.layout === 'trash-trench' ? 0x1c3f47 : 0x265b63);
  for (const r of seabedRocks) r.position.y = SEABED_Y + 0.5;
  rebuildDepthMarkers();
  if (skyMat) {
    skyMat.uniforms.topColor.value.setHex(currentStage.skyTop ?? 0x1f76d0);
    skyMat.uniforms.horizonColor.value.setHex(currentStage.skyHorizon ?? 0xc4ebff);
  }
  sunLight.color.setHex(currentStage.sunColor ?? 0xfff4d4);
  scene.background.setHex(currentStage.fogColor ?? 0x6ec6ff);
}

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

function spawnRubberDucks(origin, golden = false) {
  const duckMat = new THREE.MeshStandardMaterial({
    color: golden ? 0xffc812 : 0xffe63b,
    metalness: golden ? 0.65 : 0.05,
    roughness: golden ? 0.22 : 0.35,
  });
  const beakMat = new THREE.MeshStandardMaterial({ color: golden ? 0xff3b1f : 0xff7b00 });
  const count = golden ? 16 : 14;
  for (let i = 0; i < count; i++) {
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
  if (!golden) showToast('🦆 假寶箱噴出滿滿橡膠鴨！+$500');
}

// ============================================================
// Stage 2 Setpieces: Explosive Gas Barrels, Geysers & Eldritch Idol
// ============================================================
const gasBarrels = [];
const geysers = [];
let ancientIdol = null;

function clearStageSetpieces() {
  gasBarrels.forEach((b) => scene.remove(b.mesh));
  gasBarrels.length = 0;
  geysers.forEach((g) => scene.remove(g.mesh));
  geysers.length = 0;
  if (ancientIdol) {
    scene.remove(ancientIdol.mesh);
    ancientIdol = null;
  }
}

function createStageSetpieces() {
  clearStageSetpieces();
  const feat = currentStage.features || {};

  // 1. Floating Explosive Red Propane / Gas Barrels (chain-reaction surface hazards!)
  if (feat.gasBarrels > 0) {
    const redMat = new THREE.MeshStandardMaterial({ map: grimeTex('#c92a2a', '#4a1510', 2, 1), roughness: 0.55, metalness: 0.35 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xffd43b, roughness: 0.5, metalness: 0.25 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x2a2f35, metalness: 0.6, roughness: 0.45 });
    const spots = [
      [-8.5, -8.5],
      [9.2, -9.8],
      [-3.2, -15.5],
      [4.5, -18.2],
      [-13.5, -17.0],
      [13.8, -15.5],
    ];
    for (let i = 0; i < feat.gasBarrels; i++) {
      const [bx, bz] = spots[i % spots.length];
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1.38, 14), redMat);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.555, 0.555, 0.28, 14), bandMat);
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.05, 8, 14), rimMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.68;
      const botRim = topRim.clone();
      botRim.position.y = -0.68;
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 8), bandMat);
      valve.position.set(0.18, 0.78, 0);
      g.add(body, stripe, topRim, botRim, valve);
      g.rotation.z = 0.38 + (i % 2 ? -0.72 : 0.12);
      g.position.set(bx, SEA_Y + 0.12, bz);
      scene.add(g);
      gasBarrels.push({
        mesh: g,
        pos: g.position.clone(),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6),
        phase: Math.random() * Math.PI * 2,
        orbitAngle: Math.atan2(bz + 11, bx),
        orbitRadius: Math.hypot(bx, bz + 11),
        ignited: false,
        fuseTimer: 0,
        exploded: false,
      });
    }
  }

  // 2. Seabed Hydrothermal Geyser Vents (blast deep to trigger upward fish-flushing eruption!)
  if (feat.geysers > 0) {
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x2c353d, roughness: 0.92 });
    const magmaMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const ventCoords = [[-8.5, -18.5], [8.8, -22.0]];
    for (let i = 0; i < feat.geysers; i++) {
      const [vx, vz] = ventCoords[i % ventCoords.length];
      const g = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.5, 1.8, 10), ventMat);
      cone.position.y = 0.9;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.25, 10), magmaMat);
      core.position.y = 1.74;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.14, 8, 14),
        new THREE.MeshBasicMaterial({ color: 0xff922b })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.78;
      g.add(cone, core, ring);
      g.position.set(vx, SEABED_Y, vz);
      scene.add(g);
      geysers.push({
        mesh: g,
        core,
        pos: new THREE.Vector3(vx, SEABED_Y + 1.4, vz),
        eruptTimer: 0,
        rewarded: false,
      });
    }
  }

  // 3. Sunken Eldritch Ancient Idol (multi-bomb secret seabed boss objective!)
  if (feat.ancientIdol) {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      map: grimeTex('#243834', '#121820', 2, 2),
      roughness: 0.82,
      metalness: 0.18,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xc75cff });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.6, 1.1, 8), stoneMat);
    pedestal.position.y = 0.55;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.5, 1.6), stoneMat);
    torso.position.y = 2.3;
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), stoneMat);
    head.position.y = 4.1;
    g.add(pedestal, torso, head);
    // 3 Glowing Eldritch Eyes
    for (const [ex, ey] of [[-0.42, 4.1], [0.42, 4.1], [0, 4.52]]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), eyeMat);
      eye.position.set(ex, ey, 1.05);
      g.add(eye);
    }
    // Tentacle carvings around pedestal
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + 0.4;
      const tent = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.8, 6), stoneMat);
      tent.position.set(Math.cos(ang) * 1.45, 1.5, Math.sin(ang) * 1.45);
      tent.rotation.z = Math.cos(ang) * 0.35;
      g.add(tent);
    }
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(2.5, 0.09, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xb94cff, transparent: true, opacity: 0.55 })
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.35;
    g.add(aura);
    g.position.set(0, SEABED_Y, -19.5);
    scene.add(g);
    ancientIdol = {
      mesh: g,
      head,
      aura,
      eyeMat,
      pos: new THREE.Vector3(0, SEABED_Y + 2.5, -19.5),
      hp: 160,
      maxHp: 160,
      destroyed: false,
      floatingHead: false,
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
    };
  }
}

// ============================================================
// Boat, Workbench, Periscope & Steering Wheel
// ============================================================
const boatGroup = new THREE.Group();
boatGroup.rotation.order = 'YXZ';
scene.add(boatGroup);

// Boat Driving Navigation State (Tank/Telegraph Throttle + Steering + Water Inertia!)
const THROTTLE_GEARS = {
  '-1': { label: '-1 倒車', speed: -3.8 },
  '0': { label: '0 停船', speed: 0.0 },
  '1': { label: '+1 慢進', speed: 3.2 },
  '2': { label: '+2 巡航', speed: 6.2 },
  '3': { label: '+3 全速', speed: 9.5 },
};
const BOAT_MAX_RANGE = 60.0;
const boatNav = {
  pos: new THREE.Vector3(0, 0, 0),
  yaw: 0,
  speed: 0,
  angVel: 0,
  throttle: 0, // -1, 0, 1, 2, 3 (stays engaged even if player leaves the helm!)
  steerVisual: 0,
  vel: new THREE.Vector3(0, 0, 0),
  wakeTimer: 0,
  boundaryToastCd: 0,
};

function boatLocalToWorld(localVec, out = new THREE.Vector3()) {
  const c = Math.cos(boatNav.yaw);
  const s = Math.sin(boatNav.yaw);
  out.set(
    boatNav.pos.x + localVec.x * c + localVec.z * s,
    boatGroup.position.y + localVec.y,
    boatNav.pos.z - localVec.x * s + localVec.z * c
  );
  return out;
}

function worldToBoatLocal(worldVec, out = new THREE.Vector3()) {
  const dx = worldVec.x - boatNav.pos.x;
  const dz = worldVec.z - boatNav.pos.z;
  const c = Math.cos(boatNav.yaw);
  const s = Math.sin(boatNav.yaw);
  out.set(
    dx * c - dz * s,
    worldVec.y - boatGroup.position.y,
    dx * s + dz * c
  );
  return out;
}

function getPlayerWorldPos(out = new THREE.Vector3()) {
  if (!state.inWater && state.boatAlive) {
    return boatLocalToWorld(player.pos, out);
  }
  return out.copy(player.pos);
}

function getPlayerEyeWorldPos(out = new THREE.Vector3()) {
  getPlayerWorldPos(out);
  out.y += EYE_HEIGHT;
  return out;
}

const woodMat = new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.92 });
const darkWoodMat = new THREE.MeshStandardMaterial({ map: grimeTex('#36291e', '#17120d', 2, 2), roughness: 0.95 });
const metalMat = new THREE.MeshStandardMaterial({ map: grimeTex('#495054', '#592e18', 2, 2), metalness: 0.45, roughness: 0.72 });
const railMat = new THREE.MeshStandardMaterial({ map: grimeTex('#8b8678', '#52321b', 4, 1), roughness: 0.88 });

let workbenchMesh, baitStandMesh, periscopeMesh, wheelMesh, wheelSpokes, throttleLeverMesh, throttleHandlePivot, beerBottleMesh;
const tableSupplyGroup = new THREE.Group();
const baitStandGroup = new THREE.Group();
const activeBuckets = [];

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

  // --- Separate Lure / Chum Bucket Crate right next to the workbench ---
  const standGroup = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.92), darkWoodMat);
  crate.position.y = 0.28;
  crate.castShadow = true;
  crate.receiveShadow = true;
  const crateRim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.98), woodMat);
  crateRim.position.y = 0.58;
  standGroup.add(crate, crateRim, baitStandGroup);
  standGroup.position.set(-1.65, DECK_Y, 1.25);
  boatGroup.add(standGroup);
  baitStandMesh = standGroup;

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

  // --- Bow Helm Station: Steering Wheel + Tank-Style Engine Throttle Lever (Front center) ---
  const wheelGroup = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.05, 0.5), darkWoodMat);
  stand.position.y = 0.52;
  const brassHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 12), brass);
  brassHub.rotation.x = Math.PI / 2;
  brassHub.position.set(0, 1.12, 0.25);
  wheelSpokes = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.048, 8, 20), woodMat);
  wheelSpokes.add(rim);
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.98, 6), woodMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    wheelSpokes.add(spoke);
  }
  wheelSpokes.position.set(0, 1.12, 0.29);
  wheelGroup.add(stand, brassHub, wheelSpokes);
  wheelGroup.position.set(-0.08, DECK_Y, -3.55);
  boatGroup.add(wheelGroup);
  wheelMesh = wheelGroup;

  // Tank / Engine-Telegraph Throttle Lever right beside the bow steering wheel!
  const leverGroup = new THREE.Group();
  const leverBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.92, 0.42), metalMat);
  leverBase.position.y = 0.46;
  const quadrant = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16, 1, false, 0, Math.PI), brass);
  quadrant.rotation.z = Math.PI / 2;
  quadrant.rotation.x = -Math.PI / 2;
  quadrant.position.set(0, 0.92, 0);
  // Notch ticks showing gears (-1 red, 0 white, +1..+3 green/yellow)
  [-1, 0, 1, 2, 3].forEach((g) => {
    const ang = -g * 0.28;
    const tickMat = new THREE.MeshStandardMaterial({
      color: g < 0 ? 0xff4433 : g === 0 ? 0xffffff : g === 3 ? 0xffb833 : 0x5be882,
      emissive: g < 0 ? 0x440800 : g === 0 ? 0x222222 : 0x103818,
    });
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.035), tickMat);
    tick.position.set(0, 0.92 + Math.cos(ang) * 0.23, Math.sin(ang) * 0.23);
    leverGroup.add(tick);
  });
  throttleHandlePivot = new THREE.Group();
  throttleHandlePivot.position.set(0, 0.92, 0);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.48, 8), metalMat);
  rod.position.y = 0.24;
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xe63524, roughness: 0.35, metalness: 0.15 })
  );
  knob.position.y = 0.5;
  throttleHandlePivot.add(rod, knob);
  leverGroup.add(leverBase, quadrant, throttleHandlePivot);
  leverGroup.position.set(0.56, DECK_Y, -3.55);
  boatGroup.add(leverGroup);
  throttleLeverMesh = leverGroup;

  // --- Giant Beer Bottle at the Stern (Rear center = Go home & crack a cold one / End Stage!) ---
  const beerGroup = new THREE.Group();
  const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.72), darkWoodMat);
  cooler.position.y = 0.21;
  cooler.castShadow = true;
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e6b34,
    emissive: 0x07210e,
    roughness: 0.22,
    metalness: 0.18,
  });
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0x3b2605,
    roughness: 0.55,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf24a38, metalness: 0.45, roughness: 0.35 });
  const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.88, 16), glassMat);
  bBody.position.y = 0.86;
  const bShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.32, 0.34, 16), glassMat);
  bShoulder.position.y = 1.47;
  const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.34, 14), glassMat);
  bNeck.position.y = 1.81;
  const bLip = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 14), glassMat);
  bLip.rotation.x = Math.PI / 2;
  bLip.position.y = 1.97;
  const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.06, 14), capMat);
  bCap.position.y = 2.01;
  const bLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.328, 0.332, 0.38, 16), labelMat);
  bLabel.position.y = 0.88;
  const bStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.334, 0.336, 0.09, 16), capMat);
  bStripe.position.y = 0.88;
  beerGroup.add(cooler, bBody, bShoulder, bNeck, bLip, bCap, bLabel, bStripe);
  beerGroup.position.set(0, DECK_Y, 3.35);
  boatGroup.add(beerGroup);
  beerBottleMesh = beerGroup;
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
function addBombModMesh(g, mod, radius, height) {
  if (!mod || mod === 'none') return;
  if (mod === 'sinker') {
    // Heavy octagonal cast-iron sinker weight strapped below the bomb
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b30, metalness: 0.72, roughness: 0.42 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, metalness: 0.5, roughness: 0.35 });
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.78 + 0.03, radius * 1.12 + 0.045, 0.14, 8), ironMat);
    weight.position.y = -0.075;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 12), ringMat);
    hook.position.y = 0.0;
    g.add(weight, hook);
  } else if (mod === 'float') {
    // Bright red-and-white inflatable buoy balloon tethered beside the top!
    const redMat = new THREE.MeshStandardMaterial({ color: 0xff3b2f, roughness: 0.3 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.35 });
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), redMat);
    balloon.scale.set(1, 1.18, 1);
    balloon.position.set(radius + 0.13, height + 0.14, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.055, 12), whiteMat);
    band.position.copy(balloon.position);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.22, 6), twine);
    cord.position.set(radius * 0.6 + 0.06, height + 0.01, 0);
    cord.rotation.z = -0.55;
    g.add(balloon, band, cord);
  } else if (mod === 'bait') {
    // Bulging green chum mesh pouch dripping smelly fish nuggets!
    const sackMat = new THREE.MeshStandardMaterial({ color: 0x5c7d32, roughness: 0.88 });
    const chumMat = new THREE.MeshStandardMaterial({ color: 0x9be84a, emissive: 0x1c3d08, roughness: 0.5 });
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), sackMat);
    sack.scale.set(0.95, 1.25, 0.95);
    sack.position.set(radius + 0.075, height * 0.48, 0.02);
    g.add(sack);
    for (let i = 0; i < 3; i++) {
      const lump = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), chumMat);
      lump.position.set(radius + 0.12, height * (0.34 + i * 0.14), (i - 1) * 0.045);
      g.add(lump);
    }
  } else if (mod === 'disguise') {
    // Goofy oversized plastic fish-head mask worn over the bomb!
    const maskMat = new THREE.MeshStandardMaterial({ color: 0x36b596, roughness: 0.35 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0xf08c7d, roughness: 0.4 });
    const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyePupil = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const head = new THREE.Mesh(new THREE.ConeGeometry(radius + 0.11, 0.28, 12), maskMat);
    head.position.set(0, height * 0.45, 0);
    const lips = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.055, 0.026, 8, 14), lipMat);
    lips.rotation.x = Math.PI / 2;
    lips.position.set(0, height * 0.45 - 0.12, 0);
    g.add(head, lips);
    for (const s of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeWhite);
      ew.position.set(s * (radius + 0.065), height * 0.49, 0.055);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyePupil);
      ep.position.set(s * 0.018, 0.005, 0.032);
      ew.add(ep);
      g.add(ew);
    }
  } else if (mod === 'firecrackers') {
    // Belt of 6 bright red-and-gold mini firecrackers strapped around the waist!
    const fcRed = new THREE.MeshStandardMaterial({ color: 0xd91e1e, roughness: 0.5 });
    const fcGold = new THREE.MeshStandardMaterial({ color: 0xffd43b, metalness: 0.4, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const fc = new THREE.Group();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 8), fcRed);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.026, 8), fcGold);
      tip.position.y = 0.07;
      fc.add(cyl, tip);
      fc.position.set(Math.cos(ang) * (radius + 0.032), height * 0.5, Math.sin(ang) * (radius + 0.032));
      fc.rotation.z = Math.sin(ang) * 0.18;
      g.add(fc);
    }
  } else if (mod === 'sonic') {
    // Gleaming brass megaphone horn bolted to the side!
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xf0b23a, metalness: 0.65, roughness: 0.28 });
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 12, 1, true), hornMat);
    horn.rotation.z = -Math.PI / 2;
    horn.position.set(radius + 0.11, height * 0.52, 0);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.09, 10), hornMat);
    body.rotation.z = Math.PI / 2;
    body.position.set(radius + 0.02, height * 0.52, 0);
    g.add(horn, body);
  }
}

// Create a 3D bomb mesh with scaled dynamite sticks, Western-style rope fuse & optional shop attachment
function createBombMesh(packs, fuseLen, isBurning = false, mod = 'none') {
  const g = new THREE.Group();
  let bundleRadius = 0.05;
  let bundleHeight = 0.14;

  if (packs === 0) {
    // Just a lonely Western rope fuse!
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), strap);
    g.add(cap);
  } else {
    const count = Math.min(packs, 10);
    const radius = count===1 ? 0.049:count<=4 ? 0.105:count<=7 ? 0.138:.168;
    const height = 0.28 + Math.min(packs, 12) * 0.016;
    bundleRadius = radius;
    bundleHeight = height;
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

  addBombModMesh(g, mod, bundleRadius, bundleHeight);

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

function getSelectedWbMod() {
  const mods = getAvailableMods(progress, state.modStock);
  const idx = ((state.wbModIdx % mods.length) + mods.length) % mods.length;
  state.wbModIdx = idx;
  return mods[idx] || MOD_NONE;
}

function getModLabel(modId) {
  if (!modId || modId === 'none') return '';
  const item = getShopItem(modId);
  return item ? ` · ${item.icon}${item.shortName}` : '';
}

// 3D Chum / Lure Bucket mesh (galvanized red-striped bucket brimming with glowing green fish chum!)
function createBaitBucketMesh(scale = 1.0) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xbec9cf, metalness: 0.48, roughness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd93a2b, roughness: 0.5 });
  const chumMat = new THREE.MeshStandardMaterial({ color: 0x8be63c, emissive: 0x1e4a0a, roughness: 0.55 });
  const chunkMat = new THREE.MeshStandardMaterial({ color: 0xc95a4b, roughness: 0.65 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.135, 0.34, 12), bodyMat);
  body.position.y = 0.17;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.155, 0.085, 12), stripeMat);
  stripe.position.y = 0.2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 6, 14), bodyMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.34;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.01, 6, 14, Math.PI), metalMat);
  handle.position.y = 0.33;
  const chum = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.15, 0.07, 10), chumMat);
  chum.position.y = 0.31;
  g.add(body, stripe, rim, handle, chum);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    const lump = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), i % 2 === 0 ? chunkMat : chumMat);
    lump.position.set(Math.cos(ang) * 0.068, 0.35 + (i % 2) * 0.015, Math.sin(ang) * 0.068);
    g.add(lump);
  }
  g.scale.setScalar(scale);
  return g;
}

function refreshBaitBucketStand() {
  baitStandGroup.clear();
  const count = Math.min(Math.max(0, state.baitBucketsLeft), 6);
  const offsets = [
    [-0.22, 0.61, -0.2],
    [0.22, 0.61, -0.2],
    [-0.22, 0.61, 0.22],
    [0.22, 0.61, 0.22],
    [0, 0.96, -0.04],
    [0, 0.96, 0.26],
  ];
  for (let i = 0; i < count; i++) {
    const bMesh = createBaitBucketMesh(0.95);
    const [x, y, z] = offsets[i];
    bMesh.position.set(x, y, z);
    bMesh.rotation.y = i * 1.1;
    baitStandGroup.add(bMesh);
  }
}

// Refresh workbench tabletop raw supplies
function refreshWorkbenchSupplies() {
  tableSupplyGroup.clear();

  const craftingPreview = state.mode === 'workbench' && state.fusesLeft > 0;
  const usedPacks = craftingPreview ? Math.min(Math.max(0, state.wbPacks), state.packsLeft) : 0;
  const usedFuses = craftingPreview ? 1 : 0;

  // Remaining dynamite packs pile (minus packs currently on the preview bomb)
  const showPacks = Math.min(Math.max(0, state.packsLeft - usedPacks), 25);
  for (let i = 0; i < showPacks; i++) {
    const stick = stickMesh(.055,.32);
    const col = i % 5;
    const row = Math.floor(i / 5);
    stick.position.set(-0.42 + col * 0.12, 1.04 + row * 0.1, 0.72);
    stick.rotation.x = Math.PI / 2;
    tableSupplyGroup.add(stick);
  }

  // Remaining Western fuses coiled on table (minus the 1 fuse on the preview bomb)
  const showFuses = Math.min(Math.max(0, state.fusesLeft - usedFuses), 10);
  for (let i = 0; i < showFuses; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.017, 6, 14), twine);
    coil.rotation.x = Math.PI / 2;
    const col = i % 5;
    const row = Math.floor(i / 5);
    coil.position.set(-0.34 + col * 0.175, 1.0 + row * 0.045, 0.25 - row * 0.16);
    tableSupplyGroup.add(coil);
  }

  // Preview bomb in workbench mode
  if (craftingPreview) {
    const fuseLen = DEV_CONFIG.fuseOptions[state.wbFuseIdx];
    const modItem = getSelectedWbMod();
    const preview = createBombMesh(usedPacks, fuseLen, false, modItem.id);
    preview.position.set(0.15, 0.98 + (modItem.id === 'sinker' ? 0.14 : 0), -0.15);
    tableSupplyGroup.add(preview);
  }
}

// Handheld bomb or chum bucket viewmodel attached to camera
let handBombMesh = null;
let handBucketMesh = null;
function updateHandBombMesh() {
  if (handBombMesh) {
    camera.remove(handBombMesh);
    handBombMesh = null;
  }
  if (handBucketMesh) {
    camera.remove(handBucketMesh);
    handBucketMesh = null;
  }
  if (state.heldBomb) {
    handBombMesh = createBombMesh(state.heldBomb.packs, state.heldBomb.fuseTotal, state.heldBomb.lit, state.heldBomb.mod || 'none');
    handBombMesh.position.set(0.36, -0.34, -0.68);
    handBombMesh.rotation.set(0.12, -0.35, 0.08);
    handBombMesh.getObjectByName('fuseGlow').material=handGlow;
    camera.add(handBombMesh);
  } else if (state.heldBucket) {
    handBucketMesh = createBaitBucketMesh(0.92);
    handBucketMesh.position.set(0.38, -0.44, -0.72);
    handBucketMesh.rotation.set(0.14, -0.25, 0.08);
    camera.add(handBucketMesh);
  }
}

// ============================================================
// Schooling Fish (3 Real-World Species) & Great White Shark
// ============================================================
const fishes = [];


function spawnAllFish() {
  fishes.forEach((f) => scene.remove(f.mesh));
  fishes.length = 0;

  const isStage2Plus = Boolean(currentStage.fearEnabled);
  Object.entries(SPECIES_CONFIG).forEach(([species, cfg]) => {
    const count = currentStage.speciesCounts?.[species] ?? cfg.count;
    if (!count || count <= 0) return;

    // Split each species into a closer school AND farther outer schools so players have to aim harder or lure them in!
    const podCount = count >= 18 ? 3 : count >= 6 ? 2 : 1;
    const pods = [];
    for (let p = 0; p < podCount; p++) {
      const isFar = p > 0;
      const dist = isFar
        ? (isStage2Plus ? 24 + Math.random() * 11 : 21 + Math.random() * 10)
        : (10 + Math.random() * 7);
      // Fan across the front & sides of the boat so far schools aren't hidden behind the stern
      const angle = isFar
        ? (p === 1 ? -0.95 - Math.random() * 0.55 : 0.75 + Math.random() * 0.7)
        : (Math.random() - 0.5) * 1.1;
      const center = new THREE.Vector3(
        Math.sin(angle) * dist,
        (cfg.depthMin + cfg.depthMax) / 2,
        -Math.cos(angle) * dist - (isFar ? 4 : 2)
      );
      pods.push({
        center,
        homeRadius: isFar ? 11.5 : 9.5,
      });
    }

    for (let i = 0; i < count; i++) {
      const pod = pods[i % pods.length];
      const mesh = swimmer(species, cfg.scale, cfg.finColor);
      const pos = pod.center.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * cfg.schoolRadius * (1.8 + cfg.scale),
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * cfg.schoolRadius * (1.8 + cfg.scale)
        )
      );
      mesh.position.copy(pos);
      scene.add(mesh);
      fishes.push({
        species,
        tail: mesh.getObjectByName('tail'),
        phase: Math.random() * 6.28,
        mesh,
        pos,
        homePos: pod.center.clone(),
        homeRadius: pod.homeRadius,
        vel: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(cfg.speed),
        angVel: new THREE.Vector3(),
        ragdoll: false,
        alive: true,
        scored: false,
        inBoat: false,
        sonicLiftTimer: 0,
        puffRatio: 0,
        localFear: 0,
      });
    }
  });
}

// Stage 2 Armored Bomb-Swallowing Giant Anglerfish Bosses
const anglers = [];
function createAnglers() {
  anglers.forEach((a) => scene.remove(a.mesh));
  anglers.length = 0;
  const count = currentStage.features?.anglerCount || 0;
  for (let i = 0; i < count; i++) {
    const mesh = swimmer('angler', 1.855, 0x3b5848);
    const bellyGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xff4500,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bellyGlow.position.set(0, -0.05, 0.12);
    mesh.add(bellyGlow);
    const angle = i === 0 ? -0.65 : 0.72;
    const pos = new THREE.Vector3(Math.sin(angle) * 13, -24.5 - i * 2.5, -15 - Math.cos(angle) * 7);
    mesh.position.copy(pos);
    scene.add(mesh);
    anglers.push({
      mesh,
      bellyGlow,
      pos,
      vel: new THREE.Vector3(i === 0 ? 3.2 : -3.2, 0, 0),
      angVel: new THREE.Vector3(),
      phase: i * 2.4,
      orbitAngle: angle,
      alive: true,
      ragdoll: false,
      submerged: false,
      floating: false,
      floatPhase: Math.random() * Math.PI * 2,
      floatRoll: 0,
      hp: 260,
      maxHp: 260,
      swallowedBomb: null, // { packs, fuseLeft, fuseTotal, mod }
    });
  }
}

// Great White Shark (with HP, distance-based damage falloff, 25s enraged surround & ship ram!)
const shark = {
  mesh: null,
  bellyGlow: null,
  pos: new THREE.Vector3(16, -8, -16),
  vel: new THREE.Vector3(-4, 0, 0),
  angVel: new THREE.Vector3(),
  alive: true,
  ragdoll: false,
  hp: 100,
  maxHp: 100,
  state: 'patrol', // patrol | enraged | ram | taunt | lunge
  stateTimer: 16,
  orbitAngle: 0,
  orbitRadius: 15,
  wakeTimer: 0,
  swallowedBomb: null,
};

function createShark() {
  if (shark.mesh) scene.remove(shark.mesh);
  const g=swimmer('shark',0.78,0x345167);
  const bellyGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xff3b00,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  bellyGlow.position.set(0, -0.1, 0.4);
  g.add(bellyGlow);
  shark.bellyGlow = bellyGlow;
  shark.tail=g.getObjectByName('tail');
  shark.mesh = g;
  shark.pos.set(15, -7, -14);
  shark.vel.set(-5, 0, 0);
  shark.angVel.set(0, 0, 0);
  shark.alive = true;
  shark.ragdoll = false;
  shark.floating = false;
  const stageHp = currentStage.sharkMaxHp || DEV_CONFIG.sharkBaseHp;
  shark.maxHp = Math.round((DEV_CONFIG.sharkBaseHp / 100) * stageHp);
  shark.hp = shark.maxHp;
  shark.state = 'patrol';
  shark.stateTimer = 15;
  shark.orbitAngle = 0;
  shark.orbitRadius = currentStage.sharkOrbitRadius || 15;
  shark.wakeTimer = 0;
  shark.swallowedBomb = null;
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
  baitBucketsLeft: 0,
  modStock: {},
  globalFear: 0,
  wbFuseIdx: 0,
  wbPacks: 1,
  wbModIdx: 0,
  wbReturnState: null,
  shipHp: 3,
  shipMaxHp: 3,
  anglersKilled: 0,
  barrelsPopped: 0,
  idolDestroyed: false,
  devOpen: false,
  trackingBomb: null,
  trackBlastPos: null,
  trackYaw: 0,
  trackPitch: 0.38,
  trackDist: 6.5,
  heldBomb: null,
  heldBucket: false,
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
  panicBeatTimer: 0,
  chargeStep: 0,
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
  walkBobPhase: 0,
  walkSpeedRatio: 0,
  throwRecoil: 0,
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

function getThrowSpeed(packs, power, mod = 'none') {
  const modDelta = mod === 'sinker' ? -0.11 : mod === 'float' ? 0.06 : 0;
  const weightPenalty = THREE.MathUtils.clamp(1.0 - Math.min(packs, 10) * 0.044 + modDelta, 0.34, 1.08);
  return (DEV_CONFIG.throwBaseSpeed + power * DEV_CONFIG.throwPowerSpeed) * weightPenalty;
}

function updateAimPreview() {
  if (
    state.phase !== 'playing' ||
    state.mode !== 'deck' ||
    !state.charging ||
    (!state.heldBomb && !state.heldBucket) ||
    state.trackingBomb ||
    state.trackBlastPos ||
    state.inWater
  ) {
    aimGroup.visible = false;
    return;
  }

  const isBucket = state.heldBucket && !state.heldBomb;
  const b = state.heldBomb;
  const power = Math.min(1, state.chargeTime / DEV_CONFIG.maxChargeTime);
  const speed = isBucket
    ? (DEV_CONFIG.throwBaseSpeed + power * DEV_CONFIG.throwPowerSpeed) * 0.96
    : getThrowSpeed(b.packs, power, b.mod);

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = Math.max(dir.y, 0.22);
  dir.normalize();

  const startPos = camera.position.clone().add(dir.clone().multiplyScalar(0.8));
  const v0 = dir.multiplyScalar(speed).addScaledVector(boatNav.vel, 0.65);
  const g = isBucket ? 17 : 18;

  // Solve when parabola hits SEA_Y: startPos.y + v0.y * t - 0.5 * g * t^2 = SEA_Y
  const disc = v0.y * v0.y + 2 * g * Math.max(0, startPos.y - SEA_Y);
  const tHit = (v0.y + Math.sqrt(disc)) / g;

  const hitX = startPos.x + v0.x * tHit;
  const hitZ = startPos.z + v0.z * tHit;
  const blastR = isBucket ? 0 : (b.packs === 0 ? 2.2 : DEV_CONFIG.blastBaseRadius + b.packs * DEV_CONFIG.blastRadiusPerPack);
  const localHit = worldToBoatLocal(new THREE.Vector3(hitX, DECK_Y, hitZ));
  const boatDist = Math.hypot(
    Math.max(0, Math.abs(localHit.x) - BOAT_HALF_W * 0.6),
    Math.max(0, Math.abs(localHit.z) - BOAT_HALF_L * 0.6)
  );
  const isDanger = !isBucket && b.packs > 0 && boatDist < Math.max(4.4, blastR * 0.72);

  aimGroup.visible = true;
  const tint = isBucket ? 0x8ef25c : (isDanger ? 0xff2a1a : 0xffe600);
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

  // High-contrast landing ring on water (green = lure bucket, bright yellow = safe bomb, vivid red = too close to boat!)
  const pulse = 1 + Math.sin(waveTime * (isDanger ? 14 : 6)) * 0.1;
  aimRing.position.set(hitX, SEA_Y + 0.24, hitZ);
  aimRing.scale.setScalar(pulse * (isBucket ? 1.25 : (0.95 + Math.min(b.packs, 10) * 0.09)));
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
  activeBuckets.forEach((bk) => {
    if (bk.mesh.parent) bk.mesh.parent.remove(bk.mesh);
  });
  activeBuckets.length = 0;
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
  boatNav.pos.set(0, 0, 0);
  boatNav.yaw = 0;
  boatNav.speed = 0;
  boatNav.angVel = 0;
  boatNav.throttle = 0;
  boatNav.steerVisual = 0;
  boatNav.vel.set(0, 0, 0);
  boatNav.wakeTimer = 0;
  boatNav.boundaryToastCd = 0;
  if (playerRagdoll) {
    scene.remove(playerRagdoll.mesh);
    playerRagdoll = null;
  }
  applyStageEnvironment();
  easterEggs.forEach((e) => scene.remove(e.mesh));
  createEasterEggs();
  createStageSetpieces();

  buildBoat();
  syncHelmUI();
  spawnAllFish();
  createAnglers();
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
  state.killsBySpecies = { sardine: 0, puffer: 0, tuna: 0, sunfish: 0, oarfish: 0 };
  state.eggsHit = [];
  state.packsLeft = DEV_CONFIG.startPacks + getBonusPacks(progress);
  state.fusesLeft = DEV_CONFIG.startFuses + getBonusFuses(progress);
  state.baitBucketsLeft = getBaitBucketCount(progress, currentStage);
  state.modStock = createStageModStock(progress);
  state.globalFear = currentStage.fearEnabled ? (currentStage.baseGlobalFear || 0) : 0;
  state.wbFuseIdx = Math.min(1,DEV_CONFIG.fuseOptions.length-1);
  state.wbPacks = 1;
  state.wbModIdx = 0;
  state.wbReturnState = null;
  state.shipMaxHp = DEV_CONFIG.shipMaxHp;
  state.shipHp = state.shipMaxHp;
  state.anglersKilled = 0;
  state.barrelsPopped = 0;
  state.idolDestroyed = false;
  state.trackingBomb = null;
  state.trackBlastPos = null;
  trackBadgeEl.classList.add('hidden');
  returnNoticeEl.classList.add('hidden');
  lootPopupEl.classList.add('hidden');
  state.lootTimer = 0;
  state.heldBomb = null;
  state.heldBucket = false;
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
  state.panicBeatTimer = 0;
  state.chargeStep = 0;
  updateHandBombMesh();
  refreshWorkbenchSupplies();
  refreshBaitBucketStand();

  player.pos.set(0, DECK_Y, 1.4);
  player.vel.set(0, 0, 0);
  player.yaw = .53;
  player.pitch = -.26;
  player.onGround = true;
  player.periYaw = 0;
  player.periPitch = -0.55;
  player.periY = -2.5;
  player.walkBobPhase = 0;
  player.walkSpeedRatio = 0;
  player.throwRecoil = 0;

  endScreen.classList.add('hidden');
  startScreen.classList.add('hidden');
  portScreen.classList.add('hidden');
  periscopeOverlay.classList.remove('active');
  drowningOverlay.classList.remove('active');
  slowmoOverlay.classList.remove('active');
  panicVignette.style.opacity = '0';
  chargeBarWrap.classList.remove('max-charge');
  workbenchUI.classList.add('hidden');
  helmHud.classList.add('hidden');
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
  if (state.anglersKilled > 0) {
    rows.push(`<div class="receipt-row shark"><span>裝甲吞彈巨鮟鱇 × ${state.anglersKilled}</span><b>+$${state.anglersKilled * ANGLER_BOUNTY}</b></div>`);
  }
  if (!shark.alive) {
    const bounty = currentStage.sharkBounty || SHARK_BOUNTY;
    rows.push(`<div class="receipt-row shark"><span>大白鯊懸賞 × 1</span><b>+$${bounty}</b></div>`);
  }
  if (state.eggsHit.length > 0) {
    rows.push('<div class="receipt-divider"></div>');
    state.eggsHit.forEach((egg) => {
      rows.push(`<div class="receipt-row egg"><span>${egg.name}</span><b>+$${egg.bonus}</b></div>`);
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
  helmHud.classList.add('hidden');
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

  const emptyHands = !state.heldBomb && !state.heldBucket;

  // 1. Check bombs on table or deck (highest priority for F pickup)
  if (emptyHands) {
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
        text: `按 F 拿起炸彈（${bestBomb.packs} 包 · ${Math.ceil(bestBomb.fuseLeft)}s${getModLabel(bestBomb.mod)}）`,
      };
    }
  }

  // 1.5 Separate Lure / Chum Bucket Crate right next to workbench
  if (emptyHands && baitStandMesh) {
    const bp = new THREE.Vector3();
    baitStandMesh.getWorldPosition(bp);
    bp.y += 0.72;
    const dist = camera.position.distanceTo(bp);
    if (dist < 3.8) {
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      if (bp.clone().sub(camera.position).normalize().dot(lookDir) > 0.85) {
        return {
          kind: 'baitStand',
          text: state.baitBucketsLeft > 0
            ? `按 F 拿起臭魚誘餌桶（剩 ${state.baitBucketsLeft} 桶 · 先丟海裡聚魚）`
            : '誘餌桶已空（可至港口商店購買更多）',
        };
      }
    }
  }

  // 2. Workbench (empty hands)
  if (emptyHands && workbenchMesh) {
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
  if (emptyHands && periscopeMesh) {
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

  // 4. Bow Helm (Steering Wheel + Throttle Lever)
  if (emptyHands && (wheelMesh || throttleLeverMesh)) {
    const lookDir = new THREE.Vector3();
    camera.getWorldDirection(lookDir);
    let helmHit = false;
    if (wheelMesh) {
      const sp = new THREE.Vector3();
      wheelMesh.getWorldPosition(sp);
      sp.y += 1.05;
      if (camera.position.distanceTo(sp) < 4.0 && sp.sub(camera.position).normalize().dot(lookDir) > 0.84) {
        helmHit = true;
      }
    }
    if (!helmHit && throttleLeverMesh) {
      const lp = new THREE.Vector3();
      throttleLeverMesh.getWorldPosition(lp);
      lp.y += 1.05;
      if (camera.position.distanceTo(lp) < 4.0 && lp.sub(camera.position).normalize().dot(lookDir) > 0.84) {
        helmHit = true;
      }
    }
    if (helmHit) {
      const gearLabel = THROTTLE_GEARS[String(boatNav.throttle)]?.label || '0 停船';
      return {
        kind: 'helm',
        text: `按 F 掌舵開船（目前 ${gearLabel} · W/S 推拉油門桿 · A/D 轉舵）`,
      };
    }
  }

  // 5. Giant Beer Bottle at Stern (Go home & end stage!)
  if (emptyHands && beerBottleMesh) {
    const bp = new THREE.Vector3();
    beerBottleMesh.getWorldPosition(bp);
    bp.y += 1.15;
    const dist = camera.position.distanceTo(bp);
    if (dist < 4.2) {
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      if (bp.clone().sub(camera.position).normalize().dot(lookDir) > 0.85) {
        return { kind: 'beer', text: '按 F 抄起大啤酒瓶 🍺（收工回家喝一杯結算！）' };
      }
    }
  }

  return null;
}

function placeBombOnTable(packs, fuseLen, mod = 'none') {
  const existingOnTable = activeBombs.filter((b) => b.state === 'table').length;
  // Neat shelf row along the right edge of the workbench tabletop (never overlaps raw supplies!)
  const slotZ = -1.62 + (existingOnTable % 5) * 0.44;
  const rowX = -1.22 + Math.floor(existingOnTable / 5) * 0.24;
  const localPos = new THREE.Vector3(rowX, DECK_Y + 0.99 + (mod === 'sinker' ? 0.13 : 0), slotZ);
  const mesh = createBombMesh(packs, fuseLen, false, mod);
  mesh.position.copy(localPos);
  boatGroup.add(mesh);

  activeBombs.push({
    mesh,
    packs,
    mod,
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

function syncHelmUI() {
  const gStr = String(boatNav.throttle);
  for (const btn of helmGearBtns) {
    btn.classList.toggle('active', btn.dataset.gear === gStr);
  }
  if (helmSpeedEl) {
    helmSpeedEl.textContent = `${boatNav.speed.toFixed(1)} m/s`;
  }
}

function setBoatThrottle(gear, announce = true) {
  const clamped = THREE.MathUtils.clamp(Math.round(gear), -1, 3);
  if (clamped === boatNav.throttle && !announce) return;
  boatNav.throttle = clamped;
  syncHelmUI();
  sound.playGearClunk(clamped);
  if (announce) {
    const label = THROTTLE_GEARS[String(clamped)]?.label || '0 停船';
    if (clamped === 0) showToast('⚓ 速度桿歸零（船靠慣性慢慢滑停中…）', 2.0);
    else if (clamped < 0) showToast(`⚓ 速度桿拉至 ${label}！船正在倒退！`, 2.2);
    else showToast(`⚓ 速度桿推至 ${label}！`, 1.8);
  }
}

function enterHelm() {
  clearMovementKeys();
  state.mode = 'helm';
  player.pos.set(-0.08, DECK_Y, -2.55);
  player.yaw = boatNav.yaw;
  player.pitch = -0.14;
  helmHud.classList.remove('hidden');
  syncHelmUI();
  sound.playClick(520);
  const label = THROTTLE_GEARS[String(boatNav.throttle)]?.label || '0 停船';
  showToast(`⚓ 已握緊船頭舵盤（目前 ${label}）· W/S 推拉速度桿 · A/D 轉舵`, 2.8);
}

function exitHelm(lockPointer = true) {
  if (state.mode !== 'helm') return;
  clearMovementKeys();
  state.mode = 'deck';
  helmHud.classList.add('hidden');
  sound.playClick(380);
  if (boatNav.throttle !== 0) {
    const label = THROTTLE_GEARS[String(boatNav.throttle)]?.label;
    showToast(`⚠️ 油門還卡在 ${label}！你離開舵盤船會繼續開！`, 3.2);
  }
  if (lockPointer && !state.devOpen && state.phase === 'playing') {
    safeLockPointer();
  }
}

function exitWorkbench(lockPointer = true) {
  state.mode = 'deck';
  workbenchUI.classList.add('hidden');
  clearMovementKeys();
  if (state.wbReturnState) {
    player.pos.copy(state.wbReturnState.pos);
    player.yaw = boatNav.yaw + state.wbReturnState.localYaw;
    player.pitch = state.wbReturnState.pitch;
    player.vel.set(0, 0, 0);
    const eye = getPlayerEyeWorldPos();
    camera.position.copy(eye);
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
    localYaw: player.yaw - boatNav.yaw,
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
  const modItem = getSelectedWbMod();
  if (modItem.id !== 'none') {
    const remain = state.modStock[modItem.id] || 0;
    if (remain <= 0) {
      showToast(`${modItem.shortName} 庫存已經用光了！`);
      state.wbModIdx = 0;
      refreshWorkbenchSupplies();
      return;
    }
    state.modStock[modItem.id] = remain - 1;
    if (state.modStock[modItem.id] <= 0) state.wbModIdx = 0;
  }
  state.fusesLeft -= 1;
  state.packsLeft -= packs;
  state.wbPacks = Math.min(state.wbPacks, state.packsLeft);
  placeBombOnTable(packs, fuseLen, modItem.id);
  sound.playPickup();
  const stockNote = modItem.id !== 'none' ? `（${modItem.shortName} 剩 ${state.modStock[modItem.id]}）` : '';
  showToast(`已做好：${packs} 包 · ${fuseLen} 秒引信${getModLabel(modItem.id)}${stockNote}`);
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

  if (state.mode === 'helm') {
    exitHelm(true);
    return;
  }

  if (state.mode === 'workbench') {
    craftFromWorkbench();
    return;
  }

  const target = getLookTarget();
  if (!target) {
    if (state.heldBomb) showToast('雙手拿著炸彈呢！按 G 放下才能互動');
    else if (state.heldBucket) showToast('手上提著誘餌桶呢！長按左鍵丟進海裡，或按 G 放回箱子');
    return;
  }

  if (target.kind === 'baitStand') {
    if (state.baitBucketsLeft <= 0) {
      showToast('誘餌桶用光了！回港口商店可買更多桶（100% 可退費）');
      return;
    }
    state.baitBucketsLeft -= 1;
    state.heldBucket = true;
    refreshBaitBucketStand();
    updateHandBombMesh();
    sound.playPickup();
    showToast('🪣 已拿起臭魚誘餌桶！長按左鍵蓄力丟入海裡聚魚！', 2.4);
  } else if (target.kind === 'bomb') {
    const b = target.bomb;
    if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
    const idx = activeBombs.indexOf(b);
    if (idx !== -1) activeBombs.splice(idx, 1);
    state.heldBomb = {
      packs: b.packs,
      mod: b.mod || 'none',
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
  } else if (target.kind === 'helm') {
    enterHelm();
  } else if (target.kind === 'beer') {
    sound.playClick(300);
    if (state.idolDestroyed) {
      triggerEnding('《古神爆破師》', '你開了一瓶冰啤酒敬深淵古神，滿載傳奇戰利品收工回家！', '深淵傳奇', true);
    } else if (!shark.alive) {
      triggerEnding('《炸魚之王》', '炸翻大白鯊後抄起船尾大啤酒瓶，爽快收工回家喝一杯！', '完美凱旋', true);
    } else if (state.emptyFuseKill) {
      triggerEnding('《空引信奇蹟》', '用沒綁炸藥的空引信炸死魚，喝完這瓶啤酒直接成傳奇。', '神秘成就', true);
    } else {
      triggerEnding('《下班喝一杯》', '你抄起船尾的大啤酒瓶，不管船有沒有停穩直接收工回家結算！', '主動撤離', true);
    }
  }
}

function dropHeldBomb() {
  if (state.mode !== 'deck') return;
  if (state.heldBucket) {
    state.heldBucket = false;
    state.baitBucketsLeft += 1;
    state.charging = false;
    state.chargeTime = 0;
    refreshBaitBucketStand();
    updateHandBombMesh();
    sound.playPickup();
    showToast('已把誘餌桶放回箱子', 1.6);
    return;
  }
  if (!state.heldBomb) return;
  const b = state.heldBomb;
  // Safely drop on the deck at the player's feet in boat-local coordinates!
  const localYaw = player.yaw - boatNav.yaw;
  const dropX = THREE.MathUtils.clamp(player.pos.x + Math.sin(-localYaw) * 0.55, -BOAT_HALF_W + 0.4, BOAT_HALF_W - 0.4);
  const dropZ = THREE.MathUtils.clamp(player.pos.z - Math.cos(localYaw) * 0.55, -BOAT_HALF_L + 0.4, BOAT_HALF_L - 0.4);
  const mesh = createBombMesh(b.packs, b.fuseTotal, b.lit, b.mod || 'none');
  mesh.position.set(dropX, DECK_Y + 0.04 + (b.mod === 'sinker' ? 0.13 : 0), dropZ);
  boatGroup.add(mesh);

  activeBombs.push({
    mesh,
    packs: b.packs,
    mod: b.mod || 'none',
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
  const speed = getThrowSpeed(b.packs, power, b.mod);

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = Math.max(dir.y, 0.22);
  dir.normalize();

  const startPos = camera.position.clone().add(dir.clone().multiplyScalar(0.8));
  const mesh = createBombMesh(b.packs, b.fuseTotal, b.lit, b.mod || 'none');
  mesh.position.copy(startPos);
  scene.add(mesh);

  const thrownBomb = {
    mesh,
    packs: b.packs,
    mod: b.mod || 'none',
    fuseTotal: b.fuseTotal,
    fuseLeft: b.fuseLeft,
    lit: b.lit,
    pos: startPos,
    vel: dir.multiplyScalar(speed).addScaledVector(boatNav.vel, 0.65),
    angVel: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
    state: 'air',
    lastTick: b.lastTick,
    sonicTimer: 0,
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
  player.throwRecoil = 0.058;
  state.fovPunch = Math.max(state.fovPunch, 3.8 + power * 3.5);
  state.chargeStep = 0;
  chargeBarWrap.classList.remove('max-charge');
  state.heldBomb = null;
  state.charging = false;
  state.chargeTime = 0;
  updateHandBombMesh();
}

function throwHeldBucket() {
  if (!state.heldBucket) return;
  const power = Math.min(1, state.chargeTime / DEV_CONFIG.maxChargeTime);
  const speed = (DEV_CONFIG.throwBaseSpeed + power * DEV_CONFIG.throwPowerSpeed) * 0.96;

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = Math.max(dir.y, 0.22);
  dir.normalize();

  const startPos = camera.position.clone().add(dir.clone().multiplyScalar(0.8));
  const mesh = createBaitBucketMesh(1.1);
  mesh.position.copy(startPos);
  scene.add(mesh);

  activeBuckets.push({
    mesh,
    pos: startPos,
    vel: dir.multiplyScalar(speed).addScaledVector(boatNav.vel, 0.65),
    angVel: new THREE.Vector3(4 + Math.random() * 4, 3 + Math.random() * 4, 4 + Math.random() * 4),
    state: 'air',
    life: 22.0,
    maxLife: 22.0,
    ringTimer: 0,
  });

  sound.playThrow(power);
  player.throwRecoil = 0.058;
  state.fovPunch = Math.max(state.fovPunch, 3.8 + power * 3.5);
  state.chargeStep = 0;
  chargeBarWrap.classList.remove('max-charge');
  state.heldBucket = false;
  state.charging = false;
  state.chargeTime = 0;
  updateHandBombMesh();
  showToast('🪣 臭魚誘餌桶飛出去啦！快轉身去拿炸彈趁魚群搶食炸翻牠們！', 3.0);
}

function updateBaitBuckets(dt) {
  for (let i = activeBuckets.length - 1; i >= 0; i--) {
    const bk = activeBuckets[i];
    if (bk.state === 'air') {
      bk.vel.y -= 17 * dt;
      bk.pos.addScaledVector(bk.vel, dt);
      bk.mesh.rotation.x += bk.angVel.x * dt;
      bk.mesh.rotation.y += bk.angVel.y * dt;
      bk.mesh.rotation.z += bk.angVel.z * dt;
      if (bk.pos.y <= SEA_Y) {
        bk.state = 'water';
        bk.pos.y = SEA_Y - 0.25;
        bk.vel.multiplyScalar(0.18);
        sound.playSplash(0.45, bk.pos);
        spawnSplashBubbles(bk.pos, 14, 1.35, chumBubbleMat);
        spawnWaterRipple(bk.pos.x, bk.pos.z, 0.45, 5.8, 1.4, 0.72);
        const entryRing = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 1.0, 22),
          new THREE.MeshBasicMaterial({
            color: 0x9eff52,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        entryRing.rotation.x = -Math.PI / 2;
        entryRing.position.set(bk.pos.x, SEA_Y + 0.14, bk.pos.z);
        scene.add(entryRing);
        shockRings.push({ mesh: entryRing, life: 1.4, maxLife: 1.4, expand: 5.5 });
      }
    } else if (bk.state === 'water') {
      bk.life -= dt;
      const drag = Math.pow(0.9, 60 * dt);
      bk.vel.x *= drag;
      bk.vel.z *= drag;
      // Bob upside-down / tilted in shallow surface water pouring green chum clouds!
      const targetY = bk.life > 1.8 ? (SEA_Y - 0.55 + Math.sin(waveTime * 2.6 + i) * 0.14) : (bk.pos.y - 2.6 * dt);
      bk.pos.x += bk.vel.x * dt;
      bk.pos.z += bk.vel.z * dt;
      bk.pos.y = THREE.MathUtils.lerp(bk.pos.y, targetY, Math.min(1, 4.5 * dt));
      bk.mesh.rotation.x = THREE.MathUtils.lerp(bk.mesh.rotation.x, 1.15, Math.min(1, 3.0 * dt));
      bk.mesh.rotation.z = THREE.MathUtils.lerp(bk.mesh.rotation.z, Math.sin(waveTime * 2.1 + i) * 0.25, Math.min(1, 3.0 * dt));

      if (bk.life > 1.8) {
        if (Math.random() < 16 * dt) {
          spawnSplashBubbles(
            new THREE.Vector3(bk.pos.x + (Math.random() - 0.5) * 1.4, bk.pos.y - Math.random() * 1.6, bk.pos.z + (Math.random() - 0.5) * 1.4),
            2,
            1.25,
            chumBubbleMat
          );
        }
        bk.ringTimer -= dt;
        if (bk.ringTimer <= 0) {
          bk.ringTimer = 1.6;
          const aura = new THREE.Mesh(
            new THREE.RingGeometry(0.5, 0.95, 20),
            new THREE.MeshBasicMaterial({
              color: 0x8ef248,
              transparent: true,
              opacity: 0.55,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          aura.rotation.x = -Math.PI / 2;
          aura.position.set(bk.pos.x, SEA_Y + 0.12, bk.pos.z);
          scene.add(aura);
          shockRings.push({ mesh: aura, life: 1.5, maxLife: 1.5, expand: 4.5 });
        }
      }

      if (bk.life <= 0) {
        if (bk.mesh.parent) bk.mesh.parent.remove(bk.mesh);
        activeBuckets.splice(i, 1);
        continue;
      }
    }
    bk.mesh.position.copy(bk.pos);
  }
}

// ============================================================
// Explosions, Ship HP, Shark Distance Damage, Slow-Mo & Ragdolls
// ============================================================
function spawnHullSplinters(epicenter, count = 12) {
  const parts = [
    { geo: new THREE.BoxGeometry(1.1, 0.12, 0.32), mat: woodMat },
    { geo: new THREE.BoxGeometry(0.75, 0.12, 0.28), mat: darkWoodMat },
    { geo: new THREE.BoxGeometry(0.15, 0.7, 0.15), mat: railMat },
  ];
  for (let i = 0; i < count; i++) {
    const p = parts[i % parts.length];
    const m = new THREE.Mesh(p.geo, p.mat);
    const localP = new THREE.Vector3(
      (Math.random() - 0.5) * BOAT_HALF_W * 1.8,
      DECK_Y + Math.random() * 0.7,
      (Math.random() - 0.5) * BOAT_HALF_L * 1.8
    );
    boatLocalToWorld(localP, m.position);
    const out = m.position.clone().sub(epicenter).normalize();
    scene.add(m);
    debris.push({
      mesh: m,
      vel: new THREE.Vector3(out.x * (6 + Math.random() * 11), 8 + Math.random() * 14, out.z * (6 + Math.random() * 11)),
      angVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
      life: 12,
      buoyant: true,
    });
  }
}

function shatterBoat(epicenter, reason = 'blast') {
  if (!state.boatAlive) return;
  const pWorld = getPlayerWorldPos();
  state.boatAlive = false;
  state.shipHp = 0;
  boatGroup.visible = false;
  helmHud.classList.add('hidden');
  if (state.mode === 'helm') state.mode = 'deck';
  sound.playBoatShatter();
  spawnHullSplinters(epicenter, 42);

  // Launch goofy player ragdoll into the stratosphere
  spawnPlayerRagdoll(
    pWorld.add(new THREE.Vector3(0, 0.8, 0)),
    new THREE.Vector3((Math.random() - 0.5) * 10, 22, (Math.random() - 0.5) * 10)
  );
  if (reason === 'shark') {
    triggerEnding('《鯊魚拆船王》', '大白鯊暴怒環繞後猛烈衝撞船身，整艘小艇被撞碎沉入大海！', '慘遭拆船');
  } else {
    triggerEnding('《船底開天窗》', '炸藥威力太大或離船太近，船體耐久歸零炸成滿天木屑！', '慘烈爆笑');
  }
}

function damageBoat(amount, epicenter, reason = 'blast') {
  if (!state.boatAlive || state.endingTriggered || amount <= 0) return;
  state.shipHp = Math.max(0, state.shipHp - amount);
  const localEpi = worldToBoatLocal(epicenter);
  const toBoat = new THREE.Vector3(-localEpi.x, 0, -localEpi.z);
  if (toBoat.lengthSq() < 0.01) toBoat.set(1, 0, 0);
  toBoat.normalize();
  boatPhys.heaveVel += 3.8 + amount * 1.4;
  boatPhys.pitchVel += -toBoat.z * (1.2 + amount * 0.45);
  boatPhys.rollVel += toBoat.x * (1.4 + amount * 0.55);
  state.shakeAmt = Math.max(state.shakeAmt, 0.75 + amount * 0.35);
  flashScreen(0.45);
  sound.playHullCreak(1.3);

  if (state.shipHp <= 0) {
    shatterBoat(epicenter, reason);
  } else {
    spawnHullSplinters(epicenter, 10 + amount * 4);
    if (reason === 'shark') {
      showToast(`🦈💥 大白鯊猛撞船身！船體耐久 -${amount}（剩餘 ${state.shipHp}/${state.shipMaxHp}）！`, 3.6);
    } else {
      showToast(`💥 爆炸波及船身！船體耐久 -${amount}（剩餘 ${state.shipHp}/${state.shipMaxHp}）！`, 3.2);
    }
  }
}

function triggerExplosion(pos, packs, heldInHand = false, opts = {}) {
  const isEmpty = packs === 0;
  const isSub = Boolean(opts.isSubmunition);
  sound.playExplosion(packs,pos);
  flashScreen(isEmpty ? 0.25 : isSub ? 0.35 : Math.min(0.95, 0.45 + packs * 0.06));
  state.shakeAmt = Math.max(state.shakeAmt, isEmpty ? 0.15 : isSub ? 0.45 : Math.min(1.8, 0.35 + packs * 0.15));

  // Forced slow-motion + micro hit-stop + FOV punch for primary explosions!
  if (!isEmpty && !isSub) {
    state.hitStopTimer = 0.058;
    state.slowmoTimer = DEV_CONFIG.slowmoDuration;
    state.fovPunch = Math.min(20, 7 + packs * 1.4);
    if (DEV_CONFIG.slowmoDuration > 0) slowmoOverlay.classList.add('active');
    const distance=camera.position.distanceTo(pos);
    lens.impact(pos, THREE.MathUtils.clamp((36-distance)/25,0,1));
  }

  // Blast radius
  const radius = isEmpty ? 2.2 : DEV_CONFIG.blastBaseRadius + packs * DEV_CONFIG.blastRadiusPerPack;

  // Stage 2+ Global Fear surge on explosion!
  if (!isEmpty && currentStage.fearEnabled && DEV_CONFIG.globalFearMult > 0) {
    const fearAdd = (isSub ? 0.08 : 0.24 + packs * 0.03) * DEV_CONFIG.globalFearMult;
    state.globalFear = Math.min(1.0, state.globalFear + fearAdd);
  }

  // Firecrackers attachment: spawn 4 outward mini sub-bombs in rapid sequence!
  if (!isEmpty && !isSub && opts.mod === 'firecrackers') {
    const subPacks = Math.max(1, Math.round(packs * 0.45));
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
      const subPos = pos.clone().add(new THREE.Vector3(Math.cos(ang) * 0.6, 0.3, Math.sin(ang) * 0.6));
      const subMesh = createBombMesh(1, 1, true, 'none');
      subMesh.scale.setScalar(0.68);
      subMesh.position.copy(subPos);
      scene.add(subMesh);
      const outSpeed = 7.5 + Math.random() * 4.5;
      activeBombs.push({
        mesh: subMesh,
        packs: subPacks,
        mod: 'none',
        isSubmunition: true,
        fuseTotal: 0.9,
        fuseLeft: 0.24 + k * 0.16 + Math.random() * 0.06,
        lit: true,
        pos: subPos,
        vel: new THREE.Vector3(Math.cos(ang) * outSpeed, (pos.y < SEA_Y - 1 ? 3.5 : 6.5) + Math.random() * 3, Math.sin(ang) * outSpeed),
        angVel: new THREE.Vector3(10, 12, 9),
        state: pos.y < SEA_Y ? 'water' : 'air',
        lastTick: 1,
      });
    }
  }

  // Inject real traveling radial wave + crater into the sea surface mesh!
  if (!isEmpty) {
    const waveStrength = Math.min(6.5, (1.4 + packs * 0.52) * (isSub ? 0.65 : 1));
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

  // Distance-based immediate shockwave kick on the boat hull (tracks moving boatNav.pos & local yaw!)
  if (!isEmpty && state.boatAlive) {
    const dist = Math.max(2.0, Math.hypot(boatNav.pos.x - pos.x, boatNav.pos.z - pos.z));
    const localImp = worldToBoatLocal(pos);
    const toBoat = new THREE.Vector3(-localImp.x, 0, -localImp.z);
    if (toBoat.lengthSq() < 0.01) toBoat.set(1, 0, 0);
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
    bursts.push(plume(scene,pos,isSub ? Math.max(1, Math.floor(packs * 0.6)) : packs,landing=>{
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
  const lootBySpecies = { sardine: 0, puffer: 0, tuna: 0, sunfish: 0, oarfish: 0 };
  const lootEggs = [];
  let lootShark = false;
  let lootTotal = 0;

  // Launch fish into slapstick ragdoll! (and puff up surviving puffers nearby!)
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
    } else if (f.species === 'puffer' && f.pos.distanceTo(pos) <= radius * 2.1) {
      f.spookTimer = Math.max(f.spookTimer || 0, 4.2);
    }
  }

  // Stage 2: Armored Bomb-Swallowing Giant Anglerfish hit check!
  for (const a of anglers) {
    if (!a.alive) continue;
    const isInternal = opts.internalAngler === a;
    const dist = a.pos.distanceTo(pos);
    const maxReach = radius * 1.35 + 1.8;
    if (isInternal || (!isEmpty && (touches(a.mesh, pos, radius, 'angler') || dist <= maxReach))) {
      let dmg = 0;
      if (isInternal) {
        dmg = 9999;
      } else {
        const eff = Math.max(0, dist - 2.0);
        const falloff = Math.pow(Math.max(0, 1 - eff / maxReach), 1.3);
        // Thick iron armor blocks ~78% of external blast damage!
        dmg = Math.max(8, Math.round((22 + packs * 12) * falloff));
      }
      a.hp = Math.max(0, a.hp - dmg);
      if (a.hp <= 0) {
        a.alive = false;
        a.ragdoll = true;
        a.swallowedBomb = null;
        if (a.bellyGlow) a.bellyGlow.material.opacity = 0;
        a.bend = { y: 0.52, x: 0.36, speed: 7.5, dir: Math.random() < 0.5 ? 1 : -1 };
        a.vel.set((Math.random() - 0.5) * 12, 34 + packs * 1.5, (Math.random() - 0.5) * 12);
        a.angVel.set(9, 7, 10);
        state.anglersKilled += 1;
        state.score += ANGLER_BOUNTY;
        lootEggs.push(isInternal ? '巨鮟鱇吞彈內爆' : '裝甲巨鮟鱇');
        lootTotal += ANGLER_BOUNTY;
        showToast(
          isInternal
            ? `💥🐟 巨鮟鱇吞彈從肚子裡炸翻天！+$${ANGLER_BOUNTY}！`
            : `💥 硬生生炸穿裝甲巨鮟鱇！+$${ANGLER_BOUNTY}！`,
          4.0
        );
      } else {
        if (sound.ctx) sound.note(sound.ctx.currentTime, 660, 180, 0.22, 0.22);
        showToast(`🛡️ 鏘！巨鮟鱇鐵甲減傷（-${dmg}，剩 ${a.hp} HP）！用長引信＋偽裝魚頭誘牠吞彈秒殺！`, 3.6);
      }
    }
  }

  // Stage 2: Floating Explosive Gas Barrels chain-ignition!
  for (const gb of gasBarrels) {
    if (gb.exploded || gb.ignited) continue;
    if (gb.pos.distanceTo(pos) <= radius * 1.2 + 0.9) {
      gb.ignited = true;
      gb.fuseTimer = 0.22 + Math.random() * 0.18;
      state.barrelsPopped += 1;
      state.score += 60;
      state.eggsHit.push({ name: '引爆海上危險瓦斯桶', bonus: 60 });
      lootEggs.push('危險瓦斯桶');
      lootTotal += 60;
    }
  }

  // Stage 2: Seabed Hydrothermal Geysers eruption!
  for (const gy of geysers) {
    if (!isEmpty && gy.pos.distanceTo(pos) <= radius * 1.25 + 1.8) {
      const wasIdle = gy.eruptTimer <= 0;
      gy.eruptTimer = 12.0;
      if (!gy.rewarded) {
        gy.rewarded = true;
        state.score += 180;
        state.eggsHit.push({ name: '炸醒海底地熱噴泉', bonus: 180 });
        lootEggs.push('海底地熱噴泉');
        lootTotal += 180;
      }
      if (wasIdle) {
        showToast('🌋 海底地熱噴泉大噴發！深海皇帶魚全被沖上淺水了！', 3.8);
      }
    }
  }

  // Stage 2: Sunken Eldritch Ancient Idol destruction!
  if (ancientIdol && !ancientIdol.destroyed && !isEmpty) {
    const idDist = ancientIdol.pos.distanceTo(pos);
    const idReach = radius * 1.3 + 2.4;
    if (idDist <= idReach) {
      const falloff = Math.pow(Math.max(0.15, 1 - Math.max(0, idDist - 1.8) / idReach), 1.2);
      const dmg = Math.max(15, Math.round((34 + packs * 22) * falloff));
      ancientIdol.hp = Math.max(0, ancientIdol.hp - dmg);
      const violetRing = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 1.15, 48),
        new THREE.MeshBasicMaterial({ color: 0xd06bff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
      );
      violetRing.rotation.x = -Math.PI / 2;
      violetRing.position.set(ancientIdol.pos.x, SEA_Y + 0.3, ancientIdol.pos.z);
      scene.add(violetRing);
      shockRings.push({ mesh: violetRing, life: 1.6, maxLife: 1.6, expand: 18, baseOpacity: 0.9 });

      if (ancientIdol.hp <= 0) {
        ancientIdol.destroyed = true;
        ancientIdol.floatingHead = true;
        ancientIdol.vel.set((Math.random() - 0.5) * 6, 36, (Math.random() - 0.5) * 6);
        ancientIdol.angVel.set(4, 7, 5);
        state.idolDestroyed = true;
        state.score += 900;
        state.eggsHit.push({ name: '🗿 炸碎深淵古神石像（黃金鴨神降臨）', bonus: 900 });
        lootEggs.push('深淵古神石像');
        lootTotal += 900;
        spawnRubberDucks(ancientIdol.pos.clone(), true);
        showToast('🐙💥 深淵古神石像徹底炸裂！+$900 並噴出滿海黃金橡膠鴨！', 4.6);
      } else {
        const pct = Math.ceil((ancientIdol.hp / ancientIdol.maxHp) * 100);
        ancientIdol.eyeMat.color.setHex(0xff3be8);
        showToast(`🗿 海底古神石像龜裂震動！（-${dmg}，剩餘耐久 ${pct}%）`, 3.4);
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
      state.eggsHit.push({ name: `海底彩蛋：${e.name}`, bonus: e.bonus });
      state.score += e.bonus;
      lootEggs.push(e.name);
      lootTotal += e.bonus;
      if (e.type === 'chest') spawnRubberDucks(e.mesh.position.clone());
      else showToast(`🎉 炸飛彩蛋：${e.name}！+$${e.bonus}`);
    }
  }

  // Great White Shark HP + distance damage falloff + 25s enraged surround!
  if (shark.alive) {
    const isInternalShark = Boolean(opts.internalShark);
    const centerDist = shark.pos.distanceTo(pos);
    const bodyHit = !isEmpty && touches(shark.mesh, pos, 0.65, 'shark');
    const effDist = isInternalShark || bodyHit ? 0 : Math.max(0, centerDist - 2.4);
    const maxDmgDist = isEmpty ? 8.5 : radius * 1.55 + 2.2;

    if (isInternalShark || effDist <= maxDmgDist) {
      let dmg = 0;
      if (isInternalShark) {
        dmg = 9999;
      } else if (isEmpty) {
        dmg = 5;
      } else {
        // Closer = massive damage, farther away = much less damage!
        const ratio = Math.max(0, 1 - effDist / maxDmgDist);
        const falloff = Math.pow(ratio, 1.45);
        const peakDmg = 58 + packs * 30;
        dmg = Math.max(7, Math.round(peakDmg * falloff));
      }

      shark.hp = Math.max(0, shark.hp - dmg);
      if (shark.hp <= 0) {
        const bounty = currentStage.sharkBounty || SHARK_BOUNTY;
        shark.alive = false;
        shark.ragdoll = true;
        shark.swallowedBomb = null;
        if (shark.bellyGlow) shark.bellyGlow.material.opacity = 0;
        shark.bend = { y: 0.55, x: 0.35, speed: 7.5, dir: Math.random() < 0.5 ? 1 : -1 };
        shark.vel.set((Math.random() - 0.5) * 14, 29, (Math.random() - 0.5) * 14);
        shark.angVel.set(10, 7, 12);
        state.score += bounty;
        lootShark = true;
        lootTotal += bounty;
        showToast(
          isInternalShark
            ? `🦈💥 大白鯊吞下炸彈從體內炸上天！+$${bounty}！`
            : `🦈💥 成功炸飛大白鯊！+$${bounty}（可繼續釣魚）`,
          4.2
        );
      } else {
        // Wounded non-lethally -> enters 25-second enraged orbit around the ship before ramming!
        const away = shark.pos.clone().sub(pos);
        if (away.lengthSq() > 0.01) shark.vel.addScaledVector(away.normalize(), 5.5);
        spawnWaterRipple(shark.pos.x, shark.pos.z, 0.65, 5.5, 1.25, 0.8);
        if (shark.state !== 'enraged' && shark.state !== 'ram') {
          shark.state = 'enraged';
          shark.stateTimer = currentStage.sharkTauntDuration || DEV_CONFIG.sharkTauntDuration;
          shark.orbitAngle = Math.atan2(shark.pos.z - boatNav.pos.z, shark.pos.x - boatNav.pos.x);
          sound.playSharkTaunt(shark.pos);
          showToast(
            `🦈💢 大白鯊受傷暴怒（-${dmg} HP，剩 ${shark.hp}/${shark.maxHp}）！環繞船隻 ${Math.round(shark.stateTimer)} 秒後撞船！`,
            4.4
          );
        } else {
          sound.playSharkTaunt(shark.pos);
          showToast(
            `💥 再創大白鯊 -${dmg} HP！（剩 ${shark.hp}/${shark.maxHp} · ${Math.ceil(shark.stateTimer)}s 後撞船）`,
            3.4
          );
        }
      }
    }
  }

  if (!isSub || lootTotal > 0) {
    sound.reward(lootTotal);
    showLootPopup(lootBySpecies, lootEggs, lootShark, lootTotal, isEmpty);
  }

  // BIG CATCH bonus juice: extra slow-mo, bigger hit-stop, FOV punch & golden ring!
  const catchCount = Object.values(lootBySpecies).reduce((a, b) => a + b, 0);
  if (!isEmpty && !isSub && (catchCount >= 10 || lootShark || state.idolDestroyed)) {
    state.hitStopTimer = 0.085;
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
      if (other.isSubmunition) continue;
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

  // Self-destruct / Boat HP distance damage checks
  if (heldInHand && !isEmpty) {
    spawnPlayerRagdoll(getPlayerWorldPos(), new THREE.Vector3((Math.random() - 0.5) * 6, 26, (Math.random() - 0.5) * 6));
    shatterBoat(pos, 'blast');
    triggerEnding('《自爆藝術家》', '引信燒完你還拿在手上，當場原地升天！', '手滑冠軍');
    return;
  }

  const localBlast = worldToBoatLocal(pos);
  const boatDist = Math.hypot(
    Math.max(0, Math.abs(localBlast.x) - BOAT_HALF_W * 0.55),
    Math.max(0, Math.abs(localBlast.z) - BOAT_HALF_L * 0.55)
  );
  if (!isEmpty && state.boatAlive) {
    if (boatDist < Math.max(2.4, radius * 0.42)) {
      damageBoat(state.shipMaxHp, pos, 'blast');
    } else if (boatDist < Math.max(3.5, radius * 0.58)) {
      damageBoat(2, pos, 'blast');
    } else if (boatDist < Math.max(4.6, radius * 0.72)) {
      damageBoat(1, pos, 'blast');
    }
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
  waterMat.uniforms.time.value = waveTime;
  waterMat.uniforms.boatPos.value.set(boatNav.pos.x, boatNav.pos.z);
  waterMat.uniforms.boatYaw.value = boatNav.yaw;
  waterMat.uniforms.boatAlive.value = state.boatAlive ? 1.0 : 0.0;

  // Advance active explosion wave impulses and check delayed impact on boat hull
  for (let i = waterImpulses.length - 1; i >= 0; i--) {
    const imp = waterImpulses[i];
    imp.age += dt;
    const waveFront = imp.age * imp.speed;
    if (!imp.hitBoat && state.boatAlive) {
      const rx = imp.x - boatNav.pos.x;
      const rz = imp.z - boatNav.pos.z;
      const distToBoat = Math.hypot(rx, rz);
      if (waveFront >= distToBoat - 2.0) {
        imp.hitBoat = true;
        const falloff = Math.max(0.15, Math.min(1.2, imp.strength / (1.5 + distToBoat * 0.08)));
        const localImp = worldToBoatLocal(new THREE.Vector3(imp.x, DECK_Y, imp.z));
        const lLen = Math.hypot(localImp.x, localImp.z) || 1;
        const dirX = -localImp.x / lLen;
        const dirZ = -localImp.z / lLen;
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

  // --- Tank-Style Throttle + Water Inertia & Steering Physics ---
  if (state.phase === 'playing') {
    const gearInfo = THROTTLE_GEARS[String(boatNav.throttle)] || THROTTLE_GEARS['0'];
    const targetSpeed = gearInfo.speed;

    if (boatNav.throttle === 0) {
      // Braking on water is hard! Zero throttle only relies on low water drag to coast down.
      boatNav.speed *= Math.pow(0.48, dt);
      if (Math.abs(boatNav.speed) < 0.04) boatNav.speed = 0;
    } else {
      // Counter-thrusting in reverse brakes harder than coasting, forward thrust builds steadily.
      const reversingAgainstMomentum = Math.sign(targetSpeed) !== 0 && Math.sign(boatNav.speed) !== 0 && Math.sign(targetSpeed) !== Math.sign(boatNav.speed);
      const accel = reversingAgainstMomentum ? 4.2 : 2.65;
      const diff = targetSpeed - boatNav.speed;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), accel * dt);
      boatNav.speed += step;
    }

    // Steering input only active while at the helm (throttle stays wherever you left it!)
    let steerInput = 0;
    if (state.mode === 'helm' && !state.devOpen) {
      if (keys['KeyA'] || keys['ArrowLeft']) steerInput += 1;
      if (keys['KeyD'] || keys['ArrowRight']) steerInput -= 1;
    }
    boatNav.steerVisual = THREE.MathUtils.lerp(boatNav.steerVisual, steerInput, Math.min(1, 6.5 * dt));

    const speedFactor = 0.52 + Math.min(1, Math.abs(boatNav.speed) / 6.0) * 0.52;
    const revSign = boatNav.speed < -0.7 ? -0.85 : 1.0;
    const targetAngVel = steerInput * 0.92 * speedFactor * revSign;
    const angRate = steerInput !== 0 ? 2.6 : 1.75; // Noticeable angular inertia on water!
    boatNav.angVel = THREE.MathUtils.lerp(boatNav.angVel, targetAngVel, Math.min(1, angRate * dt));

    const deltaYaw = boatNav.angVel * dt;
    if (Math.abs(deltaYaw) > 0.00001) {
      boatNav.yaw += deltaYaw;
      if (!state.inWater) {
        player.yaw += deltaYaw;
        player.periYaw += deltaYaw;
      }
    }

    // Forward direction of boat is local -Z -> world (-sin(yaw), 0, -cos(yaw))
    const fwdX = -Math.sin(boatNav.yaw);
    const fwdZ = -Math.cos(boatNav.yaw);
    boatNav.vel.set(fwdX * boatNav.speed, 0, fwdZ * boatNav.speed);
    boatNav.pos.x += boatNav.vel.x * dt;
    boatNav.pos.z += boatNav.vel.z * dt;

    // Soft sea-buoy boundary so unmanned ship never sails off the ocean plane!
    if (boatNav.boundaryToastCd > 0) boatNav.boundaryToastCd -= dt;
    const distFromOrigin = Math.hypot(boatNav.pos.x, boatNav.pos.z);
    if (distFromOrigin > BOAT_MAX_RANGE) {
      const nx = boatNav.pos.x / distFromOrigin;
      const nz = boatNav.pos.z / distFromOrigin;
      boatNav.pos.x = nx * BOAT_MAX_RANGE;
      boatNav.pos.z = nz * BOAT_MAX_RANGE;
      boatNav.speed *= 0.35;
      if (boatNav.boundaryToastCd <= 0) {
        boatNav.boundaryToastCd = 3.5;
        showToast('🌊 已抵達海域邊界！請轉舵掉頭或拉回油門！', 2.4);
      }
    }

    // Subtle wake ripples when cruising
    if (Math.abs(boatNav.speed) > 0.7) {
      boatNav.wakeTimer -= dt;
      if (boatNav.wakeTimer <= 0) {
        boatNav.wakeTimer = THREE.MathUtils.clamp(0.52 - Math.abs(boatNav.speed) * 0.032, 0.18, 0.48);
        const bowW = boatLocalToWorld(new THREE.Vector3(0, SEA_Y, boatNav.speed > 0 ? -BOAT_HALF_L - 0.9 : BOAT_HALF_L + 0.3));
        spawnWaterRipple(bowW.x, bowW.z, 0.35, 2.4 + Math.abs(boatNav.speed) * 0.22, 1.05, 0.42);
      }
    }

    if (state.mode === 'helm') {
      helmSpeedEl.textContent = `${boatNav.speed.toFixed(1)} m/s`;
    }
  } else {
    boatNav.vel.set(0, 0, 0);
  }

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

  // Apply ambient sea bob + explosion heave/tilt + driving bank & bow lift
  const idleHeave = Math.sin(waveTime * 1.25) * 0.06;
  const speedPitch = THREE.MathUtils.clamp(boatNav.speed * 0.0085, -0.05, 0.09);
  const turnRoll = THREE.MathUtils.clamp(-boatNav.angVel * 0.14 * Math.min(1, Math.abs(boatNav.speed) / 4.5 + 0.25), -0.14, 0.14);
  boatGroup.position.set(
    boatNav.pos.x,
    idleHeave + THREE.MathUtils.clamp(boatPhys.heaveY, -1.8, 3.2),
    boatNav.pos.z
  );
  boatGroup.rotation.y = boatNav.yaw;
  boatGroup.rotation.z = Math.sin(waveTime * 1.1) * 0.015 + turnRoll + THREE.MathUtils.clamp(boatPhys.roll, -0.45, 0.45);
  boatGroup.rotation.x = Math.cos(waveTime * 0.85) * 0.012 + speedPitch + THREE.MathUtils.clamp(boatPhys.pitch, -0.38, 0.38);

  // Animate bow steering wheel spokes & tank-style throttle lever pitch!
  if (wheelSpokes) {
    wheelSpokes.rotation.z = THREE.MathUtils.lerp(wheelSpokes.rotation.z, boatNav.steerVisual * 1.35, Math.min(1, 8 * dt));
  }
  if (throttleHandlePivot) {
    // Push forward (-X rotation) for positive gears, pull back (+X rotation) for reverse (-1)
    const targetLeverX = -boatNav.throttle * 0.28;
    throttleHandlePivot.rotation.x = THREE.MathUtils.lerp(throttleHandlePivot.rotation.x, targetLeverX, Math.min(1, 12 * dt));
  }
}

// Invisible boat hull collider (rotated & translated with the moving boat!)
const _hullTmpLocal = new THREE.Vector3();
function bounceOffBoatHull(pos, vel, radius = 0.6, horizontalOnly = false) {
  if (!state.boatAlive) return;
  worldToBoatLocal(pos, _hullTmpLocal);
  const minX = -BOAT_HALF_W - radius;
  const maxX = BOAT_HALF_W + radius;
  const minZ = -BOAT_HALF_L - 1.35 - radius; // Covers pointed bow
  const maxZ = BOAT_HALF_L + radius;
  const minY = DECK_Y - 1.35 - radius * 0.45;
  const maxY = horizontalOnly ? DECK_Y + 2.0 : DECK_Y - 0.05;

  if (_hullTmpLocal.x <= minX || _hullTmpLocal.x >= maxX || _hullTmpLocal.z <= minZ || _hullTmpLocal.z >= maxZ) return;
  if (_hullTmpLocal.y <= minY || _hullTmpLocal.y >= maxY) return;

  const dL = _hullTmpLocal.x - minX;
  const dR = maxX - _hullTmpLocal.x;
  const dF = _hullTmpLocal.z - minZ;
  const dB = maxZ - _hullTmpLocal.z;
  const dBot = horizontalOnly ? Infinity : _hullTmpLocal.y - minY;

  const c = Math.cos(boatNav.yaw);
  const s = Math.sin(boatNav.yaw);
  let lvx = vel.x * c - vel.z * s;
  let lvz = vel.x * s + vel.z * c;

  const m = Math.min(dL, dR, dF, dB, dBot);
  const bounce = 0.55;
  if (m === dL) {
    _hullTmpLocal.x = minX;
    if (lvx > 0) lvx = -lvx * bounce;
    lvx -= 0.25;
  } else if (m === dR) {
    _hullTmpLocal.x = maxX;
    if (lvx < 0) lvx = -lvx * bounce;
    lvx += 0.25;
  } else if (m === dF) {
    _hullTmpLocal.z = minZ;
    if (lvz > 0) lvz = -lvz * bounce;
    lvz -= 0.25;
  } else if (m === dB) {
    _hullTmpLocal.z = maxZ;
    if (lvz < 0) lvz = -lvz * bounce;
    lvz += 0.25;
  } else {
    _hullTmpLocal.y = minY;
    if (vel.y > 0) vel.y = -vel.y * bounce;
  }
  boatLocalToWorld(_hullTmpLocal, pos);
  vel.x = lvx * c + lvz * s;
  vel.z = -lvx * s + lvz * c;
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
  puffer:  { entryY: 0.26, dragY: 0.05, dragXZ: 0.16, dragAng: 0.12, buoyancy: 9.4, maxDepth: 1.4, rollRate: 3.1, wobble: 0.18, bubbles: 3 },
  tuna:    { entryY: 0.45, dragY: 0.09, dragXZ: 0.22, dragAng: 0.16, buoyancy: 5.2, maxDepth: 3.2, rollRate: 1.8, wobble: 0.25, bubbles: 4 },
  oarfish: { entryY: 0.50, dragY: 0.12, dragXZ: 0.28, dragAng: 0.22, buoyancy: 4.1, maxDepth: 4.2, rollRate: 1.35, wobble: 0.45, bubbles: 5 },
  sunfish: { entryY: 0.58, dragY: 0.16, dragXZ: 0.34, dragAng: 0.28, buoyancy: 3.0, maxDepth: 5.2, rollRate: 0.95, wobble: 0.65, bubbles: 7 },
};

const chumBubbleMat = new THREE.MeshBasicMaterial({ color: 0xa4ff4f, transparent: true, opacity: 0.78 });

function spawnSplashBubbles(pos, count, scale = 1.0, mat = bubbleMat) {
  for (let i = 0; i < count; i++) {
    if (debris.length >= 195) break;
    const b = new THREE.Mesh(bubbleGeo, mat);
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
  return species === 'sunfish' ? 1.08
    : species === 'oarfish' ? 0.92
    : species === 'tuna' ? 0.67
    : species === 'puffer' ? 0.48
    : 0.32;
}

function updateFish(dt) {
  const count = fishes.length;
  const maxStepDt = Math.min(dt, 0.05);
  const fearActive = Boolean(currentStage.fearEnabled) && DEV_CONFIG.globalFearMult > 0;

  // Global Fear slowly decays back toward the stage baseline between blasts
  if (fearActive) {
    const baseFear = currentStage.baseGlobalFear || 0;
    if (state.globalFear > baseFear) {
      state.globalFear = Math.max(baseFear, state.globalFear - 0.035 * dt);
    } else if (state.globalFear < baseFear) {
      state.globalFear = Math.min(baseFear, state.globalFear + 0.05 * dt);
    }
  } else {
    state.globalFear = 0;
  }

  for (let i = 0; i < count; i++) {
    const f = fishes[i];
    if (f.ragdoll) {
      const hullPad = f.species === 'sunfish' ? 1.1 : f.species === 'tuna' ? 0.68 : 0.42;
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

      // Chance to land & pile up inside the moving boat!
      const localFishP = state.boatAlive ? worldToBoatLocal(f.pos, _hullTmpLocal) : null;
      if (
        localFishP &&
        f.vel.y < 0 &&
        Math.abs(localFishP.x) < BOAT_HALF_W - 0.3 &&
        Math.abs(localFishP.z) < BOAT_HALF_L - 0.3 &&
        localFishP.y <= DECK_Y + 0.22 &&
        localFishP.y >= DECK_Y - 0.6
      ) {
        localFishP.y = DECK_Y + 0.22;
        boatLocalToWorld(localFishP, f.pos);
        f.vel.copy(boatNav.vel);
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

    // Gentle pull toward patrol area around the boat (or sonic-flushed shallow band!)
    let effMinY = cfg.depthMin;
    let effMaxY = cfg.depthMax;
    if (f.sonicLiftTimer > 0) {
      f.sonicLiftTimer -= dt;
      effMinY = -6.5;
      effMaxY = -2.2;
      f.vel.y += 9.5 * dt;
    }

    // Independent Lure / Chum Buckets strongly pull nearby fish into a feeding ball & calm their fear!
    let luredByBait = false;
    for (let k = 0; k < activeBuckets.length; k++) {
      const bk = activeBuckets[k];
      if (bk.state !== 'water' || bk.life <= 1.2) continue;
      const bdx = bk.pos.x - fx;
      const bdy = Math.max(cfg.depthMin, bk.pos.y - 2.6) - fy;
      const bdz = bk.pos.z - fz;
      const hDist = Math.hypot(bdx, bdz);
      const bd = Math.hypot(bdx, bdy * 0.45, bdz);
      if (hDist < 26 && bd > 0.5) {
        const pull = (16.0 * dt) / Math.max(1.2, bd);
        f.vel.x += bdx * pull;
        f.vel.y += bdy * pull * 0.7;
        f.vel.z += bdz * pull;
        effMinY = Math.min(effMinY, Math.max(SEABED_Y + 1.5, bk.pos.y - 6.0));
        effMaxY = Math.max(effMaxY, Math.min(-1.0, bk.pos.y - 0.6));
        luredByBait = true;
      }
    }

    // Stage 2+ Global Fear + Per-Species Local Fear bomb dodging!
    // Disguised bombs never trigger fear; chum-lured fish have greatly suppressed fear!
    let fearDodging = false;
    const fearCfg = cfg.fear || { sensitivity: 1.0, detectRadius: 11.0, fleeSpeed: 2.0, decay: 0.28 };
    if (fearActive) {
      let dodgeX = 0, dodgeY = 0, dodgeZ = 0;
      const globalMult = (1 + state.globalFear * 0.85) * DEV_CONFIG.globalFearMult;
      const detectR = fearCfg.detectRadius * globalMult;
      for (let k = 0; k < activeBombs.length; k++) {
        const bm = activeBombs[k];
        if (bm.state !== 'water' || bm.mod === 'disguise' || bm.isSubmunition) continue;
        const dx = fx - bm.pos.x;
        const dy = fy - bm.pos.y;
        const dz = fz - bm.pos.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < detectR && d > 0.05) {
          const proximity = 1 - d / detectR;
          const suppress = luredByBait ? 0.22 : 1.0;
          f.localFear = Math.min(1.0, (f.localFear || 0) + proximity * fearCfg.sensitivity * globalMult * suppress * 2.4 * dt);
          const push = (14.5 + state.globalFear * 11.0) * fearCfg.sensitivity * suppress * proximity * dt / d;
          dodgeX += dx * push;
          dodgeY += dy * push * 0.35;
          dodgeZ += dz * push;
          fearDodging = true;
        }
      }
      if (fearDodging) {
        f.vel.x += dodgeX;
        f.vel.y += dodgeY;
        f.vel.z += dodgeZ;
      } else if (f.localFear > 0) {
        f.localFear = Math.max(0, f.localFear - fearCfg.decay * (luredByBait ? 2.4 : 1.0) * dt);
      }
    } else {
      f.localFear = 0;
    }

    const midY = (effMinY + effMaxY) * 0.5;
    const home = f.homePos || { x: 0, z: -12 };
    const homeR = f.homeRadius || 14;
    const tcX = home.x - fx;
    const tcY = midY - fy;
    const tcZ = home.z - fz;
    const tcLen = Math.hypot(tcX, tcY, tcZ);
    if (!luredByBait && !fearDodging && tcLen > homeR) {
      const pull = (4.2 * dt) / tcLen;
      f.vel.x += tcX * pull;
      f.vel.y += tcY * pull;
      f.vel.z += tcZ * pull;
    }
    if (f.pos.y > effMaxY) f.vel.y -= 6 * dt;
    if (f.pos.y < effMinY) f.vel.y += 6 * dt;

    // Panicked burst away when a bomb splashes nearby OR when actively dodging out of fear!
    let speedMul = luredByBait ? 1.38 : 1.0;
    let tailRate = Math.min(14, 6.2 / cfg.scale);
    if (fearActive && f.localFear > 0.12 && !luredByBait) {
      const fleeBoost = THREE.MathUtils.lerp(1.0, fearCfg.fleeSpeed * (1 + state.globalFear * 0.25), f.localFear);
      speedMul = Math.max(speedMul, fleeBoost);
      tailRate *= 1 + f.localFear * 1.1;
    }
    if (f.spookTimer > 0 && !luredByBait) {
      f.spookTimer -= dt;
      speedMul = Math.max(speedMul, f.species === 'puffer' ? 1.65 : 2.45);
      tailRate *= 2.0;
      if (f.spookDir) f.vel.addScaledVector(f.spookDir, 18 * dt);
    }
    if (f.species === 'puffer') {
      const targetPuff = (f.spookTimer > 0 || f.localFear > 0.35) ? 1.0 : 0.0;
      f.puffRatio = THREE.MathUtils.lerp(f.puffRatio || 0, targetPuff, Math.min(1, (targetPuff > 0 ? 9 : 2.5) * dt));
      const baseS = f.mesh.userData.baseScale || 3 * cfg.scale;
      f.mesh.scale.setScalar(baseS * (1 + f.puffRatio * 0.78));
    }

    const vLen = Math.hypot(f.vel.x, f.vel.y, f.vel.z) || 1;
    const vScale = (cfg.speed * speedMul) / vLen;
    f.vel.x *= vScale;
    const maxVy = cfg.speed * (f.sonicLiftTimer > 0 || luredByBait ? 0.72 : 0.28) * speedMul;
    f.vel.y = THREE.MathUtils.clamp(f.vel.y * vScale, -maxVy, maxVy);
    f.vel.z *= vScale;
    f.pos.addScaledVector(f.vel, dt);
    if (f.pos.y > effMaxY || f.pos.y < effMinY) {
      f.pos.y = THREE.MathUtils.clamp(f.pos.y, effMinY, effMaxY);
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

function updateAnglers(dt) {
  for (const a of anglers) {
    if (!a.mesh) continue;
    const baseS = a.mesh.userData.baseScale || 7.95;

    if (a.ragdoll) {
      a.mesh.scale.setScalar(baseS);
      if (a.floating) {
        const bob = Math.sin(waveTime * 1.5 + a.floatPhase) * 0.13;
        a.pos.y = THREE.MathUtils.lerp(a.pos.y, SEA_Y + 0.14 + bob, Math.min(1, 3.0 * dt));
        a.pos.x += a.vel.x * dt;
        a.pos.z += a.vel.z * dt;
        a.vel.x *= Math.pow(0.3, dt);
        a.vel.z *= Math.pow(0.3, dt);
        bounceOffBoatHull(a.pos, a.vel, 1.9, true);
        a.mesh.rotation.z = THREE.MathUtils.lerp(a.mesh.rotation.z, a.floatRoll, Math.min(1, 2.4 * dt));
        a.mesh.rotation.x = THREE.MathUtils.lerp(a.mesh.rotation.x, Math.sin(waveTime * 1.1) * 0.06, Math.min(1, 2.4 * dt));
        a.mesh.position.copy(a.pos);
        poseSwimmer(a.mesh, 'float', waveTime, a.phase, dt, a.bend);
        continue;
      }
      a.vel.y -= 18 * dt;
      a.pos.addScaledVector(a.vel, dt);
      bounceOffBoatHull(a.pos, a.vel, 1.8, false);
      a.mesh.position.copy(a.pos);
      a.mesh.rotation.x += a.angVel.x * dt;
      a.mesh.rotation.y += a.angVel.y * dt;
      a.mesh.rotation.z += a.angVel.z * dt;
      poseSwimmer(a.mesh, 'blast', waveTime, a.phase, dt, a.bend);
      if (a.pos.y <= SEA_Y + 0.12 && a.vel.y <= 1.0) {
        a.floating = true;
        a.floatRoll = (Math.random() < 0.5 ? 1 : -1) * Math.PI * 0.53;
        if (a.bend) a.bend.floatSign = Math.sin(a.floatRoll) >= 0 ? 1 : -1;
        a.vel.y = 0;
        bursts.push(burst(scene, new THREE.Vector3(a.pos.x, SEA_Y, a.pos.z), 3, true));
        spawnWaterRipple(a.pos.x, a.pos.z, 0.55, 6.0, 1.4, 0.8);
        sound.playSplash(0.95, a.pos);
      }
      continue;
    }

    // Pulse bioluminescent lantern lure
    const bulb = a.mesh.getObjectByName('lureBulb');
    if (bulb) {
      bulb.scale.setScalar(0.88 + Math.sin(waveTime * 6.5 + a.phase) * 0.22);
    }

    // Handle countdown & dramatic glowing belly swelling when a lit bomb was swallowed!
    if (a.swallowedBomb) {
      const sb = a.swallowedBomb;
      sb.fuseLeft -= dt;
      const tick = Math.ceil(sb.fuseLeft);
      if (tick < (sb.lastTick ?? 99) && tick >= 0) {
        sb.lastTick = tick;
        sound.playFuseTick(true, a.pos);
      }
      const progressRatio = 1 - THREE.MathUtils.clamp(sb.fuseLeft / Math.max(0.2, sb.fuseTotal), 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(waveTime * (14 + progressRatio * 24));
      a.mesh.scale.setScalar(baseS * (1 + progressRatio * 0.36 + pulse * 0.08));
      if (a.bellyGlow) {
        a.bellyGlow.material.opacity = 0.45 + pulse * 0.45;
        a.bellyGlow.scale.setScalar(0.9 + progressRatio * 0.65 + pulse * 0.2);
      }
      if (Math.random() < 12 * dt) spawnSplashBubbles(a.pos, 1, 1.35);

      if (sb.fuseLeft <= 0) {
        const blastPos = a.pos.clone();
        if (state.trackingBomb === a) {
          state.trackingBomb = null;
          state.trackBlastPos = blastPos.clone();
          state.trackDist = 17;
        }
        a.swallowedBomb = null;
        triggerExplosion(blastPos, Math.max(3, sb.packs + 2), false, { internalAngler: a, mod: sb.mod });
        continue;
      }
    } else {
      a.mesh.scale.setScalar(baseS);
      if (a.bellyGlow) a.bellyGlow.material.opacity = 0;
    }

    // Check for enticing lit bomb in water to GULP down!
    let targetBomb = null;
    let bestScore = Infinity;
    if (!a.swallowedBomb && state.phase === 'playing') {
      for (const b of activeBombs) {
        if (b.state !== 'water' || !b.lit || b.isSubmunition || b.fuseLeft <= 0.12) continue;
        const d = a.pos.distanceTo(b.pos);
        const attractRange = b.mod === 'disguise' ? 21.0 : b.pos.y < -14.5 ? 8.2 : 0;
        if (d < attractRange && d < bestScore) {
          bestScore = d;
          targetBomb = b;
        }
      }
    }

    if (targetBomb) {
      const toB = targetBomb.pos.clone().sub(a.pos);
      const dist = toB.length();
      if (dist < 2.75) {
        // GULP! Swallow the lit bomb whole!
        a.swallowedBomb = {
          packs: targetBomb.packs,
          mod: targetBomb.mod,
          fuseLeft: targetBomb.fuseLeft,
          fuseTotal: Math.max(0.5, targetBomb.fuseLeft),
          lastTick: Math.ceil(targetBomb.fuseLeft),
        };
        if (state.trackingBomb === targetBomb) {
          state.trackingBomb = a;
        }
        if (targetBomb.mesh.parent) targetBomb.mesh.parent.remove(targetBomb.mesh);
        const idx = activeBombs.indexOf(targetBomb);
        if (idx !== -1) activeBombs.splice(idx, 1);
        sound.playSharkBite();
        spawnSplashBubbles(a.pos, 7, 1.5);
        showToast('😱 裝甲巨鮟鱇一口吞下燃燒中的炸彈！肚子發紅光倒數中！', 3.6);
      } else {
        toB.normalize();
        a.vel.lerp(toB.multiplyScalar(11.5), Math.min(1, 5.0 * dt));
      }
    } else {
      // Deep-trench prowling orbit
      a.orbitAngle += dt * 0.34;
      const r = 11.5 + Math.sin(a.orbitAngle * 1.8 + a.phase) * 5.0;
      const desired = new THREE.Vector3(
        Math.sin(a.orbitAngle) * r,
        THREE.MathUtils.clamp(-24.5 + Math.sin(a.orbitAngle * 2.2 + a.phase) * 3.2, SEABED_Y + 2.2, -18.5),
        -15 - Math.cos(a.orbitAngle) * 7.5
      );
      const dir = desired.sub(a.pos).normalize();
      a.vel.lerp(dir.multiplyScalar(a.swallowedBomb ? 2.4 : 4.6), Math.min(1, 2.4 * dt));
    }

    a.pos.addScaledVector(a.vel, dt);
    a.pos.y = THREE.MathUtils.clamp(a.pos.y, SEABED_Y + 1.8, -4.0);
    a.mesh.position.copy(a.pos);
    _fishTmpLook.set(a.pos.x + a.vel.x, a.pos.y + a.vel.y, a.pos.z + a.vel.z);
    a.mesh.lookAt(_fishTmpLook);
    poseSwimmer(a.mesh, 'swim', waveTime * (targetBomb || a.swallowedBomb ? 8.5 : 3.6), a.phase, dt);
  }
}

function updateStageSetpieces(dt) {
  // 1. Floating Explosive Gas Barrels
  for (let i = gasBarrels.length - 1; i >= 0; i--) {
    const gb = gasBarrels[i];
    if (gb.exploded) continue;
    gb.orbitAngle += dt * 0.11 * (i % 2 ? 1 : -1);
    const targetX = Math.cos(gb.orbitAngle) * gb.orbitRadius;
    const targetZ = -11 + Math.sin(gb.orbitAngle) * (gb.orbitRadius * 0.72);
    gb.vel.x = THREE.MathUtils.lerp(gb.vel.x, (targetX - gb.pos.x) * 0.45, Math.min(1, 1.5 * dt));
    gb.vel.z = THREE.MathUtils.lerp(gb.vel.z, (targetZ - gb.pos.z) * 0.45, Math.min(1, 1.5 * dt));
    gb.pos.x += gb.vel.x * dt;
    gb.pos.z += gb.vel.z * dt;
    if (!gb.ignited && state.boatAlive && state.phase === 'playing') {
      worldToBoatLocal(gb.pos, _hullTmpLocal);
      if (Math.abs(_hullTmpLocal.x) < BOAT_HALF_W + 0.95 && Math.abs(_hullTmpLocal.z) < BOAT_HALF_L + 1.45) {
        gb.ignited = true;
        gb.fuseTimer = 0.95;
        sound.playFuseTick(true, gb.pos);
        sound.playHullCreak(0.9);
        showToast('⚠️ 船身撞到海上瓦斯桶！快拉倒車遠離！', 2.4);
      }
    }
    bounceOffBoatHull(gb.pos, gb.vel, 1.15, true);
    const bob = Math.sin(waveTime * 2.2 + gb.phase) * 0.12;
    gb.pos.y = SEA_Y + 0.12 + bob;
    gb.mesh.position.copy(gb.pos);
    gb.mesh.rotation.x = Math.sin(waveTime * 1.6 + gb.phase) * 0.14;
    gb.mesh.rotation.y += dt * 0.35;

    if (gb.ignited) {
      gb.fuseTimer -= dt;
      gb.mesh.scale.setScalar(1 + Math.sin(waveTime * 45) * 0.12);
      if (gb.fuseTimer <= 0) {
        gb.exploded = true;
        scene.remove(gb.mesh);
        triggerExplosion(gb.pos.clone(), 5, false, { isBarrel: true, isSubmunition: true });
      }
    }
  }

  // 2. Seabed Hydrothermal Geysers
  for (const gy of geysers) {
    if (gy.eruptTimer > 0) {
      gy.eruptTimer -= dt;
      gy.core.scale.setScalar(1 + Math.sin(waveTime * 20) * 0.25);
      if (Math.random() < 28 * dt) {
        spawnSplashBubbles(
          new THREE.Vector3(
            gy.pos.x + (Math.random() - 0.5) * 2.2,
            SEABED_Y + 1.5 + Math.random() * Math.abs(SEABED_Y) * 0.75,
            gy.pos.z + (Math.random() - 0.5) * 2.2
          ),
          2,
          1.6
        );
      }
      // Flush all deep fish above the geyser column upward!
      for (const f of fishes) {
        if (!f.alive || f.ragdoll) continue;
        const hDist = Math.hypot(f.pos.x - gy.pos.x, f.pos.z - gy.pos.z);
        if (hDist < 13.5) {
          f.sonicLiftTimer = Math.max(f.sonicLiftTimer || 0, 3.5);
          f.vel.y += 14 * dt;
        }
      }
    } else if (Math.random() < 2.2 * dt) {
      spawnSplashBubbles(gy.pos, 1, 0.95);
    }
  }

  // 3. Sunken Eldritch Idol aura & blasted floating trophy head
  if (ancientIdol) {
    if (!ancientIdol.destroyed) {
      ancientIdol.aura.rotation.z += dt * 0.9;
      ancientIdol.aura.scale.setScalar(1 + Math.sin(waveTime * 3.2) * 0.08);
    } else if (ancientIdol.floatingHead) {
      if (ancientIdol.mesh.position.y < SEA_Y - 0.2 || ancientIdol.vel.y > 0.5) {
        ancientIdol.vel.y -= 16 * dt;
        ancientIdol.mesh.position.addScaledVector(ancientIdol.vel, dt);
        ancientIdol.mesh.rotation.x += ancientIdol.angVel.x * dt;
        ancientIdol.mesh.rotation.y += ancientIdol.angVel.y * dt;
        if (ancientIdol.mesh.position.y >= SEA_Y && ancientIdol.vel.y > 0) {
          // Let it arc into the air then splash back down!
        } else if (ancientIdol.mesh.position.y <= SEA_Y + 0.1 && ancientIdol.vel.y <= 0) {
          ancientIdol.vel.y = 0;
          ancientIdol.mesh.position.y = SEA_Y;
          spawnWaterRipple(ancientIdol.mesh.position.x, ancientIdol.mesh.position.z, 0.8, 7.5, 1.5, 0.85);
          sound.playSplash(1.0, ancientIdol.mesh.position);
        }
      } else {
        const bob = Math.sin(waveTime * 1.6) * 0.15;
        ancientIdol.mesh.position.y = THREE.MathUtils.lerp(ancientIdol.mesh.position.y, SEA_Y - 2.1 + bob, Math.min(1, 3 * dt));
        ancientIdol.mesh.rotation.z = Math.sin(waveTime * 1.1) * 0.16;
        bounceOffBoatHull(ancientIdol.mesh.position, ancientIdol.vel, 1.8, true);
      }
    }
  }
}

function updateShark(dt) {
  if (!shark.mesh) return;
  const baseS = shark.mesh.userData.baseScale || 3.0;
  if (shark.ragdoll) {
    shark.mesh.scale.setScalar(baseS);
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

  // Handle countdown if the shark swallowed a float/disguise bomb!
  if (shark.swallowedBomb) {
    const sb = shark.swallowedBomb;
    sb.fuseLeft -= dt;
    const t = Math.ceil(sb.fuseLeft);
    if (t < (sb.lastTick ?? 99) && t >= 0) {
      sb.lastTick = t;
      sound.playFuseTick(true, shark.pos);
    }
    const prog = 1 - THREE.MathUtils.clamp(sb.fuseLeft / Math.max(0.2, sb.fuseTotal), 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(waveTime * 22);
    shark.mesh.scale.setScalar(baseS * (1 + prog * 0.25 + pulse * 0.06));
    if (shark.bellyGlow) shark.bellyGlow.material.opacity = 0.45 + pulse * 0.45;
    if (sb.fuseLeft <= 0) {
      const blastPos = shark.pos.clone();
      if (state.trackingBomb === shark) {
        state.trackingBomb = null;
        state.trackBlastPos = blastPos.clone();
        state.trackDist = 16;
      }
      shark.swallowedBomb = null;
      triggerExplosion(blastPos, Math.max(2, sb.packs + 1), false, { internalShark: true, mod: sb.mod });
      return;
    }
  } else {
    shark.mesh.scale.setScalar(baseS);
    if (shark.bellyGlow) shark.bellyGlow.material.opacity = 0;
  }

  // Legacy unprovoked taunt only runs if explicitly toggled ON in dev console;
  // by default, shark only enters 25s 'enraged' orbit when hurt!
  if (!DEV_CONFIG.sharkAttackEnabled && (shark.state === 'taunt' || shark.state === 'lunge')) {
    shark.state = 'patrol';
    shark.stateTimer = 14.0;
  }

  if (shark.state === 'patrol') {
    if (DEV_CONFIG.sharkAttackEnabled) shark.stateTimer -= dt;
    poseSwimmer(shark.mesh, 'swim', waveTime * 4.2, 0, dt);
    shark.orbitAngle += dt * 0.48;
    const baseR = shark.orbitRadius || 14;
    const r = baseR - 2.5 + Math.sin(shark.orbitAngle * 2.4) * 7.5;
    const target = new THREE.Vector3(
      boatNav.pos.x + Math.cos(shark.orbitAngle) * r,
      -7.0 + Math.sin(shark.orbitAngle * 1.9) * 2.3,
      boatNav.pos.z - 6 + Math.sin(shark.orbitAngle) * r
    );
    const dir = target.sub(shark.pos).normalize();
    shark.vel.lerp(dir.multiplyScalar(8.5), 2.8 * dt);
    shark.pos.addScaledVector(shark.vel, dt);
    shark.mesh.position.copy(shark.pos);
    shark.mesh.lookAt(shark.pos.clone().add(shark.vel));

    if (DEV_CONFIG.sharkAttackEnabled && shark.stateTimer <= 0 && state.phase === 'playing') {
      shark.state = 'enraged';
      shark.stateTimer = DEV_CONFIG.sharkTauntDuration;
      sound.playSharkTaunt(shark.pos);
      showToast(`⚠️ 大白鯊主動暴怒環繞船隻 ${Math.round(shark.stateTimer)} 秒！快炸牠！`, 3.4);
      spawnWaterRipple(shark.pos.x, shark.pos.z, 0.8, 5.0, 1.4, 0.85);
      sound.playSplash(0.95,shark.pos);
    }
  } else if (shark.state === 'enraged') {
    // Hurt shark surrounds the ship for 25 seconds with dorsal fin cutting the surface!
    shark.stateTimer -= dt;
    poseSwimmer(shark.mesh, 'swim', waveTime * 8.4, 0, dt);

    // Check if player threw a Float Balloon / Disguise / Bait bomb to lure or feed the enraged shark!
    let lureBomb = null;
    if (!shark.swallowedBomb) {
      for (const b of activeBombs) {
        if (b.state !== 'water' || b.isSubmunition) continue;
        if (b.mod === 'float' || b.mod === 'disguise') {
          if (shark.pos.distanceTo(b.pos) < 17.5) {
            lureBomb = b;
            break;
          }
        }
      }
    }

    if (lureBomb) {
      const toB = lureBomb.pos.clone().sub(shark.pos);
      const d = toB.length();
      if (d < 2.8 && lureBomb.lit && (lureBomb.mod === 'float' || lureBomb.mod === 'disguise')) {
        shark.swallowedBomb = {
          packs: lureBomb.packs,
          mod: lureBomb.mod,
          fuseLeft: lureBomb.fuseLeft,
          fuseTotal: Math.max(0.4, lureBomb.fuseLeft),
          lastTick: Math.ceil(lureBomb.fuseLeft),
        };
        if (state.trackingBomb === lureBomb) state.trackingBomb = shark;
        if (lureBomb.mesh.parent) lureBomb.mesh.parent.remove(lureBomb.mesh);
        const idx = activeBombs.indexOf(lureBomb);
        if (idx !== -1) activeBombs.splice(idx, 1);
        sound.playSharkBite();
        spawnWaterRipple(shark.pos.x, shark.pos.z, 0.7, 5.2, 1.2, 0.85);
        showToast('🦈🍖 暴怒大白鯊一口咬吞了你的偽裝／氣球炸彈！', 3.4);
      } else {
        toB.normalize();
        shark.vel.lerp(toB.multiplyScalar(13.0), Math.min(1, 5.0 * dt));
        shark.pos.addScaledVector(shark.vel, dt);
      }
    } else {
      const totalDur = Math.max(5, currentStage.sharkTauntDuration || DEV_CONFIG.sharkTauntDuration);
      const urgency = 1 - THREE.MathUtils.clamp(shark.stateTimer / totalDur, 0, 1);
      const orbitR = THREE.MathUtils.lerp(11.2, 6.8, urgency);
      shark.orbitAngle += dt * (1.05 + urgency * 0.45);
      const target = new THREE.Vector3(
        boatNav.pos.x + Math.cos(shark.orbitAngle) * orbitR,
        -0.62 + Math.sin(waveTime * 5.2) * 0.32,
        boatNav.pos.z + Math.sin(shark.orbitAngle) * (orbitR + 1.2)
      );
      const toTarget = target.sub(shark.pos);
      shark.vel.lerp(toTarget.multiplyScalar(3.4).addScaledVector(boatNav.vel, 0.85), Math.min(1, 4.5 * dt));
      shark.pos.addScaledVector(shark.vel, dt);
    }

    shark.mesh.position.copy(shark.pos);
    _fishTmpLook.set(shark.pos.x + shark.vel.x, shark.pos.y + shark.vel.y, shark.pos.z + shark.vel.z);
    shark.mesh.lookAt(_fishTmpLook);

    shark.wakeTimer -= dt;
    if (shark.wakeTimer <= 0) {
      shark.wakeTimer = 0.26;
      spawnWaterRipple(shark.pos.x, shark.pos.z, 0.42, 3.2, 0.9, 0.58);
    }

    if (shark.stateTimer <= 0 && state.phase === 'playing' && state.boatAlive) {
      shark.state = 'ram';
      sound.playSharkBite();
      showToast('🦈⚠️ 環繞時間到！大白鯊正在全速衝撞船身！', 3.0);
    }
  } else if (shark.state === 'ram') {
    poseSwimmer(shark.mesh, 'swim', waveTime * 12.0, 0, dt);
    const shipTarget = new THREE.Vector3(boatNav.pos.x, -0.35, boatNav.pos.z);
    const toShip = shipTarget.sub(shark.pos);
    const hDist = Math.hypot(shark.pos.x - boatNav.pos.x, shark.pos.z - boatNav.pos.z);
    toShip.normalize();
    shark.vel.copy(toShip).multiplyScalar(25.0);
    shark.pos.addScaledVector(shark.vel, dt);
    shark.mesh.position.copy(shark.pos);
    shark.mesh.lookAt(boatNav.pos.x, 0.2, boatNav.pos.z);

    if (hDist < 4.1 && state.phase === 'playing') {
      bursts.push(burst(scene, new THREE.Vector3(shark.pos.x, SEA_Y, shark.pos.z), 3, true));
      sound.playSplash(1.0, shark.pos);
      damageBoat(1, shark.pos.clone(), 'shark');
      if (state.boatAlive) {
        // Rebound outward & circle for 12s before next ram!
        const outAngle = Math.atan2(shark.pos.z - boatNav.pos.z, shark.pos.x - boatNav.pos.x);
        shark.pos.set(boatNav.pos.x + Math.cos(outAngle) * 7.8, -1.2, boatNav.pos.z + Math.sin(outAngle) * 8.5);
        shark.orbitAngle = outAngle;
        shark.state = 'enraged';
        shark.stateTimer = Math.min(10.0, currentStage.sharkTauntDuration || DEV_CONFIG.sharkTauntDuration);
      }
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

function triggerSonicPulse(origin) {
  if (sound.ctx) {
    sound.note(sound.ctx.currentTime, 980, 1620, 0.28, 0.14, sound.spatial(origin));
  }
  const sRing = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.85, 32),
    new THREE.MeshBasicMaterial({ color: 0x52f7ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  sRing.rotation.x = -Math.PI / 2;
  sRing.position.set(origin.x, Math.min(SEA_Y + 0.08, origin.y + 0.1), origin.z);
  scene.add(sRing);
  shockRings.push({ mesh: sRing, life: 1.1, maxLife: 1.1, expand: 14, baseOpacity: 0.85 });
  for (const f of fishes) {
    if (!f.alive || f.ragdoll) continue;
    if (Math.hypot(f.pos.x - origin.x, f.pos.z - origin.z) < 24) {
      f.sonicLiftTimer = Math.max(f.sonicLiftTimer || 0, 6.5);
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
      const p = getPlayerWorldPos();
      const packs = state.heldBomb.packs;
      const mod = state.heldBomb.mod;
      state.heldBomb = null;
      state.charging = false;
      state.chargeTime = 0;
      updateHandBombMesh();
      triggerExplosion(p, packs, true, { mod });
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
      b.vel.y -= (b.mod === 'sinker' ? 23 : b.mod === 'float' ? 14.5 : 18) * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.angVel.x * dt;
      b.mesh.rotation.y += b.angVel.y * dt;
      if (b.pos.y <= SEA_Y) {
        b.state = 'water';
        sound.playSplash(Math.min(1, 0.3 + b.packs * 0.1),b.pos);
        bursts.push(burst(scene,b.pos,b.packs,true));
        // Disguise bombs DO NOT spook fish on splashdown!
        if (b.mod !== 'disguise' && !b.isSubmunition) {
          spookFishNear(b.pos, 13 + b.packs * 1.4, 2.2);
          if (currentStage.fearEnabled && DEV_CONFIG.globalFearMult > 0) {
            state.globalFear = Math.min(1.0, state.globalFear + 0.08 * DEV_CONFIG.globalFearMult);
          }
        }
        if (b.mod === 'sonic') {
          triggerSonicPulse(b.pos);
          b.sonicTimer = 1.05;
        }
        // Visible entry splash ring so players see exact splashdown spot!
        const entryRing = new THREE.Mesh(
          new THREE.RingGeometry(0.28, 0.65, 18),
          new THREE.MeshBasicMaterial({
            color: 0xe6fbff,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        entryRing.rotation.x = -Math.PI / 2;
        entryRing.position.set(b.pos.x, SEA_Y + 0.14, b.pos.z);
        scene.add(entryRing);
        shockRings.push({ mesh: entryRing, life: 1.0, maxLife: 1.0, expand: 2.2 + b.packs * 0.35 });
      }
    } else if (b.state === 'water') {
      const drag=Math.pow(.94,60*dt);
      b.vel.x *= drag;
      b.vel.z *= drag;
      if (b.mod === 'float') {
        // Float Balloon attachment keeps the bomb bobbing right near the sea surface!
        const bobTarget = SEA_Y - 0.34 + Math.sin(waveTime * 3.1 + i) * 0.12;
        b.vel.y = (bobTarget - b.pos.y) * 5.0;
        b.mesh.rotation.x = THREE.MathUtils.lerp(b.mesh.rotation.x, 0, Math.min(1, 4 * dt));
        b.mesh.rotation.z = THREE.MathUtils.lerp(b.mesh.rotation.z, Math.sin(waveTime * 2.4) * 0.15, Math.min(1, 4 * dt));
      } else {
        const baseSink = b.packs === 0 ? 0.35 : DEV_CONFIG.sinkBaseRate + b.packs * DEV_CONFIG.sinkPerPack;
        const sinkRate = b.mod === 'sinker' ? baseSink * 2.65 + 1.85 : baseSink;
        b.vel.y = THREE.MathUtils.lerp(b.vel.y, -sinkRate, (b.mod === 'sinker' ? 7.5 : 4.0) * dt);
      }
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y < SEABED_Y + 0.3) b.pos.y = SEABED_Y + 0.3;

      if (b.mod === 'sonic') {
        b.sonicTimer = (b.sonicTimer || 0) - dt;
        if (b.sonicTimer <= 0) {
          b.sonicTimer = 1.15;
          triggerSonicPulse(b.pos);
        }
      }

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
      triggerExplosion(blastPos, b.packs, false, { mod: b.mod, isSubmunition: b.isSubmunition });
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
    const pct = state.chargeTime / DEV_CONFIG.maxChargeTime;
    const step = pct >= 0.99 ? 3 : pct >= 0.66 ? 2 : pct >= 0.33 ? 1 : 0;
    if (step > state.chargeStep) {
      state.chargeStep = step;
      sound.playChargeTick(step);
    }
    chargeBarWrap.classList.toggle('max-charge', pct >= 0.98);
  } else if (state.chargeStep !== 0) {
    state.chargeStep = 0;
    chargeBarWrap.classList.remove('max-charge');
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
      ? (state.trackingBomb.swallowedBomb ? 11.5 : state.trackingBomb.state === 'water' ? 7.2 : 5.4)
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
    // Inverted periscope camera below the moving boat — W/S moves camera UP/DOWN!
    if (!state.devOpen) {
      if (keys['KeyW']) player.periY += DEV_CONFIG.periscopeMoveSpeed * realDt;
      if (keys['KeyS']) player.periY -= DEV_CONFIG.periscopeMoveSpeed * realDt;
      const minPeri = Math.min(DEV_CONFIG.periscopeMinY, SEABED_Y + 1.5);
      player.periY = THREE.MathUtils.clamp(player.periY, minPeri, DEV_CONFIG.periscopeMaxY);
    }
    const periWorld = boatLocalToWorld(new THREE.Vector3(2.25, 0, -1.8));
    camera.position.set(periWorld.x, player.periY, periWorld.z);
    camera.rotation.set(0,0,0,'YXZ');
    camera.rotation.y = player.periYaw;
    camera.rotation.x = player.periPitch;

    const currentDepth = Math.max(0, SEA_Y - player.periY);
    periscopeDepthEl.textContent = `${currentDepth.toFixed(1)}m`;
    return;
  }

  if (state.mode === 'helm') {
    // Bow Helm camera locked smoothly to the moving boat's bow station; mouse still looks around!
    const helmEye = boatLocalToWorld(new THREE.Vector3(-0.08, DECK_Y + EYE_HEIGHT + 0.05, -2.55));
    camera.position.lerp(helmEye, Math.min(1, realDt * 12));
    camera.rotation.set(0, 0, 0, 'YXZ');
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    camera.rotation.z = state.boatAlive ? boatGroup.rotation.z * 0.55 : 0;
    const sharkPanicH = shark.alive && (shark.state === 'ram' || (shark.state === 'enraged' && shark.stateTimer < 7.5))
      ? (shark.state === 'ram' ? 1.0 : 1 - Math.max(0, shark.stateTimer) / 7.5)
      : 0;
    if (sharkPanicH > 0) {
      state.panicBeatTimer -= realDt;
      if (state.panicBeatTimer <= 0) {
        state.panicBeatTimer = THREE.MathUtils.lerp(0.85, 0.38, sharkPanicH);
        sound.playHeartbeat(0.45 + sharkPanicH * 0.55);
      }
      const pulse = 0.5 + 0.5 * Math.sin(waveTime * (6 + sharkPanicH * 10));
      panicVignette.style.opacity = String((0.15 + sharkPanicH * 0.57 * pulse).toFixed(3));
    } else {
      state.panicBeatTimer = 0;
      panicVignette.style.opacity = '0';
    }
    return;
  }

  if (state.mode === 'workbench') {
    // Close-up camera locked onto the moving workbench tabletop!
    const wbCamTarget = boatLocalToWorld(new THREE.Vector3(-0.35, DECK_Y + 1.85, -0.45));
    const wbLookTarget = boatLocalToWorld(new THREE.Vector3(-1.55, DECK_Y + 1.0, -0.6));
    camera.position.lerp(wbCamTarget, Math.min(1, realDt * 10));
    camera.lookAt(wbLookTarget);
    const idx = THREE.MathUtils.clamp(state.wbFuseIdx, 0, DEV_CONFIG.fuseOptions.length - 1);
    wbFuseEl.textContent = `${DEV_CONFIG.fuseOptions[idx]} 秒`;
    wbPacksEl.textContent = `${Math.min(state.wbPacks, state.packsLeft)} 包`;
    const modItem = getSelectedWbMod();
    if (modItem.id !== 'none') {
      const rem = Math.max(0, (state.modStock[modItem.id] || 0) - (state.fusesLeft > 0 ? 1 : 0));
      wbModEl.textContent = `${modItem.icon} ${modItem.shortName}（餘 ${rem}）`;
    } else {
      wbModEl.textContent = `${modItem.icon} ${modItem.shortName}`;
    }
    wbModDescEl.textContent = modItem.wbHint || '';
    return;
  }

  // Normal deck movement in boat-local space (slowed in slow-mo, camera stays full speed!)
  const moveSpeed = DEV_CONFIG.moveSpeed * (state.slowmoTimer > 0 ? 0.32 : 1.0);
  if (!state.inWater && !state.devOpen) {
    const localYaw = state.boatAlive ? player.yaw - boatNav.yaw : player.yaw;
    const forward = new THREE.Vector3(-Math.sin(localYaw), 0, -Math.cos(localYaw));
    const right = new THREE.Vector3(Math.cos(localYaw), 0, -Math.sin(localYaw));
    const move = new THREE.Vector3();
    if (keys['KeyW']) move.add(forward);
    if (keys['KeyS']) move.sub(forward);
    if (keys['KeyD']) move.add(right);
    if (keys['KeyA']) move.sub(right);
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(moveSpeed * realDt);
      player.pos.add(move);
      player.walkBobPhase += realDt * 9.5;
      player.walkSpeedRatio = THREE.MathUtils.lerp(player.walkSpeedRatio, 1, Math.min(1, realDt * 12));
    } else {
      player.walkSpeedRatio = THREE.MathUtils.lerp(player.walkSpeedRatio, 0, Math.min(1, realDt * 10));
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
        // Convert boat-local pos to world pos the moment the player plunges into the sea!
        if (state.boatAlive) {
          boatLocalToWorld(player.pos, player.pos);
        }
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

  // Camera shake + boat heave feel + walk bob + throw recoil + boat roll tilt
  const sx = (Math.random() - 0.5) * state.shakeAmt;
  const sy = (Math.random() - 0.5) * state.shakeAmt;
  state.shakeAmt = Math.max(0, state.shakeAmt - realDt * 2.1);
  player.throwRecoil = THREE.MathUtils.lerp(player.throwRecoil, 0, Math.min(1, realDt * 14));

  const isDeckBob = !state.inWater && state.mode === 'deck';
  const bobY = isDeckBob ? Math.sin(player.walkBobPhase) * 0.026 * player.walkSpeedRatio : 0;
  const eyeWorld = getPlayerEyeWorldPos();
  camera.position.set(eyeWorld.x + sx, eyeWorld.y + sy + bobY, eyeWorld.z);
  camera.rotation.set(0,0,0,'YXZ');
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch + player.throwRecoil;
  const followRoll = state.boatAlive && (state.mode === 'deck' || state.mode === 'helm') && !state.inWater;
  camera.rotation.z = followRoll ? boatGroup.rotation.z * 0.55 : 0;

  // Dynamic FOV: subtle zoom-in while charging, dramatic kick-out on blast!
  state.fovPunch = Math.max(0, state.fovPunch - realDt * 28);
  const chargeZoom = state.charging ? -5.5 * (state.chargeTime / DEV_CONFIG.maxChargeTime) : 0;
  const targetFov = 72 + state.fovPunch + chargeZoom;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, realDt * 14);
    camera.updateProjectionMatrix();
  }

  // Hand viewmodel: walk sway, pack weight lag, charge pull-back, and frantic panic tremor when fuse < 1.85s!
  const swayX = Math.cos(player.walkBobPhase * 0.5) * 0.016 * player.walkSpeedRatio;
  const swayY = Math.abs(Math.sin(player.walkBobPhase * 0.5)) * 0.014 * player.walkSpeedRatio;
  if (handBombMesh) {
    const pRatio = state.charging ? state.chargeTime / DEV_CONFIG.maxChargeTime : 0;
    const weightDrop = Math.min(state.heldBomb?.packs || 0, 10) * 0.008;
    let jitX = 0, jitY = 0;
    if (state.heldBomb?.lit && state.heldBomb.fuseLeft < 1.85) {
      const panic = 1 - Math.max(0, state.heldBomb.fuseLeft) / 1.85;
      const amp = 0.004 + panic * 0.022;
      jitX = (Math.random() - 0.5) * amp;
      jitY = (Math.random() - 0.5) * amp;
    }
    handBombMesh.position.set(0.36 + swayX + jitX, -0.34 - weightDrop - pRatio * 0.05 - swayY + jitY, -0.68 + pRatio * 0.14);
    handBombMesh.rotation.set(0.12 - pRatio * 0.28 - weightDrop * 2.2, -0.35 + swayX * 1.4, 0.08 + jitX * 3.0);
  } else if (handBucketMesh) {
    const pRatio = state.charging ? state.chargeTime / DEV_CONFIG.maxChargeTime : 0;
    handBucketMesh.position.set(0.38 + swayX, -0.44 - pRatio * 0.06 - swayY, -0.72 + pRatio * 0.16);
    handBucketMesh.rotation.set(0.14 - pRatio * 0.34, -0.25 + swayX * 1.4, 0.08);
  }

  // Panic vignette & heartbeat audio when holding a nearly-spent lit bomb or enraged shark is about to ram!
  const heldPanic = state.heldBomb?.lit && state.heldBomb.fuseLeft < 1.85
    ? 1 - Math.max(0, state.heldBomb.fuseLeft) / 1.85
    : 0;
  const sharkPanic = shark.alive && (shark.state === 'ram' || (shark.state === 'enraged' && shark.stateTimer < 7.5))
    ? (shark.state === 'ram' ? 1.0 : 1 - Math.max(0, shark.stateTimer) / 7.5)
    : 0;
  const panicLevel = Math.max(heldPanic, sharkPanic);
  if (panicLevel > 0) {
    const beatInterval = THREE.MathUtils.lerp(0.85, 0.38, panicLevel);
    state.panicBeatTimer -= realDt;
    if (state.panicBeatTimer <= 0) {
      state.panicBeatTimer = beatInterval;
      sound.playHeartbeat(0.45 + panicLevel * 0.55);
    }
    const pulse = 0.5 + 0.5 * Math.sin(waveTime * (6 + panicLevel * 10));
    panicVignette.style.opacity = String((0.15 + panicLevel * 0.57 * pulse).toFixed(3));
  } else {
    state.panicBeatTimer = 0;
    panicVignette.style.opacity = '0';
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
  const bucketsStr = `${state.baitBucketsLeft} 桶`;
  if (_hudCache.buckets !== bucketsStr) {
    _hudCache.buckets = bucketsStr;
    hudBuckets.textContent = bucketsStr;
  }
  let tableCount = 0;
  for (let i = 0; i < activeBombs.length; i++) {
    if (activeBombs[i].state === 'table') tableCount++;
  }
  if (_hudCache.table !== tableCount) {
    _hudCache.table = tableCount;
    hudTable.textContent = String(tableCount);
  }

  // Ship Hull HP indicator
  const hearts = '♥'.repeat(Math.max(0, state.shipHp)) + '♡'.repeat(Math.max(0, state.shipMaxHp - state.shipHp));
  const shipStr = state.boatAlive ? `${hearts} ${state.shipHp}/${state.shipMaxHp}` : '已解體 0/' + state.shipMaxHp;
  const shipCls = !state.boatAlive || state.shipHp <= 1 ? 'stat-val ship-crit' : state.shipHp < state.shipMaxHp ? 'stat-val ship-warn' : 'stat-val ship-ok';
  if (_hudCache.shipStr !== shipStr) {
    _hudCache.shipStr = shipStr;
    hudShip.textContent = shipStr;
  }
  if (_hudCache.shipCls !== shipCls) {
    _hudCache.shipCls = shipCls;
    hudShip.className = shipCls;
  }

  // Boat Engine Throttle & Speed indicator (alerts player if unmanned ship is still moving!)
  const gearInfo = THROTTLE_GEARS[String(boatNav.throttle)] || THROTTLE_GEARS['0'];
  const unmannedWarn = boatNav.throttle !== 0 && state.mode !== 'helm' ? '⚠️ ' : '';
  const thrStr = `${unmannedWarn}${gearInfo.label} · ${boatNav.speed.toFixed(1)}m/s`;
  const thrCls = boatNav.throttle < 0
    ? 'stat-val throttle-rev'
    : boatNav.throttle >= 2
      ? 'stat-val throttle-fast'
      : boatNav.throttle === 1
        ? 'stat-val throttle-fwd'
        : 'stat-val throttle-stop';
  if (_hudCache.thrStr !== thrStr) {
    _hudCache.thrStr = thrStr;
    hudThrottle.textContent = thrStr;
  }
  if (_hudCache.thrCls !== thrCls) {
    _hudCache.thrCls = thrCls;
    hudThrottle.className = thrCls;
  }

  // Shark HP & Enraged Surround indicator
  let sharkText, sharkCls, showSharkAlert, sharkTimerStr = '';
  const hpPct = Math.max(0, Math.ceil((shark.hp / Math.max(1, shark.maxHp)) * 100));
  if (!shark.alive) {
    sharkText = '已炸飛！';
    sharkCls = 'stat-val shark-dead';
    showSharkAlert = false;
  } else if (shark.state === 'enraged' || shark.state === 'ram') {
    sharkText = `${shark.hp}/${shark.maxHp} HP 暴怒`;
    sharkCls = 'stat-val shark-enraged';
    showSharkAlert = true;
    sharkTimerStr = shark.state === 'ram' ? '撞船中！' : `${Math.max(0, shark.stateTimer).toFixed(1)}`;
  } else {
    sharkText = `${hpPct}% 巡邏中`;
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

  // Stage 2+ Global Fear HUD indicator
  const showFear = Boolean(currentStage.fearEnabled) && DEV_CONFIG.globalFearMult > 0;
  if (_hudCache.showFear !== showFear) {
    _hudCache.showFear = showFear;
    hudFearRow.classList.toggle('hidden', !showFear);
  }
  if (showFear) {
    const fPct = Math.round(state.globalFear * 100);
    const fLabel = fPct >= 65 ? `恐慌躲彈 ${fPct}%` : fPct >= 35 ? `警戒閃避 ${fPct}%` : `機警 ${fPct}%`;
    const fCls = fPct >= 65 ? 'stat-val fear-panic' : fPct >= 35 ? 'stat-val fear-alert' : 'stat-val fear-calm';
    if (_hudCache.fLabel !== fLabel) {
      _hudCache.fLabel = fLabel;
      hudFear.textContent = fLabel;
    }
    if (_hudCache.fCls !== fCls) {
      _hudCache.fCls = fCls;
      hudFear.className = fCls;
    }
  }

  // Stage 2 Boss & Idol HUD rows
  const hasAnglers = anglers.length > 0;
  if (_hudCache.hasAnglers !== hasAnglers) {
    _hudCache.hasAnglers = hasAnglers;
    hudAnglerRow.classList.toggle('hidden', !hasAnglers);
  }
  if (hasAnglers) {
    const aliveAnglers = anglers.filter((a) => a.alive).length;
    const angStr = aliveAnglers > 0 ? `${aliveAnglers} 隻潛伏深溝` : '全數炸翻 ✓';
    if (_hudCache.angStr !== angStr) {
      _hudCache.angStr = angStr;
      hudAngler.textContent = angStr;
    }
  }
  const hasIdol = Boolean(ancientIdol);
  if (_hudCache.hasIdol !== hasIdol) {
    _hudCache.hasIdol = hasIdol;
    hudIdolRow.classList.toggle('hidden', !hasIdol);
  }
  if (hasIdol) {
    const idolPct = Math.ceil((ancientIdol.hp / ancientIdol.maxHp) * 100);
    const idolStr = ancientIdol.destroyed ? '已甦醒炸裂 ✓' : `${idolPct}% 沉睡海底`;
    if (_hudCache.idolStr !== idolStr) {
      _hudCache.idolStr = idolStr;
      hudIdol.textContent = idolStr;
    }
  }

  // Held bomb or lure bucket panel
  const hasHeld = Boolean(state.heldBomb || state.heldBucket);
  if (_hudCache.hasHeld !== hasHeld) {
    _hudCache.hasHeld = hasHeld;
    heldPanel.classList.toggle('hidden', !hasHeld);
  }
  if (hasHeld) {
    let hInfo, fTxt, fCls;
    if (state.heldBucket && !state.heldBomb) {
      hInfo = '手持：🪣 臭魚誘餌桶';
      fTxt = '長按左鍵蓄力丟入海聚魚 · G 放回箱子';
      fCls = '';
    } else {
      hInfo = `手持：${state.heldBomb.packs} 包 · ${state.heldBomb.fuseTotal}s 引信${getModLabel(state.heldBomb.mod)}`;
      fTxt = state.heldBomb.lit ? '🔥 盯緊引信繩，放開左鍵投擲！' : 'E 點火 · G 放下';
      fCls = state.heldBomb.lit ? 'burning' : '';
    }
    if (_hudCache.hInfo !== hInfo) {
      _hudCache.hInfo = hInfo;
      heldInfo.textContent = hInfo;
    }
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

  // Show return-to-wheel notice once all fuses are spent and no bombs/swallowed bombs remain active
  const anySwallowed = Boolean(shark.swallowedBomb) || anglers.some((a) => Boolean(a.swallowedBomb));
  const anyIgnitedBarrel = gasBarrels.some((g) => g.ignited && !g.exploded);
  const outOfFuses =
    state.phase === 'playing' &&
    state.fusesLeft <= 0 &&
    !state.heldBomb &&
    activeBombs.length === 0 &&
    !anySwallowed &&
    !anyIgnitedBarrel;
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
  updateAnglers(simDt);
  updateStageSetpieces(simDt);
  updateShark(simDt);
  if (state.phase === 'playing') {
    updateBaitBuckets(simDt);
    updateBombs(simDt);
  }
  updateEffects(simDt);
  updatePlayer(simDt, realDt);
  camera.updateMatrixWorld();
  const submerged=camera.position.y<-.18;
  scene.fog.density=submerged ? 0.033:.012;
  scene.fog.color.setHex(submerged ? (currentStage.underFogColor ?? 0x0c6f8a) : (currentStage.fogColor ?? 0x8bd8f5));
  const burning=state.heldBomb?.lit ? state.heldBomb : activeBombs.find(b=>b.lit);
  const lit=state.phase==='playing' ? burning : null;
  sound.updateMix(camera,lit,state.slowmoTimer>0,submerged);
  sound.updateEngine(boatNav.speed, boatNav.throttle, state.phase === 'playing' && state.boatAlive);
  if(state.phase !== 'playing') panicVignette.style.opacity = '0';
  if(lit && lit.state!=='water'){
    const litPos = lit === state.heldBomb ? camera.position : (lit.mesh ? lit.mesh.getWorldPosition(new THREE.Vector3()) : lit.pos);
    sound.fuse(true,lit.fuseLeft<1.25,litPos);
  }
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

  if (state.mode === 'helm') {
    if (e.code === 'KeyF' || e.code === 'Escape' || e.code === 'KeyQ' || e.code === 'Space') {
      e.preventDefault();
      exitHelm(true);
      return;
    }
    if (!e.repeat && (e.code === 'KeyW' || e.code === 'ArrowUp')) {
      setBoatThrottle(boatNav.throttle + 1, true);
      return;
    }
    if (!e.repeat && (e.code === 'KeyS' || e.code === 'ArrowDown')) {
      setBoatThrottle(boatNav.throttle - 1, true);
      return;
    }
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
    } else if (e.code === 'KeyZ') {
      const mods = getAvailableMods(progress, state.modStock);
      state.wbModIdx = (state.wbModIdx + mods.length - 1) % mods.length;
      sound.playClick(500);
      refreshWorkbenchSupplies();
    } else if (e.code === 'KeyC') {
      const mods = getAvailableMods(progress, state.modStock);
      state.wbModIdx = (state.wbModIdx + 1) % mods.length;
      sound.playClick(580);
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
  } else if (state.mode === 'deck' || state.mode === 'helm') {
    player.yaw -= e.movementX * sens;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * sens, -1.35, 1.15);
  }
});

window.addEventListener('mousedown', (e) => {
  if (state.phase !== 'playing') return;
  // Do not hijack clicks on UI overlays (workbench buttons, helm HUD, dev console, toggle button)
  if (state.devOpen || e.target.closest('#workbench-ui, #helm-hud, #dev-console, #dev-toggle-btn')) return;

  sound.unlock();
  if (state.mode === 'workbench') {
    // Allow mouse clicks on UI without locking pointer
    return;
  }

  if (document.pointerLockElement !== renderer.domElement) {
    safeLockPointer();
  }

  if (state.mode === 'deck' && (state.heldBomb || state.heldBucket)) {
    if (e.button === 0) {
      state.charging = true;
      state.chargeTime = 0;
    } else if (e.button === 2 && state.charging) {
      // Cancel charge WITHOUT extinguishing the fuse!
      state.charging = false;
      state.chargeTime = 0;
      sound.playClick(300);
      showToast(state.heldBucket ? '已取消投擲誘餌桶' : '已取消蓄力！（但引信還在繼續燒…）', 1.8);
    }
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && state.charging && state.mode === 'deck') {
    if (state.heldBomb) throwHeldBomb();
    else if (state.heldBucket) throwHeldBucket();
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
shopGrid.addEventListener('click', (e) => {
  const buyBtn = e.target.closest('[data-buy]');
  if (buyBtn) {
    sound.unlock();
    const res = buyShopItem(progress, buyBtn.dataset.buy);
    if (res.ok) {
      saveProgress(campaignStorage, progress);
      sound.playPickup();
      showPort('shop');
    } else {
      sound.playClick(260);
    }
    return;
  }
  const refundBtn = e.target.closest('[data-refund]');
  if (refundBtn) {
    sound.unlock();
    const res = refundShopItem(progress, refundBtn.dataset.refund);
    if (res.ok) {
      saveProgress(campaignStorage, progress);
      sound.playClick(420);
      showPort('shop');
    }
  }
});
portRefundAllBtn.addEventListener('click', () => {
  sound.unlock();
  const res = refundAllShopItems(progress);
  if (res.ok) {
    saveProgress(campaignStorage, progress);
    sound.playClick(380);
    showPort('shop');
  }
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
wbModMinusBtn.addEventListener('click', () => {
  sound.unlock();
  const mods = getAvailableMods(progress, state.modStock);
  state.wbModIdx = (state.wbModIdx + mods.length - 1) % mods.length;
  sound.playClick(500);
  refreshWorkbenchSupplies();
});
wbModPlusBtn.addEventListener('click', () => {
  sound.unlock();
  const mods = getAvailableMods(progress, state.modStock);
  state.wbModIdx = (state.wbModIdx + 1) % mods.length;
  sound.playClick(580);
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

helmHud.addEventListener('mousedown', (e) => e.stopPropagation());
for (const btn of helmGearBtns) {
  btn.addEventListener('click', () => {
    sound.unlock();
    const gear = parseInt(btn.dataset.gear || '0', 10);
    setBoatThrottle(gear, true);
  });
}
helmExitBtn.addEventListener('click', () => {
  sound.unlock();
  exitHelm(true);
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
  document.getElementById('dev-ship-hp').value = String(DEV_CONFIG.shipMaxHp);
  document.getElementById('dev-shark-hp').value = String(DEV_CONFIG.sharkBaseHp);
  document.getElementById('dev-fear-mult').value = String(DEV_CONFIG.globalFearMult);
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
  DEV_CONFIG.sharkTauntDuration = readNum('dev-shark-taunt', DEFAULT_DEV_CONFIG.sharkTauntDuration, 3, 120);
  DEV_CONFIG.shipMaxHp = Math.round(readNum('dev-ship-hp', DEFAULT_DEV_CONFIG.shipMaxHp, 1, 10));
  DEV_CONFIG.sharkBaseHp = Math.round(readNum('dev-shark-hp', DEFAULT_DEV_CONFIG.sharkBaseHp, 10, 1000));
  DEV_CONFIG.globalFearMult = readNum('dev-fear-mult', DEFAULT_DEV_CONFIG.globalFearMult, 0, 3);
  DEV_CONFIG.sharkAttackEnabled = Boolean(document.getElementById('dev-shark-attack').checked);
  DEV_CONFIG.autoTrackBomb = Boolean(document.getElementById('dev-auto-track').checked);
  state.shipMaxHp = DEV_CONFIG.shipMaxHp;
  state.shipHp = Math.min(state.shipHp, state.shipMaxHp);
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
    const eye = getPlayerEyeWorldPos();
    camera.position.copy(eye);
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
devGrantFundsBtn.addEventListener('click', () => {
  sound.unlock();
  progress.bonusFunds = (progress.bonusFunds || 0) + 500;
  progress.devUnlockAll = true;
  saveProgress(campaignStorage, progress);
  sound.playPickup();
  if (state.phase === 'port') showPort(currentPortTab);
  showToast('💰 已發放 +$500 測試資金並解鎖全部可玩關卡！', 2.6);
});
devConsole.addEventListener('mousedown', (e) => e.stopPropagation());
devConsole.addEventListener('wheel', (e) => e.stopPropagation());
populateDevInputs();
