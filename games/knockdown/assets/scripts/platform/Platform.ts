import { game, Game, screen, Size, sys } from 'cc';
import { Progress, readProgress, completeStage } from '../core/Campaign';
import { LevelSpec } from '../core/levels';

interface WechatApi {
  getMenuButtonBoundingClientRect?: () => { bottom: number };
  vibrateShort?: (options: { type: 'light' | 'medium' }) => void;
  getSystemInfoSync?: () => {
    safeArea?: { left: number; right: number; top: number; bottom: number };
    screenWidth: number;
    screenHeight: number;
  };
}
const KEY = 'knockdown.progress.v1';

/** All platform-specific calls live here. Core gameplay never touches wx or the DOM. */
export class Platform {
  private wx = (globalThis as typeof globalThis & { wx?: WechatApi }).wx;
  readonly progress: Progress = this.load();
  private lastHaptic = 0;
  private load(): Progress {
    try {
      return readProgress(JSON.parse(sys.localStorage.getItem(KEY) || 'null'));
    } catch {
      return readProgress(null);
    }
  }
  save(): void {
    try {
      sys.localStorage.setItem(KEY, JSON.stringify(this.progress));
    } catch {
      /* best-effort */
    }
  }
  complete(level: LevelSpec, shots: number, stars: number): void {
    completeStage(this.progress, level, shots, stars);
    this.save();
  }
  haptic(): void {
    if (Date.now() - this.lastHaptic < 100) return;
    this.lastHaptic = Date.now();
    this.wx?.vibrateShort?.({ type: 'light' });
  }
  /** Symmetrical insets also leave room for the WeChat capsule in landscape. */
  safeInset(): number {
    try {
      const info = this.wx?.getSystemInfoSync?.();
      if (info?.safeArea)
        return (
          Math.max(info.safeArea.left, info.screenWidth - info.safeArea.right, 24) /
          info.screenWidth
        );
    } catch {
      /* use default */
    }
    return 0;
  }
  /** Keep status information below the native menu, which is outside the canvas UI. */
  safeTopInset(): number {
    try {
      const info = this.wx?.getSystemInfoSync?.();
      const menu = this.wx?.getMenuButtonBoundingClientRect?.();
      if (info && info.screenHeight > 0) {
        const bottom = Math.max(info.safeArea?.top ?? 0, menu?.bottom ?? 0);
        return bottom > 0 ? (bottom + 8) / info.screenHeight : 0;
      }
    } catch {
      /* Older hosts may not expose menu geometry. */
    }
    return 0;
  }
  safeBottomInset(): number {
    try {
      const info = this.wx?.getSystemInfoSync?.();
      if (info?.safeArea && info.screenHeight > 0)
        return Math.max(0, info.screenHeight - info.safeArea.bottom) / info.screenHeight;
    } catch {
      /* Default padding remains available. */
    }
    return 0;
  }
  /** A CSS-sized subframe needs an explicit resize bridge in Creator 3.8. */
  bindViewport(): () => void {
    if (!sys.isBrowser || typeof document === 'undefined') return () => {};
    const frame = document.getElementById('PortraitFrame');
    if (!frame) return () => {};
    const sync = () => {
      const rect = frame.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0)
        screen.windowSize = new Size(
          rect.width * screen.devicePixelRatio,
          rect.height * screen.devicePixelRatio,
        );
    };
    const observer = new ResizeObserver(sync);
    observer.observe(frame);
    sync();
    return () => observer.disconnect();
  }
  onVisibility(hide: () => void, show: () => void): () => void {
    game.on(Game.EVENT_HIDE, hide);
    game.on(Game.EVENT_SHOW, show);
    return () => {
      game.off(Game.EVENT_HIDE, hide);
      game.off(Game.EVENT_SHOW, show);
    };
  }
}
