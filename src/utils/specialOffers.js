import { roundCurrency, toSafeNumber } from './pricing.js';

export function getTodayUAE(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dubai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    // UTC+4 fallback if Intl timeZone is unavailable
    const dubaiMs = date.getTime() + 4 * 60 * 60 * 1000;
    return new Date(dubaiMs).toISOString().slice(0, 10);
  }
}

export function normalizeOfferNumber(input) {
  const clean = String(input || '').replace(/^#/, '').trim().toUpperCase();
  if (!clean) return 'SP01';
  if (/^\d+$/.test(clean)) {
    return `SP${clean.padStart(2, '0')}`;
  }
  const spMatch = clean.match(/^SP(\d+)$/);
  if (spMatch) {
    return `SP${spMatch[1].padStart(2, '0')}`;
  }
  return clean;
}

export function sortSpecialOffers(offers = []) {
  return [...offers].sort((a, b) => {
    const numA = normalizeOfferNumber(a?.offerNumber);
    const numB = normalizeOfferNumber(b?.offerNumber);
    return numA.localeCompare(numB, undefined, { numeric: true });
  });
}

export function isSpecialOfferActiveToday(offer, todayUAE = getTodayUAE()) {
  if (!offer || typeof offer !== 'object') return false;
  if (offer.active !== true || offer.inStock !== true) return false;
  const start = String(offer.startDate || '').trim();
  const end = String(offer.endDate || '').trim();
  if (!start || !end) return false;
  return todayUAE >= start && todayUAE <= end;
}

export function getSpecialOfferStatus(offer, todayUAE = getTodayUAE()) {
  if (!offer || typeof offer !== 'object') {
    return { code: 'hidden', label: 'Hidden' };
  }
  const start = String(offer.startDate || '').trim();
  const end = String(offer.endDate || '').trim();

  if (end && todayUAE > end) {
    return { code: 'expired', label: 'Expired' };
  }
  if (offer.active !== true) {
    return { code: 'hidden', label: 'Hidden' };
  }
  if (start && todayUAE < start) {
    return { code: 'scheduled', label: 'Scheduled' };
  }
  if (offer.inStock !== true) {
    return { code: 'out_of_stock', label: 'Out of Stock' };
  }
  return { code: 'live', label: 'Live Now' };
}

export function formatOfferValidityTag(offer, todayUAE = getTodayUAE()) {
  const start = String(offer?.startDate || '').trim();
  const end = String(offer?.endDate || '').trim();
  if (!end) return '';
  if (start && start === end && end === todayUAE) {
    return 'Valid Today Only';
  }
  if (end === todayUAE) {
    return 'Ends Today';
  }
  const parsed = new Date(`${end}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return `Ends ${end}`;
  }
  const dayLabel = parsed.toLocaleDateString('en-US', {
    timeZone: 'Asia/Dubai',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return `Ends ${dayLabel}`;
}

export function specialOfferToCartItem(offer) {
  const dealPrice = roundCurrency(toSafeNumber(offer?.price, 0));
  const rawOriginal = roundCurrency(toSafeNumber(offer?.originalPrice, 0));
  const originalPrice = rawOriginal > dealPrice ? rawOriginal : dealPrice;
  const offerNumber = normalizeOfferNumber(offer?.offerNumber);

  return {
    id: `sp-${offer.id}`,
    itemNumber: offerNumber,
    nameEn: String(offer?.titleEn || 'Special Combo').trim(),
    nameAr: String(offer?.titleAr || '').trim(),
    description: String(offer?.description || '').trim(),
    image: String(offer?.image || ''),
    price: dealPrice,
    originalPrice,
    inStock: offer?.inStock !== false,
    visible: offer?.active !== false,
    variants: [],
    isSpecialOffer: true,
    offerBadge: String(offer?.badge || '').trim(),
  };
}
