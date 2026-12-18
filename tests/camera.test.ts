import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monitor } from '../lib/posture/camera';
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
test('stopping while camera permission is pending releases late tracks without recording', async (t) => {
  let closed = 0,
    stopped = 0;
  const loader = async () =>
    ({ close: () => closed++ }) as unknown as PoseLandmarker;
  const ui = {
    activity: () => 'Studying' as const,
    report: () => {},
    emit: () => assert.fail(),
    stop: () => assert.fail(),
    alert: () => {},
  };
  const fake = { getTracks: () => [{ stop: () => stopped++ }] };
  let grant!: (stream: typeof fake) => void;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { clearInterval },
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: () =>
        new Promise((resolve) => {
          grant = resolve;
        }),
    },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(navigator, 'mediaDevices');
  });
  const stop = monitor({} as HTMLVideoElement, ui, loader);
  await Promise.resolve();
  stop();
  stop();
  grant(fake);
  await Promise.resolve();
  assert.equal(closed, 1);
  assert.equal(stopped, 1);
});
test('no WebGL reports an actionable error without asking for camera permission', async (t) => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { clearInterval },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => null }) },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'document');
  });
  const result = await new Promise<string>((resolve) => {
    monitor({} as HTMLVideoElement, {
      activity: () => 'Studying',
      report: () => {},
      emit: () => assert.fail(),
      stop: resolve,
      alert: () => {},
    });
  });
  assert.match(result, /WebGL is unavailable/);
});
