import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, objectiveBlocks } from '../games/knockdown/assets/scripts/core/levels';
import { createPhysicsFixture } from '../tools/physics-world';

test('red-ticket: a single bridge shot or two precise shots collect both reds', () => {
  const level = LEVELS.find(({ id }) => id === 'red-ticket')!;
  for (const origin of [
    [0, 1, 12.4],
    [0, 2.4, 17.6],
    [0, 4.4, 20.2],
  ] as const) {
    const collapse = createPhysicsFixture(level);
    collapse.advance(2);
    collapse.shoot([0, 1.2, 0.36], origin);
    collapse.advance(5);
    assert.equal(collapse.remaining().length, 0);
    assert.ok(collapse.blocks.find(({ spec }) => spec.id === 'beam')!.body.position.y < 0);

    const precise = createPhysicsFixture(level);
    precise.advance(2);
    precise.shoot([-1.15, 2.08, 0.31], origin);
    precise.advance(5);
    assert.deepEqual(
      precise.remaining().map(({ spec }) => spec.id),
      ['red-right'],
    );
    precise.shoot([1.15, 2.08, 0.31], origin);
    precise.advance(5);
    assert.equal(precise.remaining().length, 0);
    for (const { spec, body } of precise.blocks.filter(({ spec }) => spec.kind !== 'coral'))
      assert.ok(Math.abs(body.position.y - spec.position[1]) < 0.12, spec.id);
  }
});

for (const level of LEVELS) {
  test(`${level.id}: stands for 8 seconds without a shot`, () => {
    const f = createPhysicsFixture(level);
    f.advance(8);
    assert.equal(f.remaining().length, objectiveBlocks(level).length);
    for (const { body, spec } of f.blocks) {
      const drift = Math.hypot(
        body.position.x - spec.position[0],
        body.position.y - spec.position[1],
        body.position.z - spec.position[2],
      );
      assert.ok(drift < 0.12, `${spec.id} drifted ${drift}m`);
    }
  });
  test(`${level.id}: physically solvable with the reference shots`, () => {
    const f = createPhysicsFixture(level);
    f.advance(4);
    for (const target of level.solution) {
      f.shoot(target);
      f.advance(5);
    }
    assert.equal(f.remaining().length, 0, `Remaining: ${f.remaining().map((b) => b.spec.id)}`);
    assert.equal(f.protectedLost(), false);
    assert.ok(
      level.solution.length <= level.parShots && level.parShots <= level.ammo,
      'reference shots must fit both star and ammunition budgets',
    );
    assert.ok(
      level.solution.length * 5 <= level.parTime,
      'reference timing must fit the time star',
    );
  });

  test(`${level.id}: a continuous burst knocks targets down without unstable physics`, () => {
    const f = createPhysicsFixture(level);
    // Also exercise immediate shooting, before the old startup delay would have elapsed.
    for (let i = 0; i < 20; i++) {
      f.shoot(level.solution[0]);
      f.advance(0.12);
    }
    f.advance(3);
    assert.ok(f.remaining().length < objectiveBlocks(level).length);
    for (const { body } of f.blocks)
      assert.ok(
        [body.position.x, body.position.y, body.position.z, body.velocity.length()].every(
          Number.isFinite,
        ),
      );
  });

  test(`${level.id}: foreground muzzle positions remain playable`, () => {
    // Covers the foreground muzzle height/depth range across portrait phone ratios.
    for (const origin of [
      [0, 1, 12.4],
      [0, 2.2, 12.2],
      [0, 1.5, 17.8],
      [0, 2.4, 17.6],
      [0, 3.5, 20.4],
      [0, 4.4, 20.2],
    ] as const) {
      const f = createPhysicsFixture(level);
      f.advance(1);
      for (const target of level.solution) {
        f.shoot(target, origin);
        f.advance(5);
      }
      for (let i = 0; i < 4 && f.remaining().length; i++) {
        const { body } = f.remaining()[0];
        f.shoot([body.position.x, Math.max(0.16, body.position.y), body.position.z], origin);
        f.advance(5);
      }
      assert.equal(f.remaining().length, 0, `muzzle=${origin}`);
      assert.equal(f.protectedLost(), false, `gift lost: ${origin}`);
    }
  });

  test(`${level.id}: small aim and settling variations remain recoverable`, () => {
    for (const warmup of [0.8, 2, 4]) {
      for (const offset of [-0.04, 0, 0.04]) {
        const f = createPhysicsFixture(level);
        f.advance(warmup);
        let shots = 0;
        for (const target of level.solution) {
          f.shoot([target[0] + offset, target[1], target[2] + 0.3]);
          f.advance(5);
          shots++;
          if (!f.remaining().length) break;
        }
        // A real player can aim at the remaining block's new location. Never teleport it.
        while (f.remaining().length && shots < level.solution.length + 3) {
          const { body } = f.remaining()[0];
          f.shoot([body.position.x, Math.max(0.16, body.position.y), body.position.z]);
          f.advance(5);
          shots++;
        }
        assert.equal(f.remaining().length, 0, `warmup=${warmup}, offset=${offset}`);
      }
    }
  });
}
