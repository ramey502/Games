import { installStation } from '../minigame/station.mjs';
import { startNativeGame } from '../minigame/app.mjs';
import { createTransportSession } from './cart-lab-view.mjs';

const openTransport = createTransportSession({
  read: (key) => wx.getStorageSync(key),
  write: (key, value) => wx.setStorageSync(key, value),
});
startNativeGame(wx, requestAnimationFrame, openTransport, installStation).catch((error) =>
  console.error('小游戏启动失败', error),
);
