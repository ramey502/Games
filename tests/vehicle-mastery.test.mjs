import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareer, normalizeCareer } from '../src/career.mjs';
import {
  createVehicleRecords,
  garageGoal,
  garageStars,
  masteryCaption,
  masteryChange,
  receiptGoal,
  vehicleCards,
  vehicleMastery,
} from '../src/vehicle-mastery.mjs';

const levels = ['成绩待挑战', '初露锋芒', '渐入佳境', '装载高手'];
const thresholds = {
  trolley: [50, 90, 140],
  flatbed: [60, 110, 170],
  tricycle: [75, 130, 200],
  shortbed: [90, 160, 240],
};

test('each vehicle owns three inclusive scores and stops after three stars', () => {
  for (const [id, limits] of Object.entries(thresholds)) {
    assert.deepEqual(vehicleMastery(id, 0), {
      best: 0,
      stars: 0,
      level: levels[0],
      next: limits[0],
      remaining: limits[0],
    });
    for (const [index, limit] of limits.entries()) {
      assert.equal(vehicleMastery(id, limit - 1).stars, index);
      const at = vehicleMastery(id, limit);
      assert.equal(at.stars, index + 1);
      assert.equal(at.level, levels[index + 1]);
      assert.equal(at.next, limits[index + 1] ?? null);
      assert.equal(vehicleMastery(id, limit + 1).stars, index + 1);
    }
    assert.equal(vehicleMastery(id, Number.MAX_SAFE_INTEGER).stars, 3);
    for (const invalid of [null, NaN, Infinity, -90, 20.5, '300']) {
      assert.equal(vehicleMastery(id, invalid).best, 0);
      assert.equal(vehicleMastery(id, invalid).stars, 0);
    }
  }
  assert.equal(vehicleMastery('unrecognized', 999).stars, 0);
});

test('records derive from existing per-vehicle keys and legacy maxima without writing a star ledger', () => {
  const data = new Map([
    ['one-more-best', '50'],
    ['one-more-best-warehouse-flatbed', 60],
    ['one-more-best-market-flatbed', 171],
    ['one-more-best-warehouse-tricycle', 1000],
  ]);
  let fail = false;
  const read = (key) => data.get(key);
  const write = (value, key) => {
    if (fail) throw Error('storage unavailable');
    data.set(key, value);
  };
  const records = createVehicleRecords(read, write);
  assert.equal(records.best('flatbed'), 171);
  assert.equal(records.best('trolley'), 50);
  assert.equal(records.finish('flatbed', 70).newStars, 0);
  assert.equal(data.get('one-more-best-market-flatbed'), 171);
  assert.equal(data.get('one-more-best-warehouse-flatbed'), 171);
  fail = true;
  assert.deepEqual(records.finish('trolley', 96), {
    ...masteryChange('trolley', 50, 96),
    saved: false,
  });
  assert.equal(data.get('one-more-best'), '50');
  assert.equal(records.best('trolley'), 96);
  assert.equal(createVehicleRecords(read, write).best('trolley'), 50);
  fail = false;
  assert.equal(records.finish('trolley', 70).newStars, 0);
  assert.equal(data.get('one-more-best'), 96);
  assert.equal(data.size, 4);
});

test('garage counts unlocked stars and switches from freight to the selected vehicle record', () => {
  const records = { trolley: 140, flatbed: 60, tricycle: 200, shortbed: 120 };
  const reading = (id) => records[id];
  for (const [total, unlocked, next, remaining] of [
    [299, 2, '小三轮', 1],
    [300, 3, '长货台搬运车', 900],
    [1199, 3, '长货台搬运车', 1],
    [1200, 4, null, 0],
  ]) {
    const career = normalizeCareer({ version: 1, total });
    const cards = vehicleCards(career, reading);
    assert.equal(cards.filter((card) => card.unlocked).length, unlocked);
    assert.equal(garageStars(cards), [4, 7, 8][unlocked - 2]);
    assert.ok(cards.filter((card) => !card.unlocked).every((card) => card.mastery === null));
    const goal = garageGoal(career, cards.at(-1).mastery, garageStars(cards));
    assert.equal(goal.title, next ? `还差 ¥${remaining} · 解锁${next}` : '下一星 · 单车实收 ¥160');
    assert.equal(goal.meterName, next ? '累计运费解锁进度' : '单车成绩进度');
  }
  const all = normalizeCareer({ version: 1, total: 1200 });
  assert.deepEqual(garageGoal(all, vehicleMastery('flatbed', 60), 8), {
    title: '下一星 · 单车实收 ¥110',
    detail: '最佳 ¥60 / ¥110',
    ratio: 60 / 110,
    meterName: '单车成绩进度',
  });
  const full = vehicleCards(all, () => 500);
  assert.equal(garageStars(full), 12);
  assert.deepEqual(garageGoal(all, full[0].mastery, 12), {
    title: '继续挑战个人最佳',
    detail: '最佳 ¥500 · 荣誉 12/12',
    ratio: null,
  });
});

test('a settled best can cross several milestones once, even in the same receipt as two vehicle unlocks', () => {
  const a = masteryChange('shortbed', 62, 94);
  assert.equal(a.newStars, 1);
  assert.equal(masteryCaption(a), '本车新增 1 星 · 初露锋芒');
  const b = masteryChange('shortbed', 180, 94);
  assert.equal(b.stars, 2);
  assert.equal(b.newStars, 0);
  const c = masteryChange('trolley', 48, 1250);
  assert.equal(c.newStars, 3);
  let saved;
  const career = createCareer({
    read: () => saved,
    write: (value) => {
      saved = value;
    },
  });
  const progress = career.credit('one-receipt', 1250);
  assert.deepEqual(
    progress.newVehicles.map(({ id }) => id),
    ['tricycle', 'shortbed'],
  );
  const target = receiptGoal(progress, c, 3);
  assert.equal(target.title, '新车到手 · 长货台搬运车');
  assert.equal(target.pendingTitle, '进度暂存 · 长货台搬运车');
  assert.equal(target.detail, '同时解锁小三轮');
  assert.equal(career.credit('one-receipt', 1250).added, 0);
  assert.equal(career.snapshot.total, 1250);
});
