import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  Calibration,
  Inactivity,
  MAX_GAP_MS,
  measure,
  Proximity,
  slouching,
  type Pose,
} from './detector';
import { Observations, type Activity, type Observation } from './observations';

// Google MediaPipe Pose Landmarker Lite, float16, version 1. Only the model
// is fetched from Google. Camera frames and landmarks stay in this tab.
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
class MissingWebGL extends Error {}
async function loadDetector(signal: AbortSignal) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  if (!context) throw new MissingWebGL();
  context.getExtension('WEBGL_lose_context')?.loseContext();
  const { FilesetResolver, PoseLandmarker } =
    await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks('/api/vision');
  const response = await fetch(MODEL, {
    signal,
    cache: 'force-cache',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('Pose model unavailable');
  const data = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  if (
    Array.from(hash, (v) => v.toString(16).padStart(2, '0')).join('') !==
    '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'
  )
    throw new Error('Pose model download failed verification');
  signal.throwIfAborted();
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: new Uint8Array(data) },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
}

type Callbacks = {
  activity: () => Activity;
  report: (message: string) => void;
  emit: (o: Observation) => void;
  stop: (error: string) => void;
  alert: () => void;
};

export function monitor(
  video: HTMLVideoElement,
  ui: Callbacks,
  createDetector = loadDetector,
) {
  const abort = new AbortController();
  let stream: MediaStream | undefined;
  let detector: PoseLandmarker | undefined;
  let timer: number | undefined;
  let lastTime = -1,
    lastValid = 0,
    lastAlert = 0;
  let baseline: Pose | null = null;
  const calibration = new Calibration();
  const near = new Proximity();
  const still = new Inactivity();
  const samples = new Observations(crypto.randomUUID(), ui.emit);
  const stop = () => {
    if (abort.signal.aborted) return;
    abort.abort();
    window.clearInterval(timer);
    stream?.getTracks().forEach((t) => t.stop());
    if (video.srcObject === stream) video.srcObject = null;
    detector?.close();
    samples.flush();
  };
  const fail = (error: string) => {
    if (!abort.signal.aborted) {
      stop();
      ui.stop(error);
    }
  };
  const tick = () => {
    if (!detector) return;
    try {
      const now = Date.now();
      const fresh =
        video.readyState >= 2 &&
        video.currentTime !== lastTime &&
        !document.hidden;
      if (!fresh && now - lastValid <= MAX_GAP_MS) return;
      if (now - lastValid > MAX_GAP_MS) calibration.add(null);
      const result = fresh
        ? detector.detectForVideo(video, performance.now())
        : null;
      const pose = measure(
        result?.landmarks[0] ?? [],
        video.videoWidth,
        video.videoHeight,
      );
      lastTime = video.currentTime;
      if (!pose) {
        calibration.add(null);
        samples.sample(now, null);
        still.check(now, null);
        if (baseline) near.check(now, null, baseline);
        ui.report('Paused · Face the camera with ears and shoulders visible');
        return;
      }
      lastValid = now;
      if (!baseline) {
        baseline = calibration.add(pose);
        ui.report(
          'Sit upright and hold still · Calibration ' +
            calibration.count +
            '/30',
        );
        return;
      }
      const badPosture = slouching(pose, baseline);
      const tooClose = near.check(now, pose, baseline);
      const inactive = still.check(now, pose);
      samples.sample(now, { activity: ui.activity(), badPosture, tooClose });
      const warning = tooClose
        ? 'Move back from the screen'
        : badPosture
          ? 'Reset your posture'
          : inactive
            ? 'Take a movement break'
            : '';
      ui.report(warning || 'Tracking · Good posture');
      if (warning && now - lastAlert >= 10000) {
        lastAlert = now;
        ui.alert();
      }
    } catch {
      fail('Tracking stopped. Restart the camera to recalibrate.');
    }
  };
  async function start() {
    let issue =
      'Could not load the pose model. Check your connection and try again.';
    try {
      ui.report('Loading pose detector…');
      const loaded = await createDetector(abort.signal);
      if (abort.signal.aborted) {
        loaded.close();
        return;
      }
      detector = loaded;
      ui.report('Waiting for camera permission…');
      issue =
        'Unable to open the camera. Check permissions and close other camera apps.';
      const acquired = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      if (abort.signal.aborted) {
        acquired.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = acquired;
      for (const track of stream.getTracks())
        track.onended = () => fail('Camera disconnected.');
      video.srcObject = stream;
      await video.play();
      if (!abort.signal.aborted) timer = window.setInterval(tick, 125);
    } catch (error) {
      fail(
        error instanceof MissingWebGL
          ? 'WebGL is unavailable. Enable graphics acceleration or use a WebGL-compatible browser.'
          : issue,
      );
    }
  }
  void start();
  return stop;
}
