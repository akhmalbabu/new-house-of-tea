import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  playOrderAlertChime,
  requestOrderNotificationPermission,
  showIncomingOrderNotification,
  unlockOrderAlertAudio,
} from './orderAlertSound';

const SOUND_PREF_KEY = 'nhot_pos_sound_enabled';
const REMINDER_INTERVAL_MS = 15000;

function readSoundPref() {
  try {
    const raw = localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function writeSoundPref(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(Boolean(enabled)));
  } catch {
    // Ignore storage quota/access errors.
  }
}

function getOrderKey(order) {
  return order.firestoreId || order.orderId;
}

export function useIncomingOrderAlert({
  orders = [],
  isOrdersReady = true,
  isActive = false,
  currency = 'DHS',
}) {
  const [soundEnabled, setSoundEnabled] = useState(readSoundPref);
  const seenOrderIdsRef = useRef(new Set());
  const hasBaselineRef = useRef(false);
  const baseTitleRef = useRef(
    typeof document !== 'undefined' ? document.title : 'New House of Tea Cafeteria'
  );

  const pendingCustomerOrders = useMemo(
    () => orders.filter((o) => o.source === 'customer' && o.status === 'Pending'),
    [orders]
  );

  // Unlock Web Audio on the first user interaction inside the active portal.
  useEffect(() => {
    if (!isActive) return undefined;
    const handleGesture = () => {
      unlockOrderAlertAudio();
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  }, [isActive]);

  // Reset seen tracking when portal signs out or orders reset.
  useEffect(() => {
    if (!isActive || !isOrdersReady) {
      hasBaselineRef.current = false;
      seenOrderIdsRef.current.clear();
    }
  }, [isActive, isOrdersReady]);

  // Detect genuinely new customer Pending orders (skipping initial snapshot backfill).
  useEffect(() => {
    if (!isActive || !isOrdersReady) return;

    if (!hasBaselineRef.current) {
      hasBaselineRef.current = true;
      orders.forEach((order) => {
        seenOrderIdsRef.current.add(getOrderKey(order));
      });
      return;
    }

    const newlyArrived = [];
    orders.forEach((order) => {
      const key = getOrderKey(order);
      if (!seenOrderIdsRef.current.has(key)) {
        seenOrderIdsRef.current.add(key);
        if (order.source === 'customer' && order.status === 'Pending') {
          newlyArrived.push(order);
        }
      }
    });

    if (newlyArrived.length > 0) {
      if (soundEnabled) {
        playOrderAlertChime();
      }
      showIncomingOrderNotification(newlyArrived[0], currency);
    }
  }, [orders, isOrdersReady, isActive, soundEnabled, currency]);

  // Repeat reminder chime every 15 seconds while any customer order remains Pending.
  useEffect(() => {
    if (!isActive || !soundEnabled || pendingCustomerOrders.length === 0) {
      return undefined;
    }
    const intervalId = setInterval(() => {
      playOrderAlertChime();
    }, REMINDER_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [isActive, soundEnabled, pendingCustomerOrders.length]);

  // Flash browser tab title while online customer orders are awaiting acceptance.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    if (!isActive || pendingCustomerOrders.length === 0) {
      document.title = baseTitleRef.current;
      return undefined;
    }

    const count = pendingCustomerOrders.length;
    const alertTitle = `(${count}) 🔔 NEW ORDER! | New House of Tea`;
    const altTitle = `⚠️ ACCEPT ONLINE ORDER (${count}) | New House of Tea`;
    let showAlert = true;
    document.title = alertTitle;

    const flashId = setInterval(() => {
      showAlert = !showAlert;
      document.title = showAlert ? alertTitle : altTitle;
    }, 1000);

    return () => {
      clearInterval(flashId);
      document.title = baseTitleRef.current;
    };
  }, [isActive, pendingCustomerOrders.length]);

  const toggleSound = useCallback(() => {
    unlockOrderAlertAudio();
    requestOrderNotificationPermission();
    setSoundEnabled((prev) => {
      const next = !prev;
      writeSoundPref(next);
      return next;
    });
  }, []);

  const testSound = useCallback(() => {
    unlockOrderAlertAudio();
    requestOrderNotificationPermission();
    playOrderAlertChime();
  }, []);

  return {
    soundEnabled,
    toggleSound,
    testSound,
    pendingCustomerOrders,
  };
}
