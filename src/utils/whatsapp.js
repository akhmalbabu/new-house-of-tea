import { roundCurrency, toSafeNumber } from './pricing.js';
import { isValidCoordinate } from '../../shared/deliveryFee.js';

export function formatOrderTimestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleString('en-AE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatItemNumber(input) {
  const rawVal =
    input && typeof input === 'object' ? input.itemNumber ?? input.number : input;
  const clean = String(rawVal || '').replace(/^#/, '').trim();
  if (!clean) return '#00';
  if (/^\d+$/.test(clean) && clean.length === 1) {
    return `#0${clean}`;
  }
  return `#${clean}`;
}

function parseItemNumberValue(item) {
  const raw = item && typeof item === 'object' ? item.itemNumber ?? item.number : item;
  const digits = String(raw || '').replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 9999;
}

export function formatDeliveryDistanceNote({ orderType, deliveryQuote, customerLat, customerLng } = {}) {
  const cleanType = orderType === 'Pickup' ? 'Takeaway' : orderType;
  if (cleanType !== 'Delivery' || deliveryQuote?.distanceKm === undefined) return '';
  const estFlag = deliveryQuote.isEstimated ? ' est' : '';
  const pinPart = isValidCoordinate(customerLat, customerLng)
    ? ` | Pin: ${Number(customerLat).toFixed(5)},${Number(customerLng).toFixed(5)}`
    : '';
  return `[Dist: ${deliveryQuote.distanceKm} km${estFlag}${pinPart}]`;
}

export function sortItemsByNumber(items) {
  return [...items].sort((a, b) => parseItemNumberValue(a) - parseItemNumberValue(b));
}

export function buildWhatsAppOrderText({
  orderId,
  storeName,
  storeNameAr,
  storePhone,
  storeLandline,
  storeAddress,
  storeInstagram,
  customerName,
  customerPhone,
  orderType = 'Delivery',
  address,
  landmark,
  notes,
  items = [],
  subtotal,
  deliveryFee = 0,
  deliveryDistanceKm = null,
  deliveryIsEstimated = false,
  customerLat = null,
  customerLng = null,
  total,
  currency = 'DHS',
}) {
  const isDelivery = orderType === 'Delivery' || orderType === 'Phone Delivery';
  const isDineIn = orderType === 'Dine-In';
  const typeDisplay = isDelivery
    ? '🛵 DELIVERY ORDER'
    : isDineIn
      ? '🍽️ DINE-IN ORDER'
      : '🛍️ PICKUP ORDER';
  const computedSubtotal = items.reduce(
    (s, it) =>
      s +
      roundCurrency(it.unitPrice ?? it.price) *
        Math.max(1, roundCurrency(toSafeNumber(it.quantity ?? it.qty, 1))),
    0
  );
  const cleanSubtotal =
    subtotal !== undefined ? roundCurrency(subtotal) : roundCurrency(computedSubtotal);
  const cleanDeliveryFee = isDelivery ? roundCurrency(toSafeNumber(deliveryFee, 0)) : 0;
  const cleanTotal =
    total !== undefined ? roundCurrency(total) : roundCurrency(cleanSubtotal + cleanDeliveryFee);

  const lines = [];
  lines.push(`${(storeName || 'NEW HOUSE OF TEA CAFETERIA').toUpperCase()} 🍽️`);
  lines.push(storeNameAr || 'كافتيريا نيو هوس اوف تي');
  lines.push(
    `📍 ${storeAddress || 'Opp. Al Naeem Mall / Carrefour, Al Dhait Airport Road, Ras Al Khaimah'}`
  );
  lines.push(
    `📞 ${storePhone || '056-319 3914'} / ${storeLandline || '07-235 9914'} | IG: ${storeInstagram || '@newhouseoftea_rak'}`
  );
  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push(`ORDER ID: #${orderId}`);
  lines.push(`TYPE: ${typeDisplay}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push('📋 ORDER ITEMS:');

  items.forEach((item, index) => {
    const itemNum = formatItemNumber(item);
    const variantText = item.variantLabel || item.variant || '';
    const variantStr = variantText ? ` (${variantText})` : '';
    const qty = Math.max(1, roundCurrency(toSafeNumber(item.quantity ?? item.qty, 1)));
    const lineTotal = roundCurrency(roundCurrency(item.unitPrice ?? item.price) * qty);
    lines.push(
      `${index + 1}. [${itemNum}] ${item.nameEn}${variantStr} x${qty} = ${lineTotal} ${currency}`
    );
  });

  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push('💰 BILL SUMMARY:');
  lines.push(`• Subtotal: ${cleanSubtotal} ${currency}`);
  const distanceNote =
    isDelivery && Number.isFinite(Number(deliveryDistanceKm)) && Number(deliveryDistanceKm) >= 0
      ? ` (${Number(deliveryDistanceKm)} km${deliveryIsEstimated ? ' est.' : ''})`
      : '';
  lines.push(`• Delivery Fee${distanceNote}: ${cleanDeliveryFee} ${currency}`);
  lines.push(`💵 TOTAL AMOUNT: ${cleanTotal} ${currency}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push('👤 CUSTOMER DETAILS:');
  lines.push(`• Name: ${customerName?.trim() || 'Guest'}`);
  lines.push(`• Phone: ${customerPhone?.trim() || 'N/A'}`);
  lines.push(
    `• Address: ${isDelivery ? address?.trim() || 'N/A' : isDineIn ? 'Dine-In' : 'Store Pickup'}`
  );
  if (isDelivery && isValidCoordinate(customerLat, customerLng)) {
    lines.push(
      `• Map Pin: https://maps.google.com/?q=${Number(customerLat).toFixed(6)},${Number(
        customerLng
      ).toFixed(6)}`
    );
  }
  lines.push(`• Landmark: ${isDelivery && landmark?.trim() ? landmark.trim() : 'N/A'}`);
  lines.push(`• Special Notes: ${notes?.trim() || 'None'}`);

  return lines.join('\n');
}

export function buildWhatsAppUrl(whatsappNumber, message) {
  const digits = String(whatsappNumber || '971563193914').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function launchWhatsAppSync(waUrl) {
  const link = document.createElement('a');
  link.href = waUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}
