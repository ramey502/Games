import { test } from 'node:test';
import assert from 'node:assert/strict';
import CANNON from '@cocos/cannon';
import {
  blockCollision,
  blockMesh,
  TOY_PALETTE,
} from '../games/knockdown/assets/scripts/core/BlockGeometry';
import { LEVELS } from '../games/knockdown/assets/scripts/core/levels';
import { createPhysicsFixture } from '../tools/physics-world';

test('shape rollout retains 99 levels and introduces all silhouettes without recoloring objectives', () => {
  assert.equal(LEVELS.length, 99);
  assert.deepEqual(
    new Set(LEVELS.flatMap((l) => l.blocks.map((b) => b.shape || 'box'))),
    new Set(['box', 'cylinder', 'roof', 'arch']),
  );
  assert.ok(LEVELS[0].blocks.some((b) => b.shape === 'cylinder'));
  assert.ok(LEVELS[6].blocks.some((b) => b.shape === 'arch'));
  for (const l of LEVELS) for (const b of l.blocks) if (b.protected) assert.equal(b.shape, 'box');
  assert.equal(Object.keys(TOY_PALETTE).length, 5);
});
test('sculpted meshes have finite attributes, outward unit normals and valid triangles', () => {
  for (const shape of ['arch', 'roof'] as const) {
    const m = blockMesh(shape, [2, 1.5, 0.8]);
    assert.ok([...m.positions, ...m.normals, ...m.uvs].every(Number.isFinite));
    assert.equal(m.positions.length, m.normals.length);
    assert.ok(m.indices.every((i) => Number.isInteger(i) && i >= 0 && i < m.positions.length / 3));
    for (let i = 0; i < m.normals.length; i += 3)
      assert.ok(Math.abs(Math.hypot(...m.normals.slice(i, i + 3)) - 1) < 1e-8);
    assert.ok(Math.max(...m.positions.filter((_, i) => i % 3 === 1)) <= 0.75 + 1e-8);
  }
});
test('roof tetrahedra fill a triangular prism with positive winding, not its bounding box', () => {
  let volume = 0;
  for (const part of blockCollision('roof', [2, 1, 0.8])) {
    assert.equal(part.type, 'tetra');
    if (part.type !== 'tetra') continue;
    const [a, b, c, d] = part.vertices.map((p) => new CANNON.Vec3(...p));
    const signed = b.vsub(a).cross(c.vsub(a)).dot(d.vsub(a)) / 6;
    assert.ok(signed > 0);
    volume += signed;
  }
  assert.ok(Math.abs(volume - 0.8) < 1e-8);
});
test('arch opening is genuinely passable while both feet block rays', () => {
  const spec = {
    id: 'arch',
    shape: 'arch' as const,
    position: [0, 0.8, 0] as const,
    size: [2.5, 1.6, 0.85] as const,
    kind: 'mint' as const,
    mass: 2,
  };
  const f = createPhysicsFixture({ ...LEVELS[0], blocks: [spec] });
  const hit = (x: number, y: number) => {
    const result = new CANNON.RaycastResult();
    f.world.raycastClosest(
      new CANNON.Vec3(x, y, 3),
      new CANNON.Vec3(x, y, -3),
      { collisionFilterMask: 1 },
      result,
    );
    return result.hasHit;
  };
  assert.equal(hit(0, 0.4), false);
  assert.equal(hit(-1, 0.25), true);
  assert.equal(hit(1, 0.25), true);
  assert.equal(hit(0, 1.5), true);
});
