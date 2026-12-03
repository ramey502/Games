import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { VEHICLES } from '../src/routes.mjs';
import {
  createLoadingGame,
  createOrderRecords,
  HEIGHT_LIMIT,
  orderReceipt,
  transportProgress,
} from '../src/transport-orders.mjs';
import { createGame } from '../src/physics.mjs';
import { freight } from '../src/loading-freight.mjs';

function untilSettled(game) {
  for (let step = 0; step < 2000 && !['ready', 'finished'].includes(game.phase); step++)
    game.step();
  assert.ok(['ready', 'finished'].includes(game.phase));
}
function drop(game, id, x, y, angle = 0) {
  assert.ok(game.drop(id, x, y, angle), `${id} is offered and its release is valid`);
  untilSettled(game);
}
function checkout(game) {
  assert.ok(game.checkout());
  untilSettled(game);
  assert.equal(game.phase, 'finished');
}

test('expanded supply is repeatable, staged by vehicle, and never pairs two specialist choices', () => {
  const choices = (game, n) =>
    Array.from({ length: n }, (_, i) => {
      game.placed = i;
      return game.offers.map(({ id }) => id);
    });
  const all = new Set();
  for (const { id } of VEHICLES)
    for (const seed of [0, 1, 13, 348902, 0xffffffff]) {
      const a = createLoadingGame(Matter, seed, { vehicle: id });
      const b = createLoadingGame(Matter, seed, { vehicle: id });
      const legacy = createGame(Matter, seed, { vehicle: id });
      const sequence = choices(a, 40);
      assert.deepEqual(choices(b, 40), sequence);
      assert.deepEqual(sequence.slice(0, 2), choices(legacy, 2));
      const appeared = new Set(sequence.flat());
      for (const item of appeared) all.add(item);
      if (id === 'trolley')
        assert.deepEqual([...appeared].sort(), ['basket', 'flat', 'long', 'pot', 'square']);
      if (id === 'flatbed' || id === 'tricycle')
        assert.ok(appeared.has('stool') && appeared.has('basket'));
      if (id === 'shortbed')
        assert.ok(appeared.has('fridge') && appeared.has('gramophone') && appeared.has('ballast'));
      for (const pair of sequence) {
        assert.equal(new Set(pair).size, 2);
        assert.ok(
          pair.some((name) => ['square', 'long', 'flat', 'small', 'tall', 'foam'].includes(name)),
        );
      }
      a.destroy();
      b.destroy();
      legacy.destroy();
    }
  assert.equal(all.size, 14);
});

test('long-deck specialty offers are phased and every long-run pair has an ordinary fallback', () => {
  const rare = new Set(['fridge', 'gramophone']);
  const fallback = new Set(['square', 'flat', 'long', 'small', 'foam', 'tall']);
  const specialist = new Set([...rare, 'heavy', 'toolbox', 'ballast']);
  for (const seed of [0, 1, 2, 5, 13, 42]) {
    const game = createLoadingGame(Matter, seed, { vehicle: 'shortbed' });
    let advanced = 0;
    for (let i = 0; i < 24; i++) {
      game.placed = i;
      const offers = game.offers.map(({ id }) => id);
      assert.ok(offers.some((id) => fallback.has(id)));
      if (i < 4) assert.ok(offers.every((id) => !specialist.has(id)));
      if (i >= 10 && offers.some((id) => specialist.has(id))) advanced++;
    }
    assert.ok(advanced >= 5);
    game.destroy();
  }
});

test('wide order needs two distinct, separated real deck contacts at checkout', () => {
  const plan = [
    ['square', 116, 340],
    ['square', 244, 340],
  ];
  const game = createLoadingGame(Matter, 13, { vehicle: 'flatbed' }, 'wide');
  for (const move of plan) drop(game, ...move);
  checkout(game);
  assert.equal(transportProgress(game, Matter).completed, true);
  assert.equal(game.score, 24);
  game.destroy();

  const tower = createLoadingGame(Matter, 13, { vehicle: 'flatbed' }, 'wide');
  drop(tower, 'square', 180, 330);
  drop(tower, 'square', 180, 280);
  assert.equal(transportProgress(tower, Matter).count, 1);
  checkout(tower);
  assert.equal(transportProgress(tower, Matter).completed, false);
  assert.equal(tower.score, 24, 'receipt freight is the same regardless of the badge');
  tower.destroy();
});

test('mixed, high-value and height contracts complete using live retained cargo', () => {
  for (const [order, vehicle, total, moves] of [
    [
      'mixed',
      'tricycle',
      64,
      [
        ['flat', 138, 340],
        ['stool', 235, 340],
        ['basket', 235, 268],
      ],
    ],
    [
      'valuable',
      'shortbed',
      104,
      [
        ['flat', 108, 340],
        ['gramophone', 232, 310],
      ],
    ],
    [
      'valuable',
      'trolley',
      62,
      [
        ['flat', 180, 345],
        ['fridge', 180, 280],
      ],
    ],
    [
      'low',
      'trolley',
      48,
      [
        ['flat', 180, 365],
        ['flat', 180, 335],
        ['flat', 180, 300],
      ],
    ],
  ]) {
    const game = createLoadingGame(Matter, 13, { vehicle }, order);
    for (const move of moves) drop(game, ...move);
    checkout(game);
    assert.equal(transportProgress(game, Matter).completed, true, order);
    assert.equal(game.score, total);
    game.destroy();
  }
  const high = createLoadingGame(Matter, 13, { vehicle: 'trolley' }, 'low');
  drop(high, 'square', 180, 340);
  drop(high, 'flat', 180, 300);
  drop(high, 'flat', 180, 270);
  assert.ok(high.top < HEIGHT_LIMIT);
  assert.equal(transportProgress(high, Matter).completed, false);
  high.destroy();

  const mixed = createLoadingGame(Matter, 13, { vehicle: 'tricycle' }, 'mixed');
  drop(mixed, 'flat', 120, 345);
  drop(mixed, 'stool', 230, 340);
  mixed.pairs[2] = [freight('stool'), freight('flat')];
  drop(mixed, 'stool', 230, 265);
  assert.equal(transportProgress(mixed, Matter).count, 1);
  mixed.destroy();
});

test('order badges preserve counts separately and report a failed save', () => {
  let saved;
  const storage = {
    read: () => saved,
    write: (value) => {
      saved = value;
    },
  };
  const records = createOrderRecords(storage);
  const order = { id: 'wide', title: '横向铺装' };
  assert.equal(orderReceipt({ order, completed: false }, records).completed, false);
  assert.equal(saved, undefined);
  assert.equal(orderReceipt({ order, completed: true }, records).completed, true);
  assert.equal(createOrderRecords(storage).get('wide'), 1);
  const unavailable = createOrderRecords({
    ...storage,
    write() {
      throw new Error('unavailable');
    },
  });
  assert.match(orderReceipt({ order, completed: true }, unavailable).text, /徽章暂未保存/);
  assert.equal(unavailable.get('wide'), 2);
  assert.equal(createOrderRecords(storage).get('wide'), 1);
});

test('classic free supply v2 preserves the opening and pins order continuations to v1', () => {
  const sequence = game => {
    const pairs = Array.from({ length: 18 }, (_, i) => {
      game.placed = i;
      return game.offers.map(item => item.id);
    });
    game.destroy();
    return pairs;
  };
  for (const seed of [0, 13, 27, 43, 81]) {
    const options = { vehicle: 'trolley' };
    const legacy = sequence(createLoadingGame(Matter, seed, { ...options, supplyVersion: 1 }));
    const current = sequence(createLoadingGame(Matter, seed, options));
    assert.deepEqual(current.slice(0, 4), legacy.slice(0, 4));
    const mix = pairs => pairs.slice(4, 10).filter(pair => pair.some(id => ['basket', 'pot'].includes(id)));
    assert.equal(mix(legacy).length, 1);
    assert.equal(mix(current).length, 3);
    const order = createLoadingGame(Matter, seed, options, 'mixed');
    assert.equal(order.supplyVersion, 1);
    const frozen = createGame(Matter, seed, {
      ...options, expandedFreight: true, supplyVersion: 1,
      orderOffers: [['square','flat'],['stool','small'],['basket','flat'],['pot','small']].map(pair => pair.map(freight)),
    });
    assert.deepEqual(sequence(order), sequence(frozen));
  }
});
