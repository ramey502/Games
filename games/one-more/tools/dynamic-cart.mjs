// Internal laboratory. Neither player entry point imports this world.
import { createParcelBody, partsOf, SHAPES } from '../src/shapes.mjs';

export function createCartLab(Matter, dynamic = false) {
  const { Bodies, Body, Engine, Composite, Query } = Matter;
  const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  engine.gravity.scale = 0.0015;
  const floor = Bodies.rectangle(180, 470, 1200, 20, { isStatic: true });
  const bed = Bodies.rectangle(180, 422, 156, 16);
  const wheels = [129, 231].map(x => Bodies.circle(x, 444, 16));
  const parts = [bed, ...wheels];
  for (const part of parts) part.friction = 0.85;
  // A parked, braked cart: wheels are rigid members with real floor contacts.
  const cart = Body.create({ parts, friction: 0.85, frictionStatic: 1.2, frictionAir: 0.012 });
  Body.setMass(cart, 6);
  if (!dynamic) Body.setStatic(cart, true);
  Composite.add(engine.world, [floor, cart]);
  const cargo = [];
  let tipped = false;
  return {
    cart, floor, cargo,
    get tipped() { return tipped; },
    drop(id, x, y, angle = 0) {
      if (tipped || ![x, y, angle].every(Number.isFinite)) return false;
      const shape = SHAPES.find(item => item.id === id);
      if (!shape) return false;
      const body = createParcelBody(Matter, shape, x, y, angle);
      const obstacles = [floor, cart, ...cargo.map(item => item.body)];
      if (partsOf(body).some(part => Query.collides(part, obstacles).length)) return false;
      Composite.add(engine.world, body);
      cargo.push({ body, shape });
      return true;
    },
    step() {
      for (let i = 0; i < 2; i++) Engine.update(engine, 1000 / 120);
      if (Math.cos(cart.angle) <= 0) tipped = true;
    },
    destroy() {
      Composite.clear(engine.world, false);
      Engine.clear(engine);
    },
  };
}
