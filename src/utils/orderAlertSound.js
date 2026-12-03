let sharedAudioContext = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

export function unlockOrderAlertAudio() {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore unlock errors on restricted devices.
  }
  return true;
}

function scheduleBellTone(ctx, destination, freq, startOffset, duration, peakGain = 0.42) {
  const startTime = ctx.currentTime + startOffset;

  const oscMain = ctx.createOscillator();
  const oscHarmonic = ctx.createOscillator();
  const gainNode = ctx.createGain();
  const harmonicGain = ctx.createGain();

  oscMain.type = 'triangle';
  oscMain.frequency.setValueAtTime(freq, startTime);

  oscHarmonic.type = 'sine';
  oscHarmonic.frequency.setValueAtTime(freq * 2, startTime);

  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  harmonicGain.gain.setValueAtTime(0.28, startTime);

  oscMain.connect(gainNode);
  oscHarmonic.connect(harmonicGain);
  harmonicGain.connect(gainNode);
  gainNode.connect(destination);

  oscMain.start(startTime);
  oscHarmonic.start(startTime);
  oscMain.stop(startTime + duration + 0.02);
  oscHarmonic.stop(startTime + duration + 0.02);
}

export function playOrderAlertChime() {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  try {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.connect(ctx.destination);

    // Ascending 4-note POS chime (C5 -> E5 -> G5 -> C6) + crisp second C6 ding
    scheduleBellTone(ctx, compressor, 523.25, 0.0, 0.24, 0.42);
    scheduleBellTone(ctx, compressor, 659.25, 0.11, 0.26, 0.44);
    scheduleBellTone(ctx, compressor, 783.99, 0.22, 0.28, 0.46);
    scheduleBellTone(ctx, compressor, 1046.5, 0.34, 0.45, 0.5);
    scheduleBellTone(ctx, compressor, 1046.5, 0.62, 0.52, 0.48);
  } catch {
    // Keep POS usable if audio playback is blocked.
  }
}

export function requestOrderNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    try {
      Notification.requestPermission().catch(() => {});
    } catch {
      // Ignore browsers requiring callback-based API.
    }
  }
}

export function showIncomingOrderNotification(order, currency = 'DHS') {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted' || !order) return;
  try {
    const notification = new Notification(`New Online Order #${order.orderId}`, {
      body: `${order.customerName || 'Customer'} • ${order.orderType || 'Delivery'} • ${order.total} ${currency}`,
      icon: '/icon-192.png',
      tag: `nhot-order-${order.firestoreId || order.orderId}`,
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch {
    // Ignore notification restrictions in standalone/headless environments.
  }
}
