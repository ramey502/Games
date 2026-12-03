import { COSMETICS } from './cosmetic-catalog.mjs';
import { VEHICLES } from './routes.mjs';
import {
  backdrop,
  boxArt,
  circle,
  frame,
  ink,
  meter,
  paper,
  path,
  pictogram,
  pill,
  roundBox,
  text,
  wash,
} from './p3-panel-art.mjs';

const WIDTH = 380;
const categories = {
  vehicle: '车身',
  cargo: '包装',
  scene: '场景',
  wheel: '车轮',
  handle: '把手',
  decal: '贴纸',
  badge: '徽章',
};
const sectionColors = {
  daily: '#bd5a33',
  weekly: '#8b6a38',
  event: '#bb482f',
  achievements: '#567357',
};

export function createP3Panel({
  live,
  mon,
  flags,
  getVehicle,
  drawPreview,
  onClose,
  openActivities,
  parentLabel,
  onShare,
  onStart,
}) {
  let page = null,
    detail = null,
    category = 'vehicle',
    selected = null,
    shop = false;
  let offset = 0,
    maximum = 0,
    scale = 1,
    left = 0,
    viewTop = 0,
    viewBottom = 0;
  let liveRows = [],
    liveMinute = -1;
  let controls = [],
    toast = '',
    toastUntil = 0,
    confirm = null;
  let ctx, height, assets;
  const enabled = (which) => (which === 'live' ? flags.liveOpsEnabled : flags.cosmeticsEnabled);
  const vehicle = () => getVehicle?.() || 'trolley';
  const notice = (value) => {
    toast = value || '';
    toastUntil = Date.now() + 2600;
  };
  const reset = () => {
    liveMinute = -1;
    offset = 0;
    maximum = 0;
    confirm = null;
    toast = '';
    controls = [];
  };
  function open(which) {
    if (!enabled(which)) return false;
    page = which;
    detail = null;
    category = 'vehicle';
    selected = null;
    shop = false;
    reset();
    return true;
  }
  function close() {
    if (!page) return;
    page = null;
    reset();
    onClose?.();
  }
  function back() {
    if (confirm) {
      confirm = null;
      return;
    }
    if (detail) {
      detail = null;
      reset();
      return;
    }
    close();
  }
  function action(x, y, w, h, label, fn, scrolling = false) {
    let top = y,
      bottom = y + h;
    if (scrolling) {
      top = Math.max(y, viewTop);
      bottom = Math.min(bottom, viewBottom);
    }
    if (bottom <= top) return;
    controls.push({
      x: left + x * scale,
      y: top * scale,
      w: w * scale,
      h: (bottom - top) * scale,
      label,
      action: fn,
    });
  }
  function chooseDetail(id) {
    detail = id;
    reset();
  }
  function result(value, success) {
    liveMinute = -1;
    notice(value?.ok ? success : value?.message || '暂时无法保存，请重试');
  }
  function chip(x, y, w, label, fn, primary = false) {
    pill(ctx, x, y, w, 30, label, primary);
    action(x, y - 3, w, 36, label, fn, true);
  }
  function header(top) {
    const title = page === 'live' ? '活动中心' : '车库与外观';
    const logo = assets?.logo;
    if (logo?.width && logo.height) {
      const s = Math.min(143 / logo.width, 47 / logo.height);
      ctx.drawImage(logo, (WIDTH - logo.width * s) / 2, top + 2, logo.width * s, logo.height * s);
    } else {
      text(ctx, '超载危机', WIDTH / 2, top + 25, 26, '#ffd660', 'center', 3);
    }
    const bannerY = top + 56;
    path(
      ctx,
      [
        [63, bannerY + 5],
        [105, bannerY + 2],
        [106, bannerY + 34],
        [54, bannerY + 36],
        [65, bannerY + 21],
        [52, bannerY + 9],
      ],
      '#ce683e',
      '#744229',
    );
    path(
      ctx,
      [
        [315, bannerY + 5],
        [276, bannerY + 2],
        [273, bannerY + 34],
        [327, bannerY + 36],
        [316, bannerY + 21],
        [329, bannerY + 9],
      ],
      '#ce683e',
      '#744229',
    );
    roundBox(ctx, 85, bannerY + 2, 210, 39, 9, '#814529', ink);
    roundBox(ctx, 84, bannerY, 212, 38, 9, wash(ctx, bannerY, 38, '#e68a55', '#c36139'), ink, 2);
    roundBox(ctx, 88, bannerY + 3, 204, 31, 7, null, '#f9b67a', 1);
    pictogram(ctx, page === 'live' ? 'daily' : 'mon', 112, bannerY + 3, 30);
    text(ctx, title, 207, bannerY + 18, 23, '#fff4d9', 'center', 3, 120);
    pill(ctx, 15, top + 11, 42, 33, '');
    ctx.beginPath();
    ctx.moveTo(39, top + 20);
    ctx.lineTo(31, top + 27);
    ctx.lineTo(39, top + 34);
    ctx.strokeStyle = ink;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.stroke();
    action(9, top + 5, 54, 46, detail ? '返回活动中心' : (parentLabel?.() ?? '返回搬运站'), back);
    if (enabled(page === 'live' ? 'mon' : 'live')) {
      const which = page === 'live' ? 'mon' : 'live',
        label = which === 'mon' ? '外观' : '活动';
      pill(ctx, WIDTH - 60, top + 12, 46, 29, label);
      action(WIDTH - 65, top + 4, 60, 45, label, () => which === 'live' && openActivities ? openActivities() : open(which));
    }
    return bannerY + 49;
  }
  function introCard(section, y) {
    const { id, rows } = section;
    const daily = id === 'daily';
    const h = daily ? 80 + Math.min(rows.length, 4) * 24 : id === 'event' ? 137 : 99;
    frame(ctx, 12, y, 356, h, id === 'event' ? '#fff1cc' : paper);
    pictogram(ctx, id, 23, y + 9, 34);
    text(ctx, section.title, 65, y + 24, 20, sectionColors[id] || ink, 'left', false, 176);
    const ready = rows.filter((r) => r.status === 'ready').length;
    text(
      ctx,
      ready
        ? ready + ' 项可领取'
        : daily
          ? '每日刷新'
          : id === 'weekly'
            ? section.subtitle.split(' · ')[0]
            : id === 'event'
              ? section.subtitle.split(' · ')[0].replace(/^\d{4}-/, '')
              : '长期收集',
      352,
      y + 22,
      12,
      ready ? '#ab4a31' : '#8b6849',
      'right',
    );
    if (daily) {
      rows.slice(0, 4).forEach((row, i) => {
        const ry = y + 52 + i * 24,
          done = row.status !== 'locked';
        circle(ctx, 34, ry, 6, done ? '#659061' : '#fff6dc', done ? '#447745' : '#c9ac78');
        if (done) text(ctx, '✓', 34, ry, 10, 'white', 'center');
        text(ctx, row.description || row.title, 49, ry, 14, ink, 'left', false, 225);
        text(ctx, row.progress + '/' + row.target, 343, ry, 13, '#855f3d', 'right');
      });
    } else if (id === 'event') {
      const bx = 21,
        by = y + 44,
        bw = 338,
        bh = 47;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 7);
      ctx.clip();
      ctx.fillStyle = '#a7d4d0';
      ctx.fillRect(bx, by, bw, bh);
      backdrop(ctx, assets?.yard, bx, by, bw, bh);
      // A festival banner overlays the existing warehouse art.
      for (let i = 0; i < 9; i++) {
        const x = bx + i * 25,
          drop = 3 + 6 * Math.sin((i / 9) * Math.PI);
        path(
          ctx,
          [
            [x, by - 2],
            [x + 15, by + drop],
            [x + 6, by + drop + 9],
          ],
          ['#f6bd54', '#d96c49', '#78a48a'][i % 3],
          null,
        );
      }
      boxArt(ctx, bx + bw - 51, by - 2, 46, '#d96c4e');
      boxArt(ctx, bx + bw - 83, by + 13, 34, '#73a789');
      text(ctx, rows[0]?.title || section.title, bx + 12, by + 30, 18, '#fff1b4', 'left', 3, 220);
      ctx.restore();
      const completed = rows.filter((row) => row.status !== 'locked').length;
      text(
        ctx,
        '已完成 ' + completed + ' / ' + rows.length + ' 项目标',
        28,
        y + 113,
        13,
        ink,
        'left',
      );
    } else {
      const r = rows[0];
      text(ctx, r?.title || section.subtitle, 28, y + 54, 15, ink, 'left', false, 230);
      if (r) {
        meter(ctx, 28, y + 72, 140, r.progress, r.target);
        text(ctx, r.progress + '/' + r.target, 180, y + 76, 12, '#896740');
      }
    }
    const button = ready
      ? '查看奖励'
      : daily
        ? '查看任务'
        : id === 'weekly'
          ? '去挑战'
          : id === 'event'
            ? '参与活动'
            : '查看成就';
    pill(ctx, 256, y + h - 39, 95, 29, button, id === 'daily' || id === 'event');
    action(13, y, 354, h, section.title + ' · ' + button, () => chooseDetail(id), true);
    return y + h + 10;
  }
  function livePage(y) {
    const minute = Math.floor(Date.now() / 60000);
    if (minute !== liveMinute) {
      liveRows = live.sections();
      liveMinute = minute;
    }
    const sections = liveRows;
    const section = sections.find((s) => s.id === detail);
    if (!section) {
      for (const s of sections) y = introCard(s, y);
      if (!sections.length) text(ctx, '暂无开放活动', 190, y + 36, 17, ink, 'center');
      return y + 10;
    }
    pictogram(ctx, section.id, 17, y + 5, 35);
    text(ctx, section.title, 61, y + 20, 21, ink);
    text(ctx, section.subtitle || '', 20, y + 50, 13, '#816043', 'left', false, 340);
    y += 72;
    for (const row of section.rows) {
      const interactive = row.canStart || row.canShare || row.status === 'ready';
      const h = interactive ? 147 : 111;
      frame(ctx, 13, y, 354, h);
      text(ctx, row.title, 28, y + 22, 17, ink, 'left', false, 240);
      text(
        ctx,
        row.status === 'claimed' ? '已领取' : row.status === 'ready' ? '可领取' : '进行中',
        351,
        y + 21,
        12,
        row.status === 'ready' ? '#ae4d32' : '#69734d',
        'right',
      );
      text(ctx, row.description, 28, y + 46, 13, '#826246', 'left', false, 320);
      meter(ctx, 28, y + 67, 198, row.progress, row.target);
      text(ctx, row.progress + '/' + row.target, 238, y + 71, 13, ink);
      text(ctx, '奖励 · ' + row.rewardLabel, 28, y + 93, 12, '#956335', 'left', false, 210);
      if (row.canStart && row.best != null)
        text(ctx, '最佳 ' + row.best, 349, y + 93, 12, '#755631', 'right');
      if (interactive) {
        let x = 28;
        if (row.canStart) {
          chip(
            x,
            y + 106,
            94,
            row.best > 0 ? '再次挑战' : '开始挑战',
            () => onStart?.(section.id),
            true,
          );
          x += 104;
        }
        if (row.canShare) {
          chip(x, y + 106, 70, '分享', () => onShare?.(live.weeklyShare()));
          x += 80;
        }
        if (row.status === 'ready')
          chip(
            x,
            y + 106,
            94,
            '领取奖励',
            () => result(live.claim(row.id), '已领取 · ' + row.rewardLabel),
            true,
          );
      }
      y += h + 10;
    }
    return y + 6;
  }
  function ask(title, label, fn) {
    confirm = { title, label, fn };
  }
  function changeCategory(value) {
    category = value;
    selected = null;
    reset();
  }
  function monPage(y) {
    const target = vehicle(),
      equipped = mon.equipped(target);
    const items = COSMETICS.filter(
      (item) => item.category === category && (item.enabled || mon.hasEntitlement(item.cosmeticId)),
    );
    const item =
      items.find((i) => i.cosmeticId === selected) ||
      items.find((i) => i.cosmeticId === equipped[category]) ||
      items[0];
    if (flags.cosmeticShopEnabled) {
      const tab = (x, label, mode) => {
        roundBox(ctx, x, y, 173, 34, 10, mode === shop ? '#70462d' : '#fff1d1', '#a6794c', 1.3);
        text(ctx, label, x + 86.5, y + 17, 15, mode === shop ? '#fff5d6' : ink, 'center');
        action(
          x,
          y,
          173,
          34,
          label,
          () => {
            shop = mode;
            selected = null;
            reset();
          },
          true,
        );
      };
      tab(13, '我的装扮', false);
      tab(193, '外观商店', true);
      y += 44;
    }
    const deckHeight = 139;
    frame(ctx, 12, y, 356, deckHeight);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(15, y + 3, 350, deckHeight - 6, 10);
    ctx.clip();
    roundBox(
      ctx,
      15,
      y + 3,
      350,
      deckHeight - 6,
      10,
      wash(ctx, y, deckHeight, '#a7deeb', '#fff0d0'),
    );
    backdrop(ctx, assets?.yard, 15, y + 3, 350, deckHeight - 6);
    drawPreview?.(ctx, { x: 17, y: y + 4, w: 346, h: deckHeight - 8 }, item?.cosmeticId, target);
    ctx.restore();
    const veh = VEHICLES.find((v) => v.id === target);
    roundBox(ctx, 23, y + 10, 103, 25, 7, '#fff4d9', '#b98a56', 1);
    text(ctx, veh?.name || '车辆预览', 74, y + 23, 13, ink, 'center', false, 92);
    y += deckHeight + 10;
    const keys = Object.keys(categories);
    keys.forEach((id, i) => {
      const x = 14 + i * 50;
      roundBox(
        ctx,
        x,
        y,
        47,
        30,
        9,
        category === id ? '#f9be5b' : '#fff5dc',
        category === id ? '#a65d31' : '#d6b88c',
        category === id ? 2 : 1,
      );
      text(ctx, categories[id], x + 23.5, y + 15, 13, ink, 'center');
      action(x, y - 1, 47, 34, categories[id], () => changeCategory(id), true);
    });
    y += 40;
    if (!item) return y;
    const owned = mon.hasEntitlement(item.cosmeticId);
    const wearing = equipped[category] === item.cosmeticId;
    const fits = !item.compatibleVehicleIds?.length || item.compatibleVehicleIds.includes(target);
    const free = item.acquisitionSources.includes('free');
    frame(ctx, 12, y, 356, 104);
    text(ctx, item.displayName, 28, y + 22, 18, ink, 'left', false, 226);
    text(
      ctx,
      wearing ? '已装备' : owned ? '已拥有' : free ? '免费领取' : '待解锁',
      350,
      y + 21,
      13,
      owned ? '#56774f' : '#a35938',
      'right',
    );
    text(ctx, item.description, 28, y + 47, 13, '#795b3e', 'left', false, 325);
    const source =
      item.acquisitionLabel ||
      (item.acquisitionSources.includes('default')
        ? '初始装扮'
        : free
          ? '商店免费款'
          : '活动或成就奖励');
    text(ctx, source, 28, y + 78, 12, '#87623a', 'left', false, 211);
    if (owned && fits && !wearing)
      chip(
        243,
        y + 63,
        107,
        '装备',
        () => result(mon.equipCosmetic(item.cosmeticId, target), '已装备 · ' + item.displayName),
        true,
      );
    else if (wearing && !item.acquisitionSources.includes('default'))
      chip(243, y + 63, 107, '取消装备', () =>
        result(mon.unequipCosmetic(category, target), '已取消装备'),
      );
    else if (!owned && free && flags.cosmeticShopEnabled) {
      chip(
        243,
        y + 63,
        107,
        '免费领取',
        () =>
          ask(item.displayName, '确认免费领取', () =>
            result(mon.claimFree(item.cosmeticId), '已收入库存'),
          ),
        true,
      );
    } else if (!owned && !free && flags.liveOpsEnabled)
      chip(243, y + 63, 107, '查看活动', () => openActivities ? openActivities() : open('live'));
    else if (!fits) text(ctx, '适配其他车辆', 347, y + 78, 12, '#84674c', 'right');
    y += 116;
    text(ctx, (shop ? '商店目录' : '装扮选择') + ' · ' + categories[category], 18, y + 11, 16, ink);
    y += 32;
    const visible = shop
      ? items.filter((i) => i.enabled)
      : items.filter((i) => mon.hasEntitlement(i.cosmeticId) || !flags.cosmeticShopEnabled);
    visible.forEach((option, index) => {
      const x = 13 + (index % 2) * 180,
        cy = y + Math.floor(index / 2) * 68,
        current = option.cosmeticId === item.cosmeticId;
      roundBox(ctx, x, cy + 2, 174, 59, 9, '#d5b486');
      roundBox(
        ctx,
        x,
        cy,
        174,
        59,
        9,
        current ? '#ffedbc' : '#fff8e6',
        current ? '#c67e2c' : '#d8b785',
        current ? 2.5 : 1.2,
      );
      if (category === 'badge') pictogram(ctx, 'achievements', x + 7, cy + 11, 35);
      else {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 6, cy + 6, 43, 46, 5);
        ctx.clip();
        drawPreview?.(ctx, { x: x + 6, y: cy + 6, w: 43, h: 46 }, option.cosmeticId, target);
        ctx.restore();
      }
      text(ctx, option.displayName, x + 49, cy + 21, 14, ink, 'left', false, 115);
      text(
        ctx,
        equipped[category] === option.cosmeticId
          ? '✓ 已装备'
          : mon.hasEntitlement(option.cosmeticId)
            ? '已拥有'
            : '预览外观',
        x + 49,
        cy + 40,
        12,
        '#846847',
        'left',
        false,
        115,
      );
      action(
        x,
        cy,
        174,
        59,
        '预览' + option.displayName,
        () => {
          selected = option.cosmeticId;
          offset = 0;
          confirm = null;
        },
        true,
      );
    });
    y += Math.ceil(visible.length / 2) * 68 + 5;
    if (!visible.length && flags.cosmeticShopEnabled) {
      chip(18, y, 134, '浏览商店目录', () => {
        shop = true;
        selected = null;
        reset();
      });
    }
    chip(232, y, 124, '恢复默认外观', () =>
      ask('恢复本车默认外观', '确认恢复', () =>
        result(mon.restoreDefaults(target), '已恢复默认外观'),
      ),
    );
    return y + 45;
  }
  function modal() {
    controls = [];
    ctx.fillStyle = 'rgba(60,36,23,.55)';
    ctx.fillRect(0, 0, WIDTH, height);
    const y = (height - 145) / 2;
    frame(ctx, 35, y, 310, 145);
    text(ctx, confirm.title, 190, y + 35, 21, ink, 'center', false, 260);
    text(
      ctx,
      confirm.label === '确认恢复' ? '已拥有的装扮会保留在库存中' : '此款外观免费领取，可随时更换',
      190,
      y + 63,
      14,
      '#876741',
      'center',
    );
    pill(ctx, 59, y + 88, 101, 35, '取消');
    action(59, y + 87, 101, 40, '取消', () => {
      confirm = null;
    });
    pill(ctx, 173, y + 88, 149, 35, confirm.label, true);
    action(173, y + 87, 149, 40, confirm.label, () => {
      const f = confirm.fn;
      confirm = null;
      f();
    });
  }
  function draw(context, width, hh, insets = {}) {
    if (!page) return;
    ctx = context;
    assets = insets.assets;
    scale = Math.min(width / WIDTH, 1.45);
    left = (width - WIDTH * scale) / 2;
    height = hh / scale;
    ctx.save();
    ctx.fillStyle = '#f4d8aa';
    ctx.fillRect(0, 0, width, hh);
    ctx.translate(left, 0);
    ctx.scale(scale, scale);
    controls = [];
    const top = (insets.top || 0) / scale + 4,
      bottom = (insets.bottom || 0) / scale;
    ctx.fillStyle = wash(ctx, 0, height, '#8ed1ef', '#f6d9a6');
    ctx.fillRect(0, 0, WIDTH, height);
    backdrop(ctx, assets?.yard, 0, 0, WIDTH, height);
    viewTop = header(top);
    viewBottom = height - bottom - 8;
    roundBox(
      ctx,
      6,
      viewTop - 3,
      368,
      Math.max(20, height - viewTop + 8),
      14,
      '#f4dcae',
      '#9e663a',
      2,
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(7, viewTop, 366, Math.max(0, viewBottom - viewTop));
    ctx.clip();
    const start = viewTop + 8 - offset;
    const end = page === 'live' ? livePage(start) : monPage(start);
    maximum = Math.max(0, end + offset - viewBottom);
    offset = Math.min(offset, maximum);
    ctx.restore();
    if (maximum > 0) {
      const range = viewBottom - viewTop,
        grip = Math.max(18, (range * range) / (range + maximum));
      roundBox(ctx, 370, viewTop + ((range - grip) * offset) / maximum, 3, grip, 1.5, '#bc996e');
    }
    if (toast && Date.now() < toastUntil) {
      roundBox(ctx, 43, viewBottom - 43, 294, 32, 10, '#68442c');
      text(ctx, toast, 190, viewBottom - 27, 13, '#fff8df', 'center', false, 276);
    }
    if (confirm) modal();
    ctx.restore();
  }
  return {
    get active() {
      return Boolean(page);
    },
    get controls() {
      return controls;
    },
    open,
    close,
    draw,
    scroll(dy) {
      if (!confirm && page) offset = Math.max(0, Math.min(maximum, offset + dy / scale));
    },
    tap(x, y) {
      if (!page) return false;
      const hit = [...controls]
        .reverse()
        .find((r) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h);
      hit?.action();
      return Boolean(hit);
    },
  };
}
