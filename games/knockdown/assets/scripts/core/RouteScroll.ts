import { CHAPTER_SIZE } from './levels';
/** Cocos UI coordinates grow upward; positive finger motion advances the route. Gesture distance, not touch-down, determines node activation. */
export const ROUTE_STEP = 148;
export const CHAPTER_SPAN = CHAPTER_SIZE * ROUTE_STEP + 140;
export const routeDistance = (index: number): number =>
  Math.floor(index / CHAPTER_SIZE) * CHAPTER_SPAN + 190 + (index % CHAPTER_SIZE) * ROUTE_STEP;
export class RouteScroll {
  offset = 0;
  velocity = 0;
  private startX = 0;
  private startY = 0;
  private startOffset = 0;
  private lastY = 0;
  private lastTime = 0;
  private held = false;
  private moved = false;
  constructor(readonly max: number) {}
  jump(value: number): void {
    this.offset = Math.max(0, Math.min(this.max, value));
    this.velocity = 0;
  }
  begin(x: number, y: number, time: number): void {
    this.held = true;
    this.moved = false;
    this.velocity = 0;
    this.startX = x;
    this.startY = this.lastY = y;
    this.startOffset = this.offset;
    this.lastTime = time;
  }
  move(x: number, y: number, time: number): void {
    if (!this.held) return;
    if (Math.hypot(x - this.startX, y - this.startY) > 12) this.moved = true;
    if (this.moved) {
      const dt = Math.max(0.016, Math.min(0.1, (time - this.lastTime) / 1000));
      this.offset = Math.max(0, Math.min(this.max, this.startOffset + y - this.startY));
      this.velocity = Math.max(-2800, Math.min(2800, (y - this.lastY) / dt));
    }
    this.lastY = y;
    this.lastTime = time;
  }
  end(time: number): boolean {
    const tap = this.held && !this.moved;
    this.held = false;
    if (tap || time - this.lastTime > 100) this.velocity = 0;
    return tap;
  }
  cancel(): void {
    this.held = false;
    this.velocity = 0;
    this.moved = false;
  }
  tick(dt: number): boolean {
    if (this.held || Math.abs(this.velocity) < 8) return false;
    const old = this.offset;
    this.offset = Math.max(0, Math.min(this.max, this.offset + this.velocity * Math.min(dt, 0.05)));
    this.velocity *= Math.exp(-7 * Math.min(dt, 0.05));
    if (this.offset === 0 || this.offset === this.max) this.velocity = 0;
    return old !== this.offset;
  }
}
