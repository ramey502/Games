import {
  freightRole,
  freightTier,
  openingPair,
  partsOf,
  createParcelBody,
  landingHeight,
} from './shapes.mjs';
import { createTensionFeedback, bridgePlacement } from './feedback.mjs';
import { runSetup } from './routes.mjs';
import { expandedSupply } from './loading-freight.mjs';
export { SHAPES, parcelPose } from './shapes.mjs';
export const WIDTH = 360;
export const HEIGHT = 492;
export const DECK_Y = 414;

export function createGame(Matter, seed = Date.now(), options = {}) {
  const { scene, vehicle } = runSetup(options);
  const feedback = createTensionFeedback();
  const { Engine, Bodies, Composite, Events, Query } = Matter;
  const runSeed = seed >>> 0;
  let randomState = runSeed;
  const random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  const engine = Engine.create({
    enableSleeping: true,
    positionIterations: 10,
    velocityIterations: 8,
  });
  engine.gravity.scale = 0.0015;
  const deck = Bodies.rectangle(180, DECK_Y + 8, vehicle.deckWidth, 16, {
    isStatic: true,
    friction: 0.85,
    frictionStatic: 1.2,
    label: 'deck',
  });
  const supports = [deck];
  if (vehicle.railHeight)
    for (const side of [-1, 1])
      supports.push(
        Bodies.rectangle(
          180 + (side * (vehicle.deckWidth - vehicle.railWidth)) / 2,
          DECK_Y - vehicle.railHeight / 2,
          vehicle.railWidth,
          vehicle.railHeight,
          { isStatic: true, friction: 0.85, frictionStatic: 1.2, label: 'rail' },
        ),
      );
  Composite.add(engine.world, supports);
  const tier = freightTier(vehicle.tier);
  const pairs = [options.orderOffers?.[0] ?? openingPair(runSeed, tier.level)];
  const shuffle = (items) => {
    const list = [...items];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const saferBag = shuffle(tier.safer.filter((shape) => !pairs[0].includes(shape)));
  const specialBag = shuffle(tier.special);
  const draw = (bag, source, exclude, contrast = false) => {
    const eligible = (shape) =>
      shape !== exclude && (!contrast || freightRole(shape) !== freightRole(exclude));
    if (!bag.some(eligible)) bag.push(...shuffle(source.filter(eligible)));
    return bag.splice(bag.findIndex(eligible), 1)[0];
  };
  const expandedBag = [];
  const supply = options.expandedFreight && expandedSupply(
    vehicle,
    runSeed,
    shuffle,
    (source, special) => draw(expandedBag, source, special, true),
    random,
    options.supplyVersion,
  );
  function standardPair(round, allowSpecial = true) {
    const special =
      allowSpecial && tier.special.length > 0 && round >= 2 && (round - 2 + (runSeed % 5)) % 5 < 3;
    const contrast = round >= 2 && round % 4 !== 1;
    const a = draw(saferBag, tier.safer);
    const b = special
      ? draw(specialBag, tier.special, a, contrast)
      : draw(saferBag, tier.safer, a, contrast);
    return random() < 0.5 ? [a, b] : [b, a];
  }
  // Generate a given round only once, including when a preview has already read it.
  const offersAt = (round) => {
    if (round >= options.roundLimit) return [];
    if (options.skillOffers) return options.skillOffers[round % options.skillOffers.length];
    while (pairs.length <= round) {
      const current = pairs.length;
      pairs.push(options.orderOffers?.[current] ??
        (supply ? supply.pair(current, () => standardPair(current, current < 2)) : standardPair(current)));
    }
    return pairs[round];
  };
  const game = {
    seed: runSeed,
    scene,
    vehicle,
    tier: tier.level,
    pool: supply?.pool ?? tier.pool,
    engine,
    deck,
    supports,
    pairs,
    parcels: [],
    phase: 'ready',
    placed: 0,
    lost: 0,
    elapsed: 0,
    calmTime: 0,
    phaseTime: 0,
    finishReason: null,
    events: [],
    get offers() {
      return offersAt(this.placed);
    },
    get nextOffers() {
      return offersAt(this.placed + 1);
    },
    get cargo() {
      return this.parcels.filter((p) => !p.lost);
    },
    get score() {
      return this.cargo.filter((p) => p.secured).reduce((sum, p) => sum + p.shape.value, 0);
    },
    get top() {
      return Math.min(DECK_Y, ...this.cargo.map((p) => p.body.bounds.min.y));
    },
    placement(shape, x, desiredY, angle) {
      const width =
        Math.abs(Math.cos(angle)) * shape.width + Math.abs(Math.sin(angle)) * shape.height;
      const height =
        Math.abs(Math.sin(angle)) * shape.width + Math.abs(Math.cos(angle)) * shape.height;
      x = Math.max(width / 2 + 6, Math.min(WIDTH - width / 2 - 6, x));
      // Only prevent dragging a new box through existing cargo. Height and overhang
      // are unrestricted: the physical support, rather than a guide, decides the outcome.
      const contact = landingHeight(shape, x, angle, [
        ...supports,
        ...this.cargo.flatMap((p) => partsOf(p.body)),
      ]);
      const supported = Number.isFinite(contact);
      const landingY = supported ? contact : DECK_Y - height / 2;
      const surface = landingY + height / 2;
      return {
        x,
        y: Math.min(desiredY, landingY - 12),
        width,
        height,
        surface,
        landingY,
        supported,
      };
    },
    drop(id, x, y, angle = 0) {
      if (this.phase !== 'ready') return false;
      const shape = this.offers.find((s) => s.id === id);
      if (!shape || ![x, y, angle].every(Number.isFinite)) return false;
      const position = this.placement(shape, x, y, angle);
      const body = createParcelBody(Matter, shape, position.x, position.y, angle);
      const obstacles = [...supports, ...this.cargo.map((p) => p.body)];
      if (partsOf(body).some((part) => Query.collides(part, obstacles).length)) return false;
      const parcel = {
        shape,
        body,
        lost: false,
        secured: false,
        hitAt: -100,
        id: this.placed + 1,
      };
      body.plugin.parcel = parcel;
      for (const part of partsOf(body)) part.plugin.parcel = parcel;
      this.parcels.push(parcel);
      Composite.add(engine.world, body);
      this.placed++;
      this.phase = 'settling';
      this.phaseTime = 0;
      this.calmTime = 0;
      this.events.push({ type: 'drop', parcel });
      feedback.begin(this);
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
    lose(parcel) {
      if (parcel.lost) return;
      parcel.lost = true;
      this.lost++;
      Composite.remove(engine.world, parcel.body);
      this.events.push({ type: 'lost', parcel });
    },
    step(dt = 1000 / 60) {
      if (this.phase === 'finished') return;
      const seconds = dt / 1000;
      this.elapsed += seconds;
      this.phaseTime += seconds;
      // Preserve the contact-accuracy fix for stable high stacks.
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
      const wobble = feedback.sample(this);
      if (wobble) this.events.push(wobble);
      const calm = this.cargo.every(
        (p) => p.body.isSleeping || (p.body.speed < 0.22 && p.body.angularSpeed < 0.006),
      );
      this.calmTime = calm ? this.calmTime + seconds : 0;
      if (
        ['settling', 'closing'].includes(this.phase) &&
        this.calmTime > 0.55 &&
        this.phaseTime > 0.7
      ) {
        const earned = this.cargo
          .filter((p) => !p.secured)
          .reduce((sum, p) => sum + p.shape.value, 0);
        const closeCall = feedback.settled(this);
        const bridge = this.cargo.some((p) => !p.secured && bridgePlacement(this, p));
        for (const p of this.cargo) p.secured = true;
        if (this.phase === 'closing') {
          this.phase = 'finished';
          this.events.push({ type: 'finished' });
        } else {
          this.phase = 'ready';
          this.phaseTime = 0;
          this.events.push({ type: 'stable', count: this.cargo.length, earned, closeCall, bridge });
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
      const a = pair.bodyA.parent || pair.bodyA,
        b = pair.bodyB.parent || pair.bodyB;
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
        heavy: parcel.shape.mass >= 8,
      });
    }
  });
  return game;
}
