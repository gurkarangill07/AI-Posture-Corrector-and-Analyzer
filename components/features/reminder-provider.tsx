'use client';

import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from './auth-provider';
import { Button } from '@/components/ui/button';
import { readSettings, reminderKey, type IntervalOption } from './reminder-settings';
import { advanceSchedule, enqueueAlerts, type Deadlines } from './reminder-schedule';
import type { ReminderItem } from '@/types/app';

type Preferences = {
  reminders: ReminderItem[];
  setReminders: Dispatch<SetStateAction<ReminderItem[]>>;
  customIntervalOptions: IntervalOption[];
  setCustomIntervalOptions: Dispatch<SetStateAction<IntervalOption[]>>;
  storageError: boolean;
};

const ReminderContext = createContext<Preferences | null>(null);

export function useReminders() {
  const value = useContext(ReminderContext);
  if (!value) throw new Error('Reminder settings require a signed-in account.');
  return value;
}

export function ReminderProvider({children}: {children: ReactNode}) {
  const { userEmail, ready } = useAuth();
  if (!ready || !userEmail) return children;
  const storageKey = reminderKey(userEmail);
  return <AccountReminders key={storageKey} storageKey={storageKey}>{children}</AccountReminders>;
}

function AccountReminders({storageKey, children}: {storageKey: string; children: ReactNode}) {
  const [initial] = useState(() => {
    try { return readSettings(window.localStorage.getItem(storageKey)); }
    catch { return readSettings(null); }
  });
  const [reminders, setReminders] = useState(initial.reminders);
  const [customIntervalOptions, setCustomIntervalOptions] = useState(initial.intervals);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ reminders, intervals: customIntervalOptions }));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [storageKey, reminders, customIntervalOptions]);

  const [alerts, setAlerts] = useState<ReminderItem[]>([]);
  const active = alerts[0];
  const deadlines = useRef<Deadlines>(new Map());

  useEffect(() => {
    const tick = () => {
      const update = advanceSchedule(deadlines.current, reminders, Date.now());
      deadlines.current = update.deadlines;
      if (update.due.length) setAlerts(queue => enqueueAlerts(queue, update.due));
    };
    tick();
    const handle = window.setInterval(tick, 1000);
    return () => window.clearInterval(handle);
  }, [reminders]);

  useEffect(() => {
    if (!active) return;
    const timeout = window.setTimeout(() => {
      setAlerts(queue => queue[0] === active ? queue.slice(1) : queue);
    }, 8000);
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('SAURON Reminder', { body: active.label });
      }
    } catch {
      // Some mobile browsers only support notifications through a service worker.
    }
    if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(`Reminder: ${active.label}`));
    }
    return () => window.clearTimeout(timeout);
  }, [active]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  return (
    <ReminderContext.Provider value={{ reminders, setReminders, customIntervalOptions, setCustomIntervalOptions, storageError }}>
      {children}
      <AnimatePresence>
        {active ? (
          <motion.div
            role="alert"
            key={active.id}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 px-5 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="tech-card relative w-full max-w-xl overflow-hidden rounded-sm border border-[var(--accent)] bg-black/85 p-6 text-center shadow-[0_0_24px_rgba(0,255,65,0.25)]"
              initial={{ scale: 0.96, y: 8, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.96, y: 8, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="pointer-events-none absolute inset-0 opacity-35">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(0,255,65,0.15),transparent_45%)]" />
                <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent,transparent_15px,rgba(255,255,255,0.03)_16px)]" />
              </div>

              <div className="relative">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--accent)]">Reminder Alert</p>
                <p className="mt-3 text-2xl font-semibold text-[var(--text)]">{active.label}</p>
                <p className="mt-2 text-sm font-mono uppercase tracking-[0.12em] text-[var(--text-soft)]">
                  Take a quick action now and keep your posture healthy.
                </p>
                <div className="mt-6">
                  <Button onClick={() => setAlerts(queue => queue.slice(1))}>Dismiss</Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ReminderContext.Provider>
  );
}
