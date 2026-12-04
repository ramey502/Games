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
            [
              g.route.progress,
              g.route.crossed,
              g.route.parked,
              g.route.outcome,
              g.route.countingLoss,
            ],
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

test('depot progress follows the chassis both ways and an early stop or overrun cannot count as arrival', async () => {
  const { createDeliveryRoute } = await import('../tools/dynamic-cart.mjs');
  const r = createDeliveryRoute('standard', 180);
  const { xFinish, xEnd } = r.layout;
  const g = {
    chassis: { position: { x: 180, y: 414 }, velocity: { x: 0 }, angle: 0, angularVelocity: 0 },
    holdingBrake: false,
    grounded: [true, true],
    wheels: [
      { speed: 0, angularVelocity: 0 },
      { speed: 0, angularVelocity: 0 },
    ],
  };
  function sample(x, frames = 1) {
    g.chassis.position.x = x;
    r.observeX(x);
    for (let i = 0; i < frames; i++) r.observeStop(g);
  }
  sample(xFinish - 0.001);
  assert.ok(r.progress < 1);
  sample(xFinish + 1);
  assert.equal(r.progress, 1);
  assert.equal(r.crossed, true);
  assert.equal(r.parked, false);
  sample(180 + r.layout.distance / 2);
  assert.equal(r.progress, 0.5);
  g.holdingBrake = true;
  sample(xFinish - 4, 25);
  assert.equal(r.outcome, 'short');
  sample(xFinish + 2, 25);
  assert.equal(r.outcome, 'arrived');
  sample(xEnd + 1, 25);
  sample(xFinish + 3, 25);
  assert.equal(r.outcome, 'overrun');
  r.interrupted = 'loss';
  sample(xFinish + 3, 25);
  assert.equal(r.outcome, 'interrupted');
  assert.equal(r.layout.xFinish, xFinish);
});

test('crossing, parking and billing occur in order on a normal four-piece trip', async () => {
  const { choose } = await import('../tools/cart-lab-replay.mjs');
  const g = createCartLab(Matter, { mode: 'C', profile: 'gentle' });
  try {
    for (let i = 0; i < 4; i++) {
      const m = choose(g, 'tower');
      g.drop(m.shape.id, m.x, g.placement(m.shape, m.x, 500, m.angle).y, m.angle);
      settle(g);
    }
    const bodies = Matter.Composite.allBodies(g.engine.world).length;
    g.checkout();
    let crossing, parking;
    for (let i = 0; i < 4000 && g.phase !== 'finished'; i++) {
      g.step();
      if (g.route.crossed) crossing ??= i;
      if (g.route.outcome === 'arrived') parking ??= i;
      if (g.phase === 'finished') {
        assert.ok(crossing < parking && parking < i);
      }
    }
    assert.equal(g.phase, 'finished');
    assert.equal(g.route.outcome, 'arrived');
    assert.equal(g.score, 76);
    assert.equal(Matter.Composite.allBodies(g.engine.world).length, bodies);
  } finally {
    g.destroy();
  }
});

test('a loss-triggered stop remains interrupted after coasting past the fixed line', async () => {
  const { trial } = await import('../tools/transport-study.mjs');
  let crossedAt, interruptedAt;
  const r = trial(
    { vehicle: 'flatbed', seed: 43, profile: 'standard', style: 'rotate', limit: 10 },
    null,
    (g) => {
      if (g.route.crossed) crossedAt ??= g.elapsed;
      if (g.route.interrupted) interruptedAt ??= g.elapsed;
    },
  );
  assert.ok(interruptedAt < crossedAt);
  assert.ok(r.finished && r.delivery.crossed);
  assert.equal(r.delivery.interruption, 'loss');
  assert.equal(r.delivery.outcome, 'interrupted');
  assert.ok(r.score > 0);
  assert.equal(r.score + r.deduct, r.before);
});

test('transport preview persists separate last amounts and only an arrived same-group best', async () => {
  const { createFareBook } = await import('../tools/cart-lab-view.mjs');
  const saved = new Map();
  const storage = { read: (key) => saved.get(key), write: (key, value) => saved.set(key, value) };
  const game = (outcome, score, routeVersion = 'finish1') => ({
    mode: 'C',
    runState: 'settled',
    departed: true,
    rule: 'play014.1',
    seed: 0,
    vehicle: { id: 'trolley' },
    model: 'B1',
    profile: 'gentle',
    supplyVersion: 2,
    route: { outcome, layout: { version: routeVersion } },
    score,
    cargo: [{ secured: true }],
    lost: 0,
  });
  const session = createFareBook(storage);
  assert.equal(session.close(game('interrupted', 106)).previous, null);
  assert.deepEqual(JSON.parse([...saved.values()][0]), { last: 106 });
  assert.deepEqual(session.close(game('arrived', 76)), { amount: 76, previous: null, best: 76 });
  assert.deepEqual(session.close(game('short', 54)), { amount: 54, previous: 106 });
  assert.deepEqual(session.close(game('arrived', 16)), { amount: 16, previous: 76, best: 76 });
  assert.deepEqual(createFareBook(storage).close(game('arrived', 20)), {
    amount: 20,
    previous: 16,
    best: 76,
  });
  assert.deepEqual(createFareBook(storage).close(game('overrun', 0)), { amount: 0, previous: 54 });
  assert.equal(saved.size, 2);
  assert.ok([...saved.keys()][0].startsWith('one-more-transport-preview-v1/'));
  const bestKey = [...saved.keys()].find((key) => !key.endsWith('/retained'));
  saved.set(bestKey, JSON.stringify({ amount: 99, delivered: 5, lost: 0 }));
  assert.deepEqual(createFareBook(storage).close(game('arrived', 0)), { amount: 0, previous: null, best: 99 });
  assert.equal(session.close(game('arrived', 40, 'another')).previous, null);
  assert.equal(session.close({ ...game('arrived', 80), runState: 'abandoned' }), null);
  const offline = createFareBook({
    read: () => '{',
    write() {
      throw Error('unavailable');
    },
  });
  assert.equal(offline.close(game('arrived', 76)).best, 76);
  assert.equal(offline.close(game('arrived', 12)).best, 76);
});
