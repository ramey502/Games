import { COSMETICS, DEFAULT_COSMETICS } from './cosmetic-catalog.mjs';
import { P3_FLAGS } from './p3-flags.mjs';

export const COSMETIC_KEY = 'one-more-cosmetics-v1';
const blank = () => ({ version: 1, owned: {}, loadouts: {} });
const failed = (reason) => ({ ok: false, reason });
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
export function createCosmeticInventory({
  read,
  write,
  now = Date.now,
  flags = P3_FLAGS,
  catalog = COSMETICS,
}) {
  const items = new Map(catalog.map((item) => [item.cosmeticId, item]));
  const listeners = new Set();
  let state = blank();
  function refresh() {
    const raw = read(COSMETIC_KEY);
    if (raw == null || raw === '') {
      state = blank();
      return;
    }
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (saved.version !== 1 || !record(saved.owned) || !record(saved.loadouts))
      throw new Error('未知库存格式');
    state = saved;
  }
  try {
    refresh();
  } catch {
    /* Default rendering remains available while storage is unavailable. */
  }
  const hasEntitlement = (id) =>
    items.get(id)?.acquisitionSources.includes('default') ||
    Object.prototype.hasOwnProperty.call(state.owned, id);
  function update(change) {
    let result;
    try {
      refresh();
      const next = { ...state, owned: { ...state.owned }, loadouts: { ...state.loadouts } };
      result = change(next);
      if (!result.ok || result.alreadyOwned) return result;
      if (write(COSMETIC_KEY, JSON.stringify(next)) === false) return failed('storage');
      state = next;
    } catch {
      return failed('storage');
    }
    for (const listener of listeners) listener();
    return result;
  }
  function grant(id, sourceId, sourceVersion, source) {
    const item = items.get(id);
    if (!item || !sourceId || !sourceVersion || !item.acquisitionSources.includes(source))
      return failed('unavailable');
    return update((next) => {
      if (hasEntitlement(id)) return { ok: true, alreadyOwned: true };
      if (!item.enabled) return failed('unavailable');
      next.owned[id] = { source, sourceId, sourceVersion, acquiredAt: Number(now()) };
      return { ok: true };
    });
  }
  function equipCosmetic(id, targetId) {
    const item = items.get(id);
    if (!flags.cosmeticsEnabled || !item || !item.compatibleVehicleIds.includes(targetId))
      return failed('incompatible');
    return update((next) => {
      if (!hasEntitlement(id)) return failed('locked');
      next.loadouts[targetId] = { ...next.loadouts[targetId], [item.category]: id };
      return { ok: true };
    });
  }
  function reset(targetId, category) {
    if (
      !flags.cosmeticsEnabled ||
      !catalog.some((item) => item.compatibleVehicleIds.includes(targetId))
    )
      return failed('incompatible');
    return update((next) => {
      if (category) {
        const loadout = { ...next.loadouts[targetId] };
        delete loadout[category];
        next.loadouts[targetId] = loadout;
      } else delete next.loadouts[targetId];
      return { ok: true };
    });
  }
  function equipped(targetId) {
    const result = { ...DEFAULT_COSMETICS };
    if (!flags.cosmeticsEnabled) return result;
    for (const [category, id] of Object.entries(state.loadouts[targetId] || {})) {
      const item = items.get(id);
      if (
        item?.category === category &&
        item.compatibleVehicleIds.includes(targetId) &&
        hasEntitlement(id)
      )
        result[category] = id;
    }
    return result;
  }
  return {
    hasEntitlement,
    equipped,
    equipCosmetic,
    previewCosmetic: (id) =>
      flags.cosmeticsEnabled && (items.get(id)?.enabled || hasEntitlement(id))
        ? items.get(id)
        : undefined,
    grantEntitlement: (id, source, version) => grant(id, source, version, 'live'),
    claimFree: (id) =>
      flags.cosmeticsEnabled && flags.cosmeticShopEnabled
        ? grant(id, 'free-catalog', items.get(id)?.version, 'free')
        : failed('disabled'),
    grantOffer: (id, transaction, version, source) => {
      const enabled =
        (source === 'payment' && flags.realPaymentsEnabled) ||
        (source === 'rewardedAd' && flags.rewardedAdsEnabled);
      return enabled && flags.cosmeticsEnabled && flags.cosmeticShopEnabled
        ? grant(id, transaction, version, source)
        : failed('disabled');
    },
    acquisition: (id) => (state.owned[id] ? { ...state.owned[id] } : null),
    unequipCosmetic: (category, target) => reset(target, category),
    restoreDefaults: (target) => reset(target),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
