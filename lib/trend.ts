export function trendPoint(sample: { affectedSeconds: number; trackedSeconds: number }) {
  if (!sample.trackedSeconds) return null;
  return Math.round((1000 * sample.affectedSeconds) / sample.trackedSeconds) / 10;
}
export function duration(seconds: number) {
  if (seconds < 1 && seconds > 0) return '<1s';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600),
    m = Math.floor(total / 60) % 60;
  return [h && h + 'h', m && m + 'm', !h && (total % 60 || !m) && (total % 60) + 's']
    .filter(Boolean)
    .join(' ');
}
