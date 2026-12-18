import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PendingSamples } from '../lib/posture/sync';
test('offline and HTTP failures retain samples for the same account until acknowledged', async (t) => {
  const store: Record<string, string> = {};
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: Object.defineProperties(store, {
      setItem: {
        value: (k: string, v: string) => {
          store[k] = v;
        },
      },
      removeItem: {
        value: (k: string) => {
          delete store[k];
        },
      },
      getItem: { value: (k: string) => store[k] },
    }),
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'localStorage'));
  const a = 'a@example.test';
  const event = {
    sessionId: 'r',
    eventId: 'x',
    startMs: 1000,
    endMs: 1200,
    activity: 'Studying',
    badPosture: false,
    tooClose: false,
  } as const;
  let success = false;
  let reject = false;
  const f = t.mock.method(
    globalThis,
    'fetch',
    async (_url: string, init: RequestInit) => {
      assert.equal(
        (init.headers as Record<string, string>)['X-Monitor-Email'],
        a,
      );
      assert.deepEqual(JSON.parse(String(init.body)), event);
      return Response.json(
        { ok: success },
        { status: reject ? 409 : success ? 200 : 500 },
      );
    },
  );
  const queue = new PendingSamples(a, () => {});
  queue.add(event);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new PendingSamples('b@example.test', () => {}).send();
  assert.equal(f.mock.callCount(), 1);
  assert.equal(Object.keys(store).length, 1);
  success = true;
  await new PendingSamples(a, () => {}).send();
  assert.equal(Object.keys(store).length, 0);
  reject = true;
  let status = '';
  const rejected = new PendingSamples(a, (s) => {
    status = s;
  });
  rejected.add(event);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await rejected.send();
  assert.match(status, /1 sample/);
  assert.equal(f.mock.callCount(), 3);
  assert.equal(Object.keys(store).length, 0);
});
