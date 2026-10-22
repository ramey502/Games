/** Offline authoring aid. Records observed cleanup shots; never runs in the game. */
import { writeFileSync } from 'node:fs';
import { LEVELS } from '../games/knockdown/assets/scripts/core/levels';
import { createPhysicsFixture } from './physics-world';
import { Point3 } from '../games/knockdown/assets/scripts/core/config';
const finishes: Record<string, Point3[]> = {};
for (const level of LEVELS.slice(18)) {
  const f = createPhysicsFixture(level);
  f.advance(4);
  for (const point of level.solution) {
    f.shoot(point);
    f.advance(5);
  }
  const extra: Point3[] = [];
  for (let i = 0; i < 8 && f.remaining().length; i++) {
    const { body } = f.remaining()[0];
    const point: Point3 = [body.position.x, Math.max(0.16, body.position.y), body.position.z];
    extra.push(point);
    f.shoot(point);
    f.advance(5);
  }
  if (f.remaining().length || f.protectedLost()) throw new Error(`Unsolved: ${level.id}`);
  if (extra.length) finishes[level.id] = extra;
}
writeFileSync('artifacts/campaign-reference-finishes.json', JSON.stringify(finishes, null, 2));
console.log(`${Object.keys(finishes).length} reference solutions need follow-up shots`);
