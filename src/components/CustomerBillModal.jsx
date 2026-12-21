import React from 'react';
import { X, RotateCcw, Receipt, MessageCircle, ExternalLink } from 'lucide-react';
import {
  buildWhatsAppOrderText,
  buildWhatsAppUrl,
  formatItemNumber,
  formatOrderTimestamp,
} from '../utils/whatsapp';
import { roundCurrency, toSafeNumber } from '../utils/pricing';

export function CustomerBillModal({
  order,
  storeSettings = {},
  currency = 'DHS',
  brandColor = '#E4002B',
  onClose,
  onReorder,
}) {
  if (!order) return null;

  const items = Array.isArray(order.items) ? order.items : [];
  const whatsappMessage = buildWhatsAppOrderText({
    orderId: order.orderId,
    storeName: storeSettings.nameEn,
    storeNameAr: storeSettings.nameAr,
    storePhone: storeSettings.displayPhone,
    storeLandline: storeSettings.landline,
    storeAddress: storeSettings.address,
    storeInstagram: storeSettings.instagram,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    orderType: order.orderType,
    address: order.address,
    landmark: order.landmark,
    notes: order.notes,
    items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    deliveryDistanceKm: order.distanceKm ?? null,
    deliveryIsEstimated: Boolean(order.isEstimated),
    customerLat: order.customerLat ?? null,
    customerLng: order.customerLng ?? null,
    total: order.total,
    currency,
  });
  const whatsappUrl = buildWhatsAppUrl(storeSettings.whatsappNumber, whatsappMessage);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] bg-[#0B0B0D] border border-[#2A2A32] text-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#16161A] px-5 py-4 border-b border-[#2A2A32] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-white shadow-md"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
              }}
            >
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Digital Receipt</h2>
              <p className="text-xs text-[#B3B3BD]">Order #{order.orderId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center text-white hover:border-[#FF6B00] cursor-pointer"
            aria-label="Close digital bill"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="app-card p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-[#2A2A32] pb-2">
              <div>
                <p className="font-extrabold text-white text-sm">
                  {storeSettings.nameEn || 'New House of Tea Cafeteria'}
                </p>
                {storeSettings.nameAr && (
                  <p dir="rtl" className="font-arabic text-[#FF8A00] text-[11px] text-right sm:text-left">
                    {storeSettings.nameAr}
                  </p>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-[#FF8A00] text-[10px] font-extrabold uppercase">
                {order.orderType || 'Delivery'}
              </span>
            </div>

            <div className="space-y-1 text-[#B3B3BD] pt-1">
              <div className="flex justify-between">
                <span>Date &amp; Time</span>
                <span className="text-white font-bold">
                  {formatOrderTimestamp(order.createdAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Customer</span>
                <span className="text-white font-bold">{order.customerName}</span>
              </div>
              {order.customerPhone && (
                <div className="flex justify-between">
                  <span>Phone</span>
                  <span className="text-white font-bold">{order.customerPhone}</span>
                </div>
              )}
              {order.address && order.address !== 'Store Pickup' && (
                <div className="flex justify-between gap-4">
                  <span className="shrink-0">Address</span>
                  <span className="text-white text-right">
                    {order.address}
                    {order.landmark ? ` (${order.landmark})` : ''}
                  </span>
                </div>
              )}
              {order.notes && (
                <div className="flex justify-between gap-4">
                  <span className="shrink-0">Notes</span>
                  <span className="text-white text-right">{order.notes}</span>
                </div>
              )}
            </div>
          </div>

          <div className="app-card p-4 space-y-2.5 text-xs">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B3B3BD] border-b border-[#2A2A32] pb-2">
              Order Items ({items.length})
            </p>
            <div className="space-y-2">
              {items.map((it, idx) => {
                const qty = Math.max(1, Math.round(toSafeNumber(it.qty ?? it.quantity, 1)));
                const unitPrice = roundCurrency(toSafeNumber(it.price ?? it.unitPrice, 0));
                const lineTotal = roundCurrency(unitPrice * qty);
                const variantText = it.variantLabel || it.variant || '';
                return (
                  <div key={idx} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-white font-bold">
                        {qty}x <span className="text-[#FF8A00]">[{formatItemNumber(it)}]</span>{' '}
                        {it.nameEn}
                        {variantText ? ` (${variantText})` : ''}
                      </p>
                      <p className="text-[11px] text-[#B3B3BD]">
                        {unitPrice} {currency} each
                      </p>
                    </div>
                    <span className="font-extrabold text-[#FF8A00] shrink-0">
                      {lineTotal} {currency}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-[#2A2A32] pt-2.5 space-y-1">
              <div className="flex justify-between text-[#B3B3BD]">
                <span>Subtotal</span>
                <span className="text-white font-bold">
                  {roundCurrency(toSafeNumber(order.subtotal, order.total))} {currency}
                </span>
              </div>
              {toSafeNumber(order.deliveryFee, 0) > 0 && (
                <div className="flex justify-between text-[#B3B3BD]">
                  <span>Delivery Fee</span>
                  <span className="text-white font-bold">
                    {roundCurrency(toSafeNumber(order.deliveryFee, 0))} {currency}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center pt-1.5 border-t border-[#2A2A32]">
                <span className="text-sm font-extrabold text-white">Grand Total</span>
                <span className="text-lg font-extrabold text-[#FF8A00]">
                  {roundCurrency(toSafeNumber(order.total, 0))} {currency}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[#16161A] px-4 pt-3.5 pb-[max(env(safe-area-inset-bottom),16px)] border-t border-[#2A2A32] flex flex-col sm:flex-row gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onReorder(order);
            }}
            className="flex-1 py-3 px-4 rounded-full text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
            style={{
              background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
            }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reorder Items</span>
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="py-3 px-4 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Send / View on WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
