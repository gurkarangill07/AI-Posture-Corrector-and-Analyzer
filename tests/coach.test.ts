import test from "node:test";
import assert from "node:assert/strict";
import { summarize, fallbackTip } from "../app/api/coach/metrics";

test("recommendations use only aggregate seconds and omit identifying details", () => {
  const row = { session_id: '88', user_id: 12, start_date: null, end_date: null,
    topic: "private text", session_time_minutes: 0.5, bad_pos: 3.5, too_close_count: 5 };
  const totals = summarize([row, row]);
  assert.deepEqual(totals, { trackedSeconds: 60, badPostureSeconds: 7, tooCloseSeconds: 10 });
  assert.match(fallbackTip(totals), /screen/);
});

import { weeklyAdvice, weeklyKey } from "../app/api/coach/recommendation/cache";
import { WEEK_MS } from "../app/api/coach/metrics";

test("retry after an outage and invalidate legacy advice even with no new observations", async () => {
  const legacy = {id: 1, user_id: 2, user_identifier: "a", recommendation: "legacy", model: "model",
    generated_at: new Date(0), source_latest_data_at: new Date(0)};
  let calls = 0;
  async function generate() {
    if (++calls === 1) throw Error("offline");
    return "recovered";
  }
  assert.deepEqual(await weeklyAdvice(legacy, "model", generate, "tip", 1), { source:"fallback", text:"tip" });
  assert.deepEqual(await weeklyAdvice(legacy, "model", generate, "tip", 2), { source:"generated", text:"recovered" });
  const saved = {...legacy, model: weeklyKey("model"), recommendation:"recovered"};
  assert.equal((await weeklyAdvice(saved, "model", generate, "tip", WEEK_MS-1)).source,"cached");
  assert.equal((await weeklyAdvice(saved, "model", generate, "tip", WEEK_MS)).source,"generated");
  assert.equal(calls,3);
});

import { conversation } from "../app/api/coach/conversation";

test("preserve chronological follow-ups, skip outages and bound context", () => {
  const chat = Array.from({length:9},(_,i)=>({ question: "Q"+i, answer:"A"+i, used_fallback:i===8 }));
  const messages = conversation("Continue",chat,[]);
  assert.equal(messages.length,14);
  assert.match(messages[0].content,/no monitoring data/);
  assert.equal(messages[1].content,"Q2");
  assert.deepEqual(messages.slice(-2),[{role:"assistant",content:"A7"},{role:"user",content:"Continue"}]);
});
