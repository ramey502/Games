import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { SKILLS, skillCards, startSkill } from '../src/skill-challenges.mjs';
import { createSkillRecords, SKILL_RECORD_KEY } from '../src/skill-challenge-records.mjs';

const jobs = { total: 300 };
function settle(run) {
  const { game } = run;
  const points = [];
  for (let i = 0; i < 1000 && !['ready', 'finished'].includes(game.phase); i++) {
    game.step(1000 / 60);
    for (const event of game.drainEvents()) points.push(...(run.observe(event) ?? []));
    run.autoCheckout();
  }
  assert.ok(['ready', 'finished'].includes(game.phase));
  return points;
}
function load(run, id, x, y, angle = 0, turns = 0) {
  assert.equal(run.release({ shape: { id }, x, y, angle, turns }), true);
  return settle(run);
}
function finish(run) {
  if (run.game.phase !== 'finished') {
    assert.equal(run.game.checkout(), true);
    settle(run);
  }
  const result = run.finish();
  assert.ok(result);
  assert.equal(run.finish(), null);
  run.game.destroy();
  return result;
}

test('contracts are serializable and lock their real vehicle on every start', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SKILLS)), SKILLS);
  assert.equal(startSkill(Matter, 'steady', { total: 299 }), null);
  assert.equal(startSkill(Matter, 'unknown', jobs), null);
  assert.deepEqual(
    skillCards({ total: 299 }, () => null).map(({ unlocked }) => unlocked),
    [true, true, false],
  );
  for (const { id, seed, vehicle, offers } of SKILLS) {
    for (let retry = 0; retry < 2; retry++) {
      const run = startSkill(Matter, id, jobs);
      assert.equal(run.game.seed, seed);
      assert.equal(run.game.vehicle.id, vehicle);
      assert.deepEqual(
        run.game.offers.map(({ id }) => id),
        offers[0],
      );
      assert.deepEqual(
        run.game.nextOffers.map(({ id }) => id),
        offers[1],
      );
      run.game.destroy();
    }
  }
});

test('a paid bridge needs distinct lower parcels, and a later loss revokes qualification', () => {
  for (const [secondX, correct, lose] of [
    [247, true, false],
    [247, true, true],
    [113, false, false],
  ]) {
    const run = startSkill(Matter, 'bridge', jobs);
    load(run, 'square', 113, 342);
    load(run, 'square', secondX, 323);
    const points = load(run, 'long', correct ? 180 : 113, 260);
    assert.equal(run.progress, Number(correct));
    assert.equal(points.length, correct ? 2 : 0);
    if (correct) assert.ok(points[0].x < points[1].x);
    if (lose) {
      run.game.lose(run.game.cargo.at(-1));
      for (const event of run.game.drainEvents()) run.observe(event);
      assert.equal(run.progress, 0);
      assert.equal(run.canRetry, true);
    }
    assert.equal(finish(run).completed, correct && !lose);
  }
});

test('orientation alone does not prove player rotation, and lost ballast does not qualify', () => {
  for (const [x, angle, turns, expected] of [
    [180, Math.PI, 2, true],
    [180, Math.PI, 0, false],
    [180, 0, 0, false],
    [330, Math.PI / 2, 1, false],
  ]) {
    const run = startSkill(Matter, 'balance', jobs);
    load(run, 'flat', 180, 340);
    load(run, 'ballast', x, 275, angle, turns);
    assert.equal(finish(run).completed, expected);
  }
});

test('steadiness counts four paid freight items and auto-clears on either outcome', () => {
  const clean = startSkill(Matter, 'steady', jobs);
  for (const [index, args] of [
    ['square', 180, 335],
    ['flat', 180, 278],
    ['long', 180, 250],
    ['square', 180, 200],
  ].entries()) {
    load(clean, ...args);
    assert.equal(clean.progress, index + 1);
  }
  assert.equal(clean.game.phase, 'finished');
  assert.deepEqual(finish(clean), {
    completed: true,
    score: 62,
    delivered: 4,
    lost: 0,
    message: '连续送达 4 件 · 零掉落',
  });
  const missed = startSkill(Matter, 'steady', jobs);
  load(missed, 'square', 330, 335);
  assert.equal(missed.game.phase, 'finished');
  assert.equal(finish(missed).message, '本次挑战要求零掉落');
  const oldCargo = startSkill(Matter, 'steady', jobs);
  load(oldCargo, 'square', 180, 335);
  oldCargo.game.lose(oldCargo.game.cargo[0]);
  for (const event of oldCargo.game.drainEvents()) oldCargo.observe(event);
  oldCargo.autoCheckout();
  settle(oldCargo);
  assert.equal(finish(oldCargo).completed, false);
});

test('challenge records are independent, count successful receipts and handle write failures', () => {
  let save,
    broken = false;
  const storage = {
    read: () => save,
    write: (value) => {
      if (broken) throw Error('storage unavailable');
      save = value;
    },
  };
  const records = createSkillRecords(storage);
  assert.equal(SKILL_RECORD_KEY, 'one-more-skill-challenges-v1');
  assert.equal(records.complete(SKILLS[0], 46), true);
  broken = true;
  assert.equal(records.complete(SKILLS[0], 40), false);
  assert.equal(records.get('bridge').count, 2);
  assert.equal(createSkillRecords(storage).get('bridge').count, 1);
  broken = false;
  assert.equal(records.complete(SKILLS[1], 48), true);
  const reopened = createSkillRecords(storage);
  assert.deepEqual(reopened.get('bridge'), { version: 1, count: 2, best: 46 });
  assert.equal(reopened.get('balance').best, 48);
  assert.equal(reopened.get('steady'), null);
});
