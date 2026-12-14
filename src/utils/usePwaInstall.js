import { useState, useEffect, useCallback } from 'react';

let deferredInstallPrompt = null;
const listeners = new Set();

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyListeners();
  });
}

export function usePwaInstall() {
  const [standalone, setStandalone] = useState(isStandaloneMode);
  const [hasPrompt, setHasPrompt] = useState(() => Boolean(deferredInstallPrompt));

  useEffect(() => {
    const syncState = () => {
      setStandalone(isStandaloneMode());
      setHasPrompt(Boolean(deferredInstallPrompt));
    };

    listeners.add(syncState);
    syncState();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => syncState();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onDisplayModeChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(onDisplayModeChange);
    }

    return () => {
      listeners.delete(syncState);
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', onDisplayModeChange);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(onDisplayModeChange);
      }
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredInstallPrompt) return { outcome: 'unavailable' };
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    notifyListeners();

    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    return choice;
  }, []);

  return {
    canInstall: hasPrompt && !standalone,
    promptInstall,
  };
}
