import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Minus,
  Plus,
  MessageCircle,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Receipt,
} from 'lucide-react';
import { useStore } from '../utils/storeContext';
import {
  buildWhatsAppOrderText,
  buildWhatsAppUrl,
  formatItemNumber,
  formatOrderTimestamp,
  launchWhatsAppSync,
} from '../utils/whatsapp';
import { saveCustomerOrderToHistory } from '../utils/customerOrderHistory';
import { OrderCheckoutForm, useCheckoutState } from './OrderCheckoutForm';
import { MenuImage } from './MenuImage';
import { roundCurrency, toSafeNumber } from '../utils/pricing';
import { buildDeliveryOrderMetadata } from '../utils/deliveryDistance';

export function QuickOrderModal({ payload, onClose, onOpenOrders }) {
  const { storeSettings, addOrder } = useStore();
  const checkout = useCheckoutState('Delivery');

  const [qty, setQty] = useState(1);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [copied, setCopied] = useState(false);
  const [syncWarning, setSyncWarning] = useState('');
  const copyTimerRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (payload) {
      setQty(payload.quantity || 1);
      setConfirmedOrder(null);
      setSyncWarning('');
      checkout.resetForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload]);

  if (!payload) return null;

  const { item, variant } = payload;
  const brandColor = storeSettings.brandColor || '#E4002B';
  const currency = storeSettings.currency || 'DHS';

  const unitPrice = roundCurrency(variant ? toSafeNumber(variant.price, 0) : toSafeNumber(item.price, 0));
  const rawOriginal = roundCurrency(
    variant ? toSafeNumber(variant.originalPrice, unitPrice) : toSafeNumber(item.originalPrice, unitPrice)
  );
  const originalPrice = rawOriginal > unitPrice ? rawOriginal : unitPrice;
  const subtotal = roundCurrency(unitPrice * qty);
  const activeDeliveryFee = checkout.isDelivery ? toSafeNumber(checkout.activeDeliveryFee, 0) : 0;
  const grandTotal = roundCurrency(subtotal + activeDeliveryFee);
  const itemNum = formatItemNumber(item);

  const handlePlaceOrder = (details) => {
    const orderId = `ORD-${Date.now().toString().slice(-6)}`;
    const isoNow = new Date().toISOString();
    const cleanOrderType = details.orderType === 'Pickup' ? 'Takeaway' : details.orderType;
    const isDeliveryOrder = cleanOrderType === 'Delivery';
    const variantStr = variant ? String(variant.label || '') : '';

    const orderItem = {
      itemId: item.id,
      itemNumber: itemNum,
      nameEn: item.nameEn,
      nameAr: item.nameAr || '',
      variantId: variant ? variant.id : 'default',
      variant: variantStr,
      variantLabel: variantStr,
      qty,
      quantity: qty,
      price: unitPrice,
      unitPrice,
      originalPrice,
    };

    const distanceTag =
      isDeliveryOrder && details.deliveryQuote?.distanceKm !== undefined
        ? `[Dist: ${details.deliveryQuote.distanceKm} km${
            details.deliveryQuote.isEstimated ? ' est' : ''
          }${
            details.customerLat !== null && details.customerLng !== null
              ? ` | Pin: ${Number(details.customerLat).toFixed(5)},${Number(
                  details.customerLng
                ).toFixed(5)}`
              : ''
          }]`
        : '';
    const combinedNotes = [details.notes, distanceTag].filter(Boolean).join(' ').slice(0, 500);

    const deliveryMeta = buildDeliveryOrderMetadata({
      isDelivery: isDeliveryOrder,
      customerLat: details.customerLat,
      customerLng: details.customerLng,
      quote: details.deliveryQuote,
      deliveryFee: details.deliveryFee,
      deliverySource:
        details.deliveryQuote?.source || (isDeliveryOrder ? 'flat_fee' : 'pickup'),
      areaPreset: details.areaPreset,
    });

    const customerOrderPayload = {
      orderId,
      source: 'customer',
      createdAt: isoNow,
      timestamp: isoNow,
      customerName: details.customerName?.trim() || 'Customer',
      customerPhone: details.customerPhone?.trim() || '',
      orderType: cleanOrderType,
      address: details.address || '',
      landmark: details.landmark || '',
      notes: combinedNotes,
      paymentMethod: 'Cash on Delivery',
      items: [orderItem],
      subtotal: Number(details.subtotal),
      deliveryFee: Number(details.deliveryFee || 0),
      total: Number(details.total),
      status: 'Pending',
      ...deliveryMeta,
    };

    const whatsappText = buildWhatsAppOrderText({
      orderId,
      storeName: storeSettings.nameEn,
      storeNameAr: storeSettings.nameAr,
      storePhone: storeSettings.displayPhone,
      storeLandline: storeSettings.landline,
      storeAddress: storeSettings.address,
      storeInstagram: storeSettings.instagram,
      customerName: customerOrderPayload.customerName,
      customerPhone: customerOrderPayload.customerPhone,
      orderType: cleanOrderType,
      address: customerOrderPayload.address,
      landmark: customerOrderPayload.landmark,
      notes: details.notes || '',
      items: [orderItem],
      subtotal: customerOrderPayload.subtotal,
      deliveryFee: customerOrderPayload.deliveryFee,
      deliveryDistanceKm: isDeliveryOrder ? details.deliveryQuote?.distanceKm ?? null : null,
      deliveryIsEstimated: Boolean(details.deliveryQuote?.isEstimated),
      customerLat: isDeliveryOrder ? details.customerLat ?? null : null,
      customerLng: isDeliveryOrder ? details.customerLng ?? null : null,
      total: customerOrderPayload.total,
      currency,
    });

    const waUrl = buildWhatsAppUrl(storeSettings.whatsappNumber, whatsappText);

    // 1. Persist customer details & bill history synchronously on device.
    checkout.saveDetails();
    saveCustomerOrderToHistory(customerOrderPayload);

    // 2. Switch UI to Order Complete immediately.
    setSyncWarning('');
    setConfirmedOrder({
      orderId,
      bill: customerOrderPayload,
      message: whatsappText,
      waUrl,
      total: customerOrderPayload.total,
    });
    checkout.resetForm();

    // 3. Fire non-blocking Firestore save in background (1-retry inside addOrder).
    addOrder(customerOrderPayload)
      .then((saveResult) => {
        if (isMountedRef.current && saveResult && !saveResult.ok) {
          setSyncWarning(saveResult.error || 'Could not sync order to cloud.');
        }
      })
      .catch((error) => {
        if (isMountedRef.current) {
          setSyncWarning(error?.message || 'Could not sync order to cloud.');
        }
      });

    // 4. Launch WhatsApp synchronously in the exact same click tick (0ms).
    launchWhatsAppSync(waUrl);
  };

  const handleCopy = async () => {
    if (!confirmedOrder?.message) return;
    try {
      await navigator.clipboard.writeText(confirmedOrder.message);
      setCopied(true);
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restrictions.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] bg-[#0B0B0D] border border-[#2A2A32] text-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#16161A] px-5 py-4 border-b border-[#2A2A32] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-extrabold text-white">
              {confirmedOrder ? 'Order Complete' : 'Quick Order & Delivery Details'}
            </h2>
            <p className="text-xs text-[#B3B3BD]">
              {confirmedOrder
                ? `Bill #${confirmedOrder.orderId}`
                : `[${itemNum}] ${item.nameEn}${variant?.label ? ` (${variant.label})` : ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center text-white hover:border-[#FF6B00] cursor-pointer"
            aria-label="Close quick order modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-[max(env(safe-area-inset-bottom),16px)] space-y-4">
          {confirmedOrder ? (
            <div className="space-y-4">
              <div className="app-card p-5 text-center space-y-2">
                <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  Order Complete!
                </h3>
                <p className="text-xs text-[#B3B3BD]">
                  Order <span className="font-bold text-[#FF8A00]">#{confirmedOrder.orderId}</span> ({confirmedOrder.total} {currency}) is saved to your device Orders tab and sent to the kitchen.
                </p>
                {syncWarning && (
                  <p className="text-[11px] font-bold text-[#FF8A00] bg-[#E4002B]/15 border border-[#E4002B]/30 px-3 py-1.5 rounded-xl">
                    Cloud notice: {syncWarning} Tap Open WhatsApp Message below to send directly.
                  </p>
                )}
              </div>

              {/* Digital Bill Summary */}
              <div className="app-card p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between border-b border-[#2A2A32] pb-2">
                  <span className="font-extrabold uppercase tracking-wider text-[#B3B3BD] flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-[#FF8A00]" />
                    Digital Bill
                  </span>
                  <span className="text-[11px] text-[#B3B3BD]">
                    {formatOrderTimestamp(confirmedOrder.bill.createdAt)}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {confirmedOrder.bill.items.map((it, idx) => {
                    const lineQty = it.qty ?? it.quantity ?? 1;
                    const price = roundCurrency(toSafeNumber(it.price ?? it.unitPrice, 0));
                    return (
                      <div key={idx} className="flex justify-between gap-2">
                        <span className="text-white">
                          {lineQty}x <span className="text-[#FF8A00] font-bold">[{it.itemNumber}]</span>{' '}
                          {it.nameEn}
                          {it.variant ? ` (${it.variant})` : ''}
                        </span>
                        <span className="font-bold text-[#FF8A00] shrink-0">
                          {roundCurrency(price * lineQty)} {currency}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-[#2A2A32] pt-2 space-y-1">
                  <div className="flex justify-between text-[#B3B3BD]">
                    <span>Subtotal</span>
                    <span>{confirmedOrder.bill.subtotal} {currency}</span>
                  </div>
                  {confirmedOrder.bill.deliveryFee > 0 && (
                    <div className="flex justify-between text-[#B3B3BD]">
                      <span>Delivery Fee</span>
                      <span>{confirmedOrder.bill.deliveryFee} {currency}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-extrabold text-white pt-1">
                    <span>Total</span>
                    <span className="text-[#FF8A00]">{confirmedOrder.bill.total} {currency}</span>
                  </div>
                </div>
              </div>

              <div className="app-card p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#B3B3BD]">
                    WhatsApp Message
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Text'}
                  </button>
                </div>
                <pre className="text-xs bg-[#0B0B0D] p-3.5 rounded-xl whitespace-pre-wrap font-sans text-white leading-relaxed border border-[#2A2A32]">
                  {confirmedOrder.message}
                </pre>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <a
                  href={confirmedOrder.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-3.5 px-5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>Open WhatsApp Message</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-3.5 px-6 rounded-full bg-[#16161A] text-white font-bold text-sm border border-[#2A2A32] cursor-pointer"
                >
                  Back to Menu
                </button>
              </div>

              {onOpenOrders && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrders();
                  }}
                  className="w-full py-2.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs font-bold text-[#FF8A00] hover:border-[#FF6B00] cursor-pointer"
                >
                  View Saved Order History
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="app-card p-3 flex items-center gap-3">
                <MenuImage
                  src={item.image}
                  alt={item.nameEn}
                  eager
                  wrapperClassName="w-16 aspect-[3/4] rounded-xl shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-extrabold text-white truncate">
                    <span className="text-[#FF8A00] mr-1">[{itemNum}]</span>
                    {item.nameEn}
                  </p>
                  {item.nameAr && (
                    <p dir="rtl" className="font-arabic text-[11px] text-[#B3B3BD] truncate text-right">
                      {item.nameAr}
                    </p>
                  )}
                  {variant?.label && (
                    <p className="text-xs text-[#B3B3BD] truncate">{variant.label}</p>
                  )}
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-base font-extrabold text-[#FF8A00]">
                      {subtotal} {currency}
                    </span>

                    <div className="flex items-center gap-1 bg-[#0B0B0D] rounded-full p-0.5 border border-[#2A2A32]">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="w-7 h-7 rounded-full bg-[#16161A] flex items-center justify-center text-white cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-extrabold text-white">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => q + 1)}
                        className="w-7 h-7 rounded-full bg-[#16161A] flex items-center justify-center text-white cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <OrderCheckoutForm
                formId="quick-whatsapp-form"
                checkout={checkout}
                subtotal={subtotal}
                currency={currency}
                brandColor={brandColor}
                storeInfo={storeSettings}
                onSubmit={handlePlaceOrder}
              />
            </>
          )}
        </div>

        {!confirmedOrder && (
          <div className="bg-[#16161A] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)] border-t border-[#2A2A32] space-y-2 shrink-0">
            {!checkout.isValid && (
              <p className="text-[11px] text-[#B3B3BD] text-center">
                {checkout.isCalculatingFee ? (
                  'Calculating road-distance delivery fee...'
                ) : checkout.errors.range ? (
                  <span className="text-[#FF8A00] font-bold">{checkout.errors.range}</span>
                ) : checkout.errors.location ? (
                  <span className="text-[#FF8A00] font-bold">{checkout.errors.location}</span>
                ) : (
                  <>
                    Complete required fields (<span className="text-[#E4002B] font-bold">*</span>) to enable WhatsApp ordering
                  </>
                )}
              </p>
            )}
            <button
              type="submit"
              form="quick-whatsapp-form"
              disabled={!checkout.isValid}
              className="w-full py-3.5 px-5 rounded-full text-white font-extrabold text-sm shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
              }}
            >
              <MessageCircle className="w-5 h-5" />
              <span>Place Order / Send on WhatsApp • {grandTotal} {currency}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
