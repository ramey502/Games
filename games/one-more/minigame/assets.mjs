import { configureArt, uiRects } from '../src/art-textures.mjs';

import { P3_FLAGS } from '../src/p3-flags.mjs';

export const NATIVE_ART = [
  'yard',
  'parcels',
  'interface',
  'cargo-foam',
  'cargo-toolbox',
  'cargo-ballast',
  'cargo-stool',
  'cargo-pot',
  'cargo-basket',
  'cargo-fridge',
  'cargo-gramophone',
  'wide-cart',
  'tricycle',
  'shortbed',
  'logo-overload',
  ...(P3_FLAGS.cosmeticsEnabled ? ['night-market'] : []),
];

export async function loadNativeArt(platform) {
  const loaded = await Promise.all(
    NATIVE_ART.map((name) =>
      name === 'night-market'
        ? platform.image('assets/night-market.png').catch(() => null)
        : platform.image(`assets/${name}.png`),
    ),
  );
  const images = Object.fromEntries(NATIVE_ART.map((name, i) => [name, loaded[i]]));
  configureArt(
    images.parcels,
    platform.createCanvas,
    {
      foam: images['cargo-foam'],
      toolbox: images['cargo-toolbox'],
      ballast: images['cargo-ballast'],
      stool: images['cargo-stool'],
      pot: images['cargo-pot'],
      basket: images['cargo-basket'],
      fridge: images['cargo-fridge'],
      gramophone: images['cargo-gramophone'],
    },
    { flatbed: images['wide-cart'], tricycle: images.tricycle, shortbed: images.shortbed },
  );
  const sprites = {};
  function slice(image, rect) {
    const canvas = platform.createCanvas();
    canvas.width = rect[2];
    canvas.height = rect[3];
    canvas.getContext('2d').drawImage(image, ...rect, 0, 0, rect[2], rect[3]);
    return canvas;
  }
  for (const [name, rect] of Object.entries(uiRects)) sprites[name] = slice(images.interface, rect);
  sprites.logo = images['logo-overload'];
  sprites.yard = images.yard;
  sprites.night = images['night-market'];
  return sprites;
}
