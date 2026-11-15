import { OPENING_VARIANTS } from './shapes.mjs';

// A record is banked only at settlement; the target stays fixed during the run.
export function recordProgress(score, target) {
  if (target === 0)
    return {
      title: '个人纪录 · 待创造',
      detail: score > 0 ? '收工，记下第一个纪录' : '装好第一车，留下纪录',
      exceeded: false,
    };
  return {
    title: `个人纪录 ¥${target}`,
    detail:
      score > target
        ? `已超 ¥${score - target} · 收工保住`
        : score === target
          ? '已追平，再装一件？'
          : `再赚 ¥${target - score + 1} 就超纪录`,
    exceeded: score > target,
  };
}

export function recordResult(score, target) {
  if (score > target)
    return target > 0 ? `新纪录！多赚了 ¥${score - target}` : '首个纪录，稳稳到手！';
  if (target === 0) return '同一组箱子，换个摆法再试。';
  if (score === target) return '追平纪录，再试着多装一件。';
  return `还差 ¥${target - score + 1} 超纪录，再试一次？`;
}

export function freshSeed(previous) {
  // Changing a load switches its assortment as well as its shuffled sequence.
  const count = OPENING_VARIANTS,
    group = (((previous >>> 0) % count) + 1) % count;
  const seed = Date.now() >>> 0;
  const highestBase = Math.floor((4294967295 - (count - 1)) / count) * count;
  return Math.min(Math.floor(seed / count) * count, highestBase) + group;
}
