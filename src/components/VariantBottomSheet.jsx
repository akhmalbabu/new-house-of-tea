import React, { useState, useEffect } from 'react';
import { X, Minus, Plus, Check, ShoppingCart, MessageCircle } from 'lucide-react';
import { formatItemNumber } from '../utils/whatsapp';
import { getVariantPricing, getItemPricing, roundCurrency } from '../utils/pricing';
import { MenuImage } from './MenuImage';

export function VariantBottomSheet({
  item,
  mode = 'cart',
  currency = 'DHS',
  brandColor = '#E4002B',
  onClose,
  onAdd,
  onOrderWhatsApp,
}) {
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (item) {
      setSelectedVariant(item.variants?.[0] || null);
      setQty(1);
    }
  }, [item]);

  if (!item) return null;

  const hasVariants = item.variants && item.variants.length > 0;
  const activePricing = selectedVariant
    ? getVariantPricing(selectedVariant, 0)
    : getItemPricing(item);

  const lineTotal = roundCurrency(activePricing.dealPrice * qty);
  const lineOriginalTotal = roundCurrency(activePricing.originalPrice * qty);
  const lineSavedTotal = roundCurrency(activePricing.savedAmount * qty);
  const itemNum = formatItemNumber(item);

  const handleConfirmCart = () => {
    onAdd(item, selectedVariant, qty);
    onClose();
  };

  const handleConfirmWhatsApp = () => {
    if (onOrderWhatsApp) {
      onOrderWhatsApp(item, selectedVariant, qty);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] bg-[#16161A] border border-[#2A2A32] rounded-t-[24px] sm:rounded-[24px] overflow-hidden shadow-2xl animate-slide-up max-h-[90vh] flex flex-col text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top 3:4 image + header */}
        <div className="relative p-4 sm:p-5 bg-[#0B0B0D] border-b border-[#2A2A32] shrink-0 flex items-start gap-3.5">
          <MenuImage
            src={item.image}
            alt={item.nameEn}
            eager
            wrapperClassName="w-24 sm:w-28 aspect-[3/4] rounded-2xl border border-[#2A2A32] shrink-0 shadow-lg"
          />

          <div className="flex-1 min-w-0 pr-8 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="px-2 py-0.5 rounded-lg text-white text-xs font-extrabold"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                {itemNum}
              </span>
              {item.badge && (
                <span className="px-2 py-0.5 rounded-full bg-[#16161A] border border-[#FF6B00]/50 text-[#FF8A00] text-[10px] font-extrabold tracking-wider uppercase">
                  {item.badge}
                </span>
              )}
              {activePricing.hasOffer && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-[#0B0B0D] text-[10px] font-extrabold uppercase tracking-wide">
                  Save {activePricing.savedAmount} {currency}
                </span>
              )}
            </div>

            <h3 className="text-base sm:text-lg font-extrabold leading-snug text-white">
              [{itemNum}] {item.nameEn}
            </h3>
            <p dir="rtl" className="font-arabic text-sm text-[#B3B3BD] font-semibold text-right">
              {item.nameAr}
            </p>
            <div className="flex items-baseline gap-2 pt-0.5">
              <span className="text-base font-extrabold text-[#FF8A00]">
                {activePricing.dealPrice} {currency}
              </span>
              {activePricing.hasOffer && (
                <span className="text-xs text-[#8E8E99] line-through font-bold">
                  {activePricing.originalPrice} {currency}
                </span>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close variant selector"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-[#16161A] border border-[#2A2A32] text-white flex items-center justify-center shadow-md hover:border-[#FF6B00] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Variants scroll body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {item.description && (
            <p className="text-xs text-[#B3B3BD] leading-relaxed">{item.description}</p>
          )}

          {hasVariants && (
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                  Choose Size / Option
                </span>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#222228] text-[#FF8A00] border border-[#2A2A32]">
                  Required
                </span>
              </div>

              <div className="space-y-2">
                {item.variants.map((v, idx) => {
                  const vKey = v.id || v.label || idx;
                  const isSelected =
                    (selectedVariant?.id || selectedVariant?.label) === (v.id || v.label);
                  const vp = getVariantPricing(v, 0);
                  return (
                    <button
                      key={vKey}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#E4002B]/12 border-[#E4002B]'
                          : 'border-[#2A2A32] bg-[#0B0B0D]/60 hover:border-[#FF6B00]/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 pr-2 min-w-0">
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center border-2 shrink-0 ${
                            isSelected ? 'text-white border-transparent' : 'border-[#4A4A55]'
                          }`}
                          style={
                            isSelected
                              ? { background: `linear-gradient(135deg, ${brandColor}, #FF6B00)` }
                              : undefined
                          }
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div className="min-w-0">
                          <span className="block text-sm font-bold text-white leading-snug">
                            {v.label}
                          </span>
                          {vp.hasOffer && (
                            <span className="inline-block mt-0.5 text-[10px] font-extrabold text-emerald-400">
                              Save {vp.savedAmount} {currency}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {vp.hasOffer && (
                          <span className="block text-[11px] text-[#8E8E99] line-through font-bold">
                            {vp.originalPrice} {currency}
                          </span>
                        )}
                        <span className="text-sm font-extrabold text-[#FF8A00]">
                          {vp.dealPrice} {currency}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity Selector */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#0B0B0D]/70 border border-[#2A2A32]">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#B3B3BD]">
              Quantity
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-9 h-9 rounded-full bg-[#16161A] border border-[#2A2A32] flex items-center justify-center text-white active:scale-95 cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-8 text-center font-extrabold text-sm text-white">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                className="w-9 h-9 rounded-full bg-[#16161A] border border-[#2A2A32] flex items-center justify-center text-white active:scale-95 cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Sticky bottom action bar */}
        <div className="px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)] border-t border-[#2A2A32] bg-[#16161A] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#B3B3BD] font-bold">Total for {itemNum}</span>
              {activePricing.hasOffer && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-[10px] font-extrabold">
                  Save {lineSavedTotal} {currency}
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-2">
              {activePricing.hasOffer && (
                <span className="text-xs text-[#8E8E99] line-through font-bold">
                  {lineOriginalTotal} {currency}
                </span>
              )}
              <span className="text-lg font-extrabold text-[#FF8A00]">
                {lineTotal} {currency}
              </span>
            </div>
          </div>

          {onOrderWhatsApp ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleConfirmCart}
                className={`py-3.5 px-3 rounded-2xl font-extrabold text-xs sm:text-sm active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'cart'
                    ? 'text-white shadow-lg'
                    : 'bg-[#0B0B0D] text-white border border-[#E4002B] hover:bg-[#E4002B]/15'
                }`}
                style={
                  mode === 'cart'
                    ? { backgroundColor: brandColor }
                    : undefined
                }
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>Add to Cart</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmWhatsApp}
                className={`py-3.5 px-3 rounded-2xl font-extrabold text-xs sm:text-sm active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer text-white ${
                  mode === 'whatsapp'
                    ? 'shadow-lg'
                    : 'bg-[#222228] border border-[#FF6B00]/60 hover:bg-[#FF6B00]/20'
                }`}
                style={
                  mode === 'whatsapp'
                    ? { background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)` }
                    : undefined
                }
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp Order</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleConfirmCart}
              className="w-full py-3.5 px-5 rounded-full text-white font-extrabold text-sm shadow-lg active:scale-[0.98] transition-transform flex items-center justify-between cursor-pointer"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
              }}
            >
              <span>Add {itemNum} to Ticket</span>
              <span>
                {lineTotal} {currency}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
