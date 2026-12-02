export const WAREHOUSE = { id: 'warehouse', name: '仓库接单', background: 'yard' };
export const VEHICLES = [
  {
    id: 'trolley',
    name: '经典推车',
    subtitle: '窄车板，考验重心',
    deckWidth: 156,
    tier: 1,
    stageLabel: '基础箱形',
  },
  {
    id: 'flatbed',
    name: '宽板车',
    subtitle: '宽车板，试试横着搭',
    deckWidth: 212,
    tier: 1,
    stageLabel: '基础箱形',
  },
  {
    id: 'tricycle',
    name: '小三轮',
    subtitle: '加宽货斗，挡边接住小件',
    deckWidth: 236,
    railHeight: 16,
    railWidth: 8,
    viewReach: 220,
    unlockAt: 300,
    tier: 2,
    stageLabel: '体积变化',
  },
  {
    // Keep the legacy ID so earned unlocks, vehicle choice and records survive.
    id: 'shortbed',
    name: '长货台搬运车',
    subtitle: '超长货台，铺开装更多',
    deckWidth: 280,
    unlockAt: 1200,
    tier: 3,
    stageLabel: '重量重心',
  },
];
export function runSetup(options = {}) {
  return {
    scene: WAREHOUSE,
    vehicle: VEHICLES.find((v) => v.id === options.vehicle) || VEHICLES[0],
  };
}
export const setupOptions = (game) => ({ scene: game.scene.id, vehicle: game.vehicle.id });
export function recordKey(options) {
  const { scene, vehicle } = runSetup(options);
  return scene.id === 'warehouse' && vehicle.id === 'trolley'
    ? 'one-more-best'
    : `one-more-best-${scene.id}-${vehicle.id}`;
}

// Retired scenes keep their historical records. Never sum scores or overwrite their keys.
export function readVehicleRecord(read, options) {
  const { vehicle } = runSetup(options);
  let best = 0;
  for (const key of [recordKey(options), `one-more-best-market-${vehicle.id}`]) {
    try {
      const value = Number(read(key));
      if (Number.isSafeInteger(value) && value > best) best = value;
    } catch {}
  }
  return best;
}
