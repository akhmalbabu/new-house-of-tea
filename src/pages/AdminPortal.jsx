import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  LogOut,
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  X,
  Upload,
  Megaphone,
  Users,
  ClipboardList,
  Settings,
  UtensilsCrossed,
  Save,
  Flame,
  Printer,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { CATEGORIES } from '../utils/categories';
import { useStore } from '../utils/storeContext';
import { BrandLogo } from '../components/BrandLogo';
import { MenuImage } from '../components/MenuImage';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { IncomingOrderBanner } from '../components/IncomingOrderBanner';
import { AdminDeliveryTab } from '../components/AdminDeliveryTab';
import { AdminSpecialOffersTab } from '../components/AdminSpecialOffersTab';
import { useIncomingOrderAlert } from '../utils/useIncomingOrderAlert';
import { formatItemNumber, formatOrderTimestamp, sortItemsByNumber } from '../utils/whatsapp';
import { getItemPricing, isHotOfferItem, roundCurrency, toSafeNumber } from '../utils/pricing';
import { IMAGE_UPLOAD_PRESETS, optimizeImageFile } from '../utils/imageOptimizer';
import { getOfferImageUrl } from '../utils/specialOffers';

const BADGE_OPTIONS = ['', 'BESTSELLER', 'POPULAR', 'FAMILY PACK', 'SPECIAL'];

const EMPTY_ITEM = {
  itemNumber: '',
  nameEn: '',
  nameAr: '',
  category: 'buckets-family',
  description: '',
  originalPrice: '',
  price: 10,
  isOfferPinned: false,
  variants: [],
  badge: '',
  image: '/images/01.webp',
  inStock: true,
  visible: true,
};

export function AdminPortal({ onNavigate }) {
  const {
    storeSettings,
    updateStoreSettings,
    deliverySettings,
    updateDeliverySettings,
    deliverySettingsError,
    menuItems,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    toggleStock,
    toggleVisibility,
    toggleOfferPin,
    banners,
    addBanner,
    updateBanner,
    deleteBanner,
    specialOffers,
    specialOffersError,
    addSpecialOffer,
    updateSpecialOffer,
    deleteSpecialOffer,
    staffAccounts,
    createStaff,
    updateStaff,
    deleteStaff,
    orders,
    updateOrderStatus,
    isAdminLoggedIn,
    loginAdmin,
    logoutAdmin,
    isAuthReady,
    isOrdersReady,
    isLoading,
    cloudError,
  } = useStore();

  const presetImages = useMemo(() => {
    const seen = new Set();
    const list = [];
    sortItemsByNumber(menuItems).forEach((item) => {
      if (item.image && !seen.has(item.image)) {
        seen.add(item.image);
        list.push({
          label: `${formatItemNumber(item)} ${item.nameEn}`,
          path: item.image,
        });
      }
    });
    for (let n = 1; n <= 51; n += 1) {
      const padded = String(n).padStart(2, '0');
      const path = `/images/${padded}.webp`;
      if (!seen.has(path)) {
        seen.add(path);
        list.push({ label: `Studio Photo #${padded}`, path });
      }
    }
    return list;
  }, [menuItems]);

  const brandColor = storeSettings.brandColor || '#E4002B';
  const currency = storeSettings.currency || 'DHS';

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState('menu');
  const [toast, setToast] = useState('');

  const [menuSearch, setMenuSearch] = useState('');
  const [menuCatFilter, setMenuCatFilter] = useState('all');
  const [editingItem, setEditingItem] = useState(null);
  const [isNewItem, setIsNewItem] = useState(false);
  const [isOptimizingItem, setIsOptimizingItem] = useState(false);
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [itemImageInfo, setItemImageInfo] = useState('');
  const [itemImageError, setItemImageError] = useState('');

  const [editingBanner, setEditingBanner] = useState(null);
  const [isNewBanner, setIsNewBanner] = useState(false);
  const [isOptimizingBanner, setIsOptimizingBanner] = useState(false);
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [bannerImageInfo, setBannerImageInfo] = useState('');
  const [bannerImageError, setBannerImageError] = useState('');

  const [editingStaff, setEditingStaff] = useState(null);
  const [isNewStaff, setIsNewStaff] = useState(false);
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [staffFormError, setStaffFormError] = useState('');

  const [orderStaffFilter, setOrderStaffFilter] = useState('all');
  const [settingsDraft, setSettingsDraft] = useState(storeSettings);
  const [receiptOrder, setReceiptOrder] = useState(null);
  const toastTimerRef = useRef(null);
  const itemUploadSeqRef = useRef(0);
  const bannerUploadSeqRef = useRef(0);
  const itemSubmittingRef = useRef(false);
  const bannerSubmittingRef = useRef(false);
  const isMountedRef = useRef(true);

  const { soundEnabled, toggleSound, testSound, pendingCustomerOrders } =
    useIncomingOrderAlert({
      orders,
      isOrdersReady,
      isActive: isAdminLoggedIn,
      currency,
    });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'settings') {
      setSettingsDraft(storeSettings);
    }
  }, [storeSettings, activeTab]);

  const notify = (msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2400);
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    if (isSigningIn) return;
    setIsSigningIn(true);
    const res = await loginAdmin(emailInput, passwordInput);
    setIsSigningIn(false);
    if (!res.ok) {
      setLoginError(res.error);
    } else {
      setLoginError('');
      setPasswordInput('');
      setSettingsDraft(storeSettings);
    }
  };

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return sortItemsByNumber(
      menuItems.filter((item) => {
        if (menuCatFilter === 'bestseller') {
          if (item.category !== 'bestseller' && item.badge !== 'BESTSELLER') return false;
        } else if (menuCatFilter !== 'all' && item.category !== menuCatFilter) {
          return false;
        }
        if (!q) return true;
        const cleanQ = q.replace(/^#/, '');
        const itemNum = formatItemNumber(item).toLowerCase();
        return (
          itemNum.includes(q) ||
          itemNum.replace(/^#/, '').includes(cleanQ) ||
          item.nameEn.toLowerCase().includes(q) ||
          item.nameAr.toLowerCase().includes(q)
        );
      })
    );
  }, [menuItems, menuSearch, menuCatFilter]);

  const filteredOrders = useMemo(() => {
    if (orderStaffFilter === 'all') return orders;
    if (orderStaffFilter === 'customer') return orders.filter((o) => o.source === 'customer');
    return orders.filter((o) => o.staffId === orderStaffFilter);
  }, [orders, orderStaffFilter]);

  const filteredOrdersRevenue = useMemo(
    () => roundCurrency(filteredOrders.reduce((sum, o) => sum + toSafeNumber(o.total, 0), 0)),
    [filteredOrders]
  );

  // Auto-convert uploaded menu & banner images into compressed WebP before saving.
  const handleOptimizedUpload = async (
    e,
    { preset, seqRef, setOptimizing, isSavingActive, setInfo, setError, onClearPreview, onSuccess }
  ) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file || isSavingActive) return;

    const seq = ++seqRef.current;
    setOptimizing(true);
    setInfo('');
    setError('');
    // Immediately clear stale preview data before async WebP conversion begins.
    onClearPreview();

    try {
      const result = await optimizeImageFile(file, preset);
      if (!isMountedRef.current || seqRef.current !== seq) return;
      onSuccess(result.dataUrl);
      const fmtLabel = result.fallbackUsed ? 'JPEG fallback' : 'WebP';
      setInfo(`${fmtLabel} • ${(result.bytes / 1024).toFixed(1)} KB • ${result.width}×${result.height}`);
    } catch (error) {
      if (!isMountedRef.current || seqRef.current !== seq) return;
      const msg = error?.message || 'Could not convert image to WebP.';
      setError(msg);
      notify(msg);
    } finally {
      if (isMountedRef.current && seqRef.current === seq) {
        setOptimizing(false);
      }
    }
  };

  const closeItemModal = () => {
    if (itemSubmittingRef.current) return;
    itemUploadSeqRef.current += 1;
    setIsOptimizingItem(false);
    setEditingItem(null);
  };

  const closeBannerModal = () => {
    if (bannerSubmittingRef.current) return;
    bannerUploadSeqRef.current += 1;
    setIsOptimizingBanner(false);
    setEditingBanner(null);
  };

  const openNewItemModal = () => {
    const nextNum = `#${String(menuItems.length + 1).padStart(2, '0')}`;
    itemUploadSeqRef.current += 1;
    setIsOptimizingItem(false);
    setItemImageInfo('');
    setItemImageError('');
    setEditingItem({ ...EMPTY_ITEM, itemNumber: nextNum });
    setIsNewItem(true);
  };

  const openEditItemModal = (item) => {
    itemUploadSeqRef.current += 1;
    setIsOptimizingItem(false);
    setItemImageInfo('');
    setItemImageError('');
    setEditingItem({
      ...item,
      itemNumber: formatItemNumber(item),
      originalPrice: item.originalPrice || '',
      isOfferPinned: Boolean(item.isOfferPinned),
      variants: (item.variants || []).map((v) => ({
        ...v,
        originalPrice: v.originalPrice || '',
      })),
    });
    setIsNewItem(false);
  };

  const saveItemForm = async (e) => {
    e.preventDefault();
    if (!editingItem || isOptimizingItem || isSavingItem || itemSubmittingRef.current) return;

    const cleanVariants = (editingItem.variants || [])
      .filter((v) => v.label.trim() !== '')
      .map((v, idx) => {
        const deal = Number(v.price) || 0;
        const orig = Number(v.originalPrice) || 0;
        return {
          id: v.id || `var-${Date.now()}-${idx}`,
          label: v.label.trim(),
          price: deal,
          ...(orig > deal ? { originalPrice: orig } : {}),
        };
      });

    const baseDeal = Number(editingItem.price) || 0;
    const baseOrig = Number(editingItem.originalPrice) || 0;
    const normalizedItemNumber = formatItemNumber(editingItem.itemNumber);

    const prevItem = !isNewItem ? menuItems.find((i) => i.id === editingItem.id) : null;
    const rawImg = String(editingItem.image || '').trim();
    const resolvedImage =
      rawImg &&
      !rawImg.startsWith('data:') &&
      !rawImg.startsWith('blob:') &&
      rawImg !== prevItem?.image
        ? getOfferImageUrl(rawImg, Date.now())
        : rawImg;

    const payload = {
      ...editingItem,
      itemNumber: normalizedItemNumber,
      nameEn: editingItem.nameEn.trim(),
      nameAr: editingItem.nameAr.trim(),
      image: resolvedImage,
      price: baseDeal,
      originalPrice: baseOrig > baseDeal ? baseOrig : 0,
      isOfferPinned: Boolean(editingItem.isOfferPinned),
      variants: cleanVariants,
    };

    itemSubmittingRef.current = true;
    setIsSavingItem(true);
    try {
      const res = isNewItem
        ? await addMenuItem(payload)
        : await updateMenuItem(payload.id, payload);
      if (res && !res.ok) {
        if (isMountedRef.current) setItemImageError(res.error || 'Could not save menu item.');
        notify(res.error || 'Could not save menu item.');
        return;
      }
      notify(
        isNewItem
          ? `Added ${payload.itemNumber} ${payload.nameEn} to live menu`
          : `Updated ${payload.itemNumber} ${payload.nameEn}`
      );
      itemUploadSeqRef.current += 1;
      if (isMountedRef.current) setEditingItem(null);
    } finally {
      itemSubmittingRef.current = false;
      if (isMountedRef.current) setIsSavingItem(false);
    }
  };

  const saveBannerForm = async (e) => {
    e.preventDefault();
    if (!editingBanner || isOptimizingBanner || isSavingBanner || bannerSubmittingRef.current) return;
    const prevBanner = !isNewBanner ? banners.find((b) => b.id === editingBanner.id) : null;
    const rawImg = String(editingBanner.image || '').trim();
    const resolvedImage =
      rawImg &&
      !rawImg.startsWith('data:') &&
      !rawImg.startsWith('blob:') &&
      rawImg !== prevBanner?.image
        ? getOfferImageUrl(rawImg, Date.now())
        : rawImg;
    const payload = { ...editingBanner, image: resolvedImage };

    bannerSubmittingRef.current = true;
    setIsSavingBanner(true);
    try {
      const res = isNewBanner
        ? await addBanner(payload)
        : await updateBanner(payload.id, payload);
      if (res && !res.ok) {
        if (isMountedRef.current) setBannerImageError(res.error || 'Could not save banner.');
        notify(res.error || 'Could not save banner.');
        return;
      }
      notify(isNewBanner ? 'New promo banner added' : 'Promo banner updated');
      bannerUploadSeqRef.current += 1;
      if (isMountedRef.current) setEditingBanner(null);
    } finally {
      bannerSubmittingRef.current = false;
      if (isMountedRef.current) setIsSavingBanner(false);
    }
  };

  const saveStaffForm = async (e) => {
    e.preventDefault();
    if (!editingStaff || isSavingStaff) return;
    setStaffFormError('');
    setIsSavingStaff(true);
    try {
      if (isNewStaff) {
        const result = await createStaff(editingStaff);
        if (!result.ok) {
          const msg = result.error || 'Failed to create staff account.';
          setStaffFormError(msg);
          notify(msg);
          return;
        }
        notify(`Staff login created for ${result.staff.email}`);
      } else {
        const result = await updateStaff(editingStaff.id, {
          name: editingStaff.name,
          role: editingStaff.role,
        });
        if (!result.ok) {
          const msg = result.error || 'Failed to update staff account.';
          setStaffFormError(msg);
          notify(msg);
          return;
        }
        notify(`Updated staff ${editingStaff.email}`);
      }
      setEditingStaff(null);
    } catch (error) {
      const msg = error?.message || 'Unexpected error saving staff account.';
      setStaffFormError(msg);
      notify(msg);
    } finally {
      setIsSavingStaff(false);
    }
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    updateStoreSettings({
      ...settingsDraft,
      whatsappNumber: settingsDraft.whatsappNumber.replace(/\D/g, ''),
      deliveryFee: Math.max(0, Number(settingsDraft.deliveryFee ?? 5)),
    });
    notify('Store & WhatsApp settings saved live!');
  };

  // ================= AUTH INITIALIZING =================
  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] text-[#B3B3BD] flex items-center justify-center text-xs font-bold">
        Verifying admin session...
      </div>
    );
  }

  // ================= LOGIN GATE =================
  if (!isAdminLoggedIn) {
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
                className="px-2.5 py-1 rounded-full text-white text-[11px] font-extrabold"
                style={{
                  background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
                }}
              >
                ADMIN
              </span>
            </div>

            <div>
              <h1 className="text-xl font-extrabold text-white">
                Cafeteria Admin Portal
              </h1>
              <p className="text-xs text-[#B3B3BD] mt-0.5">
                Easy no-code control over your menu, prices, photos, offers, staff & WhatsApp number.
              </p>
            </div>

            <form onSubmit={handleAdminLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Admin Email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Enter admin email"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter admin password"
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
                {isSigningIn ? 'Signing In...' : 'Sign In to Admin Dashboard'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ================= ADMIN DASHBOARD =================
  return (
    <div className="min-h-screen bg-[#0B0B0D] text-white pb-12">
      {/* Top Admin Header */}
      <header className="no-print sticky top-0 z-30 bg-[#16161A] border-b border-[#2A2A32] px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-3 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#FF8A00]" />
              <span>Live Storefront</span>
            </button>
            <BrandLogo
              storeName="No-Code Admin Portal"
              nameAr={storeSettings.nameEn}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                notify('Order alert chime tested');
              }}
              className="px-2.5 py-1.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-bold text-[#FF8A00] cursor-pointer"
            >
              Test Bell
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/staff')}
              className="px-3 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-bold text-white cursor-pointer"
            >
              Staff POS
            </button>
            <button
              type="button"
              onClick={logoutAdmin}
              className="px-3 py-2 rounded-full bg-[#E4002B]/15 border border-[#E4002B]/40 text-xs font-extrabold text-[#FF8A00] flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-6xl mx-auto mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'menu', label: `Menu (${menuItems.length})`, icon: UtensilsCrossed },
            { id: 'special-offers', label: `Special Offers (${specialOffers.length})`, icon: Sparkles },
            { id: 'banners', label: `Offers & Banners (${banners.length})`, icon: Megaphone },
            { id: 'staff', label: `Staff Accounts (${staffAccounts.length})`, icon: Users },
            { id: 'orders', label: `Orders & Sales (${orders.length})`, icon: ClipboardList },
            { id: 'delivery', label: 'Delivery Fees & Zones', icon: MapPin },
            { id: 'settings', label: 'Store & WhatsApp', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'settings') setSettingsDraft(storeSettings);
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-white shadow-sm'
                    : 'bg-[#0B0B0D] border border-[#2A2A32] text-[#B3B3BD] hover:text-white'
                }`}
                style={
                  active
                    ? { background: `linear-gradient(135deg, ${brandColor}, #FF6B00)` }
                    : undefined
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {cloudError && (
        <div className="no-print max-w-6xl mx-auto px-4 pt-4">
          <div className="app-card px-4 py-3 border border-[#E4002B]/50 text-xs text-[#FFB0B0]">
            Firestore: {cloudError}
          </div>
        </div>
      )}

      {toast && (
        <div className="no-print fixed bottom-5 right-4 sm:right-5 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-full bg-[#16161A] border border-[#FF6B00]/60 text-white text-xs font-bold shadow-2xl flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}

      <main className="no-print max-w-6xl mx-auto p-4 space-y-4">
        <IncomingOrderBanner
          pendingOrders={pendingCustomerOrders}
          currency={currency}
          onAcceptOrder={async (ord) => {
            const res = await updateOrderStatus(
              ord.firestoreId || ord.orderId,
              'Preparing'
            );
            if (res && !res.ok) {
              notify(res.error);
            } else {
              notify(`Order #${ord.orderId} accepted — Preparing`);
            }
          }}
          onViewOrder={(ord) => setReceiptOrder(ord)}
        />
        {/* ================= TAB 1: MENU EDITOR ================= */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            <div className="app-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#B3B3BD] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Find item by #number, English or Arabic name..."
                    className="w-full pl-10 pr-4 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                  />
                </div>
                <select
                  value={menuCatFilter}
                  onChange={(e) => setMenuCatFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs font-bold text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={openNewItemModal}
                className="px-4 py-2.5 rounded-full text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Add New Menu Item</span>
              </button>
            </div>

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[1, 2, 3, 4, 5, 6].map((id) => (
                  <div key={id} className="app-card p-3.5 space-y-3 animate-pulse">
                    <div className="flex items-start gap-3">
                      <div className="w-16 aspect-[3/4] rounded-2xl bg-[#222229] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-24 rounded-full bg-[#222229]" />
                        <div className="h-4 w-3/4 rounded-full bg-[#222229]" />
                        <div className="h-3 w-1/2 rounded-full bg-[#222229] ml-auto" />
                        <div className="h-4 w-20 rounded-full bg-[#222229]" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredMenu.map((item, idx) => {
                const hasVariants = item.variants && item.variants.length > 0;
                const itemNum = formatItemNumber(item);
                const pricing = getItemPricing(item);
                const isOffer = isHotOfferItem(item);
                return (
                  <div
                    key={item.id}
                    className={`app-card p-3.5 flex flex-col justify-between gap-3 ${
                      !item.visible ? 'opacity-55 border-dashed border-[#4A4A55]' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <MenuImage
                        src={item.image}
                        alt={item.nameEn}
                        eager={idx < 4}
                        wrapperClassName="w-16 aspect-[3/4] rounded-2xl shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-[#FF8A00]/15 border border-[#FF8A00]/45 text-[#FF8A00] text-[10px] font-extrabold">
                            {itemNum}
                          </span>
                          {item.badge && (
                            <span
                              className="px-2 py-0.5 rounded-full text-white text-[10px] font-extrabold"
                              style={{
                                background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                          {isOffer && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-[10px] font-extrabold">
                              {pricing.hasOffer ? `Save ${pricing.savedAmount} ${currency}` : 'Pinned Offer'}
                            </span>
                          )}
                          <span className="text-[10px] font-bold text-[#B3B3BD]">
                            {CATEGORIES.find((c) => c.id === item.category)?.nameEn}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-white mt-1 truncate">
                          {item.nameEn}
                        </h3>
                        <p dir="rtl" className="font-arabic text-xs text-[#B3B3BD] truncate text-right">
                          {item.nameAr}
                        </p>
                        <div className="flex items-baseline flex-wrap gap-2 mt-1">
                          {pricing.hasOffer && (
                            <span className="text-[11px] text-[#8E8E99] line-through font-bold">
                              {pricing.originalPrice} {currency}
                            </span>
                          )}
                          <p className="text-xs font-extrabold text-[#FF8A00]">
                            {hasVariants
                              ? `${item.variants.length} sizes (${item.variants
                                  .map((v) => `${v.price}`)
                                  .join(' / ')} ${currency})`
                              : `${item.price} ${currency}`}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#2A2A32]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            toggleStock(item.id);
                            notify(
                              `${itemNum} marked ${item.inStock ? 'Out of Stock' : 'In Stock'}`
                            );
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer transition-colors ${
                            item.inStock
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-[#E4002B]/20 text-[#FF8A00] border border-[#E4002B]/40'
                          }`}
                        >
                          {item.inStock ? 'In Stock' : 'Out of Stock'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            toggleVisibility(item.id);
                            notify(
                              `${itemNum} ${item.visible ? 'hidden from' : 'shown on'} storefront`
                            );
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer border ${
                            item.visible
                              ? 'bg-[#0B0B0D] text-white border-[#2A2A32]'
                              : 'bg-[#222228] text-[#B3B3BD] border-[#2A2A32]'
                          }`}
                        >
                          {item.visible ? (
                            <>
                              <Eye className="w-3 h-3 text-[#FF8A00]" />
                              <span>Visible</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Hidden</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            toggleOfferPin(item.id);
                            notify(
                              `${itemNum} ${item.isOfferPinned ? 'unpinned from' : 'pinned to'} Top Offers`
                            );
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer border ${
                            item.isOfferPinned
                              ? 'bg-[#FF6B00]/20 text-[#FF8A00] border-[#FF6B00]/60'
                              : 'bg-[#0B0B0D] text-[#B3B3BD] border-[#2A2A32]'
                          }`}
                        >
                          <Flame className="w-3 h-3" />
                          <span>{item.isOfferPinned ? 'Top Offer' : 'Pin Offer'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditItemModal(item)}
                          className="px-3 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-extrabold text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3 text-[#FF8A00]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteMenuItem(item.id);
                            notify(`Deleted ${itemNum} ${item.nameEn}`);
                          }}
                          className="p-1.5 rounded-full bg-[#E4002B]/15 text-[#E4002B] hover:bg-[#E4002B]/25 cursor-pointer"
                          aria-label="Delete item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {/* ================= TAB 2A: SPECIAL OFFERS (1:1 COMBOS) ================= */}
        {activeTab === 'special-offers' && (
          <AdminSpecialOffersTab
            specialOffers={specialOffers}
            specialOffersError={specialOffersError}
            onCreateOffer={addSpecialOffer}
            onUpdateOffer={updateSpecialOffer}
            onDeleteOffer={deleteSpecialOffer}
            currency={currency}
            brandColor={brandColor}
            notify={notify}
          />
        )}

        {/* ================= TAB 2: PROMO BANNERS ================= */}
        {activeTab === 'banners' && (
          <div className="space-y-4">
            <div className="app-card p-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-white">
                  Hero Promo Banners & Offers
                </h2>
                <p className="text-xs text-[#B3B3BD]">
                  Appears in the swipeable carousel on the Customer Storefront & Offers tab.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  bannerUploadSeqRef.current += 1;
                  setIsOptimizingBanner(false);
                  setBannerImageInfo('');
                  setBannerImageError('');
                  setEditingBanner({
                    titleEn: '',
                    titleAr: '',
                    subtitleEn: '',
                    ctaText: 'Order Now',
                    badge: 'SPECIAL',
                    targetCategory: 'buckets-family',
                    image: '/images/01.webp',
                    bgGradient: 'from-[#E4002B] via-[#C90A24] to-[#FF6B00]',
                    active: true,
                  });
                  setIsNewBanner(true);
                }}
                className="px-4 py-2 rounded-full text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Add Banner</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {banners.map((b) => (
                <div key={b.id} className="app-card p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <MenuImage
                      src={b.image}
                      alt={b.titleEn}
                      eager={false}
                      wrapperClassName="w-20 aspect-[3/4] rounded-2xl shrink-0 bg-[#0B0B0D]"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#FF8A00]/15 border border-[#FF8A00]/40 text-[#FF8A00]">
                        {b.badge || 'PROMO'}
                      </span>
                      <h3 className="text-sm font-extrabold text-white mt-1">
                        {b.titleEn}
                      </h3>
                      <p dir="rtl" className="font-arabic text-xs text-[#B3B3BD] text-right">{b.titleAr}</p>
                      <p className="text-xs text-[#B3B3BD] mt-1 line-clamp-2">
                        {b.subtitleEn}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#2A2A32]">
                    <button
                      type="button"
                      onClick={() => {
                        updateBanner(b.id, { active: !b.active });
                        notify(`Banner ${b.active ? 'paused' : 'activated'}`);
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold cursor-pointer ${
                        b.active
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-[#0B0B0D] text-[#B3B3BD] border border-[#2A2A32]'
                      }`}
                    >
                      {b.active ? 'Active on Storefront' : 'Hidden'}
                    </button>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          bannerUploadSeqRef.current += 1;
                          setIsOptimizingBanner(false);
                          setBannerImageInfo('');
                          setBannerImageError('');
                          setEditingBanner({ ...b });
                          setIsNewBanner(false);
                        }}
                        className="px-3 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteBanner(b.id);
                          notify('Banner removed');
                        }}
                        className="p-1.5 rounded-full bg-[#E4002B]/15 text-[#E4002B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= TAB 3: STAFF MANAGEMENT ================= */}
        {activeTab === 'staff' && (
          <div className="space-y-4">
            <div className="app-card p-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-white">
                  Sales Staff Accounts (/staff)
                </h2>
                <p className="text-xs text-[#B3B3BD]">
                  Create or deactivate logins for counter cashiers and phone order staff.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStaffFormError('');
                  setEditingStaff({
                    name: '',
                    email: '',
                    password: '',
                    role: 'Counter Cashier',
                    active: true,
                  });
                  setIsNewStaff(true);
                }}
                className="px-4 py-2 rounded-full text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff Member</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {staffAccounts.map((st) => {
                const staffOrders = orders.filter((o) => o.staffId === st.id);
                const staffSales = roundCurrency(
                  staffOrders.reduce((s, o) => s + toSafeNumber(o.total, 0), 0)
                );

                return (
                  <div key={st.id} className="app-card p-4 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-sm font-extrabold text-white">{st.name}</h3>
                        <p className="text-xs font-bold text-[#FF8A00]">
                          {st.email}
                        </p>
                        <p className="text-[11px] text-[#B3B3BD]">{st.role}</p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          st.active
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-[#E4002B]/20 text-[#FF8A00] border border-[#E4002B]/40'
                        }`}
                      >
                        {st.active ? 'Active' : 'Disabled'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-between text-xs">
                      <span className="text-[#B3B3BD]">
                        Orders: <strong className="text-white">{staffOrders.length}</strong>
                      </span>
                      <span className="text-[#B3B3BD]">
                        Sales: <strong className="text-[#FF8A00]">{staffSales} {currency}</strong>
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const result = await updateStaff(st.id, { active: !st.active });
                          notify(result.ok ? `${st.email} ${st.active ? 'disabled' : 'activated'}` : result.error);
                        }}
                        className="text-xs font-bold text-[#B3B3BD] hover:text-white cursor-pointer"
                      >
                        {st.active ? 'Deactivate' : 'Activate'}
                      </button>

                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setStaffFormError('');
                            setEditingStaff({ ...st });
                            setIsNewStaff(false);
                          }}
                          className="px-3 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white text-xs font-extrabold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const result = await deleteStaff(st.id);
                            notify(result.ok ? `Removed staff ${st.email}` : result.error);
                          }}
                          className="p-1.5 rounded-full bg-[#E4002B]/15 text-[#E4002B] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 4: ORDERS & STAFF REPORTS ================= */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="app-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-white">
                  Central Sales & Order Log
                </h2>
                <p className="text-xs text-[#B3B3BD]">
                  {filteredOrders.length} orders • Total Revenue:{' '}
                  <strong className="text-[#FF8A00]">
                    {filteredOrdersRevenue} {currency}
                  </strong>
                </p>
              </div>

              <select
                value={orderStaffFilter}
                onChange={(e) => setOrderStaffFilter(e.target.value)}
                className="px-3.5 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs font-extrabold text-white"
              >
                <option value="all">All Orders (Storefront + All Staff)</option>
                <option value="customer">Customer WhatsApp Orders Only</option>
                {staffAccounts.map((st) => (
                  <option key={st.id} value={st.id}>
                    Staff: {st.name} ({st.email})
                  </option>
                ))}
              </select>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="app-card p-8 text-center text-xs text-[#B3B3BD]">
                No orders found for this filter yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredOrders.map((ord) => (
                  <div key={ord.firestoreId || ord.orderId} className="app-card p-4 space-y-2.5">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-sm font-extrabold text-white">
                          #{ord.orderId}
                        </span>
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#0B0B0D] border border-[#2A2A32] text-[#FF8A00]">
                          {ord.source === 'staff'
                            ? `Staff: ${ord.staffName}`
                            : 'Customer WhatsApp'}
                        </span>
                        <p className="text-[11px] text-[#B3B3BD] mt-0.5">
                          {ord.timestamp?.includes('T')
                            ? formatOrderTimestamp(ord.timestamp)
                            : ord.timestamp}
                        </p>
                      </div>

                      <select
                        value={ord.status}
                        onChange={async (e) => {
                          const res = await updateOrderStatus(ord.firestoreId || ord.orderId, e.target.value);
                          if (res && !res.ok) notify(res.error);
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
                        <strong className="text-white">Customer:</strong> {ord.customerName}{' '}
                        {ord.customerPhone ? `(${ord.customerPhone})` : ''} • {ord.orderType}
                      </p>
                      {ord.address && (
                        <p>
                          <strong className="text-white">Address:</strong> {ord.address}
                          {ord.landmark ? ` (Landmark: ${ord.landmark})` : ''}
                        </p>
                      )}
                      {ord.notes && (
                        <p>
                          <strong className="text-white">Notes:</strong> {ord.notes}
                        </p>
                      )}
                    </div>

                    <div className="bg-[#0B0B0D] border border-[#2A2A32] p-2.5 rounded-xl space-y-1 text-xs">
                      {ord.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span className="text-white">
                            {it.quantity}x{' '}
                            <span className="text-[#FF8A00] font-bold">
                              [{formatItemNumber(it)}]
                            </span>{' '}
                            {it.nameEn}
                            {it.variantLabel ? ` (${it.variantLabel})` : ''}
                          </span>
                          <span className="font-bold text-[#FF8A00]">
                            {it.unitPrice * it.quantity} {currency}
                          </span>
                        </div>
                      ))}
                      {(ord.deliveryFee !== undefined || ord.subtotal !== undefined) && (
                        <div className="pt-1.5 mt-1.5 border-t border-[#2A2A32] flex justify-between text-[11px] text-[#B3B3BD]">
                          <span>Subtotal: {ord.subtotal ?? ord.total} {currency}</span>
                          <span>Delivery Fee: {ord.deliveryFee ?? 0} {currency}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-[#B3B3BD]">{ord.paymentMethod}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-[#FF8A00]">
                          {ord.total} {currency}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(ord)}
                          className="px-2.5 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Receipt</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 5: ROAD-DISTANCE DELIVERY SETTINGS ================= */}
        {activeTab === 'delivery' && (
          <AdminDeliveryTab
            deliverySettings={deliverySettings}
            deliverySettingsError={deliverySettingsError}
            onSaveDeliverySettings={updateDeliverySettings}
            brandColor={brandColor}
            notify={notify}
          />
        )}

        {/* ================= TAB 6: STORE & WHATSAPP SETTINGS ================= */}
        {activeTab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="app-card p-5 space-y-5 max-w-3xl">
            <div>
              <h2 className="text-base font-extrabold text-white">
                Store & WhatsApp Ordering Settings
              </h2>
              <p className="text-xs text-[#B3B3BD]">
                Updates take effect immediately across the Customer Storefront and WhatsApp checkout.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Order Receiving WhatsApp Number (with country code)
                </label>
                <input
                  type="text"
                  required
                  value={settingsDraft.whatsappNumber}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, whatsappNumber: e.target.value }))
                  }
                  placeholder="971563193914"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm font-bold text-[#FF8A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Display Mobile Number
                </label>
                <input
                  type="text"
                  value={settingsDraft.displayPhone}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, displayPhone: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Landline Number
                </label>
                <input
                  type="text"
                  value={settingsDraft.landline}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, landline: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Currency Label
                </label>
                <input
                  type="text"
                  value={settingsDraft.currency}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, currency: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Delivery Fee ({settingsDraft.currency || currency})
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={settingsDraft.deliveryFee ?? 5}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, deliveryFee: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm font-bold text-[#FF8A00]"
                />
                <p className="text-[11px] text-[#B3B3BD] mt-1">
                  Fallback flat fee when distance pricing is off or unpinned (0 {settingsDraft.currency || currency} for Pickup).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Cafeteria Name (English)
                </label>
                <input
                  type="text"
                  value={settingsDraft.nameEn}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, nameEn: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Cafeteria Name (Arabic)
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={settingsDraft.nameAr}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      nameAr: e.target.value,
                      shortNameAr: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white font-arabic text-right"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Cafeteria Address (English)
                </label>
                <input
                  type="text"
                  value={settingsDraft.address}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, address: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Cafeteria Address (Arabic)
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={settingsDraft.addressAr || ''}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, addressAr: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white font-arabic text-right"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Instagram Handle (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. @newhouseoftea"
                  value={settingsDraft.instagram || ''}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, instagram: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B3B3BD] mb-1">
                  Brand Accent Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsDraft.brandColor}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, brandColor: e.target.value }))
                    }
                    className="w-11 h-10 rounded-xl cursor-pointer border-0 bg-transparent"
                  />
                  <input
                    type="text"
                    value={settingsDraft.brandColor}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, brandColor: e.target.value }))
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white font-mono"
                  />
                </div>
              </div>

            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-[#2A2A32]">
              <button
                type="submit"
                className="px-6 py-3 rounded-full text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                <Save className="w-4 h-4" />
                <span>Save Settings Live</span>
              </button>
            </div>
          </form>
        )}
      </main>

      {/* ================= MENU ITEM EDIT / ADD MODAL ================= */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeItemModal}
        >
          <form
            onSubmit={saveItemForm}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#16161A] border border-[#2A2A32] text-white w-full max-w-[560px] rounded-t-[24px] sm:rounded-[24px] max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-slide-up"
          >
            <div className="px-5 py-4 border-b border-[#2A2A32] flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                {isNewItem
                  ? 'Add New Menu Item'
                  : `Edit ${formatItemNumber(editingItem)} ${editingItem.nameEn}`}
              </h3>
              <button
                type="button"
                disabled={isSavingItem}
                onClick={closeItemModal}
                className="w-8 h-8 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">
                    Item Number (e.g., #01)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="#01"
                    value={editingItem.itemNumber ?? ''}
                    onChange={(e) =>
                      setEditingItem((p) => ({ ...p, itemNumber: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-[#FF8A00] font-extrabold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-[#B3B3BD] mb-1">Category</label>
                  <select
                    value={editingItem.category}
                    onChange={(e) =>
                      setEditingItem((p) => ({ ...p, category: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] font-bold text-white"
                  >
                    {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">English Name</label>
                  <input
                    type="text"
                    required
                    value={editingItem.nameEn}
                    onChange={(e) =>
                      setEditingItem((p) => ({ ...p, nameEn: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">Arabic Name</label>
                  <input
                    type="text"
                    dir="rtl"
                    required
                    value={editingItem.nameAr}
                    onChange={(e) =>
                      setEditingItem((p) => ({ ...p, nameAr: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white font-arabic text-right"
                  />
                </div>
              </div>

              {/* Offer Pricing & Pin Controls */}
              <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-white">Pricing & Offer Setup</span>
                  {Number(editingItem.originalPrice) > Number(editingItem.price) && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-[11px] font-extrabold">
                      Saved: {Number(editingItem.originalPrice) - Number(editingItem.price)} {currency}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-bold text-[#B3B3BD] mb-1">
                      Original Price (Optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="e.g. 30"
                      value={editingItem.originalPrice ?? ''}
                      onChange={(e) =>
                        setEditingItem((p) => ({ ...p, originalPrice: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] text-[#B3B3BD]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#B3B3BD] mb-1">
                      Offer / Deal Price ({currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={editingItem.price}
                      onChange={(e) =>
                        setEditingItem((p) => ({ ...p, price: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] font-bold text-[#FF8A00]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#B3B3BD] mb-1">Highlight Badge</label>
                    <select
                      value={editingItem.badge || ''}
                      onChange={(e) =>
                        setEditingItem((p) => ({ ...p, badge: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] font-bold text-white"
                    >
                      {BADGE_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b || 'None'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
                  <div>
                    <span className="font-extrabold text-white block">Pin to Top Offers</span>
                    <span className="text-[11px] text-[#B3B3BD]">
                      Show this item in the Hot Offers & Deals section at the top of the storefront
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(editingItem.isOfferPinned)}
                    onChange={(e) =>
                      setEditingItem((p) => ({ ...p, isOfferPinned: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#FF6B00] cursor-pointer"
                  />
                </label>
              </div>

              <div>
                <label className="block font-bold text-[#B3B3BD] mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={editingItem.description}
                  onChange={(e) =>
                    setEditingItem((p) => ({ ...p, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white resize-none"
                />
              </div>

              {/* Variants / Sizes Editor */}
              <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-white">Sizes / Variants (Optional)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem((p) => ({
                        ...p,
                        variants: [
                          ...(p.variants || []),
                          { id: `var-${Date.now()}`, label: '', price: p.price || 10 },
                        ],
                      }))
                    }
                    className="px-2.5 py-1 rounded-full bg-[#16161A] text-[11px] font-extrabold border border-[#2A2A32] text-[#FF8A00] cursor-pointer"
                  >
                    + Add Size/Option
                  </button>
                </div>
                {(editingItem.variants || []).length === 0 ? (
                  <p className="text-[11px] text-[#B3B3BD]">
                    No variants — uses single base price ({editingItem.price} {currency}).
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {editingItem.variants.map((v, idx) => (
                      <div key={v.id || idx} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2">
                        <input
                          type="text"
                          placeholder="e.g. Regular / 9 Pcs / Large"
                          value={v.label}
                          onChange={(e) =>
                            setEditingItem((p) => ({
                              ...p,
                              variants: p.variants.map((vr, i) =>
                                i === idx ? { ...vr, label: e.target.value } : vr
                              ),
                            }))
                          }
                          className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-white"
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Orig."
                          title="Original Price (Optional)"
                          value={v.originalPrice ?? ''}
                          onChange={(e) =>
                            setEditingItem((p) => ({
                              ...p,
                              variants: p.variants.map((vr, i) =>
                                i === idx ? { ...vr, originalPrice: e.target.value } : vr
                              ),
                            }))
                          }
                          className="w-16 px-2 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-[#B3B3BD]"
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Deal"
                          title="Deal Price"
                          value={v.price}
                          onChange={(e) =>
                            setEditingItem((p) => ({
                              ...p,
                              variants: p.variants.map((vr, i) =>
                                i === idx ? { ...vr, price: e.target.value } : vr
                              ),
                            }))
                          }
                          className="w-16 px-2 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] font-bold text-[#FF8A00]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingItem((p) => ({
                              ...p,
                              variants: p.variants.filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-1.5 text-[#E4002B] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Photo Picker / Upload / URL */}
              <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2">
                <span className="block font-extrabold text-white">Item Photo</span>
                <div className="flex items-center gap-3">
                  <MenuImage
                    src={editingItem.image}
                    alt="Preview"
                    eager
                    wrapperClassName="w-14 aspect-[3/4] rounded-xl bg-[#16161A] border border-[#2A2A32] shrink-0"
                  />
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="text"
                      placeholder="Paste image URL or choose preset..."
                      value={editingItem.image}
                      onChange={(e) =>
                        setEditingItem((p) => ({ ...p, image: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-white"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <label
                        className={`px-2.5 py-1 rounded-full bg-[#16161A] border border-[#2A2A32] text-white font-bold inline-flex items-center gap-1 ${
                          isOptimizingItem || isSavingItem
                            ? 'opacity-50 cursor-not-allowed'
                            : 'cursor-pointer'
                        }`}
                      >
                        <Upload className="w-3 h-3 text-[#FF8A00]" />
                        <span>
                          {isOptimizingItem ? 'Optimizing WebP...' : 'Upload Photo (WebP)'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isOptimizingItem || isSavingItem}
                          className="hidden"
                          onChange={(e) =>
                            handleOptimizedUpload(e, {
                              preset: IMAGE_UPLOAD_PRESETS.menuItem,
                              seqRef: itemUploadSeqRef,
                              setOptimizing: setIsOptimizingItem,
                              isSavingActive: isSavingItem,
                              setInfo: setItemImageInfo,
                              setError: setItemImageError,
                              onClearPreview: () =>
                                setEditingItem((p) => (p ? { ...p, image: '' } : p)),
                              onSuccess: (url) =>
                                setEditingItem((p) => (p ? { ...p, image: url } : p)),
                            })
                          }
                        />
                      </label>
                      <select
                        value=""
                        disabled={isOptimizingItem || isSavingItem}
                        onChange={(e) => {
                          if (e.target.value) {
                            itemUploadSeqRef.current += 1;
                            setIsOptimizingItem(false);
                            setItemImageInfo('');
                            setItemImageError('');
                            setEditingItem((p) => ({ ...p, image: e.target.value }));
                          }
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#16161A] border border-[#2A2A32] text-white font-bold disabled:opacity-50"
                      >
                        <option value="">Pick studio photo...</option>
                        {presetImages.map((img) => (
                          <option key={img.path} value={img.path}>
                            {img.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {itemImageInfo && (
                      <p className="text-[10px] font-bold text-emerald-400">
                        Converted: {itemImageInfo}
                      </p>
                    )}
                    {itemImageError && (
                      <p className="text-[10px] font-bold text-[#FF8A00]">{itemImageError}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)] border-t border-[#2A2A32] flex justify-end gap-2">
              <button
                type="button"
                disabled={isSavingItem}
                onClick={closeItemModal}
                className="px-5 py-2.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isOptimizingItem || isSavingItem}
                className="px-6 py-2.5 rounded-full text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                {isOptimizingItem
                  ? 'Optimizing WebP...'
                  : isSavingItem
                    ? 'Saving...'
                    : isNewItem
                      ? 'Add Item Live'
                      : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= BANNER EDIT MODAL ================= */}
      {editingBanner && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={closeBannerModal}
        >
          <form
            onSubmit={saveBannerForm}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#16161A] border border-[#2A2A32] text-white rounded-[24px] max-w-[460px] w-full p-5 space-y-3.5 text-xs shadow-2xl"
          >
            <h3 className="text-base font-extrabold text-white">
              {isNewBanner ? 'New Promo Banner' : 'Edit Promo Banner'}
            </h3>
            <input
              type="text"
              required
              placeholder="Title (English)"
              value={editingBanner.titleEn}
              onChange={(e) => setEditingBanner((b) => ({ ...b, titleEn: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
            />
            <input
              type="text"
              dir="rtl"
              placeholder="Title (Arabic)"
              value={editingBanner.titleAr}
              onChange={(e) => setEditingBanner((b) => ({ ...b, titleAr: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white font-arabic text-right"
            />
            <input
              type="text"
              placeholder="Offer Subtitle"
              value={editingBanner.subtitleEn}
              onChange={(e) =>
                setEditingBanner((b) => ({ ...b, subtitleEn: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Badge (e.g. BESTSELLER)"
                value={editingBanner.badge}
                onChange={(e) => setEditingBanner((b) => ({ ...b, badge: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
              />
              <select
                value={editingBanner.targetCategory}
                onChange={(e) =>
                  setEditingBanner((b) => ({ ...b, targetCategory: e.target.value }))
                }
                className="px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white font-bold"
              >
                {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2">
              <span className="block font-extrabold text-white">Banner Photo</span>
              <div className="flex items-center gap-3">
                <MenuImage
                  src={editingBanner.image}
                  alt="Banner preview"
                  eager
                  wrapperClassName="w-14 aspect-[3/4] rounded-xl bg-[#16161A] border border-[#2A2A32] shrink-0"
                />
                <div className="flex-1 space-y-1.5 min-w-0">
                  <input
                    type="text"
                    placeholder="Paste image URL or upload/choose below..."
                    value={editingBanner.image}
                    onChange={(e) => setEditingBanner((b) => ({ ...b, image: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#16161A] border border-[#2A2A32] text-white"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <label
                      className={`px-2.5 py-1 rounded-full bg-[#16161A] border border-[#2A2A32] text-white font-bold inline-flex items-center gap-1 ${
                        isOptimizingBanner || isSavingBanner
                          ? 'opacity-50 cursor-not-allowed'
                          : 'cursor-pointer'
                      }`}
                    >
                      <Upload className="w-3 h-3 text-[#FF8A00]" />
                      <span>
                        {isOptimizingBanner ? 'Optimizing WebP...' : 'Upload Photo (WebP)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isOptimizingBanner || isSavingBanner}
                        className="hidden"
                        onChange={(e) =>
                          handleOptimizedUpload(e, {
                            preset: IMAGE_UPLOAD_PRESETS.banner,
                            seqRef: bannerUploadSeqRef,
                            setOptimizing: setIsOptimizingBanner,
                            isSavingActive: isSavingBanner,
                            setInfo: setBannerImageInfo,
                            setError: setBannerImageError,
                            onClearPreview: () =>
                              setEditingBanner((b) => (b ? { ...b, image: '' } : b)),
                            onSuccess: (url) =>
                              setEditingBanner((b) => (b ? { ...b, image: url } : b)),
                          })
                        }
                      />
                    </label>
                    <select
                      value=""
                      disabled={isOptimizingBanner || isSavingBanner}
                      onChange={(e) => {
                        if (e.target.value) {
                          bannerUploadSeqRef.current += 1;
                          setIsOptimizingBanner(false);
                          setBannerImageInfo('');
                          setBannerImageError('');
                          setEditingBanner((b) => ({ ...b, image: e.target.value }));
                        }
                      }}
                      className="px-2.5 py-1 rounded-full bg-[#16161A] border border-[#2A2A32] text-white font-bold disabled:opacity-50"
                    >
                      <option value="">Pick studio photo...</option>
                      {presetImages.map((img) => (
                        <option key={img.path} value={img.path}>
                          {img.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {bannerImageInfo && (
                    <p className="text-[10px] font-bold text-emerald-400">
                      Converted: {bannerImageInfo}
                    </p>
                  )}
                  {bannerImageError && (
                    <p className="text-[10px] font-bold text-[#FF8A00]">{bannerImageError}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSavingBanner}
                onClick={closeBannerModal}
                className="px-4 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isOptimizingBanner || isSavingBanner}
                className="px-5 py-2 rounded-full text-white font-extrabold cursor-pointer disabled:opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                {isOptimizingBanner
                  ? 'Optimizing WebP...'
                  : isSavingBanner
                    ? 'Saving...'
                    : 'Save Banner'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= STAFF EDIT MODAL ================= */}
      {editingStaff && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setEditingStaff(null)}
        >
          <form
            onSubmit={saveStaffForm}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#16161A] border border-[#2A2A32] text-white rounded-[24px] max-w-[420px] w-full p-5 space-y-3.5 text-xs shadow-2xl"
          >
            <h3 className="text-base font-extrabold text-white">
              {isNewStaff ? 'Create Staff Login' : `Edit ${editingStaff.email}`}
            </h3>
            <input
              type="text"
              required
              placeholder="Staff Full Name"
              value={editingStaff.name}
              onChange={(e) => setEditingStaff((s) => ({ ...s, name: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
            />
            <input
              type="text"
              required
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="Staff username or email (e.g. ali or ali@hft.com)"
              value={editingStaff.email}
              readOnly={!isNewStaff}
              onChange={(e) => setEditingStaff((s) => ({ ...s, email: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
            />
            {isNewStaff && (
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Temporary password (at least 6 characters)"
                value={editingStaff.password}
                onChange={(e) => setEditingStaff((s) => ({ ...s, password: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
              />
            )}
            <input
              type="text"
              placeholder="Role (e.g. Counter Cashier)"
              value={editingStaff.role}
              onChange={(e) => setEditingStaff((s) => ({ ...s, role: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
            />
            {staffFormError && (
              <p className="text-[11px] font-bold text-[#FF8A00] bg-[#E4002B]/20 border border-[#E4002B]/40 px-3 py-2 rounded-xl">
                {staffFormError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSavingStaff}
                onClick={() => setEditingStaff(null)}
                className="px-4 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingStaff}
                className="px-5 py-2 rounded-full text-white font-extrabold cursor-pointer disabled:opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                {isSavingStaff ? 'Saving...' : 'Save Staff'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* 80mm Thermal Receipt Modal */}
      <ThermalReceiptModal
        order={receiptOrder}
        storeSettings={storeSettings}
        brandColor={brandColor}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
