import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoFire } from '../games/knockdown/assets/scripts/core/AutoFire';
import { Round } from '../games/knockdown/assets/scripts/core/Round';
import {
  LEVELS,
  CHAPTERS,
  chapterLevels,
  objectiveBlocks,
  validateLevels,
} from '../games/knockdown/assets/scripts/core/levels';

test('99-stage campaign has eleven complete chapters, unique layouts and defined pacing', () => {
  validateLevels(LEVELS);
  assert.equal(CHAPTERS.length, 11);
  assert.equal(LEVELS.length, 99);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, 99);
  const fingerprints = LEVELS.map((l) =>
    JSON.stringify([
      l.mission,
      l.blocks.map((b) => [b.position, b.size, b.kind, b.mass, b.protected]),
    ]),
  );
  assert.equal(new Set(fingerprints).size, 99);
  for (let c = 0; c < 11; c++) {
    const levels = chapterLevels(c);
    assert.equal(levels.length, 9);
    assert.equal(levels[8].role, '章末考验');
    assert.ok(levels.every((l) => l.ammo >= l.parShots && l.rank >= 1 && l.rank <= 5));
    if (c >= 2)
      assert.ok(levels[5].rank <= levels[4].rank, 'recovery level should reduce pressure');
  }
  assert.ok(LEVELS.slice(0, 3).every((l) => l.rank === 1 && l.ammo >= 60));
});

test('held fire consumes every emitted projectile, stops exactly at budget, and retries reset', () => {
  const level = { ...LEVELS[0], ammo: 10 },
    round = new Round(level),
    auto = new AutoFire();
  let spawned = 0;
  const fire = () => {
    if (round.fire()) spawned++;
  };
  if (auto.press()) fire();
  for (let frame = 0; frame < 240; frame++) if (auto.tick(1 / 60)) fire();
  assert.equal(spawned, 10);
  assert.equal(round.shots, 10);
  assert.equal(round.remainingAmmo, 0);
  assert.equal(round.fire(), false);
  assert.equal(round.shots, 10);
  const retry = new Round(level);
  assert.equal(retry.shots, 0);
  assert.equal(retry.remainingAmmo, 10);
});

test('release and repeated press cannot evade ammunition accounting', () => {
  const round = new Round({ ...LEVELS[0], ammo: 12 }),
    auto = new AutoFire();
  for (let tap = 0; tap < 20; tap++) {
    if (auto.press()) round.fire();
    auto.release();
  }
  assert.equal(round.shots, 12);
  assert.equal(round.remainingAmmo, 0);
});

test('last projectile can win; exhausted unresolved round fails only after settlement', () => {
  const level = { ...LEVELS[0], ammo: 1 };
  const win = new Round(level);
  win.fire();
  win.tick(5);
  assert.equal(win.phase, 'playing');
  for (const b of objectiveBlocks(level)) win.clear(b.id);
  win.tick(0.1);
  assert.equal(win.phase, 'won');
  assert.equal(win.failure, null);
  const fail = new Round(level);
  fail.fire();
  fail.tick(7.9);
  assert.equal(fail.phase, 'playing');
  fail.tick(0.2);
  assert.equal(fail.phase, 'failed');
  assert.equal(fail.failure, 'ammo');
  assert.equal(fail.stars, 0);
  fail.tick(30);
  assert.equal(fail.shots, 1);
});
