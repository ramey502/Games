import {
  rotationHelp,
  ROTATION_HELP_KEY,
  emptyPlayfield,
  isRotationTap,
} from '../src/interaction.mjs';
import { GAME_NAME } from '../src/brand.mjs';
import { createOnboarding } from '../src/onboarding.mjs';
import Matter from 'matter-js';
import { createGame } from '../src/physics.mjs';
import { createRenderer } from '../src/art.mjs';
import { createSound } from '../src/sound.mjs';
import { createPlatform } from './platform.mjs';
import { loadNativeArt } from './assets.mjs';
import { createLayout, contains } from './layout.mjs';
import { createView } from './view.mjs';
import { text } from './draw.mjs';
import { recordProgress, freshSeed } from '../src/challenge.mjs';
import { createDeparture } from '../src/feedback.mjs';
import { VEHICLES, setupOptions, recordKey, readVehicleRecord } from '../src/routes.mjs';
import { MIN_FREIGHT, MAX_FREIGHT } from '../src/shapes.mjs';
import { createCareer, newRunId, availableSetup, canUseVehicle } from '../src/career.mjs';

export function sharePayload(result, imageUrl) {
  const score = result?.score || 0,
    delivered = result?.delivered || 0;
  const data = {
    title:
      score > 0
        ? `《${GAME_NAME}》${result?.routeLabel ? result.routeLabel + '：' : ''}我装了${delivered}件，运费¥${score}！你能再多装一件吗？`
        : `${GAME_NAME}：你能稳稳装下几件？`,
    query: `from=result&score=${score}&delivered=${delivered}`,
  };
  if (imageUrl) data.imageUrl = imageUrl;
  return data;
}
export function readFriendScore(query) {
  if (query?.from !== 'result') return null;
  const score = Number(query.score),
    delivered = Number(query.delivered);
  if (
    !Number.isSafeInteger(score) ||
    score < 0 ||
    !Number.isSafeInteger(delivered) ||
    delivered < 0 ||
    delivered > Math.floor(Number.MAX_SAFE_INTEGER / MAX_FREIGHT) ||
    score < delivered * MIN_FREIGHT ||
    score > delivered * MAX_FREIGHT
  )
    return null;
  return { score, delivered };
}

export class NativeGame {
  constructor(platform, art, seed) {
    this.platform = platform;
    this.wx = platform.wx;
    this.career = createCareer(platform.careerStorage);
    this.runId = newRunId();
    this.game = createGame(Matter, seed, this.career.snapshot.preferred);
    this.dispatch = null;
    this.rotationHelp = rotationHelp({
      read: () => this.wx.getStorageSync(ROTATION_HELP_KEY),
      write: (value) => this.wx.setStorageSync(ROTATION_HELP_KEY, value),
    });
    this.onboarding = createOnboarding({
      read: (key) => this.wx.getStorageSync(key),
      write: (key, value) => this.wx.setStorageSync(key, value),
      total: this.career.snapshot.total,
    });
    this.offerArrival = 0;
    this.selected = null;
    this.activePointer = null;
    this.gesture = null;
    this.pressed = new Map();
    this.result = null;
    this.departure = createDeparture();
    this.incomePulse = null;
    this.shareImage = null;
    this.best = readVehicleRecord(platform.readBest, setupOptions(this.game));
    this.recordTarget = this.best;
    this.recordCelebrated = false;
    this.toast = null;
    this.time = 0;
    this.lastTime = 0;
    this.accumulator = 0;
    this.hidden = false;
    this.sound = createSound(() => this.wx.createWebAudioContext());
    this.layout = createLayout(platform.windowInfo());
    this.dpr = Math.min(platform.windowInfo().pixelRatio || 1, 2);
    this.stageCanvas = platform.createCanvas();
    this.renderer = createRenderer(
      this.stageCanvas,
      () => this.game,
      () => this.selected,
      {
        getBounds: () => this.layout.stage,
        getPixelRatio: () => this.dpr,
        reducedMotion: false,
        observeResize: false,
        Matter,
      },
    );
    this.view = createView(platform, art);
    this.view.resize(this.layout, this.dpr);
    this.wx.onTouchStart((event) => this.touchStart(event));
    this.wx.onTouchMove((event) => this.touchMove(event));
    this.wx.onTouchEnd((event) => this.touchEnd(event));
    this.wx.onTouchCancel((event) => this.touchCancel(event));
    this.wx.onWindowResize?.(() => this.resize());
    this.wx.showShareMenu({});
    this.wx.onShareAppMessage(() =>
      sharePayload(
        this.result || {
          score: this.game.score,
          delivered: this.game.cargo.filter((p) => p.secured).length,
        },
        this.result ? this.shareImage : null,
      ),
    );
    const friend = readFriendScore(this.wx.getLaunchOptionsSync?.().query);
    if (friend) this.notify(`好友装了 ${friend.delivered} 件 · 运费 ¥${friend.score}`);
  }
  get paused() {
    return this.hidden || this.layout.width > this.layout.height;
  }
  get onboardingHint() {
    if (this.dispatch || this.result || this.game.phase !== 'ready') return null;
    return this.onboarding.hint({
      selected: this.selected,
      activePointer: this.activePointer,
      rotationNeeded: this.rotationHelp.needed,
    });
  }
  isPressed(key) {
    return [...this.pressed.values()].some((p) => p.key === key);
  }
  notify(message, warn = false) {
    this.toast = { message, warn, until: this.time + 1.8 };
  }
  resize() {
    this.cancelDrag();
    this.pressed.clear();
    this.lastTime = 0;
    this.accumulator = 0;
    const info = this.platform.windowInfo();
    this.layout = createLayout(info);
    this.dpr = Math.min(info.pixelRatio || 1, 2);
    this.renderer.resize();
    this.view.resize(this.layout, this.dpr);
  }
  suspend() {
    this.hidden = true;
    this.cancelDrag();
    this.pressed.clear();
    this.accumulator = 0;
    this.lastTime = 0;
    this.sound.pause();
  }
  resume(options) {
    this.hidden = false;
    this.resize();
    this.sound.resume();
    this.career.flush();
    const friend = readFriendScore(options?.query);
    if (friend) this.notify(`好友装了 ${friend.delivered} 件 · 运费 ¥${friend.score}`);
  }
  select(shape) {
    if (this.game.phase !== 'ready') return;
    if (this.selected?.shape.id !== shape.id) {
      this.selected = {
        shape,
        x: 180,
        y: this.game.top - Math.max(shape.width, shape.height) / 2 - 70,
        angle: 0,
        visualAngle: 0,
        dragging: false,
        age: 0,
        rotationHint: this.rotationHelp.needed,
      };
      this.sound.play('select');
    }
    this.onboarding.interact();
  }
  rotate() {
    if (!this.selected || this.game.phase !== 'ready') return;
    this.sound.unlock();
    this.selected.angle += Math.PI / 2;
    const s = this.selected,
      w =
        Math.abs(Math.cos(s.angle)) * s.shape.width + Math.abs(Math.sin(s.angle)) * s.shape.height;
    const pos = this.game.placement(s.shape, this.renderer.clampDragX(s.x, w), s.y, s.angle);
    s.x = pos.x;
    s.y = pos.y;
    if (s.dragging && this.gesture?.point) this.updateDrag(this.gesture.point);
    this.rotationHelp.learn();
    this.selected.rotationHint = false;
    this.sound.play('rotate');
    this.platform.vibrate(false);
  }
  cancelDrag() {
    this.activePointer = null;
    this.gesture = null;
    if (this.selected) this.selected.dragging = false;
  }
  updateDrag(point) {
    if (!this.selected || point.identifier !== this.activePointer || !this.gesture) return;
    const x = point.clientX,
      y = point.clientY;
    if (Math.hypot(x - this.gesture.x, y - this.gesture.y) > 7) this.gesture.moved = true;
    if (!this.gesture.moved || !contains(this.layout.stage, x, y)) return;
    this.gesture.point = { identifier: point.identifier, clientX: x, clientY: y };
    const p = this.renderer.worldPoint(x, y),
      top = this.renderer.worldPoint(x, this.layout.stage.y + 49).y,
      s = this.selected;
    const h =
      Math.abs(Math.cos(s.angle)) * s.shape.height + Math.abs(Math.sin(s.angle)) * s.shape.width;
    const w =
      Math.abs(Math.cos(s.angle)) * s.shape.width + Math.abs(Math.sin(s.angle)) * s.shape.height;
    const pos = this.game.placement(
      s.shape,
      this.renderer.clampDragX(p.x, w),
      Math.max(top + h / 2, p.y - p.fingerOffset),
      s.angle,
    );
    s.x = pos.x;
    s.y = pos.y;
    s.dragging = true;
  }
  controlAt(x, y) {
    const l = this.layout;
    if (this.dispatch) {
      for (const key of [
        'dispatchClose',
        'dispatchStart',
        'vehicle0',
        'vehicle1',
        'vehicle2',
        'vehicle3',
      ])
        if (contains(l[key], x, y)) return key;
      return null;
    }
    if (this.departure.active) return contains(l.sound, x, y) ? 'sound' : null;
    if (this.result) {
      if (contains(l.restart, x, y)) return 'restart';
      if (contains(l.newRun, x, y)) return 'newRun';
      if (contains(l.share, x, y)) return 'share';
      return null;
    }
    if (this.game.placed === 0 && contains(l.dispatchOpen, x, y)) return 'dispatchOpen';
    for (const key of ['sound', 'checkout']) if (contains(l[key], x, y)) return key;
    return null;
  }
  enabled(key) {
    if (key === 'dispatchStart')
      return !!this.dispatch && canUseVehicle(this.career.snapshot, this.dispatch.vehicle);
    if (key === 'checkout')
      return this.game.phase === 'ready' && this.game.placed > 0 && this.activePointer === null;
    return true;
  }
  touchStart(event) {
    if (this.paused) return;
    for (const p of event.changedTouches || []) {
      const x = p.clientX,
        y = p.clientY,
        key = this.controlAt(x, y);
      if (key) {
        if (this.enabled(key)) {
          this.sound.unlock();
          this.pressed.set(p.identifier, { key });
        }
        continue;
      }
      if (
        this.dispatch ||
        this.result ||
        this.activePointer !== null ||
        this.game.phase !== 'ready'
      )
        continue;
      const offer = this.layout.choices.findIndex((r) => contains(r, x, y));
      if (offer >= 0) {
        this.sound.unlock();
        this.select(this.game.offers[offer]);
        this.activePointer = p.identifier;
        this.gesture = { x, y, fromCard: true, moved: false, started: this.time };
      } else if (contains(this.layout.stage, x, y)) {
        this.sound.unlock();
        if (!this.selected) {
          this.notify('先选下面的一个箱子');
          continue;
        }
        this.activePointer = p.identifier;
        this.gesture = {
          x,
          y,
          fromCard: false,
          moved: false,
          started: this.time,
          blank:
            y > this.layout.stage.y + 65 &&
            emptyPlayfield(Matter, this.game, this.selected, this.renderer.worldPoint(x, y)),
        };
      }
    }
  }
  touchMove(event) {
    if (this.paused) return;
    for (const p of event.changedTouches || []) this.updateDrag(p);
  }
  touchEnd(event) {
    if (this.paused) {
      this.cancelDrag();
      this.pressed.clear();
      return;
    }
    for (const p of event.changedTouches || []) {
      const press = this.pressed.get(p.identifier);
      this.pressed.delete(p.identifier);
      if (press && press.key === this.controlAt(p.clientX, p.clientY) && this.enabled(press.key)) {
        if (press.key === 'restart') this.restart();
        if (press.key === 'newRun' || press.key === 'dispatchOpen') this.openDispatch();
        if (press.key === 'dispatchClose') this.dispatch = null;
        if (press.key === 'dispatchStart') this.startDispatch();
        if (press.key.startsWith('vehicle'))
          this.dispatch.vehicle = VEHICLES[Number(press.key.slice(-1))].id;
        if (this.dispatch)
          this.dispatchBest = readVehicleRecord(this.platform.readBest, this.dispatch);
        if (press.key === 'sound') this.sound.toggle();
        if (press.key === 'checkout') this.checkout();
        if (press.key === 'share') this.share();
      }
      if (p.identifier !== this.activePointer) continue;
      this.updateDrag(p);
      const drop =
        this.selected && contains(this.layout.stage, p.clientX, p.clientY) && this.gesture.moved;
      const turn =
        contains(this.layout.stage, p.clientX, p.clientY) && isRotationTap(this.gesture, this.time);
      this.activePointer = null;
      this.gesture = null;
      if (turn) {
        this.rotate();
        this.renderer.effect({ type: 'turn', ...this.renderer.worldPoint(p.clientX, p.clientY) });
      }
      if (drop) {
        const s = this.selected;
        if (this.game.drop(s.shape.id, s.x, s.y, s.angle)) this.selected = null;
        else {
          this.selected.dragging = false;
          this.notify('这里太挤了，往上挪一点', true);
        }
      } else if (this.selected) this.selected.dragging = false;
    }
  }
  touchCancel(event) {
    const points = event.changedTouches || [];
    if (!points.length) {
      this.cancelDrag();
      this.pressed.clear();
      return;
    }
    for (const p of points) {
      this.pressed.delete(p.identifier);
      if (p.identifier === this.activePointer) this.cancelDrag();
    }
  }
  checkout() {
    if (this.game.checkout()) {
      this.onboarding.interact();
      this.selected = null;
      this.cancelDrag();
      this.notify('清点好了，就收工');
    }
  }
  openDispatch() {
    if (this.departure.active || (this.game.placed > 0 && !this.result)) return;
    this.cancelDrag();
    this.pressed.clear();
    this.dispatch = setupOptions(this.game);
    if (this.result?.progress?.newVehicle)
      this.dispatch.vehicle = this.result.progress.newVehicle.id;
    this.dispatchBest = readVehicleRecord(this.platform.readBest, this.dispatch);
  }
  startDispatch() {
    if (!this.dispatch || !canUseVehicle(this.career.snapshot, this.dispatch.vehicle)) return;
    const options = { ...this.dispatch };
    this.career.prefer(options);
    this.restart(freshSeed(this.game.seed), options);
  }
  finish() {
    if (this.result || this.game.phase !== 'finished') return;
    const score = this.game.score,
      newBest = score > this.best;
    this.best = Math.max(this.best, score);
    this.platform.saveBest(this.best, recordKey(setupOptions(this.game)));
    this.result = {
      progress: this.career.credit(this.runId, score),
      progressAge: 0,
      routeLabel: `${this.game.scene.name} · ${this.game.vehicle.name}`,
      score,
      newBest,
      previousBest: this.recordTarget,
      reason: this.game.finishReason,
      delivered: this.game.cargo.length,
      placed: this.game.placed,
      lost: this.game.lost,
      lossValue: this.game.parcels.filter((p) => p.lost).reduce((sum, p) => sum + p.shape.value, 0),
    };
    this.toast = null;
    this.pressed.clear();
    if (
      this.departure.start(this.result.reason, this.result.delivered, this.renderer.reducedMotion)
    )
      this.sound.play('departure');
    else this.sound.play('finished');
    this.selected = null;
    this.cancelDrag();
    this.shareImage = null;
    const snapshot = this.result,
      card = this.view.shareCard(this);
    try {
      card.toTempFilePath({
        destWidth: 500,
        destHeight: 400,
        fileType: 'png',
        success: (r) => {
          if (this.result === snapshot) this.shareImage = r.tempFilePath;
        },
        fail: () => {},
      });
    } catch {
      /* Sharing still works with a title and the native default screenshot. */
    }
  }
  share() {
    if (!this.result || this.departure.active) return;
    // This API has no reliable delivery-success callback. No fake success toast/reward.
    try {
      this.wx.shareAppMessage(sharePayload(this.result, this.shareImage));
    } catch {
      this.notify('暂时无法转发，请稍后再试', true);
    }
  }
  restart(seed = this.game.seed, options = setupOptions(this.game)) {
    options = availableSetup(this.career.snapshot, options);
    this.career.flush();
    this.cancelDrag();
    this.pressed.clear();
    this.sound.unlock();
    this.game.destroy();
    const sameRecord = recordKey(options) === recordKey(setupOptions(this.game));
    this.game = createGame(Matter, seed, options);
    this.runId = newRunId();
    if (!sameRecord) this.best = readVehicleRecord(this.platform.readBest, options);
    this.dispatch = null;
    this.recordTarget = this.best;
    this.recordCelebrated = false;
    this.selected = null;
    this.result = null;
    this.departure.reset();
    this.incomePulse = null;
    this.shareImage = null;
    this.toast = null;
    this.onboarding.restart();
    this.accumulator = 0;
    this.lastTime = 0;
    this.renderer.reset();
    this.offerArrival = this.time;
  }
  step(dt) {
    if (this.dispatch) return;
    this.time += dt;
    this.onboarding.advance(dt);
    if (this.departure.advance(dt)) this.sound.play('finished');
    if (this.result && !this.departure.active) this.result.progressAge += dt;
    this.accumulator += dt * 1000;
    const step = 1000 / 60;
    while (this.accumulator >= step) {
      this.game.step(step);
      this.accumulator -= step;
    }
    for (const e of this.game.drainEvents()) {
      const guided = this.onboarding.settle(e, this.game);
      if (!guided) this.renderer.effect(e);
      if (e.type === 'drop') this.sound.play('drop');
      if (e.type === 'wobble') this.sound.play('wobble', e.strength, e.heavy);
      if (e.type === 'impact') {
        this.sound.play('impact', e.speed, e.heavy);
        if (e.speed > 4) this.platform.vibrate(e.heavy);
      }
      if (e.type === 'stable') {
        if (guided) this.toast = null;
        this.offerArrival = this.time;
        if (e.earned > 0) {
          this.incomePulse = { started: this.time };
          this.sound.play(e.closeCall ? 'rescue' : 'stable');
          this.sound.play('cash');
          if (e.closeCall) this.platform.vibrate(false);
        }
        if (!this.recordCelebrated && recordProgress(this.game.score, this.recordTarget).exceeded) {
          this.recordCelebrated = true;
          if (!guided) this.notify('超纪录了！收工就能保住');
          this.sound.play('record');
        }
      }
      if (e.type === 'lost') {
        this.sound.play('lost');
        this.notify(`掉了一件，损失 ¥${e.parcel.shape.value}`, true);
        this.selected = null;
        this.cancelDrag();
      }
      if (e.type === 'finished') this.finish();
    }
  }
  frame(now) {
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.065) : 0;
    this.lastTime = now;
    if (!this.paused) this.step(dt);
    if (!this.hidden) {
      const hint = this.onboardingHint;
      this.renderer.render(this.paused ? 0 : dt, this.time, this.departure.progress, hint);
      this.view.render(this, this.time, hint);
    }
  }
}

export async function startNativeGame(wx, schedule = requestAnimationFrame) {
  const platform = createPlatform(wx),
    info = platform.windowInfo(),
    ctx = platform.screen.getContext('2d');
  platform.screen.width = info.windowWidth;
  platform.screen.height = info.windowHeight;
  ctx.fillStyle = '#259fea';
  ctx.fillRect(0, 0, info.windowWidth, info.windowHeight);
  text(
    ctx,
    '正在把推车搬过来…',
    info.windowWidth / 2,
    info.windowHeight / 2,
    18,
    '#fff4cf',
    'center',
  );
  let app,
    hidden = false;
  wx.onHide(() => {
    hidden = true;
    app?.suspend();
  });
  wx.onShow((options) => {
    hidden = false;
    app?.resume(options);
  });
  try {
    const art = await loadNativeArt(platform);
    app = new NativeGame(platform, art);
    if (hidden) app.suspend();
    const loop = (now) => {
      app.frame(now);
      schedule(loop);
    };
    schedule(loop);
    return app;
  } catch (error) {
    console.error(`[${GAME_NAME}]`, error);
    ctx.fillStyle = '#259fea';
    ctx.fillRect(0, 0, info.windowWidth, info.windowHeight);
    text(
      ctx,
      '装货站还没准备好，请重新进入',
      info.windowWidth / 2,
      info.windowHeight / 2,
      14,
      '#fff4cf',
      'center',
    );
    throw error;
  }
}
