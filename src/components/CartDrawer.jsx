import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  MessageCircle,
} from 'lucide-react';
import { useStore } from '../utils/storeContext';
import {
  buildWhatsAppOrderText,
  buildWhatsAppUrl,
  formatDeliveryDistanceNote,
  formatItemNumber,
  launchWhatsAppSync,
} from '../utils/whatsapp';
import { saveCustomerOrderToHistory } from '../utils/customerOrderHistory';
import { OrderCheckoutForm, useCheckoutState } from './OrderCheckoutForm';
import { OrderConfirmationView } from './OrderConfirmationView';
import { MenuImage } from './MenuImage';
import { roundCurrency, toSafeNumber } from '../utils/pricing';

export function CartDrawer({ isOpen, onClose, onOpenOrders }) {
  const {
    cart,
    cartCount,
    cartTotal,
    updateCartQty,
    removeFromCart,
    clearCart,
    storeSettings,
    addOrder,
  } = useStore();

  const checkout = useCheckoutState('Delivery');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [syncWarning, setSyncWarning] = useState('');
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  if (!isOpen) return null;

  const brandColor = storeSettings.brandColor || '#E4002B';
  const currency = storeSettings.currency || 'DHS';
  const activeDeliveryFee = checkout.isDelivery ? checkout.activeDeliveryFee : 0;
  const grandTotal = roundCurrency(cartTotal + activeDeliveryFee);

  const handleOrderOnWhatsApp = (details) => {
    if (cart.length === 0) return;

    const orderId = `ORD-${Date.now().toString().slice(-6)}`;
    const isoNow = new Date().toISOString();
    const cleanOrderType = details.orderType === 'Pickup' ? 'Takeaway' : details.orderType;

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

    const distanceTag = formatDeliveryDistanceNote({
      orderType: cleanOrderType,
      deliveryQuote: details.deliveryQuote,
      customerLat: details.customerLat,
      customerLng: details.customerLng,
    });
    const combinedNotes = [details.notes, distanceTag].filter(Boolean).join(' ').slice(0, 500);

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
      deliveryDistanceKm: details.deliveryQuote?.distanceKm ?? null,
      deliveryIsEstimated: Boolean(details.deliveryQuote?.isEstimated),
      customerLat: details.customerLat ?? null,
      customerLng: details.customerLng ?? null,
      total: customerOrderPayload.total,
      currency,
    });

    const waUrl = buildWhatsAppUrl(storeSettings.whatsappNumber, whatsappText);

    // 1. Persist customer details & bill history synchronously on device.
    checkout.saveDetails();
    saveCustomerOrderToHistory(customerOrderPayload);

    // 2. Switch UI to Order Complete & clear active cart immediately.
    setSyncWarning('');
    setConfirmedOrder({
      orderId,
      bill: customerOrderPayload,
      message: whatsappText,
      waUrl,
      total: customerOrderPayload.total,
    });
    clearCart();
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

  const handleClose = () => {
    setConfirmedOrder(null);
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
            <OrderConfirmationView
              confirmedOrder={confirmedOrder}
              currency={currency}
              syncWarning={syncWarning}
              onClose={handleClose}
              onOpenOrders={onOpenOrders}
            />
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
                  return (
                    <div
                      key={item.cartKey}
                      className="app-card p-3 flex items-center gap-3"
                    >
                      <MenuImage
                        src={item.image}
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
            {!checkout.isValid && (
              <p className="text-[11px] text-[#B3B3BD] text-center">
                {checkout.isCalculatingFee ? (
                  'Calculating road-distance delivery fee...'
                ) : checkout.errors.range ? (
                  <span className="text-[#FF8A00] font-bold">{checkout.errors.range}</span>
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
