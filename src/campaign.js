// Early campaign data. The two playable stages intentionally share the same layout.
const shallowWater = Object.freeze({
  layout: 'shallow-water',
  starScores: Object.freeze([100, 500, 1500]),
  starRewards: Object.freeze([100, 250, 500]), // cumulative lifetime reward
});

export const stages = Object.freeze([
  Object.freeze({ id: 'stage-1', title: '晴天淺灘', playable: true, ...shallowWater }),
  Object.freeze({ id: 'stage-2', title: '晴天淺灘 II', playable: true, ...shallowWater }),
  Object.freeze({ id: 'stage-3', title: '濃霧夜海', playable: false }),
  Object.freeze({ id: 'stage-4', title: '巨怪海域', playable: false })
]);

// Stable IDs are reserved for future purchase, refund and loadout logic.
export const shopItems = Object.freeze([
  { id: 'extra-packs', icon: '🧨', name: '炸藥包上限', description: '增加每局可用炸藥包數。' },
  { id: 'extra-fuses', icon: '🔥', name: '引信上限', description: '增加每局可用引信數。' },
  { id: 'sinker', icon: '⚓', name: '重型鉛塊', description: '讓炸彈更快沉入深海。' },
  { id: 'float', icon: '🎈', name: '浮力氣球', description: '讓炸彈停留在水面附近。' },
  { id: 'bait', icon: '🐟', name: '臭魚餌桶', description: '把魚群吸引到同一區域。' },
  { id: 'disguise', icon: '🎭', name: '偽裝魚頭', description: '引誘深海巨獸吞下炸彈。' },
  { id: 'firecrackers', icon: '💥', name: '連環鞭炮', description: '入水後連續引爆。' },
  { id: 'sonic', icon: '📣', name: '聲波彈', description: '用聲響把深水魚群引向淺水。' }
].map(item => Object.freeze({...item, price: null, status: 'planned'})));

const saveKey = 'blastfish-campaign-v1';

export function loadProgress(storage) {
  const progress = { bestStars: {}, wallet: 0 };
  try {
    const raw = JSON.parse(storage.getItem(saveKey) || '{}');
    for (const stage of stages.filter(s => s.playable)) {
      const stars = raw?.bestStars?.[stage.id];
      if (Number.isInteger(stars) && stars >= 1 && stars <= 3) progress.bestStars[stage.id] = stars;
    }
    // The wallet currently consists entirely of lifetime star rewards.
    progress.wallet = stages.reduce((total, stage) =>
      total + (stage.starRewards?.[(progress.bestStars[stage.id] || 0) - 1] || 0), 0);
  } catch {
    // Offline/private browser storage may be unavailable.
  }
  return progress;
}

export function saveProgress(storage, progress) {
  try {
    storage.setItem(saveKey, JSON.stringify(progress));
  } catch {
    // Continue with the session's progress if storage is unavailable.
  }
}

export function isStageUnlocked(stage, progress) {
  const index = stages.indexOf(stage);
  return index >= 0 && stage.playable &&
    (index === 0 || (progress.bestStars[stages[index - 1].id] || 0) >= 1);
}

export function settleStage(stage, progress, score, escaped) {
  const stars = escaped ? stage.starScores.filter(target => score >= target).length : 0;
  const previous = progress.bestStars[stage.id] || 0;
  const best = Math.max(previous, stars);
  const reward = (stage.starRewards[best - 1] || 0) - (stage.starRewards[previous - 1] || 0);
  if (best > previous) progress.bestStars[stage.id] = best;
  progress.wallet += reward;
  return { stars, best, reward };
}
