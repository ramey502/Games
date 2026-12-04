// Shared by H5 and WeChat. An RC build can disable all P3 entry points.
export const transportPreviewEnabled = typeof __ONE_MORE_TRANSPORT_PREVIEW__ !== 'undefined' && __ONE_MORE_TRANSPORT_PREVIEW__;

const enabled = typeof __ONE_MORE_P3__ === 'undefined' || __ONE_MORE_P3__;

const live = enabled && (typeof __ONE_MORE_LIVE__ === 'undefined' || __ONE_MORE_LIVE__);
const cosmetics =
  enabled && (typeof __ONE_MORE_COSMETICS__ === 'undefined' || __ONE_MORE_COSMETICS__);
const shop = cosmetics && (typeof __ONE_MORE_SHOP__ === 'undefined' || __ONE_MORE_SHOP__);

export const P3_FLAGS = Object.freeze({
  liveOpsEnabled: live,
  dailyTasksEnabled: enabled,
  weeklyChallengesEnabled: enabled,
  limitedEventsEnabled: enabled,
  cosmeticsEnabled: cosmetics,
  cosmeticShopEnabled: shop,
  rewardedAdsEnabled: false,
  realPaymentsEnabled: false,
});
