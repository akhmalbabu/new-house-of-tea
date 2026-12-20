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
        return data;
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
    deliverySettings,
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
