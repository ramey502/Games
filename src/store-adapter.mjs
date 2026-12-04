import { P3_FLAGS } from './p3-flags.mjs';
import { COSMETICS } from './cosmetic-catalog.mjs';

// A future approved provider must verify completion, immutable SKU/price and receipts.
// No production offer, platform provider or credential is configured in this release.
export function createStoreAdapter({
  inventory,
  flags = P3_FLAGS,
  catalog = COSMETICS,
  offers = [],
  platform,
  approved = false,
  now = Date.now,
}) {
  const pending = new Set();
  const unavailable = () => ({ ok: false, reason: 'unavailable' });
  const day = (ms) => Math.floor((ms + 8 * 3600000) / 86400000);
  function available(offer) {
    if (
      !flags.cosmeticsEnabled ||
      !flags.cosmeticShopEnabled ||
      !approved ||
      !platform ||
      !offer?.sku
    )
      return false;
    if (
      !catalog.some(
        (item) =>
          item.enabled &&
          item.cosmeticId === offer.cosmeticId &&
          item.acquisitionSources.includes(offer.type),
      )
    )
      return false;
    if (offer.type === 'payment')
      return (
        flags.realPaymentsEnabled &&
        Number.isSafeInteger(offer.priceMinor) &&
        offer.priceMinor > 0 &&
        !!offer.currency &&
        typeof platform.purchase === 'function' &&
        typeof platform.verify === 'function'
      );
    return (
      offer.type === 'rewardedAd' &&
      flags.rewardedAdsEnabled &&
      typeof platform.watch === 'function' &&
      typeof platform.verify === 'function'
    );
  }
  function reachedLimit() {
    return catalog.some((item) => {
      const entry = inventory.acquisition(item.cosmeticId);
      return entry?.source === 'rewardedAd' && day(entry.acquiredAt) === day(Number(now()));
    });
  }
  async function complete(offer, receipt) {
    if (
      !receipt?.id ||
      receipt.sku !== offer.sku ||
      receipt.status !== 'complete' ||
      !(await platform.verify(offer, receipt))
    )
      return { ok: false, reason: 'unverified' };
    return inventory.grantOffer(offer.cosmeticId, receipt.id, offer.version, offer.type);
  }
  async function confirm(sku, { confirmed = false } = {}) {
    const offer = offers.find((item) => item.sku === sku);
    if (!available(offer) || !confirmed) return unavailable();
    if (inventory.hasEntitlement(offer.cosmeticId)) return { ok: true, alreadyOwned: true };
    const lock = offer.type === 'rewardedAd' ? 'rewardedAd' : sku;
    if (pending.has(lock) || (offer.type === 'rewardedAd' && reachedLimit()))
      return { ok: false, reason: 'limited' };
    pending.add(lock);
    try {
      const receipt = await (offer.type === 'payment'
        ? platform.purchase(offer)
        : platform.watch(offer));
      if (receipt?.status === 'cancelled') return { ok: false, reason: 'cancelled' };
      return await complete(offer, receipt);
    } catch {
      return { ok: false, reason: 'unavailable' };
    } finally {
      pending.delete(lock);
    }
  }
  async function restore() {
    if (
      !approved ||
      !flags.realPaymentsEnabled ||
      !offers.some((o) => o.type === 'payment' && available(o)) ||
      typeof platform?.restore !== 'function'
    )
      return unavailable();
    try {
      const receipts = await platform.restore();
      const results = [];
      for (const receipt of receipts) {
        const offer = offers.find(
          (o) => o.sku === receipt.sku && o.type === 'payment' && available(o),
        );
        if (offer) results.push(await complete(offer, receipt));
      }
      return { ok: results.every((r) => r.ok), results };
    } catch {
      return unavailable();
    }
  }
  return { listOffers: () => offers.filter(available), confirm, restore };
}
