// Offline paired trials. Each arm replays loading from an empty world.
import Matter from 'matter-js';
import { pathToFileURL } from 'node:url';
import { createCartLab, STUDY_SEEDS } from './dynamic-cart.mjs';
import { choose, settle } from './cart-lab-replay.mjs';

export { STUDY_SEEDS } from './dynamic-cart.mjs';
const styles = ['tower', 'lanes', 'space', 'rotate', 'early'];
export function trial(
  {
    vehicle = 'trolley',
    seed = 0,
    version = 2,
    profile = 'gentle',
    mode = 'C',
    style = 'rotate',
    limit = 4,
    observationSeconds = 60,
    rules,
  },
  adjust,
  trace,
) {
  const g = createCartLab(Matter, { vehicle, seed, version, profile, mode, rules });
  const row = { vehicle, seed, version, profile, mode, style, limit };
  try {
    while (g.phase === 'ready' && g.placed < limit) {
      // Public early-departure policy uses only the current stack.
      if (
        style === 'early' &&
        g.placed >= 4 &&
        (g.lost > 0 ||
          414 - g.top >= 135 ||
          Math.abs(g.chassis?.angle ?? 0) > 0.025 ||
          g.placed >= 8)
      )
        break;
      const move = choose(g, style === 'early' ? 'rotate' : style);
      const m = adjust?.(g, move) ?? move;
      for (let i = 0; i < (m.wait ?? 0); i++) g.step();
      if (g.phase !== 'ready') break;
      const y = m.y ?? g.placement(m.shape, m.x, 500, m.angle).y - (m.lift ?? 0);
      if (!g.drop(m.shape.id, m.x, y, m.angle)) throw Error('无法放货');
      settle(g);
    }
    Object.assign(row, {
      placed: g.placed,
      before: g.score,
      loaded: g.cargo.length,
      loadingLoss: g.lost,
    });
    if (g.phase === 'ready') {
      // Include solver and wheel poses in pair verification, independently of body IDs.
      row.loadSignature = Matter.Composite.allBodies(g.engine.world)
        .map((b) =>
          [b.position.x, b.position.y, b.velocity.x, b.velocity.y, b.angle, b.angularVelocity]
            .map((n) => n.toFixed(7))
            .join(','),
        )
        .join('|');
      g.checkout();
      trace?.(g);
      for (let i = 0; i < observationSeconds * 60 && g.phase !== 'finished'; i++) {
        g.step();
        trace?.(g);
      }
    }
    return {
      ...row,
      departed: g.departed,
      finished: g.phase === 'finished',
      score: g.phase === 'finished' ? g.score : null,
      kept: g.cargo.length,
      ride: g.tripTime,
      arrival: g.arrivalTime,
      late: g.arrivalLate,
      distance: g.travel,
      ...(g.departed && g.route
        ? {
            delivery: {
              outcome: g.route.outcome,
              crossed: g.route.crossed,
              progress: g.route.progress,
              overran: g.route.overran,
              interruption: g.route.interrupted,
              countingLoss: g.route.countingLoss,
            },
          }
        : {}),
      deduct: g.tripDeduction,
    };
  } finally {
    g.destroy();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const vehicle = process.argv[2] ?? 'trolley';
  for (const [i, seed] of STUDY_SEEDS.entries())
    for (const version of [2, 3]) {
      // Rotate the scheduled strategy across seeds; within each seed all three
      // conditions and all six departure horizons receive the same policy.
      const policy = styles[(i + (version === 3 ? 2 : 0)) % styles.length];
      for (const limit of [4, 6, 8, 10, 12, 18]) {
        for (const style of new Set([policy, ...(limit === 4 || limit === 8 ? ['rotate'] : [])])) {
          let previous;
          for (const profile of ['original', 'gentle', 'standard']) {
            const row = trial({ vehicle, seed, version, profile, limit, style });
            if (previous !== undefined && previous !== row.loadSignature)
              throw Error('配对前置状态不一致');
            previous = row.loadSignature;
            delete row.loadSignature;
            console.log(JSON.stringify({ ...row, primary: style === policy }));
          }
        }
      }
      for (const mode of ['A', 'B']) {
        const row = trial({ vehicle, seed, version, mode, style: policy, limit: 8 });
        delete row.loadSignature;
        console.log(JSON.stringify(row));
      }
    }
}
