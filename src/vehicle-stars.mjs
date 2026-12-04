const points = Array.from({ length: 10 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.PI / 5) * i;
  const radius = i % 2 === 0 ? 0.46 : 0.225;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
});
const inset = ([x, y], [nextX, nextY]) => [x + (nextX - x) * 0.19, y + (nextY - y) * 0.19];
const corners = points.map((point, i) => [
  inset(point, points.at(i - 1)),
  point,
  inset(point, points[(i + 1) % points.length]),
]);

export function drawMasteryStars(ctx, x, y, size, stars, pulse = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate((i - 1) * (size + 3), 0);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(...corners.at(-1)[2]);
    for (const [start, pivot, end] of corners) {
      ctx.lineTo(...start);
      ctx.quadraticCurveTo(...pivot, ...end);
    }
    ctx.closePath();
    const filled = i < stars;
    ctx.fillStyle = filled ? '#f5be40' : '#f3e8cc';
    ctx.strokeStyle = filled ? '#895321' : '#9b8261';
    ctx.lineWidth = 0.073;
    ctx.fill();
    ctx.stroke();
    if (filled) {
      ctx.beginPath();
      ctx.moveTo(-0.17, -0.13);
      ctx.lineTo(-0.065, -0.15);
      ctx.lineTo(-0.015, -0.24);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#fff1b5';
      ctx.lineWidth = 0.068;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
