import {
  centerCards,
  drawChallengeCarts,
  drawChallengeShareCard,
  receiptCopy,
  ORDER_RULES,
  cargoText,
  finishText,
  scoreText,
  shareCopy,
} from './challenge-presentation.mjs';
import { challengeQuery } from './hauling-challenges.mjs';
import { shareResult } from './share.mjs';

export function createChallengeCenter(records, skills, act, transportPreview = false) {
  const find = (id) => document.getElementById(id);
  const modal = find('challenge-center');
  const gameControls = [document.querySelector('.masthead'), find('stage'), find('workbench')];
  const body = find('challenge-body');
  const actions = find('challenge-actions');
  const status = find('challenge-share-status');
  const copyField = find('challenge-share-copy');
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  function button(parent, text, action, primary = false) {
    const element = node('button', text, primary ? 'skill-primary' : 'skill-secondary');
    element.dataset.challengeAction = typeof action === 'string' ? action : 'export';
    element.addEventListener('click', typeof action === 'string' ? () => act(action) : action);
    parent.append(element);
    return element;
  }
  function art(parent, twin) {
    const canvas = node('canvas', '', 'challenge-carts');
    canvas.width = 440;
    canvas.height = 144;
    canvas.setAttribute('aria-hidden', 'true');
    parent.append(canvas);
    drawChallengeCarts(canvas.getContext('2d'), { x: 0, y: 0, width: 440, height: 144 }, twin);
  }
  function rows(items) {
    for (const [label, value] of items) {
      const row = node('div', '', 'challenge-row');
      row.append(node('span', label), node('strong', value));
      body.append(row);
    }
  }
  function render(state, focus = true) {
    modal.hidden = !state;
    for (const section of gameControls) section.inert = Boolean(state);
    if (!state) return;
    const { page, invitation, order, result } = state;
    let title, subtitle;
    body.replaceChildren();
    actions.replaceChildren();
    status.hidden = true;
    copyField.hidden = true;
    copyField.value = '';
    if (page === 'home') {
      title = '搬运挑战';
      subtitle = '每天一单 · 好友同货';
      if (transportPreview) button(body, '运输挑战 · 体验', 'transport', true);
      for (const item of centerCards(records, invitation, skills)) {
        const card = node('section', '', `challenge-card challenge-${item.id}`);
        card.append(node('h3', item.title), node('p', item.subtitle));
        if (item.id !== 'training') art(card, item.id === 'friend');
        if (item.detail) card.append(node('p', item.detail, 'challenge-detail'));
        button(card, item.action, item.id, item.id === 'daily');
        body.append(card);
      }
      button(actions, '返回搬运站', 'close');
      button(actions, '运输订单', 'orders');
      button(actions, '历史成绩', 'history');
    } else if (page === 'invalid') {
      title = '挑战单无法打开';
      subtitle = state.message;
      button(actions, '返回搬运站', 'close', true);
    } else if (page === 'invite') {
      title = '敢不敢用同一车再装一遍？';
      subtitle = ORDER_RULES;
      art(body, true);
      body.append(
        node('strong', `发起者实收 ${scoreText(order.opponent.score)}`, 'challenge-amount'),
      );
      rows([
        ['发起者装载', cargoText(order.opponent)],
        ['收工方式', finishText(order.opponent)],
      ]);
      body.append(node('p', '使用相同车辆与货物序列，按最终实收比较。', 'challenge-explain'));
      button(actions, '接受挑战', 'accept', true);
      button(actions, '返回挑战中心', 'home');
    } else if (page === 'history') {
      title = '历史成绩';
      subtitle = '本机记录';
      const daily = records.dailyHistory();
      const friends = records.friendHistory();
      body.append(node('h3', '每日搬运单 · 最近 7 天'));
      rows(
        daily.length
          ? daily.map(({ date, best, latest, count }) => [
              date,
              `最佳 ${scoreText(best.score)} · 最近 ${scoreText(latest.score)} · ${count} 次`,
            ])
          : [['还没有每日成绩', '']],
      );
      body.append(node('h3', '好友同货 · 最近 7 局'));
      rows(
        friends.length
          ? friends.map(({ result: entry, opponent }) => [
              scoreText(entry.score),
              opponent
                ? `${cargoText(entry)} · 好友 ${scoreText(opponent.score)}`
                : cargoText(entry),
            ])
          : [['还没有好友成绩', '']],
      );
      button(actions, '返回挑战中心', 'home');
    } else if (page === 'result') {
      const receipt = receiptCopy(order, result);
      title = receipt.title;
      subtitle = receipt.subtitle;
      body.append(
        node(
          'strong',
          receipt.headline,
          result.newBest ? 'challenge-amount new-best' : 'challenge-amount',
        ),
      );
      rows(receipt.details);
      if (!result.saved) body.append(node('p', '成绩暂未保存', 'challenge-explain'));
      button(actions, '再挑战一次', 'retry', true);
      button(actions, receipt.share, 'card');
      button(actions, '返回挑战中心', 'leave');
    } else if (page === 'card') {
      const share = shareCopy(order, result);
      title = '分享卡';
      subtitle = share.title;
      const canvas = drawChallengeShareCard(
        node('canvas', '', 'challenge-share-card'),
        order,
        result,
      );
      canvas.setAttribute('role', 'img');
      canvas.setAttribute(
        'aria-label',
        [share.title, share.amount, share.details, share.prompt].join('，'),
      );
      body.append(canvas);
      let shareFile;
      canvas.toBlob((blob) => {
        if (blob && typeof File === 'function')
          shareFile = new File([blob], '超载危机-搬运成绩.png', { type: 'image/png' });
      });
      const send = button(
        actions,
        '分享挑战链接',
        async () => {
          send.disabled = true;
          status.hidden = true;
          const url = new URL(location.href);
          url.search = challengeQuery(order, result);
          url.hash = '';
          url.username = '';
          url.password = '';
          try {
            const data = {
              title: share.title,
              text: [share.amount, share.details, share.prompt].join(' · '),
              url: url.href,
            };
            if (shareFile && navigator.canShare?.({ ...data, files: [shareFile] }))
              data.files = [shareFile];
            const outcome = await shareResult(data, copyField);
            if (modal.hidden || !send.isConnected || outcome === 'cancelled') return;
            status.textContent = {
              opened: '已打开系统分享',
              copied: '已复制成绩和链接',
              manual: '长按复制成绩和链接',
            }[outcome];
            status.hidden = false;
          } finally {
            send.disabled = false;
          }
        },
        true,
      );
      send.dataset.challengeAction = 'send';
      button(actions, '保存成绩卡', () => {
        const link = document.createElement('a');
        link.download = '超载危机-搬运成绩.png';
        link.href = canvas.toDataURL('image/png');
        link.click();
      });
      button(actions, '返回成绩', 'result');
    }
    find('challenge-title').textContent = title;
    find('challenge-subtitle').textContent = subtitle;
    modal.querySelector('.challenge-panel').scrollTop = 0;
    if (focus) modal.querySelector('button')?.focus({ preventScroll: true });
  }
  return { render };
}
