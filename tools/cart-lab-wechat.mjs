import Matter from 'matter-js';
import { createPlatform } from '../minigame/platform.mjs';
import { loadNativeArt } from '../minigame/assets.mjs';
import { createLabView } from './cart-lab-view.mjs';

async function start() {
  const host = createPlatform(wx),
    art = await loadNativeArt(host);
  const app = createLabView(Matter, host.screen, art, {
    transport: wx.getLaunchOptionsSync?.().query?.play === 'transport',
    internal: wx.getLaunchOptionsSync?.().query?.internal === '1',
    seed: wx.getLaunchOptionsSync?.().query?.seed ?? 0,
    read: (key) => wx.getStorageSync(key),
    exit: () => wx.exitMiniProgram(),
  });
  function resize() {
    const i = host.windowInfo();
    app.resize(
      i.windowWidth,
      i.windowHeight,
      i.pixelRatio,
      i.capsule?.bottom ?? i.safeArea?.top ?? 0,
      Math.max(0, i.windowHeight - (i.safeArea?.bottom ?? i.windowHeight)),
    );
  }
  resize();
  wx.onWindowResize?.(resize);
  let finger = null,
    visible = true;
  for (const [event, method] of [
    ['onTouchStart', 'down'],
    ['onTouchMove', 'move'],
    ['onTouchEnd', 'up'],
  ]) {
    wx[event]((e) => {
      const changed = Array.from(e.changedTouches ?? []);
      if (method === 'down' && finger === null) finger = changed[0]?.identifier;
      const p = changed.find((t) => t.identifier === finger);
      if (!p) return;
      app[method](p.clientX, p.clientY);
      if (method === 'up') finger = null;
    });
  }
  wx.onTouchCancel((event) => {
    const touches = Array.from(event?.changedTouches ?? []);
    if (touches.length && !touches.some((t) => t.identifier === finger)) return;
    finger = null;
    app.cancel();
  });
  wx.onHide(() => {
    visible = false;
    finger = null;
    app.cancel();
  });
  wx.onShow(() => {
    visible = true;
    app.cancel();
  });
  function frame(ms) {
    if (visible) app.frame(ms);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch((error) => {
  console.error(error);
  wx.showToast?.({ title: '游戏素材加载失败', icon: 'none' });
});
