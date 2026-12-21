import React, { memo } from 'react';
import { ShoppingCart, MessageCircle, CalendarClock, Sparkles } from 'lucide-react';
import { roundCurrency, toSafeNumber } from '../utils/pricing';
import {
  formatOfferValidityTag,
  getOfferImageUrl,
  normalizeOfferNumber,
} from '../utils/specialOffers';

export const SpecialOfferCard = memo(function SpecialOfferCard({
  offer,
  todayUAE,
  eager = false,
  inCartQty = 0,
  brandColor = '#E4002B',
  currency = 'AED',
  onAddToCart,
  onOrderNow,
  className = '',
}) {
  const offerNum = normalizeOfferNumber(offer?.offerNumber);
  const dealPrice = roundCurrency(toSafeNumber(offer?.price, 0));
  const origPrice = roundCurrency(toSafeNumber(offer?.originalPrice, 0));
  const hasOffer = origPrice > dealPrice && dealPrice >= 0;
  const savedAmount = hasOffer ? roundCurrency(origPrice - dealPrice) : 0;
  const validityTag = formatOfferValidityTag(offer, todayUAE);
  const posterSrc = getOfferImageUrl(offer?.image, offer?.updatedAt || offer?.createdAt);

  return (
    <article
      className={`app-card overflow-hidden flex flex-col justify-between ring-1 ring-[#FF6B00]/45 shadow-xl ${className}`}
    >
      <div>
        {/* Full 1:1 Square Poster Image (object-contain prevents clipping poster text/edges) */}
        <div className="relative w-full aspect-square bg-[#0B0B0D] overflow-hidden border-b border-[#2A2A32]">
          {posterSrc ? (
            <img
              src={posterSrc}
              alt={offer.titleEn}
              loading={eager ? 'eager' : 'lazy'}
              fetchPriority={eager ? 'high' : undefined}
              decoding="async"
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-[#7D7D87] gap-2 p-6 text-center">
              <Sparkles className="w-8 h-8 text-[#FF8A00]/70" />
              <span className="text-xs font-bold">{offer.titleEn}</span>
            </div>
          )}

          {/* Top-left Special Offer Number (#SP01) */}
          <span
            className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-white text-xs font-extrabold tracking-wide border border-white/25 shadow-md"
            style={{
              background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
            }}
          >
            {offerNum}
          </span>

          {/* Top-right Badge (e.g. Weekend Special / Today Only) */}
          {offer.badge && (
            <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/80 border border-[#FF8A00]/60 text-[#FF8A00] text-[10px] font-extrabold uppercase tracking-wider shadow-md">
              {offer.badge}
            </span>
          )}

          {/* Bottom-left Savings & Validity Pill */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
            {validityTag ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/80 border border-white/15 text-white text-[10px] font-extrabold">
                <CalendarClock className="w-3 h-3 text-[#FF8A00]" />
                <span>{validityTag}</span>
              </span>
            ) : (
              <span />
            )}

            {inCartQty > 0 ? (
              <span
                className="px-2.5 py-1 rounded-full text-white text-[10px] font-extrabold shadow-md"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                {inCartQty} in cart
              </span>
            ) : hasOffer ? (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-[#0B0B0D] text-[10px] font-extrabold uppercase tracking-wide shadow-md">
                Save {savedAmount} {currency}
              </span>
            ) : null}
          </div>
        </div>

        {/* Combo Details */}
        <div className="p-3.5 pb-2 space-y-1">
          <h3 className="text-sm sm:text-base font-extrabold text-white leading-snug line-clamp-2">
            <span className="text-[#FF8A00] mr-1.5">{offerNum}</span>
            {offer.titleEn}
          </h3>
          {offer.titleAr && (
            <p className="font-arabic text-xs font-bold text-[#B3B3BD] truncate">
              {offer.titleAr}
            </p>
          )}
          {offer.description && (
            <p className="text-xs text-[#B3B3BD] line-clamp-2 leading-snug pt-0.5">
              {offer.description}
            </p>
          )}
        </div>
      </div>

      {/* Price & Direct Order Actions */}
      <div className="px-3.5 pb-3.5 pt-2 space-y-2.5">
        <div className="border-t border-[#2A2A32] pt-2.5 flex items-baseline justify-between gap-2 flex-wrap">
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-extrabold tracking-tight text-[#FF8A00]">
              {dealPrice} <span className="text-xs font-extrabold">{currency}</span>
            </span>
            {hasOffer && (
              <span className="text-xs sm:text-sm text-[#8E8E99] line-through font-bold">
                {origPrice} {currency}
              </span>
            )}
          </div>
          {hasOffer && (
            <span className="text-[10px] font-extrabold text-emerald-400 bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 rounded-full">
              You Save {savedAmount} {currency}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAddToCart(offer)}
            className="py-2.5 px-2.5 rounded-xl bg-[#0B0B0D] hover:bg-[#E4002B] text-white border border-[#E4002B] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
            <span>Add to Cart</span>
          </button>

          <button
            type="button"
            onClick={() => onOrderNow(offer)}
            className="py-2.5 px-2.5 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
            style={{
              background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
            }}
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Order Now</span>
          </button>
        </div>
      </div>
    </article>
  );
});
