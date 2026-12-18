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
