/** Background follows the route at one third speed, with three recycled tiles. */
export const MAP_PARALLAX = 0.32;
export function mapBackdropLayout(offset: number, width: number, height: number, aspect: number) {
  const tileHeight = Math.max(height + 160, width / aspect);
  const phase = (((offset * MAP_PARALLAX) % tileHeight) + tileHeight) % tileHeight;
  return {
    width: tileHeight * aspect,
    height: tileHeight,
    centers: [-1, 0, 1].map((i) => phase + i * tileHeight),
  };
}
