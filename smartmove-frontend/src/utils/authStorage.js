import { useState } from 'react';

export const AUTH_STORAGE_KEY = 'smartmove.auth';
export const AUTH_UNAUTHORISED_EVENT = 'smartmove:unauthorised';

export function readAuthSession() {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const raw = storage.getItem(AUTH_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      storage.removeItem(AUTH_STORAGE_KEY);
    }
  }
  return null;
}

export function writeAuthSession(session, remember = true) {
  const primary = remember ? window.localStorage : window.sessionStorage;
  const secondary = remember ? window.sessionStorage : window.localStorage;
  secondary.removeItem(AUTH_STORAGE_KEY);
  primary.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession() {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

export function useSessionState() {
  const [session, setSession] = useState(() => readAuthSession());
  return { session, setSession };
}
