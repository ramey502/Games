import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createGame } from '../src/physics.mjs';
import { createLiveOps, LIVE_KEY } from '../src/live-ops.mjs';
import { localConfigProvider } from '../src/live-config.mjs';
import { createCosmeticInventory, COSMETIC_KEY } from '../src/cosmetic-inventory.mjs';
import { P3_FLAGS } from '../src/p3-flags.mjs';

function fixture(stamp = '2026-12-03T12:00:00+08:00') {
  const saved = new Map();
  let current = Date.parse(stamp);
  const options = {
    read: (key) => saved.get(key),
    write: (key, value) => saved.set(key, value),
    now: () => current,
    flags: { ...P3_FLAGS, cosmeticsEnabled: false, cosmeticShopEnabled: false },
  };
  const mon = createCosmeticInventory(options);
  options.grantEntitlement = mon.grantEntitlement;
  return {
    options,
    mon,
    saved,
    live: createLiveOps(options),
    at: (iso) => {
      current = Date.parse(iso);
    },
  };
}
function credited(n, details = {}) {
  return {
    phase: 'finished',
    cargo: Array.from({ length: n }, () => ({ secured: true })),
    score: n * 12,
    lost: 0,
    vehicle: { id: 'trolley' },
    ...details,
  };
}
function rows(live, kind) {
  return live.sections().find((s) => s.id === kind)?.rows ?? [];
}

test('daily goals are stable in UTC+8 and span normal and challenge receipts without replay credit', () => {
  const f = fixture('2026-12-03T23:59:59+08:00');
  const before = rows(f.live, 'daily');
  assert.equal(before.length, 3);
  const game = credited(3);
  assert.equal(f.live.recordRun({ runId: 'abc', game: { ...game, phase: 'ready' } }), false);
  f.live.recordRun({ runId: 'abc', game });
  const after = rows(f.live, 'daily');
  assert.ok(after.some((r) => r.progress > 0));
  const reloaded = createLiveOps(f.options);
  reloaded.recordRun({ runId: 'abc', game, haulMode: 'daily' });
  assert.deepEqual(rows(reloaded, 'daily'), after);
  f.at('2026-12-04T00:00:00+08:00');
  assert.ok(
    rows(f.live, 'daily').every((r) => r.progress === 0 && !after.some((a) => a.id === r.id)),
  );
  reloaded.recordRun({ runId: 'abc', game });
  assert.ok(rows(reloaded, 'daily').every((r) => r.progress === 0));
});
test('signed weekly run records only its own Monday week; retries keep and share single-run best', () => {
  const f = fixture('2026-12-06T23:59:59+08:00');
  const challenge = f.live.start('weekly');
  assert.equal(challenge.period, '2026-11-30');
  f.live.recordRun({ runId: 'normal', game: credited(4) });
  assert.equal(rows(f.live, 'weekly')[0].best, 0);
  f.live.recordRun({ runId: 'first', game: credited(6), challenge });
  f.live.recordRun({ runId: 'retry', game: credited(2), challenge });
  assert.equal(rows(f.live, 'weekly')[0].best, 6);
  assert.equal(rows(f.live, 'weekly')[0].status, 'ready');
  assert.match(f.live.weeklyShare(), /6 件/);
  f.at('2026-12-07T00:00:00+08:00');
  f.live.recordRun({ runId: 'too-late', game: credited(7), challenge });
  assert.equal(rows(f.live, 'weekly')[0].best, 0);
  assert.equal(f.live.weeklyShare(), '');
});
test('festival start/end and completed unclaimed rewards survive expiry and repeat entitlement delivery', () => {
  const f = fixture('2026-11-30T23:59:59+08:00');
  assert.equal(f.live.start('event'), null);
  f.at('2026-12-01T00:00:00+08:00');
  const challenge = f.live.start('event');
  f.live.recordRun({ runId: 'four', game: credited(4), challenge });
  const eventRow = rows(f.live, 'event').find((r) => r.id === challenge.objectiveId);
  assert.equal(eventRow.status, 'ready');
  f.at('2026-12-15T00:00:00+08:00');
  assert.equal(f.live.start('event'), null);
  assert.ok(rows(f.live, 'achievements').some((r) => r.id === eventRow.id));
  assert.ok(f.live.claim(eventRow.id).ok);
  const entitlement = f.mon.acquisition('badge-carnival');
  assert.equal(entitlement.sourceId, eventRow.id);
  assert.equal(entitlement.sourceVersion, '1.0');
  assert.ok(f.live.claim(eventRow.id).ok);
  assert.deepEqual(createCosmeticInventory(f.options).acquisition('badge-carnival'), entitlement);
  assert.equal(
    rows(f.live, 'achievements').some((r) => r.id === eventRow.id),
    false,
  );
  assert.deepEqual([...f.saved.keys()].sort(), [COSMETIC_KEY, LIVE_KEY].sort());
});
test('real settled physical cargo grants progress at checkout across runs and training; pending cargo does not', () => {
  const f = fixture();
  const game = createGame(Matter, 42);
  const shape = game.offers[0];
  assert.ok(game.drop(shape.id, 180, 260));
  assert.equal(f.live.recordRun({ runId: 'real', game }), false);
  for (let i = 0; i < 1200 && game.phase !== 'ready'; i++) game.step();
  assert.ok(game.checkout());
  for (let i = 0; i < 1200 && game.phase !== 'finished'; i++) game.step();
  const value = game.score;
  assert.ok(value > 0);
  assert.ok(f.live.recordRun({ runId: 'real', game }));
  assert.equal(game.score, value);
  game.destroy();
  f.live.recordRun({
    runId: 'bridge',
    game: credited(2),
    skillId: 'bridge',
    skillResult: { completed: true },
  });
  const lifetime = rows(createLiveOps(f.options), 'achievements');
  assert.equal(lifetime.find((r) => r.id.endsWith('/delivery-veteran')).progress, 3);
  assert.equal(lifetime.find((r) => r.id.endsWith('/bridge-skill')).status, 'ready');
});
test('disabled categories disappear without deleting saves; idempotent claim recovers after write failure', () => {
  const f = fixture();
  const id = f.live.start('event').objectiveId;
  f.live.recordRun({ runId: 'four', game: credited(4), challenge: f.live.start('event') });
  const original = f.saved.get(LIVE_KEY);
  const disabled = createLiveOps({ ...f.options, flags: { ...P3_FLAGS, liveOpsEnabled: false } });
  assert.equal(disabled.recordRun({ runId: 'x', game: credited(4) }), false);
  assert.deepEqual(disabled.sections(), []);
  assert.equal(f.saved.get(LIVE_KEY), original);
  const off = createLiveOps({
    ...f.options,
    flags: { ...P3_FLAGS, limitedEventsEnabled: false, dailyTasksEnabled: false },
  });
  assert.equal(off.start('event'), null);
  assert.deepEqual(rows(off, 'daily'), []);
  assert.equal(off.claim(id).ok, false);
  const fails = createLiveOps({ ...f.options, write: () => false });
  assert.equal(fails.claim(id).ok, false);
  const acquired = f.mon.acquisition('badge-carnival');
  assert.ok(acquired);
  assert.ok(f.live.claim(id).ok);
  assert.deepEqual(f.mon.acquisition('badge-carnival'), acquired);
});
test('unreadable, unknown and temporarily unwritable saves preserve prior state and pending receipts', () => {
  const f = fixture();
  let failRead = true,
    failWrite = true;
  f.live.recordRun({ runId: 'previous', game: credited(2) });
  const live = createLiveOps({
    ...f.options,
    read: (key) => {
      if (failRead) throw Error();
      return f.saved.get(key);
    },
    write: (key, value) => (failWrite ? false : f.saved.set(key, value)),
  });
  assert.equal(live.recordRun({ runId: 'retry', game: credited(4) }), false);
  failRead = false;
  assert.match(live.sections()[0].subtitle, /未保存/);
  failWrite = false;
  assert.equal(rows(live, 'achievements')[0].progress, 6);
  f.saved.set(LIVE_KEY, '{"schema":2}');
  assert.equal(live.recordRun({ runId: 'future', game: credited(4) }), false);
  assert.equal(f.saved.get(LIVE_KEY), '{"schema":2}');
});
test('provider fallback, content upgrade and reward snapshot use stable IDs across revisions', () => {
  const f = fixture();
  const fallback = createLiveOps({
    ...f.options,
    configProvider: () => {
      throw Error();
    },
  });
  assert.equal(rows(fallback, 'event').length, 3);
  const challenge = fallback.start('event');
  fallback.recordRun({ runId: 'one', game: credited(5), challenge });
  const revised = localConfigProvider().map((c) => ({ ...c, contentVersion: '1.1' }));
  const upgraded = createLiveOps({ ...f.options, configProvider: () => revised });
  assert.ok(upgraded.claim(challenge.objectiveId).ok);
  assert.equal(f.mon.acquisition('badge-carnival').sourceVersion, '1.0');
});

test('native run IDs remain idempotent after pruning eight-week-old receipts and rolling dates back', () => {
  const f = fixture();
  const oldId = f.options.now().toString(36) + '-1-abc';
  f.live.recordRun({ runId: oldId, game: credited(1) });
  f.at('2027-02-10T12:00:00+08:00');
  const newId = f.options.now().toString(36) + '-2-def';
  f.live.recordRun({ runId: newId, game: credited(2) });
  assert.deepEqual(Object.keys(JSON.parse(f.saved.get(LIVE_KEY)).receipts), ['run/' + newId]);
  assert.equal(rows(f.live, 'achievements')[0].progress, 3);
  f.at('2026-12-03T12:00:00+08:00');
  f.live.recordRun({ runId: oldId, game: credited(9) });
  assert.equal(rows(f.live, 'achievements')[0].progress, 3);
});

test('receipt describes this actual attempt after a past best and identifies an expired challenge', () => {
  const f = fixture();
  const token = f.live.start('weekly');
  f.live.recordRun({ runId: 'previous', game: credited(8), challenge: token });
  const result = f.live.challengeResult(token, credited(1));
  assert.equal(result.actual, 1);
  assert.equal(result.completed, false);
  assert.match(result.text, /本局 1\//);
  assert.equal(f.live.challengeResult(token, credited(10)).completed, true);
  f.at('2026-12-10T09:00:00+08:00');
  assert.equal(f.live.challengeResult(token, credited(10)).expired, true);
});

test('a reset device clock keeps the week spanning the Unix epoch playable', () => {
  const f = fixture('1970-01-01T00:00:00Z');
  assert.ok(rows(f.live, 'weekly').length);
  assert.ok(f.live.recordRun({ runId: 'clock-reset', game: credited(1) }));
});
