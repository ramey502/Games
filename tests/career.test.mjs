import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCareer,
  normalizeCareer,
  careerGoal,
  canUseVehicle,
  availableSetup,
  newRunId,
} from '../src/career.mjs';
function disk(initial) {
  let value = initial;
  const io = {
    failRead: false,
    failWrite: false,
    read() {
      if (io.failRead) throw Error('read');
      return structuredClone(value);
    },
    write(next) {
      if (io.failWrite) throw Error('write');
      value = structuredClone(next);
    },
  };
  return io;
}
test('settled runs accumulate across reload; duplicate settlement never pays twice and a new retry pays', () => {
  const io = disk(),
    a = createCareer(io);
  a.credit('first-run', 128);
  a.credit('first-run', 128);
  assert.equal(a.snapshot.total, 128);
  assert.equal(a.snapshot.runs, 1);
  const b = createCareer(io);
  b.credit('first-run', 128);
  assert.equal(b.snapshot.total, 128);
  b.credit('retry-same-seed', 128);
  assert.equal(b.snapshot.total, 256);
  assert.equal(b.snapshot.runs, 2);
  assert.notEqual(newRunId(), newRunId());
});
test('the first unlock needs exactly 300 settled freight and spends none of it; unlocked setup survives reopening', () => {
  const io = disk(),
    a = createCareer(io);
  a.credit('a', 299);
  assert.equal(careerGoal(a.snapshot).remaining, 1);
  assert.equal(canUseVehicle(a.snapshot, 'tricycle'), false);
  a.prefer({ scene: 'market', vehicle: 'tricycle' });
  assert.equal(a.snapshot.preferred.vehicle, 'trolley');
  const receipt = a.credit('b', 1);
  assert.equal(receipt.newVehicle.id, 'tricycle');
  assert.equal(receipt.added, 1);
  assert.equal(a.snapshot.total, 300);
  assert.equal(careerGoal(a.snapshot).vehicle.id, 'shortbed');
  assert.equal(careerGoal(a.snapshot).remaining, 900);
  assert.equal(canUseVehicle(a.snapshot, 'flatbed'), true);
  a.prefer({ scene: 'market', vehicle: 'tricycle' });
  const b = createCareer(io);
  assert.equal(b.snapshot.total, 300);
  assert.deepEqual(b.snapshot.preferred, { scene: 'warehouse', vehicle: 'tricycle' });
  assert.equal(a.credit('b', 1).newVehicle, null);
});
test('failed writes preserve pending freight and retry saves it once without dropping other confirmed runs', () => {
  const io = disk(),
    a = createCareer(io);
  a.credit('a', 100);
  io.failWrite = true;
  const receipt = a.credit('b', 200);
  assert.equal(receipt.saved, false);
  assert.equal(a.snapshot.total, 300);
  a.credit('b', 200);
  assert.equal(a.snapshot.total, 300);
  assert.equal(io.read().total, 100);
  io.failWrite = false;
  a.flush();
  a.flush();
  assert.equal(createCareer(io).snapshot.total, 300);
  assert.equal(io.read().runs, 2);
});
test('a temporarily unreadable save is re-read before merging pending freight', () => {
  const io = disk(normalizeCareer({ version: 1, total: 284, runs: 1, paid: ['old'] }));
  io.failRead = true;
  const a = createCareer(io);
  a.credit('new', 16);
  assert.equal(a.saved, false);
  io.failRead = false;
  a.flush();
  assert.equal(a.snapshot.total, 300);
  assert.equal(io.read().runs, 2);
});
test('invalid progression cannot unlock vehicles; invalid payouts do not alter a valid save', () => {
  for (const raw of [
    null,
    [],
    { version: 1, total: -10 },
    { version: 1, total: Infinity },
    { version: 2, total: 900 },
    { version: 1, total: '300', preferred: { vehicle: 'tricycle' } },
  ]) {
    const state = normalizeCareer(raw);
    assert.equal(state.total, 0);
    assert.equal(canUseVehicle(state, 'tricycle'), false);
  }
  const a = createCareer(disk());
  a.credit('good', 16);
  for (const amount of [-1, 12.5, NaN, Infinity, '300'])
    assert.equal(a.credit('bad', amount).added, 0);
  assert.equal(a.snapshot.total, 16);
  assert.equal(a.snapshot.runs, 1);
  assert.deepEqual(availableSetup(a.snapshot, { scene: 'bad', vehicle: 'bad' }), {
    scene: 'warehouse',
    vehicle: 'trolley',
  });
});

test('the 1200 milestone retains both earlier cars and opens the heavier-freight vehicle without spending savings', () => {
  const io = disk(),
    a = createCareer(io);
  a.credit('past', 1199);
  assert.equal(canUseVehicle(a.snapshot, 'shortbed'), false);
  a.prefer({ vehicle: 'shortbed' });
  assert.equal(a.snapshot.preferred.vehicle, 'trolley');
  const result = a.credit('last', 1);
  assert.equal(result.newVehicle.id, 'shortbed');
  assert.equal(result.newVehicles.length, 1);
  assert.equal(result.after.total, 1200);
  assert.equal(careerGoal(result.after).vehicle, null);
  for (const id of ['trolley', 'flatbed', 'tricycle', 'shortbed'])
    assert.equal(canUseVehicle(result.after, id), true);
  a.prefer({ vehicle: 'shortbed' });
  const reopened = createCareer(io);
  assert.equal(reopened.snapshot.preferred.vehicle, 'shortbed');
  assert.equal(reopened.snapshot.total, 1200);
  assert.equal(reopened.credit('last', 1).newVehicle, null);
});
test('a settlement crossing multiple milestones reports all unlocks and previews the highest new vehicle', () => {
  const a = createCareer(disk()),
    result = a.credit('one-big-load', 1300);
  assert.deepEqual(
    result.newVehicles.map((v) => v.id),
    ['tricycle', 'shortbed'],
  );
  assert.equal(result.newVehicle.id, 'shortbed');
  assert.equal(result.added, 1300);
  assert.deepEqual(a.credit('one-big-load', 1300).newVehicles, []);
});
test('existing cumulative saves keep their value and newly reached milestones become available on reload', () => {
  const io = disk({
      version: 1,
      total: 1480,
      runs: 8,
      paid: ['past'],
      preferred: { scene: 'market', vehicle: 'tricycle' },
    }),
    a = createCareer(io);
  assert.equal(a.snapshot.total, 1480);
  assert.equal(a.snapshot.runs, 8);
  assert.equal(a.snapshot.preferred.vehicle, 'tricycle');
  assert.equal(canUseVehicle(a.snapshot, 'shortbed'), true);
  a.flush();
  assert.equal(io.read().total, 1480);
  assert.equal(io.read().preferred.vehicle, 'tricycle');
});
