import { useCallback, useEffect, useState } from 'react';

const isBrowser = typeof window !== 'undefined';

let deferredPrompt = null;
const subscribers = new Set();

function notify() {
  subscribers.forEach((subscriber) => subscriber());
}

if (isBrowser) {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

function isStandaloneDisplay() {
  if (!isBrowser) return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.navigator.standalone === true
    );
  } catch {
    return false;
  }
}

function isIosDevice() {
  if (!isBrowser) return false;
  const userAgent = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(userAgent);
  const isIpadOs = window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return isIos || isIpadOs;
}

function isAndroidDevice() {
  if (!isBrowser) return false;
  return /Android/i.test(window.navigator.userAgent || '');
}

function computeState() {
  return {
    installed: isStandaloneDisplay(),
    canPrompt: Boolean(deferredPrompt),
    isIos: isIosDevice(),
    isAndroid: isAndroidDevice(),
  };
}

export function usePwaInstall() {
  const [state, setState] = useState(computeState);

  useEffect(() => {
    function sync() {
      setState(computeState());
    }

    subscribers.add(sync);

    let mediaQuery = null;
    try {
      mediaQuery = window.matchMedia('(display-mode: standalone)');
      if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', sync);
      else if (mediaQuery.addListener) mediaQuery.addListener(sync);
    } catch {
      mediaQuery = null;
    }

    window.addEventListener('pageshow', sync);

    return () => {
      subscribers.delete(sync);
      if (mediaQuery) {
        if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', sync);
        else if (mediaQuery.removeListener) mediaQuery.removeListener(sync);
      }
      window.removeEventListener('pageshow', sync);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return { outcome: 'unavailable' };
    const event = deferredPrompt;
    deferredPrompt = null;
    try {
      event.prompt();
      const choice = await event.userChoice;
      return { outcome: choice?.outcome || 'dismissed' };
    } catch {
      return { outcome: 'dismissed' };
    } finally {
      notify();
    }
  }, []);

  return { ...state, promptInstall };
}
