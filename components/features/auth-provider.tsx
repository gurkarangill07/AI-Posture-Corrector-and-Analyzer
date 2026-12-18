'use client';

import {
  createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState
} from 'react';

type AuthContextType = {
  ready: boolean;
  isAuthenticated: boolean;
  userEmail: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const requestId = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const response = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!response.ok) throw new Error('Session unavailable');
      const { user } = await response.json();
      if (requestId.current !== id) return false;
      setUserEmail(user?.email ?? null);
      setUnavailable(false);
      setReady(true);
      return Boolean(user?.email);
    } catch {
      if (requestId.current === id) setUnavailable(true);
      return false;
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const check = () => { if (!document.hidden) void refresh(); };
    const bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel('sauron-auth') : null;
    if (bus) bus.onmessage = () => { void refresh(); };
    channel.current = bus;
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    const timer = window.setInterval(check, 60000);
    return () => {
      window.clearTimeout(initial);
      bus?.close();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, [refresh]);

  const login = async () => {
    if (!await refresh()) throw new Error('Unable to verify session. Allow cookies and retry.');
    channel.current?.postMessage('refresh');
  };

  const logout = async () => {
    const response = await fetch('/api/auth/logout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
    });
    if (!response.ok) throw new Error('Sign out failed');
    ++requestId.current;
    setUserEmail(null);
    channel.current?.postMessage('refresh');
  };

  if (unavailable && !ready) {
    return <button className="m-8" onClick={() => void refresh()}>Session unavailable. Retry</button>;
  }

  return (
    <AuthContext.Provider key={userEmail} value={{
      ready, isAuthenticated: Boolean(userEmail), userEmail, login, logout
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
