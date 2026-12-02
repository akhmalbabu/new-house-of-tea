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

export function generateOrderId() {
  const fourDigit = Math.floor(1000 + Math.random() * 9000);
  return `NH-${fourDigit}`;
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

export function parseItemNumberValue(item) {
  const raw = item && typeof item === 'object' ? item.itemNumber ?? item.number : item;
  const digits = String(raw || '').replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 9999;
}

export function sortItemsByNumber(items) {
  return [...items].sort((a, b) => parseItemNumberValue(a) - parseItemNumberValue(b));
}

export function buildWhatsAppOrderText({
  orderId,
  storeName,
  customerName,
  customerPhone,
  orderType = 'Delivery',
  address,
  landmark,
  notes,
  items,
  subtotal,
  deliveryFee = 0,
  total,
  currency = 'DHS',
}) {
  const isDelivery = orderType === 'Delivery' || orderType === 'Phone Delivery';
  const typeDisplay = isDelivery ? '🛵 DELIVERY ORDER' : '🛍️ PICKUP ORDER';
  const cleanSubtotal =
    subtotal !== undefined
      ? Number(subtotal)
      : items.reduce((s, it) => s + Number(it.unitPrice) * Number(it.quantity), 0);
  const cleanDeliveryFee = isDelivery ? Number(deliveryFee || 0) : 0;
  const cleanTotal = total !== undefined ? Number(total) : cleanSubtotal + cleanDeliveryFee;

  const lines = [];
  lines.push(`${(storeName || 'NEW HOUSE OF TEA CAFETERIA').toUpperCase()} 🍽️`);
  lines.push('كافتيريا نيو هوس اوف تي - رأس الخيمة');
  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push(`ORDER ID: #${orderId}`);
  lines.push(`TYPE: ${typeDisplay}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push('📋 ORDER ITEMS:');

  items.forEach((item, index) => {
    const itemNum = formatItemNumber(item);
    const variantStr = item.variantLabel ? ` (${item.variantLabel})` : '';
    const lineTotal = Number(item.unitPrice) * Number(item.quantity);
    lines.push(
      `${index + 1}. [${itemNum}] ${item.nameEn}${variantStr} x${item.quantity} = ${lineTotal} ${currency}`
    );
  });

  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push('💰 BILL SUMMARY:');
  lines.push(`• Subtotal: ${cleanSubtotal} ${currency}`);
  lines.push(`• Delivery Fee: ${cleanDeliveryFee} ${currency}`);
  lines.push(`💵 TOTAL AMOUNT: ${cleanTotal} ${currency}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━');
  lines.push('👤 CUSTOMER DETAILS:');
  lines.push(`• Name: ${customerName?.trim() || 'Guest'}`);
  lines.push(`• Phone: ${customerPhone?.trim() || 'N/A'}`);
  lines.push(`• Address: ${isDelivery ? address?.trim() || 'N/A' : 'Store Pickup'}`);
  lines.push(`• Landmark: ${isDelivery && landmark?.trim() ? landmark.trim() : 'N/A'}`);
  lines.push(`• Special Notes: ${notes?.trim() || 'None'}`);

  return lines.join('\n');
}

export function buildWhatsAppUrl(whatsappNumber, message) {
  const digits = String(whatsappNumber || '971563193914').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
