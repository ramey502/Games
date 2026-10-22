import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoFire } from '../games/knockdown/assets/scripts/core/AutoFire';

test('each new press fires immediately, even with no time between taps', () => {
  const fire = new AutoFire();
  for (let i = 0; i < 100; i++) {
    assert.equal(fire.press(), true);
    assert.equal(fire.press(), false, 'duplicate down events must not fire twice');
    fire.release();
  }
  assert.equal(fire.tick(10), false);
});

test('holding for a second emits a steady stream and release stops immediately', () => {
  const fire = new AutoFire();
  let count = Number(fire.press());
  for (let i = 0; i < 60; i++) count += Number(fire.tick(1 / 60));
  assert.equal(count, 9);
  fire.release();
  assert.equal(fire.tick(1), false);
  assert.equal(fire.press(), true);
  assert.equal(fire.tick(0.01), false, 'a new press starts a fresh repeat timer');
});

test('cancel or background reset cannot resume old held input or emit catch-up shots', () => {
  const fire = new AutoFire();
  fire.press();
  fire.tick(0.1);
  fire.release();
  assert.equal(fire.tick(30), false);
  fire.press();
  assert.equal(fire.tick(5), true);
  assert.equal(fire.tick(0.001), false);
});
