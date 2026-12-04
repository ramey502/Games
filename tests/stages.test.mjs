import { freightRole } from '../src/shapes.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createGame, SHAPES } from '../src/physics.mjs';
import { VEHICLES } from '../src/routes.mjs';
import { freshSeed } from '../src/challenge.mjs';
const ids = (items) => items.map((shape) => shape.id);
const basic = ['flat', 'long', 'square'],
  size = ['foam', 'small', 'tall'],
  weight = ['ballast', 'heavy', 'toolbox'];
const reserved = ['stool', 'pot', 'basket', 'fridge', 'gramophone'];
const byId = (id) => SHAPES.find((shape) => shape.id === id);

test('each earned vehicle adds usable loading space; the first upgrade can fit two flat parcels inside its rails', () => {
  const usable = VEHICLES.map((v) => v.deckWidth - 2 * (v.railWidth || 0));
  for (let i = 1; i < usable.length; i++) assert.ok(usable[i] > usable[i - 1]);
  const g = createGame(Matter, 42, { vehicle: 'tricycle' });
  for (const x of [125, 235]) {
    g.pairs[g.placed] = [byId('flat'), byId('square')];
    assert.equal(g.drop('flat', x, 300), true);
    for (let i = 0; i < 600; i++) g.step();
  }
  assert.equal(g.lost, 0);
  assert.equal(g.score, 32);
  assert.equal(g.cargo.length, 2);
  assert.ok(Math.abs(g.cargo[0].body.position.y - g.cargo[1].body.position.y) < 2);
  g.destroy();
});

test('vehicle difficulty fixes the permitted freight pool and preserves generous openings', () => {
  for (const vehicle of VEHICLES)
    for (const seed of [0, 1, 2, 42, 999, 4294967295]) {
      const g = createGame(Matter, seed, { vehicle: vehicle.id });
      const permitted =
        vehicle.tier === 1
          ? basic
          : vehicle.tier === 2
            ? [...basic, ...size]
            : [...basic, ...size, ...weight];
      assert.deepEqual(ids(g.pool).sort(), [...permitted].sort());
      assert.equal(g.tier, vehicle.tier);
      for (let round = 0; round < 2; round++) {
        g.placed = round;
        assert.ok(
          ids(g.offers).every((id) =>
            (vehicle.tier === 3 ? [...basic, ...size] : basic).includes(id),
          ),
        );
      }
      g.destroy();
    }
  assert.equal(VEHICLES.find((v) => v.id === 'trolley').tier, 1);
  assert.equal(VEHICLES.find((v) => v.id === 'flatbed').tier, 1);
  assert.equal(VEHICLES.find((v) => v.id === 'tricycle').unlockAt, 300);
  assert.equal(VEHICLES.find((v) => v.id === 'shortbed').unlockAt, 1200);
  assert.ok(
    reserved.every((id) => byId(id)),
    'authored advanced cargo is retained for later stages',
  );
});

test('one easier alternative survives every offer and stage-special freight occupies 30% of later candidate slots', () => {
  for (const vehicle of VEHICLES)
    for (const seed of [0, 1, 2, 3, 4, 42, 1000]) {
      const g = createGame(Matter, seed, { vehicle: vehicle.id }),
        seen = new Set();
      let specialCount = 0;
      const special = vehicle.tier === 2 ? size : vehicle.tier === 3 ? weight : [];
      const easier = vehicle.tier === 3 ? [...basic, ...size] : basic;
      for (let round = 2; round < 102; round++) {
        g.placed = round;
        const pair = ids(g.offers);
        assert.equal(pair.length, 2);
        assert.notEqual(pair[0], pair[1]);
        if (round % 4 !== 1)
          assert.notEqual(
            freightRole(g.offers[0]),
            freightRole(g.offers[1]),
            `physical roles should differ: ${pair}`,
          );
        assert.ok(
          pair.some((id) => easier.includes(id)),
          JSON.stringify({ vehicle: vehicle.id, round, pair }),
        );
        assert.ok(!pair.some((id) => reserved.includes(id)));
        specialCount += pair.filter((id) => special.includes(id)).length;
        pair.forEach((id) => seen.add(id));
      }
      assert.equal(specialCount, vehicle.tier === 1 ? 0 : 60);
      assert.deepEqual([...seen].sort(), ids(g.pool).sort());
      g.destroy();
    }
});

test('same seed and vehicle reproduce 100 rounds despite repeated preview reads, independent of accumulated income', () => {
  for (const vehicle of VEHICLES)
    for (const seed of [0, 1, 2, 42, 4294967295]) {
      const a = createGame(Matter, seed, { vehicle: vehicle.id, total: 0 }),
        b = createGame(Matter, seed, { vehicle: vehicle.id, total: 999999 });
      for (let round = 0; round < 100; round++) {
        a.placed = b.placed = round;
        a.nextOffers;
        a.nextOffers;
        assert.deepEqual(ids(a.offers), ids(b.offers));
      }
      a.destroy();
      b.destroy();
      const c = createGame(Matter, seed, { vehicle: vehicle.id }),
        d = createGame(Matter, freshSeed(seed), { vehicle: vehicle.id });
      assert.notDeepEqual(ids(c.offers), ids(d.offers));
      assert.deepEqual(ids(c.pool), ids(d.pool));
      c.destroy();
      d.destroy();
    }
});

test('unlocked long bed catches cargo beyond the starter support without altering physical rules', () => {
  const outcomes = [];
  for (const vehicle of ['trolley', 'shortbed']) {
    const g = createGame(Matter, 42, { vehicle });
    assert.equal(g.engine.gravity.scale, 0.0015);
    assert.equal(g.engine.positionIterations, 10);
    assert.equal(g.engine.velocityIterations, 8);
    assert.equal(g.deck.friction, 1); // Matter normalizes static-body friction.
    assert.equal(g.supports.length, 1);
    g.pairs[0] = [byId('small'), byId('flat')];
    assert.equal(g.drop('small', 306, 300), true);
    assert.equal(g.parcels[0].body.mass, byId('small').mass);
    for (let i = 0; i < 900; i++) g.step();
    outcomes.push({
      vehicle,
      lost: g.lost,
      score: g.score,
      width: g.deck.bounds.max.x - g.deck.bounds.min.x,
    });
    g.destroy();
  }
  assert.deepEqual(outcomes, [
    { vehicle: 'trolley', lost: 1, score: 0, width: 156 },
    { vehicle: 'shortbed', lost: 0, score: 12, width: 280 },
  ]);
});
