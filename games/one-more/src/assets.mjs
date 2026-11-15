import { configureArt, uiRects, rotateRect } from './art-textures.mjs';

function image(name) {
  const asset = new Image();
  asset.src = new URL(`../assets/${name}.webp`, import.meta.url).href;
  return asset.decode().then(() => asset);
}

export async function loadArt() {
  const [
    parcels,
    ui,
    rotateBase,
    ,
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
  ] = await Promise.all([
    image('parcels'),
    image('interface'),
    image('rotate-base-v3'),
    image('yard'),
    image('cargo-foam'),
    image('cargo-toolbox'),
    image('cargo-ballast'),
    ...['stool', 'pot', 'basket', 'fridge', 'gramophone'].map((id) => image('cargo-' + id)),
    image('wide-cart'),
    image('tricycle'),
    image('shortbed'),
  ]);
  configureArt(
    parcels,
    undefined,
    { foam, toolbox, ballast, stool, pot, basket, fridge, gramophone },
    { flatbed, tricycle, shortbed },
  );
  for (const [name, rect] of Object.entries(uiRects)) {
    exposeSprite(ui, name, rect);
  }
  exposeSprite(rotateBase, 'rotate', rotateRect);
}

// Slice the atlases once, at startup. CSS then reuses the original artwork.
function exposeSprite(atlas, name, rect) {
  const canvas = document.createElement('canvas');
  canvas.width = rect[2];
  canvas.height = rect[3];
  canvas.getContext('2d').drawImage(atlas, ...rect, 0, 0, canvas.width, canvas.height);
  document.documentElement.style.setProperty(`--art-${name}`, `url("${canvas.toDataURL()}")`);
}
