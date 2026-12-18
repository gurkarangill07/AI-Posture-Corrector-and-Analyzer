'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Clock, Power, Square } from 'lucide-react';
import { useAuth } from './auth-provider';
import { monitor } from '@/lib/posture/camera';
import { activities, type Activity } from '@/lib/posture/observations';
import { PendingSamples } from '@/lib/posture/sync';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function MonitorPage() {
  const { userEmail } = useAuth();
  return userEmail ? <LocalMonitor key={userEmail} email={userEmail} /> : null;
}

function LocalMonitor({ email }: { email: string }) {
  const [selected, setSelected] = useState<Activity | null>(null);
  const activity = useRef<Activity>('Studying');
  const video = useRef<HTMLVideoElement>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('Choose an activity to begin.');
  const [sync, setSync] = useState('');
  const [queue] = useState(() => new PendingSamples(email, setSync));
  const [clock, setClock] = useState('');

  useEffect(() => {
    function refresh() {
      setClock(new Date().toLocaleTimeString());
      void queue.send();
    }
    function leave() {
      cleanup.current?.();
      cleanup.current = null;
      setRunning(false);
      setStatus('Camera stopped.');
    }
    const timer = window.setInterval(refresh, 1000);
    window.addEventListener('pagehide', leave);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', leave);
      cleanup.current?.();
    };
  }, [queue]);

  function stop(message = 'Camera stopped.') {
    cleanup.current?.();
    cleanup.current = null;
    setRunning(false);
    setStatus(message);
  }
  function start() {
    if (!selected || !video.current || cleanup.current) return;
    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      !crypto.randomUUID
    ) {
      setStatus(
        'Camera tracking requires HTTPS or localhost and a modern browser.',
      );
      return;
    }
    if (window.AudioContext) {
      try {
        audio.current = new AudioContext();
        void audio.current.resume().catch(() => {});
      } catch {
        audio.current = null;
      }
    }
    setRunning(true);
    const release = monitor(video.current, {
      activity: () => activity.current,
      report: setStatus,
      emit: (o) => queue.add(o),
      stop,
      alert() {
        const ctx = audio.current;
        if (!ctx || ctx.state !== 'running') return;
        const tone = ctx.createOscillator(),
          volume = ctx.createGain();
        tone.frequency.value = 620;
        volume.gain.setValueAtTime(0.075, ctx.currentTime);
        volume.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        tone.connect(volume).connect(ctx.destination);
        tone.start();
        tone.stop(ctx.currentTime + 0.25);
      },
    });
    cleanup.current = () => {
      release();
      void audio.current?.close();
      audio.current = null;
    };
  }
  return (
    <section className="h-full overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h1 className="hud-title text-xl">Live Monitor</h1>
          <span className="flex items-center gap-2 text-sm text-[var(--accent)]">
            <Clock size={16} />
            {clock}
          </span>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card className="tech-card overflow-hidden p-4">
            <div className="relative aspect-[4/3] overflow-hidden rounded-sm border border-white/15 bg-black">
              <video
                ref={video}
                muted
                playsInline
                aria-label="Your camera preview"
                className="h-full w-full -scale-x-100 object-contain"
              />
              {!running && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-neutral-400">
                  <Camera size={36} />
                  Camera off
                </div>
              )}
            </div>
            <p
              role="status"
              className="mt-4 min-h-12 text-sm font-bold text-[var(--accent)]"
            >
              {status}
            </p>
          </Card>
          <Card className="tech-card p-5">
            <h2 className="hud-label mb-4">Activity mode</h2>
            <div className="mb-6 grid gap-2">
              {activities.map((mode) => (
                <Button
                  key={mode}
                  aria-pressed={mode === selected}
                  variant={mode === selected ? 'primary' : 'secondary'}
                  onClick={() => {
                    activity.current = mode;
                    setSelected(mode);
                    if (!running) setStatus('Ready to start.');
                  }}
                >
                  {mode}
                </Button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={start}
                disabled={running || !selected}
              >
                <Power className="mr-2" size={16} />
                Start
              </Button>
              <Button
                className="flex-1"
                variant="secondary"
                onClick={() => stop()}
                disabled={!running}
              >
                <Square className="mr-2" size={16} />
                Stop
              </Button>
            </div>
            <p className="mt-5 text-sm leading-6 text-neutral-300">
              Sit upright and face the camera to calibrate. Stop and restart to
              recalibrate. Keep this tab visible while tracking. Leaving Monitor
              stops the camera.
            </p>
            <p className="mt-3 text-xs leading-5 text-neutral-400">
              The detector downloads a model from Google. Your video stays on
              this device. Only activity, times, session identifiers and posture
              flags sync to your account.
            </p>
            {sync && (
              <div role="alert" className="mt-4 text-sm text-[var(--accent-3)]">
                {sync}{' '}
                <button
                  className="underline"
                  onClick={() => void queue.send(true)}
                >
                  Retry now
                </button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
}
