import { roundCurrency, toSafeNumber } from './pricing.js';

const DUBAI_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDubaiDate(value) {
  const raw = String(value || '').trim();
  const match = DUBAI_DATE_RE.exec(raw);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  // Validate real calendar date (rejects e.g. 2026-02-30 or 2026-04-31).
  const utc = new Date(Date.UTC(year, month - 1, day, 8, 0, 0));
  if (
    Number.isNaN(utc.getTime()) ||
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    iso: `${match[1]}-${match[2]}-${match[3]}`,
    year,
    month,
    day,
    dayNumber: Math.floor(Date.UTC(year, month - 1, day) / 86_400_000),
    noonDubaiUtc: utc,
  };
}

export function getTodayUAE(date = new Date()) {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dubai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    if (parseDubaiDate(formatted)) {
      return formatted;
    }
  } catch {
    // Fall back to explicit UTC+4 offset if Intl timeZone is unavailable.
  }
  const dubaiMs = date.getTime() + 4 * 60 * 60 * 1000;
  return new Date(dubaiMs).toISOString().slice(0, 10);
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

  const todayParsed = parseDubaiDate(todayUAE) || parseDubaiDate(getTodayUAE());
  const startParsed = parseDubaiDate(offer.startDate);
  const endParsed = parseDubaiDate(offer.endDate);

  if (!todayParsed || !startParsed || !endParsed) return false;
  if (endParsed.dayNumber < startParsed.dayNumber) return false;

  return (
    todayParsed.dayNumber >= startParsed.dayNumber &&
    todayParsed.dayNumber <= endParsed.dayNumber
  );
}

export function getSpecialOfferStatus(offer, todayUAE = getTodayUAE()) {
  if (!offer || typeof offer !== 'object') {
    return { code: 'hidden', label: 'Hidden' };
  }

  const todayParsed = parseDubaiDate(todayUAE) || parseDubaiDate(getTodayUAE());
  const startParsed = parseDubaiDate(offer.startDate);
  const endParsed = parseDubaiDate(offer.endDate);

  if (!startParsed || !endParsed || endParsed.dayNumber < startParsed.dayNumber) {
    return { code: 'hidden', label: 'Invalid Dates' };
  }

  if (todayParsed && todayParsed.dayNumber > endParsed.dayNumber) {
    return { code: 'expired', label: 'Expired' };
  }
  if (offer.active !== true) {
    return { code: 'hidden', label: 'Hidden' };
  }
  if (todayParsed && todayParsed.dayNumber < startParsed.dayNumber) {
    return { code: 'scheduled', label: 'Scheduled' };
  }
  if (offer.inStock !== true) {
    return { code: 'out_of_stock', label: 'Out of Stock' };
  }
  return { code: 'live', label: 'Live Now' };
}

export function formatOfferValidityTag(offer, todayUAE = getTodayUAE()) {
  const todayParsed = parseDubaiDate(todayUAE) || parseDubaiDate(getTodayUAE());
  const startParsed = parseDubaiDate(offer?.startDate);
  const endParsed = parseDubaiDate(offer?.endDate);
  if (!endParsed) return '';

  if (
    todayParsed &&
    startParsed &&
    startParsed.dayNumber === endParsed.dayNumber &&
    endParsed.dayNumber === todayParsed.dayNumber
  ) {
    return 'Valid Today Only';
  }
  if (todayParsed && endParsed.dayNumber === todayParsed.dayNumber) {
    return 'Ends Today';
  }

  const dayLabel = endParsed.noonDubaiUtc.toLocaleDateString('en-US', {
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
