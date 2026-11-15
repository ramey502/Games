const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

// This observer only reads the simulation. A leaning but motionless load is quiet.
export function createTensionFeedback() {
  let peak = 0,
    cues = 0,
    nextCue = 0,
    startingLoss = 0;
  return {
    begin(game) {
      peak = 0;
      cues = 0;
      startingLoss = game.lost;
    },
    sample(game) {
      if (!['ready', 'settling', 'closing'].includes(game.phase)) return null;
      const contacts = new Set();
      for (const pair of game.engine.pairs.list)
        if (pair.isActive) {
          contacts.add(pair.bodyA.parent || pair.bodyA);
          contacts.add(pair.bodyB.parent || pair.bodyB);
        }
      let strongest = null;
      for (const parcel of game.cargo) {
        const body = parcel.body;
        if (body.isSleeping || !contacts.has(body)) continue;
        const tilt = Math.abs(body.angle - (Math.round(body.angle / (Math.PI / 2)) * Math.PI) / 2);
        const turn = Math.abs(body.angularVelocity),
          slide = Math.abs(body.velocity.x);
        if (tilt < 0.045 || (turn < 0.002 && slide < 0.12)) continue;
        const strength = clamp((tilt - 0.045) / 0.22) * clamp(turn / 0.014 + slide / 1.6);
        if (!strongest || strength > strongest.strength)
          strongest = {
            type: 'wobble',
            strength,
            heavy: parcel.shape.mass >= 8,
            x: body.bounds.max.x + 5,
            y: (body.bounds.min.y + body.bounds.max.y) / 2,
          };
      }
      peak = Math.max(peak, strongest?.strength || 0);
      if (!strongest || strongest.strength < 0.16 || cues >= 2 || game.elapsed < nextCue)
        return null;
      nextCue = game.elapsed + 1.4;
      cues++;
      return strongest;
    },
    settled(game) {
      const closeCall = peak >= 0.32 && game.cargo.length > 1 && game.lost === startingLoss;
      peak = 0;
      return closeCall;
    },
  };
}

// A presentation clock, separate from physics and payout. It advances only in foreground.
export function createDeparture() {
  let elapsed = 0,
    running = false,
    duration = 1.3;
  return {
    get active() {
      return running;
    },
    get progress() {
      return duration ? clamp(elapsed / duration) : 0;
    },
    start(reason, count, reducedMotion = false) {
      elapsed = 0;
      running = reason === 'checkout' && count > 0 && !reducedMotion;
      duration = running ? 1.3 : 0;
      return running;
    },
    advance(dt) {
      if (!running) return false;
      elapsed = Math.min(duration, elapsed + Math.max(0, dt));
      if (elapsed < duration) return false;
      running = false;
      return true;
    },
    reset() {
      elapsed = 0;
      running = false;
      duration = 1.3;
    },
  };
}
