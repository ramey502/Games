import { createTransportSession } from './cart-lab-view.mjs';

const openSession = createTransportSession({
  read: (key) => localStorage.getItem(key),
  write: (key, value) => localStorage.setItem(key, value),
});

export function openTransport(art, career, onReturn, session) {
  const dialog = document.createElement('dialog');
  dialog.className = 'transport-preview';
  dialog.setAttribute('aria-label', '运输挑战体验');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', '运输挑战选车与装货区');
  dialog.append(canvas);
  document.body.append(dialog);
  dialog.showModal();
  let frameId,
    finger = null,
    resizeObserver,
    app;
  function close(reselect, notify = true) {
    cancelAnimationFrame(frameId);
    resizeObserver?.disconnect();
    document.removeEventListener('visibilitychange', cancel);
    dialog.close();
    dialog.remove();
    if (notify) onReturn(reselect);
  }
  function cancel() {
    finger = null;
    app?.cancel();
  }
  try {
    app = openSession(
      window.Matter,
      canvas,
      art,
      career,
      close,
      matchMedia('(prefers-reduced-motion: reduce)').matches, session,
    );
    const resize = () => {
      if (!dialog.open || !canvas.clientWidth || !canvas.clientHeight) return;
      const css = getComputedStyle(canvas);
      app.resize(
        canvas.clientWidth,
        canvas.clientHeight,
        devicePixelRatio || 1,
        parseFloat(css.getPropertyValue('--safe-top')) || 0,
        parseFloat(css.getPropertyValue('--safe-bottom')) || 0,
      );
    };
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();
    function input(method, e) {
      const rect = canvas.getBoundingClientRect();
      app[method](e.clientX - rect.left, e.clientY - rect.top);
    }
    // Controls act on pointerup. Suppress the compatibility click that a
    // touch browser can retarget to the menu after this dialog disappears.
    canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    canvas.onpointerdown = (e) => {
      if (finger !== null) return;
      finger = e.pointerId;
      canvas.setPointerCapture(finger);
      input('down', e);
    };
    canvas.onpointermove = (e) => {
      if (e.pointerId === finger) input('move', e);
    };
    canvas.onpointerup = (e) => {
      if (e.pointerId === finger) {
        finger = null;
        input('up', e);
      }
    };
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
      if (e.pointerId === finger) cancel();
    };
    dialog.oncancel = (e) => {
      e.preventDefault();
      app.back();
    };
    document.addEventListener('visibilitychange', cancel);
    const frame = (t) => {
      if (!document.hidden && dialog.open) app.frame(t);
      frameId = requestAnimationFrame(frame);
    };
    frameId = requestAnimationFrame(frame);
    return {
      ...app,
      paused(value) {
        if (value && dialog.open) dialog.close();
        if (!value && !dialog.open) {
          dialog.showModal();
          resize();
        }
        cancel();
      },
    };
  } catch (error) {
    app?.destroy();
    close(false, false);
    throw error;
  }
}
