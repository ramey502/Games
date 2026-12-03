import { DECK_Y } from './physics.mjs';
import { partsOf } from './shapes.mjs';

const MAX_TILT = (8 * Math.PI) / 180;
const BASE_MASS = 1.2;
const CONTACT_MARGIN = 0.7;

// These points follow the sprite's tire tread. They anchor the display to the
// floor only. Load calculations use the actual deck and rail collision bodies.
const groundAnchors = {
  trolley: [127, 242, 461],
  flatbed: [111, 267, 460],
  tricycle: [99, 388, 460],
  shortbed: [74, 274, 461],
};

export function loadMoment(game, Query, cargo = game.cargo) {
  if (!cargo.length) return 0;
  const touching = new Map();
  const loaded = new Set();
  const parents = new Map();
  for (const parcel of cargo) {
    touching.set(parcel.body, []);
    for (const part of partsOf(parcel.body)) parents.set(part, parcel.body);
  }
  const parts = [...parents.keys()];
  for (const support of game.supports) {
    for (const { bodyA, bodyB, normal } of Query.collides(support, parts)) {
      // The deck carries vertical force. A rail can also hold a load sideways.
      if (support === game.deck && Math.abs(normal.y) < CONTACT_MARGIN) continue;
      const body = parents.get(bodyA) ?? parents.get(bodyB);
      if (body) loaded.add(body);
    }
  }
  for (const pair of game.engine.pairs.list) {
    const a = pair.bodyA.parent,
      b = pair.bodyB.parent;
    if (pair.isActive || (a.isSleeping && b.isSleeping)) {
      if (touching.has(a) && touching.has(b)) {
        touching.get(a).push(b);
        touching.get(b).push(a);
      }
    }
  }
  // Walking the contact chain includes supported stacks and excludes cargo
  // still flying toward the cart, or falling clear of it.
  let mass = BASE_MASS;
  let moment = 0;
  const { min, max } = game.deck.bounds;
  const center = (max.x + min.x) / 2;
  for (const body of loaded) {
    for (const neighbor of touching.get(body)) loaded.add(neighbor);
    mass += body.mass;
    moment += body.mass * (body.position.x - center);
  }
  return moment / ((mass * (max.x - min.x)) / 2);
}

export function tiltPose(vehicle, angle) {
  const [left, right, floor] = groundAnchors[vehicle.id];
  return { x: angle < 0 ? left : right, y: floor, angle };
}

export function rotatePoint({ x, y }, pose, inverse = false) {
  const angle = inverse ? -pose.angle : pose.angle;
  const dx = x - pose.x,
    dy = y - pose.y;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return { x: pose.x + dx * c - dy * s, y: pose.y + dx * s + dy * c };
}

export function createLoadBalance() {
  let filtered = 0;
  let level = 'level';
  return {
    reset() {
      filtered = 0;
      level = 'level';
    },
    advance(moment, dt, reduced) {
      filtered += (Math.max(-1, Math.min(1, moment)) - filtered) * (1 - Math.exp(-dt * 7));
      const bias = Math.abs(filtered);
      const critical = level === 'critical' ? 0.53 : 0.61;
      const leaning = level === 'level' ? 0.28 : 0.21;
      level = bias >= critical ? 'critical' : bias >= leaning ? 'leaning' : 'level';
      return {
        angle:
          Math.sign(filtered) *
          Math.min(1, Math.max(0, bias - 0.08) / 0.72) *
          MAX_TILT *
          (reduced ? 0.65 : 1),
        level,
      };
    },
  };
}

export function balanceNotice(level, angle) {
  if (level === 'level') return null;
  const side = angle < 0 ? '左' : '右';
  return level === 'critical'
    ? {
        kind: 'lean-critical',
        lines: [`整车重心偏${side} · 接近支撑边缘`, '可以收工，或调整下一件'],
      }
    : { kind: 'leaning', lines: [`整车重心偏${side}`] };
}
