export function toSafeNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function roundCurrency(value) {
  return Math.round(toSafeNumber(value, 0) * 100) / 100;
}

export function getVariantPricing(variant, fallbackOriginalPrice = 0) {
  const dealPrice = roundCurrency(toSafeNumber(variant?.price, 0));
  const origPrice = roundCurrency(toSafeNumber(variant?.originalPrice || fallbackOriginalPrice, 0));
  const hasOffer = origPrice > dealPrice && dealPrice > 0;
  return {
    dealPrice,
    originalPrice: origPrice,
    hasOffer,
    savedAmount: hasOffer ? roundCurrency(origPrice - dealPrice) : 0,
  };
}

export function getItemPricing(item) {
  const hasVariants = Array.isArray(item?.variants) && item.variants.length > 0;

  if (hasVariants) {
    // Pick the lowest-price variant as the headline "From X DHS" deal
    const sorted = [...item.variants].sort(
      (a, b) => toSafeNumber(a.price, 0) - toSafeNumber(b.price, 0)
    );
    const head = sorted[0];
    const dealPrice = roundCurrency(toSafeNumber(head.price || item.price, 0));
    const origPrice = roundCurrency(toSafeNumber(head.originalPrice || item.originalPrice, 0));
    const hasOffer = origPrice > dealPrice && dealPrice > 0;
    return {
      hasVariants: true,
      dealPrice,
      originalPrice: origPrice,
      hasOffer,
      savedAmount: hasOffer ? roundCurrency(origPrice - dealPrice) : 0,
    };
  }

  const dealPrice = roundCurrency(toSafeNumber(item?.price, 0));
  const origPrice = roundCurrency(toSafeNumber(item?.originalPrice, 0));
  const hasOffer = origPrice > dealPrice && dealPrice > 0;
  return {
    hasVariants: false,
    dealPrice,
    originalPrice: origPrice,
    hasOffer,
    savedAmount: hasOffer ? roundCurrency(origPrice - dealPrice) : 0,
  };
}

export function isHotOfferItem(item) {
  if (!item) return false;
  if (item.isOfferPinned) return true;
  const { hasOffer } = getItemPricing(item);
  if (hasOffer) return true;
  if (Array.isArray(item.variants)) {
    return item.variants.some((v) => Number(v.originalPrice || 0) > Number(v.price || 0));
  }
  return false;
}
