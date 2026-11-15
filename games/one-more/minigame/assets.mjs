import { configureArt, uiRects, rotateRect } from '../src/art-textures.mjs';

export async function loadNativeArt(platform) {
  const names = [
    'yard',
    'parcels',
    'interface',
    'rotate-base-v3',
    'rotate-arrow',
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
  ];
  const loaded = await Promise.all(names.map((name) => platform.image(`assets/${name}.png`)));
  const images = Object.fromEntries(names.map((name, i) => [name, loaded[i]]));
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
  sprites.rotate = slice(images['rotate-base-v3'], rotateRect);
  sprites.arrow = images['rotate-arrow'];
  sprites.yard = images.yard;
  return sprites;
}
