import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, objectiveBlocks } from '../games/knockdown/assets/scripts/core/levels';
import { Round } from '../games/knockdown/assets/scripts/core/Round';
import {
  readProgress,
  isUnlocked,
  completeStage,
  earnedStars,
  chapterLit,
  nextPlayable,
} from '../games/knockdown/assets/scripts/core/Campaign';

test('fresh campaign starts with a single unlocked node; one star is enough to advance', () => {
  const p = readProgress(null);
  assert.equal(nextPlayable(p), 0);
  assert.equal(isUnlocked(1, p), false);
  completeStage(p, LEVELS[0], 200, 1);
  assert.equal(isUnlocked(1, p), true);
  assert.equal(isUnlocked(2, p), false);
  assert.equal(isUnlocked(-1, p), false);
  assert.equal(isUnlocked(99, p), false);
});
test('legacy progress survives expansion without inventing stars or removing completed stages', () => {
  const p = readProgress({
    version: 1,
    best: { 'first-crack': 9, 'through-the-gate': 3, bad: -1 },
    sound: false,
  });
  assert.equal(p.sound, false);
  assert.equal(p.stars['first-crack'], 1);
  assert.equal(isUnlocked(8, p), true);
  assert.equal(isUnlocked(9, p), true);
  assert.equal(isUnlocked(7, p), false);
  assert.equal(p.best.bad, undefined);
});
test('replaying never downgrades stars or best shots, and corrupted values are ignored', () => {
  const p = readProgress({
    version: 2,
    stars: { 'first-crack': 99 },
    best: { 'first-crack': -1 },
    lastLevel: 999,
  });
  assert.deepEqual(p.stars, {});
  assert.equal(p.lastLevel, 0);
  completeStage(p, LEVELS[0], 5, 3);
  completeStage(p, LEVELS[0], 100, 1);
  assert.equal(p.stars[LEVELS[0].id], 3);
  assert.equal(p.best[LEVELS[0].id], 5);
});
test('bonus star thresholds stay below the hard ammunition budget', () => {
  const l = LEVELS[5];
  assert.equal(earnedStars(l, l.parShots, l.parTime), 3);
  assert.equal(earnedStars(l, l.parShots + 1, l.parTime), 2);
  assert.equal(earnedStars(l, l.parShots + 1, l.parTime + 1), 1);
  const r = new Round(l);
  assert.ok(l.parShots <= l.ammo);
  for (let i = 0; i < l.ammo; i++) assert.equal(r.fire(), true);
  assert.equal(r.fire(), false);
  assert.equal(r.remainingAmmo, 0);
});
test('collection counts only designated targets, ignores unknown IDs, and does not require other colours', () => {
  const l = LEVELS[3],
    r = new Round(l);
  r.fire();
  assert.equal(r.clear('not-a-block'), false);
  const other = l.blocks.find((b) => b.kind !== 'coral')!;
  r.clear(other.id);
  assert.equal(r.clearedCount, 0);
  for (const b of objectiveBlocks(l)) r.clear(b.id);
  r.tick(1);
  assert.equal(r.phase, 'won');
  assert.ok(r.cleared.size < l.blocks.length);
});
test('protected gift failure wins over completion; late falling gifts are checked during settlement', () => {
  const l = LEVELS[7],
    r = new Round(l);
  r.fire();
  for (const b of objectiveBlocks(l)) r.clear(b.id);
  r.tick(0.5);
  assert.equal(r.phase, 'playing');
  r.clear('protected-gift');
  r.tick(1);
  assert.equal(r.phase, 'failed');
  assert.equal(r.stars, 0);
  assert.equal(r.fire(), false);
  const success = new Round(l);
  success.fire();
  for (const b of objectiveBlocks(l)) success.clear(b.id);
  success.tick(1.3);
  assert.equal(success.phase, 'won');
  assert.equal(success.stars, 3);
});
test('timer starts on firing and freezes at completion', () => {
  const r = new Round(1);
  r.tick(99);
  assert.equal(r.elapsed, 0);
  r.fire();
  r.tick(2);
  r.clear('a');
  r.tick(0.2);
  r.tick(99);
  assert.equal(r.elapsed, 2.2);
});
test('chapter decoration needs both all nine stages and eighteen stars', () => {
  const p = readProgress(null);
  for (let i = 0; i < 6; i++) completeStage(p, LEVELS[i], 3, 3);
  assert.equal(chapterLit(p, 0), false);
  for (let i = 6; i < 9; i++) completeStage(p, LEVELS[i], 3, 1);
  assert.equal(chapterLit(p, 0), true);
  assert.equal(chapterLit(p, 1), false);
  const loaded = readProgress(JSON.parse(JSON.stringify(p)));
  assert.equal(chapterLit(loaded, 0), true);
});
