import {
  DEFAULT_DELIVERY_SETTINGS,
  calculateDeliveryFee,
  estimateDurationMinutes,
  estimateRoadDistanceKm,
  haversineKm,
  isValidCoordinate,
  normalizeDeliverySettings,
  round2,
  toFiniteNumber,
} from '../shared/deliveryFee.js';

const DEFAULT_FIREBASE_PROJECT_ID = 'new-house-of-tea-data';
const SETTINGS_CACHE_TTL_MS = 60_000;
const GEOAPIFY_TIMEOUT_MS = 5_000;

let cachedSettingsEntry = {
  expiresAt: 0,
  settings: null,
};

function jsonResponse(data, status = 200, cacheControl = 'no-store') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheControl,
    },
  });
}

function decodeFirestoreValue(valueNode) {
  if (!valueNode || typeof valueNode !== 'object') return undefined;
  if ('stringValue' in valueNode) return valueNode.stringValue;
  if ('integerValue' in valueNode) return Number(valueNode.integerValue);
  if ('doubleValue' in valueNode) return Number(valueNode.doubleValue);
  if ('booleanValue' in valueNode) return Boolean(valueNode.booleanValue);
  if ('nullValue' in valueNode) return null;
  if ('arrayValue' in valueNode) {
    const values = Array.isArray(valueNode.arrayValue?.values) ? valueNode.arrayValue.values : [];
    return values.map(decodeFirestoreValue).filter((entry) => entry !== undefined);
  }
  if ('mapValue' in valueNode) {
    return decodeFirestoreFields(valueNode.mapValue?.fields);
  }
  return undefined;
}

function decodeFirestoreFields(fields) {
  if (!fields || typeof fields !== 'object') return {};
  const result = {};
  for (const [key, val] of Object.entries(fields)) {
    const decoded = decodeFirestoreValue(val);
    if (decoded !== undefined) {
      result[key] = decoded;
    }
  }
  return result;
}

function buildEnvFallbacks(env) {
  return {
    ...DEFAULT_DELIVERY_SETTINGS,
    shopLat: toFiniteNumber(env?.SHOP_LAT, DEFAULT_DELIVERY_SETTINGS.shopLat),
    shopLng: toFiniteNumber(env?.SHOP_LNG, DEFAULT_DELIVERY_SETTINGS.shopLng),
    freeRadiusKm: toFiniteNumber(env?.FREE_RADIUS_KM, DEFAULT_DELIVERY_SETTINGS.freeRadiusKm),
    maxDeliveryKm: toFiniteNumber(env?.MAX_DELIVERY_KM, DEFAULT_DELIVERY_SETTINGS.maxDeliveryKm),
    roadFactor: toFiniteNumber(env?.ROAD_FACTOR, DEFAULT_DELIVERY_SETTINGS.roadFactor),
  };
}

async function getActiveDeliverySettings(env) {
  const now = Date.now();
  if (cachedSettingsEntry.settings && now < cachedSettingsEntry.expiresAt) {
    return cachedSettingsEntry.settings;
  }

  const fallbacks = buildEnvFallbacks(env);
  const projectId = String(env?.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/settings/delivery`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_500);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });

    if (res.ok) {
      const docJson = await res.json();
      const raw = decodeFirestoreFields(docJson?.fields);
      const normalized = normalizeDeliverySettings(raw, fallbacks);
      cachedSettingsEntry = {
        expiresAt: now + SETTINGS_CACHE_TTL_MS,
        settings: normalized,
      };
      return normalized;
    }
  } catch {
    // Fall back gracefully to previous cache or env defaults if Firestore is unreachable.
  } finally {
    clearTimeout(timer);
  }

  if (cachedSettingsEntry.settings) {
    return cachedSettingsEntry.settings;
  }

  const defaultNormalized = normalizeDeliverySettings({}, fallbacks);
  cachedSettingsEntry = {
    expiresAt: now + 15_000,
    settings: defaultNormalized,
  };
  return defaultNormalized;
}

async function fetchGeoapifyRoute(originLat, originLng, destLat, destLng, apiKey) {
  if (!apiKey || !String(apiKey).trim()) {
    return null;
  }

  const url = `https://api.geoapify.com/v1/routing?waypoints=${originLat},${originLng}|${destLat},${destLng}&mode=drive&apiKey=${encodeURIComponent(
    String(apiKey).trim()
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEOAPIFY_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const payload = await res.json();
    const props = payload?.features?.[0]?.properties;
    const distanceMeters = Number(props?.distance);
    const timeSeconds = Number(props?.time);

    if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
      return null;
    }

    const distanceKm = round2(distanceMeters / 1000);
    const durationMinutes =
      Number.isFinite(timeSeconds) && timeSeconds >= 0
        ? Math.max(1, Math.round(timeSeconds / 60))
        : estimateDurationMinutes(distanceKm);

    return { distanceKm, durationMinutes };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function handleDeliveryDistance(request, env) {
  const url = new URL(request.url);
  const destLatRaw = url.searchParams.get('destLat');
  const destLngRaw = url.searchParams.get('destLng');

  if (!isValidCoordinate(destLatRaw, destLngRaw)) {
    return jsonResponse(
      {
        error: 'Invalid destination coordinates. Provide numeric destLat (-90..90) and destLng (-180..180).',
      },
      400,
      'no-store'
    );
  }

  const destLat = Number(destLatRaw);
  const destLng = Number(destLngRaw);
  const settings = await getActiveDeliverySettings(env);

  const appliedRules = {
    freeRadiusKm: settings.freeRadiusKm,
    baseFeeAfterFree: settings.baseFeeAfterFree,
    extraKmRate: settings.extraKmRate,
    maxDeliveryKm: settings.maxDeliveryKm,
  };

  const straightKm = haversineKm(settings.shopLat, settings.shopLng, destLat, destLng);

  // Never grant free <= freeRadiusKm delivery from straight-line distance alone,
  // but immediately short-circuit out-of-range orders whose straight-line distance already exceeds maxDeliveryKm.
  if (round2(straightKm) > settings.maxDeliveryKm) {
    const outKm = round2(straightKm);
    const outFee = calculateDeliveryFee({
      distanceKm: outKm,
      ...appliedRules,
    });
    return jsonResponse(
      {
        distanceKm: outFee.distanceKm,
        durationMinutes: estimateDurationMinutes(outKm),
        deliveryFeeAed: null,
        isFree: false,
        withinRange: false,
        isEstimated: true,
        source: 'haversine_fallback',
        appliedRules,
      },
      200,
      'no-store'
    );
  }

  const geoapifyRoute = await fetchGeoapifyRoute(
    settings.shopLat,
    settings.shopLng,
    destLat,
    destLng,
    env?.GEOAPIFY_API_KEY
  );

  if (geoapifyRoute) {
    const feeResult = calculateDeliveryFee({
      distanceKm: geoapifyRoute.distanceKm,
      ...appliedRules,
    });

    return jsonResponse(
      {
        distanceKm: feeResult.distanceKm,
        durationMinutes: geoapifyRoute.durationMinutes,
        deliveryFeeAed: feeResult.deliveryFeeAed,
        isFree: feeResult.isFree,
        withinRange: feeResult.withinRange,
        isEstimated: false,
        source: 'geoapify',
        appliedRules,
      },
      200,
      'public, max-age=300'
    );
  }

  const estimatedKm = estimateRoadDistanceKm(straightKm, settings.roadFactor);
  const feeResult = calculateDeliveryFee({
    distanceKm: estimatedKm,
    ...appliedRules,
  });

  return jsonResponse(
    {
      distanceKm: feeResult.distanceKm,
      durationMinutes: estimateDurationMinutes(estimatedKm),
      deliveryFeeAed: feeResult.deliveryFeeAed,
      isFree: feeResult.isFree,
      withinRange: feeResult.withinRange,
      isEstimated: true,
      source: 'haversine_fallback',
      appliedRules,
    },
    200,
    'no-store'
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/delivery-distance') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method not allowed. Use GET.' }, 405, 'no-store');
      }
      return handleDeliveryDistance(request, env);
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'API endpoint not found.' }, 404, 'no-store');
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const assetResponse = await env.ASSETS.fetch(request);
      if (
        assetResponse.status === 404 &&
        (request.method === 'GET' || request.method === 'HEAD') &&
        !/\.[a-z0-9]+$/i.test(url.pathname)
      ) {
        const indexUrl = new URL('/index.html', url.origin);
        return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
      }
      return assetResponse;
    }

    return new Response('Not found', { status: 404 });
  },
};
