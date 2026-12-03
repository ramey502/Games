import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createGame } from '../src/physics.mjs';
import {
  createRiskPresentation,
  describeCheckout,
  describeLoss,
  lossDetails,
  summarizeFreight,
} from '../src/risk-presentation.mjs';

const lost = (id, secured, value = 12) => ({
  type: 'lost',
  parcel: { id, secured, lost: true, shape: { id: 'square', value } },
});
const stable = (earned, flags = {}) => ({ type: 'stable', earned, ...flags });
const drop = { type: 'drop' };

test('checkout reads the current amount, permits zero after a try, and is disabled outside idle ready', () => {
  const describe = (phase, placed, score, held = null) =>
    describeCheckout({ phase, placed, score }, held);
  assert.deepEqual(describe('ready', 0, 0), { label: '收工', amount: '', disabled: true });
  assert.deepEqual(describe('ready', 1, 0), { label: '收工', amount: '¥0', disabled: false });
  assert.deepEqual(describe('ready', 2, 10000), {
    label: '收工',
    amount: '¥10000',
    disabled: false,
  });
  assert.deepEqual(describe('ready', 2, 50, 0), { label: '收工', amount: '¥50', disabled: true });
  for (const [phase, label] of [
    ['settling', '稳一稳…'],
    ['closing', '清点中'],
    ['finished', '已收工'],
  ]) {
    assert.deepEqual(describe(phase, 2, 94), { label, amount: '', disabled: true });
  }
});

test('classifies unearned and deducted freight and counts same-shape drops by unique parcel', () => {
  const risk = createRiskPresentation();
  const first = lost(4, false, 32);
  assert.deepEqual(describeLoss(first.parcel), { deducted: 0, unearned: 32 });
  risk.observe(drop);
  risk.observe(first);
  assert.deepEqual(risk.notice, { kind: 'unearned', lines: ['掉落 1 件 · 未赚 ¥32'] });
  const second = lost(3, true);
  risk.observe(second);
  assert.deepEqual(risk.notice, { kind: 'deduction', lines: ['掉落 2 件 · 扣回 ¥12', '未赚 ¥32'] });
  assert.equal(risk.observe(second), false);
  risk.observe(stable(0));
  assert.deepEqual(risk.notice.lines, ['掉落 2 件 · 扣回 ¥12', '未赚 ¥32']);
  const retained = { id: 2, lost: false, secured: true, shape: { value: 50 } };
  const snapshot = Object.freeze({
    score: 50,
    lost: 2,
    parcels: [first.parcel, second.parcel, retained],
  });
  assert.deepEqual(summarizeFreight(snapshot), { score: 50, lost: 2, deducted: 12, unearned: 32 });
  assert.equal(lossDetails(summarizeFreight(snapshot)), '已扣回 ¥12 · 未赚 ¥32');
  assert.equal(lossDetails({ deducted: 0, unearned: 0 }), '');
  risk.reset();
  assert.equal(risk.notice, null);
  assert.equal(risk.observe(first), true, 'parcel IDs may be reused after a new game');
});

test('earned and lost events in one round stay separate, including a loss delivered after the stable event', () => {
  for (const order of [
    [lost(1, true), stable(16)],
    [stable(16), lost(1, true)],
  ]) {
    const risk = createRiskPresentation();
    risk.observe(drop);
    for (const event of order) risk.observe(event);
    assert.deepEqual(risk.notice, {
      kind: 'deduction',
      lines: ['掉落 1 件 · 扣回 ¥12', '落稳 +¥16'],
    });
    assert.equal(risk.observe(stable(16)), false);
    risk.advance(1.79);
    assert.ok(risk.notice);
    risk.advance(0.02);
    assert.equal(risk.notice, null);
  }
});

test('only actual cues and positive earned events convey motion and success', () => {
  const risk = createRiskPresentation();
  risk.observe(drop);
  risk.observe({ type: 'impact', speed: 12 });
  assert.equal(risk.notice, null);
  risk.observe({ type: 'wobble' });
  assert.deepEqual(risk.notice.lines, ['货物在晃动']);
  risk.advance(0.65);
  assert.equal(risk.notice, null);
  risk.observe({ type: 'wobble' });
  risk.observe(stable(0, { closeCall: true }));
  assert.equal(risk.notice, null);
  for (const [event, expected] of [
    [stable(16), '+¥16'],
    [stable(22, { bridge: true }), '搭住了！ +¥22'],
    [stable(38, { closeCall: true }), '险险稳住！ +¥38'],
  ]) {
    risk.observe(drop);
    risk.observe(event);
    assert.deepEqual(risk.notice.lines, [expected]);
  }
  risk.observe(drop);
  risk.observe(stable(16), true);
  assert.equal(risk.notice, null, 'the first-run decision owns the success slot');
  risk.observe(drop);
  risk.observe(lost(3, true));
  risk.observe({ type: 'wobble' });
  assert.equal(risk.notice.kind, 'deduction');
  risk.observe({ type: 'finished' });
  assert.equal(risk.notice, null);
});

test('fixed seed strategy E yields two different real loss categories and the expected receipts', () => {
  const moves = [
    ['flat', 180, 350],
    ['long', 180, 320],
    ['small', 180, 285],
    ['square', 180, 232],
  ];
  for (const [last, expected, details] of [
    [null, 62, { lost: 0, deducted: 0, unearned: 0 }],
    [['ballast', 202, 190, 0], 50, { lost: 2, deducted: 12, unearned: 32 }],
    [['ballast', 202, 190, Math.PI], 94, { lost: 0, deducted: 0, unearned: 0 }],
    [['square', 202, 190, 0], 74, { lost: 0, deducted: 0, unearned: 0 }],
    [['ballast', 206, 190, 0], 94, { lost: 0, deducted: 0, unearned: 0 }],
  ]) {
    const game = createGame(Matter, 0, { vehicle: 'shortbed' });
    const risk = createRiskPresentation();
    const settle = (phase) => {
      for (let i = 0; i < 1200 && game.phase !== phase; i++) {
        game.step(1000 / 60);
        for (const event of game.drainEvents()) risk.observe(event);
      }
      assert.equal(game.phase, phase);
    };
    try {
      for (const move of last ? [...moves, last] : moves) {
        assert.ok(game.drop(...move));
        settle('ready');
      }
      if (expected === 50)
        assert.deepEqual(risk.notice.lines, ['掉落 2 件 · 扣回 ¥12', '未赚 ¥32']);
      assert.ok(game.checkout());
      settle('finished');
      assert.deepEqual(summarizeFreight(game), { score: expected, ...details });
      assert.equal(risk.notice, null);
    } finally {
      game.destroy();
    }
  }
});
