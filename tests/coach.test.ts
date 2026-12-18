import test from "node:test";
import assert from "node:assert/strict";
import { summarize, fallbackTip } from "../app/api/coach/metrics";

test("recommendations use only aggregate seconds and omit identifying details", () => {
  const row = { session_id: 88, user_id: 12, start_date: null, end_date: null,
    topic: "private text", session_time_minutes: 0.5, bad_pos: 3.5, too_close_count: 5 };
  const totals = summarize([row, row]);
  assert.deepEqual(totals, { trackedSeconds: 60, badPostureSeconds: 7, tooCloseSeconds: 10 });
  assert.match(fallbackTip(totals), /screen/);
});
