import { installStation } from './station.mjs';
import { startNativeGame } from './app.mjs';

startNativeGame(wx, requestAnimationFrame, null, installStation)
  .then((app) => {
    if (__ONE_MORE_DEBUG__) GameGlobal.__oneMore = app;
  })
  .catch((error) => console.error('小游戏启动失败', error));
