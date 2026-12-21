import {
  DEFAULT_DELIVERY_SETTINGS,
  calculateDeliveryFee,
  estimateDurationMinutes,
  estimateRoadDistanceKm,
  haversineKm,
  isValidCoordinate,
  normalizeDeliverySettings,
  round2,
} from '../../shared/deliveryFee.js';

export const DELIVERY_QUOTE_CACHE_KEY = 'nhot_delivery_quote_cache_v1';
export const DELIVERY_QUOTE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;

function roundCoordForCache(value) {
  return Number(value).toFixed(4);
}

export function buildRouteCacheKey(shopLat, shopLng, destLat, destLng) {
  return `${roundCoordForCache(shopLat)},${roundCoordForCache(shopLng)}->${roundCoordForCache(
    destLat
  )},${roundCoordForCache(destLng)}`;
}

export function recalculateQuoteWithRules(quote, deliverySettings = DEFAULT_DELIVERY_SETTINGS) {
  if (!quote || quote.distanceKm === null || quote.distanceKm === undefined) return null;
  const rawDistance = Number(quote.distanceKm);
  if (!Number.isFinite(rawDistance) || rawDistance < 0) return null;

  const settings = normalizeDeliverySettings(deliverySettings);
  const feeResult = calculateDeliveryFee({
    distanceKm: rawDistance,
    orderType: 'Delivery',
    freeRadiusKm: settings.freeRadiusKm,
    baseFeeAfterFree: settings.baseFeeAfterFree,
    extraKmRate: settings.extraKmRate,
    maxDeliveryKm: settings.maxDeliveryKm,
  });

  const durationMinutes =
    quote.durationMinutes !== null &&
    quote.durationMinutes !== undefined &&
    Number.isFinite(Number(quote.durationMinutes))
      ? Math.max(1, Math.round(Number(quote.durationMinutes)))
      : estimateDurationMinutes(feeResult.distanceKm);

  return {
    distanceKm: feeResult.distanceKm,
    durationMinutes,
    deliveryFeeAed: feeResult.deliveryFeeAed,
    isFree: feeResult.isFree,
    withinRange: feeResult.withinRange,
    isEstimated: Boolean(quote.isEstimated),
    source: String(quote.source || 'geoapify'),
    appliedRules: {
      freeRadiusKm: settings.freeRadiusKm,
      baseFeeAfterFree: settings.baseFeeAfterFree,
      extraKmRate: settings.extraKmRate,
      maxDeliveryKm: settings.maxDeliveryKm,
    },
  };
}

function readQuoteCacheStore() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DELIVERY_QUOTE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeQuoteCacheStore(store) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DELIVERY_QUOTE_CACHE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function readCachedDistanceQuote(
  shopLat,
  shopLng,
  destLat,
  destLng,
  now = Date.now()
) {
  if (!isValidCoordinate(shopLat, shopLng) || !isValidCoordinate(destLat, destLng)) {
    return null;
  }
  const store = readQuoteCacheStore();
  const key = buildRouteCacheKey(shopLat, shopLng, destLat, destLng);
  const entry = store[key];
  if (!entry || typeof entry !== 'object') return null;

  const cachedAt = Number(entry.cachedAt);
  if (!Number.isFinite(cachedAt) || now - cachedAt > DELIVERY_QUOTE_TTL_MS) {
    delete store[key];
    writeQuoteCacheStore(store);
    return null;
  }

  return entry;
}

export function writeCachedDistanceQuote(
  shopLat,
  shopLng,
  destLat,
  destLng,
  quote,
  now = Date.now()
) {
  if (
    !isValidCoordinate(shopLat, shopLng) ||
    !isValidCoordinate(destLat, destLng) ||
    !quote ||
    !Number.isFinite(Number(quote.distanceKm))
  ) {
    return;
  }

  const store = readQuoteCacheStore();
  const key = buildRouteCacheKey(shopLat, shopLng, destLat, destLng);

  // Prune expired entries first.
  for (const [entryKey, val] of Object.entries(store)) {
    if (!val || !Number.isFinite(Number(val.cachedAt)) || now - Number(val.cachedAt) > DELIVERY_QUOTE_TTL_MS) {
      delete store[entryKey];
    }
  }

  store[key] = {
    distanceKm: Number(quote.distanceKm),
    durationMinutes: Number(quote.durationMinutes || estimateDurationMinutes(quote.distanceKm)),
    isEstimated: Boolean(quote.isEstimated),
    source: String(quote.source || 'geoapify'),
    cachedAt: now,
  };

  // Cap cache size cleanly to the newest MAX_CACHE_ENTRIES routes.
  const entries = Object.entries(store).sort(
    (a, b) => Number(b[1]?.cachedAt || 0) - Number(a[1]?.cachedAt || 0)
  );
  const bounded = Object.fromEntries(entries.slice(0, MAX_CACHE_ENTRIES));
  writeQuoteCacheStore(bounded);
}

export function buildDeliveryOrderMetadata({
  isDelivery = true,
  customerLat = null,
  customerLng = null,
  quote = null,
  deliveryFee = 0,
  deliverySource = '',
  areaPreset = '',
} = {}) {
  if (!isDelivery) {
    return {
      deliveryFeeAed: 0,
      deliverySource: 'pickup',
    };
  }

  const hasCoords = isValidCoordinate(customerLat, customerLng);
  const cleanLat = hasCoords ? Math.round(Number(customerLat) * 1e6) / 1e6 : null;
  const cleanLng = hasCoords ? Math.round(Number(customerLng) * 1e6) / 1e6 : null;
  const mapsUrl = hasCoords
    ? `https://maps.google.com/?q=${cleanLat.toFixed(6)},${cleanLng.toFixed(6)}`
    : '';

  const hasDistance =
    quote?.distanceKm !== null &&
    quote?.distanceKm !== undefined &&
    Number.isFinite(Number(quote.distanceKm));
  const hasDuration =
    quote?.durationMinutes !== null &&
    quote?.durationMinutes !== undefined &&
    Number.isFinite(Number(quote.durationMinutes));

  const feeAed = round2(Math.max(0, Number(quote?.deliveryFeeAed ?? deliveryFee ?? 0) || 0));
  const resolvedSource = String(
    deliverySource || quote?.source || (hasCoords ? 'haversine_fallback' : 'flat_fee')
  ).trim();
  const cleanPreset = String(areaPreset || '').trim();

  return {
    ...(hasCoords ? { customerLat: cleanLat, customerLng: cleanLng, mapsUrl } : {}),
    ...(hasDistance ? { distanceKm: round2(Number(quote.distanceKm)) } : {}),
    ...(hasDuration ? { durationMinutes: Math.max(1, Math.round(Number(quote.durationMinutes))) } : {}),
    ...(hasDistance || quote?.isEstimated !== undefined
      ? { isEstimated: Boolean(quote?.isEstimated) }
      : {}),
    deliveryFeeAed: feeAed,
    ...(resolvedSource ? { deliverySource: resolvedSource } : {}),
    ...(cleanPreset ? { areaPreset: cleanPreset } : {}),
  };
}

export function buildLocalDeliveryEstimate({
  destLat,
  destLng,
  deliverySettings = DEFAULT_DELIVERY_SETTINGS,
}) {
  const settings = normalizeDeliverySettings(deliverySettings);
  const straightKm = haversineKm(settings.shopLat, settings.shopLng, destLat, destLng);

  const outPrecheck = round2(straightKm) > settings.maxDeliveryKm;
  const distanceKm = outPrecheck
    ? round2(straightKm)
    : estimateRoadDistanceKm(straightKm, settings.roadFactor);

  const feeResult = calculateDeliveryFee({
    distanceKm,
    orderType: 'Delivery',
    freeRadiusKm: settings.freeRadiusKm,
    baseFeeAfterFree: settings.baseFeeAfterFree,
    extraKmRate: settings.extraKmRate,
    maxDeliveryKm: settings.maxDeliveryKm,
  });

  return {
    distanceKm: feeResult.distanceKm,
    durationMinutes: estimateDurationMinutes(distanceKm),
    deliveryFeeAed: feeResult.deliveryFeeAed,
    isFree: feeResult.isFree,
    withinRange: feeResult.withinRange,
    isEstimated: true,
    source: 'haversine_fallback',
    appliedRules: {
      freeRadiusKm: settings.freeRadiusKm,
      baseFeeAfterFree: settings.baseFeeAfterFree,
      extraKmRate: settings.extraKmRate,
      maxDeliveryKm: settings.maxDeliveryKm,
    },
  };
}

export async function fetchDeliveryDistanceQuote({
  destLat,
  destLng,
  deliverySettings = DEFAULT_DELIVERY_SETTINGS,
  signal,
}) {
  if (!isValidCoordinate(destLat, destLng)) {
    throw new Error('Invalid destination coordinates');
  }

  const lat = Number(destLat);
  const lng = Number(destLng);
  const settings = normalizeDeliverySettings(deliverySettings);

  const cached = readCachedDistanceQuote(settings.shopLat, settings.shopLng, lat, lng);
  if (cached) {
    const recalculated = recalculateQuoteWithRules(cached, settings);
    if (recalculated) {
      return recalculated;
    }
  }

  try {
    const query = new URLSearchParams({
      destLat: String(lat),
      destLng: String(lng),
    });
    const res = await fetch(`/api/delivery-distance?${query.toString()}`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal,
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (data && typeof data.distanceKm === 'number') {
        if (data.source === 'geoapify') {
          writeCachedDistanceQuote(settings.shopLat, settings.shopLng, lat, lng, data);
        }
        return recalculateQuoteWithRules(data, settings) || data;
      }
    }
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw error;
    }
  }

  // Fallback for Vite local dev (npm run dev) or transient network issues.
  return buildLocalDeliveryEstimate({
    destLat: lat,
    destLng: lng,
    deliverySettings: settings,
  });
}

export async function searchGeoapifyPlaces(queryText, mapKey, { biasLat, biasLng, signal } = {}) {
  const cleanKey = String(mapKey || '').trim();
  const q = String(queryText || '').trim();
  if (!cleanKey || q.length < 2) return [];

  const params = new URLSearchParams({
    text: q,
    filter: 'countrycode:ae',
    limit: '5',
    format: 'json',
    apiKey: cleanKey,
  });

  if (isValidCoordinate(biasLat, biasLng)) {
    params.set('bias', `proximity:${Number(biasLng)},${Number(biasLat)}`);
  }

  const res = await fetch(`https://api.geoapify.com/v1/geocode/autocomplete?${params.toString()}`, {
    method: 'GET',
    headers: { accept: 'application/json' },
    signal,
  });

  if (!res.ok) return [];
  const data = await res.json();
  const results = Array.isArray(data?.results) ? data.results : [];
  return results
    .filter((entry) => isValidCoordinate(entry?.lat, entry?.lon))
    .map((entry, idx) => ({
      id: entry.place_id || `geo-${idx}`,
      label: entry.formatted || entry.address_line1 || entry.name || 'Selected Location',
      shortLabel: entry.address_line1 || entry.suburb || entry.city || entry.formatted || '',
      lat: Number(entry.lat),
      lng: Number(entry.lon),
    }));
}

export async function reverseGeoapifyPlace(lat, lng, mapKey, { signal } = {}) {
  const cleanKey = String(mapKey || '').trim();
  if (!cleanKey || !isValidCoordinate(lat, lng)) return '';

  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: 'json',
    apiKey: cleanKey,
  });

  try {
    const res = await fetch(`https://api.geoapify.com/v1/geocode/reverse?${params.toString()}`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal,
    });
    if (!res.ok) return '';
    const data = await res.json();
    const first = data?.results?.[0];
    return first?.formatted || first?.address_line1 || '';
  } catch {
    return '';
  }
}

export function buildGeoapifyStaticMapUrl({ lat, lng, mapKey, width = 600, height = 220, zoom = 15 }) {
  const cleanKey = String(mapKey || '').trim();
  if (!cleanKey || !isValidCoordinate(lat, lng)) return '';
  return `https://maps.geoapify.com/v1/staticmap?style=osm-bright&width=${width}&height=${height}&center=lonlat:${lng},${lat}&zoom=${zoom}&marker=lonlat:${lng},${lat};color:%23e4002b;size:medium&apiKey=${encodeURIComponent(
    cleanKey
  )}`;
}
