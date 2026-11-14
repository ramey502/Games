export function createSound() {
  let context,
    enabled = true,
    lastImpact = -1;
  const unlock = () => {
    if (!enabled) return;
    try {
      context ||= new (window.AudioContext || window.webkitAudioContext)();
      if (context.state === 'suspended') void context.resume().catch(() => {});
    } catch {}
  };
  const tone = (frequency, duration, gain, type = 'sine', delay = 0, end = frequency) => {
    if (!enabled || !context || context.state !== 'running') return;
    const at = context.currentTime + delay,
      osc = context.createOscillator(),
      volume = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), at + duration);
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(volume);
    volume.connect(context.destination);
    osc.start(at);
    osc.stop(at + duration + 0.02);
    osc.onended = () => {
      osc.disconnect();
      volume.disconnect();
    };
  };
  return {
    unlock,
    toggle() {
      enabled = !enabled;
      if (enabled) unlock();
      return enabled;
    },
    play(type, strength = 1, heavy = false) {
      if (type === 'select') tone(500, 0.045, 0.035, 'sine', 0, 650);
      if (type === 'rotate') tone(360, 0.07, 0.035, 'sine', 0, 550);
      if (type === 'drop') tone(320, 0.12, 0.024, 'sine', 0, 160);
      if (type === 'impact' && context && context.currentTime - lastImpact > 0.06) {
        lastImpact = context.currentTime;
        tone(heavy ? 95 : 145, 0.14, Math.min(0.17, 0.025 + strength * 0.01), 'sine', 0, 45);
        tone(600, 0.035, 0.022, 'triangle', 0, 180);
      }
      if (type === 'stable') {
        tone(620, 0.13, 0.04);
        tone(830, 0.18, 0.035, 'sine', 0.08);
      }
      if (type === 'lost') {
        tone(230, 0.18, 0.06, 'triangle', 0, 90);
      }
      if (type === 'finished') {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 0.04, 'sine', i * 0.09));
      }
    },
  };
}
