import test from 'node:test';
import assert from 'node:assert/strict';
import { createOnboarding, onboardingMessage, ONBOARDING_KEY } from '../src/onboarding.mjs';
import { rotationHelp, ROTATION_HELP_KEY } from '../src/interaction.mjs';

function player(entries = {}, total = 0) {
  const saves = new Map(Object.entries(entries));
  const read = (key) => saves.get(key);
  const write = (key, value) => saves.set(key, value);
  return {
    saves,
    open: () => createOnboarding({ read, write, total }),
    rotation: rotationHelp({
      read: () => read(ROTATION_HELP_KEY),
      write: (value) => write(ROTATION_HELP_KEY, value),
    }),
  };
}

const ready = { phase: 'ready', score: 16 };
const stable = { type: 'stable', earned: 16 };
const idle = { selected: null, activePointer: null, rotationNeeded: true };

test('starting to play hides the first hint but leaving before a paid settle keeps it available', () => {
  const p = player();
  const guide = p.open();
  assert.match(onboardingMessage(guide.hint(idle)), /先装第一件.*轻点装货区空白处/);
  guide.interact();
  assert.equal(guide.hint(idle), null);
  assert.equal(guide.settle({ type: 'stable', earned: 0 }, ready), false);
  assert.equal(guide.settle(stable, { ...ready, phase: 'settling' }), false);
  assert.equal(guide.settle({ type: 'drop', earned: 16 }, ready), false);
  assert.equal(p.saves.has(ONBOARDING_KEY), false);
  assert.equal(p.open().hint(idle).kind, 'intro');
  guide.restart();
  assert.equal(guide.hint(idle).kind, 'intro');
});

test('the first paid settle saves once and the decision expires or yields to input', () => {
  const p = player();
  const guide = p.open();
  assert.equal(guide.settle(stable, ready), true);
  assert.match(onboardingMessage(guide.hint(idle)), /稳住了！.*¥16.*结束本车并结算.*碰落已有货物/);
  assert.equal(p.saves.get(ONBOARDING_KEY), 1);
  guide.advance(3.5);
  assert.equal(guide.hint(idle).kind, 'decision');
  guide.advance(0.31);
  assert.equal(guide.hint(idle), null);
  assert.equal(guide.settle(stable, { ...ready, score: 32 }), false);
  guide.restart();
  assert.equal(guide.hint(idle), null);
  assert.equal(p.open().hint(idle), null);
  const secondPlayer = player().open();
  secondPlayer.settle(stable, ready);
  secondPlayer.interact();
  assert.equal(secondPlayer.hint(idle), null);
});

test('onboarding completion and actually learning to rotate stay independent', () => {
  const p = player();
  const guide = p.open();
  p.rotation.learn();
  assert.equal(p.saves.has(ONBOARDING_KEY), false);
  assert.equal(guide.hint({ ...idle, rotationNeeded: p.rotation.needed }).rotationNeeded, false);
  assert.doesNotMatch(onboardingMessage(guide.hint({ ...idle, rotationNeeded: false })), /旋转/);
  const other = player();
  const otherGuide = other.open();
  otherGuide.settle(stable, ready);
  otherGuide.restart();
  assert.equal(other.saves.has(ROTATION_HELP_KEY), false);
  const selection = { ...idle, selected: { rotationHint: true, dragging: false, age: 0 } };
  assert.equal(otherGuide.hint(selection).kind, 'rotation');
  assert.equal(otherGuide.hint({ ...selection, activePointer: 1 }), null);
  assert.equal(
    otherGuide.hint({ ...selection, selected: { ...selection.selected, dragging: true } }),
    null,
  );
});

test('returning career and vehicle saves bypass the full guide without writes or migration', () => {
  for (const p of [
    player({ 'one-more-career-v1': { total: 32 } }, 32),
    player({ 'one-more-best-warehouse-tricycle': '22' }),
    player({ 'one-more-best-market-shortbed': 103 }),
  ]) {
    const old = [...p.saves];
    const guide = p.open();
    assert.equal(guide.hint(idle), null);
    assert.equal(guide.settle(stable, ready), false);
    assert.deepEqual([...p.saves], old);
  }
});

test('storage errors preserve the session and allow the guide on a future session', () => {
  const broken = () => {
    throw Error('storage unavailable');
  };
  const open = () => createOnboarding({ read: broken, write: broken, total: 0 });
  const guide = open();
  assert.equal(guide.hint(idle).kind, 'intro');
  assert.equal(guide.settle(stable, ready), true);
  assert.equal(guide.hint(idle).kind, 'decision');
  guide.restart();
  assert.equal(guide.hint(idle), null);
  assert.equal(open().hint(idle).kind, 'intro');
});
