import { loadout, drawStyledVehicle, drawCargoMark } from './cosmetic-paint.mjs';
import { arrival, emptyPlayfield } from './interaction.mjs';
import { WIDTH, DECK_Y, SHAPES, parcelPose } from './physics.mjs';
import {
  parcelAtlas,
  parcelRects,
  cartRect,
  createArtCanvas,
  cargoSprites,
  vehicleSprites,
} from './art-textures.mjs';
import { localPolygons } from './shapes.mjs';
import { drawOnboarding, ROTATION_CHIP } from './onboarding-art.mjs';
import { HEIGHT_LIMIT } from './transport-orders.mjs';
import { balanceNotice, createLoadBalance, loadMoment, rotatePoint, tiltPose } from './load-balance.mjs';

const CLOSE_ZOOM = 1.35;
const FLOOR_Y = DECK_Y + 56;
const FLOOR_INSET = 24;

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  points.slice(1).forEach((p) => ctx.lineTo(...p));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function outlinedText(ctx, text, x, y, size, color = '#fff2ad') {
  ctx.font = `900 ${size}px -apple-system, "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.22;
  ctx.strokeStyle = '#6b3029';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

let flatTexture;
function flatParcelTexture(shape) {
  if (flatTexture) return flatTexture;
  const texture = createArtCanvas();
  texture.width = shape.width * 3;
  texture.height = shape.height * 3;
  const brush = texture.getContext('2d');
  const [sx, sy, sw, sh] = parcelRects.flat;
  const imageScale = texture.height / sh;
  const left = 84,
    middle = 32,
    right = sw - left - middle;
  const leftWidth = left * imageScale,
    rightWidth = right * imageScale;
  // Extend a plain strip of cardboard; tape, label and corners scale uniformly.
  // Composite once so a shadow is applied to the whole box, never to slice seams.
  brush.drawImage(parcelAtlas, sx, sy, left, sh, 0, 0, leftWidth, texture.height);
  brush.drawImage(
    parcelAtlas,
    sx + left,
    sy,
    middle,
    sh,
    leftWidth,
    0,
    texture.width - leftWidth - rightWidth,
    texture.height,
  );
  brush.drawImage(
    parcelAtlas,
    sx + left + middle,
    sy,
    right,
    sh,
    texture.width - rightWidth,
    0,
    rightWidth,
    texture.height,
  );
  flatTexture = texture;
  return texture;
}

function parcelPath(ctx, shape) {
  ctx.beginPath();
  if (shape.geometry) {
    const polygons = shape.outline
      ? [shape.outline.map(([x, y]) => ({ x, y }))]
      : localPolygons(shape);
    for (const vertices of polygons) {
      ctx.moveTo(vertices[0].x, vertices[0].y);
      for (const p of vertices.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
    }
    return;
  }
  ctx.roundRect(-shape.width / 2, -shape.height / 2, shape.width, shape.height, 3);
}
function silhouette(ctx, shape, x, y, angle, fill, stroke) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  parcelPath(ctx, shape);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

// Artwork and the held silhouette follow the same cargo geometry.
export function drawParcel(ctx, shape, x, y, angle = 0, scale = 1, alpha = 1, ghost = false, appearance = loadout()) {
  const w = shape.width,
    h = shape.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= alpha;
  ctx.shadowColor = ghost ? '#fff7e4' : '#51292e55';
  ctx.shadowBlur = ghost ? 3 : 2;
  ctx.shadowOffsetY = ghost ? 0 : 2;
  if (shape.artwork) {
    ctx.drawImage(cargoSprites[shape.artwork], -w / 2, -h / 2, w, h);
  } else if (shape.id === 'flat') {
    ctx.drawImage(flatParcelTexture(shape), -w / 2, -h / 2, w, h);
  } else {
    ctx.drawImage(parcelAtlas, ...parcelRects[shape.texture || shape.id], -w / 2, -h / 2, w, h);
  }
  ctx.shadowColor = 'transparent';
  drawCargoMark(ctx, shape, appearance.cargo);
  if (ghost) {
    ctx.lineWidth = 1.7;
    silhouette(ctx, shape, 0, 0, 0, '#a09ae16e', '#fff8ee');
  }
  ctx.restore();
}

const CHOICE_ANGLE = -0.025;
const choiceBounds = (shape) => ({
  width: shape.width * Math.cos(CHOICE_ANGLE) + shape.height * Math.abs(Math.sin(CHOICE_ANGLE)),
  height: shape.height * Math.cos(CHOICE_ANGLE) + shape.width * Math.abs(Math.sin(CHOICE_ANGLE)),
});
const CHOICE_WIDTH = Math.max(...SHAPES.map((shape) => choiceBounds(shape).width));
const CHOICE_HEIGHT = choiceBounds(SHAPES.find((shape) => shape.id === 'tall')).height;

// Stretch only the empty middle of the bed; wheels, handles and engine retain scale.
function drawExtendedBed(ctx, sprite, x, y, width, height, extra, start, end) {
  const left = start * width,
    right = (1 - end) * width;
  ctx.drawImage(sprite, 0, 0, sprite.width * start, sprite.height, x, y, left, height);
  ctx.drawImage(
    sprite,
    sprite.width * start,
    0,
    sprite.width * (end - start),
    sprite.height,
    x + left,
    y,
    width - left - right + extra,
    height,
  );
  ctx.drawImage(
    sprite,
    sprite.width * end,
    0,
    sprite.width * (1 - end),
    sprite.height,
    x + width - right + extra,
    y,
    right,
    height,
  );
}

export function vehiclePreview(vehicle) {
  // Includes the tricycle's decorative cab, which is not a physics support.
  return vehicle.id === 'tricycle'
    ? { center: 228.5, width: vehicle.deckWidth + 117, height: 106 }
    : { center: 180, width: vehicle.deckWidth + 32, height: vehicle.id === 'trolley' ? 124 : 110 };
}

export function drawVehicle(ctx, vehicle, appearance = loadout(vehicle?.id), pose) {
  drawStyledVehicle(ctx, vehicle, appearance, DECK_Y, drawBaseVehicle, pose);
}

function drawBaseVehicle(ctx, vehicle) {
  if (vehicle?.id === 'shortbed') {
    const sprite = vehicleSprites.shortbed;
    // Source deck x151..1616, y386; crop origin48,223 and size1579×653.
    const width = 168 / 0.928,
      height = (width * sprite.height) / sprite.width;
    drawExtendedBed(
      ctx,
      sprite,
      180 - vehicle.deckWidth / 2 - width * 0.0652,
      DECK_Y - height * 0.25,
      width,
      height,
      vehicle.deckWidth - 168,
      0.56,
      0.58,
    );
    return;
  }

  if (vehicle?.id === 'tricycle') {
    const sprite = vehicleSprites.tricycle;
    const width = 168 / 0.634,
      height = (width * sprite.height) / sprite.width;
    drawExtendedBed(
      ctx,
      sprite,
      180 - vehicle.deckWidth / 2,
      DECK_Y - height * 0.477,
      width,
      height,
      vehicle.deckWidth - 168,
      0.33,
      0.47,
    );
    return;
  }
  if (vehicle?.id === 'flatbed') {
    const sprite = vehicleSprites.flatbed;
    const width = vehicle.deckWidth / 0.928,
      height = (width * sprite.height) / sprite.width;
    ctx.drawImage(
      sprite,
      180 - vehicle.deckWidth / 2 - width * 0.066,
      DECK_Y - height * 0.411,
      width,
      height,
    );
    return;
  }
  const scale = 156 / 407;
  ctx.drawImage(
    parcelAtlas,
    ...cartRect,
    102 + (cartRect[0] - 1095) * scale,
    DECK_Y + (cartRect[1] - 807) * scale,
    cartRect[2] * scale,
    cartRect[3] * scale,
  );
}

export function drawChoice(canvas, shape) {
  const box = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * ratio);
  canvas.height = Math.round(box.height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  return drawChoiceInRect(ctx, shape, box.width, box.height);
}

export function drawChoiceInRect(ctx, shape, width, height) {
  const box = { width, height };
  const bounds = choiceBounds(shape);
  // Give compact cargo a readable shelf preview without changing its in-world size.
  // The fixed size curve preserves small/large distinctions across every offer pair.
  const commonScale = Math.min(
    (box.width - 12) / CHOICE_WIDTH,
    (box.height - 12) / CHOICE_HEIGHT,
    1.3,
  );
  const enlargement = Math.min(
    1.8,
    Math.max(1, Math.sqrt(CHOICE_WIDTH / Math.max(bounds.width, bounds.height))),
  );
  const scale = Math.min(
    commonScale * enlargement,
    (box.width - 12) / bounds.width,
    (box.height - 12) / bounds.height,
  );
  const parcelWidth = bounds.width * scale;
  const parcelHeight = bounds.height * scale;
  const x = box.width / 2;
  const y = box.height - 6 - parcelHeight / 2;
  ctx.fillStyle = '#56303735';
  ctx.beginPath();
  ctx.ellipse(box.width / 2, box.height - 4, shape.width * scale * 0.48, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  drawParcel(ctx, shape, x, y, CHOICE_ANGLE, scale);
  return {
    left: x - parcelWidth / 2,
    top: y - parcelHeight / 2,
    width: parcelWidth,
    height: parcelHeight,
  };
}

export function createRenderer(canvas, gameGetter, selectedGetter, environment = {}) {
  const ctx = canvas.getContext('2d');
  const motionPreference =
    environment.reducedMotion == null ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = environment.reducedMotion ?? motionPreference.matches;
  const getBounds = environment.getBounds || (() => canvas.getBoundingClientRect());
  const getPixelRatio = environment.getPixelRatio || (() => devicePixelRatio || 1);
  let cssWidth = 360,
    cssHeight = 492,
    fit = 1;
  const initialZoom = () => {
    const v = gameGetter().vehicle;
    return Math.min(
      CLOSE_ZOOM,
      (WIDTH - 16) / (2 * Math.max(94, v.deckWidth / 2 + 20, v.viewReach || 0)),
    );
  };
  let zoom = initialZoom(),
    bump = 0,
    shake = 0;
  const balance = createLoadBalance();
  let lean = { angle: 0, level: 'level' };
  let pose = tiltPose(gameGetter().vehicle, 0);
  let moment = 0, nextSample = 0;
  const liveTilt = () => !!gameGetter().loadBalance;
  const particles = [],
    rings = [],
    wobbles = [];
  const sprites = new Map();
  function cargoSprite(shape) {
    const appearance = loadout(gameGetter().vehicle.id);
    const key = shape.id + '/' + appearance.cargo;
    if (sprites.has(key)) return sprites.get(key);
    const sprite = createArtCanvas();
    sprite.width = (shape.width + 24) * 3;
    sprite.height = (shape.height + 24) * 3;
    const brush = sprite.getContext('2d');
    brush.scale(3, 3);
    drawParcel(brush, shape, (shape.width + 24) / 2, (shape.height + 24) / 2, 0, 1, 1, false, appearance);
    sprites.set(key, sprite);
    return sprite;
  }
  const resize = () => {
    const box = getBounds();
    cssWidth = box.width;
    cssHeight = box.height;
    const dpr = Math.min(getPixelRatio(), 2.5);
    const width = Math.round(cssWidth * dpr), height = Math.round(cssHeight * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    fit = cssWidth / WIDTH;
  };
  if (environment.observeResize !== false) new ResizeObserver(resize).observe(canvas);
  resize();
  function worldTransform() {
    // Zoom around the ground, keeping the wheels above the compact control area.
    ctx.translate(cssWidth / 2, cssHeight - FLOOR_INSET);
    ctx.scale(fit * zoom, fit * zoom);
    ctx.translate(-WIDTH / 2, -FLOOR_Y);
  }
  const worldPoint = (clientX, clientY, screenLift = 0) => {
    const rect = getBounds();
    return rotatePoint({
      x: (clientX - rect.left - cssWidth / 2) / (fit * zoom) + WIDTH / 2,
      y: (clientY - screenLift - rect.top - cssHeight + FLOOR_INSET) / (fit * zoom) + FLOOR_Y,
    }, pose, true);
  };
  const screenPoint = (x, y) => {
    const rect = getBounds();
    const point = rotatePoint({ x, y }, pose);
    return {
      x: rect.left + cssWidth / 2 + (point.x - WIDTH / 2) * fit * zoom,
      y: rect.top + cssHeight - FLOOR_INSET + (point.y - FLOOR_Y) * fit * zoom,
    };
  };
  function rotationGuide(game, selected) {
    const stage = getBounds();
    const point = (x, y) => worldPoint(stage.left + x, stage.top + y);
    const preview = game.placement(selected.shape, selected.x, selected.y, selected.angle);
    const occupied = game.cargo.map(({ body }) => body.bounds);
    occupied.push({
      min: { x: preview.x - preview.width / 2, y: preview.y - preview.height / 2 },
      max: { x: preview.x + preview.width / 2, y: preview.y + preview.height / 2 },
    });
    const clear = (x, y, w, h) => {
      const points = [point(x - 3, y - 3), point(x + w + 3, y - 3),
        point(x - 3, y + h + 3), point(x + w + 3, y + h + 3)];
      const min = { x: Math.min(...points.map((p) => p.x)), y: Math.min(...points.map((p) => p.y)) };
      const max = { x: Math.max(...points.map((p) => p.x)), y: Math.max(...points.map((p) => p.y)) };
      // Leave the trolley handle and cab clear as well as the actual colliders.
      if (max.y >= DECK_Y - (x < cssWidth / 2 ? 76 : 43)) return false;
      return !occupied.some(
        (b) => min.x < b.max.x && max.x > b.min.x && min.y < b.max.y && max.y > b.min.y,
      );
    };
    const right = cssWidth - ROTATION_CHIP.width - 8;
    const chip =
      [43, 77, 111]
        .flatMap((y) => [right, 8].map((x) => ({ x, y })))
        .find(({ x, y }) => clear(x, y, ROTATION_CHIP.width, ROTATION_CHIP.height)) ??
      { x: right, y: 43 };
    const target = [98, 124, 150]
      .flatMap((y) => [cssWidth - 24, 24].map((x) => ({ x, y })))
      .find(({ x, y }) => {
        const onChip =
          x + 12 >= chip.x &&
          x - 12 <= chip.x + ROTATION_CHIP.width &&
          y + 12 >= chip.y &&
          y - 12 <= chip.y + ROTATION_CHIP.height;
        return (
          !onChip &&
          clear(x - 12, y - 12, 24, 24) &&
          emptyPlayfield(environment.Matter, game, selected, point(x, y))
        );
      });
    return { chip, target };
  }
  function drawRiskNotice(notice, game) {
    const income = notice.kind === 'income';
    const deduction = notice.kind === 'deduction' || notice.kind === 'lean-critical';
    const size = income ? 16 : 13;
    ctx.save();
    ctx.font = `750 ${size}px -apple-system, "PingFang SC", sans-serif`;
    const width = Math.min(
      cssWidth - 16,
      Math.max(...notice.lines.map((line) => ctx.measureText(line).width)) + 28,
    );
    const height = 14 + notice.lines.length * 20;
    const mid = (cssWidth - width) / 2;
    const stage = getBounds();
    const cargo = game.cargo;
    const y = 56;
    const x =
      [mid, cssWidth - width - 8, 8].find((left) => {
        const points = [
          worldPoint(stage.left + left - 4, stage.top + y - 4),
          worldPoint(stage.left + left + width + 4, stage.top + y - 4),
          worldPoint(stage.left + left - 4, stage.top + y + height + 4),
          worldPoint(stage.left + left + width + 4, stage.top + y + height + 4),
        ];
        const min = { x: Math.min(...points.map((p) => p.x)), y: Math.min(...points.map((p) => p.y)) };
        const max = { x: Math.max(...points.map((p) => p.x)), y: Math.max(...points.map((p) => p.y)) };
        return cargo.every(
          ({ body: { bounds } }) =>
            max.x <= bounds.min.x ||
            min.x >= bounds.max.x ||
            max.y <= bounds.min.y ||
            min.y >= bounds.max.y,
        );
      }) ?? mid;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 10);
    ctx.fillStyle = income ? '#6b3029' : deduction ? '#ffe6cc' : '#fff3d4';
    ctx.strokeStyle = income ? '#ffda86' : '#713a2d';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [i, line] of notice.lines.entries()) {
      ctx.fillStyle = income ? '#fff0a1' : deduction && i === 0 ? '#94392e' : '#553028';
      ctx.fillText(line, x + width / 2, y + 17 + i * 20, width - 12);
    }
    ctx.restore();
  }
  function cartShadow(bob) {
    ctx.save();
    ctx.translate(0, bob);
    ctx.fillStyle = '#35335a44';
    ctx.beginPath();
    const vehicle = gameGetter().vehicle;
    const preview = vehiclePreview(vehicle);
    ctx.ellipse(
      preview.center,
      pose.y,
      preview.width / 2,
      8,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }
  function spatialGuides(game) {
    const { min, max } = game.deck.bounds;
    const center = (min.x + max.x) / 2;
    ctx.save();
    ctx.setLineDash([3, 6]);
    line(ctx, [[center, DECK_Y - 3], [center, DECK_Y - 98]], '#fff4cd86', 1.25);
    ctx.setLineDash([]);
    line(ctx, [[min.x, DECK_Y - 4], [max.x, DECK_Y - 4]], '#fff5c496', 2);
    for (const x of [min.x, max.x]) {
      line(ctx, [[x, DECK_Y - 2], [x, DECK_Y - 12]], '#ffebad9a', 2);
      for (const height of [32, 64, 96])
        line(ctx, [[x - 3, DECK_Y - height], [x + 3, DECK_Y - height]], '#fff4cd86', 1.5);
    }
    ctx.restore();
  }
  function ghost(selected) {
    if (!selected) return;
    const { shape, x, y, angle, visualAngle, dragging } = selected;
    const pos = gameGetter().placement(shape, x, y, angle);
    ctx.save();
    // Keep the landing outline readable in screen pixels as a tall stack zooms out.
    const worldPerPixel = 1 / (fit * zoom);
    ctx.lineWidth = 2.6 * worldPerPixel;
    if (pos.supported)
      silhouette(ctx, shape, pos.x, pos.landingY, angle, null, '#473527aa');
    ctx.lineWidth = 1.4 * worldPerPixel;
    ctx.setLineDash([4 * worldPerPixel, 3 * worldPerPixel]);
    if (pos.supported) {
      silhouette(ctx, shape, pos.x, pos.landingY, angle, '#fff5b52a', '#fff5bfaa');
    }
    const start = pos.y + pos.height / 2 + 6;
    const end = Math.min(DECK_Y + 12, pos.surface - 5);
    if (end > start) {
      line(
        ctx,
        [
          [pos.x, start],
          [pos.x, end],
        ],
        pos.supported ? '#fff9e7e6' : '#ffce8c',
        2.2,
      );
      ctx.setLineDash([]);
      line(
        ctx,
        [
          [pos.x - 4, end - 5],
          [pos.x, end],
          [pos.x + 4, end - 5],
        ],
        '#fff9e7',
        2.2,
      );
    }
    ctx.setLineDash([]);
    const lift = reduced ? 1 : arrival(selected.age);
    drawParcel(ctx, shape, pos.x, pos.y, dragging ? angle : visualAngle, 0.94 + lift * 0.06, 0.9, true);
    const hintY = pos.y - pos.height / 2 - 13;
    const hintX = Math.max(86, Math.min(274, pos.x));
    if (!pos.supported) outlinedText(ctx, '小心，下面没有支撑', hintX, hintY, 10, '#ffe2aa');
    else if (dragging) outlinedText(ctx, '松手放下', hintX, hintY, 11);
    ctx.restore();
  }
  return {
    resize,
    worldPoint,
    screenPoint,
    get balanceNotice() { return liveTilt() ? balanceNotice(lean.level, lean.angle) : null; },
    reducedMotion: reduced,
    heldPlacement(selected, clientX, clientY) {
      const { shape, angle } = selected;
      const visualAngle = angle + pose.angle;
      const halfWidth = (Math.abs(Math.cos(visualAngle)) * shape.width +
        Math.abs(Math.sin(visualAngle)) * shape.height) / 2;
      const halfHeight = (Math.abs(Math.sin(visualAngle)) * shape.width +
        Math.abs(Math.cos(visualAngle)) * shape.height) / 2;
      // Clamp in screen space first. At a tilt, raising the preview also changes
      // its inverse-projected X. The release and the preview use the same pose.
      const rect = getBounds();
      const point = clientX === undefined
        ? screenPoint(selected.x, selected.y)
        : { x: clientX, y: clientY - 44 };
      const scale = fit * zoom;
      const halfSpan = Math.max(0, cssWidth / 2 - 6 - halfWidth * scale);
      const mid = rect.left + cssWidth / 2;
      const x = Math.max(mid - halfSpan, Math.min(mid + halfSpan, point.x));
      const y = Math.max(point.y, rect.top + 49 + halfHeight * scale);
      const world = worldPoint(x, y);
      return gameGetter().placement(shape, world.x, world.y, angle);
    },
    reset() {
      particles.length = 0;
      rings.length = 0;
      wobbles.length = 0;
      zoom = initialZoom();
      balance.reset();
      lean = { angle: 0, level: 'level' };
      pose = tiltPose(gameGetter().vehicle, 0);
      moment = nextSample = 0;
      bump = 0;
      shake = 0;
    },
    clearWobble() {
      wobbles.length = 0;
    },
    effect(event) {
      if (['drop', 'stable', 'lost', 'finished'].includes(event.type)) wobbles.length = 0;
      if (event.type === 'skill-bridge' && !reduced)
        for (const point of event.points) rings.push({ ...point, age: 0, support: true });
      if (event.type === 'turn' && !reduced)
        rings.push({ x: event.x, y: event.y, age: 0, turn: true });
      if (event.type === 'wobble' && !reduced) wobbles.push({ x: event.x, y: event.y, age: 0 });
      if (event.type === 'impact') {
        bump = Math.min(1.7, event.speed * 0.17);
        shake = reduced ? 0 : Math.min(1.4, event.speed * 0.11);
        if (!reduced) {
          rings.push({ x: event.x, y: event.y, age: 0 });
          for (let i = 0; i < 7; i++)
            particles.push({
              x: event.x + (Math.random() - 0.5) * 24,
              y: event.y,
              vx: (Math.random() - 0.5) * 75,
              vy: -12 - Math.random() * 35,
              life: 0.35 + Math.random() * 0.2,
              age: 0,
            });
        }
      }
    },
    render(dt, time, departure = 0, hint = null, notice = null) {
      const game = gameGetter(),
        selected = selectedGetter();
      const tilted = liveTilt();
      const holding = environment.isHolding?.() ?? selected?.dragging;
      const cargo = game.cargo;
      if (tilted && !holding && game.phase !== 'finished') {
        if (game.elapsed >= nextSample) {
          moment = loadMoment(game, environment.Matter.Query, cargo);
          nextSample = game.elapsed + 0.025;
        }
        lean = balance.advance(moment, dt, motionPreference?.matches ?? reduced);
        pose = tiltPose(game.vehicle, lean.angle);
      }
      // Use the actual visible stack and preview, avoiding the old double headroom reserve.
      const offerHeight = Math.max(0, ...game.offers.map(shape => shape.height));
      let sceneTop = game.top - Math.min(100, offerHeight + 34);
      if (selected) {
        const preview = game.placement(selected.shape, selected.x, selected.y, selected.angle);
        sceneTop = Math.min(
          sceneTop,
          preview.y - preview.height / 2 - 28,
        );
      }
      let reach = Math.max(94, game.vehicle.deckWidth / 2 + 20, game.vehicle.viewReach || 0);
      for (const { body } of cargo) {
        if (body.bounds.min.y > DECK_Y) continue;
        const { min, max } = body.bounds;
        if (!tilted) {
          reach = Math.max(reach, WIDTH / 2 - min.x, max.x - WIDTH / 2);
          continue;
        }
        for (const x of [min.x, max.x]) {
          for (const y of [min.y, max.y]) {
            const display = rotatePoint({ x, y }, pose);
            reach = Math.max(reach, Math.abs(display.x - WIDTH / 2) + 4);
            sceneTop = Math.min(sceneTop, display.y - 46);
          }
        }
      }
      const targetZoom = Math.min(
        CLOSE_ZOOM,
        Math.max(100, cssHeight - FLOOR_INSET - 28) / ((FLOOR_Y - sceneTop) * fit),
        (cssWidth - 16) / (2 * reach * fit),
      );
      // Keep the cart anchored above the controls even for unlimited tall runs.
      // Fit the complete stack by zooming; never pan the wheels out of the stage.
      // Preserve camera and touch coordinates while the player's finger is down.
      if (!holding && game.phase !== 'finished') {
        const easing = 1 - Math.exp(-dt * (targetZoom < zoom ? 6 : 3));
        zoom += (targetZoom - zoom) * easing;
      }
      if (selected) {
        selected.age = (selected.age || 0) + dt;
        selected.visualAngle = reduced
          ? selected.angle
          : selected.visualAngle +
            (selected.angle - selected.visualAngle) * (1 - Math.exp(-dt * 22));
      }
      const dpr = canvas.width / cssWidth;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      ctx.save();
      if (!tilted && shake > 0.02) {
        ctx.translate(Math.sin(time * 75) * shake, Math.cos(time * 63) * shake);
        shake *= Math.exp(-dt * 12);
      }
      worldTransform();
      if (departure > 0) {
        const p = Math.min(1, departure);
        const distance = cssWidth / (2 * fit * zoom) + reach + 32 / (fit * zoom);
        ctx.translate(distance * p * p * (3 - 2 * p), 0);
      }
      const bob = reduced || tilted ? 0 : Math.sin(time * 26) * bump;
      cartShadow(bob);
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      ctx.translate(-pose.x, -pose.y);
      if (tilted && selected && game.phase === 'ready') spatialGuides(game);
      if (game.transportOrder?.id === 'low' && game.phase !== 'finished') {
        ctx.save();
        ctx.setLineDash([6, 5]);
        const half = game.vehicle.deckWidth / 2;
        line(ctx, [[180 - half, HEIGHT_LIMIT], [180 + half, HEIGHT_LIMIT]], '#9a4f25', 2.4);
        ctx.setLineDash([]);
        outlinedText(ctx, '限高', 180 - half + 15, HEIGHT_LIMIT - 8, 10, '#fff0ae');
        ctx.restore();
      }
      ctx.save();
      ctx.translate(0, bob);
      drawVehicle(ctx, game.vehicle, loadout(game.vehicle.id), pose);
      ctx.restore();
      for (const p of cargo) {
        const { x, y, angle } = parcelPose(p);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(
          cargoSprite(p.shape),
          -(p.shape.width + 24) / 2,
          -(p.shape.height + 24) / 2,
          p.shape.width + 24,
          p.shape.height + 24,
        );
        ctx.restore();
      }
      ghost(selected);
      for (let i = wobbles.length - 1; i >= 0; i--) {
        const cue = wobbles[i];
        cue.age += dt;
        if (cue.age > 0.45) {
          wobbles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.sin((cue.age / 0.45) * Math.PI) * 0.8;
        ctx.lineCap = 'round';
        for (let j = 0; j < 2; j++) {
          const x = cue.x + j * 6;
          line(
            ctx,
            [
              [x, cue.y - 7 - j],
              [x + 2, cue.y],
              [x, cue.y + 7 + j],
            ],
            '#fff2bd',
            2,
          );
        }
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.age += dt;
        const life = ring.support ? 0.55 : 0.25;
        if (ring.age > life) {
          rings.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = (1 - ring.age / life) * (ring.support ? 1 : 0.8);
        const supportRadius = 6 + ring.age * 22;
        ctx.beginPath();
        ctx.ellipse(
          ring.x,
          ring.y,
          ring.support ? supportRadius : ring.turn ? 5 + ring.age * 55 : 9 + ring.age * 75,
          ring.support ? supportRadius : ring.turn ? 5 + ring.age * 55 : 2 + ring.age * 13,
          0,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = ring.support ? '#ffdc82' : '#fff4ce';
        ctx.lineWidth = ring.support ? 3 : 2;
        ctx.stroke();
      }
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
        ctx.globalAlpha = (1 - p.age / p.life) * 0.9;
        ctx.fillStyle = i % 2 ? '#fff4c3' : '#ffcf5d';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.age * 4);
        ctx.fillRect(-1.5, -1.5, 3, 3);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      if (hint) {
        drawOnboarding(ctx, hint, {
          width: cssWidth,
          height: cssHeight,
          deckY: screenPoint(WIDTH / 2, DECK_Y).y - getBounds().top,
          rotation: hint.kind === 'rotation' ? rotationGuide(game, selected) : null,
          reduced: motionPreference?.matches ?? reduced,
        });
      } else if (notice) drawRiskNotice(notice, game);
      else if (tilted && !holding && game.phase === 'ready') {
        const cue = balanceNotice(lean.level, lean.angle);
        if (cue) drawRiskNotice(cue, game);
      }
      bump *= Math.exp(-dt * 6);
    },
  };
}
