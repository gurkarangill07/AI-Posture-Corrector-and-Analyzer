import { MAX_GAP_MS } from './detector';

export const activities = ['Studying', 'Browsing', 'Multimedia'] as const;
export type Activity = (typeof activities)[number];
export type Frame = {
  activity: Activity;
  badPosture: boolean;
  tooClose: boolean;
};
export type Observation = Frame & {
  sessionId: string;
  eventId: string;
  startMs: number;
  endMs: number;
};

// Each adjacent pair of valid frames accounts for exactly one interval.
// Pause at the last visible frame whenever an observation is missing.
export class Observations {
  private previous?: Frame;
  private startMs = 0;
  private endMs = 0;
  constructor(
    private sessionId: string,
    private emit: (o: Observation) => void,
  ) {}
  flush() {
    const { previous, startMs, endMs } = this;
    if (previous && endMs > startMs)
      this.emit({
        ...previous,
        sessionId: this.sessionId,
        eventId: crypto.randomUUID(),
        startMs,
        endMs,
      });
    this.previous = undefined;
  }
  sample(now: number, frame: Frame | null) {
    if (!frame || now <= this.endMs || now - this.endMs > MAX_GAP_MS)
      this.flush();
    if (!frame) return;
    if (this.previous) {
      this.endMs = now;
      if (
        this.previous.badPosture !== frame.badPosture ||
        this.previous.tooClose !== frame.tooClose ||
        this.previous.activity !== frame.activity ||
        now - this.startMs >= 2000
      )
        this.flush();
    }
    if (!this.previous) {
      this.startMs = now;
      this.endMs = now;
      this.previous = frame;
    }
  }
}
