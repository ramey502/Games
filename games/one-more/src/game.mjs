import { createGame, LIMIT, SHAPES } from './physics.mjs';
import { ORDERS } from './orders.mjs';
import { createRenderer, drawChoice } from './art.mjs';
import { createSound } from './sound.mjs';

const $ = (id) => document.getElementById(id);
if (!window.Matter) {
  $('load-error').hidden = false;
  throw new Error('Matter.js did not load');
}
let orderIndex = Math.max(
  0,
  ORDERS.findIndex((order) => order.id === new URLSearchParams(location.search).get('order')),
);
let game = createGame(window.Matter, 1, ORDERS[orderIndex]),
  selected = null,
  activePointer = null,
  choiceVersion = -1;
let shownPhase = '',
  toastTimer,
  best = 0,
  lastScore = 0,
  gestureStart = null;
let lastBonus = 0,
  lastFilled = 0;
let lastTime = 0,
  accumulator = 0,
  suspended = false;
const STEP = 1000 / 60;
const sound = createSound();
const renderer = createRenderer(
  $('world'),
  () => game,
  () => selected,
);
function readBest() {
  try {
    best = Math.max(0, Number(localStorage.getItem(`one-more-v2-best-${game.order.id}`)) || 0);
  } catch {
    best = 0;
  }
  $('record').textContent = `本单最高 ¥${best}`;
}
readBest();
$('order-select').innerHTML = ORDERS.map(
  (order, index) =>
    `<option value="${index}">${String(index + 1).padStart(2, '0')} · ${order.name}</option>`,
).join('');
$('order-select').value = String(orderIndex);
$('order-subtitle').textContent = game.order.subtitle;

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
    };
    sound.play('select');
  }
  document.querySelectorAll('.choice').forEach((button) => {
    const yes = button.dataset.shape === shape.id;
    button.classList.toggle('selected', yes);
    button.setAttribute('aria-pressed', String(yes));
  });
  $('tutorial').classList.add('hidden');
  updateUI();
}

function renderChoices() {
  if (choiceVersion === game.placed) return;
  choiceVersion = game.placed;
  $('choices').replaceChildren();
  for (const shape of game.offers) {
    const button = document.createElement('button');
    button.className = 'choice';
    button.dataset.shape = shape.id;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `${shape.name}，运费${shape.value}元，${shape.tag}`);
    button.innerHTML = `${game.held[shape.id] ? `<span class="held-badge">留了 ${game.held[shape.id]} 单</span>` : ''}<canvas aria-hidden="true"></canvas><span class="label"><span class="name">${shape.name}</span><span class="tag">${shape.tag}</span></span><span class="value"><small>¥</small>${shape.value}</span>`;
    button.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch' || activePointer !== null || game.phase !== 'ready') return;
      event.preventDefault();
      sound.unlock();
      select(shape);
      activePointer = event.pointerId;
      gestureStart = { x: event.clientX, y: event.clientY, fromCard: true, moved: false };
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
    drawChoice(button.querySelector('canvas'), shape);
  }
  $('next-pair').textContent = game.placed >= LIMIT - 1 ? '这车的最后一件' : game.nextShape.name;
}

function updateUI() {
  $('score').textContent = String(game.score);
  const targets = game.targetStates;
  $('order-progress').innerHTML = targets
    .map(
      (target, i) =>
        `<span class="${target.filled ? 'filled' : ''}">${target.filled ? '✓' : i + 1} ${target.name}</span>`,
    )
    .join('');
  $('order-bonus').textContent = game.bonus
    ? `已拿到 +¥${game.bonus}`
    : `填齐 +¥${game.order.bonus}`;
  $('order-bonus').classList.toggle('earned', !!game.bonus);
  $('order-select').disabled = !['ready', 'finished'].includes(game.phase);

  $('loaded').textContent = String(game.cargo.filter((p) => p.secured).length);
  $('lost-count').textContent = String(Math.min(3, game.lost));
  $('lives').setAttribute('aria-label', `还可失误${Math.max(0, 3 - game.lost)}次`);
  [...$('lives').children].forEach((el, i) => el.classList.toggle('used', i < game.lost));
  $('turn').textContent = `${String(Math.min(game.placed + 1, LIMIT)).padStart(2, '0')} / ${LIMIT}`;
  const ready = game.phase === 'ready';
  document.querySelectorAll('.choice').forEach((b) => (b.disabled = !ready));
  $('rotate').disabled = !ready || !selected;
  $('checkout').disabled = !ready || game.placed === 0 || activePointer !== null;
  $('checkout').innerHTML =
    `<span>${ready ? '收工' : game.phase === 'closing' ? '清点中' : '等箱子稳住'}</span><strong>¥${game.score} <i>↗</i></strong>`;
  $('choice-title').textContent = ready
    ? selected
      ? '摆好位置，松手放下'
      : '这次，装哪件？'
    : game.phase === 'closing'
      ? '清点这一车的收获'
      : '别急，让它稳一稳…';
  $('risk-hint').textContent = game.lost === 2 ? '再失误一次就收摊' : '未选的留到下一单';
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
  if (!inside) return;
  const point = renderer.worldPoint(event.clientX, event.clientY);
  const visibleTop = renderer.worldPoint(
    event.clientX,
    $('order-panel').getBoundingClientRect().bottom + 18,
  ).y;
  const height =
    Math.abs(Math.cos(selected.angle)) * selected.shape.height +
    Math.abs(Math.sin(selected.angle)) * selected.shape.width;
  const pos = game.placement(
    selected.shape,
    point.x,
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
  gestureStart = { x: event.clientX, y: event.clientY, fromCard: false, moved: false };
  $('stage').setPointerCapture(event.pointerId);
  updateDrag(event);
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
  const shouldDrop = selected && inside && (!gestureStart.fromCard || gestureStart.moved);
  activePointer = null;
  gestureStart = null;
  if (shouldDrop) {
    const { shape, x, y, angle } = selected;
    if (game.drop(shape.id, x, y, angle)) {
      selected = null;
      document.querySelectorAll('.choice').forEach((b) => b.classList.remove('selected'));
    } else {
      selected.dragging = false;
      toast(game.lastRejection || '这里太挤了，往上挪一点', true);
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
$('rotate').addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') {
    event.preventDefault();
    rotate();
  }
});
$('rotate').addEventListener('click', (event) => {
  if (event.detail === 0) rotate();
});
function rotate() {
  if (!selected || game.phase !== 'ready') return;
  sound.unlock();
  selected.angle += Math.PI / 2;
  const pos = game.placement(selected.shape, selected.x, selected.y, selected.angle);
  selected.x = pos.x;
  selected.y = pos.y;
  sound.play('rotate');
}
$('sound').addEventListener('click', () => {
  const on = sound.toggle();
  $('sound').setAttribute('aria-pressed', String(on));
  $('sound').setAttribute('aria-label', on ? '关闭声音' : '打开声音');
});
$('checkout').addEventListener('click', () => {
  if (game.checkout()) {
    selected = null;
    cancelDrag();
    toast('清点好了，就收工');
    updateUI();
  }
});

function showResult() {
  const newBest = game.score > best;
  best = Math.max(best, game.score);
  try {
    localStorage.setItem(`one-more-v2-best-${game.order.id}`, String(best));
  } catch {}
  $('record').textContent = `本单最高 ¥${best}`;
  const completed = game.targetStates.filter((target) => target.filled).length;
  $('result-title').textContent = game.bonus ? '拼好了，漂亮收工！' : '这车先到这里';
  $('result-subtitle').textContent = game.bonus
    ? '空位都用上了，还能摆得更赚吗？'
    : `还有 ${3 - completed} 处没填好，换个摆法再试试。`;
  $('result-stamp').textContent = game.bonus ? '整单验收通过' : `已填好 ${completed} / 3`;
  $('result-base').textContent = `¥${game.baseScore}`;
  $('result-bonus').textContent = game.bonus ? `+¥${game.bonus}` : `未完成 · ¥0`;
  $('result-score').textContent = String(game.score);
  $('result-cargo').textContent = `${game.cargo.length} 件 / 已尝试 ${game.placed} 件`;
  $('result-loss').textContent =
    `${game.lost} 件 · ¥${game.parcels.filter((p) => p.lost).reduce((sum, p) => sum + p.shape.value, 0)}`;
  $('result-record').textContent = `¥${best}`;
  $('result-message').textContent = newBest
    ? '新的本单纪录！试试另一种摆法。'
    : '同一订单，从相同的候选箱重新开始。';
  $('result').hidden = false;
  $('restart').focus({ preventScroll: true });
  sound.play('finished');
}
function restart(index = orderIndex) {
  sound.unlock();
  game.destroy();
  orderIndex = index;
  game = createGame(window.Matter, 1, ORDERS[orderIndex]);
  selected = null;
  activePointer = null;
  gestureStart = null;
  choiceVersion = -1;
  shownPhase = '';
  lastScore = 0;
  lastBonus = 0;
  lastFilled = 0;
  accumulator = 0;
  renderer.reset();
  $('result').hidden = true;
  $('toast').classList.remove('visible');
  clearTimeout(toastTimer);
  $('tutorial').classList.remove('hidden');
  $('order-select').value = String(orderIndex);
  $('order-subtitle').textContent = game.order.subtitle;
  const url = new URL(location.href);
  url.searchParams.set('order', game.order.id);
  history.replaceState(null, '', url);
  readBest();
  renderChoices();
  updateUI();
}
$('restart').addEventListener('click', () => restart());
$('retry-current').addEventListener('click', () => restart());
$('next-order').addEventListener('click', () => restart((orderIndex + 1) % ORDERS.length));
$('order-select').addEventListener('change', (event) => restart(Number(event.target.value)));
$('order-panel').addEventListener('pointerdown', (event) => event.stopPropagation());

function handleEvents() {
  const events = game.drainEvents();
  for (const event of events) {
    renderer.effect(event);
    if (event.type === 'impact') {
      sound.play('impact', event.speed, event.heavy);
      if (event.speed > 4) navigator.vibrate?.(event.heavy ? 13 : 7);
    }
    if (event.type === 'drop') sound.play('drop');
    if (event.type === 'stable') {
      sound.play('stable');
      const gain = game.score - lastScore;
      const filled = game.targetStates.filter((target) => target.filled).length;
      toast(
        game.bonus > lastBonus
          ? `三处都填好了！整单 +¥${game.bonus}`
          : filled > lastFilled
            ? `填好一处，${filled} / 3 · 继续拼`
            : gain > 0
              ? `稳住了，运费 +¥${gain}`
              : '稳住了，试试填旁边的空位',
      );
      lastBonus = game.bonus;
      lastFilled = filled;
      lastScore = game.score;
      renderChoices();
    }
    if (event.type === 'lost') {
      sound.play('lost');
      toast(
        event.reason === 'size'
          ? `箱子超出装车框，退件 −¥${event.parcel.shape.value}`
          : `掉了一件，损失 ¥${event.parcel.shape.value}`,
        true,
      );
      lastBonus = game.bonus;
      lastFilled = game.targetStates.filter((target) => target.filled).length;
      lastScore = game.score;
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
  if (!suspended) {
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
    const moving = game.cargo.reduce(
      (max, p) => Math.max(max, p.body.speed * 1.5 + p.body.angularSpeed * 60),
      0,
    );
    $('balance-fill').style.width = `${Math.max(8, 100 - moving * 16)}%`;
    $('balance-fill').style.background = moving > 1.7 ? '#c48950' : '#739377';
    $('balance').textContent =
      game.phase === 'settling'
        ? moving > 1.7
          ? '晃起来了…'
          : '快稳住了，再等一下'
        : game.phase === 'closing'
          ? '清点运费中…'
          : game.cargo.length
            ? game.bonus
              ? '整单已完成，可以收工，也能继续加货'
              : '填亮三个标记，拿到整单奖励'
            : game.order.subtitle;
    renderer.render(dt, now / 1000);
  }
  requestAnimationFrame(animate);
}
function suspendIfNeeded() {
  suspended =
    document.hidden || matchMedia('(orientation:landscape) and (max-height:600px)').matches;
  cancelDrag();
  accumulator = 0;
  lastTime = 0;
}
document.addEventListener('visibilitychange', suspendIfNeeded);
window.addEventListener('blur', () => {
  cancelDrag();
  accumulator = 0;
  lastTime = 0;
});
window.addEventListener('resize', () => {
  suspendIfNeeded();
  document.querySelectorAll('.choice').forEach((b) =>
    drawChoice(
      b.querySelector('canvas'),
      SHAPES.find((s) => s.id === b.dataset.shape),
    ),
  );
});
renderChoices();
updateUI();
suspendIfNeeded();
requestAnimationFrame(animate);
