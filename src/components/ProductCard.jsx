import React, { memo } from 'react';
import { ShoppingCart, MessageCircle } from 'lucide-react';
import { MenuImage } from './MenuImage';
import { formatItemNumber } from '../utils/whatsapp';
import { getItemPricing } from '../utils/pricing';

function badgeStyles(badge) {
  switch (badge) {
    case 'BESTSELLER':
      return 'bg-gradient-to-r from-[#E4002B] to-[#FF6B00] text-white';
    case 'FAMILY PACK':
      return 'bg-[#0B0B0D] border border-[#FF8A00]/70 text-[#FF8A00]';
    case 'POPULAR':
      return 'bg-[#FF6B00] text-white';
    case 'SPECIAL':
      return 'bg-[#E4002B] text-white';
    default:
      return 'bg-gradient-to-r from-[#E4002B] to-[#FF6B00] text-white';
  }
}

export const ProductCard = memo(function ProductCard({
  item,
  isOfferHighlight = false,
  eager = false,
  inCartQty = 0,
  brandColor = '#E4002B',
  currency = 'DHS',
  onAddToCart,
  onOrderWhatsApp,
}) {
  const pricing = getItemPricing(item);
  const itemNum = formatItemNumber(item);

  return (
    <article
      className={`app-card overflow-hidden flex flex-col justify-between app-card-hover ${
        isOfferHighlight ? 'ring-1 ring-[#FF6B00]/50' : ''
      } ${!item.inStock ? 'opacity-55' : ''}`}
    >
      <div>
        {/* 3:4 Full Photo Container with neutral-900 placeholder & progressive fade-in */}
        <div className="relative w-full aspect-[3/4] bg-neutral-900 overflow-hidden">
          <MenuImage
            src={item.image}
            alt={item.nameEn}
            eager={eager}
            wrapperClassName="w-full h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#16161A]/85 via-transparent to-black/30 pointer-events-none" />

          {/* Top-left High-Contrast Item Number Pill Badge (#01–#51) */}
          <span
            className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-white text-xs font-extrabold tracking-wide border border-white/25"
            style={{
              background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
            }}
          >
            {itemNum}
          </span>

          {/* Bottom-left Offer Ribbon when discounted or pinned */}
          {item.inStock && (pricing.hasOffer || isOfferHighlight) && (
            <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-full bg-emerald-500 text-[#0B0B0D] text-[10px] font-extrabold uppercase tracking-wide">
              {pricing.hasOffer ? `Save ${pricing.savedAmount} ${currency}` : 'HOT DEAL'}
            </span>
          )}

          {/* Top-right Badge */}
          {item.badge && item.inStock && (
            <span
              className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold tracking-wider uppercase ${badgeStyles(
                item.badge
              )}`}
            >
              {item.badge}
            </span>
          )}

          {!item.inStock && (
            <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
              <span className="px-3 py-1 rounded-full bg-[#16161A] border border-[#E4002B] text-white text-[10px] font-extrabold uppercase tracking-wider">
                Out of Stock
              </span>
            </div>
          )}

          {inCartQty > 0 && item.inStock && (
            <span
              className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-white text-[10px] font-extrabold"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
              }}
            >
              {inCartQty} in cart
            </span>
          )}
        </div>

        {/* Item Number Inline + Title + Description */}
        <div className="p-3 pb-1.5 space-y-1">
          <h3 className="text-[13px] sm:text-sm font-extrabold text-white leading-snug line-clamp-2">
            <span className="text-[#FF8A00] font-extrabold mr-1">{itemNum}</span>
            {item.nameEn}
          </h3>
          <p dir="rtl" className="font-arabic text-[11px] font-bold text-[#B3B3BD] truncate text-right">
            {item.nameAr}
          </p>
          {item.description && (
            <p className="text-[11px] text-[#B3B3BD]/85 line-clamp-2 leading-snug pt-0.5">
              {item.description}
            </p>
          )}
        </div>
      </div>

      {/* Offer / Deal Price + Saved Pill + Full-Width Non-Truncated Buttons */}
      <div className="px-3 pb-3 pt-2 space-y-2.5">
        <div className="border-t border-[#2A2A32] pt-2 space-y-1">
          {pricing.hasVariants && (
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#B3B3BD]">
              {item.variants.length} sizes • Starting at
            </span>
          )}

          <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
            <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#FF8A00]">
              {pricing.dealPrice} <span className="text-xs font-extrabold">{currency}</span>
            </span>

            {pricing.hasOffer && (
              <span className="text-xs sm:text-sm text-[#8E8E99] line-through font-bold">
                {pricing.originalPrice} {currency}
              </span>
            )}
          </div>

          {pricing.hasOffer && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-[10px] font-extrabold">
              You Save {pricing.savedAmount} {currency}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            disabled={!item.inStock}
            onClick={() => onAddToCart(item)}
            className="w-full py-2 px-2 sm:px-3 rounded-xl bg-[#0B0B0D] hover:bg-[#E4002B] text-white border border-[#E4002B] text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors active:scale-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
            <span>Add to Cart</span>
          </button>

          <button
            type="button"
            disabled={!item.inStock}
            onClick={() => onOrderWhatsApp(item)}
            className="w-full py-2 px-2 sm:px-3 rounded-xl text-white text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition-transform active:scale-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            style={{
              background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
            }}
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>WhatsApp Order</span>
          </button>
        </div>
      </div>
    </article>
  );
});
