// Replays intentionally have no access to future placements or settlement results.
import Matter from 'matter-js';
import { createCartLab, LAB_SEEDS } from './dynamic-cart.mjs';
import { pathToFileURL } from 'node:url';

export { LAB_SEEDS as SEEDS } from './dynamic-cart.mjs';
export const STYLES = ['tower', 'lanes', 'space', 'rotate'];
export function choose(g, style) {
  const base = g.chassis ? g.deck.position.x : 180;
  const simple = [...g.offers].sort(
    (a, b) => a.height / a.width - b.height / b.width || a.value - b.value,
  )[0];
  if (style === 'tower' || style === 'lanes')
    return {
      shape: simple,
      x: base + (style === 'lanes' ? [-0.28, 0.28, 0][g.placed % 3] * g.vehicle.deckWidth : 0),
      angle: 0,
    };
  const cargo = g.cargo;
  const moment = cargo.reduce((sum, p) => sum + (p.body.position.x - base) * p.body.mass, 0);
  let best = null;
  for (const shape of g.offers)
    for (const angle of style === 'rotate' ? [0, Math.PI / 2] : [0]) {
      const width = angle ? shape.height : shape.width;
      const reach = Math.max(0, (g.vehicle.deckWidth - width) / 2 - 2);
      for (const lane of [-1, -0.5, 0, 0.5, 1]) {
        const x = base + reach * lane;
        const place = g.placement(shape, x, 500, angle);
        if (!place.supported) continue;
        const height = angle ? shape.width : shape.height;
        const rank =
          place.landingY -
          height * 0.5 +
          shape.value * 0.4 -
          (style === 'rotate' ? Math.abs(moment + (x - base) * shape.mass) * 0.04 : 0);
        if (!best || rank > best.rank) best = { shape, x, angle, rank };
      }
    }
  return best ?? { shape: simple, x: base, angle: 0 };
}
export function settle(g, observer) {
  for (let i = 0; i < 10800; i++) {
    if (g.phase === 'finished' || g.phase === 'ready') return g.drainEvents();
    g.step();
    observer?.(g);
  }
  throw Error(
    '实验未静置 ' +
      [g.vehicle.id, g.seed, g.mode, g.phase, g.placed, g.score, g.chassis?.speed].join('/'),
  );
}
export function replay(options, style, limit = 18, adjust = null) {
  const g = createCartLab(Matter, options);
  const out = {
    ...options,
    style,
    limit,
    firstWobble: null,
    firstLoss: null,
    near: 0,
    bridges: 0,
    rotations: 0,
  };
  const observe = (events) => {
    if (events.some((e) => e.type === 'wobble')) out.firstWobble ??= g.placed;
    if (events.some((e) => e.type === 'lost')) out.firstLoss ??= g.placed;
    out.near += events.filter((e) => e.closeCall).length;
    out.bridges += events.filter((e) => e.bridge).length;
  };
  try {
    while (g.placed < limit && g.phase === 'ready') {
      const move = choose(g, style);
      const m = adjust?.(g, move) ?? move;
      if (m.stop) break;
      const y = g.placement(m.shape, m.x, 500, m.angle).y - (m.lift ?? 0);
      if (!g.drop(m.shape.id, m.x, y, m.angle))
        throw Error('落点重叠 ' + [g.vehicle.id, g.seed, g.placed].join('/'));
      if (m.angle) out.rotations++;
      observe(settle(g));
    }
    out.before = g.score;
    out.loaded = g.cargo.length;
    out.loadingLoss = g.lost;
    if (g.phase === 'ready') {
      g.checkout();
      observe(settle(g));
    }
    return {
      ...out,
      score: g.score,
      kept: g.cargo.length,
      lost: g.lost,
      round: g.placed,
      departed: g.departed,
      deduct: g.tripDeduction,
      tipped: g.tipped,
      reason: g.finishReason,
    };
  } finally {
    g.destroy();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const vehicle = process.argv[2] ?? 'trolley';
  for (const seed of LAB_SEEDS)
    for (const mode of ['A', 'B', 'C'])
      for (const version of [2, 3])
        for (const style of STYLES) {
          const opts = { vehicle, mode, version, seed };
          try {
            console.log(JSON.stringify(replay(opts, style)));
          } catch (error) {
            console.log(JSON.stringify({ ...opts, style, error: error.message }));
          }
        }
}
