export class GameTimer {
  private timer: ReturnType<typeof setInterval> | null = null;
  private remainingSeconds = 0;

  start(
    seconds: number,
    onTick: (remaining: number) => void,
    onComplete: () => void
  ) {
    this.stop();

    this.remainingSeconds = Math.max(0, Math.floor(seconds));

    onTick(this.remainingSeconds);

    if (this.remainingSeconds <= 0) {
      onComplete();
      return;
    }

    this.timer = setInterval(() => {
      this.remainingSeconds--;

      onTick(this.remainingSeconds);

      if (this.remainingSeconds <= 0) {
        this.stop();
        onComplete();
      }
    }, 1000);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getRemainingSeconds() {
    return this.remainingSeconds;
  }

  isRunning() {
    return this.timer !== null;
  }
}