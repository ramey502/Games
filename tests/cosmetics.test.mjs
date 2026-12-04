import test from 'node:test';
import assert from 'node:assert/strict';
import { COSMETICS } from '../src/cosmetic-catalog.mjs';
import { COSMETIC_KEY, createCosmeticInventory } from '../src/cosmetic-inventory.mjs';
import { createStoreAdapter } from '../src/store-adapter.mjs';
import { P3_FLAGS } from '../src/p3-flags.mjs';
import { SHAPES } from '../src/shapes.mjs';
import { VEHICLES } from '../src/routes.mjs';

function memory() {
  const map = new Map();
  return { read: (key) => map.get(key), write: (key, value) => map.set(key, value), map };
}

test('all four vehicles support four finishes, four wraps and two independent scene previews', () => {
  const inventory = createCosmeticInventory(memory());
  for (const [category, min] of [
    ['vehicle', 4],
    ['cargo', 4],
    ['scene', 2],
  ]) {
    const items = COSMETICS.filter((item) => item.category === category);
    assert.ok(items.length >= min);
    for (const item of items) {
      assert.ok(item.assetReference && item.description && item.version);
      assert.equal(inventory.previewCosmetic(item.cosmeticId), item);
      for (const vehicle of VEHICLES) assert.ok(item.compatibleVehicleIds.includes(vehicle.id));
      if (category === 'cargo')
        for (const shape of SHAPES) assert.ok(item.cargoIds.includes(shape.id));
    }
  }
});

test('shop confirmation, awarded cosmetics, individual vehicle loadouts and resets survive reload', () => {
  const storage = memory(),
    otherSave = '{"total":828}';
  storage.write('one-more-career-v1', otherSave);
  const inv = createCosmeticInventory(storage);
  assert.equal(inv.hasEntitlement('scene-yard'), true);
  assert.equal(inv.equipCosmetic('scene-night', 'trolley').reason, 'locked');
  assert.ok(inv.claimFree('scene-night').ok);
  assert.ok(inv.equipCosmetic('scene-night', 'trolley').ok);
  assert.equal(inv.equipped('flatbed').scene, 'scene-yard');
  assert.equal(inv.equipCosmetic('scene-night', 'unknown').ok, false);
  assert.equal(inv.claimFree('vehicle-festival').ok, false);
  assert.equal(inv.grantEntitlement('missing', 'weekly', 'v1').ok, false);
  assert.ok(inv.grantEntitlement('vehicle-festival', 'weekly:1', 'v1').ok);
  const original = storage.read(COSMETIC_KEY);
  assert.ok(inv.grantEntitlement('vehicle-festival', 'weekly:1', 'v2').alreadyOwned);
  assert.equal(storage.read(COSMETIC_KEY), original);
  const reopened = createCosmeticInventory(storage);
  assert.equal(reopened.acquisition('vehicle-festival').sourceVersion, 'v1');
  assert.ok(reopened.equipCosmetic('vehicle-festival', 'shortbed').ok);
  assert.equal(reopened.equipped('shortbed').vehicle, 'vehicle-festival');
  assert.ok(reopened.unequipCosmetic('scene', 'trolley').ok);
  assert.equal(reopened.equipped('trolley').scene, 'scene-yard');
  reopened.restoreDefaults('shortbed');
  assert.equal(reopened.equipped('shortbed').vehicle, 'vehicle-classic');
  assert.ok(reopened.hasEntitlement('vehicle-festival'));
  assert.equal(storage.read('one-more-career-v1'), otherSave);
});

test('closing the shop, ending the event and hiding cosmetics do not revoke rewards', () => {
  const store = memory();
  const hidden = createCosmeticInventory({
    ...store,
    flags: { ...P3_FLAGS, cosmeticShopEnabled: false, cosmeticsEnabled: false },
  });
  assert.equal(hidden.claimFree('scene-night').ok, false);
  assert.ok(hidden.grantEntitlement('badge-carnival', 'ended-event', 'v1').ok);
  assert.equal(hidden.equipCosmetic('badge-carnival', 'trolley').ok, false);
  const retired = COSMETICS.map((i) =>
    i.cosmeticId === 'badge-carnival' ? { ...i, enabled: false } : i,
  );
  const reopened = createCosmeticInventory({ ...store, catalog: retired });
  assert.ok(reopened.equipCosmetic('badge-carnival', 'trolley').ok);
  assert.equal(reopened.equipped('trolley').badge, 'badge-carnival');
});

test('unreadable storage, future schemas and failed writes never overwrite older possessions', () => {
  const store = memory();
  store.write(COSMETIC_KEY, '{"version":4}');
  const inv = createCosmeticInventory(store);
  assert.equal(inv.claimFree('vehicle-city').reason, 'storage');
  assert.equal(store.read(COSMETIC_KEY), '{"version":4}');
  store.map.clear();
  const broken = createCosmeticInventory({ ...store, write: () => false });
  assert.equal(broken.claimFree('vehicle-city').reason, 'storage');
  assert.equal(broken.hasEntitlement('vehicle-city'), false);
  assert.ok(inv.claimFree('vehicle-city').ok);
  const concurrent = createCosmeticInventory(store);
  assert.ok(inv.claimFree('scene-night').ok);
  assert.ok(concurrent.claimFree('cargo-gift').ok);
  assert.ok(concurrent.hasEntitlement('scene-night'));
});

test('production money and ad offers stay closed even when given platform methods', async () => {
  const inventory = createCosmeticInventory(memory());
  const platform = {
    purchase: () => assert.fail(),
    watch: () => assert.fail(),
    verify: () => assert.fail(),
  };
  const store = createStoreAdapter({
    inventory,
    platform,
    approved: true,
    offers: [{ sku: 'demo', type: 'payment' }],
  });
  assert.deepEqual(store.listOffers(), []);
  assert.equal((await store.confirm('demo', { confirmed: true })).ok, false);
  assert.equal((await store.restore()).ok, false);
});

test('synthetic adapter only grants verified completed fixed offers and caps rewarded ads across reload', async () => {
  const flags = { ...P3_FLAGS, realPaymentsEnabled: true, rewardedAdsEnabled: true };
  const clock = () => Date.UTC(2026, 11, 3, 4);
  const catalog = ['payment', 'rewardedAd', 'rewardedAd'].map((type, i) => ({
    ...COSMETICS[1],
    cosmeticId: 'fixture-' + i,
    acquisitionSources: [type],
  }));
  const offers = catalog.map((item, i) => ({
    sku: 'test-' + i,
    cosmeticId: item.cosmeticId,
    type: item.acquisitionSources[0],
    version: 1,
    priceMinor: 300,
    currency: 'CNY',
  }));
  const storage = memory();
  let status = 'cancelled';
  const receipt = (offer) => ({ id: offer.sku + '-transaction', sku: offer.sku, status });
  const platform = {
    purchase: receipt,
    watch: receipt,
    verify: (o, r) => r.status === 'complete',
    restore: () => [receipt(offers[0])],
  };
  const inventory = createCosmeticInventory({ ...storage, flags, catalog, now: clock });
  const options = { inventory, catalog, offers, flags, platform, approved: true, now: clock };
  const store = createStoreAdapter(options);
  assert.equal((await store.confirm('test-0')).ok, false);
  assert.equal((await store.confirm('test-0', { confirmed: true })).reason, 'cancelled');
  status = 'partial';
  assert.equal((await store.confirm('test-1', { confirmed: true })).ok, false);
  assert.equal(inventory.hasEntitlement('fixture-1'), false);
  status = 'complete';
  assert.ok((await store.confirm('test-0', { confirmed: true })).ok);
  assert.ok((await store.restore()).ok);
  assert.ok((await store.confirm('test-1', { confirmed: true })).ok);
  const reopened = createStoreAdapter({
    ...options,
    inventory: createCosmeticInventory({ ...storage, flags, catalog, now: clock }),
  });
  assert.equal((await reopened.confirm('test-2', { confirmed: true })).reason, 'limited');
});
