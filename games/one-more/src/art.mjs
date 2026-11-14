import { WIDTH, HEIGHT, DECK_Y, SHAPES } from './physics.mjs';

function rounded(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  points.slice(1).forEach((p) => ctx.lineTo(...p));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// All parcel art uses the same dimensions as its rigid body.
export function drawParcel(ctx, shape, x, y, angle = 0, scale = 1, alpha = 1, ghost = false) {
  const w = shape.width,
    h = shape.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= alpha;
  ctx.shadowColor = '#3c3a3029';
  ctx.shadowBlur = ghost ? 12 : 3;
  ctx.shadowOffsetY = ghost ? 8 : 3;
  ctx.lineWidth = 1.2;
  rounded(ctx, -w / 2, -h / 2, w, h, 2.5, shape.color, '#725a4060');
  ctx.shadowColor = 'transparent';
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 2);
  ctx.clip();
  const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 3, h / 2);
  grad.addColorStop(0, '#fff9d52e');
  grad.addColorStop(0.45, '#fff6d000');
  grad.addColorStop(1, '#67492d20');
  ctx.fillStyle = grad;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Fixed fibers avoid shimmering while the camera or parcel moves.
  for (let i = 0; i < 80; i++) {
    const px = (((i * 73 + w * 3) % 997) / 997) * w - w / 2;
    const py = (((i * 137 + h * 7) % 991) / 991) * h - h / 2;
    ctx.fillStyle = i % 2 ? '#fff2cc20' : '#7e533214';
    ctx.fillRect(px, py, 1 + (i % 3), 0.7);
  }
  ctx.fillStyle = shape.tape;
  ctx.globalAlpha *= 0.8;
  ctx.fillRect(-7, -h / 2, 14, h);
  ctx.globalAlpha /= 0.8;
  line(
    ctx,
    [
      [0, -h / 2],
      [0, h / 2],
    ],
    '#8b6f4438',
    0.7,
  );
  line(
    ctx,
    [
      [-w / 2 + 2, -h / 2 + 4],
      [w / 2 - 2, -h / 2 + 4],
    ],
    '#fff3cc59',
    1,
  );
  line(
    ctx,
    [
      [-w / 2 + 1, h / 2 - 4],
      [w / 2 - 1, h / 2 - 4],
    ],
    '#79563220',
    1.5,
  );
  line(
    ctx,
    [
      [-w / 2 + 5, -h / 2 + 1],
      [-w / 2 + 5, h / 2 - 1],
    ],
    '#88623725',
    0.7,
  );
  if (w > 70) {
    ctx.save();
    ctx.translate(w / 2 - 21, 0);
    ctx.rotate(-0.045);
    rounded(ctx, -12, -Math.min(10, h / 2 - 5), 23, Math.min(20, h - 10), 1, '#f8edd3dc');
    ctx.fillStyle = '#52604a';
    for (let i = 0; i < 11; i++) ctx.fillRect(-8 + i * 1.5, -3, i % 3 ? 0.6 : 1, 6);
    ctx.font = '3px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('KOU  /  001', 0, 7);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(-w / 2 + (w < 50 ? 11 : 15), h > 45 ? h / 2 - 17 : 0);
  ctx.strokeStyle = '#75583e';
  ctx.fillStyle = '#75583e';
  ctx.lineWidth = 1.1;
  if (shape.mark === 'up') {
    line(
      ctx,
      [
        [-6, 4],
        [-6, -5],
        [-9, -2],
      ],
      '#795a3b',
      1.3,
    );
    line(
      ctx,
      [
        [-6, -5],
        [-3, -2],
      ],
      '#795a3b',
      1.3,
    );
    line(
      ctx,
      [
        [2, 4],
        [2, -5],
        [-1, -2],
      ],
      '#795a3b',
      1.3,
    );
    line(
      ctx,
      [
        [2, -5],
        [5, -2],
      ],
      '#795a3b',
      1.3,
    );
    line(
      ctx,
      [
        [-9, 7],
        [6, 7],
      ],
      '#795a3b',
      1.2,
    );
  } else if (shape.mark === 'weight') {
    ctx.strokeStyle = '#475d43';
    ctx.strokeRect(-9, -9, 20, 18);
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#475d43';
    ctx.fillText('8 KG', 1, 0);
    ctx.font = '4px sans-serif';
    ctx.fillText('HEAVY', 1, 6);
  } else if (shape.mark === 'fragile') {
    line(
      ctx,
      [
        [-5, -8],
        [-4, -1],
        [0, 2],
        [4, -1],
        [5, -8],
        [-5, -8],
      ],
      '#795a3b',
      1,
    );
    line(
      ctx,
      [
        [0, 2],
        [0, 7],
        [-4, 7],
        [4, 7],
      ],
      '#795a3b',
      1,
    );
  } else {
    line(
      ctx,
      [
        [-9, 0],
        [9, 0],
      ],
      '#795a3b',
      1,
    );
    line(
      ctx,
      [
        [-6, -3],
        [-9, 0],
        [-6, 3],
      ],
      '#795a3b',
      1,
    );
    line(
      ctx,
      [
        [6, -3],
        [9, 0],
        [6, 3],
      ],
      '#795a3b',
      1,
    );
  }
  ctx.restore();
  ctx.restore();
  if (ghost) {
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    rounded(ctx, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 4, null, '#4b775c80');
  }
  ctx.restore();
}

export function drawChoice(canvas, shape) {
  const box = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * ratio);
  canvas.height = Math.round(box.height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const scale = Math.min((box.width - 14) / shape.width, (box.height - 5) / shape.height, 0.72);
  drawParcel(ctx, shape, box.width / 2, box.height / 2, -0.045, scale);
}

export function createRenderer(canvas, gameGetter, selectedGetter) {
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cssWidth = 360,
    cssHeight = 492,
    fit = 1,
    ox = 0,
    oy = 0;
  let zoom = 1,
    bump = 0,
    shake = 0;
  const particles = [],
    labels = [];
  // Cache the paper fibers and labels once; the animation only composites five textures.
  const sprites = new Map(
    SHAPES.map((shape) => {
      const sprite = document.createElement('canvas');
      sprite.width = (shape.width + 24) * 3;
      sprite.height = (shape.height + 24) * 3;
      const brush = sprite.getContext('2d');
      brush.scale(3, 3);
      drawParcel(brush, shape, (shape.width + 24) / 2, (shape.height + 24) / 2);
      return [shape.id, sprite];
    }),
  );
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    cssWidth = box.width;
    cssHeight = box.height;
    const dpr = Math.min(devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    fit = cssWidth / WIDTH;
    ox = (cssWidth - WIDTH * fit) / 2;
    oy = cssHeight - HEIGHT * fit;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  function worldTransform() {
    ctx.translate(ox + (WIDTH / 2) * fit, oy + DECK_Y * fit);
    ctx.scale(fit * zoom, fit * zoom);
    ctx.translate(-WIDTH / 2, -DECK_Y);
  }
  const worldPoint = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - ox - (WIDTH / 2) * fit) / (fit * zoom) + WIDTH / 2,
      y: (clientY - rect.top - oy - DECK_Y * fit) / (fit * zoom) + DECK_Y,
      fingerOffset: 44 / (fit * zoom),
    };
  };
  function background() {
    ctx.fillStyle = '#e9e9df';
    ctx.fillRect(0, 0, cssWidth, cssHeight);
    const bg = ctx.createLinearGradient(0, 0, 0, cssHeight);
    bg.addColorStop(0, '#f1eee2');
    bg.addColorStop(0.72, '#e9e9de');
    bg.addColorStop(1, '#dde4d7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
    const floor = oy + 454 * fit;
    ctx.fillStyle = '#d4decf';
    ctx.fillRect(0, floor, cssWidth, cssHeight - floor);
    line(
      ctx,
      [
        [0, floor],
        [cssWidth, floor],
      ],
      '#bdcbb87a',
      1,
    );
    // Warehouse shutters and a faded height ruler are quiet scenery.
    ctx.save();
    ctx.globalAlpha = 0.26;
    const doorW = cssWidth * 0.62,
      doorX = (cssWidth - doorW) / 2;
    rounded(ctx, doorX, cssHeight * 0.14, doorW, floor - cssHeight * 0.14, 8, '#d7dccc', '#bdc6b3');
    for (let y = cssHeight * 0.14 + 16; y < floor; y += 15)
      line(
        ctx,
        [
          [doorX + 2, y],
          [doorX + doorW - 2, y],
        ],
        '#b5c0ac',
        0.8,
      );
    ctx.restore();
    ctx.save();
    ctx.translate(cssWidth - 22, 0);
    for (let y = floor - 35; y > 65; y -= 22)
      line(
        ctx,
        [
          [0, y],
          [y % 2 ? 6 : 10, y],
        ],
        '#b0beab66',
        1,
      );
    ctx.restore();
    // A tiny plant and a folded sack keep the dock human in scale.
    ctx.save();
    ctx.translate(25, floor);
    ctx.scale(fit, fit);
    rounded(ctx, -9, -18, 18, 18, 3, '#b2bca0');
    line(
      ctx,
      [
        [0, -18],
        [-2, -47],
      ],
      '#95aa8b',
      2,
    );
    ctx.fillStyle = '#a8b79b';
    ctx.beginPath();
    ctx.ellipse(-7, -34, 5, 11, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(5, -42, 4, 9, 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 60; i++) {
      const x = (i * 123.3) % cssWidth,
        y = (i * 79.7) % cssHeight;
      ctx.fillStyle = '#68745c06';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  function cart(time) {
    const bob = reduced ? 0 : Math.sin(time * 26) * bump;
    ctx.save();
    ctx.translate(0, bob);
    ctx.fillStyle = '#3d574225';
    ctx.beginPath();
    ctx.ellipse(180, DECK_Y + 41, 132, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const x of [88, 272]) {
      rounded(ctx, x - 5, DECK_Y + 16, 10, 17, 2, '#42624d');
      ctx.beginPath();
      ctx.arc(x, DECK_Y + 31, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#344d3d';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, DECK_Y + 31, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#8d9f83';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, DECK_Y + 31, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#c7d2b9';
      ctx.fill();
    }
    // Handle is decorative, behind the cargo; the loading surface is the visible deck.
    line(
      ctx,
      [
        [302, DECK_Y + 12],
        [315, DECK_Y + 12],
        [330, DECK_Y - 44],
        [338, DECK_Y - 44],
      ],
      '#60846b',
      5,
    );
    line(
      ctx,
      [
        [330, DECK_Y - 44],
        [340, DECK_Y - 44],
      ],
      '#344f40',
      6,
    );
    ctx.lineWidth = 1;
    for (const part of gameGetter().order.decks) {
      rounded(ctx, part.x - part.width / 2, DECK_Y, part.width, 16, 3, '#50795c', '#3c624c');
      rounded(ctx, part.x - part.width / 2 + 1, DECK_Y, part.width - 2, 4, 2, '#8aa37c');
      line(
        ctx,
        [
          [part.x - part.width / 2 + 8, DECK_Y + 10],
          [part.x + part.width / 2 - 8, DECK_Y + 10],
        ],
        '#365b4599',
      );
    }
    ctx.restore();
  }
  function loadFrame() {
    const game = gameGetter(),
      { order } = game;
    ctx.save();
    rounded(
      ctx,
      order.left,
      order.ceiling,
      order.right - order.left,
      DECK_Y - order.ceiling,
      2,
      '#fff5d712',
    );
    ctx.setLineDash([5, 4]);
    line(
      ctx,
      [
        [order.left, DECK_Y],
        [order.left, order.ceiling],
        [order.right, order.ceiling],
        [order.right, DECK_Y],
      ],
      '#ab956495',
      1.2,
    );
    ctx.setLineDash([]);
    ctx.font = '600 9px -apple-system,sans-serif';
    ctx.fillStyle = '#9a875e';
    ctx.textAlign = 'right';
    ctx.fillText('装车限高', order.right, order.ceiling - 9);
    for (const fixture of order.fixtures) {
      const x = fixture.x - fixture.width / 2,
        y = DECK_Y - fixture.height;
      rounded(ctx, x, y, fixture.width, fixture.height, 5, '#b2b7a5', '#7b897278');
      rounded(ctx, fixture.x - 11, y - 5, 22, 6, 2, null, '#819077');
      line(
        ctx,
        [
          [x + 11, y + 2],
          [x + 11, DECK_Y - 2],
        ],
        '#8f9e86',
        3,
      );
      line(
        ctx,
        [
          [x + fixture.width - 11, y + 2],
          [x + fixture.width - 11, DECK_Y - 2],
        ],
        '#8f9e86',
        3,
      );
      ctx.textAlign = 'center';
      ctx.font = '8px -apple-system,sans-serif';
      ctx.fillStyle = '#51664e';
      ctx.fillText(fixture.name, fixture.x, y + fixture.height / 2 + 3);
    }
    if (order.gap) {
      ctx.fillStyle = '#b7784024';
      ctx.fillRect(order.gap.left, DECK_Y, order.gap.right - order.gap.left, 32);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a27951';
      ctx.font = '9px -apple-system,sans-serif';
      ctx.fillText('↓ 这里没车板 ↓', 180, DECK_Y + 23);
    }
    ctx.restore();
  }
  function targets() {
    const game = gameGetter();
    ctx.save();
    for (const [i, target] of game.targetStates.entries()) {
      const color = target.filled ? '#3d7955' : '#b38a42';
      ctx.setLineDash(target.filled ? [] : [3, 2]);
      ctx.lineWidth = 1.2;
      if (target.type === 'bridge') {
        line(
          ctx,
          [
            [140, target.y],
            [220, target.y],
          ],
          color,
          1.2,
        );
        line(
          ctx,
          [
            [140, target.y - 5],
            [140, target.y + 5],
          ],
          color,
          1.2,
        );
        line(
          ctx,
          [
            [220, target.y - 5],
            [220, target.y + 5],
          ],
          color,
          1.2,
        );
      }
      rounded(
        ctx,
        target.x - 11,
        target.y - 11,
        22,
        22,
        5,
        target.filled ? '#487855e8' : '#fff2cbe8',
        color,
      );
      ctx.setLineDash([]);
      ctx.fillStyle = target.filled ? '#fff8e0' : '#a17a39';
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px -apple-system,sans-serif';
      ctx.fillText(target.filled ? '✓' : String(i + 1), target.x, target.y + 4);
    }
    ctx.restore();
  }
  function ghost(selected) {
    if (!selected) return;
    const { shape, x, y, angle, visualAngle } = selected;
    const pos = gameGetter().placement(shape, x, y, angle);
    const okay = pos.valid && pos.supported;
    const color = okay ? '#4e8063' : '#bc6946';
    ctx.save();
    ctx.setLineDash([3, 5]);
    if (pos.supported) {
      rounded(
        ctx,
        pos.x - pos.width / 2,
        pos.landingY - pos.height / 2,
        pos.width,
        pos.height,
        2,
        okay ? '#71966a24' : '#c8684733',
        color,
      );
    }
    line(
      ctx,
      [
        [pos.x, pos.y + pos.height / 2 + 6],
        [pos.x, Math.min(DECK_Y + 12, pos.surface)],
      ],
      color + '65',
      1,
    );
    ctx.setLineDash([]);
    drawParcel(ctx, shape, pos.x, pos.y, visualAngle, 1, 0.84, true);
    ctx.font = '600 10px -apple-system,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    const labelX = Math.max(98, Math.min(262, pos.x));
    ctx.fillText(pos.reason || '松手放下 · 虚线是预计落点', labelX, pos.y - pos.height / 2 - 13);
    ctx.restore();
  }

  return {
    worldPoint,
    reset() {
      particles.length = 0;
      labels.length = 0;
      zoom = 1;
      bump = 0;
      shake = 0;
    },
    effect(event) {
      if (event.type === 'impact') {
        bump = Math.min(2, event.speed * 0.17);
        shake = reduced ? 0 : Math.min(1.4, event.speed * 0.11);
        if (!reduced)
          for (let i = 0; i < 7; i++)
            particles.push({
              x: event.x + (Math.random() - 0.5) * 35,
              y: event.y,
              vx: (Math.random() - 0.5) * 60,
              vy: -10 - Math.random() * 32,
              life: 0.4 + Math.random() * 0.3,
              age: 0,
            });
      }
      if (event.type === 'stable')
        labels.push({ text: '稳住了', x: 180, y: gameGetter().top - 13, age: 0, color: '#497359' });
      if (event.type === 'lost')
        labels.push({
          text: `−¥${event.parcel.shape.value}`,
          x: Math.max(50, Math.min(310, event.parcel.body.position.x)),
          y: DECK_Y - 20,
          age: 0,
          color: '#b96442',
        });
    },
    render(dt, time) {
      const game = gameGetter(),
        selected = selectedGetter();
      // The limited cargo area remains at a fixed scale within each screen size.
      // Leave room above the limit for the hand and the held parcel.
      const availableHeight = Math.max(140, cssHeight / fit - 170);
      const targetZoom = Math.min(1, availableHeight / (DECK_Y - game.order.ceiling + 94));
      if (!selected?.dragging) zoom += (targetZoom - zoom) * Math.min(1, dt * 8);
      if (selected)
        selected.visualAngle += (selected.angle - selected.visualAngle) * Math.min(1, dt * 20);
      const dpr = canvas.width / cssWidth;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      background();
      ctx.save();
      if (shake > 0.02) {
        ctx.translate(Math.sin(time * 75) * shake, Math.cos(time * 63) * shake);
        shake *= Math.exp(-dt * 12);
      }
      worldTransform();
      loadFrame();
      cart(time);
      for (const p of game.cargo) {
        const { position, angle } = p.body;
        ctx.save();
        ctx.translate(position.x, position.y);
        ctx.rotate(angle);
        ctx.drawImage(
          sprites.get(p.shape.id),
          -(p.shape.width + 24) / 2,
          -(p.shape.height + 24) / 2,
          p.shape.width + 24,
          p.shape.height + 24,
        );
        ctx.restore();
      }
      targets();
      ghost(selected);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age > p.life) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 90 * dt;
        ctx.globalAlpha = (1 - p.age / p.life) * 0.55;
        ctx.fillStyle = '#cbb492';
        ctx.fillRect(p.x, p.y, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;
      for (let i = labels.length - 1; i >= 0; i--) {
        const l = labels[i];
        l.age += dt;
        if (l.age > 1.1) {
          labels.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, (1.1 - l.age) * 3);
        ctx.fillStyle = l.color;
        ctx.font = 'bold 13px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(l.text, l.x, l.y - (reduced ? 0 : l.age * 16));
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      bump *= Math.exp(-dt * 6);
    },
  };
}
