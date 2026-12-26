// Campaign stages, permanent capacity upgrades, modular bomb attachments & 100% full-refund shop.

export const stages = Object.freeze([
  Object.freeze({
    id: 'stage-1',
    title: '晴天淺灘',
    subtitle: '風平浪靜的新手海域。賺取星級獎金，回港口採購深海配件！',
    badge: '新手海域 · 水深 24m',
    playable: true,
    layout: 'shallow-water',
    seabedY: -24.0,
    skyTop: 0x1f76d0,
    skyHorizon: 0xc4ebff,
    sunColor: 0xfff4d4,
    fogColor: 0x8bd8f5,
    underFogColor: 0x0c6f8a,
    starScores: Object.freeze([220, 700, 1650]),
    starRewards: Object.freeze([160, 380, 720]), // cumulative lifetime reward
    fearEnabled: false,
    baseGlobalFear: 0,
    baseBaitBuckets: 0,
    sharkMaxHp: 155,
    sharkTauntDuration: 25,
    sharkBounty: 800,
    sharkOrbitRadius: 15.0,
    speciesCounts: Object.freeze({
      sardine: 85,
      puffer: 0,
      tuna: 24,
      sunfish: 8,
      oarfish: 0,
    }),
    features: Object.freeze({
      gasBarrels: 0,
      geysers: 0,
      ancientIdol: false,
      anglerCount: 0,
    }),
  }),
  Object.freeze({
    id: 'stage-2',
    title: '鐵鏽垃圾海溝',
    subtitle: '魚群會恐懼閃避炸彈！先丟誘餌桶聚魚、或配鉛塊與偽裝魚頭挑戰 32m 深淵！',
    badge: '危險深溝 · 魚群警戒 · 32m',
    playable: true,
    layout: 'trash-trench',
    seabedY: -32.0,
    skyTop: 0x24405c,
    skyHorizon: 0xefb47a,
    sunColor: 0xffd79e,
    fogColor: 0xd9b696,
    underFogColor: 0x07485e,
    starScores: Object.freeze([750, 2100, 4200]),
    starRewards: Object.freeze([280, 680, 1250]), // cumulative lifetime reward
    fearEnabled: true,
    baseGlobalFear: 0.36,
    baseBaitBuckets: 1,
    sharkMaxHp: 220,
    sharkTauntDuration: 20,
    sharkBounty: 1000,
    sharkOrbitRadius: 12.2,
    speciesCounts: Object.freeze({
      sardine: 56,
      puffer: 26,
      tuna: 20,
      sunfish: 6,
      oarfish: 11,
    }),
    features: Object.freeze({
      gasBarrels: 6,
      geysers: 2,
      ancientIdol: true,
      anglerCount: 2,
    }),
  }),
  Object.freeze({
    id: 'stage-3',
    title: '濃霧夜海',
    subtitle: '能見度極低的暗夜海霧，依賴潛望鏡與發光魚影盲炸。',
    badge: '規劃中',
    playable: false,
  }),
  Object.freeze({
    id: 'stage-4',
    title: '巨怪保護區',
    subtitle: '深海古神甦醒，小心天價保育罰款巨鯨！',
    badge: '規劃中',
    playable: false,
  }),
]);

// Permanent upgrades & workbench attachments. All purchases support 100% full refund!
export const shopItems = Object.freeze([
  Object.freeze({
    id: 'extra-packs',
    kind: 'upgrade',
    icon: '🧨',
    name: '炸藥包上限 +3',
    shortName: '炸藥擴充',
    description: '每階永久增加每局初始炸藥 +3 包（最多 +9 包）。可隨時全額退回。',
    price: 100,
    maxLevel: 3,
    perLevel: 3,
  }),
  Object.freeze({
    id: 'extra-fuses',
    kind: 'upgrade',
    icon: '🔥',
    name: '引信上限 +1',
    shortName: '引信擴充',
    description: '每階永久增加每局初始引信 +1 條（最多 +3 條）。可隨時全額退回。',
    price: 110,
    maxLevel: 3,
    perLevel: 1,
  }),
  Object.freeze({
    id: 'bait',
    kind: 'tool',
    icon: '🪣',
    name: '臭魚誘餌桶 +1',
    shortName: '誘餌桶',
    description: '獨立甲板道具（擺在工作台旁）：買 1 桶就多帶 1 桶！先丟入海聚魚並壓制魚群恐懼，再丟炸彈一網打盡。（第 2 關另贈 1 桶）',
    price: 60,
    maxLevel: 5,
    perLevel: 1,
  }),
  Object.freeze({
    id: 'sinker',
    kind: 'mod',
    icon: '⚓',
    name: '重型鉛塊 +1',
    shortName: '重型鉛塊',
    wbHint: '下沉速度 2.6 倍（射程略減），趁皇帶魚還沒躲開前直衝 30m 深溝！每做 1 顆消耗 1 個。',
    description: '數量制配件（買幾個每關就有幾個）：下沉速度暴增 2.6 倍，專炸深海皇帶魚、海底噴泉與古神石像。',
    price: 55,
    maxLevel: 5,
    perLevel: 1,
  }),
  Object.freeze({
    id: 'float',
    kind: 'mod',
    icon: '🎈',
    name: '浮力氣球 +1',
    shortName: '浮力氣球',
    wbHint: '炸彈浮在海面不沉底，專炸漂浮瓦斯桶，並吸引暴怒大白鯊衝過來咬爆！每做 1 顆消耗 1 個。',
    description: '數量制配件（買幾個每關就有幾個）：浮在海面附近，適合引爆漂浮瓦斯桶與誘殺暴怒環繞的大白鯊。',
    price: 50,
    maxLevel: 5,
    perLevel: 1,
  }),
  Object.freeze({
    id: 'disguise',
    kind: 'mod',
    icon: '🎭',
    name: '偽裝魚頭 +1',
    shortName: '偽裝魚頭',
    wbHint: '完全不觸發魚群恐懼閃避，並引誘裝甲巨鮟鱇與暴怒鯊魚一口吞彈內爆！每做 1 顆消耗 1 個。',
    description: '數量制配件（買幾個每關就有幾個）：入水不嚇魚、免疫魚群恐懼閃避，還能誘騙巨鮟鱇與鯊魚吞彈！',
    price: 75,
    maxLevel: 5,
    perLevel: 1,
  }),
  Object.freeze({
    id: 'firecrackers',
    kind: 'mod',
    icon: '💥',
    name: '連環鞭炮 +1',
    shortName: '連環鞭炮',
    wbHint: '主爆瞬間向四周額外噴出 4 顆短引信子母鞭炮彈，大範圍連環清場！每做 1 顆消耗 1 個。',
    description: '數量制配件（買幾個每關就有幾個）：引爆時向四周分裂出 4 顆子母鞭炮彈，連環洗地超爽快。',
    price: 90,
    maxLevel: 5,
    perLevel: 1,
  }),
  Object.freeze({
    id: 'sonic',
    kind: 'mod',
    icon: '📣',
    name: '聲波喇叭 +1',
    shortName: '聲波喇叭',
    wbHint: '入水發出高頻聲波，把下方深海魚群（含皇帶魚）驚嚇驅趕上浮至淺中層！每做 1 顆消耗 1 個。',
    description: '數量制配件（買幾個每關就有幾個）：發出水下聲波圈，把深溝裡的皇帶魚與翻車魚逼上淺水層。',
    price: 70,
    maxLevel: 5,
    perLevel: 1,
  }),
]);

export const MOD_NONE = Object.freeze({
  id: 'none',
  icon: '➖',
  name: '無配件',
  shortName: '無配件',
  wbHint: '標準紅捆炸藥，可在港口商店購買鉛塊、氣球、臭魚餌、偽裝魚頭等配件。',
});

const saveKey = 'blastfish-campaign-v1';

export function getShopItem(itemId) {
  return shopItems.find((item) => item.id === itemId) || null;
}

export function computeLifetimeEarned(progress) {
  const starTotal = stages.reduce(
    (total, stage) => total + (stage.starRewards?.[(progress.bestStars?.[stage.id] || 0) - 1] || 0),
    0
  );
  const bonus = Number.isFinite(progress.bonusFunds) && progress.bonusFunds > 0 ? Math.floor(progress.bonusFunds) : 0;
  return starTotal + bonus;
}

export function computeSpent(progress) {
  let spent = 0;
  for (const item of shopItems) {
    const lvl = Math.max(0, Math.min(item.maxLevel, Math.floor(progress.owned?.[item.id] || 0)));
    spent += lvl * item.price;
  }
  return spent;
}

export function syncWallet(progress) {
  if (!progress.owned || typeof progress.owned !== 'object') progress.owned = {};
  if (!Number.isFinite(progress.bonusFunds) || progress.bonusFunds < 0) progress.bonusFunds = 0;

  // Sanitize owned levels
  for (const item of shopItems) {
    const rawLvl = Number(progress.owned[item.id] || 0);
    const lvl = Number.isFinite(rawLvl) ? Math.max(0, Math.min(item.maxLevel, Math.floor(rawLvl))) : 0;
    if (lvl > 0) progress.owned[item.id] = lvl;
    else delete progress.owned[item.id];
  }

  // Guarantee non-negative wallet even if older save data was modified
  const earned = computeLifetimeEarned(progress);
  let spent = computeSpent(progress);
  if (spent > earned) {
    for (let i = shopItems.length - 1; i >= 0 && spent > earned; i--) {
      const item = shopItems[i];
      while ((progress.owned[item.id] || 0) > 0 && spent > earned) {
        progress.owned[item.id] -= 1;
        if (progress.owned[item.id] <= 0) delete progress.owned[item.id];
        spent -= item.price;
      }
    }
  }
  progress.wallet = Math.max(0, earned - spent);
  return progress;
}

export function loadProgress(storage) {
  const progress = { bestStars: {}, owned: {}, bonusFunds: 0, devUnlockAll: false, wallet: 0 };
  try {
    const raw = JSON.parse(storage?.getItem(saveKey) || '{}');
    for (const stage of stages.filter((s) => s.playable)) {
      const stars = raw?.bestStars?.[stage.id];
      if (Number.isInteger(stars) && stars >= 1 && stars <= 3) {
        progress.bestStars[stage.id] = stars;
      }
    }
    if (raw?.owned && typeof raw.owned === 'object') {
      for (const item of shopItems) {
        const lvl = raw.owned[item.id];
        if (Number.isInteger(lvl) && lvl > 0) {
          progress.owned[item.id] = Math.min(item.maxLevel, lvl);
        }
      }
    }
    if (Number.isFinite(raw?.bonusFunds) && raw.bonusFunds > 0) {
      progress.bonusFunds = Math.floor(raw.bonusFunds);
    }
    if (raw?.devUnlockAll) {
      progress.devUnlockAll = true;
    }
  } catch {
    // Offline/private browser storage may be unavailable.
  }
  return syncWallet(progress);
}

export function saveProgress(storage, progress) {
  syncWallet(progress);
  try {
    storage?.setItem(
      saveKey,
      JSON.stringify({
        bestStars: progress.bestStars,
        owned: progress.owned,
        bonusFunds: progress.bonusFunds || 0,
        devUnlockAll: Boolean(progress.devUnlockAll),
        wallet: progress.wallet,
      })
    );
  } catch {
    // Continue with session progress if storage is unavailable.
  }
}

export function getOwnedLevel(progress, itemId) {
  const item = getShopItem(itemId);
  if (!item) return 0;
  return Math.max(0, Math.min(item.maxLevel, Math.floor(progress.owned?.[itemId] || 0)));
}

export function buyShopItem(progress, itemId) {
  const item = getShopItem(itemId);
  if (!item) return { ok: false, reason: '找不到此商品' };
  syncWallet(progress);
  const level = getOwnedLevel(progress, itemId);
  if (level >= item.maxLevel) return { ok: false, reason: '已達購買上限' };
  if (progress.wallet < item.price) return { ok: false, reason: '港口資金不足' };
  progress.owned[itemId] = level + 1;
  syncWallet(progress);
  return { ok: true, item, level: progress.owned[itemId] };
}

export function refundShopItem(progress, itemId) {
  const item = getShopItem(itemId);
  if (!item) return { ok: false, reason: '找不到此商品' };
  const level = getOwnedLevel(progress, itemId);
  if (level <= 0) return { ok: false, reason: '尚未持有此商品' };
  if (level === 1) delete progress.owned[itemId];
  else progress.owned[itemId] = level - 1;
  syncWallet(progress);
  return { ok: true, item, refund: item.price, level: getOwnedLevel(progress, itemId) };
}

export function refundAllShopItems(progress) {
  const refund = computeSpent(progress);
  progress.owned = {};
  syncWallet(progress);
  return { ok: refund > 0, refund };
}

export function getBonusPacks(progress) {
  const item = getShopItem('extra-packs');
  return getOwnedLevel(progress, 'extra-packs') * (item?.perLevel || 3);
}

export function getBonusFuses(progress) {
  const item = getShopItem('extra-fuses');
  return getOwnedLevel(progress, 'extra-fuses') * (item?.perLevel || 1);
}

export function getBaitBucketCount(progress, stage = null) {
  return (stage?.baseBaitBuckets || 0) + getOwnedLevel(progress, 'bait');
}

export function createStageModStock(progress) {
  const stock = {};
  for (const item of shopItems) {
    if (item.kind === 'mod') {
      stock[item.id] = getOwnedLevel(progress, item.id);
    }
  }
  return stock;
}

export function getAvailableMods(progress, modStock = null) {
  const list = [MOD_NONE];
  for (const item of shopItems) {
    if (item.kind !== 'mod') continue;
    const count = modStock ? Math.max(0, Math.floor(modStock[item.id] || 0)) : getOwnedLevel(progress, item.id);
    if (count > 0) {
      list.push(item);
    }
  }
  return list;
}

export function isStageUnlocked(stage, progress) {
  const index = stages.indexOf(stage);
  return (
    index >= 0 &&
    stage.playable &&
    (index === 0 || (progress.bestStars[stages[index - 1].id] || 0) >= 1 || Boolean(progress.devUnlockAll))
  );
}

export function settleStage(stage, progress, score, escaped) {
  const stars = escaped ? stage.starScores.filter((target) => score >= target).length : 0;
  const previous = progress.bestStars[stage.id] || 0;
  const best = Math.max(previous, stars);
  const reward = (stage.starRewards[best - 1] || 0) - (stage.starRewards[previous - 1] || 0);
  if (best > previous) progress.bestStars[stage.id] = best;
  syncWallet(progress);
  return { stars, best, reward };
}
