import { drawParcel, drawVehicle, vehiclePreview } from './art.mjs';
import { DECK_Y, SHAPES } from './physics.mjs';

const find = (id) => SHAPES.find((shape) => shape.id === id);

export function drawSkillIllustration(ctx, { x, y, width, height }, { challenge, vehicle }) {
  ctx.save();
  const preview = vehiclePreview(vehicle);
  ctx.translate(x + width / 2, y + height * 0.76);
  ctx.scale(
    Math.min((width - 12) / preview.width, height / 196),
    Math.min((width - 12) / preview.width, height / 196),
  );
  ctx.translate(-preview.center, -DECK_Y);
  drawVehicle(ctx, vehicle);
  if (challenge.art === 'bridge') {
    drawParcel(ctx, find('square'), 128, DECK_Y - 28, 0);
    drawParcel(ctx, find('square'), 232, DECK_Y - 28, 0);
    drawParcel(ctx, find('long'), 180, DECK_Y - 70, 0);
    for (const support of [129, 231]) {
      ctx.beginPath();
      ctx.arc(support, DECK_Y - 58, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#fff1b5';
      ctx.fill();
    }
  } else if (challenge.art === 'balance') {
    drawParcel(ctx, find('ballast'), 180, DECK_Y - 49, Math.PI / 2, 0.85);
    ctx.beginPath();
    ctx.arc(180, DECK_Y - 54, 63, -2.77, 0.5);
    ctx.strokeStyle = '#a86d20';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(222, DECK_Y - 23);
    ctx.lineTo(236, DECK_Y - 23);
    ctx.lineTo(243, DECK_Y - 38);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(180, DECK_Y - 21, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#ffcf62';
    ctx.fill();
    ctx.strokeStyle = '#633625';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    for (const [id, x, y] of [
      ['square', 142, 385],
      ['square', 207, 385],
      ['flat', 176, 340],
      ['small', 176, 305],
    ])
      drawParcel(ctx, find(id), x, y, 0);
  }
  ctx.restore();
}
