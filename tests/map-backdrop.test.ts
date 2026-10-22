import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapBackdropLayout,
  MAP_PARALLAX,
} from '../games/knockdown/assets/scripts/core/MapBackdrop';
import { routeDistance } from '../games/knockdown/assets/scripts/core/RouteScroll';

test('scenery follows a drag at a slower speed and returns to the same location', () => {
  const at = (offset: number) => mapBackdropLayout(offset, 720, 1560, 0.5);
  assert.ok(MAP_PARALLAX > 0 && MAP_PARALLAX < 1);
  const start = at(120),
    moved = at(420);
  assert.ok(Math.abs(moved.centers[1] - start.centers[1] - 300 * MAP_PARALLAX) < 1e-8);
  assert.deepEqual(at(120), start);
});

test('all 99 levels and different portrait screens are covered without gaps or accumulating nodes', () => {
  for (const [w, h] of [
    [720, 1280],
    [720, 1560],
    [720, 1800],
  ]) {
    for (let offset = 0; offset <= routeDistance(98); offset += 53) {
      const tile = mapBackdropLayout(offset, w, h, 0.5);
      assert.equal(tile.centers.length, 3);
      assert.ok(tile.width >= w);
      assert.ok(tile.centers[0] - tile.height / 2 <= -h / 2);
      assert.ok(tile.centers[2] + tile.height / 2 >= h / 2);
      assert.ok(Math.abs(tile.centers[1] - tile.centers[0] - tile.height) < 1e-8);
    }
    const cycle = mapBackdropLayout(0, w, h, 0.5).height / MAP_PARALLAX;
    const before = mapBackdropLayout(cycle - 0.01, w, h, 0.5);
    const after = mapBackdropLayout(cycle + 0.01, w, h, 0.5);
    assert.ok(Math.abs(after.centers[1] - before.centers[0]) < 0.01);
  }
});
