import React, { useState, useMemo, useRef, useEffect, lazy, Suspense } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  MessageCircle,
  Save,
  LogOut,
  Users,
  ClipboardList,
  ShoppingBag,
  ArrowLeft,
  CreditCard,
  Banknote,
  CheckCircle2,
  X,
  MapPin,
} from 'lucide-react';
import { CATEGORIES } from '../utils/categories';
import { useStore } from '../utils/storeContext';
import { auth } from '../firebase';
import { BrandLogo } from '../components/BrandLogo';
import { VariantBottomSheet } from '../components/VariantBottomSheet';
import { MenuImage } from '../components/MenuImage';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { IncomingOrderBanner } from '../components/IncomingOrderBanner';
import { useIncomingOrderAlert } from '../utils/useIncomingOrderAlert';
import {
  buildWhatsAppOrderText,
  buildWhatsAppUrl,
  formatItemNumber,
  formatOrderTimestamp,
  sortItemsByNumber,
} from '../utils/whatsapp';
import { getItemPricing, roundCurrency, toSafeNumber } from '../utils/pricing';
import {
  getTodayUAE,
  isSpecialOfferActiveToday,
  specialOfferToCartItem,
} from '../utils/specialOffers';
import { DEFAULT_DELIVERY_SETTINGS, calculateDeliveryFee } from '../../shared/deliveryFee.js';
import {
  buildDeliveryOrderMetadata,
  fetchDeliveryDistanceQuote,
  recalculateQuoteWithRules,
} from '../utils/deliveryDistance';

const GeoapifyMapPickerModal = lazy(() =>
  import('../components/GeoapifyMapPickerModal').then((m) => ({
    default: m.GeoapifyMapPickerModal,
  }))
);

export function StaffPortal({ onNavigate }) {
  const {
    storeSettings,
    deliverySettings,
    menuItems,
    specialOffers,
    currentStaff,
    loginStaff,
    logoutStaff,
    isAuthReady,
    isOrdersReady,
    isLoading,
    orders,
    addOrder,
    updateOrderStatus,
    cloudError,
  } = useStore();

  const brandColor = storeSettings.brandColor || '#E4002B';
  const currency = storeSettings.currency || 'DHS';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [view, setView] = useState('pos');
  const [orderFilter, setOrderFilter] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [ticket, setTicket] = useState([]);
  const [variantItem, setVariantItem] = useState(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderType, setOrderType] = useState('Counter Pickup');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [discountMode, setDiscountMode] = useState('AED');
  const [discountValue, setDiscountValue] = useState('');
  const [posDeliveryDistance, setPosDeliveryDistance] = useState('');
  const [posDeliveryQuote, setPosDeliveryQuote] = useState(null);
  const [posDeliveryPin, setPosDeliveryPin] = useState(null);
  const [posDeliveryFeeOverride, setPosDeliveryFeeOverride] = useState('');
  const [posMapOpen, setPosMapOpen] = useState(false);
  const [cashPaid, setCashPaid] = useState('');
  const [notes, setNotes] = useState('');

  const [receiptOrder, setReceiptOrder] = useState(null);
  const [posToast, setPosToast] = useState('');
  const [posError, setPosError] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [todayUAE, setTodayUAE] = useState(() => getTodayUAE());
  const toastTimerRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setTodayUAE(getTodayUAE()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const { soundEnabled, toggleSound, testSound, pendingCustomerOrders } =
    useIncomingOrderAlert({
      orders,
      isOrdersReady,
      isActive: Boolean(currentStaff),
      currency,
    });

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (isSigningIn) return;
    setLoginError('');
    setIsSigningIn(true);
    try {
      const res = await loginStaff(identifier, password);
      if (!res.ok) {
        setLoginError(res.error || 'Failed to sign in.');
      } else {
        setLoginError('');
        setIdentifier('');
        setPassword('');
      }
    } catch (error) {
      setLoginError(error?.message || 'Unexpected sign-in error.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const activeSpecialOfferItems = useMemo(
    () =>
      specialOffers
        .filter((offer) => isSpecialOfferActiveToday(offer, todayUAE))
        .map((offer) => ({ ...specialOfferToCartItem(offer), category: 'special-offers' })),
    [specialOffers, todayUAE]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchesSearch = (item) => {
      if (!q) return true;
      const cleanQ = q.replace(/^#/, '');
      const itemNum = formatItemNumber(item).toLowerCase();
      return (
        itemNum.includes(q) ||
        itemNum.replace(/^#/, '').includes(cleanQ) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.nameAr.toLowerCase().includes(q)
      );
    };

    const matchingSpecials =
      selectedCategory === 'all' || selectedCategory === 'special-offers'
        ? activeSpecialOfferItems.filter(matchesSearch)
        : [];

    const regularItems =
      selectedCategory === 'special-offers'
        ? []
        : sortItemsByNumber(
            menuItems.filter((item) => {
              if (item.visible === false) return false;
              if (selectedCategory === 'bestseller') {
                if (item.category !== 'bestseller' && item.badge !== 'BESTSELLER') return false;
              } else if (selectedCategory !== 'all' && item.category !== selectedCategory) {
                return false;
              }
              return matchesSearch(item);
            })
          );

    return [...matchingSpecials, ...regularItems];
  }, [activeSpecialOfferItems, menuItems, selectedCategory, search]);

  const itemsSubtotal = useMemo(
    () =>
      roundCurrency(
        ticket.reduce(
          (s, item) =>
            s +
            toSafeNumber(item.price ?? item.unitPrice, 0) * toSafeNumber(item.quantity, 0),
          0
        )
      ),
    [ticket]
  );

  const discountAmount = useMemo(() => {
    const rawVal = Math.max(0, Number(discountValue) || 0);
    if (rawVal <= 0 || itemsSubtotal <= 0) return 0;
    if (discountMode === '%') {
      return Math.min(itemsSubtotal, Number(((itemsSubtotal * rawVal) / 100).toFixed(2)));
    }
    return Math.min(itemsSubtotal, Number(rawVal.toFixed(2)));
  }, [discountMode, discountValue, itemsSubtotal]);

  const activeDeliverySettings = deliverySettings || DEFAULT_DELIVERY_SETTINGS;
  const activeDeliveryPresets = useMemo(
    () =>
      Array.isArray(activeDeliverySettings.areaPresets)
        ? activeDeliverySettings.areaPresets.filter((p) => p && p.active !== false)
        : [],
    [activeDeliverySettings.areaPresets]
  );

  const isPhoneDelivery = orderType === 'Phone Delivery';
  const isDistanceDeliveryEnabled = activeDeliverySettings.enabled !== false;

  const effectivePosDeliveryQuote = useMemo(() => {
    if (!isPhoneDelivery || !posDeliveryQuote) return null;
    return recalculateQuoteWithRules(posDeliveryQuote, activeDeliverySettings) || posDeliveryQuote;
  }, [isPhoneDelivery, posDeliveryQuote, activeDeliverySettings]);

  const hasValidPosDeliveryQuote = Boolean(
    !isPhoneDelivery ||
      !isDistanceDeliveryEnabled ||
      (effectivePosDeliveryQuote &&
        effectivePosDeliveryQuote.withinRange === true &&
        Number.isFinite(Number(effectivePosDeliveryQuote.deliveryFeeAed)))
  );

  const activePosDeliveryFee = useMemo(() => {
    if (!isPhoneDelivery) return 0;
    if (!isDistanceDeliveryEnabled) {
      if (posDeliveryFeeOverride !== '') {
        return Math.max(0, roundCurrency(toSafeNumber(posDeliveryFeeOverride, 0)));
      }
      return Math.max(0, roundCurrency(toSafeNumber(storeSettings?.deliveryFee, 0)));
    }
    if (effectivePosDeliveryQuote && effectivePosDeliveryQuote.withinRange) {
      return Math.max(0, roundCurrency(toSafeNumber(effectivePosDeliveryQuote.deliveryFeeAed, 0)));
    }
    return 0;
  }, [
    isPhoneDelivery,
    isDistanceDeliveryEnabled,
    posDeliveryFeeOverride,
    effectivePosDeliveryQuote,
    storeSettings?.deliveryFee,
  ]);

  const finalTotal = useMemo(
    () =>
      Math.max(
        0,
        Number((itemsSubtotal - discountAmount + activePosDeliveryFee).toFixed(2))
      ),
    [itemsSubtotal, discountAmount, activePosDeliveryFee]
  );

  const ticketCount = useMemo(
    () => ticket.reduce((s, item) => s + toSafeNumber(item.quantity, 0), 0),
    [ticket]
  );

  const pendingOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'Pending' || o.status === 'Sent to WhatsApp').length,
    [orders]
  );

  const visibleOrders = useMemo(() => {
    if (!currentStaff) return [];
    if (orderFilter === 'customer') return orders.filter((o) => o.source === 'customer');
    if (orderFilter === 'mine') return orders.filter((o) => o.staffId === currentStaff.id);
    return orders;
  }, [orders, currentStaff, orderFilter]);

  const addTicketItem = (item, variant = null, qty = 1) => {
    if (item.inStock === false) return;
    const variantId = variant ? String(variant.id || variant.label || 'variant') : 'default';
    const variantLabel = variant ? String(variant.label || '') : '';
    const unitPrice = roundCurrency(
      variant
        ? toSafeNumber(variant.price, toSafeNumber(item.price, 0))
        : toSafeNumber(item.price, 0)
    );
    const rawOriginal = roundCurrency(
      variant
        ? toSafeNumber(variant.originalPrice, unitPrice)
        : toSafeNumber(item.originalPrice, unitPrice)
    );
    const originalPrice = rawOriginal > unitPrice ? rawOriginal : unitPrice;
    const qtyToAdd = Math.max(1, Math.round(toSafeNumber(qty, 1)));
    const cartKey = `${item.id}::${variantId}`;

    setPosError('');
    setTicket((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        return prev.map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + qtyToAdd } : c
        );
      }
      return [
        ...prev,
        {
          cartKey,
          itemId: item.id,
          itemNumber: formatItemNumber(item),
          nameEn: item.nameEn,
          nameAr: item.nameAr,
          image: item.image,
          variantId,
          variantLabel,
          unitPrice,
          price: unitPrice,
          originalPrice,
          quantity: qtyToAdd,
        },
      ];
    });
  };

  const handleTapItem = (item) => {
    if (item.inStock === false) return;
    if (Array.isArray(item.variants) && item.variants.length > 0) {
      setVariantItem(item);
    } else {
      addTicketItem(item, null, 1);
    }
  };

  const updateTicketQty = (cartKey, delta) => {
    setTicket((prev) =>
      prev
        .map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const showNotice = (msg) => {
    setPosToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setPosToast(''), 2400);
  };

  const createPosOrder = async (mode = 'save') => {
    if (ticket.length === 0 || !currentStaff || isSubmittingOrder) return;
    if (!hasValidPosDeliveryQuote) {
      setPosError(
        effectivePosDeliveryQuote && !effectivePosDeliveryQuote.withinRange
          ? `Distance ${effectivePosDeliveryQuote.distanceKm} km exceeds ${activeDeliverySettings.maxDeliveryKm} km max delivery radius.`
          : 'Select an area preset, pin on map, or enter delivery distance (km) to calculate delivery fee.'
      );
      return;
    }
    setPosError('');
    setIsSubmittingOrder(true);

    try {
      const activeUid = auth?.currentUser?.uid || currentStaff.id;
      const orderId = `POS-${Date.now().toString().slice(-6)}`;
      const isoNow = new Date().toISOString();
      const subtotalValue = Number(itemsSubtotal);
      const deliveryFeeValue = Number(activePosDeliveryFee);
      const totalValue = Number(finalTotal);
      const discountNote =
        discountAmount > 0 ? `[POS Discount: -${discountAmount.toFixed(2)} AED]` : '';
      const distNote =
        isPhoneDelivery && effectivePosDeliveryQuote?.distanceKm !== undefined
          ? `[Dist: ${effectivePosDeliveryQuote.distanceKm} km${
              effectivePosDeliveryQuote.isEstimated ? ' est' : ''
            }]`
          : '';
      const combinedNotes = [notes?.trim(), discountNote, distNote]
        .filter(Boolean)
        .join(' ')
        .slice(0, 500);

      const deliveryMeta = buildDeliveryOrderMetadata({
        isDelivery: isPhoneDelivery,
        customerLat: posDeliveryPin?.lat ?? null,
        customerLng: posDeliveryPin?.lng ?? null,
        quote: isPhoneDelivery ? effectivePosDeliveryQuote : null,
        deliveryFee: deliveryFeeValue,
        deliverySource: !isPhoneDelivery
          ? 'pickup'
          : effectivePosDeliveryQuote?.source ||
            (!isDistanceDeliveryEnabled
              ? posDeliveryFeeOverride !== ''
                ? 'custom_override'
                : 'flat_fee'
              : 'manual_km'),
        areaPreset: posDeliveryPin?.areaPreset || '',
      });

      const payload = {
        orderId,
        source: 'staff',
        createdAt: isoNow,
        timestamp: isoNow,
        customerName: customerName?.trim() || 'Walk-in Customer',
        customerPhone: customerPhone?.trim() || '',
        orderType: orderType || 'Counter / POS',
        notes: combinedNotes,
        paymentMethod: paymentMethod || 'Cash',
        items: ticket.map((t) => ({ ...t })),
        subtotal: subtotalValue,
        deliveryFee: deliveryFeeValue,
        total: totalValue,
        status: 'Pending',
        staffId: activeUid,
        staffUsername: currentStaff.username || '',
        staffName: currentStaff.name || '',
        ...deliveryMeta,
      };

      const saveRes = await addOrder(payload);
      if (!saveRes?.ok) {
        const errMsg = saveRes?.error || 'Failed to sync order to Firestore.';
        setPosError(errMsg);
        showNotice(errMsg);
        return;
      }

      const savedOrder = saveRes.order || payload;
      const cashPaidValue = paymentMethod === 'Cash' ? toSafeNumber(cashPaid, 0) : 0;
      setTicket([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountValue('');
      setPosDeliveryDistance('');
      setPosDeliveryQuote(null);
      setPosDeliveryPin(null);
      setPosDeliveryFeeOverride('');
      setCashPaid('');
      setNotes('');

      if (mode === 'whatsapp') {
        const msg = buildWhatsAppOrderText({
          ...savedOrder,
          timestamp: formatOrderTimestamp(),
          storeName: storeSettings.nameEn,
          storeNameAr: storeSettings.nameAr,
          storePhone: storeSettings.displayPhone,
          storeLandline: storeSettings.landline,
          storeAddress: storeSettings.address,
          storeInstagram: storeSettings.instagram,
          deliveryDistanceKm: savedOrder.distanceKm ?? null,
          deliveryIsEstimated: Boolean(savedOrder.isEstimated),
          customerLat: savedOrder.customerLat ?? null,
          customerLng: savedOrder.customerLng ?? null,
          currency,
        });
        window.open(buildWhatsAppUrl(storeSettings.whatsappNumber, msg), '_blank', 'noopener,noreferrer');
        showNotice(`Order #${orderId} saved & opened in WhatsApp`);
      } else if (mode === 'print') {
        setReceiptOrder({
          ...savedOrder,
          ...(cashPaidValue > 0 ? { cashPaid: cashPaidValue } : {}),
        });
      } else {
        showNotice(`Order #${orderId} saved (${totalValue} ${currency})`);
      }
    } catch (error) {
      const errMsg = error?.message || 'Unexpected error submitting POS order.';
      setPosError(errMsg);
      showNotice(errMsg);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // ================= AUTH INITIALIZING =================
  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] text-[#B3B3BD] flex items-center justify-center text-xs font-bold">
        Verifying staff session...
      </div>
    );
  }

  // ================= LOGIN VIEW =================
  if (!currentStaff) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] text-white flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-[420px] space-y-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B3B3BD] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Customer Storefront</span>
          </button>

          <div className="app-card p-6 space-y-5">
            <div className="flex items-center justify-between">
              <BrandLogo
                storeName={storeSettings.nameEn}
                nameAr={storeSettings.shortNameAr}
              />
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-extrabold text-white"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                STAFF POS
              </span>
            </div>

            <div>
              <h1 className="text-xl font-extrabold text-white">
                Sales Staff Sign In
              </h1>
              <p className="text-xs text-[#B3B3BD] mt-0.5">
                Sign in with your individual staff credentials to take counter & phone orders.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Staff Username or Email
                </label>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. ali or ali@hft.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Password / PIN
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              {loginError && (
                <p className="text-xs font-bold text-[#FF8A00] bg-[#E4002B]/20 border border-[#E4002B]/40 px-3 py-2 rounded-xl">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSigningIn}
                className="w-full py-3 rounded-full text-white font-extrabold text-sm shadow-lg disabled:opacity-60 cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                {isSigningIn ? 'Signing In...' : 'Sign In to Staff POS'}
              </button>
            </form>

            <p className="text-[11px] text-[#B3B3BD] text-center pt-1">
              Staff accounts are assigned by the Cafeteria Admin in the Admin Portal.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ================= AUTHENTICATED POS PORTAL =================
  return (
    <div className="min-h-screen bg-[#0B0B0D] text-white flex flex-col">
      {/* Top Staff POS Bar */}
      <header className="no-print sticky top-0 z-30 bg-[#16161A] border-b border-[#2A2A32] px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="w-9 h-9 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center text-white hover:border-[#FF6B00] cursor-pointer"
              title="Public Storefront"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <BrandLogo
              storeName="Staff Sales POS"
              nameAr={`${currentStaff.name} (@${currentStaff.username})`}
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-[#0B0B0D] p-1 rounded-full border border-[#2A2A32]">
              <button
                type="button"
                onClick={() => setView('pos')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                  view === 'pos' ? 'bg-[#16161A] text-white border border-[#FF6B00]/50' : 'text-[#B3B3BD]'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>New Order</span>
              </button>
              <button
                type="button"
                onClick={() => setView('orders')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                  view === 'orders' ? 'bg-[#16161A] text-white border border-[#FF6B00]/50' : 'text-[#B3B3BD]'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>
                  Live Orders ({orders.length})
                  {pendingOrderCount > 0 ? ` • ${pendingOrderCount} Pending` : ''}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSound}
                className={`px-2.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                  soundEnabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-[#0B0B0D] border-[#2A2A32] text-[#B3B3BD]'
                }`}
              >
                {soundEnabled ? '🔔 Sound ON' : '🔕 Muted'}
              </button>
              <button
                type="button"
                onClick={() => {
                  testSound();
                  showNotice('POS order chime tested');
                }}
                className="px-2.5 py-1.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-bold text-[#FF8A00] cursor-pointer"
              >
                Test Bell
              </button>
            </div>

            <button
              type="button"
              onClick={logoutStaff}
              className="px-3 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#E4002B] text-xs font-bold text-white hover:text-[#FF8A00] flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {cloudError && (
        <div className="no-print max-w-7xl w-full mx-auto px-4 pt-3">
          <div className="app-card px-4 py-2.5 border border-[#E4002B]/50 text-xs text-[#FFB0B0]">
            Firestore: {cloudError}
          </div>
        </div>
      )}

      {posToast && (
        <div className="no-print fixed top-16 right-4 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-full bg-[#16161A] border border-[#FF6B00]/60 text-white text-xs font-bold shadow-2xl flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{posToast}</span>
        </div>
      )}

      {pendingCustomerOrders.length > 0 && (
        <div className="no-print max-w-7xl w-full mx-auto px-4 pt-4">
          <IncomingOrderBanner
            pendingOrders={pendingCustomerOrders}
            currency={currency}
            onAcceptOrder={async (ord) => {
              const res = await updateOrderStatus(
                ord.firestoreId || ord.orderId,
                'Preparing'
              );
              if (res && !res.ok) {
                showNotice(res.error);
              } else {
                showNotice(`Order #${ord.orderId} accepted — Preparing`);
              }
            }}
            onViewOrder={(ord) => setReceiptOrder(ord)}
          />
        </div>
      )}

      {view === 'pos' ? (
        <div className="no-print max-w-7xl w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
          {/* Left: Fast Catalog Grid */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-3">
            <div className="app-card p-3 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#B3B3BD] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Instant POS search: item #01–#51, English or Arabic name..."
                  className="w-full pl-10 pr-8 py-2.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3BD] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {[
                  CATEGORIES[0],
                  ...(activeSpecialOfferItems.length > 0
                    ? [
                        {
                          id: 'special-offers',
                          nameEn: `Special Offers (${activeSpecialOfferItems.length})`,
                        },
                      ]
                    : []),
                  ...CATEGORIES.slice(1),
                ].map((c) => {
                  const active = selectedCategory === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCategory(c.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'text-white'
                          : 'bg-[#0B0B0D] border border-[#2A2A32] text-[#B3B3BD] hover:text-white'
                      }`}
                      style={
                        active
                          ? { background: `linear-gradient(135deg, ${brandColor}, #FF6B00)` }
                          : undefined
                      }
                    >
                      {c.nameEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rapid Tap Product Tiles */}
            {isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((id) => (
                  <div key={id} className="app-card p-2.5 space-y-2 animate-pulse">
                    <div className="flex items-start gap-2">
                      <div className="w-12 aspect-[3/4] rounded-xl bg-[#222229] shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-4 w-10 rounded bg-[#222229]" />
                        <div className="h-3.5 w-full rounded-full bg-[#222229]" />
                        <div className="h-3 w-2/3 rounded-full bg-[#222229]" />
                      </div>
                    </div>
                    <div className="pt-1.5 border-t border-[#2A2A32] flex items-center justify-between">
                      <div className="h-4 w-14 rounded-full bg-[#222229]" />
                      <div className="w-6 h-6 rounded-full bg-[#222229]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {filteredItems.map((item, idx) => {
                const pricing = getItemPricing(item);
                const itemNum = formatItemNumber(item);

                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.inStock === false}
                    onClick={() => handleTapItem(item)}
                    className={`app-card p-2.5 text-left flex flex-col justify-between gap-2 transition-all active:scale-97 cursor-pointer ${
                      item.inStock === false
                        ? 'opacity-45 cursor-not-allowed'
                        : 'hover:border-[#FF6B00]/60'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <MenuImage
                        src={item.image}
                        alt={item.nameEn}
                        eager={idx < 4}
                        wrapperClassName="w-12 aspect-[3/4] rounded-xl shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="inline-block text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FF8A00]/15 border border-[#FF8A00]/45 text-[#FF8A00]">
                          {itemNum}
                        </span>
                        <p className="text-xs font-extrabold text-white line-clamp-2 mt-0.5 leading-tight">
                          {item.nameEn}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-[#2A2A32]">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-sm font-extrabold text-[#FF8A00]">
                          {pricing.hasVariants ? 'From ' : ''}
                          {pricing.dealPrice} {currency}
                        </span>
                        {pricing.hasOffer && (
                          <span className="text-[10px] text-[#8E8E99] line-through font-bold">
                            {pricing.originalPrice}
                          </span>
                        )}
                      </div>
                      <span
                        className="w-6 h-6 rounded-full text-white flex items-center justify-center text-xs shrink-0"
                        style={
                          item.inStock !== false
                            ? { background: `linear-gradient(135deg, ${brandColor}, #FF6B00)` }
                            : { backgroundColor: '#2A2A32' }
                        }
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            )}
          </div>

          {/* Right: POS Ticket & Checkout */}
          <div className="lg:col-span-5 xl:col-span-4">
            <div className="app-card p-4 space-y-3.5 lg:sticky lg:top-20">
              <div className="flex items-center justify-between border-b border-[#2A2A32] pb-2.5">
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    Current Order Ticket
                  </h2>
                  <p className="text-[11px] text-[#B3B3BD]">
                    {ticketCount} items • Staff: {currentStaff.name}
                  </p>
                </div>
                {ticket.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTicket([]);
                      setDiscountValue('');
                      setPosDeliveryDistance('');
                      setPosDeliveryQuote(null);
                      setPosDeliveryPin(null);
                      setPosDeliveryFeeOverride('');
                      setCashPaid('');
                    }}
                    className="text-xs font-bold text-[#FF8A00] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Ticket Lines */}
              <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1">
                {ticket.length === 0 ? (
                  <p className="text-xs text-[#B3B3BD] text-center py-6 bg-[#0B0B0D] border border-[#2A2A32] rounded-2xl">
                    Tap any menu item to add to ticket
                  </p>
                ) : (
                  ticket.map((item) => {
                    const itemNum = formatItemNumber(item);
                    return (
                      <div
                        key={item.cartKey}
                        className="p-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-white truncate">
                            <span className="text-[#FF8A00] mr-1">[{itemNum}]</span>
                            {item.nameEn}
                          </p>
                          {item.variantLabel && (
                            <p className="text-[10px] font-semibold text-[#B3B3BD] truncate">
                              {item.variantLabel}
                            </p>
                          )}
                          <p className="text-xs font-extrabold text-[#FF8A00] mt-0.5">
                            {item.unitPrice * item.quantity} {currency}
                          </p>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateTicketQty(item.cartKey, -1)}
                            className="w-6 h-6 rounded-full bg-[#16161A] border border-[#2A2A32] text-white flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateTicketQty(item.cartKey, 1)}
                            className="w-6 h-6 rounded-full bg-[#16161A] border border-[#2A2A32] text-white flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTicketQty(item.cartKey, -item.quantity)}
                            className="w-6 h-6 rounded-full text-[#B3B3BD] hover:text-[#E4002B] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Customer & Payment Fields */}
              <div className="space-y-2.5 pt-2 border-t border-[#2A2A32]">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Customer Name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-xs text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                  />
                  <input
                    type="tel"
                    placeholder="Phone Number"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-xs text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={orderType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setOrderType(nextType);
                      if (nextType !== 'Phone Delivery') {
                        setPosDeliveryDistance('');
                        setPosDeliveryQuote(null);
                        setPosDeliveryPin(null);
                        setPosDeliveryFeeOverride('');
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-xs font-bold text-white focus:outline-none"
                  >
                    <option value="Counter Pickup">Counter Pickup</option>
                    <option value="Phone Delivery">Phone Delivery</option>
                    <option value="Dine-In">Dine-In</option>
                  </select>

                  <div className="grid grid-cols-2 gap-1 bg-[#0B0B0D] p-1 rounded-xl border border-[#2A2A32]">
                    {[
                      { id: 'Cash', icon: Banknote },
                      { id: 'Card', icon: CreditCard },
                    ].map((pm) => {
                      const Icon = pm.icon;
                      const active = paymentMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setPaymentMethod(pm.id)}
                          className={`py-1 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                            active
                              ? 'bg-[#16161A] text-[#FF8A00] border border-[#FF6B00]/40'
                              : 'text-[#B3B3BD]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{pm.id}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Phone Delivery Distance & Fee Calculator */}
                {isPhoneDelivery && (
                  <div className="p-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-[#B3B3BD] uppercase tracking-wider flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#FF8A00]" />
                        <span>Delivery Fee</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPosMapOpen(true)}
                        className="px-2 py-0.5 rounded-md bg-[#16161A] border border-[#2A2A32] hover:border-[#FF6B00] text-[10px] font-bold text-[#FF8A00] cursor-pointer"
                      >
                        Pick on Map
                      </button>
                    </div>

                    {activeDeliveryPresets.length > 0 && (
                      <select
                        value=""
                        onChange={async (e) => {
                          const preset = activeDeliveryPresets.find((p) => p.id === e.target.value);
                          if (!preset) return;
                          try {
                            const quote = await fetchDeliveryDistanceQuote({
                              destLat: preset.lat,
                              destLng: preset.lng,
                              deliverySettings: activeDeliverySettings,
                            });
                            setPosDeliveryPin({
                              lat: preset.lat,
                              lng: preset.lng,
                              label: preset.name,
                              areaPreset: preset.name,
                            });
                            setPosDeliveryQuote(quote);
                            setPosDeliveryDistance(String(quote.distanceKm));
                            setPosDeliveryFeeOverride('');
                          } catch {
                            showNotice('Could not calculate area distance.');
                          }
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-xs font-bold text-white"
                      >
                        <option value="">Select quick area preset...</option>
                        {activeDeliveryPresets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        placeholder="Distance (km) *"
                        value={posDeliveryDistance}
                        onChange={(e) => {
                          const rawKm = e.target.value;
                          setPosDeliveryDistance(rawKm);
                          setPosDeliveryFeeOverride('');
                          setPosDeliveryPin(null);
                          if (rawKm === '') {
                            setPosDeliveryQuote(null);
                            return;
                          }
                          const res = calculateDeliveryFee({
                            distanceKm: rawKm,
                            orderType: 'Phone Delivery',
                            freeRadiusKm: activeDeliverySettings.freeRadiusKm,
                            baseFeeAfterFree: activeDeliverySettings.baseFeeAfterFree,
                            extraKmRate: activeDeliverySettings.extraKmRate,
                            maxDeliveryKm: activeDeliverySettings.maxDeliveryKm,
                          });
                          setPosDeliveryQuote({
                            ...res,
                            isEstimated: false,
                            source: 'manual_km',
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-xs text-white placeholder:text-[#7D7D87]"
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        readOnly={isDistanceDeliveryEnabled}
                        placeholder={`Fee (${currency})`}
                        value={
                          !isDistanceDeliveryEnabled && posDeliveryFeeOverride !== ''
                            ? posDeliveryFeeOverride
                            : effectivePosDeliveryQuote?.withinRange
                              ? String(effectivePosDeliveryQuote.deliveryFeeAed)
                              : !isDistanceDeliveryEnabled
                                ? String(activePosDeliveryFee)
                                : ''
                        }
                        onChange={(e) => {
                          if (!isDistanceDeliveryEnabled) {
                            setPosDeliveryFeeOverride(e.target.value);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-xs font-bold text-[#FF8A00] placeholder:text-[#7D7D87]"
                      />
                    </div>

                    {isDistanceDeliveryEnabled && !effectivePosDeliveryQuote && (
                      <p className="text-[10px] font-bold text-[#FF8A00]">
                        Pin on map, pick area preset, or enter km to compute delivery fee.
                      </p>
                    )}

                    {effectivePosDeliveryQuote && !effectivePosDeliveryQuote.withinRange && (
                      <p className="text-[10px] font-bold text-[#FF8A00]">
                        {effectivePosDeliveryQuote.distanceKm} km exceeds {activeDeliverySettings.maxDeliveryKm} km max delivery radius (blocked).
                      </p>
                    )}
                  </div>
                )}

                {/* Counter Discount Control (Default Direct AED + % Toggle) */}
                {ticket.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-[#B3B3BD] uppercase tracking-wider">
                        Discount
                      </span>
                      <div className="flex items-center gap-1 bg-[#16161A] p-0.5 rounded-lg border border-[#2A2A32]">
                        {['AED', '%'].map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              setDiscountMode(mode);
                              setDiscountValue('');
                            }}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer ${
                              discountMode === mode
                                ? 'bg-[#FF6B00] text-white'
                                : 'text-[#B3B3BD] hover:text-white'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder={discountMode === 'AED' ? '0.00 AED' : '0 %'}
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        className="w-24 px-2.5 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-xs font-bold text-[#FF8A00] placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                      />
                      <div className="flex flex-wrap items-center gap-1 flex-1 justify-end">
                        {(discountMode === 'AED' ? [1, 2, 5, 10] : [5, 10, 15]).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setDiscountValue(String(preset))}
                            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                              Number(discountValue) === preset
                                ? 'bg-[#FF6B00]/20 border-[#FF6B00] text-[#FF8A00]'
                                : 'bg-[#16161A] border-[#2A2A32] text-[#B3B3BD] hover:text-white'
                            }`}
                          >
                            {discountMode === 'AED' ? `${preset} AED` : `${preset}%`}
                          </button>
                        ))}
                        {discountValue !== '' && (
                          <button
                            type="button"
                            onClick={() => setDiscountValue('')}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold bg-[#16161A] border border-[#2A2A32] text-[#B3B3BD] hover:text-white cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {paymentMethod === 'Cash' && ticket.length > 0 && (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Cash Paid (Optional)"
                      value={cashPaid}
                      onChange={(e) => setCashPaid(e.target.value)}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-xs text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                    />
                    {toSafeNumber(cashPaid, 0) >= finalTotal && (
                      <span className="text-[11px] font-bold text-emerald-400 shrink-0">
                        Bal: {roundCurrency(toSafeNumber(cashPaid, 0) - finalTotal).toFixed(2)} {currency}
                      </span>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  placeholder="Order Notes / Kitchen Remarks..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-xs text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              {/* Total & Actions */}
              <div className="pt-2 border-t border-[#2A2A32] space-y-2.5">
                {posError && (
                  <p className="text-[11px] font-bold text-[#FF8A00] bg-[#E4002B]/20 border border-[#E4002B]/40 px-3 py-2 rounded-xl">
                    {posError}
                  </p>
                )}

                {(discountAmount > 0 || activePosDeliveryFee > 0) && (
                  <div className="space-y-0.5 text-[11px]">
                    <div className="flex items-center justify-between text-[#B3B3BD]">
                      <span>Subtotal</span>
                      <span>
                        {itemsSubtotal.toFixed(2)} {currency}
                      </span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex items-center justify-between text-emerald-400 font-bold">
                        <span>
                          POS Discount {discountMode === '%' ? `(${discountValue}%)` : ''}
                        </span>
                        <span>
                          -{discountAmount.toFixed(2)} {currency}
                        </span>
                      </div>
                    )}
                    {activePosDeliveryFee > 0 && (
                      <div className="flex items-center justify-between text-[#B3B3BD]">
                        <span>
                          Delivery Fee
                          {effectivePosDeliveryQuote?.distanceKm !== undefined
                            ? ` (${effectivePosDeliveryQuote.distanceKm} km)`
                            : ''}
                        </span>
                        <span className="text-white font-bold">
                          +{activePosDeliveryFee.toFixed(2)} {currency}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#B3B3BD]">Total Amount</span>
                  <span className="text-xl font-extrabold text-[#FF8A00]">
                    {finalTotal} {currency}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={ticket.length === 0 || isSubmittingOrder || !hasValidPosDeliveryQuote}
                  onClick={() => createPosOrder('save')}
                  className="w-full py-3 rounded-full text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-40 cursor-pointer"
                  style={{
                    background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                  }}
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmittingOrder ? 'Saving Order...' : 'Save Order to Log'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={ticket.length === 0 || isSubmittingOrder || !hasValidPosDeliveryQuote}
                    onClick={() => createPosOrder('whatsapp')}
                    className="py-2.5 px-3 rounded-full bg-[#0B0B0D] border border-[#FF6B00]/60 hover:bg-[#FF6B00]/20 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#FF8A00]" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    disabled={ticket.length === 0 || isSubmittingOrder || !hasValidPosDeliveryQuote}
                    onClick={() => createPosOrder('print')}
                    className="py-2.5 px-3 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-white/40 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Receipt</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* LIVE ORDERS VIEW (CUSTOMER + STAFF POS) */
        <div className="no-print max-w-5xl w-full mx-auto p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Live Cafeteria Orders
              </h2>
              <p className="text-xs text-[#B3B3BD]">
                Real-time customer WhatsApp orders & counter POS tickets • Signed in as {currentStaff.name}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex bg-[#16161A] p-1 rounded-full border border-[#2A2A32]">
                {[
                  { id: 'all', label: `All (${orders.length})` },
                  { id: 'customer', label: 'Customer' },
                  { id: 'mine', label: 'My POS' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOrderFilter(tab.id)}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold cursor-pointer ${
                      orderFilter === tab.id
                        ? 'bg-[#0B0B0D] text-[#FF8A00] border border-[#FF6B00]/50'
                        : 'text-[#B3B3BD]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setView('pos')}
                className="px-4 py-2 rounded-full text-white text-xs font-extrabold cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                + New Order
              </button>
            </div>
          </div>

          {visibleOrders.length === 0 ? (
            <div className="app-card p-8 text-center space-y-2">
              <Users className="w-8 h-8 mx-auto text-[#B3B3BD]" />
              <p className="text-sm font-extrabold text-white">No orders found</p>
              <p className="text-xs text-[#B3B3BD]">
                Customer WhatsApp orders and staff POS tickets will appear here in real time.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleOrders.map((ord) => (
                <div key={ord.firestoreId || ord.orderId} className="app-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-extrabold text-white">
                          #{ord.orderId}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#0B0B0D] border border-[#2A2A32] text-[#FF8A00]">
                          {ord.source === 'staff'
                            ? `Staff: ${ord.staffName || 'POS'}`
                            : 'Customer Order'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#B3B3BD] mt-0.5">
                        {ord.timestamp?.includes('T')
                          ? formatOrderTimestamp(ord.timestamp)
                          : ord.timestamp}
                      </p>
                    </div>
                    <select
                      value={ord.status}
                      onChange={async (e) => {
                        const res = await updateOrderStatus(
                          ord.firestoreId || ord.orderId,
                          e.target.value
                        );
                        if (res && !res.ok) {
                          showNotice(res.error);
                        } else {
                          showNotice(`Order #${ord.orderId} updated to ${e.target.value}`);
                        }
                      }}
                      className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white"
                    >
                      {ord.status === 'Sent to WhatsApp' && (
                        <option value="Sent to WhatsApp">Sent to WhatsApp</option>
                      )}
                      <option value="Pending">Pending</option>
                      <option value="Preparing">Preparing</option>
                      <option value="Ready">Ready</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>

                  <div className="text-xs text-[#B3B3BD] space-y-0.5">
                    <p>
                      <span className="font-bold text-white">Customer:</span> {ord.customerName}{' '}
                      {ord.customerPhone ? `(${ord.customerPhone})` : ''}
                    </p>
                    <p>
                      <span className="font-bold text-white">Type:</span> {ord.orderType} •{' '}
                      <span className="font-bold text-white">{ord.paymentMethod}</span>
                    </p>
                    {ord.address && ord.address !== 'Store Pickup' && (
                      <p>
                        <span className="font-bold text-white">Address:</span> {ord.address}
                        {ord.landmark ? ` (Landmark: ${ord.landmark})` : ''}
                      </p>
                    )}
                    {ord.notes && (
                      <p>
                        <span className="font-bold text-white">Notes:</span> {ord.notes}
                      </p>
                    )}
                  </div>

                  <div className="bg-[#0B0B0D] border border-[#2A2A32] p-2.5 rounded-xl space-y-1 text-xs">
                    {(ord.items || []).map((it, idx) => (
                      <div key={idx} className="flex justify-between gap-2">
                        <span className="text-white">
                          {it.quantity}x{' '}
                          <span className="text-[#FF8A00] font-bold">
                            [{formatItemNumber(it)}]
                          </span>{' '}
                          {it.nameEn}
                          {it.variantLabel ? ` (${it.variantLabel})` : ''}
                        </span>
                        <span className="font-bold text-[#FF8A00] shrink-0">
                          {roundCurrency(toSafeNumber(it.unitPrice) * toSafeNumber(it.quantity, 1))} {currency}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-extrabold text-[#FF8A00]">
                      Total: {ord.total} {currency}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(ord)}
                        className="px-3 py-1.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Receipt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const msg = buildWhatsAppOrderText({
                            ...ord,
                            storeName: storeSettings.nameEn,
                            storeNameAr: storeSettings.nameAr,
                            storePhone: storeSettings.displayPhone,
                            storeLandline: storeSettings.landline,
                            storeAddress: storeSettings.address,
                            storeInstagram: storeSettings.instagram,
                            deliveryDistanceKm: ord.distanceKm ?? null,
                            deliveryIsEstimated: Boolean(ord.isEstimated),
                            customerLat: ord.customerLat ?? null,
                            customerLng: ord.customerLng ?? null,
                            currency,
                          });
                          window.open(buildWhatsAppUrl(storeSettings.whatsappNumber, msg), '_blank', 'noopener,noreferrer');
                        }}
                        className="px-3 py-1.5 rounded-full text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        style={{
                          background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                        }}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Variant Selector for POS */}
      <VariantBottomSheet
        item={variantItem}
        currency={currency}
        brandColor={brandColor}
        onClose={() => setVariantItem(null)}
        onAdd={(item, variant, qty) => addTicketItem(item, variant, qty)}
      />

      {/* 80mm Thermal Receipt Modal */}
      <ThermalReceiptModal
        order={receiptOrder}
        storeSettings={storeSettings}
        brandColor={brandColor}
        onClose={() => setReceiptOrder(null)}
      />

      {/* Geoapify Map Picker for Phone Delivery */}
      <Suspense fallback={null}>
        <GeoapifyMapPickerModal
          isOpen={posMapOpen}
          title="Pin Phone Delivery Location"
          mode="customer"
          initialLat={posDeliveryPin?.lat}
          initialLng={posDeliveryPin?.lng}
          deliverySettings={activeDeliverySettings}
          brandColor={brandColor}
          onClose={() => setPosMapOpen(false)}
          onConfirm={async ({ lat, lng, label, quote }) => {
            setPosDeliveryPin({ lat, lng, label });
            setPosDeliveryFeeOverride('');
            setPosMapOpen(false);
            if (quote) {
              setPosDeliveryQuote(quote);
              setPosDeliveryDistance(String(quote.distanceKm));
              return;
            }
            try {
              const resolved = await fetchDeliveryDistanceQuote({
                destLat: lat,
                destLng: lng,
                deliverySettings: activeDeliverySettings,
              });
              setPosDeliveryQuote(resolved);
              setPosDeliveryDistance(String(resolved.distanceKm));
            } catch {
              showNotice('Could not calculate pinned delivery distance.');
            }
          }}
        />
      </Suspense>
    </div>
  );
}
