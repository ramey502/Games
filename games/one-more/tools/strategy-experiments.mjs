import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import Matter from 'matter-js';

// Pass the previous physics.mjs as the optional argument for a same-runtime replay.
const engine = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2]))
  : new URL('../src/physics.mjs', import.meta.url);
const { createGame, parcelPose } = await import(engine);
const step = 1000 / 60;
const base = [
  ['flat', 180, 350],
  ['long', 180, 320],
  ['small', 180, 285],
  ['square', 180, 232],
];
const tricycleSupports = [
  ['square', 117, 335],
  ['square', 244, 335],
];
const scenarios = [
  {
    id: 'A',
    vehicle: 'trolley',
    seed: 2,
    variants: [
      {
        name: 'flat / follow at 236',
        moves: [
          ['flat', 180, 325],
          ['square', 236, 300],
        ],
      },
      {
        name: 'long / follow at 236',
        moves: [
          ['long', 180, 325],
          ['square', 236, 300],
        ],
      },
      {
        name: 'flat / follow at 246',
        moves: [
          ['flat', 180, 325],
          ['square', 246, 300],
        ],
      },
      {
        name: 'long / follow at 246',
        moves: [
          ['long', 180, 325],
          ['square', 246, 300],
        ],
      },
    ],
  },
  {
    id: 'B',
    vehicle: 'flatbed',
    seed: 682,
    before: [
      ['square', 113, 342],
      ['square', 247, 342],
    ],
    variants: [
      { name: 'square / gap', moves: [['square', 180, 290]] },
      { name: 'long / gap', moves: [['long', 180, 290]] },
      { name: 'square / left support', moves: [['square', 113, 290]] },
      { name: 'long / left support', moves: [['long', 113, 290]] },
    ],
  },
  {
    id: 'B exploratory narrow deck',
    vehicle: 'trolley',
    seed: 682,
    variants: [
      {
        name: 'both intended supports dropped',
        moves: [
          ['square', 108, 342],
          ['square', 252, 342],
        ],
      },
    ],
  },
  {
    id: 'C1',
    vehicle: 'tricycle',
    seed: 1,
    before: tricycleSupports,
    variants: [
      { name: 'small / gap', moves: [['small', 180, 280]] },
      { name: 'long / gap', moves: [['long', 180, 280]] },
    ],
  },
  {
    id: 'C2',
    vehicle: 'tricycle',
    seed: 1,
    before: [...tricycleSupports, ['small', 117, 305]],
    variants: [
      { name: 'foam / gap', moves: [['foam', 180, 260]] },
      { name: 'square / gap', moves: [['square', 180, 260]] },
    ],
  },
  {
    id: 'D1',
    vehicle: 'shortbed',
    seed: 0,
    before: base,
    variants: [
      { name: 'ballast / offset at 202', moves: [['ballast', 202, 190]] },
      { name: 'ballast / reversed at 202', moves: [['ballast', 202, 190, 180]] },
      { name: 'square / offset at 202', moves: [['square', 202, 190]] },
      { name: 'ballast / offset at 206', moves: [['ballast', 206, 190]] },
      { name: 'ballast / reversed at 206', moves: [['ballast', 206, 190, 180]] },
    ],
  },
  {
    id: 'D2',
    vehicle: 'shortbed',
    seed: 0,
    before: base.map(([id, , y]) => [id, 245, y]),
    variants: [
      { name: 'ballast / open deck', moves: [['ballast', 100, 330]] },
      { name: 'ballast / reversed on open deck', moves: [['ballast', 100, 330, 180]] },
      { name: 'square / open deck', moves: [['square', 100, 330]] },
    ],
  },
  {
    id: 'E',
    vehicle: 'shortbed',
    seed: 0,
    before: base,
    variants: [
      { name: 'checkout now', moves: [] },
      { name: 'continue and lose freight', moves: [['ballast', 202, 190]] },
      { name: 'continue with reversed ballast', moves: [['ballast', 202, 190, 180]] },
    ],
  },
];

function settle(game, phase) {
  for (let tick = 0; tick < 1200 && !['ready', 'finished'].includes(game.phase); tick++)
    game.step(step);
  assert.equal(game.phase, phase, 'expected fixed-step settlement within 20 seconds');
}

function play(game, [id, x, y, degrees = 0]) {
  const offers = game.offers.map(({ id }) => id);
  const shape = game.offers.find((offer) => offer.id === id);
  assert.ok(shape, `${id} must be offered among ${offers}`);
  const angle = (degrees * Math.PI) / 180;
  const placement = game.placement(shape, x, y, angle);
  const before = game.score;
  assert.equal(game.drop(id, x, y, angle), true);
  assert.equal(game.score, before, 'unsettled cargo has no paid freight');
  const parcel = game.parcels.at(-1);
  const release = parcelPose(parcel);
  const centerOfMassX = parcel.body.position.x;
  settle(game, 'ready');
  const events = game.drainEvents();
  const stable = events.find((event) => event.type === 'stable');
  return {
    round: game.placed,
    offers,
    chosen: id,
    requested: { x, y, degrees },
    release: { ...release, centerOfMassX, clearance: placement.landingY - release.y },
    supportedSurfaceY: placement.supported ? placement.surface : null,
    landed: parcel.secured && !parcel.lost ? parcelPose(parcel) : null,
    retained: game.cargo.map((item) => ({
      id: item.shape.id,
      pose: parcelPose(item),
      secured: item.secured,
    })),
    dropped: events.filter(({ type }) => type === 'lost').map(({ parcel }) => parcel.shape.id),
    lossCount: game.lost,
    earned: stable?.earned ?? 0,
    bridge: stable?.bridge ?? false,
    score: game.score,
  };
}

function run({ id, vehicle, seed, before = [], variants }) {
  return {
    id,
    vehicle,
    seed,
    variants: variants.map(({ name, moves }) => {
      const game = createGame(Matter, seed, { vehicle });
      try {
        const setup = before.map((move) => play(game, move));
        assert.ok(
          setup.every(({ landed }) => landed),
          'scenario setup must be legally retained',
        );
        const decisionScore = game.score;
        const trials = moves.map((move) => play(game, move));
        assert.equal(game.checkout(), true);
        settle(game, 'finished');
        return { name, setup, decisionScore, trials, receipt: game.score, losses: game.lost };
      } finally {
        game.destroy();
      }
    }),
  };
}

console.log(
  JSON.stringify({ matter: Matter.version, stepMs: step, scenarios: scenarios.map(run) }, null, 2),
);
