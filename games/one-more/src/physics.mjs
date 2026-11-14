import { ORDERS } from './orders.mjs';
export const WIDTH = 360;
export const HEIGHT = 492;
export const DECK_Y = 414;
export const LIMIT = 12;
export const SHAPES = [
  {
    id: 'square',
    name: '标准箱',
    tag: '好摆放',
    width: 62,
    height: 58,
    mass: 2.6,
    value: 12,
    color: '#ddb384',
    tape: '#f0d4a5',
    mark: 'up',
  },
  {
    id: 'flat',
    name: '扁平箱',
    tag: '铺个底',
    width: 108,
    height: 32,
    mass: 2.4,
    value: 16,
    color: '#dbbb91',
    tape: '#f1d6aa',
    mark: 'fragile',
  },
  {
    id: 'long',
    name: '长条箱',
    tag: '横着搭',
    width: 144,
    height: 26,
    mass: 3.2,
    value: 22,
    color: '#d49970',
    tape: '#efc196',
    mark: 'long',
  },
  {
    id: 'tall',
    name: '高个箱',
    tag: '重心高',
    width: 42,
    height: 94,
    mass: 3.6,
    value: 26,
    color: '#c89e76',
    tape: '#e2bf91',
    mark: 'up',
  },
  {
    id: 'heavy',
    name: '加重箱',
    tag: '压得住？',
    width: 76,
    height: 65,
    mass: 8.6,
    value: 38,
    color: '#a7b5a0',
    tape: '#d0d8bd',
    mark: 'weight',
  },
];

function verticalSlice(body, x) {
  const ys = [];
  body.vertices.forEach((a, i) => {
    const b = body.vertices[(i + 1) % body.vertices.length];
    if (Math.abs(b.x - a.x) < 0.0001 || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) return;
    ys.push(a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y));
  });
  return { top: Math.min(...ys), bottom: Math.max(...ys) };
}

function supportsBelow(body, other) {
  if (other.position.y <= body.position.y) return false;
  const left = Math.max(body.bounds.min.x, other.bounds.min.x) + 0.5;
  const right = Math.min(body.bounds.max.x, other.bounds.max.x) - 0.5;
  if (right - left < 1) return false;
  // Contact slop can leave a subpixel gap, especially after a low, gentle drop.
  // Sample the actual polygon surfaces so a near side wall cannot count as support.
  return [left, (left + right) / 2, right].some((x) => {
    const distance = verticalSlice(other, x).top - verticalSlice(body, x).bottom;
    return distance >= -1.5 && distance <= 2;
  });
}

export function createGame(Matter, seed = Date.now(), order = ORDERS[0]) {
  const { Engine, Bodies, Body, Composite, Events, Query, Vertices } = Matter;
  const engine = Engine.create({
    enableSleeping: true,
    positionIterations: 10,
    velocityIterations: 8,
  });
  engine.gravity.scale = 0.0015;
  const decks = order.decks.map((part) =>
    Bodies.rectangle(part.x, DECK_Y + 8, part.width, 16, {
      isStatic: true,
      friction: 0.85,
      frictionStatic: 1.2,
      label: 'deck',
    }),
  );
  const fixtures = order.fixtures.map((part) =>
    Bodies.rectangle(part.x, DECK_Y - part.height / 2, part.width, part.height, {
      isStatic: true,
      friction: 0.85,
      label: 'fixture',
      plugin: { fixture: part },
    }),
  );
  const fixed = [...decks, ...fixtures];
  Composite.add(engine.world, fixed);
  const shapeById = (id) => SHAPES.find((shape) => shape.id === id);
  let arrivalIndex = 0;
  const game = {
    engine,
    decks,
    fixtures,
    fixed,
    order,
    seed,
    hand: order.initial.map(shapeById),
    held: {},
    parcels: [],
    phase: 'ready',
    placed: 0,
    lost: 0,
    elapsed: 0,
    calmTime: 0,
    phaseTime: 0,
    finishReason: null,
    events: [],
    lastRejection: '',
    get offers() {
      return this.hand;
    },
    get nextShape() {
      // Show a guaranteed arrival before choosing. The other offer stays in hand.
      for (let offset = 0; offset < order.arrivals.length; offset++) {
        const id = order.arrivals[(arrivalIndex + offset) % order.arrivals.length];
        if (!this.hand.some((shape) => shape.id === id)) return shapeById(id);
      }
      return SHAPES.find((shape) => !this.hand.includes(shape));
    },
    get cargo() {
      return this.parcels.filter((p) => !p.lost);
    },
    get qualifiedCargo() {
      return this.cargo.filter(
        (p) =>
          p.secured &&
          p.body.bounds.min.y >= order.ceiling - 2 &&
          p.body.bounds.min.x >= order.left - 2 &&
          p.body.bounds.max.x <= order.right + 2,
      );
    },
    get baseScore() {
      return this.qualifiedCargo.reduce((sum, p) => sum + p.shape.value, 0);
    },
    get targetStates() {
      const cargo = this.qualifiedCargo;
      return order.targets.map((target) => {
        let filled;
        if (target.type === 'bridge') {
          filled = cargo.some((p) => this.isBridge(p));
        } else {
          // A stamp needs area coverage, not a box barely grazing one point.
          filled = [-5, 5].every((dx) =>
            [-5, 5].every((dy) =>
              cargo.some((p) =>
                Vertices.contains(p.body.vertices, { x: target.x + dx, y: target.y + dy }),
              ),
            ),
          );
        }
        return { ...target, filled };
      });
    },
    get bonus() {
      return order.targets.length && this.targetStates.every((t) => t.filled) ? order.bonus : 0;
    },
    get score() {
      return this.baseScore + this.bonus;
    },
    get top() {
      return Math.min(
        DECK_Y,
        ...fixtures.map((b) => b.bounds.min.y),
        ...this.cargo.map((p) => p.body.bounds.min.y),
      );
    },
    isBridge(parcel) {
      if (!order.gap) return false;
      const body = parcel.body,
        gap = order.gap;
      if (body.bounds.min.x > gap.left - 3 || body.bounds.max.x < gap.right + 3) return false;
      // Sleeping solver pairs can be inactive; measure the resting contact geometry.
      const supports = [
        ...fixed,
        ...this.cargo.filter((p) => p !== parcel).map((p) => p.body),
      ].filter((other) => supportsBelow(body, other));
      return (
        supports.some((b) => b.position.x < gap.left) &&
        supports.some((b) => b.position.x > gap.right)
      );
    },
    placement(shape, x, desiredY, angle) {
      const width =
        Math.abs(Math.cos(angle)) * shape.width + Math.abs(Math.sin(angle)) * shape.height;
      const height =
        Math.abs(Math.sin(angle)) * shape.width + Math.abs(Math.cos(angle)) * shape.height;
      x = Math.max(width / 2 + 6, Math.min(WIDTH - width / 2 - 6, x));
      let surface = HEIGHT + 48;
      const overlaps = [...fixed, ...this.cargo.map((p) => p.body)].filter(
        (body) =>
          body.bounds.max.x > x - width / 2 + 0.5 && body.bounds.min.x < x + width / 2 - 0.5,
      );
      for (const body of overlaps) surface = Math.min(surface, body.bounds.min.y);
      const supported = surface <= DECK_Y + 1;
      const withinWidth = x - width / 2 >= order.left - 0.5 && x + width / 2 <= order.right + 0.5;
      const headroom = !supported || surface - height >= order.ceiling - 0.5;
      const valid = withinWidth && headroom;
      return {
        x,
        y: Math.min(desiredY, surface - height / 2 - 12),
        width,
        height,
        surface,
        landingY: surface - height / 2,
        supported,
        valid,
        reason: !withinWidth
          ? '超出车边，往里挪或旋转'
          : !headroom
            ? '这里太高了，旋转或换个空位'
            : !supported
              ? '这里没有车板，会掉下去'
              : '',
      };
    },
    drop(id, x, y, angle = 0) {
      if (this.phase !== 'ready' || this.placed >= LIMIT) return false;
      const slot = this.hand.findIndex((s) => s.id === id),
        shape = this.hand[slot];
      if (!shape || ![x, y, angle].every(Number.isFinite)) return false;
      const position = this.placement(shape, x, y, angle);
      this.lastRejection = position.reason;
      if (!position.valid) return false;
      const body = Bodies.rectangle(position.x, position.y, shape.width, shape.height, {
        angle,
        chamfer: { radius: 2 },
        friction: 0.65,
        frictionStatic: 1.1,
        frictionAir: 0.006,
        restitution: shape.id === 'heavy' ? 0.06 : 0.13,
        sleepThreshold: 55,
        label: 'parcel',
      });
      Body.setMass(body, shape.mass);
      if (Query.collides(body, [...fixed, ...this.cargo.map((p) => p.body)]).length) return false;
      const parcel = {
        shape,
        body,
        lost: false,
        secured: false,
        rejected: false,
        hitAt: -100,
        id: this.placed + 1,
      };
      body.plugin.parcel = parcel;
      const incoming = this.nextShape;
      while (order.arrivals[arrivalIndex % order.arrivals.length] !== incoming.id) arrivalIndex++;
      arrivalIndex++;
      this.held[this.hand[1 - slot].id] = (this.held[this.hand[1 - slot].id] || 0) + 1;
      this.held[incoming.id] = 0;
      this.hand[slot] = incoming;
      this.parcels.push(parcel);
      Composite.add(engine.world, body);
      this.placed++;
      this.phase = 'settling';
      this.phaseTime = 0;
      this.calmTime = 0;
      this.events.push({ type: 'drop', parcel });
      return true;
    },
    checkout() {
      if (this.phase !== 'ready' || this.placed === 0) return false;
      this.phase = 'closing';
      this.finishReason = 'checkout';
      this.phaseTime = 0;
      this.calmTime = 0;
      return true;
    },
    lose(parcel, reason = 'fall') {
      if (parcel.lost) return;
      parcel.lost = true;
      parcel.rejected = reason === 'size';
      this.lost++;
      Composite.remove(engine.world, parcel.body);
      this.events.push({ type: 'lost', parcel, reason });
    },
    step(dt = 1000 / 60) {
      if (this.phase === 'finished') return;
      const seconds = dt / 1000;
      this.elapsed += seconds;
      this.phaseTime += seconds;
      Engine.update(engine, dt / 2);
      Engine.update(engine, dt / 2);
      for (const p of this.cargo) {
        const b = p.body;
        if (b.position.y > HEIGHT + 48 || b.position.x < -200 || b.position.x > WIDTH + 200)
          this.lose(p);
      }
      if (this.lost >= 3 && this.phase !== 'closing') {
        this.phase = 'closing';
        this.phaseTime = 0;
        this.calmTime = 0;
      }
      if (this.lost >= 3) this.finishReason = 'loss';
      const calm = this.cargo.every(
        (p) => p.body.isSleeping || (p.body.speed < 0.22 && p.body.angularSpeed < 0.006),
      );
      this.calmTime = calm ? this.calmTime + seconds : 0;
      if (
        ['settling', 'closing'].includes(this.phase) &&
        this.calmTime > 0.55 &&
        this.phaseTime > 0.7
      ) {
        // A tipped parcel can exceed the guide even if its initial preview fit.
        const outside = this.cargo.filter(
          (p) =>
            p.body.bounds.min.y < order.ceiling - 2 ||
            p.body.bounds.min.x < order.left - 2 ||
            p.body.bounds.max.x > order.right + 2,
        );
        if (outside.length) {
          outside.forEach((p) => this.lose(p, 'size'));
          this.calmTime = 0;
          return;
        }
        for (const p of this.cargo) p.secured = true;
        if (this.phase === 'closing' || this.placed === LIMIT) {
          this.phase = 'finished';
          this.finishReason ||= 'full';
          this.events.push({ type: 'finished' });
        } else {
          this.phase = 'ready';
          this.phaseTime = 0;
          this.events.push({ type: 'stable', count: this.cargo.length });
        }
      }
    },
    drainEvents() {
      return this.events.splice(0);
    },
    destroy() {
      Events.off(engine);
      Composite.clear(engine.world, false);
      Engine.clear(engine);
    },
  };
  Events.on(engine, 'collisionStart', (event) => {
    for (const pair of event.pairs) {
      const a = pair.bodyA,
        b = pair.bodyB;
      const speed = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
      if (speed < 0.8) continue;
      const parcel = a.plugin.parcel || b.plugin.parcel;
      if (!parcel) continue;
      parcel.hitAt = game.elapsed;
      game.events.push({
        type: 'impact',
        x: parcel.body.position.x,
        y: parcel.body.bounds.max.y,
        speed: Math.min(speed, 13),
        heavy: parcel.shape.id === 'heavy',
      });
    }
  });
  return game;
}
