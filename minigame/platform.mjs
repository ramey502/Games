// Native WeChat APIs only. No browser window/document adapter is used.
export function createPlatform(wx) {
  const createCanvas = () => {
    const canvas = wx.createCanvas();
    const ctx = canvas.getContext('2d');
    if (!ctx.roundRect)
      ctx.roundRect = function (x, y, w, h, r) {
        r = Math.max(0, Math.min(Number(r), w / 2, h / 2));
        this.moveTo(x + r, y);
        this.lineTo(x + w - r, y);
        this.quadraticCurveTo(x + w, y, x + w, y + r);
        this.lineTo(x + w, y + h - r);
        this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        this.lineTo(x + r, y + h);
        this.quadraticCurveTo(x, y + h, x, y + h - r);
        this.lineTo(x, y + r);
        this.quadraticCurveTo(x, y, x + r, y);
        this.closePath();
      };
    return canvas;
  };
  // WeChat's first createCanvas call is the screen, all later calls are offscreen.
  const screen = createCanvas();
  return {
    wx,
    screen,
    createCanvas,
    windowInfo() {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      let capsule;
      try {
        capsule = wx.getMenuButtonBoundingClientRect();
      } catch {}
      return { ...info, capsule };
    },
    image(path) {
      return new Promise((resolve, reject) => {
        const image = wx.createImage();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`素材加载失败：${path}`));
        image.src = path;
      });
    },
    readBest(key = 'one-more-best') {
      try {
        return Math.max(0, Number(wx.getStorageSync(key)) || 0);
      } catch {
        return 0;
      }
    },
    saveBest(value, key = 'one-more-best') {
      try {
        wx.setStorageSync(key, value);
        return true;
      } catch {
        return false;
      }
    },
    // Progression handles failures and retrying a single atomic ledger write itself.
    careerStorage: {
      read: () => wx.getStorageSync('one-more-career-v1'),
      write: (value) => wx.setStorageSync('one-more-career-v1', value),
    },
    vibrate(heavy) {
      try {
        wx.vibrateShort({ type: heavy ? 'medium' : 'light' });
      } catch {}
    },
  };
}
