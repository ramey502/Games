import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createGame, DECK_Y, SHAPES } from '../src/physics.mjs';
import { createParcelBody, parcelPose, partsOf } from '../src/shapes.mjs';
import { recordKey, readVehicleRecord } from '../src/routes.mjs';

const find = (id) => SHAPES.find((s) => s.id === id);
function drop(g, id, x = 180, angle = 0) {
  g.pairs[g.placed] = [find(id), find('flat')];
  assert.ok(g.drop(id, x, g.top - 80, angle));
  for (let i = 0; i < 1500 && !['ready', 'finished'].includes(g.phase); i++) g.step();
  assert.ok(['ready', 'finished'].includes(g.phase));
  return g.parcels.at(-1);
}
test('a real stool can straddle a parcel or hold it between upturned legs', () => {
  const g = createGame(Matter, 0, { scene: 'market' });
  const small = drop(g, 'small'),
    stool = drop(g, 'stool');
  assert.equal(g.lost, 0);
  assert.equal(g.score, 40);
  assert.ok(
    Math.abs(stool.body.bounds.max.y - DECK_Y) < 1,
    'feet reach the deck around the parcel',
  );
  assert.ok(
    partsOf(stool.body).every((part) => Matter.Query.collides(part, [small.body]).length === 0),
  );
  g.destroy();
  const h = createGame(Matter, 0, { scene: 'market' });
  const inverted = drop(h, 'stool', 180, Math.PI),
    inside = drop(h, 'small');
  assert.equal(h.lost, 0);
  assert.equal(h.score, 40);
  assert.ok(
    inside.body.bounds.min.y > inverted.body.bounds.min.y,
    'parcel sits inside the visible legs',
  );
  assert.ok(inside.body.bounds.max.y < DECK_Y - 10, 'the seat physically supports the parcel');
  h.destroy();
});
test('irregular freight geometry and artwork share the same outline centre through four rotations', () => {
  for (const id of ['stool', 'pot', 'basket', 'fridge', 'gramophone'])
    for (let turn = 0; turn < 4; turn++) {
      const shape = find(id),
        angle = (turn * Math.PI) / 2,
        body = createParcelBody(Matter, shape, 180, 250, angle);
      const pose = parcelPose({ body });
      assert.ok(Math.abs(pose.x - 180) < 1e-8 && Math.abs(pose.y - 250) < 1e-8, id);
      assert.equal(body.mass, shape.mass);
      assert.ok(Number.isFinite(body.inertia));
      assert.equal(partsOf(body).length, shape.geometry?.length || 1);
    }
});
test('wide cart supports a placement that tips off the classic deck', () => {
  const outcomes = [];
  for (const vehicle of ['trolley', 'flatbed']) {
    const g = createGame(Matter, 0, { vehicle });
    assert.equal(g.deck.bounds.max.x - g.deck.bounds.min.x, vehicle === 'trolley' ? 156 : 212);
    drop(g, 'small', 276);
    for (let i = 0; i < 240; i++) g.step();
    outcomes.push({ lost: g.lost, score: g.score });
    g.destroy();
  }
  assert.deepEqual(outcomes, [
    { lost: 1, score: 0 },
    { lost: 0, score: 12 },
  ]);
});
test('retired scene preferences use warehouse and historical records remain separate by vehicle', () => {
  const g = createGame(Matter, 3, { scene: 'market' });
  assert.equal(g.scene.id, 'warehouse');
  assert.deepEqual(
    g.offers.map((s) => s.id),
    ['flat', 'square'],
  );
  g.destroy();
  const keys = new Set(
    ['trolley', 'flatbed', 'tricycle', 'shortbed'].map((vehicle) => recordKey({ vehicle })),
  );
  assert.equal(keys.size, 4);
  assert.equal(recordKey({ vehicle: 'trolley' }), 'one-more-best');
  const storage = {
    'one-more-best': 110,
    'one-more-best-market-trolley': 218,
    'one-more-best-warehouse-flatbed': 180,
    'one-more-best-market-flatbed': 160,
    'one-more-best-market-tricycle': 90,
  };
  assert.equal(
    readVehicleRecord((key) => storage[key], { vehicle: 'trolley' }),
    218,
  );
  assert.equal(
    readVehicleRecord((key) => storage[key], { vehicle: 'flatbed' }),
    180,
  );
  assert.equal(
    readVehicleRecord((key) => storage[key], { vehicle: 'tricycle' }),
    90,
  );
  assert.equal(
    readVehicleRecord((key) => (key === 'one-more-best' ? Infinity : 42), { vehicle: 'trolley' }),
    42,
  );
  assert.equal(
    readVehicleRecord(() => {
      throw Error('unavailable');
    }, {}),
    0,
  );
});

test('tricycle rails physically catch a sliding parcel; removing only the rails lets the same parcel fall', () => {
  const outcomes = [];
  for (const rails of [false, true]) {
    const g = createGame(Matter, 42, { vehicle: 'tricycle' });
    if (!rails)
      for (const rail of g.supports.slice(1)) Matter.Composite.remove(g.engine.world, rail);
    drop(g, 'small', 180 + g.vehicle.deckWidth / 2 - 39);
    for (let i = 0; i < 150; i++) g.step();
    const b = g.cargo[0].body;
    Matter.Sleeping.set(b, false);
    Matter.Body.setVelocity(b, { x: 6, y: 0 });
    for (let i = 0; i < 300; i++) g.step();
    outcomes.push({ lost: g.lost, score: g.score });
    g.destroy();
  }
  assert.deepEqual(outcomes, [
    { lost: 1, score: 0 },
    { lost: 0, score: 12 },
  ]);
  const g = createGame(Matter, 42, { vehicle: 'tricycle' }),
    shape = find('small');
  const floor = g.placement(shape, 180, 800, 0),
    rail = g.placement(shape, 180 + (g.vehicle.deckWidth - g.vehicle.railWidth) / 2, 800, 0);
  assert.ok(rail.y < floor.y - 12, 'drop preview includes the visible guard');
  g.destroy();
});
