// Internal experiment. The release entry points never import this world.
import { createLoadingGame } from '../src/transport-orders.mjs';
import { createTensionFeedback, bridgePlacement } from '../src/feedback.mjs';
import { freight } from '../src/loading-freight.mjs';

export const LAB_RULE = 'play014.1';
// Five historical seeds plus fifteen fresh paired validation seeds.
export const LAB_SEEDS = [
  0, 13, 27, 43, 81, 2027, 2053, 2081, 2113, 2143, 2179, 2203, 2237, 2269, 2309, 2341, 2371, 2411,
  2447, 2477,
];
export const STUDY_SEEDS = [
  0, 13, 27, 43, 81, 5003, 5011, 5021, 5039, 5051, 5077, 5099, 5107, 5119, 5147, 5167, 5189, 5209,
  5227, 5237,
];
export const RIGS = {
  trolley: { axles: [129, 231], floor: 462, radius: 20, mass: 6 },
  flatbed: { axles: [103, 248], floor: 457, radius: 17, mass: 8 },
  tricycle: { axles: [108, 369], floor: 463, radius: 23, mass: 12 },
  shortbed: { axles: [77, 277], floor: 470, radius: 21, mass: 12 },
};
const MS = 1000 / 60;
const pairs = [
  ['tall', 'long'],
  ['basket', 'toolbox'],
  ['pot', 'small'],
  ['stool', 'ballast'],
  ['flat', 'heavy'],
  ['foam', 'tall'],
  ['long', 'pot'],
  ['basket', 'ballast'],
];
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const TRIPS = {
  original: {
    label: '原压力工况',
    start: 0.85,
    cruise: 1.8,
    brake: 0.95,
    speed: 225,
    traction: 580,
  },
  gentle: { label: '平缓运输', start: 1.6, cruise: 0.8, brake: 1.6, speed: 120, traction: 580 },
  standard: {
    label: '标准运输',
    start: 1.25,
    cruise: 1.15,
    brake: 1.35,
    speed: 170,
    traction: 580,
  },
};
// Measured in world units from the empty chassis centre. These are spatial
// observations only; the route has no Matter bodies and supplies no forces.
const ROUTES = {
  gentle: { distance: 225, parkingLength: 55 },
  standard: { distance: 347, parkingLength: 50 },
};
export function createDeliveryRoute(profile, xStart) {
  const { distance, parkingLength } = ROUTES[profile];
  const direction = 1;
  const layout = Object.freeze({
    version: 'finish1',
    xStart,
    direction,
    distance,
    xFinish: xStart + direction * distance,
    xEnd: xStart + direction * (distance + parkingLength),
  });
  let reference = null,
    stillTime = 0;
  return {
    layout,
    progress: 0,
    crossed: false,
    overran: false,
    interrupted: null,
    parked: false,
    get outcome() {
      return this.interrupted
        ? 'interrupted'
        : this.overran
          ? 'overrun'
          : this.parked
            ? this.progress === 1
              ? 'arrived'
              : 'short'
            : 'driving';
    },
    countingLoss: 0,
    observeX(x) {
      const travelled = (x - layout.xStart) * layout.direction;
      this.progress = clamp(travelled / layout.distance, 0, 1);
      this.crossed ||= travelled >= layout.distance;
      this.overran ||= travelled > layout.distance + parkingLength;
    },
    observeStop(g) {
      const body = g.chassis;
      const quiet =
        g.holdingBrake &&
        g.grounded.some(Boolean) &&
        Math.abs(body.velocity.x) < 0.07 &&
        Math.abs(body.angularVelocity) <= 0.009 &&
        g.wheels.every((w) => w.speed <= 0.22 && Math.abs(w.angularVelocity) <= 0.009);
      if (
        !quiet ||
        !reference ||
        Math.hypot(body.position.x - reference.x, body.position.y - reference.y) > 0.9 ||
        Math.abs(body.angle - reference.angle) > 0.012
      ) {
        reference = quiet ? { ...body.position, angle: body.angle } : null;
        stillTime = 0;
      } else stillTime += 1 / 60;
      this.parked = stillTime >= 0.25;
    },
  };
}
export function tripSpeed(t, profile = 'original') {
  if (profile === 'original') return 225 * Math.max(0, Math.min(t / 0.85, 1, (3.6 - t) / 0.95));
  const p = TRIPS[profile],
    end = p.start + p.cruise + p.brake;
  const u = clamp(Math.min(t / p.start, (end - t) / p.brake), 0, 1);
  // Smoothstep speed has zero acceleration at both joins.
  return p.speed * u * u * (3 - 2 * u);
}
function enableSupply(game, version) {
  if (version !== 3) return;
  const baseline = Object.getOwnPropertyDescriptor(game, 'offers').get;
  const first = [];
  for (let i = 0; i < 4; i++) {
    game.placed = i;
    first.push(baseline.call(game));
  }
  game.placed = 0;
  const offset = (game.seed + Object.keys(RIGS).indexOf(game.vehicle.id) * 3) % pairs.length;
  const at = (round) => {
    if (round < 4) return first[round];
    const i = (offset + (round - 4) * 5) % pairs.length;
    const offer = pairs[i].map(freight);
    return (game.seed ^ round) & 1 ? offer.reverse() : offer;
  };
  Object.defineProperties(game, {
    offers: {
      get() {
        return at(this.placed);
      },
    },
    nextOffers: {
      get() {
        return at(this.placed + 1);
      },
    },
  });
}
export function createCartLab(
  Matter,
  {
    mode = 'A',
    vehicle = 'trolley',
    seed = 0,
    version = 2,
    model = 'B1',
    profile = 'original',
    rules = LAB_RULE,
  } = {},
) {
  if (
    ![LAB_RULE, 'trn013.1'].includes(rules) ||
    !Object.hasOwn(TRIPS, profile) ||
    !Object.hasOwn(RIGS, vehicle) ||
    !['A', 'B', 'C'].includes(mode) ||
    ![2, 3].includes(version) ||
    !['B0', 'B1'].includes(model)
  )
    throw Error('未知实验规则');
  const trip = TRIPS[profile],
    calibrated = mode === 'C' && profile !== 'original';
  const productTrip = calibrated && rules === LAB_RULE;
  if (calibrated) model = 'B1';
  const g = createLoadingGame(Matter, seed, { vehicle, supplyVersion: 2 });
  enableSupply(g, version);
  Object.assign(g, {
    mode,
    model,
    supplyVersion: version,
    rule: mode === 'C' && profile === 'original' ? 'phy012.1' : rules,
    profile,
    trip,
    tripDuration: profile === 'original' ? 3.6 : trip.start + trip.cruise + trip.brake,
    arrivalTime: 0,
    arrivalLate: false,
    holdingBrake: false,
    cargoMoving: false,
    tripTime: 0,
    departed: false,
    firstTripLoss: null,
    departureScore: 0,
    tripDeduction: 0,
    tipped: false,
    travel: 0,
  });
  const releaseWorld = g.destroy.bind(g);
  let disposed = false;
  g.destroy = () => {
    if (!disposed) {
      disposed = true;
      releaseWorld();
    }
  };
  g.abandon = () => {
    if (g.phase === 'abandoned' || g.phase === 'finished') return false;
    g.phase = 'abandoned';
    g.destroy();
    return true;
  };
  Object.defineProperty(g, 'runState', {
    get() {
      if (g.phase === 'abandoned') return 'abandoned';
      if (g.phase === 'finished') return 'settled';
      if (!g.departed) return 'loading';
      if (g.phase === 'closing')
        return g.holdingBrake || (!calibrated && Math.abs(g.driveSpeed) < 3)
          ? 'settling'
          : 'braking';
      return g.driveStage === '减速' ? 'braking' : 'driving';
    },
  });
  if (mode === 'A') {
    const step = g.step.bind(g);
    g.step = (...args) => {
      if (!disposed) step(...args);
    };
    return g;
  }
  const { Body, Bodies, Composite, Engine, Vector } = Matter,
    spec = RIGS[vehicle];
  const world = g.engine.world,
    group = Body.nextGroup(true);
  g.engine.enableSleeping = false;
  g.loadBalance = false;
  for (const body of g.supports) {
    Composite.remove(world, body);
    Body.setStatic(body, false);
  }
  const floor = Bodies.rectangle(180, spec.floor + 20, 16000, 40, {
    isStatic: true,
    friction: 0.88,
  });
  const wheels = spec.axles.map((x) =>
    Bodies.circle(
      x,
      spec.floor - spec.radius,
      spec.radius,
      {
        friction: 0.9,
        frictionStatic: 1.1,
        frictionAir: 0.008,
        collisionFilter: { group },
      },
      32,
    ),
  );
  for (const w of wheels) Body.setMass(w, 1.8);
  // Copy the original contact geometry into a finite-mass chassis.
  const supports = g.supports.map((b) =>
    Bodies.rectangle(
      b.position.x,
      b.position.y,
      b.bounds.max.x - b.bounds.min.x,
      b.bounds.max.y - b.bounds.min.y,
      { friction: 0.85, frictionStatic: 1.2 },
    ),
  );
  g.supports.splice(0, g.supports.length, ...supports);
  g.deck = supports[0];
  const rigid = model === 'B0';
  const chassis = Body.create({
    parts: rigid ? [...supports, ...wheels] : supports,
    friction: 0.85,
    frictionStatic: 1.2,
    frictionAir: 0.007,
    collisionFilter: { group },
  });
  // Matter does not include a single supplied part as a child on all versions.
  if (!rigid && supports.length === 1) {
    g.deck = chassis.parts.at(-1);
    g.supports[0] = g.deck;
  }
  Body.setMass(chassis, spec.mass);
  const rollingInertia = wheels.map((w) => w.inertia);
  if (!rigid) for (const w of wheels) Body.setInertia(w, Infinity);
  const origin = { ...chassis.position };
  const sockets = wheels.map((w) => Vector.sub(w.position, origin));
  Composite.add(world, rigid ? [floor, chassis] : [floor, chassis, ...wheels]);
  Object.assign(g, {
    chassis,
    origin,
    wheels,
    floor,
    grounded: [false, false],
    peakAngle: 0,
    minWheelContacts: 2,
    driveStage: '',
    driveSpeed: 0,
    tripStartedX: 0,
  });
  g.route = productTrip ? createDeliveryRoute(profile, origin.x) : null;
  const feedback = createTensionFeedback();
  const originalDrop = g.drop.bind(g);
  g.drop = (...args) => {
    if (!originalDrop(...args)) return false;
    feedback.begin(g);
    return true;
  };
  const departureLanes = new WeakMap();
  const lane = (body) =>
    Vector.rotate(Vector.sub(body.position, chassis.position), -chassis.angle).x;
  const checkout = g.checkout.bind(g);
  g.checkout = () => {
    if (mode !== 'C') return checkout();
    if (g.phase !== 'ready' || !g.placed) return false;
    if (!rigid) wheels.forEach((w, i) => Body.setInertia(w, rollingInertia[i]));
    if (calibrated) parkedAt.fill(null);
    if (productTrip) {
      // Resolve short-lived contacts in loaded stacks more accurately from
      // departure onward. Loading stays identical to the frozen comparison.
      g.engine.positionIterations = 12;
      g.engine.velocityIterations = 16;
    }
    g.phase = 'transport';
    g.departed = true;
    g.departureScore = g.score;
    for (const parcel of g.cargo) departureLanes.set(parcel, lane(parcel.body));
    g.tripStartedX = chassis.position.x;
    g.calmTime = 0;
    g.phaseTime = 0;
    g.finishReason = 'transport';
    return true;
  };
  function suspension(i) {
    const w = wheels[i],
      r = Vector.rotate(sockets[i], chassis.angle);
    const socket = Vector.add(chassis.position, r);
    const delta = Vector.rotate(Vector.sub(w.position, socket), -chassis.angle);
    const velocity = Vector.rotate(
      {
        x: (w.velocity.x - chassis.velocity.x + chassis.angularVelocity * r.y) / MS,
        y: (w.velocity.y - chassis.velocity.y - chassis.angularVelocity * r.x) / MS,
      },
      -chassis.angle,
    );
    // Axle joint, including a progressive bump stop. All forces have an
    // equal and opposite partner on the chassis, even when a wheel is airborne.
    const force = Vector.rotate(
      {
        x: -0.01 * delta.x - 0.14 * velocity.x,
        y: -0.0038 * delta.y - 0.12 * velocity.y + 0.01 * Math.max(0, -delta.y - 9),
      },
      chassis.angle,
    );
    Body.applyForce(w, w.position, force);
    Body.applyForce(chassis, socket, Vector.neg(force));
  }
  const stationPairs = new Set();
  function contacts() {
    g.grounded.fill(false);
    for (const pair of g.engine.pairs.list) {
      if (!pair.isActive) continue;
      // A support can alternate across solver substeps. Retain only
      // contacts actually seen in this display step, never a stale support.
      if (calibrated && g.departed && g.phase === 'closing') stationPairs.add(pair);
      const other = pair.bodyA === floor ? pair.bodyB : pair.bodyB === floor ? pair.bodyA : null;
      if (!other) continue;
      const i = wheels.indexOf(other);
      if (i >= 0) g.grounded[i] = true;
      const parcel = other.parent.plugin.parcel;
      if (parcel && !parcel.lost) {
        if (g.departed && parcel.secured) {
          g.tripDeduction += parcel.shape.value;
          if (g.route && g.phase === 'closing' && g.holdingBrake)
            g.route.countingLoss += parcel.shape.value;
          g.firstTripLoss ??= {
            stage: g.runState,
            motion: g.driveStage,
            name: parcel.shape.name,
            shift: lane(parcel.body) - departureLanes.get(parcel),
          };
        }
        g.lose(parcel);
      }
    }
  }
  const parkedAt = [null, null];
  const observedPose = new Map();
  const caliperAt = [null, null];
  function advance() {
    stationPairs.clear();
    // Engage a friction-limited parking brake at the new contact patches only
    // after service braking has removed forward speed. No body is frozen.
    if (
      calibrated &&
      g.departed &&
      g.phase === 'closing' &&
      !g.holdingBrake &&
      g.grounded.some(Boolean) &&
      Math.abs(chassis.velocity.x) < 0.07 &&
      wheels.every((w) => Math.abs(w.velocity.x) < 0.1)
    )
      g.holdingBrake = true;
    const mass = chassis.mass + (rigid ? 0 : 3.6) + g.cargo.reduce((m, p) => m + p.body.mass, 0);
    const steps = productTrip && g.departed ? 8 : 4;
    for (let sub = 0; sub < steps; sub++) {
      const target = g.phase === 'transport' ? tripSpeed(g.tripTime, profile) : 0;
      for (let i = 0; i < 2; i++) {
        if (!rigid) suspension(i);
        if (productTrip && g.holdingBrake) {
          // A mechanical parking brake acts between hub and chassis. The
          // friction limit permits slip; no pose or velocity is overwritten.
          const w = wheels[i],
            angle = w.angle - chassis.angle,
            rate = (w.angularVelocity - chassis.angularVelocity) / MS;
          const maxTorque = w.mass * g.engine.gravity.scale * spec.radius * 0.75;
          const stiffness = w.inertia * 0.0004;
          caliperAt[i] ??= angle;
          caliperAt[i] = clamp(
            caliperAt[i],
            angle - maxTorque / stiffness,
            angle + maxTorque / stiffness,
          );
          const torque = clamp(
            stiffness * (caliperAt[i] - angle) - w.inertia * 0.032 * rate,
            -maxTorque,
            maxTorque,
          );
          w.torque += torque;
          chassis.torque -= torque;
        }
        if (!g.grounded[i]) {
          parkedAt[i] = null;
          continue;
        }
        const wheel = rigid ? chassis : wheels[i];
        if (!g.departed || g.holdingBrake) {
          // Static friction in the patch of a braked wheel. A lifted tire
          // immediately releases its anchor; excess force slips at the limit.
          const x = wheels[i].position.x;
          parkedAt[i] ??= x;
          const limit = mass * 0.00055,
            travelLimit = limit / 0.018;
          parkedAt[i] = clamp(parkedAt[i], x - travelLimit, x + travelLimit);
          const traction = clamp(
            (parkedAt[i] - x) * 0.018 - wheel.velocity.x * 0.003,
            -limit,
            limit,
          );
          Body.applyForce(wheel, wheels[i].position, { x: traction, y: 0 });
          continue;
        }
        // Ground traction / parking brake applied at the axle, never to a parcel.
        const accel = clamp((target - wheel.velocity.x * 60) * 9, -trip.traction, trip.traction);
        Body.applyForce(wheel, wheels[i].position, { x: (mass * 0.5 * accel) / 1e6, y: 0 });
      }
      Engine.update(g.engine, MS / steps);
      if (g.route && g.departed) g.route.observeX(chassis.position.x);
      contacts();
      if (Math.cos(chassis.angle) <= 0) g.tipped = true;
      g.peakAngle = Math.max(g.peakAngle, Math.abs(chassis.angle));
      if (g.placed)
        g.minWheelContacts = Math.min(g.minWheelContacts, g.grounded.filter(Boolean).length);
      if (g.tipped || g.lost >= 3) {
        if (g.route && g.departed && (g.phase === 'transport' || g.tipped))
          g.route.interrupted ??= g.tipped ? 'tip' : 'loss';
        if (g.phase !== 'closing') {
          g.phaseTime = 0;
          g.calmTime = 0;
          quietReference = null;
        }
        g.phase = 'closing';
        g.finishReason = g.tipped ? 'tip' : 'loss';
      }
    }
    g.driveSpeed = chassis.velocity.x * 60;
    if (g.departed) g.travel = chassis.position.x - g.tripStartedX;
  }
  let quietReference = null;
  function quietWindow(includeWheels = false) {
    // Solver velocities include contact corrections. Test actual poses over
    // the whole dwell window so sub-pixel resting jitter is not a deadlock.
    const bodies = [chassis, ...(includeWheels ? wheels : []), ...g.cargo.map((p) => p.body)];
    if (
      !quietReference ||
      quietReference.length !== bodies.length ||
      bodies.some((b, i) => {
        const q = quietReference[i];
        return (
          b !== q.body ||
          Math.hypot(b.position.x - q.x, b.position.y - q.y) > (includeWheels ? 0.9 : 1.4) ||
          Math.abs(b.angle - q.angle) > (includeWheels ? 0.012 : 0.018)
        );
      })
    ) {
      quietReference = bodies.map((b) => ({
        body: b,
        x: b.position.x,
        y: b.position.y,
        angle: b.angle,
      }));
      return false;
    }
    return true;
  }
  function supportedRest(atStation = false) {
    // Multiple lightly rocking stacks can leave the pose window on alternate
    // frames. Accept low-speed contact equilibrium while simulation stays live.
    if ((!atStation && g.phaseTime < 5) || !g.grounded.some(Boolean)) return false;
    if (atStation && wheels.some((w) => w.speed > 0.22 || Math.abs(w.angularVelocity) > 0.009))
      return false;
    const bodies = [chassis, ...g.cargo.map((p) => p.body)];
    if (!atStation && bodies.some((b) => b.speed > 0.22 || Math.abs(b.angularVelocity) > 0.009))
      return false;
    const reached = new Set([chassis, ...wheels]);
    const pairs = atStation ? stationPairs : g.engine.pairs.list.filter((pair) => pair.isActive);
    for (let previous = -1; reached.size !== previous; ) {
      previous = reached.size;
      for (const { bodyA, bodyB } of pairs) {
        if (reached.has(bodyA.parent)) reached.add(bodyB.parent);
        if (reached.has(bodyB.parent)) reached.add(bodyA.parent);
      }
    }
    return bodies.every((b) => reached.has(b));
  }
  function step() {
    if (disposed || g.phase === 'finished') return;
    g.elapsed += 1 / 60;
    g.phaseTime += 1 / 60;
    if (g.phase === 'transport') {
      g.tripTime += 1 / 60;
      g.driveStage =
        g.tripTime < trip.start
          ? '起步'
          : g.tripTime < trip.start + trip.cruise
            ? '运输中'
            : '减速';
      if (g.tripTime >= g.tripDuration) {
        g.phase = 'closing';
        g.phaseTime = 0;
        g.calmTime = 0;
      }
    }
    advance();
    if (g.route && g.departed) g.route.observeStop(g);
    const wobble = feedback.sample(g);
    if (wobble) g.events.push(wobble);
    if (g.phase !== 'closing' && g.phase !== 'settling') return;
    let calm;
    if (g.departed && g.phase === 'closing') {
      g.arrivalTime += 1 / 60;
      g.arrivalLate ||= g.arrivalTime >= 10;
    }
    if (calibrated && g.departed && g.phase === 'closing') {
      // Observe displacement after all contact solves. Matter velocity
      // contains corrections that can persist even on a stationary support.
      const bodies = [chassis, ...wheels, ...g.cargo.map((p) => p.body)];
      let slow = true,
        movingParcel = false;
      for (const body of bodies) {
        const old = observedPose.get(body);
        const moving =
          !old ||
          Math.hypot(body.position.x - old.x, body.position.y - old.y) > 0.3 ||
          Math.abs(body.angle - old.angle) > 0.006;
        if (moving) {
          slow = false;
          movingParcel ||= !!body.plugin.parcel;
        }
        observedPose.set(body, { x: body.position.x, y: body.position.y, angle: body.angle });
      }
      const quiet = quietWindow(true);
      const supported = supportedRest(true);
      g.cargoMoving =
        g.cargo.length > 0 && (movingParcel || (!quiet && g.holdingBrake) || !supported);
      calm = g.holdingBrake && slow && quiet && supported;
    } else {
      calm = quietWindow() || supportedRest();
      if (g.departed && g.phase === 'closing') g.cargoMoving = !calm && g.cargo.length > 0;
    }
    g.calmTime = calm ? g.calmTime + 1 / 60 : 0;
    if (g.phaseTime < 0.7 || g.calmTime < 0.55) return;
    // The existing full-world rest window also certifies the chassis and
    // both wheel poses, including cases with noisy solver velocities.
    if (g.route && g.departed && g.phase === 'closing') g.route.parked = true;
    const earned = g.cargo.filter((p) => !p.secured).reduce((n, p) => n + p.shape.value, 0);
    const bridge = g.cargo.some((p) => !p.secured && bridgePlacement(g, p));
    const closeCall = feedback.settled(g);
    for (const p of g.cargo) p.secured = true;
    const closing = g.phase === 'closing';
    g.phase = closing ? 'finished' : 'ready';
    g.phaseTime = 0;
    quietReference = null;
    g.events.push(closing ? { type: 'finished' } : { type: 'stable', earned, bridge, closeCall });
  }
  g.step = step;
  // Empty suspension settles before the first candidate or touch is displayed.
  for (let n = 0; n < 120; n++) advance();
  g.peakAngle = Math.abs(chassis.angle);
  return g;
}
