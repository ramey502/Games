import { drawParcel, drawVehicle, vehiclePreview } from './art.mjs';
import { DECK_Y } from './physics.mjs';
import { resolveYard } from './cosmetic-paint.mjs';
export { bindCosmetics, resolveYard } from './cosmetic-paint.mjs';

export function drawCosmeticPreview(
  ctx,
  { x, y, w, h },
  { vehicle, shape, art, inventory, cosmeticId },
) {
  if (!vehicle || !shape || w <= 0 || h <= 0) return;
  const candidate = inventory.previewCosmetic(cosmeticId);
  const appearance = { ...inventory.equipped(vehicle.id) };
  if (candidate?.compatibleVehicleIds.includes(vehicle.id))
    appearance[candidate.category] = cosmeticId;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.clip();
  ctx.fillStyle = '#f2deb8';
  ctx.fillRect(x, y, w, h);
  const bg = resolveYard(art, vehicle.id, appearance);
  if (bg?.width) {
    const scale = Math.max(w / bg.width, h / bg.height);
    ctx.drawImage(
      bg,
      x + (w - bg.width * scale) / 2,
      y + (h - bg.height * scale) * 0.56,
      bg.width * scale,
      bg.height * scale,
    );
  }
  const preview = vehiclePreview(vehicle);
  const scale = Math.min(
    (w * 0.84) / preview.width,
    (h * 0.86) / (Math.max(shape.height, 67) + 60),
  );
  ctx.save();
  ctx.translate(x + w * 0.5, y + h * 0.9 - 54 * scale);
  ctx.scale(scale, scale);
  ctx.translate(-preview.center, -DECK_Y);
  drawVehicle(ctx, vehicle, appearance);
  drawParcel(ctx, shape, 180, DECK_Y - shape.height / 2, 0, 1, 1, false, appearance);
  ctx.restore();
  const badge = appearance.badge && inventory.previewCosmetic(appearance.badge);
  if (badge) {
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(badge.displayName).width + 18;
    ctx.fillStyle = '#704225';
    ctx.beginPath();
    ctx.roundRect(x + 7, y + 6, width, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffe391';
    ctx.fillText(badge.displayName, x + 16, y + 15);
  }
  ctx.restore();
}
