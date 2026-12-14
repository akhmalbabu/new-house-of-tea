import React from 'react';
import { Printer } from 'lucide-react';
import { formatItemNumber } from '../utils/whatsapp';
import { roundCurrency, toSafeNumber } from '../utils/pricing';

function formatTokenNumber(orderId) {
  const digits = String(orderId || '').replace(/\D/g, '');
  if (!digits) return String(orderId || '001');
  return digits.slice(-3);
}

function formatOrderTypeLabel(orderType) {
  const raw = String(orderType || '').toLowerCase();
  if (raw.includes('dine')) return 'DINE IN';
  if (raw.includes('delivery')) return 'DELIVERY';
  return 'TAKEAWAY';
}

function formatThermalDateTime(value) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) {
    return String(value || '');
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, '0');
  return `${day}/${month}/${year} ${hh}:${minutes}${ampm}`;
}

export function ThermalReceiptModal({
  order,
  storeSettings = {},
  brandColor = '#E4002B',
  onClose,
}) {
  if (!order) return null;

  const tokenNumber = formatTokenNumber(order.orderId);
  const orderTypeBanner = formatOrderTypeLabel(order.orderType);
  const isDelivery = orderTypeBanner === 'DELIVERY';
  const dateDisplay = formatThermalDateTime(order.createdAt || order.timestamp);

  const deliveryFee = roundCurrency(toSafeNumber(order.deliveryFee, 0));
  const totalAmount = roundCurrency(toSafeNumber(order.total, 0));
  const subtotalAmount = roundCurrency(
    toSafeNumber(order.subtotal, Math.max(0, totalAmount - deliveryFee))
  );
  const posDiscount = Math.max(
    0,
    Number((subtotalAmount + deliveryFee - totalAmount).toFixed(2))
  );
  const offerSavings = roundCurrency(
    (order.items || []).reduce((sum, it) => {
      const qty = Math.max(1, Math.round(toSafeNumber(it.quantity, 1)));
      const offerPrice = roundCurrency(toSafeNumber(it.price ?? it.unitPrice, 0));
      const origPrice = roundCurrency(toSafeNumber(it.originalPrice, offerPrice));
      return sum + (origPrice > offerPrice ? (origPrice - offerPrice) * qty : 0);
    }, 0)
  );
  const totalSaved = Number((offerSavings + posDiscount).toFixed(2));
  const displayNotes = String(order.notes || '')
    .replace(/\s*\[POS Discount:\s*-[\d.]+\s*AED\]/gi, '')
    .trim();

  const paymentLabel = String(order.paymentMethod || 'Cash').toUpperCase();
  const cashPaidNum = toSafeNumber(order.cashPaid, 0);
  const hasCashPaid = cashPaidNum > 0;
  const balancePaid = hasCashPaid ? roundCurrency(Math.max(0, cashPaidNum - totalAmount)) : 0;

  const customerName = String(order.customerName || '').trim();
  const customerPhone = String(order.customerPhone || '').trim();
  const customerAddress = String(order.address || '').trim();
  const isDefaultWalkIn =
    !customerName ||
    customerName.toLowerCase() === 'walk-in customer' ||
    customerName.toLowerCase() === 'counter guest';
  const showCustomerBlock =
    isDelivery ||
    !isDefaultWalkIn ||
    Boolean(customerPhone) ||
    (Boolean(customerAddress) && customerAddress !== 'Store Pickup');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 print:static print:inset-auto print:bg-white print:p-0 print:block"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[20px] max-w-[360px] w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto print:max-h-none print:overflow-visible print:rounded-none print:max-w-none print:p-0 print:shadow-none print:space-y-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          id="thermal-receipt"
          className="text-black bg-white font-sans leading-tight space-y-2"
        >
          {/* Top Queue / Token Number */}
          <p className="text-center text-[30px] leading-none font-black tracking-tight">
            {tokenNumber}
          </p>

          {/* Monochrome HFC Emblem */}
          <div className="thermal-logo-wrap bg-white flex justify-center my-1.5">
            <img
              src="/logo.webp"
              alt="HFC Logo"
              className="thermal-logo w-[68px] h-auto object-contain bg-white grayscale contrast-[3.2] brightness-[1.15]"
            />
          </div>

          {/* Cafeteria Header */}
          <div className="text-center pb-2 border-b border-black space-y-0.5">
            <p className="text-[14px] font-bold uppercase tracking-tight">
              {storeSettings.nameEn || 'NEW HOUSE OF TEA CAFETERIA'}
            </p>
            <p dir="rtl" className="font-arabic text-[12px]">
              {storeSettings.nameAr || 'كافتيريا نيو هوس اوف تي'}
            </p>
            <p className="text-[10px] font-normal">
              Opp. Al Naeem Mall, Al Dhait Airport Rd
            </p>
            <p className="text-[10px] font-normal">Ras Al Khaimah, UAE</p>
            <p className="text-[10px] font-normal">
              Tel: {storeSettings.displayPhone || '056-319 3914'} |{' '}
              {storeSettings.landline || '07-235 9914'}
            </p>
          </div>

          {/* Order Type Banner */}
          <p className="text-center text-[14px] font-extrabold uppercase tracking-wide pt-0.5">
            {orderTypeBanner}
          </p>

          {/* 3-Column Metadata Row */}
          <div className="grid grid-cols-3 gap-1 text-[10px] pb-1.5 border-b border-black">
            <div className="text-left min-w-0">
              <p className="text-[9px] uppercase font-bold">Bill No</p>
              <p className="font-semibold truncate">#{order.orderId}</p>
            </div>
            <div className="text-center min-w-0">
              <p className="text-[9px] uppercase font-bold">Date &amp; Time</p>
              <p className="font-semibold whitespace-nowrap">{dateDisplay}</p>
            </div>
            <div className="text-right min-w-0">
              <p className="text-[9px] uppercase font-bold">Staff</p>
              <p className="font-semibold truncate">
                {order.staffName || (order.source === 'customer' ? 'Online' : 'Counter')}
              </p>
            </div>
          </div>

          {/* Customer Info (only if provided / Delivery) */}
          {showCustomerBlock && (
            <div className="text-[10px] pb-1.5 border-b border-dashed border-black space-y-0.5">
              <p>
                <span className="font-bold">Customer:</span>{' '}
                {customerName || 'Walk-in Customer'}
                {customerPhone ? ` (${customerPhone})` : ''}
              </p>
              {isDelivery && customerAddress && customerAddress !== 'Store Pickup' && (
                <p>
                  <span className="font-bold">Address:</span> {customerAddress}
                  {order.landmark ? ` • ${order.landmark}` : ''}
                </p>
              )}
            </div>
          )}

          {/* Itemized Table */}
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-y border-black text-[11px] font-bold">
                <th className="text-left py-1 pr-1 w-9">Qty</th>
                <th className="text-left py-1 px-1">Item Name</th>
                <th className="text-right py-1 pl-1 w-16">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(order.items || []).map((it, idx) => {
                const qty = Math.max(1, roundCurrency(toSafeNumber(it.quantity, 1)));
                const offerPrice = roundCurrency(toSafeNumber(it.price ?? it.unitPrice, 0));
                const origPrice = roundCurrency(toSafeNumber(it.originalPrice, offerPrice));
                const hasOffer = origPrice > offerPrice;
                const itemSaveTotal = hasOffer ? roundCurrency((origPrice - offerPrice) * qty) : 0;
                const lineTotal = roundCurrency(offerPrice * qty);
                return (
                  <tr key={idx} className="align-top text-[11.5px] font-normal uppercase">
                    <td className="py-1 pr-1 text-left tabular-nums">{qty}</td>
                    <td className="py-1 px-1 text-left break-words">
                      <span>
                        [{formatItemNumber(it)}] {it.nameEn}
                      </span>
                      {it.variantLabel && (
                        <span className="block text-[10px] normal-case">
                          {it.variantLabel}
                        </span>
                      )}
                      {hasOffer && (
                        <span className="block text-[9.5px] normal-case">
                          Reg: {origPrice.toFixed(2)} | Offer: {offerPrice.toFixed(2)} (Save{' '}
                          {itemSaveTotal.toFixed(2)})
                        </span>
                      )}
                    </td>
                    <td className="py-1 pl-1 text-right tabular-nums whitespace-nowrap">
                      {lineTotal.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Totals Block */}
          <div className="border-t border-dashed border-black pt-1.5 space-y-1">
            {(offerSavings > 0 || posDiscount > 0 || deliveryFee > 0) && (
              <>
                <div className="flex justify-between text-[11px]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{subtotalAmount.toFixed(2)}</span>
                </div>
                {posDiscount > 0 && (
                  <div className="flex justify-between text-[11px]">
                    <span>POS Discount</span>
                    <span className="tabular-nums">-{posDiscount.toFixed(2)}</span>
                  </div>
                )}
                {deliveryFee > 0 && (
                  <div className="flex justify-between text-[11px]">
                    <span>Delivery Fee</span>
                    <span className="tabular-nums">{deliveryFee.toFixed(2)}</span>
                  </div>
                )}
              </>
            )}
            <div className="flex justify-between items-baseline text-[16px] font-black pb-1 border-b-[3px] border-double border-black">
              <span>TOTAL</span>
              <span className="tabular-nums">{totalAmount.toFixed(2)}</span>
            </div>
            {totalSaved > 0 && (
              <div className="mt-1.5 py-1 px-2 border border-dashed border-black text-center text-[12px] font-black tracking-wide">
                YOU SAVED : {totalSaved.toFixed(2)} AED
              </div>
            )}
          </div>

          {/* Aligned Settlement Block */}
          <div className="text-[11px] pt-1 space-y-0.5 border-b border-dashed border-black pb-1.5">
            <div className="grid grid-cols-[96px_12px_1fr]">
              <span>Settled By</span>
              <span>:</span>
              <span className="font-bold">{paymentLabel}</span>
            </div>
            <div className="grid grid-cols-[96px_12px_1fr]">
              <span>Bill Amount</span>
              <span>:</span>
              <span className="font-bold tabular-nums">{totalAmount.toFixed(2)}</span>
            </div>
            {hasCashPaid && (
              <>
                <div className="grid grid-cols-[96px_12px_1fr]">
                  <span>Cash Paid</span>
                  <span>:</span>
                  <span className="tabular-nums">{cashPaidNum.toFixed(2)}</span>
                </div>
                <div className="grid grid-cols-[96px_12px_1fr]">
                  <span>Balance Paid</span>
                  <span>:</span>
                  <span className="font-bold tabular-nums">{balancePaid.toFixed(2)}</span>
                </div>
              </>
            )}
          </div>

          {displayNotes && (
            <p className="text-[10px] border-b border-dashed border-black pb-1.5">
              <span className="font-bold">Notes:</span> {displayNotes}
            </p>
          )}

          {/* Footer */}
          <p className="text-center text-[12px] font-bold pt-1">Thank You</p>
        </div>

        <div className="flex gap-2 print:hidden no-print pt-1">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 rounded-full text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
            }}
          >
            <Printer className="w-4 h-4" />
            <span>Print Now</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-full bg-gray-100 text-[#1A1615] font-bold text-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
