import type { HistoryRow } from '@/lib/db';

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Only send aggregate measurements to the model. Keep profile fields and
// individual session timestamps out of prompts, including legacy biographies.
export function summarize(history: HistoryRow[]) {
  let tracked = 0;
  let slouch = 0;
  let close = 0;
  for (const row of history) {
    tracked += (row.session_time_minutes ?? 0) * 60;
    slouch += row.bad_pos ?? 0;
    close += row.too_close_count ?? 0;
  }
  return {
    trackedSeconds: Math.round(tracked),
    badPostureSeconds: Math.round(slouch),
    tooCloseSeconds: Math.round(close),
  };
}

export function fallbackTip(metrics: ReturnType<typeof summarize>) {
  return metrics.tooCloseSeconds > metrics.badPostureSeconds
    ? 'Try increasing the text size so you can read comfortably without leaning toward the screen.'
    : 'Use a change of task as a cue to relax your shoulders and reset your sitting position.';
}
