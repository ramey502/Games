import { LEVELS, LevelSpec, chapterStarGoal } from './levels';

export interface Progress {
  version: 2;
  best: Record<string, number>;
  stars: Record<string, number>;
  sound: boolean;
  lastLevel: number;
}
export function readProgress(value: unknown): Progress {
  const progress: Progress = { version: 2, best: {}, stars: {}, sound: true, lastLevel: 0 };
  if (!value || typeof value !== 'object') return progress;
  const raw = value as Record<string, unknown>;
  if (raw.version !== 1 && raw.version !== 2) return progress;
  progress.sound = raw.sound !== false;
  const best =
    raw.best && typeof raw.best === 'object' ? (raw.best as Record<string, unknown>) : {};
  const stars =
    raw.stars && typeof raw.stars === 'object' ? (raw.stars as Record<string, unknown>) : {};
  for (const level of LEVELS) {
    const shots = best[level.id];
    if (typeof shots === 'number' && Number.isSafeInteger(shots) && shots > 0)
      progress.best[level.id] = shots;
    const rating = stars[level.id];
    if (
      raw.version === 2 &&
      typeof rating === 'number' &&
      Number.isInteger(rating) &&
      rating >= 1 &&
      rating <= 3
    )
      progress.stars[level.id] = rating;
    else if (progress.best[level.id]) progress.stars[level.id] = 1;
  }
  if (
    typeof raw.lastLevel === 'number' &&
    Number.isInteger(raw.lastLevel) &&
    isUnlocked(raw.lastLevel, progress)
  )
    progress.lastLevel = raw.lastLevel;
  return progress;
}
export function isUnlocked(index: number, progress: Progress): boolean {
  if (index < 0 || index >= LEVELS.length) return false;
  // Preserve already completed legacy stages even if the expanded route has gaps.
  return (
    index === 0 || !!progress.stars[LEVELS[index].id] || !!progress.stars[LEVELS[index - 1].id]
  );
}
export function nextPlayable(progress: Progress): number {
  return LEVELS.findIndex((level, i) => !progress.stars[level.id] && isUnlocked(i, progress));
}
export function earnedStars(level: LevelSpec, shots: number, seconds: number): number {
  return 1 + Number(shots <= level.parShots) + Number(seconds <= level.parTime);
}
export function completeStage(
  progress: Progress,
  level: LevelSpec,
  shots: number,
  stars: number,
): void {
  progress.best[level.id] = Math.min(progress.best[level.id] ?? Infinity, shots);
  progress.stars[level.id] = Math.max(
    progress.stars[level.id] ?? 0,
    Math.min(3, Math.max(1, stars)),
  );
}
export function chapterStars(progress: Progress, chapter: number): number {
  return LEVELS.filter((l) => l.chapter === chapter).reduce(
    (sum, l) => sum + (progress.stars[l.id] || 0),
    0,
  );
}
export function chapterLit(progress: Progress, chapter: number): boolean {
  const stages = LEVELS.filter((l) => l.chapter === chapter);
  return (
    stages.every((l) => !!progress.stars[l.id]) &&
    chapterStars(progress, chapter) >= chapterStarGoal(chapter)
  );
}
