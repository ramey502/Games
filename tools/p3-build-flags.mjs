// These switches select release content only. Ad and payment permissions are
// deliberately absent and cannot be enabled through the build environment.
export const buildFlags = {
  __ONE_MORE_TRANSPORT_PREVIEW__: process.env.ONE_MORE_TRANSPORT_PREVIEW === '1',
  __ONE_MORE_P3__: process.env.ONE_MORE_P3 !== '0',
  __ONE_MORE_LIVE__: process.env.ONE_MORE_LIVE !== '0',
  __ONE_MORE_COSMETICS__: process.env.ONE_MORE_COSMETICS !== '0',
  __ONE_MORE_SHOP__: process.env.ONE_MORE_SHOP !== '0',
};
