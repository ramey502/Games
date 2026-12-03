import { button, contain } from '../minigame/draw.mjs';
import { drawParcel, drawVehicle } from '../src/art.mjs';
import { createArtCanvas } from '../src/art-textures.mjs';
import { createLoadBalance, loadMoment, rotatePoint, tiltPose } from '../src/load-balance.mjs';
import { localPolygons, parcelPose } from '../src/shapes.mjs';
import { createCosmeticInventory } from '../src/cosmetic-inventory.mjs';
import { VEHICLES } from '../src/routes.mjs';
import { createCartLab, STUDY_SEEDS, RIGS, TRIPS } from './dynamic-cart.mjs';

const labels = { A: '经典装载', B: '动态装载', C: '运输挑战' };
const seedList = [...STUDY_SEEDS, 2371, 1301, 1423];
const font = '-apple-system, "PingFang SC", sans-serif';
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

export function createLabView(
  Matter,
  canvas,
  art,
  { exit, reduced = false, seed = 0, read = () => null } = {},
) {
  const c = canvas.getContext('2d');
  seed = Number(seed);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) seed = 0;
  let fastReview = false;
  let options = { mode: 'A', version: 2, vehicle: 'trolley', seed, model: 'B1', profile: 'gentle' };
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
  let notice = '',
    until = 0,
    pose = null,
    zoom = 1,
    camera = 180,
    stage,
    visual;
  function reset(next = options) {
    g?.destroy();
    options = { ...next };
    fastReview = false;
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
    const primary = id === 'checkout' || id === 'retry';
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
  function inspectEvents() {
    for (const e of g.drainEvents()) {
      if (e.type === 'lost') {
        if (clock - lastLoss > 0.75) {
          lostCount = 0;
          lostValue = 0;
        }
        lastLoss = clock;
        lostCount++;
        if (e.parcel.secured) lostValue += e.parcel.shape.value;
        tell('滑落 ' + lostCount + ' 件' + (lostValue ? ' · 扣回 ¥' + lostValue : ' · 未计费'));
      }
      if (e.type === 'stable' && e.earned > 0)
        tell((e.closeCall ? '险险稳住' : e.bridge ? '搭桥落稳' : '落稳') + '  +¥' + e.earned);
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
    c.rect(0, stage.top, W, stage.bottom - stage.top);
    c.clip();
    const bg = (night && art.night) || art.yard;
    if (bg) {
      const h = stage.bottom - stage.top,
        k = Math.max((W + (g.mode === 'C' && !reduced ? 64 : 0)) / bg.width, h / bg.height);
      c.drawImage(
        bg,
        (W - bg.width * k) / 2 - (reduced ? 0 : 28 * Math.tanh(g.travel / 430)),
        stage.top + (h - bg.height * k) * 0.6,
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
    if (preview && gesture && fine && preview.supported) {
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
      text(c, '接触处放大', sx + 6, sy + 9, 9, '#fff4d0');
    }
    let status = clock < until ? notice : '';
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
    if (!g) return;
    buttons = [];
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#faecd3';
    c.fillRect(0, 0, W, H);
    const head = margin + 80,
      foot = H - safeBottom - 133;
    stage = { top: head, bottom: foot, base: foot - 13 };
    contain(c, art.logo, { x: 12, y: margin + 3, width: 94, height: 37 });
    text(c, '装载试玩', 112, margin + 25, 12, '#996f46');
    control('settings', '设置', 233, margin + 8, 53, 32, () => {
      selected = null;
      settings = { ...options };
    });
    control('exit', '退出', 292, margin + 8, 53, 32, exit);
    const empty = g.placed === 0 && !selected;
    if (empty) {
      ['A', 'C'].forEach((id, i) =>
        plaque(
          id,
          labels[id],
          12 + i * 169,
          margin + 43,
          163,
          36,
          () => reset({ ...options, mode: id, profile: id === 'C' ? 'gentle' : options.profile }),
          g.mode === id,
        ),
      );
    } else {
      text(c, labels[g.mode] + '  ·  ' + g.vehicle.name, 14, margin + 60, 15);
      if (g.mode === 'C') text(c, g.trip.label, 345, margin + 60, 13, '#88532f', 'right');
    }
    playfield();
    const y = foot + 9,
      ended = g.phase === 'finished',
      ready = g.phase === 'ready';
    text(c, ended ? '最终实收' : '暂计运费', 15, y + 5, 12, '#80593d');
    text(c, '¥' + g.score, 77, y + 4, 19, '#9c401e');
    text(
      c,
      (ended && g.departed ? '送达 ' : '已装 ') +
        g.cargo.filter((p) => p.secured).length +
        ' 件   ·   掉落 ' +
        g.lost +
        ' 件',
      345,
      y + 4,
      13,
      '#624535',
      'right',
    );
    if (ended) {
      if (g.departed)
        text(
          c,
          '出发货值 ¥' + g.departureScore + '    途中及清点扣回 ¥' + g.tripDeduction,
          16,
          y + 38,
          16,
        );
      else
        text(
          c,
          (g.tipped ? '车体倾覆' : g.finishReason === 'loss' ? '掉落清点' : '主动收工') +
            '  ·  尝试 ' +
            g.placed +
            ' 件',
          16,
          y + 38,
          15,
        );
      plaque('retry', '同组货再来一次', 14, y + 77, 332, 38, () => reset(), true);
    } else if (g.departed) {
      const closing = g.phase === 'closing';
      const stopping = closing && Math.abs(g.driveSpeed) > 6;
      const status = closing
        ? stopping
          ? g.finishReason === 'loss'
            ? '提前制动'
            : '减速'
          : g.cargoMoving
            ? '到站 · 货物仍在晃动'
            : '到站清点'
        : g.driveStage;
      const frac = Math.min(1, g.tripTime / g.tripDuration);
      text(c, status, 15, y + 37, 17);
      text(
        c,
        '出发 ¥' + g.departureScore + '   扣回 ¥' + g.tripDeduction,
        345,
        y + 37,
        13,
        '#80593d',
        'right',
      );
      box(c, 15, y + 55, 330, 6, 3, '#e8cea2');
      box(c, 15, y + 55, Math.max(6, 330 * frac), 6, 3, '#bd7342');
      if (closing && g.profile !== 'original' && g.arrivalTime >= 1.5) {
        control(
          'observe',
          fastReview ? '恢复原速' : '加速观察 ×3',
          13,
          y + 77,
          g.arrivalLate ? 163 : 332,
          37,
          () => {
            fastReview = !fastReview;
          },
          fastReview,
        );
        if (g.arrivalLate) control('restart', '同组重试', 184, y + 77, 161, 37, () => reset());
      } else if (g.arrivalLate) control('restart', '同组重试', 13, y + 77, 332, 37, () => reset());
      else
        plaque(
          'inTransit',
          closing ? '清点完成后出收据' : '运输中…',
          13,
          y + 77,
          332,
          37,
          () => {},
          false,
          false,
        );
    } else {
      g.offers.forEach((shape, i) => {
        const x = 12 + i * 171,
          oy = y + 20;
        control(
          'offer' + i,
          '',
          x,
          oy,
          165,
          48,
          () => select(shape),
          selected?.shape === shape,
          ready,
        );
        drawParcel(
          c,
          shape,
          x + 33,
          oy + 24,
          0,
          Math.min(48 / shape.width, 33 / shape.height),
          1,
          1,
          false,
          appearance,
        );
        text(c, shape.name, x + 63, oy + 14, 13, selected?.shape === shape ? '#fff2cb' : '#593724');
        text(
          c,
          '¥' + shape.value,
          x + 63,
          oy + 34,
          16,
          selected?.shape === shape ? '#ffda77' : '#9b4726',
        );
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
                ? '出发 · 暂计 ¥' + g.score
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
          g.checkout();
        },
        true,
        ready && g.placed > 0,
      );
    }
    if (empty && g.mode === 'C') {
      ['gentle', 'standard'].forEach((key, i) =>
        control(
          key,
          TRIPS[key].label,
          40 + i * 143,
          stage.top + 9,
          137,
          31,
          () => reset({ ...options, profile: key }),
          g.profile === key,
        ),
      );
      box(c, 57, stage.top + 48, 246, 23, 11, '#553625dd');
      text(c, '到站后按保留货物结算', 180, stage.top + 59, 12, '#fff2cc', 'center');
    } else if (empty) {
      box(c, 67, stage.top + 8, 226, 25, 12, '#553625df');
      text(c, '选货拖入车板 · 松手放下', 180, stage.top + 20, 13, '#fff1c4', 'center');
    } else if (g.mode === 'C' && g.phase === 'ready' && !selected && clock >= until) {
      text(c, '到站后按保留货物结算', 180, stage.top + 46, 12, '#513824', 'center');
    }
    if (settings) {
      buttons = [];
      settingsPanel();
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
    if (gesture || press) return;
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
    if (!settings) {
      stepDebt += dt * (fastReview && g.departed && g.phase === 'closing' ? 3 : 1);
      while (stepDebt >= 1 / 60) {
        g.step();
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
        const left = Math.min(center - 110, ...g.cargo.map((p) => p.body.bounds.min.x));
        const right = Math.max(center + 110, ...g.cargo.map((p) => p.body.bounds.max.x));
        target = Math.min(target, (W - 22) / (right - left));
        center = (right + left) / 2;
      }
      zoom += (target - zoom) * (1 - Math.exp(-dt * 6));
      camera = center;
    }
    draw();
  }
  reset();
  return {
    resize,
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
      g.destroy();
    },
  };
}
