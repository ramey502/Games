// A missing optional theme leaves the warehouse usable for the session.
export function lazyNight(art, enabled, load, onReady) {
  let requested = false, night = null;
  Object.defineProperty(art, 'night', {
    get() {
      if (enabled && !requested) {
        requested = true;
        load().then(image => {
          night = image;
          onReady?.();
        }).catch(() => {});
      }
      return night;
    },
  });
  return art;
}
