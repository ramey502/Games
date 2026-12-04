import { button, contain, sliced } from '../minigame/draw.mjs';
import { canUseVehicle } from '../src/career.mjs';
import { drawParcel, drawVehicle, vehiclePreview } from '../src/art.mjs';
import { createArtCanvas } from '../src/art-textures.mjs';
import { createLoadBalance, loadMoment, rotatePoint, tiltPose } from '../src/load-balance.mjs';
import { localPolygons, parcelPose } from '../src/shapes.mjs';
import { createCosmeticInventory } from '../src/cosmetic-inventory.mjs';
import { describeFreight } from '../src/freight-presentation.mjs';
import { VEHICLES } from '../src/routes.mjs';
import { createCartLab, STUDY_SEEDS, RIGS, TRIPS } from './dynamic-cart.mjs';

const labels = { A: '经典装载', B: '动态装载', C: '运输挑战' };
const seedList = [...STUDY_SEEDS, 2371, 1301, 1423];
const font = '-apple-system, "PingFang SC", sans-serif';
const previewPrefix = 'one-more-transport-preview-v1/';
const guide = [
  ['先装货', '从下方选货，拖到车板上松手。点选后可旋转。', '装载货值是车上货物的标价，送达后才有收入。'],
  ['决定何时出发', '你可以继续装，也可以现在出发。', '装得多未必收得多。平缓适合初试，标准更考验摆法。'],
  ['认准收货点', '车辆自动开往方格旗，货物途中仍可能滑落。', '过线、停稳后才开始清点，按实际送达的货物结算。'],
];
function box(c, x, y, w, h, r, fill, edge) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = 1.5;
    c.stroke();
  }
}
function text(c, value, x, y, size, color = '#502f21', align = 'left', weight = 700) {
  c.font = weight + ' ' + size + 'px ' + font;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(String(value), x, y);
}
function checker(c, x, y, size) {
  const cols = 5,
    rows = 3;
  c.fillStyle = '#fff3d4';
  c.fillRect(x, y, cols * size, rows * size);
  c.fillStyle = '#d9452e';
  for (let row = 0; row < rows; row++)
    for (let col = row % 2; col < cols; col += 2)
      c.fillRect(x + col * size, y + row * size, size, size);
  c.strokeStyle = '#65351e';
  c.lineWidth = Math.max(1, size * 0.32);
  c.strokeRect(x, y, cols * size, rows * size);
}
function drawDepot(c, route, floor, zoom) {
  const { xFinish, xEnd } = route.layout;
  // Wheels, both posts and the parking marks share the world transform.
  c.save();
  c.beginPath();
  c.moveTo(xFinish + 9, floor - 13);
  c.lineTo(xEnd + 9, floor - 13);
  c.lineTo(xEnd - 4, floor + 7);
  c.lineTo(xFinish - 4, floor + 7);
  c.closePath();
  c.fillStyle = '#e6be714b';
  c.fill();
  c.strokeStyle = '#ffedbe';
  c.lineWidth = 1.5 / zoom;
  c.stroke();
  c.lineWidth = 2.4 / zoom;
  c.strokeStyle = '#fff0ca';
  c.beginPath();
  for (const x of [xFinish, xEnd]) {
    c.moveTo(x, floor - 2);
    c.lineTo(x - 4, floor + 8);
  }
  c.stroke();
  c.beginPath();
  c.setLineDash([5 / zoom, 4 / zoom]);
  c.moveTo(xFinish, floor + 5);
  c.lineTo(xEnd, floor + 5);
  c.stroke();
  c.setLineDash([]);
  c.translate(xFinish + 9, floor - 234);
  // The sign stands on the far side of the yard, aligned with the near line.
  c.fillStyle = '#805d426b';
  c.beginPath();
  c.ellipse(0, 221, 13, 3, 0, 0, Math.PI * 2);
  c.fill();
  box(c, -3, 0, 6, 221, 3, '#a76b3c', '#553326');
  box(c, -7, 215, 14, 6, 2, '#ce9b64', '#754d32');
  c.fillStyle = '#f5c576';
  for (const y of [65, 73, 105]) c.fillRect(-2, y, 4, 4);
  // The pole top has a fixed world position; only the lettering has a
  // minimum screen size at the wide zoom needed for tall loads.
  const scale = Math.max(1, 0.79 / zoom);
  c.scale(scale, scale);
  checker(c, -54, 3, 10.4);
  box(c, -65, 38, 68, 23, 6, '#fff1ca', '#804724');
  c.strokeStyle = '#dca049';
  c.lineWidth = 1;
  c.strokeRect(-60, 42, 57, 15);
  text(c, '收货点', -31, 50, 14, '#643d28', 'center');
  c.beginPath();
  c.arc(0, 0, 4, 0, Math.PI * 2);
  c.fillStyle = '#f0b44d';
  c.fill();
  c.strokeStyle = '#653722';
  c.stroke();
  c.restore();
}
function routeStatus(g) {
  const r = g.route;
  if (r.outcome === 'interrupted')
    return g.holdingBrake ? '运输中断 · 正在清点' : '运输中断 · 正在制动';
  if (r.outcome === 'overrun') return '驶出停车区';
  if (r.outcome === 'short') return r.crossed ? '已退回线前 · 正在清点' : '未达收货线 · 正在清点';
  if (r.outcome === 'arrived') return g.cargoMoving ? '已到站 · 货物仍在晃动' : '已到站 · 正在清点';
  if (r.crossed) return r.progress < 1 ? '已过线 · 车辆回退' : '已过收货线 · 正在停车';
  if (r.progress >= 0.75) return g.driveStage === '减速' ? '正在减速 · 接近收货点' : '即将到站';
  return g.driveStage || '起步';
}
function routeReceipt(g) {
  if (!g.departed) return g.mode === 'C' ? '装载结束 · 未发车' : '收工收据';
  switch (g.route?.outcome) {
    case 'arrived':
      return g.cargo.length === 0
        ? '到站 · 全部货损'
        : g.tripDeduction > 0
          ? '部分送达'
          : '完好送达';
    case 'interrupted':
      return '运输中断';
    case 'overrun':
      return '驶出停车区';
    case 'short':
      return g.route.crossed ? '退回线前' : '线前停车';
    default:
      return g.route ? '未确认到站' : '运输清点收据';
  }
}
function outline(c, shape, x, y, angle, width) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.lineWidth = width;
  c.strokeStyle = '#fff7bb';
  c.setLineDash([4 * width, 2 * width]);
  for (const poly of localPolygons(shape)) {
    c.beginPath();
    poly.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.stroke();
  }
  c.restore();
}
// Center the lens on the nearest point between the predicted outline and a
// real support edge, including an off-center corner of irregular freight.
function contactFocus(shape, preview, angle, obstacles) {
  const cs = Math.cos(angle),
    sn = Math.sin(angle);
  const outlines = localPolygons(shape).map((poly) =>
    poly.map((p) => ({
      x: preview.x + p.x * cs - p.y * sn,
      y: preview.landingY + p.x * sn + p.y * cs,
    })),
  );
  let best = { x: preview.x, y: preview.surface },
    rank = Infinity;
  function compare(vertices, edges) {
    for (const p of vertices)
      for (let i = 0; i < edges.length; i++) {
        const a = edges[i],
          b = edges[(i + 1) % edges.length],
          dx = b.x - a.x,
          dy = b.y - a.y;
        const t = Math.max(
          0,
          Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)),
        );
        const x = a.x + t * dx,
          y = a.y + t * dy,
          dist = (x - p.x) ** 2 + (y - p.y) ** 2 + Math.abs(x - preview.x) * 1e-7;
        if (dist < rank) {
          rank = dist;
          best = { x, y };
        }
      }
  }
  for (const outline of outlines)
    for (const b of obstacles) {
      compare(outline, b.vertices);
      compare(b.vertices, outline);
    }
  return best;
}
function chassisArt(vehicle, appearance) {
  const spec = RIGS[vehicle.id],
    top = 315;
  const sheet = createArtCanvas();
  sheet.width = 900;
  sheet.height = 330;
  const brush = sheet.getContext('2d');
  brush.scale(2, 2);
  brush.translate(0, -top);
  drawVehicle(brush, vehicle, appearance);
  // Separate the axle-mounted artwork once. Each disk follows its physical wheel.
  // Only its visible lower part is removed from the chassis; the frame covers the overlap.
  const cut = { trolley: 431, flatbed: 429, tricycle: 446, shortbed: 433 }[vehicle.id];
  const tires = spec.axles.map((x) => {
    const y = spec.floor - spec.radius,
      r = spec.radius + 1;
    const disk = createArtCanvas();
    disk.width = disk.height = r * 4;
    const d = disk.getContext('2d');
    d.scale(2, 2);
    d.translate(r, r);
    d.beginPath();
    d.arc(0, 0, r, 0, Math.PI * 2);
    d.clip();
    d.drawImage(sheet, -x, -(y - top), 450, 165);
    // The arch can cover the tire in the source sprite. Complete that arc
    // from the exposed tread so the chassis paint does not spin in transit.
    d.save();
    d.beginPath();
    d.rect(-r, -r, 2 * r, Math.max(0, cut - y + r));
    d.clip();
    d.scale(1, -1);
    d.drawImage(sheet, -x, -(y - top), 450, 165);
    d.restore();
    return disk;
  });
  brush.save();
  brush.beginPath();
  brush.rect(0, cut, 450, 480 - cut);
  brush.clip();
  brush.globalCompositeOperation = 'destination-out';
  for (const x of spec.axles) {
    brush.beginPath();
    brush.arc(x, spec.floor - spec.radius, spec.radius + 2, 0, Math.PI * 2);
    brush.fill();
  }
  brush.restore();
  return { sheet, tires, top };
}

// The arrived key also reads 015 records, which only contain a best.
export function createFareBook(storage) {
  const previous = new Map(),
    best = new Map(),
    receipts = new WeakMap();
  return {
    close(game) {
      if (game.runState !== 'settled' || (game.mode === 'C' && !game.departed)) return null;
      if (receipts.has(game)) return receipts.get(game);
      const group = [
        game.rule,
        game.mode,
        game.vehicle.id,
        game.seed,
        game.supplyVersion,
        game.model,
        game.profile,
        game.route?.layout.version ?? 'classic',
      ].join('/');
      const arrived = game.route?.outcome === 'arrived';
      const key = group + '/' + (arrived ? 'arrived' : game.route ? 'retained' : 'classic');
      const receipt = { amount: game.score, previous: previous.get(key) ?? null };
      if (storage && game.route) {
        const name = previewPrefix + group + (arrived ? '' : '/retained');
        let record = best.get(group);
        try {
          const raw = storage.read(name);
          const saved = typeof raw === 'string' && raw ? JSON.parse(raw) : raw;
          if (receipt.previous === null && Number.isSafeInteger(saved?.last) && saved.last >= 0)
            receipt.previous = saved.last;
          if (
            arrived &&
            saved &&
            ['amount', 'delivered', 'lost'].every(
              (k) => Number.isSafeInteger(saved[k]) && saved[k] >= 0,
            ) &&
            (!record || saved.amount > record.amount)
          )
            record = saved;
        } catch {}
        if (arrived && (!record || receipt.amount > record.amount)) {
          record = {
            amount: receipt.amount,
            delivered: game.cargo.filter((p) => p.secured).length,
            lost: game.lost,
          };
        }
        if (arrived) {
          best.set(group, record);
          receipt.best = record.amount;
        }
        try {
          storage.write(name, JSON.stringify({ ...(arrived ? record : {}), last: receipt.amount }));
        } catch {}
      }
      previous.set(key, receipt.amount);
      receipts.set(game, receipt);
      return receipt;
    },
  };
}

export function createTransportSession(storage) {
  const history = createFareBook(storage);
  const guideKey = previewPrefix + 'guide-v1';
  let seen = false;
  const hints = {
    needed() {
      try {
        seen ||= storage.read(guideKey) === '1';
      } catch {}
      return !seen;
    },
    finish() {
      seen = true;
      try {
        storage.write(guideKey, '1');
      } catch {}
    },
  };
  return (Matter, canvas, art, career, exit, reduced = false, session) =>
    createLabView(Matter, canvas, art, {
      transport: true, session,
      career,
      exit,
      reduced,
      read: storage.read,
      history,
      hints,
    });
}
export function createLabView(
  Matter,
  canvas,
  art,
  {
    exit,
    reduced = false,
    seed = 0,
    read = () => null,
    session, internal = false,
    transport = false,
    career = null,
    history = createFareBook(),
    hints,
  } = {},
) {
  const c = canvas.getContext('2d');
  seed = Number(seed);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) seed = 0;
  let fastReview = false,
    left = false,
    receipt = null;
  let picking = Boolean(career) && !session,
    previewVehicleId = career?.preferred?.vehicle ?? 'trolley',
    previewProfile = 'gentle',
    guideStep = null;
  let options = {
    mode: transport ? 'C' : 'A',
    version: 2,
    vehicle: session && canUseVehicle(career, session.vehicle) ? session.vehicle : 'trolley',
    seed,
    model: 'B1',
    profile: session?.profile === 'standard' ? 'standard' : 'gentle',
  };
  const equipped = createCosmeticInventory({ read }).equipped;
  let appearance,
    night,
    themeOverride = null,
    fine = true,
    settings = null,
    g,
    painted,
    balance;
  let W = 360,
    H = 720,
    margin = 0,
    safeBottom = 0,
    screenRatio = 1,
    dpr = 1;
  let selected = null,
    gesture = null,
    press = null,
    buttons = [],
    stepDebt = 0,
    last = null,
    clock = 0;
  let lostCount = 0,
    lostValue = 0,
    lastLoss = -Infinity;
  let parkedAt = null;
  let notice = '',
    until = 0,
    pose = null,
    zoom = 1,
    camera = 180,
    stage,
    visual;
  function reset(next = options) {
    g?.abandon();
    g?.destroy();
    receipt = null;
    session?.phase('transport-game');
    parkedAt = null;
    options = { ...next };
    guideStep = !picking && hints?.needed() ? 0 : null;
    fastReview = false;
    last = null;
    g = createCartLab(Matter, options);
    appearance = equipped(g.vehicle.id);
    night = themeOverride ?? appearance.scene === 'scene-night';
    painted = chassisArt(g.vehicle, appearance);
    balance = createLoadBalance();
    pose = tiltPose(g.vehicle, 0);
    camera = 180;
    zoom = 1;
    selected = gesture = press = settings = null;
    stepDebt = 0;
    notice = '';
    lastLoss = -Infinity;
    draw();
  }
  function leave(reselect = false) {
    if (left) return;
    left = true;
    g.abandon();
    g.destroy();
    gesture = press = null;
    exit(reselect);
  }
  function home() {
    if (career) {
      leave();
      return;
    }
    reset({ ...options, mode: 'A', profile: 'gentle' });
  }
  function nextGroup() {
    reset({ ...options, seed: seedList[(seedList.indexOf(options.seed) + 1) % seedList.length] });
  }
  function resize(w, h, pixelRatio = 1, top = 0, bottom = 0) {
    screenRatio = w / 360;
    W = 360;
    H = h / screenRatio;
    margin = top / screenRatio;
    safeBottom = bottom / screenRatio;
    dpr = Math.min(pixelRatio, 2.5) * screenRatio;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gesture = press = null;
    draw();
  }
  function control(id, label, x, y, w, h, action, active = false, enabled = true) {
    box(
      c,
      x,
      y,
      w,
      h,
      Math.min(10, h / 3),
      !enabled ? '#e8d8b8' : active ? '#90452a' : '#fff3ce',
      active ? '#632f21' : '#c29b62',
    );
    text(
      c,
      label,
      x + w / 2,
      y + h / 2,
      h < 35 ? 12 : 14,
      !enabled ? '#866f58' : active ? '#fff8de' : '#593724',
      'center',
    );
    if (enabled) buttons.push({ id, x, y, w, h, action });
  }
  function plaque(id, label, x, y, w, h, action, active = false, enabled = true) {
    const primary = id === 'checkout' || id === 'retry' || id === 'begin';
    button(
      c,
      primary ? art.primary : art.plaque,
      { x, y, width: w, height: h, right: x + w },
      label,
      press?.id === id || (!primary && active),
      !enabled,
      primary,
    );
    if (enabled) buttons.push({ id, x, y, w, h, action });
  }
  function tell(s) {
    notice = s;
    until = clock + 1.6;
  }
  function finishGuide() {
    guideStep = null;
    hints?.finish();
  }
  function drawGuide() {
    const [title, first, second] = guide[guideStep];
    const y = margin + 104;
    box(c, 10, y, 340, 78, 10, '#fff2d9', '#b78650');
    text(c, (guideStep + 1) + '/3  ' + title, 20, y + 17, 15);
    control('skipGuide', '跳过', 214, y + 3, 54, 29, finishGuide);
    control('nextGuide', guideStep === 2 ? '知道了' : '下一步', 273, y + 3, 68, 29, () => {
      if (guideStep === 2) finishGuide();
      else guideStep++;
    }, true);
    text(c, first, 20, y + 44, 13);
    text(c, second, 20, y + 64, 12, '#775237');
  }
  function inspectEvents() {
    for (const e of g.drainEvents()) {
      if (e.type === 'finished') {
        receipt = history.close(g);
        session?.phase('transport-result');
        if (guideStep !== null && g.departed) finishGuide();
      }
      if (e.type === 'lost') {
        if (clock - lastLoss > 0.75) {
          lostCount = 0;
          lostValue = 0;
        }
        lastLoss = clock;
        lostCount++;
        if (e.parcel.secured) lostValue += e.parcel.shape.value;
        const change = g.departed ? ' · 扣回 ¥' : ' · 货值减少 ¥';
        tell('滑落 ' + lostCount + ' 件' + (lostValue ? change + lostValue : ' · 未计入货值'));
      }
      if (e.type === 'stable' && e.earned > 0)
        tell((e.closeCall ? '险险稳住' : e.bridge ? '搭桥落稳' : '落稳') + ' · 货值 +¥' + e.earned);
      if (e.type === 'stable' && guideStep === 0 && e.earned > 0) guideStep = 1;
      if (e.type === 'wobble' && clock >= until) tell('货物正在晃动');
    }
  }
  function world(x, y) {
    return {
      x: (x - W / 2) / zoom + camera,
      y: (y - stage.base) / zoom + RIGS[g.vehicle.id].floor,
    };
  }
  function toInput(x, y) {
    const p = world(x, y);
    return g.mode === 'A' ? rotatePoint(p, pose, true) : p;
  }
  function worldTransform() {
    c.translate(W / 2, stage.base);
    c.scale(zoom, zoom);
    c.translate(-camera, -RIGS[g.vehicle.id].floor);
    if (g.mode === 'A') {
      c.translate(pose.x, pose.y);
      c.rotate(pose.angle);
      c.translate(-pose.x, -pose.y);
    }
  }
  function releasePreview() {
    return selected && g.placement(selected.shape, selected.x, selected.y, selected.angle);
  }
  function playfield() {
    const spec = RIGS[g.vehicle.id];
    c.save();
    c.beginPath();
    c.rect(0, 0, W, stage.bottom);
    c.clip();
    const bg = (night && art.night) || art.yard;
    if (bg) {
      const h = stage.bottom,
        k = Math.max((W + (g.mode === 'C' && !reduced ? 64 : 0)) / bg.width, h / bg.height);
      c.drawImage(
        bg,
        (W - bg.width * k) / 2 - (reduced ? 0 : 28 * Math.tanh(g.travel / 430)),
        (h - bg.height * k) * 0.6,
        bg.width * k,
        bg.height * k,
      );
    }
    c.save();
    c.translate(W / 2, stage.base);
    c.scale(zoom, zoom);
    c.translate(-camera, -spec.floor);
    c.strokeStyle = night ? '#f7d8a5' : '#aa8969';
    c.lineWidth = 1.4 / zoom;
    c.beginPath();
    c.moveTo(camera - W / zoom, spec.floor + 1);
    c.lineTo(camera + W / zoom, spec.floor + 1);
    c.stroke();
    for (let x = Math.floor((camera - W / zoom) / 80) * 80; x < camera + W / zoom; x += 80) {
      c.beginPath();
      c.lineWidth = 3 / zoom;
      c.strokeStyle = night ? '#f4c68a' : '#bd914d';
      c.moveTo(x, spec.floor + 5);
      c.lineTo(x - 13, spec.floor + 9);
      c.stroke();
    }
    if (g.route && g.departed) drawDepot(c, g.route, spec.floor, zoom);
    c.restore();
    c.save();
    worldTransform();
    if (g.mode === 'A') drawVehicle(c, g.vehicle, appearance, pose);
    else {
      for (const [i, w] of g.wheels.entries()) {
        const r = spec.radius + 1;
        c.save();
        c.translate(w.position.x, w.position.y);
        c.rotate(w.angle);
        c.drawImage(painted.tires[i], -r, -r, 2 * r, 2 * r);
        c.restore();
      }
      c.save();
      c.translate(g.chassis.position.x, g.chassis.position.y);
      c.rotate(g.chassis.angle);
      c.translate(-g.origin.x, -g.origin.y);
      c.drawImage(painted.sheet, 0, painted.top, 450, 165);
      c.restore();
    }
    for (const p of g.cargo) {
      const pos = parcelPose(p);
      drawParcel(c, p.shape, pos.x, pos.y, pos.angle, 1, 1, false, appearance);
    }
    const preview = releasePreview();
    if (preview) {
      if (preview.supported)
        outline(c, selected.shape, preview.x, preview.landingY, selected.angle, 1.5 / zoom);
      drawParcel(
        c,
        selected.shape,
        preview.x,
        preview.y,
        selected.angle,
        1,
        0.84,
        true,
        appearance,
      );
    }
    c.restore();
    c.restore();
    if (preview && gesture && fine && preview.supported && (gesture.nudge || zoom < 0.95)) {
      // Magnify the actual contact neighborhood without changing release coordinates.
      const sx = gesture.x < W / 2 ? W - 122 : 12,
        sy = stage.top + 39;
      box(c, sx, sy, 110, 63, 8, '#382d29ed', '#f7d58b');
      c.save();
      c.beginPath();
      c.rect(sx + 2, sy + 2, 106, 59);
      c.clip();
      const mag = Math.max(1.5, zoom * 2);
      c.translate(sx + 55, sy + 32);
      c.scale(mag, mag);
      if (g.mode === 'A') c.rotate(pose.angle);
      const focus = contactFocus(selected.shape, preview, selected.angle, [
        ...g.supports,
        ...g.cargo.flatMap((p) => (p.body.parts.length > 1 ? p.body.parts.slice(1) : [p.body])),
      ]);
      c.translate(-focus.x, -focus.y);
      if (g.mode === 'A') drawVehicle(c, g.vehicle, appearance);
      else {
        c.save();
        c.translate(g.chassis.position.x, g.chassis.position.y);
        c.rotate(g.chassis.angle);
        c.translate(-g.origin.x, -g.origin.y);
        c.drawImage(painted.sheet, 0, painted.top, 450, 165);
        c.restore();
      }
      for (const parcel of g.cargo) {
        const p = parcelPose(parcel);
        drawParcel(c, parcel.shape, p.x, p.y, p.angle, 1, 1, false, appearance);
      }
      drawParcel(
        c,
        selected.shape,
        preview.x,
        preview.landingY,
        selected.angle,
        1,
        0.63,
        true,
        appearance,
      );
      c.strokeStyle = '#e9c291';
      c.lineWidth = 1 / mag;
      for (const b of [
        ...g.supports,
        ...g.cargo.flatMap((p) => (p.body.parts.length > 1 ? p.body.parts.slice(1) : [p.body])),
      ]) {
        c.beginPath();
        b.vertices.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)));
        c.closePath();
        c.stroke();
      }
      outline(c, selected.shape, preview.x, preview.landingY, selected.angle, 1.3 / mag);
      c.restore();
      text(c, '落点参考', sx + 6, sy + 9, 9, '#fff4d0');
    }
    let status = g.phase !== 'finished' && clock < until ? notice : '';
    if (!status && g.phase === 'ready' && g.placed) {
      const angle = g.mode === 'A' ? pose.angle : g.chassis.angle;
      if (Math.abs(angle) > 0.019) status = angle > 0 ? '偏右' : '偏左';
    }
    if (status) {
      c.font = 'bold 13px ' + font;
      const w = Math.min(325, c.measureText(status).width + 28);
      box(c, (W - w) / 2, stage.top + 7, w, 25, 12, '#553625ed');
      text(c, status, W / 2, stage.top + 20, 13, '#fff0b5', 'center');
    }
  }
  function chooseRun() {
    if (session) { leave(true); return; }
    previewVehicleId = options.vehicle;
    previewProfile = options.profile;
    picking = true;
    selected = gesture = press = settings = null;
  }
  function drawSelection() {
    contain(c, art.logo, { x: 11, y: margin + 4, width: 152, height: 53 });
    plaque('return', '返回挑战中心', 225, margin + 12, 125, 36, leave);
    const y = margin + 69;
    text(c, '运输挑战', 17, y + 8, 24);
    const cardY = y + 32;
    for (const [i, key] of ['gentle', 'standard'].entries()) {
      const x = 12 + i * 169,
        selected = previewProfile === key;
      box(
        c,
        x,
        cardY,
        163,
        83,
        11,
        selected ? '#ffe5a8' : '#fff4d9',
        selected ? '#a55020' : '#cfa76e',
      );
      text(c, i ? '进阶' : '推荐', x + 12, cardY + 15, 12, '#8b552c');
      text(c, TRIPS[key].label, x + 12, cardY + 38, 19);
      text(c, i ? '更快行驶，留意货堆' : '平缓起步，缓慢停车', x + 12, cardY + 63, 13);
      buttons.push({
        id: key,
        x,
        y: cardY,
        w: 163,
        h: 83,
        action: () => {
          previewProfile = key;
        },
      });
    }
    const v = VEHICLES.find((v) => v.id === previewVehicleId) ?? VEHICLES[0];
    const unlocked = canUseVehicle(career, v.id),
      bottom = H - safeBottom - 16;
    const panelTop = cardY + 96,
      panelHeight = bottom - 65 - panelTop;
    box(c, 12, panelTop, 336, panelHeight, 13, '#fff3d7', '#c99b5b');
    const sceneTop = panelTop + 2,
      sceneHeight = panelHeight - 82;
    c.save();
    c.beginPath();
    c.roundRect(14, sceneTop, 332, sceneHeight, 10);
    c.clip();
    const bg = (equipped(v.id).scene === 'scene-night' && art.night) || art.yard;
    const k = Math.max(332 / bg.width, sceneHeight / bg.height);
    c.drawImage(
      bg,
      180 - (bg.width * k) / 2,
      sceneTop + sceneHeight - bg.height * k,
      bg.width * k,
      bg.height * k,
    );
    const preview = vehiclePreview(v),
      scale = Math.min(232 / preview.width, (sceneHeight - 10) / preview.height, 1.5);
    c.translate(180, sceneTop + sceneHeight * 0.7);
    c.scale(scale, scale);
    c.translate(-preview.center, -414);
    drawVehicle(c, v, equipped(v.id));
    c.restore();
    const cy = panelTop + panelHeight - 62;
    text(c, v.name, 180, cy, 19, '#512d1d', 'center');
    text(
      c,
      unlocked ? v.subtitle : '累计运费 ¥' + v.unlockAt + ' 解锁',
      180,
      cy + 28,
      13,
      '#875737',
      'center',
    );
    for (const [dir, id] of [
      [-1, 'previousVehicle'],
      [1, 'nextVehicle'],
    ]) {
      control(id, dir === 1 ? '›' : '‹', dir === 1 ? 297 : 22, cy - 10, 39, 40, () => {
        previewVehicleId =
          VEHICLES[(VEHICLES.indexOf(v) + dir + VEHICLES.length) % VEHICLES.length].id;
      });
    }
    plaque(
      'begin',
      unlocked ? '开始装货' : '车辆尚未解锁',
      12,
      bottom - 49,
      336,
      48,
      () => {
        if (!canUseVehicle(career, v.id)) return;
        picking = false;
        reset({ ...options, vehicle: v.id, profile: previewProfile, mode: 'C' });
      },
      true,
      unlocked,
    );
  }
  function pausePanel() {
    c.fillStyle = '#392b24af';
    c.fillRect(0, 0, W, H);
    const chooseVehicle = !career && !g.placed;
    const height = chooseVehicle ? 317 : 271;
    const y = margin + (H - margin - safeBottom - height) / 2;
    box(c, 29, y, 302, height, 18, '#fff0ce', '#88482a');
    text(c, '已暂停', 180, y + 30, 22, '#67391f', 'center');
    text(
      c,
      g.placed && g.phase !== 'finished'
        ? '本局未结清。放弃后不会记录成绩。'
        : '可继续装货或返回选玩法。',
      180,
      y + 59,
      13,
      '#80593d',
      'center',
    );
    plaque('resume', '继续游戏', 48, y + 82, 264, 41, () => {
      settings = null;
      last = null;
    });
    control(
      'fine',
      fine ? '精调 · 开' : '精调 · 关',
      48,
      y + 130,
      125,
      33,
      () => {
        fine = !fine;
      },
      fine,
    );
    if (!career) control('return', '返回选玩法', 183, y + 130, 129, 33, home);
    else if (!g.placed) control('choose', '重选车辆', 183, y + 130, 129, 33, chooseRun);
    if (chooseVehicle) {
      const next =
        VEHICLES[(VEHICLES.findIndex((v) => v.id === g.vehicle.id) + 1) % VEHICLES.length];
      control('vehicle', '换车 · 当前' + g.vehicle.name, 48, y + 174, 264, 34, () => {
        reset({ ...options, vehicle: next.id });
        settings = { ...options };
      });
    }
    control(
      'motion',
      reduced ? '减少动态效果 · 开' : '减少动态效果 · 关',
      48,
      y + height - 99,
      264,
      32,
      () => {
        reduced = !reduced;
      },
      reduced,
    );
    control(
      'exit',
      career ? (g.placed ? '放弃本局并返回' : '返回挑战中心') : '退出体验',
      48,
      y + height - 59,
      264,
      34,
      leave,
    );
  }
  function settingsPanel() {
    c.fillStyle = '#392b24b8';
    c.fillRect(0, 0, W, H);
    const height = Math.min(445, H - margin - safeBottom - 12),
      top = margin + (H - margin - safeBottom - height) / 2;
    box(c, 10, top, 340, height, 18, '#fff2d8', '#a87646');
    let y = top + 20;
    text(c, '实验设置', 26, y, 20);
    const row = (label, items, field) => {
      y += 31;
      text(c, label, 26, y, 12, '#845f40');
      y += 12;
      const width = (308 - (items.length - 1) * 5) / items.length;
      items.forEach(([value, name], i) =>
        control(
          field + value,
          name,
          26 + i * (width + 5),
          y,
          width,
          32,
          () => {
            settings[field] = value;
          },
          settings[field] === value,
        ),
      );
      y += 27;
    };
    row('玩法', Object.entries(labels), 'mode');
    row(
      '车辆',
      VEHICLES.map((v) => [v.id, v.name.replace('搬运车', '').replace('推车', '车')]),
      'vehicle',
    );
    row(
      '供货',
      [
        [2, 'v2 正式供货'],
        [3, 'v3 组合供货'],
      ],
      'version',
    );
    if (settings.mode === 'C') {
      row(
        '运输工况',
        Object.entries(TRIPS).map(([key, p]) => [key, p.label]),
        'profile',
      );
    } else
      row(
        '动态支撑',
        [
          ['B1', '弹性车架'],
          ['B0', '刚性制动车'],
        ],
        'model',
      );
    y += 27;
    text(c, '种子 ' + settings.seed, 26, y, 14);
    control('seed', '换一组', 111, y - 14, 71, 29, () => {
      settings.seed = seedList[(seedList.indexOf(settings.seed) + 1) % seedList.length];
    });
    control('night', night ? '夜市' : '日间', 192, y - 14, 65, 29, () => {
      themeOverride = !night;
      night = themeOverride;
    });
    control('fine', fine ? '精调开' : '精调关', 263, y - 14, 69, 29, () => {
      fine = !fine;
    });
    control('apply', '应用并重新开局', 26, top + height - 55, 194, 40, () => reset(settings), true);
    control('back', '返回', 228, top + height - 55, 104, 40, () => {
      settings = null;
    });
  }
  function draw() {
    if (!g || left) return;
    buttons = [];
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#faecd3';
    c.fillRect(0, 0, W, H);
    if (picking) {
      drawSelection();
      return;
    }
    const ended = g.phase === 'finished',
      ready = g.phase === 'ready';
    const foot = H - safeBottom - (ended || (g.departed && g.route) ? 178 : 134),
      head = margin + (guideStep !== null ? 185 : 107);
    stage = { top: head, bottom: foot, base: foot - 12 };
    playfield();
    contain(c, art.logo, { x: 8, y: margin + 3, width: 157, height: 57 });
    const fare = { x: 205, y: margin + 8, width: 141, height: 47, right: 346 };
    sliced(c, art.plaque, fare, 70);
    contain(c, art.coin, { x: 188, y: margin + 6, width: 49, height: 49 });
    let fareLabel = ended ? '最终实收' : '暂计运费';
    if (g.mode === 'C') {
      if (!g.departed) fareLabel = '装载货值';
      else if (!ended) fareLabel = '出发货值';
      else if (g.route?.outcome !== 'arrived') fareLabel = '保留货值';
    }
    text(c, fareLabel, 333, margin + 20, 10, '#855132', 'right');
    const displayedValue = g.departed && !ended ? g.departureScore : g.score;
    text(c, '¥' + displayedValue, 334, margin + 38, 22, '#71341f', 'right');
    const empty = g.placed === 0 && !selected;
    if (empty && !career) {
      ['A', 'C'].forEach((id, i) =>
        plaque(
          id,
          labels[id],
          10 + i * 140,
          margin + 63,
          136,
          38,
          () => reset({ ...options, mode: id, profile: 'gentle' }),
          g.mode === id,
        ),
      );
    } else {
      box(c, 9, margin + 66, 273, 32, 12, '#fff1cfed', '#be8854');
      text(c, g.mode === 'C' ? g.trip.label : labels[g.mode], 19, margin + 82, 14);
      text(
        c,
        '已装 ' + g.cargo.filter((p) => p.secured).length + ' 件   ·   掉落 ' + g.lost + ' 件',
        270,
        margin + 82,
        13,
        '#714832',
        'right',
      );
    }
    if (!ended)
      plaque('settings', '暂停', 291, margin + 63, 59, 38, () => {
        selected = null;
        if (session) { session.pause(); return; }
        settings = { ...options };
      });
    if (guideStep !== null) drawGuide();
    const y = foot + 7;
    const gradient = c.createLinearGradient(0, foot, 0, H);
    gradient.addColorStop(0, '#fff6d9');
    gradient.addColorStop(0.72, '#f7dfae');
    gradient.addColorStop(1, '#edca90');
    c.fillStyle = gradient;
    c.fillRect(0, foot, W, H - foot);
    c.fillStyle = '#ab6e3e';
    c.fillRect(0, foot, W, 3);
    if (ended) {
      const delivered = g.cargo.filter((p) => p.secured).length;
      const retained = g.mode === 'C' && g.route?.outcome !== 'arrived';
      if (career && (g.tripDeduction > 0 || g.route?.interrupted)) {
        box(c, 46, stage.top + 8, 268, 25, 12, '#fff2d6ec', '#b48755');
        text(
          c,
          g.route?.interrupted === 'tip'
            ? '车体倾覆，可以试试把重货放低。'
            : g.route?.interrupted === 'loss'
              ? '掉货触发制动。下次试试加宽底层。'
              : '下次可以试试降低货堆，或加宽支撑。',
          180,
          stage.top + 21,
          13,
          '#784526',
          'center',
        );
      }
      const headline = retained && g.departed ? '运输中断' : routeReceipt(g);
      if (g.route && g.departed) {
        const color = retained ? '#874c37' : g.tripDeduction ? '#916219' : '#426846';
        box(c, 11, y, headline.length * 15 + 16, 26, 7, color);
        text(c, headline, 19, y + 13, 15, '#fff3cf');
      } else text(c, headline, 15, y + 13, 17);
      text(
        c,
        (g.route?.outcome === 'arrived' ? '送达 ' : '留车 ') +
          delivered +
          ' 件  ·  掉落 ' +
          g.lost +
          ' 件',
        345,
        y + 13,
        13,
        '#795338',
        'right',
      );
      if (g.departed) {
        const counting = g.route?.countingLoss ?? 0;
        text(c, '出发货值 ¥' + g.departureScore, 16, y + 39, 13);
        text(c, '途中扣回 ¥' + (g.tripDeduction - counting), 133, y + 39, 13);
        text(c, '清点扣回 ¥' + counting, 250, y + 39, 13);
        if (retained) {
          const reason = routeReceipt(g);
          const prefix = reason === '运输中断' ? '' : reason + ' · ';
          text(c, prefix + '未完成配送，留车货值不计收入', 16, y + 58, 13, '#80452e');
        }
        const e = g.firstTripLoss;
        if (e) {
          const phase =
            e.stage === 'settling'
              ? '清点'
              : e.stage === 'braking'
                ? '制动'
                : e.motion === '起步'
                  ? '起步'
                  : '运输';
          const shift =
            Math.abs(e.shift) >= 6 ? '相对车板向' + (e.shift < 0 ? '左' : '右') + '移，' : '';
          text(c, phase + '时，' + e.name + shift + '最先落地。', 16, y + (retained ? 76 : 62), 12);
        }
      } else text(c, '尝试 ' + g.placed + ' 件', 16, y + 40, 14);
      if (receipt?.previous != null) {
        const diff = receipt.amount - receipt.previous;
        text(
          c,
          (retained ? '保留货值' : '') +
            (diff === 0
              ? (retained ? '' : '实收') + '与上次持平'
              : '比上次' + (diff > 0 ? '多' : '少') + (retained ? '' : '赚') + ' ¥' + Math.abs(diff)),
          16,
          y + 94,
          13,
          '#854322',
        );
      }
      if (receipt?.best != null)
        text(c, '本组最佳 ¥' + receipt.best, 345, y + 94, 12, '#80593d', 'right');
      if (g.departed && g.route && g.route.outcome !== 'arrived')
        text(
          c,
          '行程 ' + Math.floor(g.route.progress * 100) + '%',
          345,
          y + 94,
          13,
          '#80593d',
          'right',
        );
      plaque('retry', '同组货再来一次', 12, y + 105, 209, 50, () => reset());
      plaque('new', '换一组货', 228, y + 101, 119, 29, nextGroup);
      plaque('return', career ? '返回挑战中心' : '返回选玩法', 228, y + 131, 119, 29, home);
    } else if (g.departed) {
      const closing = g.phase === 'closing';
      const status = g.route ? routeStatus(g) : closing ? '运输清点' : g.driveStage;
      if (g.route?.outcome === 'arrived') {
        const highlight = !reduced && parkedAt !== null && clock - parkedAt < 0.8;
        box(c, 9, y + 2, 192, 28, 8, highlight ? '#ffe3a0' : '#fff2d2', '#c29252');
      }
      text(c, status, 16, y + 16, 18);
      text(
        c,
        '累计扣回 ¥' + g.tripDeduction,
        346,
        y + 17,
        12,
        '#80593d',
        'right',
      );
      if (g.route) {
        const r = g.route;
        if (!closing || !g.holdingBrake) {
          const percent = Math.floor(r.progress * 100);
          text(
            c,
            (r.progress < 1 ? '前往收货点 →' : '已过收货线') + '   ' + percent + '%',
            16,
            y + 45,
            13,
          );
          box(c, 16, y + 60, 328, 6, 3, '#ddbc8b');
          if (r.progress > 0) box(c, 16, y + 60, 328 * r.progress, 6, 3, '#b87128');
        } else {
          text(
            c,
            g.arrivalLate
              ? '本局尚未结清，放弃后不记成绩。'
              : r.outcome !== 'arrived'
                ? '未完成配送。清点后显示留车货值。'
                : '货物落稳后，按实物出具收据。',
            16,
            y + 48,
            13,
            '#7d5737',
          );
        }
      }
      if (g.arrivalLate) {
        plaque('observe', '继续观察', 10, y + 76, 132, 42, () => {
          fastReview = false;
        });
        plaque('restart', '放弃本局 · 同组重试', 149, y + 76, 201, 42, () => reset());
      } else if (closing && g.arrivalTime >= 1.5) {
        plaque('observe', fastReview ? '恢复原速' : '加速观察 ×3', 12, y + 76, 336, 42, () => {
          fastReview = !fastReview;
        });
      } else
        plaque(
          'inTransit',
          closing ? '等待清点' : '运输中…',
          12,
          y + 76,
          336,
          42,
          () => {},
          false,
          false,
        );
    } else {
      g.offers.forEach((shape, i) => {
        const x = 12 + i * 171,
          oy = y + 3,
          active = selected?.shape === shape;
        const card = { x, y: oy, width: 165, height: 66, right: x + 165 };
        c.save();
        if (!ready) c.globalAlpha = 0.65;
        sliced(c, art.plaque, card, 68);
        c.restore();
        if (active) {
          c.strokeStyle = '#dc8d16';
          c.lineWidth = 2;
          c.strokeRect(x + 5, oy + 4, 155, 57);
        }
        if (ready)
          buttons.push({ id: 'offer' + i, x, y: oy, w: 165, h: 66, action: () => select(shape) });
        drawParcel(
          c,
          shape,
          x + 35,
          oy + 30,
          0,
          Math.min(50 / shape.width, 39 / shape.height),
          1,
          1,
          false,
          appearance,
        );
        text(c, shape.name, x + 66, oy + 18, 14);
        text(c, describeFreight(shape).label, x + 66, oy + 36, 11, '#8c6140');
        text(c, '¥' + shape.value, x + 66, oy + 52, 14, '#a2461b');
      });
      control(
        'rotate',
        '转 90°',
        12,
        y + 77,
        86,
        38,
        () => {
          if (selected) selected.angle += Math.PI / 2;
        },
        false,
        ready && !!selected,
      );
      const action =
        g.phase === 'transport'
          ? '运输中…'
          : g.phase === 'closing'
            ? '清点中…'
            : !ready
              ? '落稳中…'
              : g.mode === 'C'
                ? '出发试运'
                : '收工';
      plaque(
        'checkout',
        action,
        105,
        y + 77,
        240,
        38,
        () => {
          selected = null;
          if (g.checkout() && guideStep !== null) guideStep = 2;
        },
        true,
        ready && g.placed > 0,
      );
    }
    if (empty && career) {
      if (guideStep === null) {
        control('choose', '重选车辆与工况', 53, stage.top + 8, 140, 31, chooseRun);
        control('reviewGuide', '查看玩法', 203, stage.top + 8, 103, 31, () => {
          guideStep = 0;
        });
      } else control('choose', '重选车辆与工况', 110, stage.top + 8, 140, 31, chooseRun);
    } else if (empty && g.mode === 'C') {
      ['gentle', 'standard'].forEach((key, i) =>
        control(
          key,
          (key === 'standard' ? '进阶 · ' : '') + TRIPS[key].label,
          40 + i * 143,
          stage.top + 9,
          137,
          31,
          () => reset({ ...options, profile: key }),
          g.profile === key,
        ),
      );
      box(c, 12, stage.top + 48, 336, 27, 12, '#553625e8');
      checker(c, 24, stage.top + 56, 3.2);
      text(c, '装好货，再运到站。按送达货物结算。', 180, stage.top + 61, 13, '#fff2cc', 'center');
    } else if (empty) {
      box(c, 67, stage.top + 8, 226, 25, 12, '#553625df');
      text(c, '选货拖入车板 · 松手放下', 180, stage.top + 20, 13, '#fff1c4', 'center');
    } else if (g.mode === 'C' && g.phase === 'ready' && !selected && clock >= until && guideStep === null) {
      text(c, '继续装货，或现在出发', 180, stage.top + 46, 12, '#513824', 'center');
    }
    if (settings) {
      buttons = [];
      if (internal && (!g.placed || g.phase === 'finished')) settingsPanel();
      else pausePanel();
    }
  }
  function select(shape) {
    if (g.phase !== 'ready') return;
    selected = {
      shape,
      x: camera,
      y: g.top - shape.height / 2 - 25,
      angle: selected?.shape === shape ? selected.angle : 0,
    };
  }
  function hit(x, y) {
    return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  }
  function down(px, py) {
    if (left || gesture || press) return;
    const x = px / screenRatio,
      y = py / screenRatio,
      b = hit(x, y);
    if (b?.id.startsWith('offer')) {
      select(g.offers[Number(b.id.slice(-1))]);
      gesture = { x, y, fromCard: true, startX: x, startY: y };
    } else if (b) press = b;
    else if (!settings && selected && g.phase === 'ready' && y >= stage.top && y <= stage.bottom) {
      const p = toInput(x, y - 44 / screenRatio);
      gesture = {
        x,
        y,
        origin: p,
        initial: { x: selected.x, y: selected.y },
        startX: x,
        startY: y,
        nudge: fine,
      };
    }
    draw();
  }
  function move(px, py) {
    if (!gesture || !selected) return;
    const x = px / screenRatio,
      y = py / screenRatio;
    if (Math.hypot(x - gesture.startX, y - gesture.startY) > 2) gesture.moved = true;
    gesture.x = x;
    gesture.y = y;
    if (y < stage.top || y > stage.bottom) return;
    let p = toInput(x, y - 44 / screenRatio);
    if (gesture.nudge)
      p = {
        x: gesture.initial.x + (p.x - gesture.origin.x) * 0.45,
        y: gesture.initial.y + (p.y - gesture.origin.y) * 0.45,
      };
    const pos = g.placement(selected.shape, p.x, p.y, selected.angle);
    selected.x = pos.x;
    selected.y = pos.y;
    draw();
  }
  function up(px, py) {
    const x = px / screenRatio,
      y = py / screenRatio;
    if (press) {
      const b = press;
      press = null;
      if (hit(x, y)?.id === b.id) b.action();
    } else if (gesture && selected) {
      move(px, py);
      if (gesture.moved && y >= stage.top && y <= stage.bottom) {
        if (g.drop(selected.shape.id, selected.x, selected.y, selected.angle)) selected = null;
        else tell('空间不足，抬高再放');
      } else if (!gesture.fromCard && !gesture.moved) selected.angle += Math.PI / 2;
      gesture = null;
    }
    draw();
  }
  function frame(ms) {
    const dt = last == null ? 0 : Math.max(0, Math.min(0.1, (ms - last) / 1000));
    last = ms;
    clock += dt;
    if (left || picking) return;
    if (!settings) {
      stepDebt += dt * (fastReview && g.departed && g.phase === 'closing' ? 3 : 1);
      // Keep input responsive on slow frames; never enlarge a physics step.
      stepDebt = Math.min(stepDebt, 6 / 60);
      const deadline = Date.now() + 9;
      for (
        let steps = 0;
        stepDebt >= 1 / 60 && steps < 4 && (steps === 0 || Date.now() < deadline);
        steps++
      ) {
        g.step();
        if (g.route?.outcome === 'arrived') parkedAt ??= clock;
        stepDebt -= 1 / 60;
        inspectEvents();
      }
    }
    if (!gesture && !settings) {
      if (g.mode === 'A') {
        visual = balance.advance(loadMoment(g, Matter.Query), dt, reduced);
        pose = tiltPose(g.vehicle, visual.angle);
      }
      const spec = RIGS[g.vehicle.id];
      let target = Math.min(
        1.34,
        330 / (g.vehicle.deckWidth + (g.vehicle.id === 'tricycle' ? 120 : 24)),
        (stage.base - stage.top - 30) / (spec.floor - g.top + 100),
      );
      let center = g.chassis ? 180 + g.chassis.position.x - g.origin.x : 180;
      if (g.vehicle.id === 'tricycle') center += 30;
      if (g.departed) {
        if (g.route) target = Math.min(target, (stage.base - stage.top - 16) / 241);
        const showDepot = g.route?.crossed && !g.route.overran;
        const left = Math.min(
          showDepot ? g.route.layout.xFinish - 70 : Infinity,
          center - 110,
          ...g.cargo.map((p) => p.body.bounds.min.x),
        );
        const right = Math.max(
          showDepot ? g.route.layout.xEnd + 8 : -Infinity,
          center + 110,
          ...g.cargo.map((p) => p.body.bounds.max.x),
        );
        target = Math.min(target, (W - 22) / (right - left));
        center = (right + left) / 2;
      }
      zoom += (target - zoom) * (1 - Math.exp(-dt * 6));
      camera = g.departed ? camera + (center - camera) * (1 - Math.exp(-dt * 16)) : center;
    }
    draw();
  }
  reset();
  return {
    resize,
    restart: () => reset(),
    exit: () => leave(),
    fineTune() { fine = !fine; return fine; },
    reduceMotion() { reduced = !reduced; return reduced; },
    back() {
      if (session && g.phase !== 'finished') { session.pause(); return; }
      if (picking || g.phase === 'finished') {
        leave();
        return;
      }
      settings = settings ? null : { ...options };
      selected = gesture = press = null;
      last = null;
      draw();
    },
    frame,
    down,
    move,
    up,
    cancel() {
      press = gesture = null;
      last = null;
      stepDebt = 0;
    },
    destroy() {
      left = true;
      g.abandon();
      g.destroy();
    },
  };
}
