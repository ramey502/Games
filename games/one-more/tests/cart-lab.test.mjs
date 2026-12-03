import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createCartLab } from '../tools/dynamic-cart.mjs';
import { settle } from '../tools/cart-lab-replay.mjs';
import { freight } from '../src/loading-freight.mjs';

function addSquare(game, x) {
  game.pairs[game.placed] = [freight('square'), freight('small')];
  assert.equal(game.drop('square', x, 350), true);
  settle(game);
}

test('experimental supply keeps the opening four rounds and pairs independently of mode and score', () => {
  const games = [2, 3, 3].map((version, index) =>
    createCartLab(Matter, { mode: ['A', 'B', 'C'][index], seed: 13, version }),
  );
  let different = false;
  for (let round = 0; round < 18; round++) {
    for (const g of games) g.placed = round;
    const [baseline, b, c] = games.map((g) => g.offers.map((s) => s.id));
    assert.deepEqual(b, c);
    if (round < 4) assert.deepEqual(b, baseline);
    else if (String(b) !== String(baseline)) different = true;
    const next = games[1].nextOffers;
    games[1].placed++;
    assert.deepEqual(next, games[1].offers);
  }
  assert.ok(different);
  for (const g of games) g.destroy();
});

test('a real one-sided load compresses its support and counterloading reduces the resting angle', () => {
  const g = createCartLab(Matter, { mode: 'B' });
  addSquare(g, 245);
  const rightAngle = g.chassis.angle;
  assert.ok(rightAngle > 0.005);
  assert.deepEqual(g.grounded, [true, true]);
  addSquare(g, 115);
  assert.ok(Math.abs(g.chassis.angle) < rightAngle / 2);
  assert.equal(g.score, 24);
  g.destroy();
});

test('third loading loss closes transport mode without starting the drive', () => {
  const g = createCartLab(Matter, { mode: 'C' });
  for (let i = 0; i < 3; i++) addSquare(g, 35);
  assert.equal(g.lost, 3);
  assert.equal(g.phase, 'finished');
  assert.equal(g.departed, false);
  assert.equal(g.checkout(), false);
  g.destroy();
});

test('transport freezes loading, drives the chassis and charges only for retained cargo', () => {
  const g = createCartLab(Matter, { mode: 'C' });
  addSquare(g, 180);
  assert.ok(g.checkout());
  assert.equal(g.drop(g.offers[0].id, 180, 300), false);
  assert.equal(g.checkout(), false);
  settle(g);
  assert.equal(g.phase, 'finished');
  assert.ok(g.travel > 300);
  assert.equal(g.departureScore, 12);
  assert.equal(g.score + g.tripDeduction, 12);
  assert.equal(
    g.score,
    g.cargo.reduce((sum, p) => sum + p.shape.value, 0),
  );
  g.destroy();
});

test('transport profiles declare repeatable speeds and keep the original pressure case', async () => {
  const { tripSpeed, TRIPS } = await import('../tools/dynamic-cart.mjs');
  const { trial } = await import('../tools/transport-study.mjs');
  for (const profile of ['gentle', 'standard']) {
    const p = TRIPS[profile];
    assert.equal(tripSpeed(0, profile), 0);
    assert.equal(tripSpeed(p.start + 0.2, profile), p.speed);
    assert.equal(tripSpeed(p.start + p.cruise + p.brake + 0.01, profile), 0);
    assert.ok(tripSpeed(0.01, profile) < 0.1);
  }
  const replay = (profile) =>
    trial({ vehicle: 'flatbed', seed: 2371, version: 2, style: 'tower', limit: 18, profile });
  const old = replay('original'),
    gentle = replay('gentle');
  assert.equal(old.before, 374);
  assert.equal(old.score, 44);
  assert.ok(old.ride < 2.5);
  assert.equal(old.loadSignature, gentle.loadSignature);
  assert.equal(gentle.score + gentle.deduct, gentle.before);
});

test('an airborne parcel keeps the arrived truck counting and cannot be billed twice', () => {
  const g = createCartLab(Matter, { mode: 'C', profile: 'gentle' });
  addSquare(g, 180);
  assert.ok(g.checkout());
  while (g.phase === 'transport') g.step();
  const p = g.cargo[0],
    x = g.chassis.position.x + 190;
  Matter.Body.setPosition(p.body, { x, y: -850 });
  for (let i = 0; i < 36; i++) g.step();
  assert.equal(g.phase, 'closing');
  assert.equal(g.cargoMoving, true);
  assert.equal(g.checkout(), false);
  settle(g);
  assert.equal(g.score, 0);
  assert.equal(g.tripDeduction, 12);
  g.step();
  assert.equal(g.tripDeduction, 12);
  g.destroy();
});

test('abandoning each experiment disposes of the world without producing a receipt', async () => {
  const { createFareBook } = await import('../tools/cart-lab-view.mjs');
  for (const mode of ['A', 'B', 'C']) {
    const g = createCartLab(Matter, { mode, profile: 'gentle' });
    addSquare(g, 180);
    if (mode === 'C') assert.ok(g.checkout());
    assert.equal(g.abandon(), true);
    const elapsed = g.elapsed;
    g.step();
    assert.equal(g.elapsed, elapsed);
    assert.equal(g.runState, 'abandoned');
    assert.equal(g.abandon(), false);
    assert.equal(createFareBook().close(g), null);
    g.destroy();
  }
});

test('same-group history counts completed trips once and partitions the comparison', async () => {
  const { createFareBook } = await import('../tools/cart-lab-view.mjs');
  const book = createFareBook();
  const opts = { mode: 'C', profile: 'gentle', seed: 13 };
  const complete = (extra = {}) => {
    const g = createCartLab(Matter, { ...opts, ...extra });
    addSquare(g, 180);
    g.checkout();
    settle(g);
    const receipt = book.close(g);
    assert.equal(book.close(g), receipt);
    g.destroy();
    return receipt;
  };
  assert.deepEqual(complete(), { amount: 12, previous: null });
  for (const other of [
    { profile: 'standard' },
    { seed: 27 },
    { vehicle: 'flatbed' },
    { version: 3 },
    { rules: 'trn013.1' },
  ])
    assert.equal(complete(other).previous, null);
  assert.deepEqual(complete(), { amount: 12, previous: 12 });
  const g = createCartLab(Matter, opts);
  for (let i = 0; i < 3; i++) addSquare(g, 35);
  assert.equal(book.close(g), null);
  g.destroy();
});

test('grouping fixed steps for fast observation preserves events, poses and every ledger movement', async () => {
  const { choose } = await import('../tools/cart-lab-replay.mjs');
  function replay(batch) {
    const g = createCartLab(Matter, {
      mode: 'C',
      profile: 'standard',
      seed: 13,
      version: 3,
      vehicle: 'tricycle',
    });
    const trajectory = [];
    try {
      for (let i = 0; i < 12; i++) {
        const m = choose(g, 'rotate');
        assert.ok(g.drop(m.shape.id, m.x, g.placement(m.shape, m.x, 500, m.angle).y, m.angle));
        settle(g);
      }
      assert.ok(g.checkout());
      for (let i = 0; i < 3600 && g.phase !== 'finished'; i++) {
        const group = g.phase === 'closing' && g.arrivalTime >= 1.5 ? batch : 1;
        for (let j = 0; j < group && g.phase !== 'finished'; j++) {
          g.step();
          const bodies = [g.chassis, ...g.wheels, ...g.cargo.map((p) => p.body)];
          trajectory.push([
            g.runState,
            g.score,
            g.tripDeduction,
            g.drainEvents().map((e) => e.type),
            bodies.map((b) => [b.position.x, b.position.y, b.angle]),
          ]);
        }
      }
      assert.equal(g.runState, 'settled');
      assert.ok(g.arrivalTime > 1.6);
      return trajectory;
    } finally {
      g.destroy();
    }
  }
  assert.deepEqual(replay(1), replay(3));
});
