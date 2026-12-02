import { arrival } from '../src/interaction.mjs';
import { drawChoiceInRect, drawParcel, drawVehicle, vehiclePreview } from '../src/art.mjs';
import { parcelPose } from '../src/shapes.mjs';
import { DECK_Y } from '../src/physics.mjs';
import { recordProgress } from '../src/challenge.mjs';
import { roundBox, text, contain, sliced, button } from './draw.mjs';
import { VEHICLES } from '../src/routes.mjs';
import { careerGoal, canUseVehicle } from '../src/career.mjs';
import { drawCheckoutCue } from '../src/onboarding-art.mjs';
import { describeFreight } from '../src/freight-presentation.mjs';

export function createView(platform, art) {
  const ctx = platform.screen.getContext('2d');
  let cachedOffers,
    displayedOffers,
    choices = [];
  const presses = new Map();
  function press(app, key) {
    const target = app.isPressed(key) ? 1 : 0;
    let state = presses.get(key);
    if (!state) {
      state = { target: 0, from: 0, value: 0, at: app.time };
      presses.set(key, state);
    }
    if (target !== state.target) {
      state.from = state.value;
      state.target = target;
      state.at = app.time;
    }
    state.value =
      state.from + (state.target - state.from) * arrival(app.time - state.at, target ? 0.12 : 0.24);
    return state.value;
  }
  function resize(layout, dpr) {
    platform.screen.width = Math.round(layout.width * dpr);
    platform.screen.height = Math.round(layout.height * dpr);
    cachedOffers = null;
  }
  function prepareChoices(app) {
    const l = app.layout;
    if (!displayedOffers || app.game.phase === 'ready') displayedOffers = app.game.offers;
    if (displayedOffers === cachedOffers) return;
    cachedOffers = displayedOffers;
    choices = displayedOffers.map((shape, i) => {
      const r = l.choices[i],
        canvas = platform.createCanvas();
      canvas.width = Math.round(r.width * 2);
      canvas.height = Math.round(l.choiceCanvasHeight * 2);
      const c = canvas.getContext('2d');
      c.scale(2, 2);
      const bounds = drawChoiceInRect(c, shape, r.width, l.choiceCanvasHeight);
      return { canvas, bounds, shape, freight: describeFreight(shape) };
    });
  }
  function price(value, x, y, small) {
    const w = 44,
      h = 23;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((-5 * Math.PI) / 180);
    roundBox(ctx, -w / 2, -h / 2 + 2, w, h, 5, '#b97436');
    const gradient = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    gradient.addColorStop(0, '#fff8d2');
    gradient.addColorStop(1, '#ffdfa4');
    roundBox(ctx, -w / 2, -h / 2, w, h, 5, gradient, '#56222b', 1.7);
    ctx.save();
    ctx.translate(-w / 2, -h / 2);
    ctx.rotate(-0.6);
    roundBox(ctx, -2, -5, 4, 10, 2, '#f86c54', '#63302b', 1.3);
    ctx.restore();
    text(ctx, `¥${value}`, 0, 0, small ? 17 : 19, '#4b2025', 'center');
    ctx.restore();
  }
  function freightInfo(freight, r, small) {
    const midY = r.y + r.height / 2;
    const traitWidth = r.width - 48;
    price(freight.value, r.x + 22, midY, small);
    roundBox(ctx, r.x + 48, midY - 11, traitWidth, 22, 5, '#fff3d4', '#ab754b', 1);
    text(ctx, freight.label, r.x + 48 + traitWidth / 2, midY, small ? 12 : 13, '#553028', 'center');
  }
  function soundIcon(r, on, pressed) {
    ctx.save();
    if (pressed) ctx.translate(0, 2);
    roundBox(ctx, r.x, r.y + 2, r.width, r.height, 19, '#4d2732');
    const g = ctx.createLinearGradient(0, r.y, 0, r.bottom);
    g.addColorStop(0, '#fff5ce');
    g.addColorStop(1, '#ffcd6c');
    roundBox(ctx, r.x, r.y, r.width, r.height, 19, g, '#623033');
    ctx.translate(r.x + 10, r.y + 9);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#4b2025';
    ctx.beginPath();
    ctx.moveTo(9, 2);
    ctx.lineTo(4, 6);
    ctx.lineTo(1, 6);
    ctx.lineTo(1, 13);
    ctx.lineTo(4, 13);
    ctx.lineTo(9, 17);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    if (on) {
      ctx.arc(8, 9.5, 7, -0.8, 0.8);
      ctx.moveTo(16, 1);
      ctx.arc(8, 9.5, 11, -0.8, 0.8);
    } else {
      ctx.moveTo(13, 6);
      ctx.lineTo(19, 13);
      ctx.moveTo(19, 6);
      ctx.lineTo(13, 13);
    }
    ctx.stroke();
    ctx.restore();
  }
  function meter(x, y, w, ratio) {
    roundBox(ctx, x, y, w, 6, 3, '#dfc69a');
    if (ratio > 0) roundBox(ctx, x, y, Math.max(6, w * Math.min(1, ratio)), 6, 3, '#e7a431');
  }
  function receipt(app) {
    const l = app.layout,
      r = l.receipt,
      s = r.height / 516,
      rx = r.x + 26,
      rr = r.right - 26,
      g = app.result;
    ctx.fillStyle = 'rgba(35,44,83,.72)';
    ctx.fillRect(0, 0, l.width, l.height);
    roundBox(ctx, r.x, r.y + 7, r.width, r.height, 24, '#ba743a');
    const fill = ctx.createLinearGradient(r.x, r.y, r.right, r.bottom);
    fill.addColorStop(0, '#fff7d6');
    fill.addColorStop(1, '#ffe9b6');
    roundBox(ctx, r.x, r.y, r.width, r.height, 24, fill, '#65302c', 3);
    roundBox(ctx, r.x + 5, r.y + 5, r.width - 10, r.height - 10, 19, null, '#fff9e3', 3);
    contain(ctx, art.coin, { x: r.right - 90, y: r.y - 33, width: 72, height: 72 });
    const y = (n) => r.y + n * s;
    text(ctx, g.routeLabel || '搬运站 · 今日战绩', rx, y(38), 10, '#96704e');
    ctx.save();
    ctx.translate(rx, y(76));
    ctx.rotate(-0.105);
    roundBox(ctx, 0, -12, 76, 24, 4, null, '#db6b39');
    text(
      ctx,
      g.newBest ? '个人新纪录' : g.reason === 'loss' ? '下车慢一点' : '稳稳到手',
      38,
      0,
      12,
      '#b54b27',
      'center',
    );
    ctx.restore();
    text(
      ctx,
      g.reason === 'loss' ? '这车先到这里' : '今天就到这儿',
      rx,
      y(121),
      l.short ? 23 : 26,
      '#4b2025',
    );
    text(
      ctx,
      g.reason === 'loss'
        ? `掉了 ${g.lost} 件，留下的货照样结算。`
        : '知道什么时候收工，也是本事。',
      rx,
      y(154),
      10.5,
      '#906748',
    );
    ctx.strokeStyle = '#d9b785';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    for (const yy of [184, 251]) {
      ctx.beginPath();
      ctx.moveTo(rx, y(yy));
      ctx.lineTo(rr, y(yy));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    text(ctx, '本车实收', rx, y(218), 12, '#4b2025');
    text(ctx, `¥${g.score}`, rr, y(218), 41, '#c14d24', 'right', false, rr - rx - 70);
    const lines = [
      ['送达箱子', `${g.delivered} 件 / 已尝试 ${g.placed} 件`],
      ['掉落损失', `${g.lost} 件 · ¥${g.lossValue}`],
      [
        '累计运费',
        `¥${Math.round(g.progress.before.total + (g.progress.after.total - g.progress.before.total) * (1 - Math.pow(1 - Math.min(1, g.progressAge / 0.7), 3)))}`,
      ],
    ];
    lines.forEach(([a, b], i) => {
      text(ctx, a, rx, y(278 + i * 26), 11, '#997148');
      text(ctx, b, rr, y(278 + i * 26), 11, '#63402f', 'right');
    });
    const goal = careerGoal(g.progress.after);
    const earned = g.progress.newVehicle;
    text(
      ctx,
      earned
        ? `新车到手 · ${earned.name}`
        : goal.vehicle
          ? `还差 ¥${goal.remaining} 解锁${goal.vehicle.name}`
          : `车库 ${VEHICLES.length} / ${VEHICLES.length} · 全部已解锁`,
      l.width / 2,
      l.restart.y - 34,
      10.5,
      earned ? '#ab651b' : '#956b44',
      'center',
      false,
      rr - rx,
    );
    // Keep a just-completed milestone as the receipt target; the garage shows the next one.
    const milestone = earned || goal.vehicle;
    const before = milestone ? Math.min(1, g.progress.before.total / milestone.unlockAt) : 1;
    const after = milestone ? Math.min(1, g.progress.after.total / milestone.unlockAt) : 1;
    const ratio =
      before + (after - before) * (1 - Math.pow(1 - Math.min(1, g.progressAge / 0.7), 3));
    meter(rx, l.restart.y - 22, rr - rx, ratio);
    if (!app.career.saved)
      text(ctx, '进度暂存本次游戏', l.width / 2, l.restart.y - 8, 8, '#b54b27', 'center');
    button(ctx, art.primary, l.restart, '这车重试', app.isPressed('restart'), false);
    button(
      ctx,
      art.plaque,
      l.newRun,
      g.progress.newVehicle ? '试试新车' : '换车接活',
      app.isPressed('newRun'),
      false,
      false,
    );
    button(ctx, art.plaque, l.share, '喊好友挑战', app.isPressed('share'), false, false);
  }
  function dispatch(app) {
    const l = app.layout,
      p = l.dispatchPanel;
    ctx.fillStyle = 'rgba(28,31,65,.76)';
    ctx.fillRect(0, 0, l.width, l.height);
    roundBox(ctx, p.x, p.y + 6, p.width, p.height, 22, '#b97436');
    roundBox(ctx, p.x, p.y, p.width, p.height, 22, '#fff0c7', '#65302c', 3);
    text(ctx, '我的车库', p.x + 20, p.y + 30, 21, '#54242c');
    text(ctx, '×', l.dispatchClose.x + 18, l.dispatchClose.y + 18, 26, '#8e5539', 'center');
    VEHICLES.forEach((vehicle, i) => {
      const r = l['vehicle' + i],
        chosen = app.dispatch.vehicle === vehicle.id;
      roundBox(
        ctx,
        r.x,
        r.y,
        r.width,
        r.height,
        12,
        chosen ? '#ffdda0' : '#fff8de',
        chosen ? '#e3911d' : '#bf9863',
        chosen ? 3 : 1.5,
      );
      ctx.save();
      const preview = vehiclePreview(vehicle);
      const scale = Math.min((r.width - 18) / preview.width, (r.height - 80) / preview.height);
      ctx.translate(r.x + r.width / 2, r.y + 8 + (r.height - 80) * 0.67);
      ctx.scale(scale, scale);
      ctx.translate(-preview.center, -DECK_Y);
      drawVehicle(ctx, vehicle);
      ctx.restore();
      const center = r.x + r.width / 2;
      text(ctx, vehicle.name, center, r.bottom - 58, 12, '#54242c', 'center', false, r.width - 12);
      text(
        ctx,
        vehicle.subtitle,
        center,
        r.bottom - 39,
        9,
        '#97633c',
        'center',
        false,
        r.width - 12,
      );
      const unlocked = canUseVehicle(app.career.snapshot, vehicle.id);
      text(
        ctx,
        unlocked ? '已拥有' : `累计 ¥${vehicle.unlockAt} 解锁`,
        center,
        r.bottom - 20,
        10,
        unlocked ? '#478369' : '#b07830',
        'center',
        false,
        r.width - 12,
      );
      if (chosen) text(ctx, '✓', r.right - 14, r.y + 17, 18, '#b46c15', 'center');
    });
    const goal = careerGoal(app.career.snapshot);
    text(
      ctx,
      goal.vehicle
        ? `还差 ¥${goal.remaining} · 解锁${goal.vehicle.name}`
        : `累计 ¥${app.career.snapshot.total} · 车库 ${VEHICLES.length} / ${VEHICLES.length}`,
      l.width / 2,
      l.dispatchStart.y - 38,
      10,
      '#986d40',
      'center',
      false,
      p.width - 36,
    );
    meter(p.x + 18, l.dispatchStart.y - 29, p.width - 36, goal.ratio);
    const best = app.dispatchBest;
    text(
      ctx,
      `累计 ¥${app.career.snapshot.total} · ${best ? `本车纪录 ¥${best}` : '本车纪录待创造'}`,
      l.width / 2,
      l.dispatchStart.y - 15,
      10,
      '#986d40',
      'center',
    );
    button(
      ctx,
      art.primary,
      l.dispatchStart,
      app.enabled('dispatchStart') ? '接活开工' : '尚未解锁',
      app.isPressed('dispatchStart'),
      !app.enabled('dispatchStart'),
    );
  }
  function render(app, time, hint) {
    const l = app.layout,
      dpr = app.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, l.width, l.height);
    ctx.drawImage(art.yard, 0, 0, l.width, l.height);
    ctx.drawImage(app.stageCanvas, l.stage.x, l.stage.y, l.stage.width, l.stage.height);
    contain(ctx, art.logo, l.logo);
    ctx.save();
    const pulseAge = app.incomePulse ? time - app.incomePulse.started : 1;
    if (pulseAge >= 0 && pulseAge < 0.36 && !app.renderer.reducedMotion) {
      const scale = 1 + Math.sin((pulseAge / 0.36) * Math.PI) * 0.07;
      const x = l.earnings.x + l.earnings.width / 2,
        y = l.earnings.y + l.earnings.height / 2;
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.translate(-x, -y);
    }
    sliced(ctx, art.plaque, l.earnings, 70);
    contain(ctx, art.coin, { x: l.earnings.x - 14, y: l.earnings.y - 1, width: 43, height: 45 });
    text(
      ctx,
      `¥${app.game.score}`,
      l.earnings.right - 10,
      l.earnings.y + l.earnings.height / 2 - 1,
      Math.min(34, l.width * 0.075),
      '#4b2025',
      'right',
      false,
      l.earnings.width - 37,
    );
    ctx.restore();
    soundIcon(l.sound, app.sound.enabled, app.isPressed('sound'));
    text(
      ctx,
      `已装 ${app.game.cargo.filter((p) => p.secured).length} 件`,
      l.sound.right + 7,
      l.sound.y + 19,
      11,
      '#fff9dd',
    );
    for (let i = 0; i < 3; i++) {
      const x = l.lives.x + i * 35,
        y = l.lives.y;
      roundBox(ctx, x, y + 2, 29, 31, 10, '#73332b');
      roundBox(ctx, x, y, 29, 31, 10, '#ffdfa3', '#542431');
      roundBox(ctx, x + 3, y + 3, 22, 22, 7, '#fff3cd');
      if (i < app.game.lost) text(ctx, '×', x + 14.5, y + 14, 34, '#f4483f', 'center', 1.6);
    }
    const record = recordProgress(app.game.score, app.recordTarget);
    if (app.game.placed === 0)
      button(
        ctx,
        art.plaque,
        l.dispatchOpen,
        '我的车库',
        app.isPressed('dispatchOpen'),
        false,
        false,
      );
    text(ctx, record.title, l.stage.right - 6, l.stage.y + 13, 9, '#fff8de', 'right');
    text(
      ctx,
      record.detail,
      l.stage.right - 6,
      l.stage.y + 29,
      10,
      record.exceeded ? '#ffe592' : '#fff8de',
      'right',
      record.exceeded ? 1 : false,
    );
    if (app.game.placed === 0 && !app.selected) {
      const goal = careerGoal(app.career.snapshot);
      text(
        ctx,
        goal.vehicle
          ? `${goal.vehicle.name} · 还差 ¥${goal.remaining}`
          : `车库 ${VEHICLES.length} / ${VEHICLES.length} · 换辆车试试`,
        14,
        l.stage.y + 48,
        9,
        '#fff8de',
      );
      meter(14, l.stage.y + 57, 116, goal.ratio);
    }
    prepareChoices(app);
    sliced(ctx, art.shelf, l.shelf, 120);
    choices.forEach(({ canvas, bounds, shape, freight }, i) => {
      const r = l.choices[i],
        chosen = app.selected?.shape.id === shape.id;
      ctx.save();
      const enter = app.renderer.reducedMotion ? 1 : arrival(time - app.offerArrival - i * 0.055);
      const lift = chosen ? 5 * (app.renderer.reducedMotion ? 1 : arrival(app.selected.age)) : 0;
      ctx.globalAlpha = Math.max(0, Math.min(1, enter));
      if (app.game.phase !== 'ready') ctx.globalAlpha *= 0.55;
      ctx.save();
      ctx.translate(0, 12 * (1 - enter));
      if (chosen || shape.rare) {
        ctx.shadowColor = '#fff8a4';
        ctx.shadowBlur = 5;
      }
      const artY = r.y + l.choiceCanvasTop - lift;
      ctx.drawImage(canvas, r.x, artY, r.width, l.choiceCanvasHeight);
      ctx.shadowColor = 'transparent';
      if (chosen) {
        roundBox(
          ctx,
          r.x + bounds.left - 8,
          artY + bounds.top - 8,
          20,
          20,
          10,
          '#3d9a78',
          '#365c52',
        );
        text(ctx, '✓', r.x + bounds.left + 2, artY + bounds.top + 2, 13, '#fff5d6', 'center');
      }
      ctx.restore();
      freightInfo(freight, l.choiceInfo[i], l.height <= 680);
      ctx.restore();
    });
    const turn = Math.max(1, app.game.placed + (app.game.phase === 'ready' ? 1 : 0));
    if (hint?.kind !== 'intro')
      text(ctx, `第 ${turn} 件`, l.turn.x, l.turn.y, 9, '#553028', 'right');
    const ready = app.game.phase === 'ready';
    button(
      ctx,
      art.primary,
      l.checkout,
      ready
        ? '收工'
        : app.game.phase === 'finished'
          ? '已收工'
          : app.game.phase === 'closing'
            ? '清点中'
            : '稳一稳…',
      press(app, 'checkout'),
      !ready || app.game.placed === 0 || app.activePointer !== null,
    );
    drawCheckoutCue(ctx, l.checkout, hint);
    if (app.result && !app.departure.active) receipt(app);
    if (app.toast && time < app.toast.until && (!app.result || app.toast.warn)) {
      ctx.font = 'bold 12px sans-serif';
      const w = Math.min(l.width - 30, ctx.measureText(app.toast.message).width + 26),
        x = (l.width - w) / 2,
        y = app.result ? l.receipt.bottom - 100 : l.stage.y + 30;
      roundBox(ctx, x, y, w, 34, 9, app.toast.warn ? '#ffe0c2' : '#fff0bf', '#6b3829');
      text(
        ctx,
        app.toast.message,
        l.width / 2,
        y + 17,
        12,
        app.toast.warn ? '#af302b' : '#663321',
        'center',
      );
    }
    if (app.dispatch) dispatch(app);
    if (l.width > l.height) {
      ctx.fillStyle = '#30a8e6';
      ctx.fillRect(0, 0, l.width, l.height);
      text(ctx, '竖起手机，开始装车', l.width / 2, l.height / 2, 24, '#fff4cd', 'center');
    }
  }
  function shareCard(app) {
    const canvas = platform.createCanvas();
    canvas.width = 500;
    canvas.height = 400;
    const c = canvas.getContext('2d');
    // Crop the portrait yard to the landscape share card; preserve its proportions.
    const background = art.yard;
    const backgroundScale = Math.max(500 / background.width, 400 / background.height);
    c.drawImage(
      background,
      (500 - background.width * backgroundScale) / 2,
      400 - background.height * backgroundScale,
      background.width * backgroundScale,
      background.height * backgroundScale,
    );
    c.fillStyle = 'rgba(255,248,220,.8)';
    c.fillRect(0, 0, 500, 132);
    contain(c, art.logo, { x: 20, y: 10, width: 245, height: 85 });
    text(c, `运费 ¥${app.result.score}`, 475, 57, 34, '#663027', 'right');
    text(
      c,
      `稳稳送达 ${app.result.delivered} 件，你能再多装一件吗？`,
      250,
      111,
      18,
      '#633d35',
      'center',
    );
    const cargo = app.game.cargo,
      top = Math.min(DECK_Y - 90, app.game.top),
      floor = DECK_Y + 56;
    let reach = Math.max(110, app.game.vehicle.deckWidth / 2 + 20, app.game.vehicle.viewReach || 0);
    for (const p of cargo)
      reach = Math.max(reach, 180 - p.body.bounds.min.x, p.body.bounds.max.x - 180);
    const scale = Math.min(230 / (floor - top), 440 / (reach * 2));
    c.save();
    c.translate(250, 380);
    c.scale(scale, scale);
    c.translate(-180, -floor);
    drawVehicle(c, app.game.vehicle);
    for (const p of cargo) {
      const pose = parcelPose(p);
      drawParcel(c, p.shape, pose.x, pose.y, pose.angle);
    }
    c.restore();
    return canvas;
  }
  return { resize, render, shareCard };
}
