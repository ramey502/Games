import { rotationHelp, ROTATION_HELP_KEY, emptyPlayfield, isRotationTap } from './interaction.mjs';
import { createOnboarding, onboardingMessage } from './onboarding.mjs';
import { describeFreight } from './freight-presentation.mjs';
import { createGame, SHAPES } from './physics.mjs';
import { recordProgress, freshSeed } from './challenge.mjs';
import { createRenderer, drawChoice, drawVehicle, vehiclePreview } from './art.mjs';
import { createSound } from './sound.mjs';
import { loadArt } from './assets.mjs';
import { resultShareData, shareResult } from './share.mjs';
import { createDeparture } from './feedback.mjs';
import { VEHICLES, setupOptions, recordKey, readVehicleRecord } from './routes.mjs';
import {
  CAREER_KEY,
  createCareer,
  newRunId,
  careerGoal,
  availableSetup,
  canUseVehicle,
} from './career.mjs';

const $ = (id) => document.getElementById(id);
if (!window.Matter) {
  $('load-error').hidden = false;
  throw new Error('Matter.js did not load');
}
try {
  await loadArt();
} catch (error) {
  $('load-error').hidden = false;
  throw error;
}
// Legacy order links also open the restored free-stacking game.
const pageURL = new URL(location.href);
if (pageURL.searchParams.has('order')) {
  pageURL.searchParams.delete('order');
  history.replaceState(null, '', pageURL);
}
const career = createCareer({
  read: () => {
    const raw = localStorage.getItem(CAREER_KEY);
    try {
      return JSON.parse(raw || 'null');
    } catch {
      return null;
    }
  },
  write: (value) => localStorage.setItem(CAREER_KEY, JSON.stringify(value)),
});
let runId = newRunId(),
  resultProgress = null,
  progressAge = 0;
let game = createGame(window.Matter, undefined, career.snapshot.preferred),
  selected = null,
  activePointer = null,
  choiceVersion = -1;
let shownPhase = '',
  toastTimer,
  best = 0,
  recordTarget = 0,
  recordCelebrated = false,
  gestureStart = null,
  resultShare = null,
  sharing = false;
let dispatch = null;
let lastTime = 0,
  accumulator = 0,
  suspended = false;
const STEP = 1000 / 60;
const help = rotationHelp({
  read: () => localStorage.getItem(ROTATION_HELP_KEY),
  write: (value) => localStorage.setItem(ROTATION_HELP_KEY, value),
});
const onboarding = createOnboarding({
  read: (key) => localStorage.getItem(key),
  write: (key, value) => localStorage.setItem(key, value),
  total: career.snapshot.total,
});
let shownHint = null;
function syncOnboarding() {
  const hint =
    !dispatch && game.phase === 'ready'
      ? onboarding.hint({ selected, activePointer, rotationNeeded: help.needed })
      : null;
  if (shownHint !== hint?.kind) {
    shownHint = hint?.kind;
    $('onboarding-status').textContent = onboardingMessage(hint);
    $('app').classList.toggle('onboarding-intro', hint?.kind === 'intro');
    $('checkout').classList.toggle('onboarding-cue', hint?.kind === 'decision');
  }
  return hint;
}
const sound = createSound();
const departure = createDeparture();
const pressedButtons = new Map();
function releaseButton(event) {
  pressedButtons.get(event.pointerId)?.classList.remove('is-pressed');
  pressedButtons.delete(event.pointerId);
}
function releaseButtons() {
  for (const button of pressedButtons.values()) button.classList.remove('is-pressed');
  pressedButtons.clear();
}
// Explicit pressed feedback survives captured touch gestures.
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest(
    '.actions button, #restart, #new-run, #share-result, .icon-button',
  );
  if (event.pointerType !== 'touch' || !button || button.disabled) return;
  button.classList.add('is-pressed');
  pressedButtons.set(event.pointerId, button);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, releaseButton);
}
const renderer = createRenderer(
  $('world'),
  () => game,
  () => selected,
  { Matter: window.Matter },
);
function readBest() {
  best = readVehicleRecord((key) => localStorage.getItem(key), setupOptions(game));
  recordTarget = best;
}
readBest();

function toast(message, warn = false) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.toggle('warn', warn);
  $('toast').classList.add('visible');
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 1800);
}

function select(shape) {
  if (game.phase !== 'ready') return;
  if (selected?.shape.id !== shape.id) {
    selected = {
      shape,
      x: 180,
      y: game.top - Math.max(shape.height, shape.width) / 2 - 70,
      angle: 0,
      visualAngle: 0,
      dragging: false,
      age: 0,
      rotationHint: help.needed,
    };
    sound.play('select');
  }
  document.querySelectorAll('.choice').forEach((button) => {
    const yes = button.dataset.shape === shape.id;
    button.classList.toggle('selected', yes);
    button.setAttribute('aria-pressed', String(yes));
  });
  onboarding.interact();
  updateUI();
}

function layoutChoices() {
  document.querySelectorAll('.choice').forEach((button) => {
    const canvas = button.querySelector('canvas');
    const shape = SHAPES.find((s) => s.id === button.dataset.shape);
    const bounds = drawChoice(canvas, shape);
    button.style.setProperty('--parcel-left', `${bounds.left}px`);
    button.style.setProperty('--parcel-top', `${canvas.offsetTop + bounds.top}px`);
  });
}

function renderChoices() {
  if (choiceVersion === game.placed) return;
  choiceVersion = game.placed;
  $('choices').replaceChildren();
  for (const shape of game.offers) {
    const freight = describeFreight(shape);
    const button = document.createElement('button');
    button.className = shape.rare ? 'choice rare' : 'choice';
    button.dataset.shape = shape.id;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', freight.accessibleName);
    button.innerHTML = `<canvas aria-hidden="true"></canvas><span class="choice-info" aria-hidden="true"><span class="value"><small>¥</small>${freight.value}</span><span class="freight-trait"></span></span>`;
    button.querySelector('.freight-trait').textContent = freight.label;
    button.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch' || activePointer !== null || game.phase !== 'ready') return;
      event.preventDefault();
      sound.unlock();
      select(shape);
      activePointer = event.pointerId;
      gestureStart = {
        x: event.clientX,
        y: event.clientY,
        fromCard: true,
        moved: false,
        started: performance.now() / 1000,
      };
      button.setPointerCapture(event.pointerId);
    });
    // Activation also supports assistive technology; dragging is touch-only.
    button.addEventListener('click', () => {
      if (activePointer === null && game.phase === 'ready') {
        sound.unlock();
        select(shape);
      }
    });
    $('choices').append(button);
  }
  layoutChoices();
}

function updateUI() {
  $('dispatch-open').hidden = game.placed > 0;
  const goal = careerGoal(career.snapshot);
  $('career-goal').hidden = game.placed > 0 || !!selected;
  $('career-caption').textContent = goal.vehicle
    ? `${goal.vehicle.name} · 还差 ¥${goal.remaining}`
    : `车库 ${VEHICLES.length} / ${VEHICLES.length} · 换辆车试试`;
  $('career-meter').value = goal.ratio;
  if (
    $('score').textContent !== String(game.score) &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    document
      .querySelector('.earnings')
      .animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.08) rotate(-2deg)' },
          { transform: 'scale(1)' },
        ],
        { duration: 300 },
      );
  }
  $('score').textContent = String(game.score);
  $('loaded').textContent = String(game.cargo.filter((p) => p.secured).length);
  $('lost-count').textContent = String(Math.min(3, game.lost));
  $('lives').setAttribute('aria-label', `还可掉落${Math.max(0, 3 - game.lost)}件`);
  [...$('lives').children].forEach((el, i) => el.classList.toggle('used', i < game.lost));
  const ready = game.phase === 'ready';
  const turn = Math.max(1, game.placed + (ready ? 1 : 0));
  $('turn').textContent = `第 ${turn} 件`;
  $('turn').setAttribute('aria-label', `第${turn}次选择`);
  const record = recordProgress(game.score, recordTarget);
  $('record').textContent = record.title;
  $('record-progress').textContent = record.detail;
  $('record-progress').classList.toggle('exceeded', record.exceeded);
  document.querySelectorAll('.choice').forEach((b) => (b.disabled = !ready));
  $('checkout').disabled = !ready || game.placed === 0 || activePointer !== null;
  $('checkout').innerHTML =
    `<span>${ready ? '收工' : game.phase === 'finished' ? '已收工' : game.phase === 'closing' ? '清点中' : '稳一稳…'}</span><strong>¥${game.score}</strong>`;
  $('checkout').dataset.waiting = String(!ready);
  syncOnboarding();
}

function updateDrag(event) {
  if (event.pointerId !== activePointer || !selected || !gestureStart) return;
  if (Math.hypot(event.clientX - gestureStart.x, event.clientY - gestureStart.y) > 7)
    gestureStart.moved = true;
  const rect = $('stage').getBoundingClientRect();
  const inside =
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom &&
    event.clientX >= rect.left &&
    event.clientX <= rect.right;
  if (!inside || !gestureStart.moved) return;
  gestureStart.point = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
  };
  const point = renderer.worldPoint(event.clientX, event.clientY);
  const visibleTop = renderer.worldPoint(event.clientX, rect.top + 49).y;
  const height =
    Math.abs(Math.cos(selected.angle)) * selected.shape.height +
    Math.abs(Math.sin(selected.angle)) * selected.shape.width;
  const width =
    Math.abs(Math.cos(selected.angle)) * selected.shape.width +
    Math.abs(Math.sin(selected.angle)) * selected.shape.height;
  const pos = game.placement(
    selected.shape,
    renderer.clampDragX(point.x, width),
    Math.max(visibleTop + height / 2, point.y - point.fingerOffset),
    selected.angle,
  );
  selected.x = pos.x;
  selected.y = pos.y;
  selected.dragging = true;
}

$('stage').addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || activePointer !== null || game.phase !== 'ready') return;
  event.preventDefault();
  sound.unlock();
  if (!selected) {
    toast('先选下面的一个箱子');
    return;
  }
  activePointer = event.pointerId;
  gestureStart = {
    x: event.clientX,
    y: event.clientY,
    fromCard: false,
    moved: false,
    started: performance.now() / 1000,
    blank:
      event.clientY > $('stage').getBoundingClientRect().top + 65 &&
      emptyPlayfield(
        window.Matter,
        game,
        selected,
        renderer.worldPoint(event.clientX, event.clientY),
      ),
  };
  $('stage').setPointerCapture(event.pointerId);
  updateUI();
});
document.addEventListener(
  'pointermove',
  (event) => {
    if (event.pointerId === activePointer) {
      event.preventDefault();
      updateDrag(event);
    }
  },
  { passive: false },
);
document.addEventListener('pointerup', (event) => {
  if (event.pointerId !== activePointer) return;
  const rect = $('stage').getBoundingClientRect();
  const inside =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom;
  updateDrag(event);
  const shouldDrop = selected && inside && gestureStart.moved;
  const turn = inside && isRotationTap(gestureStart, performance.now() / 1000);
  activePointer = null;
  gestureStart = null;
  if (turn) {
    rotate();
    renderer.effect({ type: 'turn', ...renderer.worldPoint(event.clientX, event.clientY) });
  }
  if (shouldDrop) {
    const { shape, x, y, angle } = selected;
    if (game.drop(shape.id, x, y, angle)) {
      selected = null;
      document.querySelectorAll('.choice').forEach((b) => b.classList.remove('selected'));
    } else {
      selected.dragging = false;
      toast('这里太挤了，往上挪一点', true);
    }
  } else if (selected) selected.dragging = false;
  updateUI();
});
function cancelDrag(event) {
  if (event && event.pointerId !== activePointer) return;
  activePointer = null;
  gestureStart = null;
  if (selected) selected.dragging = false;
  updateUI();
}
document.addEventListener('pointercancel', cancelDrag);
document.addEventListener('lostpointercapture', cancelDrag);
function rotate() {
  if (!selected || game.phase !== 'ready') return;
  sound.unlock();
  selected.angle += Math.PI / 2;
  const width =
    Math.abs(Math.cos(selected.angle)) * selected.shape.width +
    Math.abs(Math.sin(selected.angle)) * selected.shape.height;
  const pos = game.placement(
    selected.shape,
    renderer.clampDragX(selected.x, width),
    selected.y,
    selected.angle,
  );
  selected.x = pos.x;
  selected.y = pos.y;
  if (selected.dragging && gestureStart?.point) updateDrag(gestureStart.point);
  help.learn();
  selected.rotationHint = false;
  sound.play('rotate');
}
$('sound').addEventListener('click', () => {
  const on = sound.toggle();
  $('sound').setAttribute('aria-pressed', String(on));
  $('sound').setAttribute('aria-label', on ? '关闭声音' : '打开声音');
});
$('checkout').addEventListener('click', () => {
  if (game.checkout()) {
    onboarding.interact();
    selected = null;
    cancelDrag();
    toast('清点好了，就收工');
    updateUI();
  }
});

function showResult() {
  if (resultProgress || game.phase !== 'finished') return;
  resultProgress = career.credit(runId, game.score);
  progressAge = 0;
  const newBest = game.score > best;
  best = Math.max(best, game.score);
  try {
    localStorage.setItem(recordKey(setupOptions(game)), String(best));
  } catch {}
  $('result-title').textContent = game.finishReason === 'loss' ? '这车先到这里' : '今天就到这儿';
  $('result-subtitle').textContent =
    game.finishReason === 'loss'
      ? `掉了 ${game.lost} 件，留下的货照样结算。`
      : '知道什么时候收工，也是本事。';
  $('result-stamp').textContent = newBest
    ? '个人新纪录'
    : game.finishReason === 'loss'
      ? '下车慢一点'
      : '稳稳到手';
  $('result-score').textContent = String(game.score);
  $('result-cargo').textContent = `${game.cargo.length} 件 / 已尝试 ${game.placed} 件`;
  $('result-loss').textContent =
    `${game.lost} 件 · ¥${game.parcels.filter((p) => p.lost).reduce((sum, p) => sum + p.shape.value, 0)}`;
  const goal = careerGoal(resultProgress.after);
  $('result-message').textContent = resultProgress.newVehicle
    ? `新车到手 · ${resultProgress.newVehicle.name}`
    : goal.vehicle
      ? `还差 ¥${goal.remaining} 解锁${goal.vehicle.name}`
      : `车库 ${VEHICLES.length} / ${VEHICLES.length} · 全部已解锁`;
  $('new-run').textContent = resultProgress.newVehicle ? '试试新车' : '换车接活';
  updateReceiptProgress(0);
  resultShare = resultShareData({ score: game.score, delivered: game.cargo.length });
  resetShareFeedback();
  clearTimeout(toastTimer);
  $('toast').classList.remove('visible');
  if (departure.start(game.finishReason, game.cargo.length, renderer.reducedMotion))
    sound.play('departure');
  else revealResult();
}
function updateReceiptProgress(dt) {
  if (!resultProgress) return;
  progressAge += dt;
  const t = 1 - Math.pow(1 - Math.min(1, progressAge / 0.7), 3);
  $('result-record').textContent =
    `¥${Math.round(resultProgress.before.total + resultProgress.added * t)}`;
  const milestone = resultProgress.newVehicle || careerGoal(resultProgress.after).vehicle;
  const before = milestone ? Math.min(1, resultProgress.before.total / milestone.unlockAt) : 1;
  const after = milestone ? Math.min(1, resultProgress.after.total / milestone.unlockAt) : 1;
  $('result-meter').value = before + (after - before) * t;
  $('result-save').hidden = career.saved;
}
function revealResult() {
  $('result').hidden = false;
  $('restart').focus({ preventScroll: true });
  sound.play('finished');
}
function restart(seed = game.seed, options = setupOptions(game)) {
  career.flush();
  options = availableSetup(career.snapshot, options);
  runId = newRunId();
  resultProgress = null;
  progressAge = 0;
  releaseButtons();
  sound.unlock();
  game.destroy();
  game = createGame(window.Matter, seed, options);
  dispatch = null;
  $('dispatch').hidden = true;
  recordCelebrated = false;
  selected = null;
  activePointer = null;
  gestureStart = null;
  choiceVersion = -1;
  shownPhase = '';
  accumulator = 0;
  renderer.reset();
  departure.reset();
  $('result').hidden = true;
  resultShare = null;
  resetShareFeedback();
  $('toast').classList.remove('visible');
  $('settled-status').textContent = '';
  clearTimeout(toastTimer);
  onboarding.restart();
  readBest();
  renderChoices();
  updateUI();
}
$('restart').addEventListener('click', () => restart());
$('new-run').addEventListener('click', openDispatch);
$('dispatch-open').addEventListener('pointerdown', (event) => event.stopPropagation());
$('dispatch-open').addEventListener('click', openDispatch);
function openDispatch() {
  if (departure.active || (game.placed > 0 && game.phase !== 'finished')) return;
  cancelDrag();
  releaseButtons();
  dispatch = setupOptions(game);
  if (resultProgress?.newVehicle) dispatch.vehicle = resultProgress.newVehicle.id;
  $('dispatch').hidden = false;
  updateDispatch();
  $('dispatch-close').focus({ preventScroll: true });
}
function updateDispatch() {
  document.querySelectorAll('[data-vehicle]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.vehicle === dispatch.vehicle));
    const vehicle = VEHICLES.find((v) => v.id === b.dataset.vehicle);
    const unlocked = canUseVehicle(career.snapshot, vehicle.id);
    b.classList.toggle('locked', !unlocked);
    b.querySelector('small').textContent = vehicle.subtitle;
    b.querySelector('.vehicle-status').textContent = unlocked
      ? '已拥有'
      : `累计 ¥${vehicle.unlockAt} 解锁`;
    const c = b.querySelector('canvas'),
      r = c.getBoundingClientRect(),
      dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = r.width * dpr;
    c.height = r.height * dpr;
    const ctx = c.getContext('2d'),
      preview = vehiclePreview(vehicle),
      scale = Math.min((r.width - 18) / preview.width, (r.height * 0.92) / preview.height);
    ctx.scale(dpr, dpr);
    ctx.translate(r.width / 2, r.height * 0.66);
    ctx.scale(scale, scale);
    ctx.translate(-preview.center, -414);
    drawVehicle(
      ctx,
      VEHICLES.find((v) => v.id === b.dataset.vehicle),
    );
  });
  const goal = careerGoal(career.snapshot);
  $('dispatch-progress').textContent = goal.vehicle
    ? `还差 ¥${goal.remaining} · 解锁${goal.vehicle.name}`
    : `累计 ¥${career.snapshot.total} · 车库 ${VEHICLES.length} / ${VEHICLES.length}`;
  $('dispatch-meter').value = goal.ratio;
  $('dispatch-start').disabled = !canUseVehicle(career.snapshot, dispatch.vehicle);
  $('dispatch-start').textContent = $('dispatch-start').disabled ? '尚未解锁' : '接活开工';
  const record = readVehicleRecord((key) => localStorage.getItem(key), dispatch);
  $('dispatch-record').textContent =
    `累计 ¥${career.snapshot.total} · ${record ? `本车纪录 ¥${record}` : '本车纪录待创造'}`;
}
document.querySelectorAll('.vehicle-card').forEach((b) =>
  b.addEventListener('click', () => {
    if (!dispatch) return;
    if (b.dataset.vehicle) dispatch.vehicle = b.dataset.vehicle;
    updateDispatch();
  }),
);
$('dispatch-close').addEventListener('click', () => {
  dispatch = null;
  $('dispatch').hidden = true;
  lastTime = 0;
  accumulator = 0;
  (game.phase === 'finished' ? $('new-run') : $('dispatch-open')).focus({ preventScroll: true });
});
$('dispatch-start').addEventListener('click', () => {
  if (dispatch && canUseVehicle(career.snapshot, dispatch.vehicle)) {
    career.prefer(dispatch);
    restart(freshSeed(game.seed), { ...dispatch });
  }
});

function resetShareFeedback() {
  $('share-status').hidden = true;
  $('share-status').textContent = '';
  $('share-copy').hidden = true;
  $('share-copy').value = '';
}
$('share-result').addEventListener('click', async () => {
  if (sharing || !resultShare || $('result').hidden) return;
  const currentResult = resultShare;
  sharing = true;
  $('share-result').disabled = true;
  resetShareFeedback();
  try {
    const outcome = await shareResult(currentResult, $('share-copy'));
    if (currentResult !== resultShare || $('result').hidden) return;
    if (outcome === 'copied' || outcome === 'manual') {
      $('share-status').textContent =
        outcome === 'copied' ? '战绩已复制，可以发给好友。' : '长按下方文案，复制给好友。';
      $('share-status').hidden = false;
      if (outcome === 'copied') $('share-result').focus({ preventScroll: true });
      else $('share-copy').scrollIntoView({ block: 'nearest' });
    }
  } finally {
    sharing = false;
    $('share-result').disabled = false;
  }
});

function handleEvents() {
  const events = game.drainEvents();
  for (const event of events) {
    const guided = onboarding.settle(event, game);
    if (!guided) renderer.effect(event);
    if (event.type === 'wobble') sound.play('wobble', event.strength, event.heavy);
    if (event.type === 'impact') {
      sound.play('impact', event.speed, event.heavy);
      if (event.speed > 4) navigator.vibrate?.(event.heavy ? 13 : 7);
    }
    if (event.type === 'drop') {
      sound.play('drop');
      $('settled-status').textContent = '';
    }
    if (event.type === 'stable') {
      if (guided) $('toast').classList.remove('visible');
      if (event.earned > 0) {
        sound.play(event.closeCall ? 'rescue' : 'stable');
        sound.play('cash');
        if (event.closeCall) navigator.vibrate?.(7);
      }
      if (!recordCelebrated && recordProgress(game.score, recordTarget).exceeded) {
        recordCelebrated = true;
        if (!guided) toast('超纪录了！收工就能保住');
        sound.play('record');
      }
      $('settled-status').textContent =
        event.earned > 0 ? `稳住了，运费增加 ${event.earned} 元` : '';
      renderChoices();
    }
    if (event.type === 'lost') {
      sound.play('lost');
      toast(`掉了一件，损失 ¥${event.parcel.shape.value}`, true);
      selected = null;
      activePointer = null;
      gestureStart = null;
    }
    if (event.type === 'finished') showResult();
  }
  if (events.length) updateUI();
}

function animate(now) {
  const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.065) : 0;
  lastTime = now;
  if (!suspended && !dispatch) {
    onboarding.advance(dt);
    if (departure.advance(dt)) revealResult();
    if (resultProgress && !$('result').hidden) updateReceiptProgress(dt);
    accumulator += dt * 1000;
    while (accumulator >= STEP) {
      game.step(STEP);
      accumulator -= STEP;
    }
    handleEvents();
    if (shownPhase !== game.phase) {
      shownPhase = game.phase;
      updateUI();
    }
    renderer.render(dt, now / 1000, departure.progress, syncOnboarding());
  }
  requestAnimationFrame(animate);
}
function suspendIfNeeded() {
  releaseButtons();
  suspended =
    document.hidden || matchMedia('(orientation:landscape) and (max-height:600px)').matches;
  cancelDrag();
  accumulator = 0;
  lastTime = 0;
  if (suspended) sound.pause();
  else {
    sound.resume();
    career.flush();
  }
}
document.addEventListener('visibilitychange', suspendIfNeeded);
window.addEventListener('blur', () => {
  suspended = true;
  sound.pause();
  releaseButtons();
  cancelDrag();
  accumulator = 0;
  lastTime = 0;
});
window.addEventListener('focus', suspendIfNeeded);
window.addEventListener('resize', () => {
  suspendIfNeeded();
  layoutChoices();
  if (dispatch) updateDispatch();
});
renderChoices();
updateUI();
suspendIfNeeded();
$('app').classList.remove('loading');
$('app').setAttribute('aria-busy', 'false');
requestAnimationFrame(animate);
