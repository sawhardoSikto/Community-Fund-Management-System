'use client';

import { useEffect, useEffectEvent, useMemo, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { dashboardPath } from './constants';

function subscribe(onChange) {
  window.addEventListener('userChanged', onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener('userChanged', onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readSession() {
  return localStorage.getItem('user') || '';
}

export function useSession() {
  const raw = useSyncExternalStore(subscribe, readSession, () => null);
  return useMemo(() => {
    if (raw === null) return undefined; // Still hydrating
    try {
      return JSON.parse(raw) || null;
    } catch {
      return null;
    }
  }, [raw]);
}

export function usePortalPage(roles, load, redirectToDashboard = false) {
  const user = useSession();
  const router = useRouter();
  const allowed = !!user && (!roles || roles.includes(user.role));
  const initialize = useEffectEvent(() => load?.());
  const role = user?.role;
  const ready = user !== undefined;
  useEffect(() => {
    if (!ready) return;
    if (!allowed) {
      router.replace(redirectToDashboard && role ? dashboardPath(role) : '/login');
      return;
    }
    initialize();
  }, [ready, allowed, role, user?.id, router, redirectToDashboard]);
  return allowed ? user : null;
}

// Pause polling in background tabs and avoid overlapping requests on slow connections.
export function useVisiblePoll(callback, delay, enabled, immediate = false) {
  const poll = useEffectEvent(callback);
  useEffect(() => {
    if (!enabled) return;
    let running = false;
    let timeout;
    const controller = new AbortController();
    const schedule = () => {
      if (!controller.signal.aborted && !document.hidden) timeout = setTimeout(refresh, delay);
    };
    async function refresh() {
      clearTimeout(timeout);
      if (running || document.hidden) return;
      running = true;
      try {
        await poll(controller.signal);
      } finally {
        running = false;
        schedule();
      }
    }
    if (immediate) refresh();
    else schedule();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [delay, enabled, immediate]);
}
