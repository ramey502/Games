import { button, contain, roundBox, text } from './draw.mjs';
import {
  centerCards,
  drawChallengeCarts,
  receiptCopy,
  ORDER_RULES,
  cargoText,
  finishText,
  scoreText,
} from '../src/challenge-presentation.mjs';

const rect = (x, y, width, height) => ({
  x,
  y,
  width,
  height,
  right: x + width,
  bottom: y + height,
});

export function centerLayout(layout, page, transportPreview = false) {
  const { width, height, top, bottom } = layout;
  const panelWidth = Math.min(356, width - 26);
  const available = height - top - bottom;
  const panelHeight = Math.min(page === 'invalid' ? 250 : page === 'result' ? 436 : 490, available);
  const panel = rect(
    (width - panelWidth) / 2,
    top + (available - panelHeight) / 2,
    panelWidth,
    panelHeight,
  );
  const contentWidth = panelWidth - 28;
  const main = (y) => rect(panel.x + 14, y, contentWidth, 44);
  const pair = (y, side) => {
    const w = (contentWidth - 8) / 2;
    return rect(panel.x + 14 + side * (w + 8), y, w, 44);
  };
  const footer = panel.bottom - 54;
  const controls = {};
  let cards = [];
  if (page === 'home') {
    const entryHeight = transportPreview ? 43 : 0;
    if (transportPreview) controls.transport = rect(panel.x+14,panel.y+60,contentWidth,38);
    const cardHeight = Math.min(113, (panelHeight - 140 - entryHeight) / 3 - 6);
    cards = ['daily', 'friend', 'training'].map((key, i) => {
      const r = rect(
        panel.x + 12,
        panel.y + 64 + entryHeight + i * (cardHeight + 7),
        panelWidth - 24,
        cardHeight,
      );
      controls[key] = rect(r.x + 5, r.bottom - 45, r.width - 10, 44);
      return r;
    });
    const third = (contentWidth - 12) / 3;
    for (const [i, key] of ['close', 'orders', 'history'].entries())
      controls[key] = rect(panel.x + 14 + i * (third + 6), footer, third, 44);
  } else if (page === 'invite') {
    controls.accept = main(footer - 50);
    controls.home = main(footer);
  } else if (page === 'result') {
    controls.retry = main(footer - 50);
    controls.card = pair(footer, 0);
    controls.leave = pair(footer, 1);
  } else if (page === 'card') {
    controls.send = main(footer - 50);
    controls.result = main(footer);
  } else if (page === 'history') {
    controls.historyDaily = pair(panel.y + 62, 0);
    controls.historyFriend = pair(panel.y + 62, 1);
    controls.home = main(footer);
  } else {
    controls.close = main(footer);
  }
  return { panel, controls, cards };
}

export function renderChallengeCenter(ctx, art, app) {
  const { page, invitation, historyTab, shareError } = app.center;
  const { panel, controls, cards } = centerLayout(app.layout, page, !!app.transportFactory);
  const order = page === 'invite' ? invitation.order : app.skill?.order;
  const result = app.skillResult;
  const mid = panel.x + panel.width / 2;
  const ink = '#633829';
  const muted = '#7e5535';
  const w = panel.width - 30;
  const labels = {
    transport: '运输挑战 · 体验',
    close: '返回搬运站',
    orders: '运输订单',
    history: '历史成绩',
    home: '返回挑战中心',
    accept: '接受挑战',
    retry: '再挑战一次',
    leave: '返回挑战中心',
    send: '转发给好友',
    result: '返回成绩',
    historyDaily: '每日搬运单',
    historyFriend: '好友同货',
  };
  const primary = new Set(['daily', 'accept', 'retry', 'send']);
  ctx.fillStyle = 'rgba(35,44,83,.64)';
  ctx.fillRect(0, 0, app.layout.width, app.layout.height);
  roundBox(ctx, panel.x + 2, panel.y + 5, panel.width, panel.height, 20, '#674c36');
  roundBox(ctx, panel.x, panel.y, panel.width, panel.height, 20, '#fff1cf', '#68392a', 3);
  roundBox(ctx, panel.x + 5, panel.y + 5, panel.width - 10, panel.height - 10, 15, null, '#fff9e5');
  const write = (value, y, size, color = ink) =>
    text(ctx, value, mid, y, size, color, 'center', false, w);
  const heading = (title, subtitle) => {
    write(title, panel.y + 25, 22);
    write(subtitle, panel.y + 49, 12, muted);
  };
  function rows(details, y, spacing = 31) {
    for (const [label, value] of details) {
      text(ctx, label, panel.x + 17, y, 12, muted);
      text(ctx, value, panel.right - 17, y, 13, ink, 'right', false, w - 54);
      ctx.fillStyle = '#dec092';
      ctx.fillRect(panel.x + 17, y + spacing / 2, w - 4, 1);
      y += spacing;
    }
  }
  if (page === 'home') {
    heading('搬运挑战', '每天一单 · 好友同货');
    for (const [i, item] of centerCards(
      app.haulingRecords,
      invitation,
      app.skillRecords,
    ).entries()) {
      const r = cards[i];
      roundBox(
        ctx,
        r.x,
        r.y,
        r.width,
        r.height,
        11,
        i === 0 ? '#ffe6a7' : '#fff7dd',
        '#c49356',
        1.5,
      );
      if (i < 2)
        drawChallengeCarts(
          ctx,
          {
            x: r.right - 101,
            y: r.y + 3,
            width: 99,
            height: Math.min(49, r.height - 45),
          },
          i === 1,
        );
      text(ctx, item.title, r.x + 10, r.y + 14, 15, ink);
      if (r.height >= 99 || i === 2) text(ctx, item.subtitle, r.x + 10, r.y + 31, 11, muted);
      else if (i === 0)
        text(ctx, item.subtitle.split(' · ')[0], r.right - 9, r.y + 13, 10, muted, 'right');
      if (item.detail)
        text(ctx, item.detail, r.x + 10, r.bottom - 54, 11, muted, 'left', false, r.width - 105);
      labels[item.id] = item.action;
    }
  } else if (page === 'invite') {
    heading('敢不敢用同一车再装一遍？', ORDER_RULES);
    const artHeight = Math.min(128, (panel.height - 170) * 0.54);
    drawChallengeCarts(
      ctx,
      {
        x: panel.x + 22,
        y: panel.y + 57,
        width: panel.width - 44,
        height: artHeight,
      },
      true,
    );
    const line = panel.y + 78 + artHeight;
    write(`发起者实收 ${scoreText(order.opponent.score)}`, line, 27, '#a94a2b');
    rows(
      [
        ['发起者装载', cargoText(order.opponent)],
        ['收工方式', finishText(order.opponent)],
      ],
      line + 33,
      29,
    );
    write('使用相同货物序列 · 按最终实收比较', controls.accept.y - 15, 11, muted);
  } else if (page === 'result') {
    const receipt = receiptCopy(order, result);
    heading(receipt.title, receipt.subtitle);
    const headlineY = panel.y + Math.min(104, panel.height * 0.25);
    write(receipt.headline, headlineY, 32, '#a94a2b');
    rows(receipt.details, headlineY + 41, Math.min(35, (controls.retry.y - headlineY - 52) / 4));
    if (!result.saved) write('成绩暂未保存', controls.retry.y - 13, 11, '#a94a2b');
    labels.card = receipt.share;
  } else if (page === 'history') {
    heading('历史成绩', '本机记录 · 每日最近 7 天 · 好友最近 7 局');
    const daily = historyTab !== 'friend';
    primary.add(daily ? 'historyDaily' : 'historyFriend');
    const records = daily
      ? app.haulingRecords
          .dailyHistory()
          .map(({ date, best, latest, count }) => [
            date,
            `最佳 ${scoreText(best.score)} · 最近 ${scoreText(latest.score)} · ${count} 次`,
          ])
      : app.haulingRecords
          .friendHistory()
          .map(({ result: entry, opponent }) => [
            scoreText(entry.score),
            opponent ? `${cargoText(entry)} · 好友 ${scoreText(opponent.score)}` : cargoText(entry),
          ]);
    rows(
      records.length ? records : [['还没有挑战成绩', '']],
      panel.y + 124,
      Math.min(34, (controls.home.y - panel.y - 118) / 7),
    );
  } else if (page === 'card') {
    heading('分享卡', order.mode === 'daily' ? '今日搬运成绩' : '好友同货挑战');
    if (app.challengeShareCanvas)
      contain(
        ctx,
        app.challengeShareCanvas,
        rect(panel.x + 14, panel.y + 63, panel.width - 28, controls.send.y - panel.y - 83),
      );
    if (shareError) write(shareError, controls.send.y - 11, 11, '#a94a2b');
  } else {
    heading('挑战单无法打开', '');
    write(invitation.message, panel.y + 102, 13, muted);
  }
  for (const [key, area] of Object.entries(controls)) {
    const main = primary.has(key);
    button(
      ctx,
      main ? art.primary : art.plaque,
      area,
      labels[key],
      app.isPressed(`center:${key}`),
      false,
      main,
    );
  }
}
