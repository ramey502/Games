import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createTensionFeedback, createDeparture } from '../src/feedback.mjs';
import { createGame, SHAPES } from '../src/physics.mjs';
import { createSound } from '../src/sound.mjs';

function observedLoad() {
  const body = {
    angle: 0.3,
    angularVelocity: 0.02,
    velocity: { x: 0.3, y: 0 },
    bounds: { min: { x: 150, y: 100 }, max: { x: 200, y: 150 } },
    isSleeping: false,
  };
  return {
    phase: 'settling',
    elapsed: 1,
    lost: 0,
    engine: { pairs: { list: [{ isActive: true, bodyA: body, bodyB: {} }] } },
    cargo: [
      { body, shape: { mass: 9 } },
      { body: { isSleeping: true }, shape: { mass: 1 } },
    ],
  };
}

test('wobble feedback reads contact motion, stays quiet for steady/airborne cargo and never alters bodies', () => {
  const g = observedLoad(),
    feedback = createTensionFeedback(),
    body = g.cargo[0].body;
  feedback.begin(g);
  const before = JSON.stringify(body);
  assert.equal(feedback.sample(g).type, 'wobble');
  assert.equal(JSON.stringify(body), before);
  assert.equal(feedback.sample(g), null, 'cue cooldown');
  g.elapsed += 1.5;
  assert.ok(feedback.sample(g));
  g.elapsed += 1.5;
  assert.equal(feedback.sample(g), null, 'at most two cues per placement');
  assert.equal(feedback.settled(g), true);

  for (const quiet of ['sleeping', 'stationary', 'airborne', 'upright']) {
    const load = observedLoad(),
      b = load.cargo[0].body,
      observer = createTensionFeedback();
    if (quiet === 'sleeping') b.isSleeping = true;
    if (quiet === 'stationary') {
      b.angularVelocity = 0;
      b.velocity.x = 0;
    }
    if (quiet === 'airborne') load.engine.pairs.list[0].isActive = false;
    if (quiet === 'upright') b.angle = Math.PI / 2;
    observer.begin(load);
    assert.equal(observer.sample(load), null, quiet);
    assert.equal(observer.settled(load), false, quiet);
  }
});

test('a close-call celebration resets each drop and never celebrates a loss', () => {
  const g = observedLoad(),
    feedback = createTensionFeedback();
  feedback.begin(g);
  feedback.sample(g);
  g.lost++;
  assert.equal(feedback.settled(g), false);
  feedback.begin(g);
  assert.equal(feedback.settled(g), false);
  g.elapsed += 2;
  feedback.sample(g);
  assert.equal(feedback.settled(g), true);
});

test('settlement feedback reports only newly secured freight, including zero after a lost drop', () => {
  const g = createGame(Matter, 0);
  const drop = (x) => {
    g.pairs[g.placed] = [SHAPES[1], SHAPES[0]];
    assert.ok(g.drop('flat', x, g.top - 70));
    for (let i = 0; i < 900 && g.phase !== 'ready'; i++) g.step();
    return g.drainEvents().find((e) => e.type === 'stable');
  };
  assert.equal(drop(180).earned, 16);
  assert.equal(drop(180).earned, 16);
  assert.equal(g.score, 32);
  const lost = drop(340);
  assert.equal(lost.earned, 0);
  assert.equal(lost.closeCall, false);
  assert.equal(g.score, 32);
  g.destroy();
});

test('real off-centre toolbox impact triggers tension then a safe recovery with the actual freight', () => {
  const g = createGame(Matter, 0);
  const drop = (id, x) => {
    g.pairs[g.placed] = [SHAPES.find((s) => s.id === id), SHAPES[1]];
    assert.ok(g.drop(id, x, g.top - 80));
    for (let i = 0; i < 900 && g.phase !== 'ready'; i++) g.step();
    return g.drainEvents();
  };
  drop('square', 180);
  const events = drop('toolbox', 200);
  assert.ok(events.some((e) => e.type === 'wobble'));
  const stable = events.find((e) => e.type === 'stable');
  assert.equal(stable.closeCall, true);
  assert.equal(stable.earned, 38);
  assert.equal(g.score, 50);
  assert.equal(g.lost, 0);
  g.destroy();
});

test('departure runs only for a loaded voluntary checkout, completes once and resets', () => {
  const clock = createDeparture();
  for (const args of [
    ['loss', 5],
    ['checkout', 0],
    ['checkout', 5, true],
  ]) {
    assert.equal(clock.start(...args), false);
    assert.equal(clock.advance(10), false);
    assert.equal(clock.progress, 0);
  }
  assert.equal(clock.start('checkout', 8), true);
  assert.equal(clock.advance(0.65), false);
  assert.equal(clock.progress, 0.5);
  assert.equal(clock.advance(0), false);
  assert.equal(clock.advance(0.65), true);
  assert.equal(clock.active, false);
  assert.equal(clock.progress, 1);
  assert.equal(clock.advance(1), false);
  clock.reset();
  assert.equal(clock.progress, 0);
});

test('muting and backgrounding stop even delayed audio voices without replaying them', () => {
  const voices = [],
    gains = [];
  const parameter = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const context = {
    state: 'running',
    currentTime: 1,
    destination: {},
    createOscillator() {
      const voice = {
        frequency: parameter,
        connect() {},
        disconnect() {},
        start(at) {
          this.at = at;
        },
        stop() {
          this.stops = (this.stops || 0) + 1;
        },
      };
      voices.push(voice);
      return voice;
    },
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime(gain) {
            gains.push(gain);
          },
        },
        connect() {},
        disconnect() {},
      };
    },
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    },
    resume() {
      this.state = 'running';
      return Promise.resolve();
    },
  };
  const sound = createSound(() => context);
  sound.unlock();
  sound.play('wobble', 1, true);
  assert.equal(voices.length, 3);
  assert.ok(Math.max(...gains) <= 0.016, 'tension sound stays quiet');
  sound.play('departure');
  assert.equal(voices.length, 8);
  sound.pause();
  assert.ok(
    voices.every((v) => v.stops === 2),
    'stop scheduled voices, including delayed wheel pulses',
  );
  sound.resume();
  assert.equal(voices.length, 8, 'resume never reschedules old effects');
  sound.play('cash');
  sound.toggle();
  assert.ok(voices.every((v) => v.stops === 2));
  sound.play('rescue');
  assert.equal(voices.length, 10, 'muted effects create no voices');
});

test('a spanning parcel earns bridge feedback only with two real lower contacts', () => {
  for (const pillars of [[140, 220], [180]]) {
    const g = createGame(Matter, 0);
    const drop = (id, x) => {
      g.pairs[g.placed] = [SHAPES.find((s) => s.id === id), SHAPES.find((s) => s.id === 'flat')];
      assert.ok(g.drop(id, x, g.top - 65));
      for (let i = 0; i < 900 && g.phase !== 'ready'; i++) g.step();
      return g.drainEvents().find((e) => e.type === 'stable');
    };
    for (const x of pillars) assert.equal(drop('square', x).bridge, false);
    const result = drop('long', 180);
    assert.equal(result.bridge, pillars.length === 2);
    assert.equal(result.earned, 22, 'clever placement changes feedback, not payout');
    assert.equal(g.lost, 0);
    g.destroy();
  }
});
