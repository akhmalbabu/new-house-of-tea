import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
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
import { getOfferImageUrl } from '../utils/specialOffers';

export function CartDrawer({ isOpen, onClose, onOpenOrders }) {
  const {
    cart,
    cartCount,
    cartTotal,
    updateCartQty,
    removeFromCart,
    clearCart,
    storeSettings,
    specialOffers,
    addOrder,
  } = useStore();

  const checkout = useCheckoutState('Delivery');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const copyTimerRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const brandColor = storeSettings.brandColor || '#E4002B';
  const currency = storeSettings.currency || 'DHS';
  const activeDeliveryFee = checkout.isDelivery ? toSafeNumber(checkout.activeDeliveryFee, 0) : 0;
  const grandTotal = roundCurrency(cartTotal + activeDeliveryFee);

  const handleOrderOnWhatsApp = async (details) => {
    if (cart.length === 0 || isSubmitting) return;

    const orderId = `ORD-${Date.now().toString().slice(-6)}`;
    const isoNow = new Date().toISOString();
    const cleanOrderType = details.orderType === 'Pickup' ? 'Takeaway' : details.orderType;
    const isDeliveryOrder = cleanOrderType === 'Delivery';

    // Snapshot items before clearing cart so the confirmation view never reads empty cart state.
    const itemsSnapshot = cart.map((c) => {
      const qty = Math.max(1, Math.round(toSafeNumber(c.quantity, 1)));
      const unitPrice = roundCurrency(toSafeNumber(c.unitPrice ?? c.price, 0));
      const origRaw = roundCurrency(toSafeNumber(c.originalPrice, unitPrice));
      const originalPrice = origRaw > unitPrice ? origRaw : unitPrice;
      const variantStr = String(c.variantLabel || c.variant || '');
      return {
        cartKey: c.cartKey,
        itemId: c.itemId,
        itemNumber: formatItemNumber(c),
        nameEn: c.nameEn,
        nameAr: c.nameAr || '',
        variantId: c.variantId || 'default',
        variant: variantStr,
        variantLabel: variantStr,
        qty,
        quantity: qty,
        price: unitPrice,
        unitPrice,
        originalPrice,
      };
    });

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
      items: itemsSnapshot,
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
      items: itemsSnapshot,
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

    setSubmitError('');
    setIsSubmitting(true);

    try {
      const saveResult = await addOrder(customerOrderPayload);
      if (!saveResult?.ok) {
        if (isMountedRef.current) {
          setSubmitError(
            saveResult?.error ||
              'Failed to save your order to the kitchen system. Your cart is still intact — please try again.'
          );
        }
        return;
      }

      const persistedBill = saveResult.order || customerOrderPayload;

      // Persist customer details & local order bill ONLY after Firestore confirms write.
      checkout.saveDetails();
      saveCustomerOrderToHistory(persistedBill);

      if (isMountedRef.current) {
        setConfirmedOrder({
          orderId,
          bill: persistedBill,
          message: whatsappText,
          waUrl,
          total: customerOrderPayload.total,
        });
      }
      clearCart();
      checkout.resetForm();
      launchWhatsAppSync(waUrl);
    } catch (error) {
      if (isMountedRef.current) {
        setSubmitError(
          error?.message ||
            'Failed to save your order to the kitchen system. Your cart is still intact — please try again.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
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

  const handleClose = () => {
    setConfirmedOrder(null);
    setSubmitError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 animate-fade-in"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-[540px] bg-[#0B0B0D] border border-[#2A2A32] text-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-slide-up"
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
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                {confirmedOrder ? 'Order Complete' : 'Your Order Cart'}
              </h2>
              <p className="text-xs text-[#B3B3BD]">
                {confirmedOrder
                  ? `Bill #${confirmedOrder.orderId}`
                  : `${cartCount} ${cartCount === 1 ? 'item' : 'items'} • `}
                {!confirmedOrder && (
                  <span className="font-extrabold text-[#FF8A00]">
                    {cartTotal} {currency}
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center text-white hover:border-[#FF6B00] cursor-pointer"
            aria-label="Close cart"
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
                    const qty = it.qty ?? it.quantity ?? 1;
                    const price = roundCurrency(toSafeNumber(it.price ?? it.unitPrice, 0));
                    return (
                      <div key={idx} className="flex justify-between gap-2">
                        <span className="text-white">
                          {qty}x <span className="text-[#FF8A00] font-bold">[{it.itemNumber}]</span>{' '}
                          {it.nameEn}
                          {it.variant ? ` (${it.variant})` : ''}
                        </span>
                        <span className="font-bold text-[#FF8A00] shrink-0">
                          {roundCurrency(price * qty)} {currency}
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
                  onClick={handleClose}
                  className="py-3.5 px-6 rounded-full bg-[#16161A] text-white font-bold text-sm border border-[#2A2A32] cursor-pointer"
                >
                  Back to Menu
                </button>
              </div>

              {onOpenOrders && (
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onOpenOrders();
                  }}
                  className="w-full py-2.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs font-bold text-[#FF8A00] hover:border-[#FF6B00] cursor-pointer"
                >
                  View Saved Order History
                </button>
              )}
            </div>
          ) : cart.length === 0 ? (
            <div className="app-card p-8 text-center space-y-3 my-6">
              <div className="w-16 h-16 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center mx-auto text-[#B3B3BD]">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <h3 className="text-base font-extrabold text-white">Your cart is empty</h3>
              <p className="text-xs text-[#B3B3BD] max-w-[260px] mx-auto">
                Tap Add to Cart or WhatsApp Order on any crispy fried chicken bucket, zinker burger, wrap, or mojito.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-6 py-2.5 rounded-full text-white text-xs font-extrabold cursor-pointer"
                  style={{
                    background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                  }}
                >
                  Browse Menu
                </button>
                {onOpenOrders && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenOrders();
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs font-bold text-white cursor-pointer"
                  >
                    My Orders
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {cart.map((item) => {
                  const itemNum = formatItemNumber(item);
                  const liveOffer = item.itemId?.startsWith('sp-')
                    ? specialOffers.find((o) => `sp-${o.id}` === item.itemId)
                    : null;
                  const itemImage = liveOffer
                    ? getOfferImageUrl(liveOffer.image, liveOffer.updatedAt || liveOffer.createdAt)
                    : getOfferImageUrl(item.image, item.updatedAt);
                  return (
                    <div
                      key={item.cartKey}
                      className="app-card p-3 flex items-center gap-3"
                    >
                      <MenuImage
                        src={itemImage}
                        alt={item.nameEn}
                        eager
                        wrapperClassName="w-16 aspect-[3/4] rounded-xl shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-white truncate">
                              <span className="text-[#FF8A00] mr-1">[{itemNum}]</span>
                              {item.nameEn}
                              {item.variantLabel ? ` - ${item.variantLabel}` : ''}
                            </p>
                            <p dir="rtl" className="font-arabic text-[11px] text-[#B3B3BD] truncate text-right">
                              {item.nameAr}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.cartKey)}
                            className="text-[#B3B3BD] hover:text-[#E4002B] p-1 cursor-pointer"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-2">
                          <span className="text-base font-extrabold text-[#FF8A00]">
                            {roundCurrency(toSafeNumber(item.unitPrice) * toSafeNumber(item.quantity, 1))} {currency}
                          </span>

                          <div className="flex items-center gap-1 bg-[#0B0B0D] rounded-full p-0.5 border border-[#2A2A32]">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.cartKey, -1)}
                              className="w-7 h-7 rounded-full bg-[#16161A] flex items-center justify-center text-white cursor-pointer"
                              aria-label="Decrease"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-xs font-extrabold text-white">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.cartKey, 1)}
                              className="w-7 h-7 rounded-full bg-[#16161A] flex items-center justify-center text-white cursor-pointer"
                              aria-label="Increase"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <OrderCheckoutForm
                formId="whatsapp-checkout-form"
                checkout={checkout}
                subtotal={cartTotal}
                currency={currency}
                brandColor={brandColor}
                storeInfo={storeSettings}
                onSubmit={handleOrderOnWhatsApp}
              />
            </>
          )}
        </div>

        {!confirmedOrder && cart.length > 0 && (
          <div className="bg-[#16161A] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)] border-t border-[#2A2A32] space-y-2 shrink-0">
            {submitError && (
              <p className="text-[11px] font-bold text-[#FF8A00] bg-[#E4002B]/20 border border-[#E4002B]/40 px-3 py-2 rounded-xl text-center">
                {submitError}
              </p>
            )}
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
                    Complete required fields (<span className="text-[#E4002B] font-bold">*</span>) to place your order
                  </>
                )}
              </p>
            )}
            <button
              type="submit"
              form="whatsapp-checkout-form"
              disabled={!checkout.isValid || isSubmitting}
              className="w-full py-3.5 px-5 rounded-full text-white font-extrabold text-sm shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
              }}
            >
              <MessageCircle className="w-5 h-5" />
              <span>
                {isSubmitting
                  ? 'Confirming Order...'
                  : `Place Order / Send on WhatsApp • ${grandTotal} ${currency}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
