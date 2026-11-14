import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createGame, DECK_Y, SHAPES, LIMIT } from '../src/physics.mjs';
import { ORDERS } from '../src/orders.mjs';
const sandbox = {
  ...ORDERS[0],
  ceiling: -10000,
  left: -100,
  right: 460,
  fixtures: [],
  targets: [],
  decks: [{ x: 180, width: 156 }],
  initial: ['flat', 'square'],
  arrivals: SHAPES.map((s) => s.id),
};
const sandboxGame = (Matter, seed) => createGame(Matter, seed, sandbox);

const settle = (game) => {
  for (let i = 0; i < 1200 && !['ready', 'finished'].includes(game.phase); i++) game.step();
  assert.ok(['ready', 'finished'].includes(game.phase), 'cargo should settle in under 20 seconds');
};
test('five shapes land, rotate, and score only after they settle', () => {
  for (const shape of SHAPES)
    for (const angle of [0, Math.PI / 2]) {
      const game = sandboxGame(Matter, 42);
      game.hand = [shape, SHAPES[0]];
      assert.equal(game.drop(shape.id, 180, 260, angle), true);
      assert.equal(game.score, 0);
      assert.equal(game.checkout(), false, 'cannot cash out a box while it is falling');
      settle(game);
      assert.equal(game.lost, 0);
      assert.equal(game.score, shape.value);
      assert.ok(Math.abs(game.parcels[0].body.bounds.max.y - DECK_Y) < 1);
      assert.equal(game.checkout(), true);
      settle(game);
      assert.equal(game.phase, 'finished');
      game.destroy();
    }
});
test('previously secured cargo loses its value when knocked off, exactly once', () => {
  const game = sandboxGame(Matter, 8);
  game.drop('square', 180, 280);
  settle(game);
  const parcel = game.parcels[0];
  assert.equal(game.score, 12);
  Matter.Sleeping.set(parcel.body, false);
  Matter.Body.setPosition(parcel.body, { x: 340, y: 400 });
  for (let i = 0; i < 180; i++) game.step();
  assert.equal(game.lost, 1);
  assert.equal(game.score, 0);
  for (let i = 0; i < 180; i++) game.step();
  assert.equal(game.lost, 1);
  game.destroy();
});
test('three off-cart drops end the run and reset creates a clean world', () => {
  const game = sandboxGame(Matter, 8);
  for (let i = 0; i < 3; i++) {
    game.hand = [SHAPES[0], SHAPES[1]];
    assert.equal(game.drop('square', 35, 300), true);
    settle(game);
  }
  assert.equal(game.phase, 'finished');
  assert.equal(game.finishReason, 'loss');
  assert.equal(game.lost, 3);
  assert.equal(game.score, 0);
  assert.equal(game.drop('square', 180, 300), false);
  game.destroy();
  const fresh = sandboxGame(Matter, 9);
  assert.equal(fresh.lost, 0);
  assert.equal(fresh.parcels.length, 0);
  fresh.destroy();
});
test('a deliberately lopsided stack tips under real gravity', () => {
  const game = sandboxGame(Matter, 8);
  game.hand = [SHAPES[3], SHAPES[0]];
  game.drop('tall', 180, 260);
  settle(game);
  game.hand = [SHAPES[4], SHAPES[0]];
  game.drop('heavy', 219, 220);
  settle(game);
  assert.ok(game.lost > 0, 'an overhanging heavy parcel must not stick to the stack');
  game.destroy();
});
test('placement cannot insert a parcel through existing cargo', () => {
  const game = sandboxGame(Matter, 1);
  game.drop('flat', 180, 260);
  settle(game);
  const shape = game.offers[0];
  game.drop(shape.id, 180, 600, Math.PI / 2);
  assert.ok(game.parcels[1].body.bounds.max.y < game.parcels[0].body.bounds.min.y);
  assert.equal(game.drop(shape.id, 180, 260), false, 'one drop per choice');
  game.destroy();
});
test('twelve completed deliveries automatically check out without freezing airborne cargo', () => {
  const game = sandboxGame(Matter, 10);
  for (let i = 0; i < LIMIT; i++) {
    game.hand = [SHAPES[1], SHAPES[0]];
    assert.equal(game.drop('flat', 180, game.top - 70), true);
    settle(game);
  }
  assert.equal(game.phase, 'finished');
  assert.equal(game.finishReason, 'full');
  assert.equal(game.score, LIMIT * 16);
  game.destroy();
});
test('same choices and placement reproduce the same physical outcome', () => {
  const run = () => {
    const game = sandboxGame(Matter, 77);
    for (const x of [180, 198, 162, 211]) {
      if (game.phase === 'finished') break;
      game.drop(game.offers[0].id, x, game.top - 120);
      settle(game);
    }
    const outcome = {
      score: game.score,
      lost: game.lost,
      positions: game.cargo.map((p) => [p.body.position.x, p.body.position.y, p.body.angle]),
    };
    game.destroy();
    return outcome;
  };
  assert.deepEqual(run(), run());
});

test('wide stacks stay supported when sleeping contacts wake for another delivery', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const game = sandboxGame(Matter, seed);
    for (let i = 0; i < LIMIT; i++) {
      const shape = SHAPES[1 + (i % 2)];
      game.hand = [shape, SHAPES[0]];
      game.drop(shape.id, 180 + Math.sin(seed + i) * 6, game.top - 100);
      settle(game);
      // Allow old contacts to sleep, as they do while a player considers a choice.
      for (let frame = 0; frame < 90; frame++) game.step();
      assert.equal(game.lost, 0, `balanced delivery ${i + 1} should remain supported`);
    }
    assert.equal(game.phase, 'finished');
    assert.equal(game.score, 228);
    game.destroy();
  }
});

const solutions = [
  {
    order: 0,
    moves: [
      ['tall', 102, 0],
      ['square', 260, 0],
      ['heavy', 180, 0],
    ],
  },
  {
    order: 0,
    moves: [
      ['tall', 102, 0],
      ['square', 180, 0],
      ['flat', 260, 1],
    ],
  },
  {
    order: 1,
    moves: [
      ['long', 180, 0],
      ['tall', 84, 0],
      ['flat', 280, 1],
    ],
  },
  {
    order: 1,
    moves: [
      ['tall', 92, 0],
      ['square', 272, 0],
      ['flat', 252, 0],
      ['long', 176, 0],
    ],
  },
  {
    order: 2,
    moves: [
      ['heavy', 98, 0],
      ['tall', 257, 1],
      ['flat', 178, 1],
    ],
  },
  {
    order: 2,
    moves: [
      ['tall', 257, 1],
      ['flat', 178, 1],
      ['square', 98, 0],
    ],
  },
];
function playSolution(solution) {
  const game = createGame(Matter, 1, ORDERS[solution.order]);
  for (const [id, x, rotation] of solution.moves) {
    assert.ok(
      game.drop(id, x, 230, (rotation * Math.PI) / 2),
      `${game.order.id}: ${id}: ${game.lastRejection}`,
    );
    settle(game);
  }
  return game;
}
test('each order has two different successful physical packing arrangements', () => {
  for (const solution of solutions) {
    const game = playSolution(solution);
    assert.equal(game.lost, 0, game.order.id);
    assert.equal(
      game.bonus,
      game.order.bonus,
      `${game.order.id}: ${JSON.stringify(game.targetStates)}`,
    );
    const score = game.score;
    game.checkout();
    settle(game);
    assert.equal(game.score, score);
    game.destroy();
  }
});
test('unpicked cargo remains available and advertised arrival is actually delivered', () => {
  const game = createGame(Matter, 1, ORDERS[1]);
  const incoming = game.nextShape.id;
  game.drop('tall', 92, 240);
  settle(game);
  assert.deepEqual(
    game.offers.map((s) => s.id),
    ['long', incoming],
  );
  assert.equal(game.held.long, 1);
  game.drop('square', 272, 240);
  settle(game);
  assert.equal(game.offers[0].id, 'long');
  assert.equal(game.held.long, 2);
  game.destroy();
});
test('low headroom makes rotating a tall box useful, and invalid releases cost nothing', () => {
  const game = createGame(Matter, 1, ORDERS[2]);
  game.hand = [SHAPES[1], SHAPES[3]];
  game.drop('flat', 240, 260);
  settle(game);
  assert.equal(game.drop('tall', 240, 260, 0), false);
  assert.equal(game.placed, 1);
  assert.equal(game.lost, 0);
  assert.ok(game.offers.some((s) => s.id === 'tall'));
  assert.equal(game.drop('tall', 240, 260, Math.PI / 2), true);
  settle(game);
  assert.equal(game.lost, 0);
  assert.equal(game.cargo.length, 2);
  game.destroy();
});
test('stacking only in the middle cannot complete any order', () => {
  for (const order of ORDERS) {
    const game = createGame(Matter, 1, order);
    for (let i = 0; i < LIMIT && game.phase === 'ready'; i++) {
      let move;
      for (const shape of [...game.offers].sort((a, b) => b.value - a.value))
        for (const angle of [0, Math.PI / 2]) {
          const place = game.placement(shape, 180, 230, angle);
          if (place.valid && place.supported && !move) move = { shape, angle };
        }
      if (!move) break;
      game.drop(move.shape.id, 180, 230, move.angle);
      settle(game);
    }
    assert.equal(game.bonus, 0, order.id);
    assert.ok(game.targetStates.some((t) => !t.filled));
    game.destroy();
  }
});
test('bridge recognition survives sleeping and delivery bonus is removed if cargo falls', () => {
  const game = playSolution(solutions[2]);
  for (let i = 0; i < 300; i++) game.step();
  assert.equal(game.bonus, 100);
  const right = game.parcels.find((p) => p.shape.id === 'flat');
  Matter.Sleeping.set(right.body, false);
  Matter.Body.setPosition(right.body, { x: 340, y: 530 });
  for (let i = 0; i < 60; i++) game.step();
  assert.equal(game.bonus, 0);
  assert.equal(game.lost, 1);
  assert.equal(game.baseScore, 48);
  game.destroy();
});
test('retrying an order keeps offers, geometry and outcome reproducible', () => {
  const snapshots = [];
  for (let i = 0; i < 2; i++) {
    const game = playSolution(solutions[5]);
    snapshots.push({
      score: game.score,
      offers: game.offers.map((s) => s.id),
      poses: game.cargo.map((p) => p.body.position),
    });
    game.destroy();
  }
  assert.deepEqual(...snapshots);
});
