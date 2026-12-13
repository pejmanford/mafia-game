/**
 * A drift-free countdown timer.
 * setInterval alone accumulates error; this recomputes from a deadline.
 */
export class GameTimer {
  private handle: ReturnType<typeof setInterval> | null = null;
  private deadline = 0;
  private remaining = 0;
  private onTick: ((remaining: number) => void) | null = null;
  private onComplete: (() => void) | null = null;
  private fired = false;

  start(
    seconds: number,
    onTick: (remaining: number) => void,
    onComplete: () => void
  ): void {
    this.stop();

    this.remaining = Math.max(0, Math.ceil(seconds));
    this.deadline = Date.now() + this.remaining * 1000;
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.fired = false;

    onTick(this.remaining);

    if (this.remaining <= 0) {
      this.fireComplete();

      return;
    }

    this.handle = setInterval(() => {
      this.remaining = Math.max(
        0,
        Math.ceil((this.deadline - Date.now()) / 1000)
      );

      this.onTick?.(this.remaining);

      if (this.remaining <= 0) {
        this.stop();
        this.fireComplete();
      }
    }, 250);
  }

  /** Adds time to the running countdown (used by "extend phase"). */
  extend(seconds: number): number {
    if (!this.handle) return this.remaining;

    this.deadline += seconds * 1000;
    this.remaining = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));

    return this.remaining;
  }

  private fireComplete(): void {
    if (this.fired) return;

    this.fired = true;
    this.onComplete?.();
  }

  stop(): void {
    if (this.handle) {
      clearInterval(this.handle);
      this.handle = null;
    }
  }

  getRemaining(): number {
    if (!this.handle) return this.remaining;

    return Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
  }

  isRunning(): boolean {
    return this.handle !== null;
  }
}
