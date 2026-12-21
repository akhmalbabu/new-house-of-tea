import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Menu,
  Search,
  SlidersHorizontal,
  ShoppingBag,
  Home,
  UtensilsCrossed,
  Tag,
  Info,
  X,
  Phone,
  MapPin,
  Instagram,
  MessageCircle,
  ShieldCheck,
  Users,
  Sparkles,
  Check,
  Flame,
  Download,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import { CATEGORIES } from '../utils/categories';
import { useStore } from '../utils/storeContext';
import { usePwaInstall } from '../utils/usePwaInstall';
import {
  readCustomerOrderHistory,
  subscribeCustomerOrderHistory,
} from '../utils/customerOrderHistory';
import { BrandLogo } from '../components/BrandLogo';
import { VariantBottomSheet } from '../components/VariantBottomSheet';
import { CartDrawer } from '../components/CartDrawer';
import { QuickOrderModal } from '../components/QuickOrderModal';
import { CustomerBillModal } from '../components/CustomerBillModal';
import { MenuImage } from '../components/MenuImage';
import { ProductCard } from '../components/ProductCard';
import { SpecialOfferCard } from '../components/SpecialOfferCard';
import {
  getTodayUAE,
  isSpecialOfferActiveToday,
  normalizeOfferNumber,
  specialOfferToCartItem,
} from '../utils/specialOffers';
import { formatItemNumber, formatOrderTimestamp, sortItemsByNumber } from '../utils/whatsapp';
import { getItemPricing, isHotOfferItem, roundCurrency, toSafeNumber } from '../utils/pricing';

function BannerSkeleton() {
  return (
    <div className="rounded-[20px] bg-[#16161A] border border-[#2A2A32] p-4 sm:p-6 flex items-center justify-between gap-3 sm:gap-4 animate-pulse">
      <div className="flex-1 space-y-2.5 min-w-0">
        <div className="h-4 w-24 rounded-full bg-[#222229]" />
        <div className="h-6 w-3/4 max-w-[260px] rounded-full bg-[#222229]" />
        <div className="h-3.5 w-44 rounded-full bg-[#222229]" />
        <div className="h-3 w-5/6 max-w-[340px] rounded-full bg-[#222229]" />
        <div className="h-8 w-28 rounded-full bg-[#222229] mt-2" />
      </div>
      <div className="w-24 aspect-[3/4] sm:w-36 rounded-2xl bg-[#222229] shrink-0 border border-[#2A2A32]" />
    </div>
  );
}

function ProductCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="app-card overflow-hidden flex flex-col justify-between animate-pulse"
    >
      <div>
        <div className="relative w-full aspect-[3/4] bg-[#222229]">
          <div className="absolute top-2.5 left-2.5 h-6 w-11 rounded-lg bg-[#2A2A32]" />
        </div>
        <div className="p-3 pb-1.5 space-y-2">
          <div className="h-4 w-4/5 rounded-full bg-[#222229]" />
          <div className="h-3 w-3/5 rounded-full bg-[#222229] ml-auto" />
          <div className="h-3 w-full rounded-full bg-[#222229]" />
        </div>
      </div>
      <div className="px-3 pb-3 pt-2 space-y-2.5">
        <div className="border-t border-[#2A2A32] pt-2">
          <div className="h-6 w-20 rounded-full bg-[#222229]" />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="h-8 w-full rounded-xl bg-[#222229]" />
          <div className="h-8 w-full rounded-xl bg-[#222229]" />
        </div>
      </div>
    </div>
  );
}

const SKELETON_CARD_IDS = [1, 2, 3, 4, 5, 6, 7, 8];

export function CustomerStorefront({ onNavigate }) {
  const {
    storeSettings,
    menuItems,
    banners,
    specialOffers,
    cart,
    cartCount,
    cartTotal,
    addToCart,
    isLoading,
    cloudError,
  } = useStore();
  const { canInstall, promptInstall } = usePwaInstall();

  const brandColor = storeSettings.brandColor || '#E4002B';
  const currency = storeSettings.currency || 'DHS';

  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'menu' | 'offers' | 'info'
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [quickFilter, setQuickFilter] = useState('all');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [variantSheet, setVariantSheet] = useState({ item: null, mode: 'cart' });
  const [quickOrderPayload, setQuickOrderPayload] = useState(null);
  const [orderHistory, setOrderHistory] = useState(readCustomerOrderHistory);
  const [selectedBillOrder, setSelectedBillOrder] = useState(null);
  const [toast, setToast] = useState(null);
  const [todayUAE, setTodayUAE] = useState(() => getTodayUAE());

  useEffect(() => {
    const timer = setInterval(() => {
      setTodayUAE(getTodayUAE());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return subscribeCustomerOrderHistory(setOrderHistory);
  }, []);

  const menuSectionRef = useRef(null);
  const toastTimerRef = useRef(null);
  const scrollTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      clearTimeout(toastTimerRef.current);
      clearTimeout(scrollTimerRef.current);
    };
  }, []);

  // Debounced live search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim().toLowerCase());
    }, 100);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Cart item quantity lookup by itemId
  const itemQtyInCart = useMemo(() => {
    const map = {};
    cart.forEach((c) => {
      map[c.itemId] = (map[c.itemId] || 0) + c.quantity;
    });
    return map;
  }, [cart]);

  const activeBanners = useMemo(
    () => banners.filter((b) => b.active !== false),
    [banners]
  );

  const activeSpecialOffers = useMemo(
    () => specialOffers.filter((offer) => isSpecialOfferActiveToday(offer, todayUAE)),
    [specialOffers, todayUAE]
  );

  const visibleItems = useMemo(
    () => sortItemsByNumber(menuItems.filter((item) => item.visible !== false)),
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    return visibleItems.filter((item) => {
      if (selectedCategory === 'bestseller') {
        if (item.category !== 'bestseller' && item.badge !== 'BESTSELLER') {
          return false;
        }
      } else if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }

      if (quickFilter === 'deals' && !isHotOfferItem(item)) return false;
      if (quickFilter === 'featured' && !item.badge && item.category !== 'bestseller') {
        return false;
      }
      if (quickFilter === 'under15') {
        const { dealPrice } = getItemPricing(item);
        if (dealPrice > 15) return false;
      }
      if (quickFilter === 'variants' && (!item.variants || item.variants.length === 0)) {
        return false;
      }
      if (quickFilter === 'instock' && !item.inStock) return false;

      if (debouncedQuery) {
        const cleanQuery = debouncedQuery.replace(/^#/, '');
        const itemNum = formatItemNumber(item).toLowerCase();
        const plainNum = itemNum.replace(/^#/, '');
        const matchNumber =
          itemNum.includes(debouncedQuery) ||
          plainNum.includes(cleanQuery);
        const matchEn = item.nameEn.toLowerCase().includes(debouncedQuery);
        const matchAr = item.nameAr.toLowerCase().includes(debouncedQuery);
        const matchDesc = (item.description || '').toLowerCase().includes(debouncedQuery);
        return matchNumber || matchEn || matchAr || matchDesc;
      }

      return true;
    });
  }, [visibleItems, selectedCategory, quickFilter, debouncedQuery]);

  // Top Hot Offers & Deals (pinned offers or items with originalPrice > price)
  const topOfferItems = useMemo(() => {
    return filteredItems.filter((item) => isHotOfferItem(item));
  }, [filteredItems]);

  // All Hot Offers (ignoring category filter for dedicated Offers tab)
  const allOfferItems = useMemo(() => {
    return visibleItems.filter((item) => isHotOfferItem(item) || Boolean(item.badge));
  }, [visibleItems]);

  const showToastMsg = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 1900);
  }, []);

  // Add to Cart handler (memoized for ProductCard)
  const handleAddToCartClick = useCallback(
    (item) => {
      if (!item.inStock) return;
      if (item.variants && item.variants.length > 0) {
        setVariantSheet({ item, mode: 'cart' });
      } else {
        addToCart(item, null, 1);
        showToastMsg(`Added [${formatItemNumber(item)}] ${item.nameEn}`);
      }
    },
    [addToCart, showToastMsg]
  );

  // Direct Single-Item WhatsApp Order opens Quick Order & Delivery Details modal
  const openQuickWhatsAppModal = useCallback((item, variant = null, quantity = 1) => {
    setQuickOrderPayload({ item, variant, quantity });
  }, []);

  const handleOrderViaWhatsAppClick = useCallback(
    (item) => {
      if (!item.inStock) return;
      if (item.variants && item.variants.length > 0) {
        setVariantSheet({ item, mode: 'whatsapp' });
      } else {
        openQuickWhatsAppModal(item, null, 1);
      }
    },
    [openQuickWhatsAppModal]
  );

  const handleVariantAdd = (item, variant, qty) => {
    addToCart(item, variant, qty);
    showToastMsg(`Added ${qty}x [${formatItemNumber(item)}] ${item.nameEn}`);
  };

  const handleReorder = useCallback(
    (pastOrder) => {
      const pastItems = Array.isArray(pastOrder?.items) ? pastOrder.items : [];
      if (pastItems.length === 0) return;

      pastItems.forEach((pastIt) => {
        const qty = Math.max(1, Math.round(toSafeNumber(pastIt.qty ?? pastIt.quantity, 1)));
        const pastItemNum = formatItemNumber(pastIt);
        const liveItem = menuItems.find(
          (m) => m.id === pastIt.itemId || formatItemNumber(m) === pastItemNum
        );

        const variantText = pastIt.variantLabel || pastIt.variant || '';
        if (liveItem && liveItem.inStock !== false) {
          let matchedVariant = null;
          if (Array.isArray(liveItem.variants) && liveItem.variants.length > 0) {
            matchedVariant =
              liveItem.variants.find(
                (v) =>
                  (pastIt.variantId && v.id === pastIt.variantId) ||
                  (variantText && v.label === variantText)
              ) || liveItem.variants[0];
          }
          addToCart(liveItem, matchedVariant, qty);
        } else {
          const fallbackUnitPrice = roundCurrency(
            toSafeNumber(pastIt.price ?? pastIt.unitPrice, 0)
          );
          const fallbackOrig = roundCurrency(
            toSafeNumber(pastIt.originalPrice, fallbackUnitPrice)
          );
          const fallbackItem = {
            id: pastIt.itemId || `reorder-${pastItemNum}`,
            itemNumber: pastItemNum,
            nameEn: pastIt.nameEn,
            nameAr: pastIt.nameAr || '',
            image: liveItem?.image || '',
            price: fallbackUnitPrice,
            originalPrice: fallbackOrig,
          };
          const fallbackVariant = variantText
            ? {
                id: pastIt.variantId || variantText,
                label: variantText,
                price: fallbackUnitPrice,
                originalPrice: fallbackOrig,
              }
            : null;
          addToCart(fallbackItem, fallbackVariant, qty);
        }
      });

      showToastMsg(`Added items from #${pastOrder.orderId} to cart`);
      setCartOpen(true);
    },
    [menuItems, addToCart, showToastMsg]
  );

  const handleSpecialOfferAddToCart = useCallback(
    (offer) => {
      const cartItem = specialOfferToCartItem(offer);
      addToCart(cartItem, null, 1);
      showToastMsg(`Added [${normalizeOfferNumber(offer.offerNumber)}] ${offer.titleEn}`);
    },
    [addToCart, showToastMsg]
  );

  const handleSpecialOfferOrderNow = useCallback(
    (offer) => {
      const cartItem = specialOfferToCartItem(offer);
      openQuickWhatsAppModal(cartItem, null, 1);
    },
    [openQuickWhatsAppModal]
  );

  const handleBannerOrderNow = (banner) => {
    if (banner.targetItemId) {
      const targetItem = visibleItems.find((i) => i.id === banner.targetItemId);
      if (targetItem && targetItem.inStock) {
        handleAddToCartClick(targetItem);
        return;
      }
    }
    if (banner.targetCategory) {
      setActiveTab('home');
      setSelectedCategory(banner.targetCategory);
      menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleBottomTab = (tab) => {
    setActiveTab(tab);
    clearTimeout(scrollTimerRef.current);
    if (tab === 'menu') {
      scrollTimerRef.current = setTimeout(() => {
        menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-white flex flex-col items-center">
      {/* Responsive App Shell (Full Mobile Width -> Clean Centered 1160px Desktop Grid) */}
      <div className="w-full max-w-[1160px] min-h-screen bg-[#0B0B0D] relative pb-[calc(7rem+env(safe-area-inset-bottom))] overflow-x-clip">
        {/* Natural-Scrolling Solid Dark Header (100% crisp, zero blur or sticky lock) */}
        <header className="relative bg-[#0B0B0D] px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 border-b border-[#2A2A32]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu drawer"
                className="w-10 h-10 rounded-full bg-[#16161A] border border-[#2A2A32] flex items-center justify-center text-white hover:border-[#FF6B00]/60 active:scale-95 transition-all shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <BrandLogo
                storeName={storeSettings.nameEn}
                nameAr={storeSettings.shortNameAr || storeSettings.nameAr}
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {canInstall && (
                <button
                  type="button"
                  onClick={promptInstall}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-white text-xs font-extrabold shadow-md active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
                  style={{
                    background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                  }}
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Install App</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('/staff')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#16161A] border border-[#2A2A32] hover:border-[#FF6B00]/60 text-xs font-bold text-[#B3B3BD] hover:text-white cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>Staff POS</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#16161A] border border-[#2A2A32] hover:border-[#E4002B]/60 text-xs font-bold text-[#B3B3BD] hover:text-white cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#E4002B]" />
                <span>Admin</span>
              </button>

              {orderHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleBottomTab('orders')}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-full border text-xs font-bold cursor-pointer ${
                    activeTab === 'orders'
                      ? 'bg-[#E4002B]/20 border-[#FF6B00] text-[#FF8A00]'
                      : 'bg-[#16161A] border-[#2A2A32] hover:border-[#FF6B00]/60 text-white'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5 text-[#FF8A00]" />
                  <span className="hidden xs:inline sm:inline">Orders</span>
                  <span className="text-[10px] font-extrabold text-[#FF8A00]">
                    ({orderHistory.length})
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label="Open cart"
                className="relative w-11 h-11 rounded-full bg-[#16161A] border border-[#2A2A32] flex items-center justify-center text-white hover:border-[#FF6B00]/60 active:scale-95 transition-all shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-5 h-5" />
                {cartCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full text-white text-[11px] font-extrabold flex items-center justify-center shadow-md"
                    style={{
                      background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                    }}
                  >
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {storeSettings.tagline ? (
            <p className="text-[11px] text-[#B3B3BD] font-medium mt-1.5 truncate pl-0.5">
              {storeSettings.tagline}
            </p>
          ) : isLoading ? (
            <div className="h-3 w-56 rounded-full bg-[#16161A] animate-pulse mt-2" />
          ) : null}

          {/* Pill-Shaped Live Search Bar + Filter Toggle */}
          {(activeTab === 'home' || activeTab === 'menu') && (
            <div className="mt-2.5 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#B3B3BD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search English, عربي, or #01–#51..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-full bg-[#16161A] border border-[#2A2A32] text-sm text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#2A2A32] flex items-center justify-center text-[#B3B3BD] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((s) => !s)}
                aria-label="Toggle quick filters"
                className={`w-10 h-10 rounded-full flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
                  showFilters || quickFilter !== 'all'
                    ? 'text-white border-transparent shadow-sm'
                    : 'bg-[#16161A] text-white border-[#2A2A32]'
                }`}
                style={
                  showFilters || quickFilter !== 'all'
                    ? { background: `linear-gradient(135deg, ${brandColor}, #FF6B00)` }
                    : undefined
                }
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Collapsible Filter Chips */}
          {showFilters && (activeTab === 'home' || activeTab === 'menu') && (
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar pb-0.5">
              {[
                { id: 'all', label: 'All Items' },
                { id: 'deals', label: 'Hot Offers & Deals' },
                { id: 'featured', label: 'Bestsellers & Specials' },
                { id: 'under15', label: `Under 15 ${currency}` },
                { id: 'variants', label: 'Multi-Size / Family' },
                { id: 'instock', label: 'In Stock Only' },
              ].map((f) => {
                const active = quickFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setQuickFilter(f.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'bg-[#16161A] text-[#B3B3BD] border border-[#2A2A32]'
                    }`}
                    style={
                      active
                        ? { background: `linear-gradient(135deg, ${brandColor}, #FF6B00)` }
                        : undefined
                    }
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        {/* MAIN VIEW: HOME / MENU */}
        {(activeTab === 'home' || activeTab === 'menu') && (
          <main className="px-4 pt-3 space-y-6">
            {cloudError && (
              <div className="app-card px-4 py-2.5 border border-[#E4002B]/50 text-xs text-[#FFB0B0]">
                {cloudError}
              </div>
            )}

            {/* SPECIAL OFFERS (1:1 Daily & Weekend Combos — directly above Categories, auto-hidden if 0 active) */}
            {!debouncedQuery && activeSpecialOffers.length > 0 && (
              <section aria-label="Special Offers" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md"
                      style={{
                        background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                      }}
                    >
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                        Special Offers{' '}
                        <span dir="rtl" className="font-arabic text-xs text-[#FF8A00] font-semibold mr-1">
                          عروض خاصة
                        </span>
                      </h2>
                      <p className="text-[11px] text-[#B3B3BD] truncate">
                        Daily &amp; Weekend Combos • Limited validity
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-[#16161A] border border-[#FF6B00]/50 text-[#FF8A00] text-[11px] font-extrabold">
                    {activeSpecialOffers.length}{' '}
                    {activeSpecialOffers.length === 1 ? 'Offer' : 'Offers'}
                  </span>
                </div>

                {activeSpecialOffers.length === 1 ? (
                  <div className="max-w-[400px]">
                    <SpecialOfferCard
                      offer={activeSpecialOffers[0]}
                      todayUAE={todayUAE}
                      eager
                      inCartQty={itemQtyInCart[`sp-${activeSpecialOffers[0].id}`] || 0}
                      brandColor={brandColor}
                      currency={currency}
                      onAddToCart={handleSpecialOfferAddToCart}
                      onOrderNow={handleSpecialOfferOrderNow}
                    />
                  </div>
                ) : (
                  <div className="flex overflow-x-auto overscroll-x-contain snap-x snap-mandatory no-scrollbar gap-3.5 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:grid-cols-2 lg:grid-cols-3">
                    {activeSpecialOffers.map((offer, idx) => (
                      <SpecialOfferCard
                        key={offer.id}
                        offer={offer}
                        todayUAE={todayUAE}
                        eager={idx < 2}
                        inCartQty={itemQtyInCart[`sp-${offer.id}`] || 0}
                        brandColor={brandColor}
                        currency={currency}
                        onAddToCart={handleSpecialOfferAddToCart}
                        onOrderNow={handleSpecialOfferOrderNow}
                        className="w-[84vw] max-w-[360px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Horizontal Category Strip */}
            <section ref={menuSectionRef} aria-label="Menu categories">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                  Categories <span dir="rtl" className="font-arabic text-xs text-[#FF8A00] font-semibold mr-1">الأقسام</span>
                </h2>
                <span className="text-[11px] font-bold text-[#B3B3BD]">
                  {isLoading
                    ? 'Loading...'
                    : `${filteredItems.length} ${filteredItems.length === 1 ? 'item' : 'items'}`}
                </span>
              </div>

              <div className="flex items-start gap-3 sm:gap-4 overflow-x-auto overscroll-x-contain no-scrollbar pb-2 -mx-4 px-4">
                {CATEGORIES.map((cat) => {
                  const isActive = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className="flex flex-col items-center gap-1.5 shrink-0 w-[76px] sm:w-[86px] group cursor-pointer"
                    >
                      <div
                        className={`w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full p-[3px] transition-all ${
                          isActive ? 'scale-105 shadow-lg' : 'bg-[#2A2A32] opacity-85 group-hover:opacity-100'
                        }`}
                        style={
                          isActive
                            ? { background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)` }
                            : undefined
                        }
                      >
                        <div className="w-full h-full rounded-full p-0.5 bg-neutral-900 overflow-hidden">
                          <MenuImage
                            src={cat.image}
                            alt={cat.nameEn}
                            eager={false}
                            wrapperClassName="w-full h-full rounded-full"
                          />
                        </div>
                      </div>
                      <span
                        className={`text-[11px] leading-tight text-center font-bold line-clamp-2 ${
                          isActive ? 'text-[#FF8A00]' : 'text-[#B3B3BD]'
                        }`}
                      >
                        {cat.nameEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* TOP HOT OFFERS & DEALS SECTION */}
            {topOfferItems.length > 0 && (
              <section aria-label="Hot Offers and Deals" className="space-y-3">
                <div
                  className="rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 border border-[#FF6B00]/40 shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, rgba(228,0,43,0.22) 0%, rgba(255,107,0,0.16) 100%)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md"
                      style={{
                        background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                      }}
                    >
                      <Flame className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                        🔥 Hot Offers & Deals
                      </h2>
                      <p className="text-[11px] text-[#B3B3BD] truncate">
                        Limited-time cafeteria savings • Direct WhatsApp or Cart
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-[#0B0B0D] border border-[#FF8A00]/50 text-[#FF8A00] text-[11px] font-extrabold">
                    {topOfferItems.length} {topOfferItems.length === 1 ? 'Deal' : 'Deals'}
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {topOfferItems.map((item, idx) => (
                    <ProductCard
                      key={`offer-${item.id}`}
                      item={item}
                      isOfferHighlight
                      eager={idx < 4}
                      inCartQty={itemQtyInCart[item.id] || 0}
                      brandColor={brandColor}
                      currency={currency}
                      onAddToCart={handleAddToCartClick}
                      onOrderWhatsApp={handleOrderViaWhatsAppClick}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* FULL MENU BELOW */}
            <section aria-label="Full Menu" className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                    Full Menu{' '}
                    <span dir="rtl" className="font-arabic text-xs text-[#FF8A00] font-semibold mr-1">
                      القائمة الكاملة
                    </span>
                  </h2>
                </div>
                <span className="text-xs font-bold text-[#B3B3BD]">
                  {isLoading
                    ? 'Syncing live menu...'
                    : `${filteredItems.length} ${filteredItems.length === 1 ? 'item' : 'items'}`}
                </span>
              </div>

              {isLoading ? (
                <div
                  aria-busy="true"
                  aria-label="Loading menu items"
                  className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4"
                >
                  {SKELETON_CARD_IDS.map((skeletonId) => (
                    <ProductCardSkeleton key={skeletonId} />
                  ))}
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="app-card p-8 text-center space-y-2.5">
                  <p className="text-sm font-extrabold text-white">No items match your search</p>
                  <p className="text-xs text-[#B3B3BD]">
                    Try searching by item number (e.g. #01, #47), English name, or Arabic name.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setSelectedCategory('all');
                      setQuickFilter('all');
                    }}
                    className="px-5 py-2 rounded-full text-white text-xs font-extrabold cursor-pointer"
                    style={{
                      background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                    }}
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {filteredItems.map((item, idx) => (
                    <ProductCard
                      key={item.id}
                      item={item}
                      isOfferHighlight={false}
                      eager={topOfferItems.length < 4 && idx < 4 - topOfferItems.length}
                      inCartQty={itemQtyInCart[item.id] || 0}
                      brandColor={brandColor}
                      currency={currency}
                      onAddToCart={handleAddToCartClick}
                      onOrderWhatsApp={handleOrderViaWhatsAppClick}
                    />
                  ))}
                </div>
              )}
            </section>
          </main>
        )}

        {/* OFFERS TAB */}
        {activeTab === 'offers' && (
          <main className="px-4 pt-4 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-white">
                🔥 Special Combos &amp; Offers
              </h2>
              <p className="text-xs text-[#B3B3BD]">
                Active special combo posters, meal discounts, and popular combos.
              </p>
            </div>

            {activeSpecialOffers.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {activeSpecialOffers.map((offer) => (
                  <SpecialOfferCard
                    key={`tab-sp-${offer.id}`}
                    offer={offer}
                    todayUAE={todayUAE}
                    inCartQty={itemQtyInCart[`sp-${offer.id}`] || 0}
                    brandColor={brandColor}
                    currency={currency}
                    onAddToCart={handleSpecialOfferAddToCart}
                    onOrderNow={handleSpecialOfferOrderNow}
                  />
                ))}
              </div>
            )}

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <BannerSkeleton />
                <BannerSkeleton />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeBanners.map((banner) => (
                  <div
                    key={banner.id}
                    className={`rounded-[20px] bg-gradient-to-br ${
                      banner.bgGradient || 'from-[#E4002B] to-[#FF6B00]'
                    } text-white p-4 flex items-center justify-between gap-3 shadow-lg border border-white/10`}
                  >
                    <div className="space-y-1.5 flex-1">
                      {banner.badge && (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-black/35 text-[10px] font-extrabold uppercase text-[#FF8A00]">
                          {banner.badge}
                        </span>
                      )}
                      <h3 className="text-base font-extrabold">{banner.titleEn}</h3>
                      <p dir="rtl" className="font-arabic text-xs text-white/90 text-right">{banner.titleAr}</p>
                      <p className="text-xs text-white/85">{banner.subtitleEn}</p>
                      <button
                        type="button"
                        onClick={() => handleBannerOrderNow(banner)}
                        className="mt-1 px-4 py-1.5 rounded-full bg-[#0B0B0D] text-white font-extrabold text-xs border border-white/20 cursor-pointer"
                      >
                        {banner.ctaText || 'Order Now'}
                      </button>
                    </div>
                    <MenuImage
                      src={banner.image}
                      alt={banner.titleEn}
                      eager={false}
                      wrapperClassName="w-24 aspect-[3/4] rounded-2xl border border-white/25 shrink-0"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              <h3 className="text-sm font-extrabold text-white">Discounted Deals & Specials</h3>
              {isLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {SKELETON_CARD_IDS.slice(0, 4).map((skeletonId) => (
                    <ProductCardSkeleton key={`offer-skel-${skeletonId}`} />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {allOfferItems.map((item, idx) => (
                    <ProductCard
                      key={`tab-offer-${item.id}`}
                      item={item}
                      isOfferHighlight={isHotOfferItem(item)}
                      eager={idx < 4}
                      inCartQty={itemQtyInCart[item.id] || 0}
                      brandColor={brandColor}
                      currency={currency}
                      onAddToCart={handleAddToCartClick}
                      onOrderWhatsApp={handleOrderViaWhatsAppClick}
                    />
                  ))}
                </div>
              )}
            </div>
          </main>
        )}

        {/* ORDERS / DIGITAL BILL HISTORY TAB */}
        {activeTab === 'orders' && (
          <main className="px-4 pt-4 space-y-4 max-w-[760px] mx-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  My Order History
                </h2>
                <p className="text-xs text-[#B3B3BD]">
                  Digital bills saved permanently on this device
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#16161A] border border-[#2A2A32] text-xs font-extrabold text-[#FF8A00]">
                {orderHistory.length} {orderHistory.length === 1 ? 'Order' : 'Orders'}
              </span>
            </div>

            {orderHistory.length === 0 ? (
              <div className="app-card p-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center mx-auto text-[#B3B3BD]">
                  <Receipt className="w-7 h-7" />
                </div>
                <h3 className="text-base font-extrabold text-white">No saved orders yet</h3>
                <p className="text-xs text-[#B3B3BD] max-w-[280px] mx-auto">
                  Every order you place is automatically saved here with an itemized digital bill and 1-tap Reorder.
                </p>
                <button
                  type="button"
                  onClick={() => handleBottomTab('home')}
                  className="px-6 py-2.5 rounded-full text-white text-xs font-extrabold cursor-pointer"
                  style={{
                    background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                  }}
                >
                  Browse Menu
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {orderHistory.map((ord) => {
                  const ordItems = Array.isArray(ord.items) ? ord.items : [];
                  const totalQty = ordItems.reduce(
                    (sum, it) => sum + Math.max(1, toSafeNumber(it.qty ?? it.quantity, 1)),
                    0
                  );
                  return (
                    <div key={ord.orderId} className="app-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-white">
                              #{ord.orderId}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-[#FF8A00] text-[10px] font-extrabold uppercase">
                              {ord.orderType || 'Delivery'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#B3B3BD] mt-0.5">
                            {formatOrderTimestamp(ord.createdAt)} • {totalQty}{' '}
                            {totalQty === 1 ? 'item' : 'items'}
                          </p>
                        </div>
                        <span className="text-base font-extrabold text-[#FF8A00] shrink-0">
                          {roundCurrency(toSafeNumber(ord.total, 0))} {currency}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#2A2A32]">
                        <button
                          type="button"
                          onClick={() => setSelectedBillOrder(ord)}
                          className="flex-1 py-2.5 px-3 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5 text-[#FF8A00]" />
                          <span>View Bill</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReorder(ord)}
                          className="flex-1 py-2.5 px-3 rounded-full text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                          style={{
                            background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                          }}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reorder</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        )}

        {/* INFO / CONTACT TAB */}
        {activeTab === 'info' && (
          <main className="px-4 pt-4 space-y-4 max-w-[680px] mx-auto">
            <div className="app-card p-5 space-y-4">
              <BrandLogo
                storeName={storeSettings.nameEn}
                nameAr={storeSettings.nameAr}
              />
              <p className="text-xs text-[#B3B3BD] leading-relaxed">
                Serving Ras Al Khaimah with freshly fried crispy chicken buckets, signature Zinker burgers & wraps, sizzling club combos, and refreshing mojitos.
              </p>

              <div className="space-y-3 pt-1">
                <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32]">
                  <MapPin className="w-5 h-5 shrink-0 mt-0.5 text-[#FF8A00]" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-extrabold text-white">Cafeteria Location</p>
                    <p className="text-xs text-[#B3B3BD]">{storeSettings.address}</p>
                    {storeSettings.addressAr && (
                      <p dir="rtl" className="font-arabic text-xs text-[#B3B3BD] text-right">
                        {storeSettings.addressAr}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32]">
                  <Phone className="w-5 h-5 shrink-0 mt-0.5 text-[#FF8A00]" />
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-white">Call / Order Desk</p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`tel:${(storeSettings.displayPhone || '').replace(/\D/g, '')}`}
                        className="text-xs font-bold underline text-[#FF8A00]"
                      >
                        {storeSettings.displayPhone}
                      </a>
                      <span className="text-xs text-[#666670]">/</span>
                      <a
                        href={`tel:${(storeSettings.landline || '').replace(/\D/g, '')}`}
                        className="text-xs font-bold underline text-white"
                      >
                        {storeSettings.landline}
                      </a>
                    </div>
                  </div>
                </div>

                {storeSettings.instagram?.trim() && (
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32]">
                    <Instagram className="w-5 h-5 shrink-0 text-[#FF8A00]" />
                    <div>
                      <p className="text-xs font-extrabold text-white">Instagram</p>
                      <p className="text-xs font-bold text-[#B3B3BD]">{storeSettings.instagram}</p>
                    </div>
                  </div>
                )}
              </div>

              <a
                href={`https://wa.me/${storeSettings.whatsappNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-5 rounded-full text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                <MessageCircle className="w-5 h-5" />
                <span>Chat on WhatsApp ({storeSettings.displayPhone})</span>
              </a>
            </div>

            {/* Quick Staff / Admin Portal Switcher */}
            <div className="app-card p-4 space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#B3B3BD]">
                Cafeteria Operations Portals
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/staff')}
                  className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00]/60 text-left space-y-1 cursor-pointer transition-colors"
                >
                  <Users className="w-4 h-4 text-[#FF8A00]" />
                  <p className="text-xs font-extrabold text-white">Staff POS Portal</p>
                  <p className="text-[10px] text-[#B3B3BD]">Counter & phone orders</p>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#E4002B]/70 text-left space-y-1 cursor-pointer transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-[#E4002B]" />
                  <p className="text-xs font-extrabold text-white">Admin Portal</p>
                  <p className="text-[10px] text-[#B3B3BD]">Menu, staff & settings</p>
                </button>
              </div>
            </div>
          </main>
        )}

        {/* Official Cafeteria Footer */}
        <footer className="px-4 pt-6 pb-4 mt-4 border-t border-[#2A2A32]/70">
          <div className="app-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="shrink-0 w-11 h-11 rounded-full bg-white/95 p-1 flex items-center justify-center shadow-md border border-white/20 overflow-hidden mt-0.5">
                <img
                  src="/logo.webp"
                  alt="HFC - New House of Tea Cafeteria"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="text-sm font-extrabold text-white">{storeSettings.nameEn}</p>
                <p dir="rtl" className="font-arabic text-xs font-bold text-[#FF8A00] text-right sm:text-left">
                  {storeSettings.nameAr}
                </p>
                <p className="text-xs text-[#B3B3BD]">{storeSettings.address}</p>
                {storeSettings.addressAr && (
                  <p dir="rtl" className="font-arabic text-[11px] text-[#B3B3BD] text-right sm:text-left">
                    {storeSettings.addressAr}
                  </p>
                )}
              </div>
            </div>
            <div className="space-y-1 text-xs shrink-0">
              <p className="font-bold text-white">
                WhatsApp / Tel:{' '}
                <a
                  href={`tel:${(storeSettings.displayPhone || '').replace(/\D/g, '')}`}
                  className="text-[#FF8A00] underline"
                >
                  {storeSettings.displayPhone}
                </a>{' '}
                /{' '}
                <a
                  href={`tel:${(storeSettings.landline || '').replace(/\D/g, '')}`}
                  className="text-white underline"
                >
                  {storeSettings.landline}
                </a>
              </p>
              {storeSettings.instagram?.trim() && (
                <p className="text-[#B3B3BD]">
                  Instagram: <span className="font-bold text-white">{storeSettings.instagram}</span>
                </p>
              )}
            </div>
          </div>
        </footer>

        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-full bg-[#16161A] border border-[#FF6B00]/50 text-white text-xs font-bold shadow-2xl flex items-center gap-2 animate-fade-in">
            <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
              <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
            </span>
            <span className="truncate">{toast}</span>
          </div>
        )}

        {/* Fixed Bottom Navigation Bar (solid surface, zero GPU blur) */}
        <nav
          aria-label="Bottom Navigation"
          className="fixed bottom-0 sm:bottom-3 left-1/2 -translate-x-1/2 w-full sm:max-w-[540px] z-30 bg-[#16161A] border-t sm:border border-[#2A2A32] sm:rounded-full px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom),8px)] sm:pb-2"
        >
          <div className="grid grid-cols-5 items-end">
            <button
              type="button"
              onClick={() => handleBottomTab('home')}
              className="flex flex-col items-center gap-0.5 py-1 cursor-pointer"
              style={{ color: activeTab === 'home' ? '#FF8A00' : '#B3B3BD' }}
            >
              <Home className="w-5 h-5" />
              <span className="text-[10px] font-bold">Home</span>
            </button>

            <button
              type="button"
              onClick={() => handleBottomTab('menu')}
              className="flex flex-col items-center gap-0.5 py-1 cursor-pointer"
              style={{ color: activeTab === 'menu' ? '#FF8A00' : '#B3B3BD' }}
            >
              <UtensilsCrossed className="w-5 h-5" />
              <span className="text-[10px] font-bold">Menu</span>
            </button>

            {/* Prominent Center Orders / Cart Button */}
            <div className="flex flex-col items-center -mt-5">
              <button
                type="button"
                onClick={() => {
                  if (cartCount > 0) {
                    setCartOpen(true);
                  } else {
                    handleBottomTab('orders');
                  }
                }}
                aria-label={cartCount > 0 ? 'Open Cart' : 'Open Orders History'}
                className="relative w-14 h-14 rounded-full text-white shadow-xl flex flex-col items-center justify-center active:scale-95 transition-transform border-4 border-[#0B0B0D] cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                {cartCount > 0 ? (
                  <ShoppingBag className="w-5 h-5" />
                ) : (
                  <Receipt className="w-5 h-5" />
                )}
                {cartCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#0B0B0D] border border-[#FF8A00] text-[#FF8A00] text-[10px] font-extrabold flex items-center justify-center">
                    {cartCount}
                  </span>
                ) : orderHistory.length > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#0B0B0D] border border-[#FF8A00] text-[#FF8A00] text-[10px] font-extrabold flex items-center justify-center">
                    {orderHistory.length}
                  </span>
                ) : null}
              </button>
              <span
                className="text-[10px] font-extrabold mt-0.5"
                style={{
                  color:
                    cartCount > 0 || activeTab === 'orders' ? '#FF8A00' : '#FFFFFF',
                }}
              >
                {cartCount > 0 ? `${cartTotal} ${currency}` : 'Orders'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleBottomTab('offers')}
              className="flex flex-col items-center gap-0.5 py-1 cursor-pointer"
              style={{ color: activeTab === 'offers' ? '#FF8A00' : '#B3B3BD' }}
            >
              <Tag className="w-5 h-5" />
              <span className="text-[10px] font-bold">Offers</span>
            </button>

            <button
              type="button"
              onClick={() => handleBottomTab('info')}
              className="flex flex-col items-center gap-0.5 py-1 cursor-pointer"
              style={{ color: activeTab === 'info' ? '#FF8A00' : '#B3B3BD' }}
            >
              <Info className="w-5 h-5" />
              <span className="text-[10px] font-bold">Info</span>
            </button>
          </div>
        </nav>

        {/* Side Drawer Navigation */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/80 flex animate-fade-in"
            onClick={() => setDrawerOpen(false)}
          >
            <aside
              className="w-[82%] max-w-[320px] bg-[#16161A] border-r border-[#2A2A32] h-full shadow-2xl flex flex-col justify-between animate-slide-right text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 pt-[max(env(safe-area-inset-top),20px)] pb-5 space-y-5 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <BrandLogo
                    storeName={storeSettings.nameEn}
                    nameAr={storeSettings.shortNameAr || storeSettings.nameAr}
                  />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="w-8 h-8 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center cursor-pointer text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B3B3BD] px-2 mb-2">
                    Browse Menu
                  </p>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        setActiveTab('home');
                        setDrawerOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                        selectedCategory === cat.id
                          ? 'bg-[#E4002B]/20 text-[#FF8A00] border border-[#E4002B]/50'
                          : 'hover:bg-[#0B0B0D] text-white'
                      }`}
                    >
                      <span>{cat.nameEn}</span>
                      <span dir="rtl" className="font-arabic text-[11px] opacity-80">{cat.nameAr}</span>
                    </button>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#2A2A32] space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B3B3BD] px-2">
                    Your Orders
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      handleBottomTab('orders');
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00]/60 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Receipt className="w-4 h-4 text-[#FF8A00]" />
                      <span>My Order History</span>
                    </span>
                    {orderHistory.length > 0 && (
                      <span className="text-[11px] text-[#FF8A00]">{orderHistory.length}</span>
                    )}
                  </button>
                </div>

                <div className="pt-3 border-t border-[#2A2A32] space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B3B3BD] px-2">
                    Team & Management
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigate('/staff');
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00]/60 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-[#FF8A00]" />
                    <span>Staff Sales Portal (/staff)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigate('/admin');
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#E4002B]/60 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#E4002B]" />
                    <span>Admin Portal (/admin)</span>
                  </button>
                </div>
              </div>

              <div className="px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)] bg-[#0B0B0D] border-t border-[#2A2A32] text-[11px] text-[#B3B3BD] space-y-1">
                <p className="font-bold text-white">
                  {storeSettings.displayPhone} / {storeSettings.landline}
                </p>
                {storeSettings.instagram?.trim() && (
                  <p className="text-[#FF8A00] font-bold">{storeSettings.instagram}</p>
                )}
                <p>{storeSettings.address}</p>
                {storeSettings.addressAr && (
                  <p dir="rtl" className="font-arabic text-right">{storeSettings.addressAr}</p>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* Variant Selection Bottom Sheet */}
        <VariantBottomSheet
          item={variantSheet.item}
          mode={variantSheet.mode}
          currency={currency}
          brandColor={brandColor}
          onClose={() => setVariantSheet({ item: null, mode: 'cart' })}
          onAdd={handleVariantAdd}
          onOrderWhatsApp={openQuickWhatsAppModal}
        />

        {/* Direct Single-Item Quick Order & Mandatory Delivery Details Modal */}
        <QuickOrderModal
          payload={quickOrderPayload}
          onClose={() => setQuickOrderPayload(null)}
          onOpenOrders={() => handleBottomTab('orders')}
        />

        {/* Cart & WhatsApp Checkout Drawer */}
        <CartDrawer
          isOpen={cartOpen}
          onClose={() => setCartOpen(false)}
          onOpenOrders={() => handleBottomTab('orders')}
        />

        {/* Digital Receipt / Bill Modal for Past Orders */}
        <CustomerBillModal
          order={selectedBillOrder}
          storeSettings={storeSettings}
          currency={currency}
          brandColor={brandColor}
          onClose={() => setSelectedBillOrder(null)}
          onReorder={handleReorder}
        />
      </div>
    </div>
  );
}
