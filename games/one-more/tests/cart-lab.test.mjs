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
