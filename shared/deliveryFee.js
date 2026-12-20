export const DEFAULT_SHOP_COORDS = {
  plusCode: '7HQQPWXF+2J',
  shopLat: 25.747563,
  shopLng: 55.924063,
};

export const DEFAULT_DELIVERY_SETTINGS = {
  enabled: true,
  plusCode: DEFAULT_SHOP_COORDS.plusCode,
  shopLat: DEFAULT_SHOP_COORDS.shopLat,
  shopLng: DEFAULT_SHOP_COORDS.shopLng,
  freeRadiusKm: 5,
  baseFeeAfterFree: 6,
  extraKmRate: 1,
  maxDeliveryKm: 20,
  roadFactor: 1.3,
  currency: 'AED',
  areaPresets: [],
};

export const round2 = (n) => Math.round(Number(n) * 100) / 100;

export function toFiniteNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function isValidCoordinate(lat, lng) {
  if (lat === null || lat === undefined || String(lat).trim() === '') return false;
  if (lng === null || lng === undefined || String(lng).trim() === '') return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    nLat >= -90 &&
    nLat <= 90 &&
    nLng >= -180 &&
    nLng <= 180
  );
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(Number(lat1))) *
      Math.cos(toRad(Number(lat2))) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function estimateRoadDistanceKm(straightKm, roadFactor = 1.3) {
  const factor = Math.max(1, toFiniteNumber(roadFactor, 1.3));
  return round2(Math.max(0, toFiniteNumber(straightKm, 0)) * factor);
}

export function estimateDurationMinutes(distanceKm, avgSpeedKmh = 35) {
  const km = Math.max(0, toFiniteNumber(distanceKm, 0));
  if (km <= 0) return 1;
  return Math.max(1, Math.round((km / avgSpeedKmh) * 60));
}

export function isDeliveryOrderType(orderType = 'Delivery') {
  const normalized = String(orderType || '').toLowerCase();
  if (
    normalized.includes('pickup') ||
    normalized.includes('takeaway') ||
    normalized.includes('dine')
  ) {
    return false;
  }
  return normalized.includes('delivery') || normalized === '';
}

export function calculateDeliveryFee({
  distanceKm,
  orderType = 'Delivery',
  freeRadiusKm = DEFAULT_DELIVERY_SETTINGS.freeRadiusKm,
  baseFeeAfterFree = DEFAULT_DELIVERY_SETTINGS.baseFeeAfterFree,
  extraKmRate = DEFAULT_DELIVERY_SETTINGS.extraKmRate,
  maxDeliveryKm = DEFAULT_DELIVERY_SETTINGS.maxDeliveryKm,
} = {}) {
  const d = round2(Math.max(0, toFiniteNumber(distanceKm, 0)));

  if (!isDeliveryOrderType(orderType)) {
    return {
      distanceKm: d,
      deliveryFeeAed: 0,
      isFree: true,
      withinRange: true,
    };
  }

  const free = round2(Math.max(0, toFiniteNumber(freeRadiusKm, DEFAULT_DELIVERY_SETTINGS.freeRadiusKm)));
  const base = round2(Math.max(0, toFiniteNumber(baseFeeAfterFree, DEFAULT_DELIVERY_SETTINGS.baseFeeAfterFree)));
  const extra = round2(Math.max(0, toFiniteNumber(extraKmRate, DEFAULT_DELIVERY_SETTINGS.extraKmRate)));
  const max = round2(Math.max(free, toFiniteNumber(maxDeliveryKm, DEFAULT_DELIVERY_SETTINGS.maxDeliveryKm)));

  if (d > max) {
    return {
      distanceKm: d,
      deliveryFeeAed: null,
      isFree: false,
      withinRange: false,
    };
  }

  if (d <= free) {
    return {
      distanceKm: d,
      deliveryFeeAed: 0,
      isFree: true,
      withinRange: true,
    };
  }

  const overFree = round2(d - free);
  const startedKmOverFree = Math.ceil(overFree);
  const fee = round2(base + Math.max(0, startedKmOverFree - 1) * extra);

  return {
    distanceKm: d,
    deliveryFeeAed: fee,
    isFree: false,
    withinRange: true,
  };
}

export function normalizeAreaPresets(rawPresets) {
  if (!Array.isArray(rawPresets)) return [];
  return rawPresets
    .map((entry, idx) => {
      if (!entry || typeof entry !== 'object') return null;
      const name = String(entry.name || entry.label || '').trim();
      const lat = toFiniteNumber(entry.lat, NaN);
      const lng = toFiniteNumber(entry.lng, NaN);
      if (!name || !isValidCoordinate(lat, lng)) return null;
      return {
        id: String(entry.id || `area-${idx + 1}`),
        name,
        lat: Math.round(lat * 1e6) / 1e6,
        lng: Math.round(lng * 1e6) / 1e6,
        active: entry.active !== false,
      };
    })
    .filter(Boolean);
}

export function normalizeDeliverySettings(raw, fallbacks = DEFAULT_DELIVERY_SETTINGS) {
  const base = { ...DEFAULT_DELIVERY_SETTINGS, ...(fallbacks || {}) };
  const source =
    raw && typeof raw === 'object'
      ? raw.value && typeof raw.value === 'object'
        ? raw.value
        : raw
      : {};

  const shopLatCandidate = toFiniteNumber(source.shopLat, base.shopLat);
  const shopLngCandidate = toFiniteNumber(source.shopLng, base.shopLng);
  const validShop = isValidCoordinate(shopLatCandidate, shopLngCandidate);

  const freeRadiusKm = round2(Math.max(0, toFiniteNumber(source.freeRadiusKm, base.freeRadiusKm)));
  const maxDeliveryKm = round2(
    Math.max(freeRadiusKm, toFiniteNumber(source.maxDeliveryKm, base.maxDeliveryKm))
  );

  return {
    enabled: source.enabled !== undefined ? Boolean(source.enabled) : Boolean(base.enabled),
    plusCode: String(source.plusCode || base.plusCode || DEFAULT_SHOP_COORDS.plusCode).trim(),
    shopLat: validShop ? shopLatCandidate : base.shopLat,
    shopLng: validShop ? shopLngCandidate : base.shopLng,
    freeRadiusKm,
    baseFeeAfterFree: round2(
      Math.max(0, toFiniteNumber(source.baseFeeAfterFree, base.baseFeeAfterFree))
    ),
    extraKmRate: round2(Math.max(0, toFiniteNumber(source.extraKmRate, base.extraKmRate))),
    maxDeliveryKm,
    roadFactor: round2(Math.max(1, toFiniteNumber(source.roadFactor, base.roadFactor))),
    currency: String(source.currency || base.currency || 'AED').trim() || 'AED',
    areaPresets: normalizeAreaPresets(source.areaPresets ?? base.areaPresets),
  };
}
