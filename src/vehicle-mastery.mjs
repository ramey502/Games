import { canUseVehicle, careerGoal } from './career.mjs';
import { readVehicleRecord, recordKey, VEHICLES } from './routes.mjs';

const ratings = new Map([
  ['trolley', { thresholds: [50, 90, 140], style: '窄板平衡' }],
  ['flatbed', { thresholds: [60, 110, 170], style: '横向铺搭' }],
  [
    'tricycle',
    { thresholds: [75, 130, 200], style: '挡边接住小件', preview: '新增挡边、小件与轻货' },
  ],
  [
    'shortbed',
    { thresholds: [90, 160, 240], style: '重货与偏重货', preview: '更长货台，挑战重量与偏重' },
  ],
]);
const levels = ['成绩待挑战', '初露锋芒', '渐入佳境', '装载高手'];
const cap = VEHICLES.length * 3;

export function vehicleMastery(id, value) {
  const best = Number.isSafeInteger(value) && value > 0 ? value : 0;
  const thresholds = ratings.get(id)?.thresholds ?? [];
  const stars = thresholds.filter((threshold) => threshold <= best).length;
  const next = thresholds[stars] ?? null;
  return { best, stars, level: levels[stars], next, remaining: next ? next - best : null };
}

export function masteryChange(id, before, after) {
  const previous = vehicleMastery(id, before);
  const current = vehicleMastery(id, Math.max(previous.best, vehicleMastery(id, after).best));
  return { ...current, previousBest: previous.best, newStars: current.stars - previous.stars };
}

// A failed write may leave a best for this session. All successful writes still use the old keys.
export function createVehicleRecords(read, write) {
  const pending = new Map();
  const best = (id) => Math.max(readVehicleRecord(read, { vehicle: id }), pending.get(id) ?? 0);
  function finish(id, score) {
    const mastery = masteryChange(id, best(id), score);
    let saved = true;
    try {
      saved = write(mastery.best, recordKey({ vehicle: id })) !== false;
    } catch {
      saved = false;
    }
    if (saved) pending.delete(id);
    else if (mastery.best > readVehicleRecord(read, { vehicle: id })) pending.set(id, mastery.best);
    return { ...mastery, saved };
  }
  return { best, finish };
}

export function vehicleCards(career, readBest) {
  return VEHICLES.map((vehicle) => {
    const unlocked = canUseVehicle(career, vehicle.id);
    return {
      ...vehicle,
      style: ratings.get(vehicle.id).style,
      unlocked,
      mastery: unlocked ? vehicleMastery(vehicle.id, readBest(vehicle.id)) : null,
    };
  });
}

export const garageStars = (cards) =>
  cards.reduce((total, card) => total + (card.mastery?.stars ?? 0), 0);
export const shortMasteryTarget = (mastery) =>
  mastery.next ? `下一星 ¥${mastery.next}` : '继续挑战个人最佳';

export function garageGoal(career, mastery, stars) {
  const { vehicle, remaining, ratio } = careerGoal(career);
  if (vehicle)
    return {
      title: `还差 ¥${remaining} · 解锁${vehicle.name}`,
      detail: ratings.get(vehicle.id).preview,
      selected: mastery
        ? mastery.next
          ? `本车下一星 · 单车实收 ¥${mastery.next}`
          : shortMasteryTarget(mastery)
        : '',
      ratio,
      meterName: '累计运费解锁进度',
    };
  if (!mastery?.next)
    return {
      title: '继续挑战个人最佳',
      detail: `最佳 ¥${mastery?.best ?? 0} · 荣誉 ${stars}/${cap}`,
      ratio: null,
    };
  return {
    title: `下一星 · 单车实收 ¥${mastery.next}`,
    detail: `最佳 ¥${mastery.best} / ¥${mastery.next}`,
    ratio: mastery.best / mastery.next,
    meterName: '单车成绩进度',
  };
}

export function receiptGoal(progress, mastery, stars) {
  const next = garageGoal(progress.after, mastery, stars);
  const milestone = progress.newVehicle || careerGoal(progress.after).vehicle;
  if (!progress.newVehicle)
    return {
      ...next,
      before: milestone
        ? Math.min(1, progress.before.total / milestone.unlockAt)
        : mastery.next
          ? Math.min(1, mastery.previousBest / mastery.next)
          : null,
    };
  const other = progress.newVehicles.filter((v) => v.id !== milestone.id);
  return {
    title: `新车到手 · ${milestone.name}`,
    pendingTitle: `进度暂存 · ${milestone.name}`,
    detail: other.length
      ? `同时解锁${other.map((v) => v.name).join('、')}`
      : ratings.get(milestone.id).preview,
    ratio: 1,
    before: Math.min(1, progress.before.total / milestone.unlockAt),
    meterName: '累计运费解锁进度',
  };
}

export function masteryCaption(mastery) {
  return mastery.newStars ? `本车新增 ${mastery.newStars} 星 · ${mastery.level}` : mastery.level;
}


export function previewVehicle(dispatch, vehicle) {
  dispatch.preview = vehicle.unlocked ? null : vehicle.id;
  if (vehicle.unlocked) dispatch.vehicle = vehicle.id;
}

export function garagePreviewGoal(career, vehicle, stars) {
  if (vehicle.unlocked) return garageGoal(career, vehicle.mastery, stars);
  return {
    title: `预览 · ${vehicle.name}`,
    detail: `还差 ¥${vehicle.unlockAt - career.total} 解锁`,
    ratio: career.total / vehicle.unlockAt,
    meterName: `${vehicle.name}解锁进度`,
  };
}
