import { lazyNight } from './theme-assets.mjs';
import { configureArt, uiRects } from './art-textures.mjs';

import { P3_FLAGS, transportPreviewEnabled } from './p3-flags.mjs';

function image(name) {
  const asset = new Image();
  asset.src = new URL(`../assets/${name}.webp`, import.meta.url).href;
  return asset.decode().then(() => asset);
}

export async function loadArt(onThemeReady) {
  const [
    parcels,
    ui,
    yard,
    foam,
    toolbox,
    ballast,
    stool,
    pot,
    basket,
    fridge,
    gramophone,
    flatbed,
    tricycle,
    shortbed,
    logo,
  ] = await Promise.all([
    image('parcels'),
    image('interface'),
    image('yard'),
    image('cargo-foam'),
    image('cargo-toolbox'),
    image('cargo-ballast'),
    ...['stool', 'pot', 'basket', 'fridge', 'gramophone'].map((id) => image('cargo-' + id)),
    image('wide-cart'),
    image('tricycle'),
    image('shortbed'),
    image('logo-overload'),
  ]);
  configureArt(
    parcels,
    undefined,
    { foam, toolbox, ballast, stool, pot, basket, fridge, gramophone },
    { flatbed, tricycle, shortbed },
  );
  const art = { yard, logo };
  for (const [name, rect] of Object.entries(uiRects)) {
    const sprite = exposeSprite(ui, name, rect);
    if (transportPreviewEnabled && ['plaque', 'primary', 'coin'].includes(name)) art[name] = sprite;
  }
  exposeSprite(logo, 'logo', [0, 0, logo.width, logo.height]);
  return lazyNight(art, P3_FLAGS.cosmeticsEnabled, () => image('night-market'), onThemeReady);
}

// Slice the atlases once, at startup. CSS then reuses the original artwork.
function exposeSprite(atlas, name, rect) {
  const canvas = document.createElement('canvas');
  canvas.width = rect[2];
  canvas.height = rect[3];
  canvas.getContext('2d').drawImage(atlas, ...rect, 0, 0, canvas.width, canvas.height);
  document.documentElement.style.setProperty(`--art-${name}`, `url("${canvas.toDataURL()}")`);
  return canvas;
}
