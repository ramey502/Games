import { LevelSpec, objectiveBlocks } from './levels';
import { earnedStars } from './Campaign';
export type Phase = 'playing' | 'won' | 'failed';
/** Every accepted shot consumes one round; allow airborne balls to settle after the last. */
export class Round {
  phase: Phase = 'playing';
  shots = 0;
  failure: 'gift' | 'ammo' | null = null;
  private exhaustedFor = 0;
  get ammoLimit(): number {
    return this.level?.ammo ?? Infinity;
  }
  get remainingAmmo(): number {
    return Math.max(0, this.ammoLimit - this.shots);
  }
  elapsed = 0;
  cleared = new Set<string>();
  readonly total: number;
  readonly level?: LevelSpec;
  private targets?: Set<string>;
  private validIds?: Set<string>;
  private protectedIds = new Set<string>();
  private settling = 0;
  constructor(spec: number | LevelSpec) {
    if (typeof spec === 'number') this.total = spec;
    else {
      this.level = spec;
      this.targets = new Set(objectiveBlocks(spec).map((b) => b.id));
      this.validIds = new Set(spec.blocks.map((b) => b.id));
      this.total = this.targets.size;
      this.protectedIds = new Set(spec.blocks.filter((b) => b.protected).map((b) => b.id));
    }
  }
  get clearedCount(): number {
    // Creator's loose ES5 transform treats iterable spread as array concat.
    let count = 0;
    this.cleared.forEach((id) => {
      if (!this.targets || this.targets.has(id)) count++;
    });
    return count;
  }
  get stars(): number {
    return this.phase === 'won' && this.level
      ? earnedStars(this.level, this.shots, this.elapsed)
      : 0;
  }
  get canShoot(): boolean {
    return this.phase === 'playing' && this.remainingAmmo > 0;
  }
  fire(): boolean {
    if (!this.canShoot) return false;
    this.shots++;
    return true;
  }
  clear(id: string): boolean {
    if (
      this.cleared.has(id) ||
      this.phase !== 'playing' ||
      (this.validIds && !this.validIds.has(id))
    )
      return false;
    this.cleared.add(id);
    if (this.protectedIds.has(id)) {
      this.phase = 'failed';
      this.failure = 'gift';
    }
    return true;
  }
  tick(dt = 0): void {
    if (this.phase !== 'playing') return;
    if (this.shots > 0) this.elapsed += Math.max(0, dt);
    if (this.clearedCount >= this.total) {
      // Let the last collapse settle before judging a protected gift.
      this.settling += Math.max(0, dt);
      if (!this.protectedIds.size || this.settling >= 1.2) this.phase = 'won';
    }
    if (this.phase === 'playing' && this.remainingAmmo === 0) {
      this.exhaustedFor += Math.max(0, dt);
      if (this.exhaustedFor >= 8) {
        this.phase = 'failed';
        this.failure = 'ammo';
      }
    }
  }
}
