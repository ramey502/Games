import { button, contain, roundBox, text } from '../minigame/draw.mjs';
import { pictogram, pill as smallButton, wash } from './p3-panel-art.mjs';
import { drawVehicle, vehiclePreview } from './art.mjs';
import { drawCosmeticPreview } from './cosmetic-art.mjs';
import { SHAPES } from './shapes.mjs';
import { tabs } from './station.mjs';

const W = 360;
const ink = '#562f21',
  muted = '#865d40',
  cream = '#fff3d4';
export function createStationView(nav, art, inventory, sound) {
  let controls = [],
    offset = 0,
    limit = 0,
    scale = 1,
    lastPage;
  function draw(ctx, width, height, insets = {}) {
    if (!nav.active) return;
    if (lastPage !== nav.page) offset = 0;
    lastPage = nav.page;
    scale = Math.min(width / W, 1.65);
    const left = (width - W * scale) / 2,
      H = height / scale;
    const top = (insets.top || 0) / scale + 8,
      bottom = H - (insets.bottom || 0) / scale;
    controls = [];
    ctx.save();
    ctx.fillStyle = '#eacb95';
    ctx.fillRect(0, 0, width, height);
    ctx.translate(left, 0);
    ctx.scale(scale, scale);
    const k = Math.max(W / art.yard.width, H / art.yard.height);
    ctx.drawImage(
      art.yard,
      (W - art.yard.width * k) / 2,
      (H - art.yard.height * k) / 2,
      art.yard.width * k,
      art.yard.height * k,
    );
    const hit = (label, x, y, w, h, action) => {
      if (h > 0)
        controls.push({
          label,
          x: left + x * scale,
          y: y * scale,
          w: w * scale,
          h: h * scale,
          action,
        });
    };
    const pill = (label, x, y, w, h, run, primary = false) => {
      if (!primary && w < 90) smallButton(ctx, x, y, w, h - 3, label);
      else
        button(
          ctx,
          primary ? art.primary : art.plaque,
          { x, y, width: w, height: h, right: x + w },
          label,
          false,
          false,
          primary,
        );
      hit(label, x, y, w, h, run);
    };
    if (nav.loading) {
      roundBox(ctx, 65, H / 2 - 23, 230, 46, 13, cream, '#a77743');
      text(ctx, '正在准备车辆和货物…', 180, H / 2, 16, ink, 'center');
      ctx.restore();
      return;
    }
    if (nav.modal) {
      ctx.fillStyle = '#39281fa8';
      ctx.fillRect(0, 0, W, H);
      const { title, body, actions } = nav.modal,
        h = 86 + actions.length * 49 + (body ? 24 : 0);
      const y = top + (bottom - top - h) / 2;
      roundBox(ctx, 26, y, 308, h, 17, cream, '#955729');
      text(ctx, title, 180, y + 31, 21, ink, 'center', false, 277);
      if (body) text(ctx, body, 180, y + 62, 13, muted, 'center');
      actions.forEach((a, i) =>
        pill(a.label, 52, y + 55 + (body ? 24 : 0) + i * 49, 256, 43, a.run, i === 0),
      );
      ctx.restore();
      return;
    }
    const home = nav.page === 'home',
      m = nav.model();
    const footer = bottom - 64;
    const contentTop = home ? top + 65 : top + 101;
    if (home) {
      contain(ctx, art.logo, { x: 10, y: top, width: 188, height: 60 });
      pill('设置', 290, top + 8, 62, 38, nav.settings);
      pill(sound.enabled ? '音效开' : '音效关', 218, top + 8, 67, 38, () => sound.toggle());
    } else {
      pill('返回', 9, top + 1, 66, 36, nav.back);
      contain(ctx, art.logo, { x: 226, y: top - 3, width: 125, height: 42 });
      roundBox(ctx, 9, top + 46, 342, 52, 12, '#fff1d8f7', '#ad753e');
      text(ctx, m.title, 22, top + 64, 20, ink);
      text(
        ctx,
        m.description ||
          {
            garage: '当前车辆与解锁进度',
            'challenge-hub': '选择一张搬运单',
            'activity-hub': '本期任务与奖励',
          }[nav.page] ||
          '搬运站',
        22,
        top + 85,
        12,
        muted,
        'left',
        false,
        324,
      );
    }
    const low = footer - 6,
      viewH = low - contentTop;
    const heroH = m.hero ? (home ? Math.max(160, viewH - 215) : 127) : 0;
    const rowH = (a) => (a.vehicle ? 94 : a.reward ? 88 : a.primary ? 55 : a.detail ? 60 : 44);
    const contentH = heroH + (heroH ? 8 : 0) + m.list.reduce((n, a) => n + rowH(a) + 7, 0);
    limit = Math.max(0, contentH - viewH);
    offset = Math.min(offset, limit);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, contentTop, W, viewH);
    ctx.clip();
    let y = contentTop - offset;
    if (m.hero) {
      if (home) {
        const v = vehiclePreview(m.hero),
          zoom = Math.min(270 / v.width, (heroH - 45) / v.height, 1.7);
        ctx.save();
        ctx.translate(180, y + heroH - 28);
        ctx.scale(zoom, zoom);
        ctx.translate(-v.center, -462);
        drawVehicle(ctx, m.hero, inventory.equipped(m.hero.id));
        ctx.restore();
        roundBox(ctx, 72, y + heroH - 28, 216, 26, 12, '#62412bef');
        text(
          ctx,
          m.title + ' · ' + m.description,
          180,
          y + heroH - 15,
          12,
          '#fff1c9',
          'center',
          false,
          201,
        );
      } else {
        drawCosmeticPreview(
          ctx,
          { x: 11, y, w: 338, h: heroH },
          { vehicle: m.hero, shape: SHAPES[0], art, inventory, cosmeticId: m.skin },
        );
      }
      y += heroH + 8;
    }
    for (const a of m.list) {
      const h = rowH(a);
      if (y + h > contentTop && y < low) {
        if (a.primary)
          button(
            ctx,
            art.primary,
            { x: 17, y, width: 326, height: h, right: 343 },
            a.label,
            false,
            false,
            true,
          );
        else {
          roundBox(ctx, 11, y + 2, 338, h - 2, 11, '#b08051');
          roundBox(
            ctx,
            11,
            y,
            338,
            h - 3,
            11,
            wash(ctx, y, h, '#fff8e5', '#ffe8be'),
            '#b6854c',
            1.4,
          );
          let x = 25;
          if (a.vehicle) {
            const v = vehiclePreview(a.vehicle),
              z = Math.min(111 / v.width, 65 / v.height);
            ctx.save();
            ctx.translate(77, y + h / 2);
            ctx.scale(z, z);
            ctx.translate(-v.center, -410);
            drawVehicle(ctx, a.vehicle, inventory.equipped(a.vehicle.id));
            ctx.restore();
            x = 148;
          } else if (a.icon) {
            pictogram(ctx, a.icon, 22, y + (h - 31) / 2, 31);
            x = 65;
          }
          text(
            ctx,
            a.label,
            x,
            y + (a.vehicle ? 32 : a.detail ? 20 : h / 2),
            a.detail ? 16 : 14,
            ink,
            'left',
            false,
            326 - x,
          );
          if (a.detail)
            text(ctx, a.detail, x, y + (a.vehicle ? 57 : 41), 12, muted, 'left', false, 323 - x);
          if (a.reward) {
            roundBox(ctx, x, y + 53, 300, 25, 7, a.run ? '#f6cd76' : '#f0e0bb');
            text(ctx, a.reward, x + 10, y + 65, 12, a.run ? '#773d15' : muted);
          }
          if (a.run) text(ctx, '›', 333, y + h / 2, 20, '#956139', 'center');
        }
        if (a.run) {
          const start = Math.max(y, contentTop);
          hit(a.controlLabel ?? a.label, 11, start, 338, Math.min(y + h, low) - start, a.run);
        }
      }
      y += h + 7;
    }
    ctx.restore();
    roundBox(ctx, 6, footer, 348, 57, 14, '#ffecc9', '#935b32');
    tabs.forEach(([id, label], i) => {
      const x = 9 + i * 86,
        active = id === nav.section;
      if (active) roundBox(ctx, x, footer + 4, 84, 49, 11, '#89502d');
      pictogram(ctx, ['event', 'weekly', 'cargo', 'daily'][i], x + 32, footer + 6, 21);
      text(ctx, label, x + 42, footer + 39, 14, active ? '#fff6dc' : ink, 'center');
      hit(label, x, footer + 2, 84, 52, () => nav.tab(id));
    });
    if (nav.notice) {
      const w = Math.min(336, ctx.measureText(nav.notice).width + 30);
      roundBox(ctx, (W - w) / 2, footer - 31, w, 27, 10, '#5e4129');
      text(ctx, nav.notice, W / 2, footer - 17, 13, '#fff6df', 'center', false, w - 12);
    }
    ctx.restore();
  }
  return {
    draw,
    get active() {
      return nav.active;
    },
    get controls() {
      return controls;
    },
    back: nav.back,
    close: nav.back,
    scroll(dy) {
      if (!nav.modal) offset = Math.min(limit, Math.max(0, offset + dy / scale));
    },
    tap(x, y) {
      controls.find((c) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h)?.action();
    },
  };
}
