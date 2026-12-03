import { canUseVehicle } from './career.mjs';
import { bridgeContactPoints } from './feedback.mjs';
import { createGame, SHAPES } from './physics.mjs';
import { VEHICLES } from './routes.mjs';

export const SKILLS = [
  {
    id: 'bridge',
    title: '双点搭桥',
    objective: '让长条箱同时接触两侧货物。',
    summary: '长条箱获得双侧货物支撑',
    vehicle: 'flatbed',
    seed: 682,
    target: 'bridge',
    count: 1,
    version: 1,
    art: 'bridge',
    offers: [
      ['square', 'flat'],
      ['square', 'flat'],
      ['long', 'square'],
    ],
  },
  {
    id: 'balance',
    title: '重心转向',
    objective: '旋转偏重包裹，再稳稳送达。',
    summary: '旋转并送达偏重包裹',
    vehicle: 'trolley',
    seed: 0,
    target: 'rotation',
    count: 1,
    version: 1,
    art: 'balance',
    offers: [
      ['flat', 'square'],
      ['ballast', 'long'],
      ['ballast', 'square'],
    ],
  },
  {
    id: 'steady',
    title: '稳稳送达',
    objective: '连续送达 4 件货物，一件也不能掉。',
    summary: '连续送达 4 件 · 零掉落',
    vehicle: 'tricycle',
    seed: 1,
    target: 'steady',
    count: 4,
    version: 1,
    art: 'steady',
    offers: [
      ['square', 'long'],
      ['square', 'flat'],
      ['long', 'small'],
      ['foam', 'square'],
    ],
  },
];

export function skillCards(career, read) {
  return SKILLS.map((challenge) => {
    const vehicle = VEHICLES.find(({ id }) => id === challenge.vehicle);
    return {
      challenge,
      vehicle,
      unlocked: canUseVehicle(career, vehicle.id),
      record: read(challenge.id),
    };
  });
}

export function startSkill(Matter, id, career) {
  const config = SKILLS.find((challenge) => challenge.id === id);
  if (!config || !canUseVehicle(career, config.vehicle)) return null;
  const skillOffers = config.offers.map((pair) =>
    pair.map((id) => SHAPES.find((shape) => shape.id === id)),
  );
  const game = createGame(Matter, config.seed, { vehicle: config.vehicle, skillOffers });
  const eligible = new Set();
  const rotated = new Set();
  let latest = null;
  let detail = '';
  let result = null;
  const delivered = () => game.cargo.filter((item) => item.secured).length;
  const progress = () => {
    if (config.target === 'steady') return Math.min(config.count, delivered());
    return Number(game.cargo.some((item) => item.secured && eligible.has(item.id)));
  };
  const zeroFailed = () => config.target === 'steady' && game.lost > 0;
  const failed = () => zeroFailed() || game.finishReason === 'loss';
  const targetCargo =
    config.target === 'bridge' ? 'long' : config.target === 'rotation' ? 'ballast' : null;
  return {
    config,
    game,
    get progress() {
      return progress();
    },
    get canRetry() {
      return failed() || (latest?.lost && latest.shape.id === targetCargo);
    },
    get detail() {
      return zeroFailed() ? '本次挑战要求零掉落' : detail;
    },
    release({ shape, x, y, angle, turns }) {
      if (!game.drop(shape.id, x, y, angle)) return false;
      if (turns > 0) rotated.add(game.placed);
      return true;
    },
    observe(event) {
      if (event.type === 'drop') {
        latest = event.parcel;
        detail = '';
      }
      if (event.type === 'lost') {
        eligible.delete(event.parcel.id);
        if (event.parcel.shape.id === 'long' && config.target === 'bridge')
          detail = '长条箱掉落，可重新搭桥';
        if (event.parcel.shape.id === 'ballast' && config.target === 'rotation')
          detail = '偏重包裹掉落，可再试';
      }
      if (event.type !== 'stable' || event.earned <= 0 || !latest?.secured || latest.lost)
        return null;
      if (config.target === 'bridge' && latest.shape.id === 'long') {
        if (!event.bridge) {
          detail = '长条箱已送达，还需要两侧支撑';
          return null;
        }
        eligible.add(latest.id);
        detail = '搭住了！收工确认';
        return bridgeContactPoints(game, latest);
      }
      if (config.target === 'rotation' && latest.shape.id === 'ballast') {
        if (rotated.has(latest.id)) {
          eligible.add(latest.id);
          detail = '方向选对了！收工确认';
        } else {
          detail = '已送达，下次先旋转偏重包裹';
        }
      }
      return null;
    },
    autoCheckout() {
      if (
        game.phase === 'ready' &&
        config.target === 'steady' &&
        (zeroFailed() || progress() === config.count)
      )
        game.checkout();
    },
    finish() {
      if (result || game.phase !== 'finished') return null;
      const completed = !failed() && progress() >= config.count;
      result = {
        completed,
        score: game.score,
        lost: game.lost,
        delivered: delivered(),
        message: completed
          ? {
              bridge: '长条箱获得两侧支撑并稳稳送达',
              rotation: '旋转后的偏重包裹已稳稳送达',
              steady: '连续送达 4 件 · 零掉落',
            }[config.target]
          : zeroFailed()
            ? '本次挑战要求零掉落'
            : game.finishReason === 'loss'
              ? '累计掉落达到收工条件'
              : detail ||
                (config.target === 'bridge'
                  ? '尚未送达获得双侧支撑的长条箱'
                  : config.target === 'rotation'
                    ? '尚未送达旋转后的偏重包裹'
                    : '尚未连续送达 4 件'),
      };
      return result;
    },
  };
}
