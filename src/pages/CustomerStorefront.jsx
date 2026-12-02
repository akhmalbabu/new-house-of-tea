import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Menu,
  Search,
  SlidersHorizontal,
  ShoppingBag,
  ShoppingCart,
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
  ChevronRight,
  Sparkles,
  Check,
  Clock,
  Flame,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import { useStore } from '../utils/storeContext';
import { BrandLogo } from '../components/BrandLogo';
import { VariantBottomSheet } from '../components/VariantBottomSheet';
import { CartDrawer } from '../components/CartDrawer';
import { QuickOrderModal } from '../components/QuickOrderModal';
import { formatItemNumber, sortItemsByNumber } from '../utils/whatsapp';
import { getItemPricing, isHotOfferItem } from '../utils/pricing';

export function CustomerStorefront({ onNavigate }) {
  const {
    storeSettings,
    menuItems,
    banners,
    cart,
    cartCount,
    cartTotal,
    addToCart,
    orders,
  } = useStore();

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
  const [toast, setToast] = useState(null);
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);

  const searchInputRef = useRef(null);
  const bannerScrollRef = useRef(null);
  const menuSectionRef = useRef(null);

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

  const visibleItems = useMemo(
    () => sortItemsByNumber(menuItems.filter((item) => item.visible !== false)),
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    return visibleItems.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }

      if (quickFilter === 'deals' && !isHotOfferItem(item)) return false;
      if (quickFilter === 'featured' && !item.badge) return false;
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

  const showToastMsg = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 1900);
  };

  // Add to Cart handler
  const handleAddToCartClick = (item) => {
    if (!item.inStock) return;
    if (item.variants && item.variants.length > 0) {
      setVariantSheet({ item, mode: 'cart' });
    } else {
      addToCart(item, null, 1);
      showToastMsg(`Added [${formatItemNumber(item)}] ${item.nameEn}`);
    }
  };

  // Direct Single-Item WhatsApp Order opens Quick Order & Delivery Details modal
  const openQuickWhatsAppModal = (item, variant = null, quantity = 1) => {
    setQuickOrderPayload({ item, variant, quantity });
  };

  const handleOrderViaWhatsAppClick = (item) => {
    if (!item.inStock) return;
    if (item.variants && item.variants.length > 0) {
      setVariantSheet({ item, mode: 'whatsapp' });
    } else {
      openQuickWhatsAppModal(item, null, 1);
    }
  };

  const handleVariantAdd = (item, variant, qty) => {
    addToCart(item, variant, qty);
    showToastMsg(`Added ${qty}x [${formatItemNumber(item)}] ${item.nameEn}`);
  };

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

  const handleBannerScroll = () => {
    const el = bannerScrollRef.current;
    if (!el) return;
    const width = el.clientWidth;
    if (width > 0) {
      const idx = Math.round(el.scrollLeft / width);
      setActiveBannerIdx(idx);
    }
  };

  const scrollToBanner = (idx) => {
    const el = bannerScrollRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' });
    setActiveBannerIdx(idx);
  };

  const handleBottomTab = (tab) => {
    setActiveTab(tab);
    if (tab === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'menu') {
      setTimeout(() => {
        menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const badgeStyles = (badge) => {
    switch (badge) {
      case 'BESTSELLER':
        return 'bg-gradient-to-r from-[#E4002B] to-[#FF6B00] text-white';
      case 'FAMILY PACK':
        return 'bg-[#0B0B0D]/90 border border-[#FF8A00]/70 text-[#FF8A00]';
      case 'POPULAR':
        return 'bg-[#FF6B00] text-white';
      case 'SPECIAL':
        return 'bg-[#E4002B] text-white';
      default:
        return 'bg-gradient-to-r from-[#E4002B] to-[#FF6B00] text-white';
    }
  };

  const recentCustomerOrders = useMemo(
    () => orders.filter((o) => o.source === 'customer').slice(0, 3),
    [orders]
  );

  const renderProductCard = (item, isOfferHighlight = false) => {
    const pricing = getItemPricing(item);
    const inCartQty = itemQtyInCart[item.id] || 0;
    const itemNum = formatItemNumber(item);

    return (
      <article
        key={`${isOfferHighlight ? 'offer-' : ''}${item.id}`}
        className={`app-card overflow-hidden flex flex-col justify-between app-card-hover ${
          isOfferHighlight ? 'ring-1 ring-[#FF6B00]/50' : ''
        } ${!item.inStock ? 'opacity-55' : ''}`}
      >
        <div>
          {/* 3:4 Full Photo Container */}
          <div className="relative w-full aspect-[3/4] bg-[#0B0B0D] overflow-hidden">
            <img
              src={item.image}
              alt={item.nameEn}
              loading="lazy"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#16161A]/85 via-transparent to-black/30 pointer-events-none" />

            {/* Top-left High-Contrast Item Number Pill Badge (#01–#51) */}
            <span
              className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-white text-xs font-extrabold tracking-wide shadow-lg border border-white/25"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
              }}
            >
              {itemNum}
            </span>

            {/* Bottom-left Offer Ribbon when discounted or pinned */}
            {item.inStock && (pricing.hasOffer || isOfferHighlight) && (
              <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-full bg-emerald-500 text-[#0B0B0D] text-[10px] font-extrabold uppercase tracking-wide shadow-md">
                {pricing.hasOffer ? `Save ${pricing.savedAmount} ${currency}` : 'HOT DEAL'}
              </span>
            )}

            {/* Top-right Badge */}
            {item.badge && item.inStock && (
              <span
                className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold tracking-wider uppercase shadow-md ${badgeStyles(
                  item.badge
                )}`}
              >
                {item.badge}
              </span>
            )}

            {!item.inStock && (
              <div className="absolute inset-0 bg-black/65 flex items-center justify-center">
                <span className="px-3 py-1 rounded-full bg-[#16161A] border border-[#E4002B] text-white text-[10px] font-extrabold uppercase tracking-wider">
                  Out of Stock
                </span>
              </div>
            )}

            {inCartQty > 0 && item.inStock && (
              <span
                className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-white text-[10px] font-extrabold shadow-md"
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
            <p className="font-arabic text-[11px] font-bold text-[#B3B3BD] truncate">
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
              onClick={() => handleAddToCartClick(item)}
              className="w-full py-2 px-3 rounded-xl bg-[#0B0B0D] hover:bg-[#E4002B] text-white border border-[#E4002B] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors active:scale-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              <span>Add to Cart</span>
            </button>

            <button
              type="button"
              disabled={!item.inStock}
              onClick={() => handleOrderViaWhatsAppClick(item)}
              className="w-full py-2 px-3 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-transform active:scale-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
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
  };

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-white flex flex-col items-center">
      {/* Responsive App Shell (Full Mobile Width -> Clean Centered 1160px Desktop Grid) */}
      <div className="w-full max-w-[1160px] min-h-screen bg-[#0B0B0D] relative pb-28">
        {/* Sticky Dark Header */}
        <header className="sticky top-0 z-30 bg-[#0B0B0D]/95 backdrop-blur-md px-4 pt-3 pb-3 border-b border-[#2A2A32]">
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
                brandColor={brandColor}
                storeName={storeSettings.nameEn}
                nameAr={storeSettings.shortNameAr || storeSettings.nameAr}
              />
            </div>

            <div className="flex items-center gap-2">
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

          <p className="text-[11px] text-[#B3B3BD] font-medium mt-1.5 truncate pl-0.5">
            {storeSettings.tagline}
          </p>

          {/* Pill-Shaped Live Search Bar + Filter Toggle */}
          {(activeTab === 'home' || activeTab === 'menu') && (
            <div className="mt-2.5 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#B3B3BD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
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
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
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
            {/* Hero Promo Banner Carousel */}
            {activeTab === 'home' && !debouncedQuery && activeBanners.length > 0 && (
              <section aria-label="Promotions">
                <div
                  ref={bannerScrollRef}
                  onScroll={handleBannerScroll}
                  className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-[20px] shadow-xl border border-[#2A2A32]"
                >
                  {activeBanners.map((banner) => (
                    <div
                      key={banner.id}
                      className={`min-w-full snap-center bg-gradient-to-br ${
                        banner.bgGradient || 'from-[#E4002B] via-[#C90A24] to-[#FF6B00]'
                      } text-white p-4 sm:p-6 flex items-center justify-between gap-4 relative overflow-hidden`}
                    >
                      <div className="z-10 flex-1 space-y-2 min-w-0">
                        {banner.badge && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/35 backdrop-blur-xs text-[10px] font-extrabold tracking-wider uppercase border border-white/15">
                            <Sparkles className="w-3 h-3 text-[#FF8A00]" />
                            {banner.badge}
                          </span>
                        )}
                        <h2 className="text-lg sm:text-2xl font-extrabold leading-tight">
                          {banner.titleEn}
                        </h2>
                        {banner.titleAr && (
                          <p className="font-arabic text-xs sm:text-sm text-white/95 font-semibold">
                            {banner.titleAr}
                          </p>
                        )}
                        <p className="text-[11px] sm:text-sm text-white/85 line-clamp-2 max-w-[420px]">
                          {banner.subtitleEn}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleBannerOrderNow(banner)}
                          className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B0B0D] text-white font-extrabold text-xs shadow-md border border-white/20 active:scale-95 transition-transform cursor-pointer"
                        >
                          <span>{banner.ctaText || 'Order Now'}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#FF8A00]" />
                        </button>
                      </div>

                      <div className="w-28 h-28 sm:w-40 sm:h-40 rounded-2xl overflow-hidden bg-black/25 shrink-0 shadow-lg border border-white/20">
                        <img
                          src={banner.image}
                          alt={banner.titleEn}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {activeBanners.length > 1 && (
                  <div className="flex items-center justify-center gap-1.5 mt-2.5">
                    {activeBanners.map((b, i) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => scrollToBanner(i)}
                        aria-label={`Slide ${i + 1}`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          activeBannerIdx === i ? 'w-5' : 'w-1.5 bg-[#2A2A32]'
                        }`}
                        style={
                          activeBannerIdx === i
                            ? { background: `linear-gradient(90deg, ${brandColor}, #FF6B00)` }
                            : undefined
                        }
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
                  Categories <span className="font-arabic text-xs text-[#FF8A00] font-semibold mr-1">الأقسام</span>
                </h2>
                <span className="text-[11px] font-bold text-[#B3B3BD]">
                  {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="flex items-start gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4">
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
                        <div className="w-full h-full rounded-full p-0.5 bg-[#0B0B0D]">
                          <img
                            src={cat.image}
                            alt={cat.nameEn}
                            className="w-full h-full rounded-full object-cover"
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
                  {topOfferItems.map((item) => renderProductCard(item, true))}
                </div>
              </section>
            )}

            {/* FULL MENU BELOW */}
            <section aria-label="Full Menu" className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                    Full Menu{' '}
                    <span className="font-arabic text-xs text-[#FF8A00] font-semibold mr-1">
                      القائمة الكاملة
                    </span>
                  </h2>
                </div>
                <span className="text-xs font-bold text-[#B3B3BD]">
                  {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              {filteredItems.length === 0 ? (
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
                  {filteredItems.map((item) => renderProductCard(item, false))}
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
                🔥 Hot Offers & Bestsellers
              </h2>
              <p className="text-xs text-[#B3B3BD]">
                Active meal discounts, family packs, and popular Zinker combos.
              </p>
            </div>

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
                    <p className="font-arabic text-xs text-white/90">{banner.titleAr}</p>
                    <p className="text-xs text-white/85">{banner.subtitleEn}</p>
                    <button
                      type="button"
                      onClick={() => handleBannerOrderNow(banner)}
                      className="mt-1 px-4 py-1.5 rounded-full bg-[#0B0B0D] text-white font-extrabold text-xs border border-white/20 cursor-pointer"
                    >
                      {banner.ctaText || 'Order Now'}
                    </button>
                  </div>
                  <img
                    src={banner.image}
                    alt={banner.titleEn}
                    className="w-24 h-24 rounded-2xl object-cover border border-white/25 shrink-0"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-extrabold text-white">Discounted Deals & Specials</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {allOfferItems.map((item) => renderProductCard(item, isHotOfferItem(item)))}
              </div>
            </div>
          </main>
        )}

        {/* INFO / CONTACT TAB */}
        {activeTab === 'info' && (
          <main className="px-4 pt-4 space-y-4 max-w-[680px] mx-auto">
            <div className="app-card p-5 space-y-4">
              <BrandLogo
                brandColor={brandColor}
                storeName={storeSettings.nameEn}
                nameAr={storeSettings.nameAr}
              />
              <p className="text-xs text-[#B3B3BD] leading-relaxed">
                Serving Ras Al Khaimah with freshly fried crispy chicken buckets, signature Zinker burgers & wraps, sizzling club combos, and refreshing mojitos.
              </p>

              <div className="space-y-3 pt-1">
                <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32]">
                  <MapPin className="w-5 h-5 shrink-0 mt-0.5 text-[#FF8A00]" />
                  <div>
                    <p className="text-xs font-extrabold text-white">Showroom Location</p>
                    <p className="text-xs text-[#B3B3BD] mt-0.5">{storeSettings.address}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32]">
                  <Phone className="w-5 h-5 shrink-0 mt-0.5 text-[#FF8A00]" />
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-white">Call / Order Desk</p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`tel:${storeSettings.displayPhone.replace(/\D/g, '')}`}
                        className="text-xs font-bold underline text-[#FF8A00]"
                      >
                        {storeSettings.displayPhone}
                      </a>
                      <span className="text-xs text-[#666670]">/</span>
                      <a
                        href={`tel:${storeSettings.landline.replace(/\D/g, '')}`}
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

            {recentCustomerOrders.length > 0 && (
              <div className="app-card p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#FF8A00]" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                    Your Recent Orders
                  </h3>
                </div>
                {recentCustomerOrders.map((ord) => (
                  <div
                    key={ord.orderId}
                    className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-extrabold text-white">#{ord.orderId}</p>
                      <p className="text-[#B3B3BD]">{ord.timestamp}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-[#FF8A00]">
                        {ord.total} {currency}
                      </p>
                      <span className="text-[10px] font-bold text-emerald-400">{ord.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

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

        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-full bg-[#16161A] border border-[#FF6B00]/50 text-white text-xs font-bold shadow-2xl flex items-center gap-2 whitespace-nowrap animate-fade-in">
            <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
              <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
            </span>
            <span>{toast}</span>
          </div>
        )}

        {/* Fixed Bottom Navigation Bar (Full mobile width, sleek centered pill dock on desktop) */}
        <nav
          aria-label="Bottom Navigation"
          className="fixed bottom-0 sm:bottom-3 left-1/2 -translate-x-1/2 w-full sm:max-w-[540px] z-30 bg-[#16161A]/95 backdrop-blur-md border-t sm:border border-[#2A2A32] sm:rounded-full px-2 pt-1.5 pb-2 shadow-[0_-8px_28px_rgba(0,0,0,0.65)]"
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
                onClick={() => setCartOpen(true)}
                aria-label="Open Cart & Orders"
                className="relative w-14 h-14 rounded-full text-white shadow-xl flex flex-col items-center justify-center active:scale-95 transition-transform border-4 border-[#0B0B0D] cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                <ShoppingBag className="w-5 h-5" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#0B0B0D] border border-[#FF8A00] text-[#FF8A00] text-[10px] font-extrabold flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </button>
              <span className="text-[10px] font-extrabold mt-0.5 text-white">
                {cartCount > 0 ? (
                  <span className="text-[#FF8A00]">{cartTotal} {currency}</span>
                ) : (
                  'Orders'
                )}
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
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex animate-fade-in"
            onClick={() => setDrawerOpen(false)}
          >
            <aside
              className="w-[82%] max-w-[320px] bg-[#16161A] border-r border-[#2A2A32] h-full shadow-2xl flex flex-col justify-between animate-slide-right text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 space-y-5 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <BrandLogo
                    brandColor={brandColor}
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
                      <span className="font-arabic text-[11px] opacity-80">{cat.nameAr}</span>
                    </button>
                  ))}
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

              <div className="p-4 bg-[#0B0B0D] border-t border-[#2A2A32] text-[11px] text-[#B3B3BD] space-y-1">
                <p className="font-bold text-white">
                  {storeSettings.displayPhone} / {storeSettings.landline}
                </p>
                <p>{storeSettings.address}</p>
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
        />

        {/* Cart & WhatsApp Checkout Drawer */}
        <CartDrawer isOpen={cartOpen} onClose={() => setCartOpen(false)} />
      </div>
    </div>
  );
}
