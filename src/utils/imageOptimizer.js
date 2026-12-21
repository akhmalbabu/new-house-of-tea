export const MAX_FIRESTORE_IMAGE_CHARS = 480_000;

export const IMAGE_UPLOAD_PRESETS = {
  specialOffer: {
    maxWidth: 800,
    maxHeight: 800,
    squareFit: true,
    targetMaxBytes: 180 * 1024,
    minQuality: 0.6,
    frameBackground: '#0B0B0D',
  },
  menuItem: {
    maxWidth: 600,
    maxHeight: 600,
    squareFit: false,
    targetMaxBytes: 60 * 1024,
    minQuality: 0.6,
    frameBackground: '#0B0B0D',
  },
  banner: {
    maxWidth: 600,
    maxHeight: 600,
    squareFit: false,
    targetMaxBytes: 60 * 1024,
    minQuality: 0.6,
    frameBackground: '#0B0B0D',
  },
};

export function isSupportedImageFile(file) {
  if (!file) return false;
  if (typeof file.type === 'string' && file.type.startsWith('image/')) {
    return true;
  }
  return /\.(?:png|jpe?g|webp|gif|bmp|avif)$/i.test(String(file.name || ''));
}

export function computeContainPlacement(
  srcWidth,
  srcHeight,
  maxWidth = 600,
  maxHeight = 600,
  squareFit = false
) {
  const safeSrcW = Math.max(1, Number(srcWidth) || 1);
  const safeSrcH = Math.max(1, Number(srcHeight) || 1);
  const capW = Math.max(1, Number(maxWidth) || 600);
  const capH = Math.max(1, Number(maxHeight) || 600);

  if (squareFit) {
    const side = Math.min(capW, capH, Math.max(safeSrcW, safeSrcH));
    const scale = Math.min(side / safeSrcW, side / safeSrcH);
    const drawWidth = Math.max(1, Math.round(safeSrcW * scale));
    const drawHeight = Math.max(1, Math.round(safeSrcH * scale));
    return {
      canvasWidth: side,
      canvasHeight: side,
      drawWidth,
      drawHeight,
      offsetX: Math.round((side - drawWidth) / 2),
      offsetY: Math.round((side - drawHeight) / 2),
    };
  }

  const scale = Math.min(1, capW / safeSrcW, capH / safeSrcH);
  const canvasWidth = Math.max(1, Math.round(safeSrcW * scale));
  const canvasHeight = Math.max(1, Math.round(safeSrcH * scale));
  return {
    canvasWidth,
    canvasHeight,
    drawWidth: canvasWidth,
    drawHeight: canvasHeight,
    offsetX: 0,
    offsetY: 0,
  };
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    if (typeof canvas?.toBlob === 'function') {
      canvas.toBlob((blob) => resolve(blob || null), mimeType, quality);
    } else {
      resolve(null);
    }
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not encode converted image.'));
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unexpected image encoding result.'));
      }
    };
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const useObjectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
    if (useObjectUrl) {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Selected file could not be decoded as an image.'));
      };
      img.src = objectUrl;
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Could not read image contents.'));
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildQualitySteps(minQuality = 0.6) {
  const floor = Math.max(0.4, Math.min(0.85, Number(minQuality) || 0.6));
  const candidates = [0.85, 0.78, 0.7, 0.64, floor];
  return [...new Set(candidates.filter((q) => q >= floor - 0.001))];
}

async function encodeCanvasWithTarget(canvas, targetMaxBytes, minQuality) {
  const qualities = buildQualitySteps(minQuality);
  let targetMime = 'image/webp';
  let fallbackUsed = false;

  let probe = await canvasToBlob(canvas, 'image/webp', qualities[0]);
  if (!probe || probe.type !== 'image/webp') {
    targetMime = 'image/jpeg';
    fallbackUsed = true;
    probe = await canvasToBlob(canvas, 'image/jpeg', qualities[0]);
  }

  if (!probe) {
    throw new Error('Browser canvas image export failed.');
  }

  if (probe.size <= targetMaxBytes) {
    return { blob: probe, fallbackUsed };
  }

  let bestBlob = probe;
  for (let i = 1; i < qualities.length; i += 1) {
    const attempt = await canvasToBlob(canvas, targetMime, qualities[i]);
    if (!attempt) continue;
    bestBlob = attempt;
    if (attempt.size <= targetMaxBytes) {
      return { blob: attempt, fallbackUsed };
    }
  }

  return { blob: bestBlob, fallbackUsed };
}

export async function optimizeImageFile(file, options = IMAGE_UPLOAD_PRESETS.menuItem) {
  if (!isSupportedImageFile(file)) {
    throw new Error('Please choose a PNG, JPG, JPEG, or WebP image file.');
  }

  const maxWidth = Number(options?.maxWidth || 600);
  const maxHeight = Number(options?.maxHeight || 600);
  const squareFit = Boolean(options?.squareFit);
  const targetMaxBytes = Number(options?.targetMaxBytes || 60 * 1024);
  const minQuality = Number(options?.minQuality ?? 0.6);
  const frameBackground = String(options?.frameBackground || '#0B0B0D');

  const img = await loadImageElement(file);
  const scalePasses = [1, 0.85, 0.72, 0.58];
  let finalResult = null;

  for (const passScale of scalePasses) {
    const placement = computeContainPlacement(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      Math.round(maxWidth * passScale),
      Math.round(maxHeight * passScale),
      squareFit
    );

    const canvas = document.createElement('canvas');
    canvas.width = placement.canvasWidth;
    canvas.height = placement.canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    if (squareFit) {
      ctx.fillStyle = frameBackground;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(
      img,
      placement.offsetX,
      placement.offsetY,
      placement.drawWidth,
      placement.drawHeight
    );

    const encoded = await encodeCanvasWithTarget(canvas, targetMaxBytes, minQuality);
    finalResult = {
      blob: encoded.blob,
      fallbackUsed: encoded.fallbackUsed,
      width: canvas.width,
      height: canvas.height,
    };

    if (encoded.blob.size <= targetMaxBytes) {
      break;
    }
  }

  if (!finalResult?.blob) {
    throw new Error('Could not convert the selected image.');
  }

  const dataUrl = await blobToDataUrl(finalResult.blob);
  if (dataUrl.length > MAX_FIRESTORE_IMAGE_CHARS) {
    throw new Error(
      'Converted image still exceeds Firestore size limits. Please use a simpler or smaller image.'
    );
  }

  return {
    dataUrl,
    mimeType: finalResult.blob.type || 'image/webp',
    bytes: finalResult.blob.size,
    width: finalResult.width,
    height: finalResult.height,
    fallbackUsed: finalResult.fallbackUsed,
  };
}
