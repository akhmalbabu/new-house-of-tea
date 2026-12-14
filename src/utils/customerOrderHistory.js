export const CUSTOMER_ORDER_HISTORY_KEY = 'nhot_customer_order_history';
const HISTORY_SYNC_EVENT = 'nhot-order-history-updated';

export function readCustomerOrderHistory() {
  try {
    const raw = localStorage.getItem(CUSTOMER_ORDER_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomerOrderToHistory(order) {
  if (!order || !order.orderId) return readCustomerOrderHistory();
  try {
    const existing = readCustomerOrderHistory().filter(
      (entry) => entry && entry.orderId !== order.orderId
    );
    const billRecord = {
      orderId: String(order.orderId),
      createdAt: String(order.createdAt || new Date().toISOString()),
      customerName: String(order.customerName || 'Customer'),
      customerPhone: String(order.customerPhone || ''),
      orderType: String(order.orderType || 'Delivery'),
      address: String(order.address || ''),
      landmark: String(order.landmark || ''),
      notes: String(order.notes || ''),
      paymentMethod: String(order.paymentMethod || 'Cash on Delivery'),
      items: Array.isArray(order.items) ? order.items : [],
      subtotal: Number(order.subtotal || 0),
      deliveryFee: Number(order.deliveryFee || 0),
      total: Number(order.total || 0),
    };
    const next = [billRecord, ...existing];
    localStorage.setItem(CUSTOMER_ORDER_HISTORY_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(HISTORY_SYNC_EVENT));
    return next;
  } catch {
    return readCustomerOrderHistory();
  }
}

export function subscribeCustomerOrderHistory(listener) {
  if (typeof window === 'undefined') return () => {};
  const onUpdate = () => listener(readCustomerOrderHistory());
  window.addEventListener(HISTORY_SYNC_EVENT, onUpdate);
  return () => window.removeEventListener(HISTORY_SYNC_EVENT, onUpdate);
}
