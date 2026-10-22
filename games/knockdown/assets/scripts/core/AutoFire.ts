/** Tap fires immediately; holding repeats, without blocking subsequent taps. */
export class AutoFire {
  private held = false;
  private elapsed = 0;
  constructor(readonly interval = 0.12) {}
  press(): boolean {
    if (this.held) return false;
    this.held = true;
    this.elapsed = 0;
    return true;
  }
  release(): void {
    this.held = false;
    this.elapsed = 0;
  }
  tick(dt: number): boolean {
    if (!this.held || !Number.isFinite(dt) || dt <= 0) return false;
    this.elapsed += dt;
    if (this.elapsed < this.interval) return false;
    // Emit at most one per frame; a stalled frame must not dump a burst of old shots.
    this.elapsed %= this.interval;
    return true;
  }
}
