export type Landmark = { x: number; y: number; visibility?: number };
export type Pose = {
  width: number;
  x: number;
  y: number;
  tilt: number;
  neck: number;
  lean: number;
};

// Face-on webcam. Work in image pixels so aspect ratio cannot bias the tilt.
export function measure(points: Landmark[], w: number, h: number): Pose | null {
  const upper = [7, 8, 11, 12].map((i) => points[i]);
  if (
    !w ||
    !h ||
    upper.some(
      (p) =>
        !p ||
        !(
          p.x > 0 &&
          p.x < 1 &&
          p.y > 0 &&
          p.y < 1 &&
          (p.visibility ?? 0) >= 0.65
        ),
    )
  )
    return null;
  const [a, b, l, r] = upper;
  const width = Math.abs(l.x - r.x) * w;
  if (width < w * 0.12) return null;
  const x = ((l.x + r.x) * w) / 2,
    y = ((l.y + r.y) * h) / 2;
  const neck = (y - ((a.y + b.y) * h) / 2) / width;
  if (neck <= 0) return null;
  return {
    width,
    x,
    y,
    neck,
    lean: (((a.x + b.x) * w) / 2 - x) / width,
    tilt: ((l.y - r.y) * h) / width,
  };
}

export class Calibration {
  private samples: Pose[] = [];
  get count() {
    return this.samples.length;
  }
  add(pose: Pose | null) {
    const first = this.samples[0];
    if (
      !pose ||
      Math.abs(pose.tilt) > 0.1 ||
      Math.abs(pose.lean) > 0.17 ||
      (first &&
        (Math.abs(pose.width / first.width - 1) > 0.08 ||
          Math.abs(pose.neck - first.neck) > 0.06 ||
          Math.hypot(pose.x - first.x, pose.y - first.y) > first.width * 0.08))
    ) {
      this.samples = [];
      return null;
    }
    this.samples.push(pose);
    if (this.samples.length < 30) return null;
    const base = { ...pose };
    for (const key of Object.keys(base) as (keyof Pose)[]) {
      base[key] =
        this.samples.reduce((sum, p) => sum + p[key], 0) / this.samples.length;
    }
    return base;
  }
}

export function slouching(pose: Pose, base: Pose) {
  return (
    Math.abs(pose.tilt - base.tilt) > 0.09 ||
    Math.abs(pose.lean - base.lean) > 0.12 ||
    pose.neck < base.neck * 0.82
  );
}

// Consecutive visible frames only. Lack of data breaks the hold.
export const MAX_GAP_MS = 750;
export class ContinuousHold {
  private since = 0;
  private last: number | null = null;
  constructor(private duration: number) {}
  check(now: number, condition: boolean) {
    if (!condition) {
      this.last = null;
      return false;
    }
    if (this.last === null || now - this.last > MAX_GAP_MS || now < this.last)
      this.since = now;
    this.last = now;
    return now - this.since >= this.duration;
  }
}
export class Proximity {
  private hold = new ContinuousHold(3000);
  check(now: number, p: Pose | null, baseline: Pose) {
    return this.hold.check(now, !!p && p.width > baseline.width * 1.25);
  }
}
export class Inactivity {
  private hold = new ContinuousHold(900000);
  private anchor?: Pose;
  check(now: number, p: Pose | null) {
    const a = this.anchor;
    if (!p || !a || Math.hypot(a.x - p.x, a.y - p.y) > a.width * 0.03) {
      this.anchor = p ?? undefined;
      this.hold.check(now, false);
    }
    return this.hold.check(now, !!p);
  }
}
