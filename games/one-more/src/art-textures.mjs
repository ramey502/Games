// Pixel bounds shared by the browser and native WeChat renderers.
export const parcelRects = {
  square: [104, 111, 304, 309],
  flat: [566, 186, 404, 167],
  long: [1048, 222, 464, 94],
  tall: [167, 563, 179, 394],
  heavy: [572, 629, 387, 282],
};
export const cartRect = [1041, 610, 462, 322];
export const uiRects = {
  logo: [26, 188, 477, 166],
  plaque: [538, 195, 461, 151],
  shelf: [12, 1218, 490, 183],
  coin: [599, 1122, 324, 332],
  primary: [527, 663, 477, 225],
};
export const rotateRect = [117, 108, 1007, 1055];
export let parcelAtlas;
export let cargoSprites = {};
export let vehicleSprites = {};
let canvasFactory = () => document.createElement('canvas');
export function configureArt(atlas, factory, cargo = {}, vehicles = {}) {
  parcelAtlas = atlas;
  cargoSprites = cargo;
  vehicleSprites = vehicles;
  if (factory) canvasFactory = factory;
}
export function createArtCanvas() {
  return canvasFactory();
}
