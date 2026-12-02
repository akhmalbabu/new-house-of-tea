import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  INITIAL_STORE_SETTINGS,
  INITIAL_MENU_ITEMS,
  INITIAL_BANNERS,
  INITIAL_STAFF,
} from '../data/seedData';

import { formatItemNumber, sortItemsByNumber } from './whatsapp';

const STORAGE_NAMESPACE = 'nhot_prod_v1';

const STORAGE_KEYS = {
  SETTINGS: `${STORAGE_NAMESPACE}_settings`,
  MENU: `${STORAGE_NAMESPACE}_menu`,
  BANNERS: `${STORAGE_NAMESPACE}_banners`,
  STAFF: `${STORAGE_NAMESPACE}_staff`,
  ORDERS: `${STORAGE_NAMESPACE}_orders`,
  CART: `${STORAGE_NAMESPACE}_cart`,
  ADMIN_AUTH: `${STORAGE_NAMESPACE}_admin_auth`,
  STAFF_AUTH: `${STORAGE_NAMESPACE}_staff_auth`,
};

function clearLegacyStorageKeys() {
  try {
    const activeSet = new Set(Object.values(STORAGE_KEYS));
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('nhot_') && !activeSet.has(key)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage access errors
  }
}

clearLegacyStorageKeys();

function loadInitialMenu() {
  const stored = readJson(STORAGE_KEYS.MENU, null);
  if (Array.isArray(stored) && stored.length > 0 && stored[0]?.itemNumber) {
    return sortItemsByNumber(stored);
  }
  return sortItemsByNumber(INITIAL_MENU_ITEMS);
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const StoreContext = createContext(null);

function loadInitialSettings() {
  const stored = readJson(STORAGE_KEYS.SETTINGS, null);
  if (!stored) return INITIAL_STORE_SETTINGS;
  return {
    ...INITIAL_STORE_SETTINGS,
    ...stored,
    deliveryFee: stored.deliveryFee ?? INITIAL_STORE_SETTINGS.deliveryFee,
  };
}

export function StoreProvider({ children }) {
  const [storeSettings, setStoreSettings] = useState(loadInitialSettings);
  const [menuItems, setMenuItems] = useState(loadInitialMenu);
  const [banners, setBanners] = useState(() =>
    readJson(STORAGE_KEYS.BANNERS, INITIAL_BANNERS)
  );
  const [staffAccounts, setStaffAccounts] = useState(() =>
    readJson(STORAGE_KEYS.STAFF, INITIAL_STAFF)
  );
  const [orders, setOrders] = useState(() => readJson(STORAGE_KEYS.ORDERS, []));
  const [cart, setCart] = useState(() => readJson(STORAGE_KEYS.CART, []));
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() =>
    readJson(STORAGE_KEYS.ADMIN_AUTH, false)
  );
  const [currentStaff, setCurrentStaff] = useState(() =>
    readJson(STORAGE_KEYS.STAFF_AUTH, null)
  );

  // Sync brandColor CSS var immediately
  useEffect(() => {
    const color = storeSettings?.brandColor || '#E4002B';
    document.documentElement.style.setProperty('--brand-color', color);
  }, [storeSettings?.brandColor]);

  // Persist changes to localStorage
  useEffect(() => writeJson(STORAGE_KEYS.SETTINGS, storeSettings), [storeSettings]);
  useEffect(() => writeJson(STORAGE_KEYS.MENU, menuItems), [menuItems]);
  useEffect(() => writeJson(STORAGE_KEYS.BANNERS, banners), [banners]);
  useEffect(() => writeJson(STORAGE_KEYS.STAFF, staffAccounts), [staffAccounts]);
  useEffect(() => writeJson(STORAGE_KEYS.ORDERS, orders), [orders]);
  useEffect(() => writeJson(STORAGE_KEYS.CART, cart), [cart]);
  useEffect(() => writeJson(STORAGE_KEYS.ADMIN_AUTH, isAdminLoggedIn), [isAdminLoggedIn]);
  useEffect(() => writeJson(STORAGE_KEYS.STAFF_AUTH, currentStaff), [currentStaff]);

  // Real-time cross-tab synchronization
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEYS.SETTINGS && e.newValue) {
        setStoreSettings(JSON.parse(e.newValue));
      } else if (e.key === STORAGE_KEYS.MENU && e.newValue) {
        setMenuItems(JSON.parse(e.newValue));
      } else if (e.key === STORAGE_KEYS.BANNERS && e.newValue) {
        setBanners(JSON.parse(e.newValue));
      } else if (e.key === STORAGE_KEYS.STAFF && e.newValue) {
        setStaffAccounts(JSON.parse(e.newValue));
      } else if (e.key === STORAGE_KEYS.ORDERS && e.newValue) {
        setOrders(JSON.parse(e.newValue));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Cart operations (optimistic & zero-lag)
  const addToCart = useCallback((item, variant = null, quantity = 1) => {
    const variantId = variant ? variant.id : 'default';
    const variantLabel = variant ? variant.label : '';
    const unitPrice = variant ? Number(variant.price) : Number(item.price);
    const cartKey = `${item.id}::${variantId}`;

    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        return prev.map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + quantity } : c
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
          quantity,
        },
      ];
    });
  }, []);

  const updateCartQty = useCallback((cartKey, delta) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const removeFromCart = useCallback((cartKey) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  // Admin Menu CRUD (always keep sorted by itemNumber)
  const addMenuItem = useCallback((newItem) => {
    const normalizedNum = formatItemNumber(newItem.itemNumber ?? newItem.number);
    setMenuItems((prev) =>
      sortItemsByNumber([
        ...prev,
        {
          ...newItem,
          itemNumber: normalizedNum,
          id: newItem.id || `item-${Date.now()}`,
          inStock: newItem.inStock ?? true,
          visible: newItem.visible ?? true,
        },
      ])
    );
  }, []);

  const updateMenuItem = useCallback((id, updates) => {
    setMenuItems((prev) =>
      sortItemsByNumber(
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextNum =
            updates.itemNumber !== undefined || updates.number !== undefined
              ? formatItemNumber(updates.itemNumber ?? updates.number)
              : formatItemNumber(item);
          return { ...item, ...updates, itemNumber: nextNum };
        })
      )
    );
  }, []);

  const deleteMenuItem = useCallback((id) => {
    setMenuItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toggleStock = useCallback((id) => {
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, inStock: !item.inStock } : item
      )
    );
  }, []);

  const toggleVisibility = useCallback((id) => {
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, visible: !item.visible } : item
      )
    );
  }, []);

  const toggleOfferPin = useCallback((id) => {
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isOfferPinned: !item.isOfferPinned } : item
      )
    );
  }, []);

  const resetMenuToDefault = useCallback(() => {
    setMenuItems(INITIAL_MENU_ITEMS);
    setBanners(INITIAL_BANNERS);
  }, []);

  // Banner CRUD
  const addBanner = useCallback((banner) => {
    setBanners((prev) => [
      ...prev,
      { ...banner, id: `banner-${Date.now()}`, active: true },
    ]);
  }, []);

  const updateBanner = useCallback((id, updates) => {
    setBanners((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates } : b))
    );
  }, []);

  const deleteBanner = useCallback((id) => {
    setBanners((prev) => prev.filter((b) => b.id !== id));
  }, []);

  // Settings
  const updateStoreSettings = useCallback((updates) => {
    setStoreSettings((prev) => ({ ...prev, ...updates }));
  }, []);

  // Staff CRUD
  const addStaff = useCallback((staff) => {
    setStaffAccounts((prev) => [
      ...prev,
      {
        ...staff,
        id: `staff-${Date.now()}`,
        active: staff.active ?? true,
      },
    ]);
  }, []);

  const updateStaff = useCallback((id, updates) => {
    setStaffAccounts((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s))
    );
    setCurrentStaff((prev) =>
      prev && prev.id === id ? { ...prev, ...updates } : prev
    );
  }, []);

  const deleteStaff = useCallback((id) => {
    setStaffAccounts((prev) => prev.filter((s) => s.id !== id));
  }, []);

  // Orders
  const addOrder = useCallback((order) => {
    setOrders((prev) => [order, ...prev]);
  }, []);

  const updateOrderStatus = useCallback((orderId, status) => {
    setOrders((prev) =>
      prev.map((o) => (o.orderId === orderId ? { ...o, status } : o))
    );
  }, []);

  // Auth actions
  const loginAdmin = useCallback(
    (password) => {
      if (password === (storeSettings.adminPassword || 'admin123')) {
        setIsAdminLoggedIn(true);
        return { ok: true };
      }
      return { ok: false, error: 'Incorrect admin password' };
    },
    [storeSettings.adminPassword]
  );

  const logoutAdmin = useCallback(() => {
    setIsAdminLoggedIn(false);
  }, []);

  const loginStaff = useCallback(
    (username, password) => {
      const cleanUser = username.trim().toLowerCase();
      const found = staffAccounts.find(
        (s) => s.username.toLowerCase() === cleanUser && s.password === password
      );
      if (!found) {
        return { ok: false, error: 'Invalid staff username or password' };
      }
      if (!found.active) {
        return { ok: false, error: 'This staff account is deactivated. Contact Admin.' };
      }
      setCurrentStaff(found);
      return { ok: true, staff: found };
    },
    [staffAccounts]
  );

  const logoutStaff = useCallback(() => {
    setCurrentStaff(null);
  }, []);

  const value = {
    storeSettings,
    updateStoreSettings,
    menuItems,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    toggleStock,
    toggleVisibility,
    toggleOfferPin,
    resetMenuToDefault,
    banners,
    addBanner,
    updateBanner,
    deleteBanner,
    staffAccounts,
    addStaff,
    updateStaff,
    deleteStaff,
    orders,
    addOrder,
    updateOrderStatus,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartCount,
    cartTotal,
    isAdminLoggedIn,
    loginAdmin,
    logoutAdmin,
    currentStaff,
    loginStaff,
    logoutStaff,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
