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
