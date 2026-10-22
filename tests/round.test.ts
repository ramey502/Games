import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Round } from '../games/knockdown/assets/scripts/core/Round';
import { PHYSICS, shotVelocity } from '../games/knockdown/assets/scripts/core/config';
import { LEVELS, validateLevels } from '../games/knockdown/assets/scripts/core/levels';

test('all ninety-nine levels have valid geometry and identifiers', () => {
  assert.equal(LEVELS.length, 99);
  validateLevels(LEVELS);
});
test('shots are unlimited and rapid taps do not need an intervening tick', () => {
  const round = new Round(2);
  for (let i = 0; i < 1000; i++) assert.equal(round.fire(), true);
  assert.equal(round.shots, 1000);
  round.tick();
  assert.equal(round.phase, 'playing');
  assert.equal(round.canShoot, true);
});
test('only clearing every target completes the round', () => {
  const round = new Round(2);
  assert.equal(round.fire(), true);
  round.clear('a');
  round.tick();
  assert.equal(round.phase, 'playing');
  round.clear('b');
  round.tick();
  assert.equal(round.phase, 'won');
});
test('duplicates and post-win input cannot corrupt the result', () => {
  const round = new Round(1);
  assert.equal(round.fire(), true);
  assert.equal(round.fire(), true);
  assert.equal(round.clear('a'), true);
  assert.equal(round.clear('a'), false);
  round.tick();
  assert.equal(round.phase, 'won');
  assert.equal(round.fire(), false);
  assert.equal(round.clear('b'), false);
  assert.equal(round.shots, 2);
});
test('ballistic launch reaches the selected point under gravity', () => {
  const target = [2, 3, -0.3] as const;
  const velocity = shotVelocity(target);
  const t = (target[2] - PHYSICS.launch[2]) / velocity[2];
  const actual = PHYSICS.launch.map(
    (v, i) => v + velocity[i] * t + (i === 1 ? 0.5 * PHYSICS.gravity * t * t : 0),
  );
  actual.forEach((v, i) => assert.ok(Math.abs(v - target[i]) < 1e-8));
});
