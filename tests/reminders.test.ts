import test from 'node:test';
import assert from 'node:assert/strict';
import { readSettings, reminderKey } from '../components/features/reminder-settings';

test('persist customized options and reminders separately for each account', () => {
  const settings = { reminders: [{ id:'abc', label: 'Hydrate', intervalSeconds: 180, enabled: true }],
    intervals: [{label:'3 min', seconds:180}] };
  const storage = new Map([[reminderKey(' A@example.test '), JSON.stringify(settings)]]);
  assert.deepEqual(readSettings(storage.get(reminderKey('a@example.test')) ?? null), settings);
  assert.notDeepEqual(readSettings(storage.get(reminderKey('b@example.test')) ?? null), settings);
});

test('reject malformed preferences or timer overflow', () => {
  assert.deepEqual(readSettings('unreadable'), readSettings(null));
  assert.deepEqual(readSettings(JSON.stringify({reminders: [{id:'a',label:'x',enabled:true,intervalSeconds:1e10}],intervals:[]})), readSettings(null));
});

import { advanceSchedule, enqueueAlerts } from '../components/features/reminder-schedule';

test('editing only one reminder preserves other deadlines and missed ticks do not drift', () => {
  const one = {id:'one', label:'First', enabled:true, intervalSeconds:60};
  const two = {...one, id:'two'};
  const first = advanceSchedule(new Map(), [one, two], 0);
  const items = [one, {...two,intervalSeconds:10}];
  const changed = advanceSchedule(first.deadlines, items, 50_000);
  assert.equal(changed.deadlines.get('one')?.at, 60_000);
  const next = advanceSchedule(changed.deadlines, items, 60_000);
  assert.deepEqual(next.due,items);
  const resumed = advanceSchedule(next.deadlines, items, 192_000);
  assert.deepEqual(resumed.due,items);
  assert.equal(resumed.deadlines.get('one')?.at,240_000);
  const disabled = advanceSchedule(resumed.deadlines, [{...one,enabled:false}, two], 194_000);
  assert.equal(disabled.deadlines.has('one'),false);
});

test('simultaneous popup and speech alerts stay in order with bounded repeats', () => {
  const first = {id:'one', label:'First', enabled:true, intervalSeconds:10};
  const second = {...first, id:'two'};
  const queue = enqueueAlerts([], [first, second]);
  assert.deepEqual(enqueueAlerts(queue, [first, second]),[first,second]);
  assert.deepEqual(enqueueAlerts(queue.slice(1),[first]),[second,first]);
});
