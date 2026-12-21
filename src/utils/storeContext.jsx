import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { formatItemNumber, sortItemsByNumber } from './whatsapp';
import { roundCurrency, toSafeNumber } from './pricing';
import {
  DEFAULT_DELIVERY_SETTINGS,
  isValidCoordinate,
  normalizeDeliverySettings,
} from '../../shared/deliveryFee.js';
import { DELIVERY_QUOTE_CACHE_KEY } from './deliveryDistance';
import {
  MAX_OFFER_IMAGE_LENGTH,
  normalizeOfferNumber,
  sortSpecialOffers,
} from './specialOffers';
import {
  ADMIN_EMAIL,
  auth,
  db,
  firebaseConfig,
  firebaseConfigError,
  isFirebaseConfigured,
} from '../firebase';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

const STORAGE_NAMESPACE = 'nhot_prod_v1';
const CART_STORAGE_KEY = `${STORAGE_NAMESPACE}_cart`;
const CUSTOMER_DETAILS_KEY = 'nhot_customer_details';
const CUSTOMER_ORDER_HISTORY_KEY = 'nhot_customer_order_history';
const SOUND_PREF_KEY = 'nhot_pos_sound_enabled';
const PRESERVED_STORAGE_KEYS = new Set([
  CART_STORAGE_KEY,
  CUSTOMER_DETAILS_KEY,
  CUSTOMER_ORDER_HISTORY_KEY,
  SOUND_PREF_KEY,
  DELIVERY_QUOTE_CACHE_KEY,
]);
const LEGACY_STORAGE_KEYS = new Set([
  'menuItems',
  'menu',
  'categories',
  'hotOffers',
  'banners',
  'orders',
  'staffAccounts',
  'staff',
  'storeSettings',
  'settings',
]);

const EMPTY_STORE_SETTINGS = {
  nameEn: '',
  nameAr: '',
  shortNameAr: '',
  tagline: '',
  whatsappNumber: '',
  displayPhone: '',
  landline: '',
  instagram: '',
  address: '',
  addressAr: '',
  currency: 'DHS',
  deliveryFee: 0,
  brandColor: '#E4002B',
};

function readCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCart(cart) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Keep the app usable when browser storage is unavailable or full.
  }
}

function clearLegacyStorage() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (
        key &&
        !PRESERVED_STORAGE_KEYS.has(key) &&
        (key.startsWith('nhot_') || LEGACY_STORAGE_KEYS.has(key))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage access errors.
  }
}

clearLegacyStorage();

function withoutLegacyPassword(settings) {
  const safe = { ...EMPTY_STORE_SETTINGS, ...(settings || {}) };
  delete safe.adminPassword;
  return safe;
}

function describeFirebaseError(error) {
  if (!isFirebaseConfigured) {
    return firebaseConfigError;
  }
  if (error?.code === 'permission-denied') {
    return 'Firestore access denied. Verify your account permissions and publish firestore.rules in Firebase Console.';
  }
  if (error?.code === 'unavailable' || error?.code === 'failed-precondition') {
    return 'Unable to reach Firebase Firestore. Check your internet connection and Firebase project configuration.';
  }
  if (error?.code === 'auth/operation-not-allowed') {
    return 'Enable Email/Password sign-in in Firebase Authentication.';
  }
  if (
    error?.code === 'auth/invalid-credential' ||
    error?.code === 'auth/wrong-password' ||
    error?.code === 'auth/user-not-found'
  ) {
    return 'Email or password is incorrect. Use an account created in Firebase Authentication.';
  }
  if (error?.code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (error?.code === 'auth/network-request-failed') {
    return 'Network error while contacting Firebase Authentication. Check your internet connection and try again.';
  }
  if (error?.code === 'auth/too-many-requests') {
    return 'Too many failed sign-in attempts. Please wait a moment and try again.';
  }
  if (error?.code === 'auth/email-already-in-use') {
    return 'A Firebase Authentication account already uses this email address.';
  }
  if (error?.code === 'auth/weak-password') {
    return 'Use a stronger password with at least 6 characters.';
  }
  return error?.message || 'Firebase connection failed. Check your internet connection and Firestore Rules.';
}

export function cloudSafeOrder(order) {
  const safeItems = (order.items || []).map((entry) => {
    const dealPrice = Number(roundCurrency(toSafeNumber(entry.unitPrice ?? entry.price, 0)));
    const rawOriginal = Number(roundCurrency(toSafeNumber(entry.originalPrice, dealPrice)));
    const originalPrice = rawOriginal > dealPrice ? rawOriginal : dealPrice;
    const qty = Math.max(1, Math.round(toSafeNumber(entry.quantity ?? entry.qty, 1)));
    const variantStr = String(entry.variantLabel ?? entry.variant ?? '');
    return {
      cartKey: String(entry.cartKey || `${entry.itemId || 'item'}::${entry.variantId || 'default'}`),
      itemId: String(entry.itemId || ''),
      itemNumber: String(entry.itemNumber || ''),
      nameEn: String(entry.nameEn || ''),
      nameAr: String(entry.nameAr || ''),
      variantId: String(entry.variantId || 'default'),
      variant: variantStr,
      variantLabel: variantStr,
      unitPrice: dealPrice,
      price: dealPrice,
      originalPrice,
      qty,
      quantity: qty,
    };
  });

  const source = order.source === 'staff' ? 'staff' : 'customer';
  const safe = {
    orderId: String(order.orderId || ''),
    source,
    createdAt: String(order.createdAt || new Date().toISOString()),
    timestamp: String(order.timestamp || new Date().toISOString()),
    customerName:
      String(order.customerName || '').trim() ||
      (source === 'staff' ? 'Walk-in Customer' : 'Customer'),
    customerPhone: String(order.customerPhone || '').trim(),
    orderType: String(order.orderType || (source === 'staff' ? 'Counter / POS' : 'Delivery')),
    notes: String(order.notes || '').trim(),
    paymentMethod: String(order.paymentMethod || 'Cash on Delivery'),
    items: safeItems,
    subtotal: Number(roundCurrency(toSafeNumber(order.subtotal, 0))),
    deliveryFee: Number(roundCurrency(toSafeNumber(order.deliveryFee, 0))),
    total: Number(roundCurrency(toSafeNumber(order.total, 0))),
    status: String(order.status || 'Pending'),
  };

  if (source === 'customer') {
    safe.address = String(order.address || '');
    safe.landmark = String(order.landmark || '');
  } else {
    safe.staffId = String(order.staffId || '');
    safe.staffUsername = String(order.staffUsername || '');
    safe.staffName = String(order.staffName || '');
  }

  // Preserve structured delivery metadata for both customer & staff delivery orders.
  if (isValidCoordinate(order.customerLat, order.customerLng)) {
    const cleanLat = Math.round(Number(order.customerLat) * 1e6) / 1e6;
    const cleanLng = Math.round(Number(order.customerLng) * 1e6) / 1e6;
    safe.customerLat = cleanLat;
    safe.customerLng = cleanLng;
    safe.mapsUrl =
      String(order.mapsUrl || '').trim() ||
      `https://maps.google.com/?q=${cleanLat.toFixed(6)},${cleanLng.toFixed(6)}`;
  } else if (typeof order.mapsUrl === 'string' && order.mapsUrl.trim()) {
    safe.mapsUrl = order.mapsUrl.trim();
  }

  if (
    order.distanceKm !== null &&
    order.distanceKm !== undefined &&
    order.distanceKm !== '' &&
    Number.isFinite(Number(order.distanceKm))
  ) {
    safe.distanceKm = Number(roundCurrency(Number(order.distanceKm)));
  }

  if (
    order.durationMinutes !== null &&
    order.durationMinutes !== undefined &&
    order.durationMinutes !== '' &&
    Number.isFinite(Number(order.durationMinutes))
  ) {
    safe.durationMinutes = Math.max(1, Math.round(Number(order.durationMinutes)));
  }

  if (order.isEstimated !== undefined || safe.distanceKm !== undefined) {
    safe.isEstimated = Boolean(order.isEstimated);
  }

  if (
    order.deliveryFeeAed !== null &&
    order.deliveryFeeAed !== undefined &&
    order.deliveryFeeAed !== '' &&
    Number.isFinite(Number(order.deliveryFeeAed))
  ) {
    safe.deliveryFeeAed = Number(roundCurrency(Number(order.deliveryFeeAed)));
  } else {
    safe.deliveryFeeAed = safe.deliveryFee;
  }

  if (typeof order.deliverySource === 'string' && order.deliverySource.trim()) {
    safe.deliverySource = order.deliverySource.trim();
  }

  if (typeof order.areaPreset === 'string' && order.areaPreset.trim()) {
    safe.areaPreset = order.areaPreset.trim();
  }

  return safe;
}

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [storeSettings, setStoreSettings] = useState(() => withoutLegacyPassword());
  const [deliverySettings, setDeliverySettings] = useState(() =>
    normalizeDeliverySettings(DEFAULT_DELIVERY_SETTINGS)
  );
  const [deliverySettingsError, setDeliverySettingsError] = useState('');
  const [menuItems, setMenuItems] = useState([]);
  const [banners, setBanners] = useState([]);
  const [specialOffers, setSpecialOffers] = useState([]);
  const [specialOffersError, setSpecialOffersError] = useState('');
  const [staffAccounts, setStaffAccounts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState(readCart);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [currentStaff, setCurrentStaff] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(!isFirebaseConfigured);
  const [isOrdersReady, setIsOrdersReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [cloudError, setCloudError] = useState(() => (isFirebaseConfigured ? '' : firebaseConfigError));
  const latestOfferWritesRef = useRef(new Map());

  useEffect(() => {
    clearLegacyStorage();
  }, []);

  const reportCloudError = useCallback((error) => {
    setCloudError(describeFirebaseError(error));
  }, []);

  const runCloudAction = useCallback(async (action) => {
    if (!db) {
      const msg = firebaseConfigError || 'Firebase Firestore is not configured.';
      setCloudError(msg);
      return { ok: false, error: msg };
    }
    try {
      await action();
      setCloudError('');
      return { ok: true };
    } catch (error) {
      const message = describeFirebaseError(error);
      setCloudError(message);
      return { ok: false, error: message };
    }
  }, []);

  useEffect(() => {
    const color = storeSettings?.brandColor || '#E4002B';
    document.documentElement.style.setProperty('--brand-color', color);
  }, [storeSettings?.brandColor]);

  // Only the customer cart persists locally on the device; catalog, settings, orders, and staff sync via Firestore.
  useEffect(() => writeCart(cart), [cart]);

  // Firestore real-time listeners (single source of truth for menu, banners, and store settings).
  useEffect(() => {
    if (!db) {
      setCloudError(firebaseConfigError);
      setIsLoading(false);
      return undefined;
    }

    let settingsSettled = false;
    let menuSettled = false;
    let bannersSettled = false;

    const markInitialResponse = () => {
      if (settingsSettled && menuSettled && bannersSettled) {
        setIsLoading(false);
      }
    };

    const settingsUnsub = onSnapshot(
      doc(db, 'settings', 'main'),
      (snapshot) => {
        if (snapshot.exists()) {
          setStoreSettings(withoutLegacyPassword(snapshot.data().value));
        }
        settingsSettled = true;
        markInitialResponse();
        setCloudError('');
      },
      (error) => {
        settingsSettled = true;
        markInitialResponse();
        reportCloudError(error);
      }
    );

    const deliveryUnsub = onSnapshot(
      doc(db, 'settings', 'delivery'),
      (snapshot) => {
        if (snapshot.exists()) {
          setDeliverySettings(normalizeDeliverySettings(snapshot.data()));
        } else {
          setDeliverySettings(normalizeDeliverySettings(DEFAULT_DELIVERY_SETTINGS));
        }
        setDeliverySettingsError('');
      },
      (error) => {
        setDeliverySettings(normalizeDeliverySettings(DEFAULT_DELIVERY_SETTINGS));
        setDeliverySettingsError(describeFirebaseError(error));
      }
    );

    const menuUnsub = onSnapshot(
      collection(db, 'menuItems'),
      (snapshot) => {
        setMenuItems(sortItemsByNumber(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))));
        menuSettled = true;
        markInitialResponse();
        setCloudError('');
      },
      (error) => {
        menuSettled = true;
        markInitialResponse();
        reportCloudError(error);
      }
    );

    const bannersUnsub = onSnapshot(
      collection(db, 'banners'),
      (snapshot) => {
        setBanners(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
        bannersSettled = true;
        markInitialResponse();
        setCloudError('');
      },
      (error) => {
        bannersSettled = true;
        markInitialResponse();
        reportCloudError(error);
      }
    );

    const specialOffersUnsub = onSnapshot(
      collection(db, 'specialOffers'),
      (snapshot) => {
        const nextMap = new Map();
        snapshot.docs.forEach((item) => {
          const docData = { id: item.id, ...item.data() };
          const pendingWrite = latestOfferWritesRef.current.get(item.id);
          if (pendingWrite) {
            const docUpdatedMs = Date.parse(docData.updatedAt || docData.createdAt || '') || 0;
            if (snapshot.metadata?.fromCache || docUpdatedMs < pendingWrite.updatedAtMs) {
              nextMap.set(item.id, pendingWrite.data);
              return;
            }
            latestOfferWritesRef.current.delete(item.id);
          }
          nextMap.set(item.id, docData);
        });

        // Retain newly created offers if a cached snapshot hasn't included them yet.
        latestOfferWritesRef.current.forEach((pendingWrite, id) => {
          if (!nextMap.has(id) && !pendingWrite.deleted) {
            nextMap.set(id, pendingWrite.data);
          } else if (pendingWrite.deleted && snapshot.metadata?.fromCache) {
            nextMap.delete(id);
          } else if (pendingWrite.deleted && !nextMap.has(id)) {
            latestOfferWritesRef.current.delete(id);
          }
        });

        setSpecialOffers(sortSpecialOffers([...nextMap.values()]));
        setSpecialOffersError('');
      },
      (error) => {
        setSpecialOffers([]);
        setSpecialOffersError(describeFirebaseError(error));
      }
    );

    return () => {
      settingsUnsub();
      deliveryUnsub();
      menuUnsub();
      bannersUnsub();
      specialOffersUnsub();
    };
  }, [reportCloudError]);

  // Keep the signed-in staff session reactive if their account is deactivated or deleted.
  useEffect(() => {
    if (!currentStaff || !db || !auth) return undefined;
    return onSnapshot(
      doc(db, 'staffProfiles', currentStaff.id),
      async (snapshot) => {
        if (!snapshot.exists() || snapshot.data().active !== true) {
          await signOut(auth);
          return;
        }
        setCurrentStaff({ id: snapshot.id, ...snapshot.data() });
      },
      async (error) => {
        reportCloudError(error);
        await signOut(auth);
      }
    );
  }, [currentStaff?.id, reportCloudError]);

  // Firebase Authentication determines Admin and Staff portal access.
  useEffect(() => {
    if (!auth || !db) {
      setIsAuthReady(true);
      return undefined;
    }
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (!user) {
        setIsAdminLoggedIn(false);
        setCurrentStaff(null);
        setIsAuthReady(true);
        return;
      }
      if (user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        setIsAdminLoggedIn(true);
        setCurrentStaff(null);
        setIsAuthReady(true);
        return;
      }

      setIsAdminLoggedIn(false);
      try {
        const [profileSnapshot, roleSnapshot] = await Promise.all([
          getDoc(doc(db, 'staffProfiles', user.uid)),
          getDoc(doc(db, 'staffRoles', user.uid)),
        ]);
        if (!active) return;
        const hasActiveProfile =
          profileSnapshot.exists() && profileSnapshot.data().active === true;
        const hasActiveRole =
          roleSnapshot.exists() &&
          roleSnapshot.data().role === 'staff' &&
          roleSnapshot.data().active === true;
        if (!hasActiveProfile || !hasActiveRole) {
          await signOut(auth);
          setIsAuthReady(true);
          return;
        }
        setCurrentStaff({ id: user.uid, ...profileSnapshot.data() });
        setIsAuthReady(true);
      } catch (error) {
        reportCloudError(error);
        await signOut(auth);
        setIsAuthReady(true);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [reportCloudError]);

  // Admin real-time listener for staff profiles.
  useEffect(() => {
    if (!isAdminLoggedIn || !db) {
      setStaffAccounts([]);
      return undefined;
    }
    return onSnapshot(
      collection(db, 'staffProfiles'),
      (snapshot) => setStaffAccounts(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      reportCloudError
    );
  }, [isAdminLoggedIn, reportCloudError]);

  // Real-time listener for ALL live orders (both Customer & Staff orders) for Admin and active Staff.
  useEffect(() => {
    if ((!isAdminLoggedIn && !currentStaff?.id) || !db) {
      setOrders([]);
      setIsOrdersReady(false);
      return undefined;
    }
    setIsOrdersReady(false);
    return onSnapshot(
      collection(db, 'orders'),
      (snapshot) => {
        const nextOrders = snapshot.docs
          .map((item) => ({ firestoreId: item.id, ...item.data() }))
          .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setOrders(nextOrders);
        setIsOrdersReady(true);
      },
      (error) => {
        setIsOrdersReady(true);
        reportCloudError(error);
      }
    );
  }, [isAdminLoggedIn, currentStaff?.id, reportCloudError]);

  // Cart operations stay local to the customer's device with safe arithmetic.
  const addToCart = useCallback((item, variant = null, quantity = 1) => {
    const variantId = variant ? variant.id : 'default';
    const variantLabel = variant ? variant.label : '';
    const unitPrice = roundCurrency(variant ? toSafeNumber(variant.price, 0) : toSafeNumber(item.price, 0));
    const rawOriginal = roundCurrency(
      variant ? toSafeNumber(variant.originalPrice, unitPrice) : toSafeNumber(item.originalPrice, unitPrice)
    );
    const originalPrice = rawOriginal > unitPrice ? rawOriginal : unitPrice;
    const qtyToAdd = Math.max(1, Math.round(toSafeNumber(quantity, 1)));
    const cartKey = `${item.id}::${variantId}`;
    setCart((previous) => {
      const existing = previous.find((entry) => entry.cartKey === cartKey);
      if (existing) {
        return previous.map((entry) =>
          entry.cartKey === cartKey ? { ...entry, quantity: entry.quantity + qtyToAdd } : entry
        );
      }
      return [
        ...previous,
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
  }, []);

  const updateCartQty = useCallback((cartKey, delta) => {
    setCart((previous) =>
      previous
        .map((entry) =>
          entry.cartKey === cartKey ? { ...entry, quantity: entry.quantity + delta } : entry
        )
        .filter((entry) => entry.quantity > 0)
    );
  }, []);

  const removeFromCart = useCallback(
    (cartKey) => setCart((previous) => previous.filter((entry) => entry.cartKey !== cartKey)),
    []
  );

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + Math.max(0, toSafeNumber(item.quantity, 0)), 0),
    [cart]
  );

  const cartTotal = useMemo(
    () =>
      roundCurrency(
        cart.reduce(
          (sum, item) =>
            sum + toSafeNumber(item.unitPrice, 0) * Math.max(0, toSafeNumber(item.quantity, 0)),
          0
        )
      ),
    [cart]
  );

  const addMenuItem = useCallback(
    async (newItem) => {
      const item = {
        ...newItem,
        itemNumber: formatItemNumber(newItem.itemNumber ?? newItem.number),
        id: newItem.id || `item-${Date.now()}`,
        inStock: newItem.inStock ?? true,
        visible: newItem.visible ?? true,
      };
      setMenuItems((previous) => sortItemsByNumber([...previous, item]));
      if (isAdminLoggedIn && db) {
        const { id, ...data } = item;
        return runCloudAction(() => setDoc(doc(db, 'menuItems', String(id)), data));
      }
      return { ok: true };
    },
    [isAdminLoggedIn, runCloudAction]
  );

  const updateMenuItem = useCallback(
    async (id, updates) => {
      const next = sortItemsByNumber(
        menuItems.map((item) => {
          if (item.id !== id) return item;
          const itemNumber =
            updates.itemNumber !== undefined || updates.number !== undefined
              ? formatItemNumber(updates.itemNumber ?? updates.number)
              : formatItemNumber(item);
          return { ...item, ...updates, itemNumber };
        })
      );
      setMenuItems(next);
      const item = next.find((entry) => entry.id === id);
      if (item && isAdminLoggedIn && db) {
        const { id: itemId, ...data } = item;
        return runCloudAction(() => setDoc(doc(db, 'menuItems', String(itemId)), data));
      }
      return { ok: true };
    },
    [menuItems, isAdminLoggedIn, runCloudAction]
  );

  const deleteMenuItem = useCallback(
    (id) => {
      setMenuItems((previous) => previous.filter((item) => item.id !== id));
      if (isAdminLoggedIn && db) {
        runCloudAction(() => deleteDoc(doc(db, 'menuItems', String(id))));
      }
    },
    [isAdminLoggedIn, runCloudAction]
  );

  const toggleStock = useCallback(
    (id) => {
      const item = menuItems.find((entry) => entry.id === id);
      if (item) updateMenuItem(id, { inStock: !item.inStock });
    },
    [menuItems, updateMenuItem]
  );

  const toggleVisibility = useCallback(
    (id) => {
      const item = menuItems.find((entry) => entry.id === id);
      if (item) updateMenuItem(id, { visible: !item.visible });
    },
    [menuItems, updateMenuItem]
  );

  const toggleOfferPin = useCallback(
    (id) => {
      const item = menuItems.find((entry) => entry.id === id);
      if (item) updateMenuItem(id, { isOfferPinned: !item.isOfferPinned });
    },
    [menuItems, updateMenuItem]
  );

  const addBanner = useCallback(
    async (banner) => {
      const item = { ...banner, id: `banner-${Date.now()}`, active: true };
      setBanners((previous) => [...previous, item]);
      if (isAdminLoggedIn && db) {
        const { id, ...data } = item;
        return runCloudAction(() => setDoc(doc(db, 'banners', id), data));
      }
      return { ok: true };
    },
    [isAdminLoggedIn, runCloudAction]
  );

  const updateBanner = useCallback(
    async (id, updates) => {
      const next = banners.map((banner) => (banner.id === id ? { ...banner, ...updates } : banner));
      setBanners(next);
      const item = next.find((banner) => banner.id === id);
      if (item && isAdminLoggedIn && db) {
        const { id: bannerId, ...data } = item;
        return runCloudAction(() => setDoc(doc(db, 'banners', bannerId), data));
      }
      return { ok: true };
    },
    [banners, isAdminLoggedIn, runCloudAction]
  );

  const deleteBanner = useCallback(
    (id) => {
      setBanners((previous) => previous.filter((banner) => banner.id !== id));
      if (isAdminLoggedIn && db) {
        runCloudAction(() => deleteDoc(doc(db, 'banners', id)));
      }
    },
    [isAdminLoggedIn, runCloudAction]
  );

  const buildSpecialOfferData = useCallback((raw, updatedAtOverride) => {
    const dealPrice = roundCurrency(toSafeNumber(raw.price, 0));
    const rawOrig = roundCurrency(toSafeNumber(raw.originalPrice, 0));
    const nowIso = new Date().toISOString();
    const updatedAt = String(updatedAtOverride || raw.updatedAt || nowIso);
    return {
      offerNumber: normalizeOfferNumber(raw.offerNumber),
      titleEn: String(raw.titleEn || '').trim(),
      titleAr: String(raw.titleAr || '').trim(),
      description: String(raw.description || '').trim(),
      price: dealPrice,
      ...(rawOrig > dealPrice ? { originalPrice: rawOrig } : {}),
      image: String(raw.image || '').trim(),
      badge: String(raw.badge || '').trim(),
      startDate: String(raw.startDate || '').trim(),
      endDate: String(raw.endDate || '').trim(),
      active: Boolean(raw.active),
      inStock: Boolean(raw.inStock),
      createdAt: String(raw.createdAt || nowIso),
      updatedAt,
    };
  }, []);

  const addSpecialOffer = useCallback(
    async (offer) => {
      if (!isAdminLoggedIn || !db) {
        return { ok: false, error: 'Sign in as admin before creating special offers.' };
      }
      const offerId = String(offer.id || `offer-${Date.now()}`);
      const updatedAt = new Date().toISOString();
      const data = buildSpecialOfferData(offer, updatedAt);
      if (data.image.length > MAX_OFFER_IMAGE_LENGTH) {
        const msg =
          'Poster image is too large for Firestore (max ~480 KB). Upload a smaller image or paste a URL.';
        setSpecialOffersError(msg);
        return { ok: false, error: msg };
      }
      try {
        await setDoc(doc(db, 'specialOffers', offerId), data);
        const savedOffer = { id: offerId, ...data };
        latestOfferWritesRef.current.set(offerId, {
          data: savedOffer,
          updatedAtMs: Date.parse(updatedAt) || Date.now(),
        });
        setSpecialOffers((prev) =>
          sortSpecialOffers([
            ...prev.filter((entry) => entry.id !== offerId),
            savedOffer,
          ])
        );
        setSpecialOffersError('');
        return { ok: true, offer: savedOffer };
      } catch (error) {
        const message = describeFirebaseError(error);
        setSpecialOffersError(message);
        return { ok: false, error: message };
      }
    },
    [isAdminLoggedIn, buildSpecialOfferData]
  );

  const updateSpecialOffer = useCallback(
    async (id, updates) => {
      if (!isAdminLoggedIn || !db) {
        return { ok: false, error: 'Sign in as admin before updating special offers.' };
      }
      const offerId = String(id);
      const pending = latestOfferWritesRef.current.get(offerId);
      const existing =
        pending && !pending.deleted
          ? pending.data
          : specialOffers.find((entry) => entry.id === offerId);
      if (!existing) {
        return { ok: false, error: 'Special offer not found.' };
      }
      const updatedAt = new Date().toISOString();
      const data = buildSpecialOfferData({ ...existing, ...updates }, updatedAt);
      if (data.image.length > MAX_OFFER_IMAGE_LENGTH) {
        const msg =
          'Poster image is too large for Firestore (max ~480 KB). Upload a smaller image or paste a URL.';
        setSpecialOffersError(msg);
        return { ok: false, error: msg };
      }
      try {
        await setDoc(doc(db, 'specialOffers', offerId), data);
        const savedOffer = { id: offerId, ...data };
        latestOfferWritesRef.current.set(offerId, {
          data: savedOffer,
          updatedAtMs: Date.parse(updatedAt) || Date.now(),
        });
        setSpecialOffers((prev) =>
          sortSpecialOffers(
            prev.map((entry) => (entry.id === offerId ? savedOffer : entry))
          )
        );
        setSpecialOffersError('');
        return { ok: true, offer: savedOffer };
      } catch (error) {
        const message = describeFirebaseError(error);
        setSpecialOffersError(message);
        return { ok: false, error: message };
      }
    },
    [specialOffers, isAdminLoggedIn, buildSpecialOfferData]
  );

  const deleteSpecialOffer = useCallback(
    async (id) => {
      if (!isAdminLoggedIn || !db) {
        return { ok: false, error: 'Sign in as admin before deleting special offers.' };
      }
      const offerId = String(id);
      try {
        await deleteDoc(doc(db, 'specialOffers', offerId));
        latestOfferWritesRef.current.set(offerId, {
          deleted: true,
          updatedAtMs: Date.now(),
        });
        setSpecialOffers((prev) => prev.filter((entry) => entry.id !== offerId));
        setSpecialOffersError('');
        return { ok: true };
      } catch (error) {
        const message = describeFirebaseError(error);
        setSpecialOffersError(message);
        return { ok: false, error: message };
      }
    },
    [isAdminLoggedIn]
  );

  const updateStoreSettings = useCallback(
    (updates) => {
      const next = withoutLegacyPassword({ ...storeSettings, ...updates });
      setStoreSettings(next);
      if (isAdminLoggedIn && db) {
        runCloudAction(() => setDoc(doc(db, 'settings', 'main'), { value: next }));
      }
    },
    [storeSettings, isAdminLoggedIn, runCloudAction]
  );

  const updateDeliverySettings = useCallback(
    async (updates) => {
      const next = normalizeDeliverySettings({ ...deliverySettings, ...updates });
      setDeliverySettings(next);
      if (!isAdminLoggedIn || !db) {
        return { ok: false, error: 'Sign in as admin before updating delivery settings.' };
      }
      try {
        await setDoc(doc(db, 'settings', 'delivery'), next);
        setDeliverySettingsError('');
        return { ok: true, settings: next };
      } catch (error) {
        const message = describeFirebaseError(error);
        setDeliverySettingsError(message);
        return { ok: false, error: message };
      }
    },
    [deliverySettings, isAdminLoggedIn]
  );

  const createStaff = useCallback(
    async (staff) => {
      if (!isAdminLoggedIn || !db) {
        return { ok: false, error: 'Sign in as admin before creating staff accounts.' };
      }
      const rawIdentifier = (staff.email || staff.username || '').trim().toLowerCase();
      if (!rawIdentifier) {
        return { ok: false, error: 'Enter a staff username or email address.' };
      }
      const staffEmail = rawIdentifier.includes('@') ? rawIdentifier : `${rawIdentifier}@hft.com`;
      const cleanUsername = staffEmail.split('@')[0];
      const staffName = (staff.name || '').trim();
      const staffRoleLabel = (staff.role || '').trim() || 'staff';

      if (!staffName) {
        return { ok: false, error: 'Enter the staff member full name.' };
      }
      if (staffEmail === ADMIN_EMAIL.toLowerCase()) {
        return { ok: false, error: 'The admin email cannot be assigned as a staff account.' };
      }

      let secondaryApp = null;
      let secondaryAuth = null;
      let createdUser = null;

      try {
        secondaryApp = initializeApp(firebaseConfig, `StaffCreator_${Date.now()}`);
        secondaryAuth = getAuth(secondaryApp);
        const cred = await createUserWithEmailAndPassword(
          secondaryAuth,
          staffEmail,
          staff.password
        );
        createdUser = cred.user;
        const newUid = cred.user.uid;

        await signOut(secondaryAuth);
        await deleteApp(secondaryApp);
        secondaryApp = null;
        secondaryAuth = null;

        const profile = {
          email: staffEmail,
          username: cleanUsername,
          name: staffName,
          role: staffRoleLabel,
          active: true,
        };

        await setDoc(doc(db, 'staffProfiles', newUid), profile);
        await setDoc(doc(db, 'staffRoles', newUid), { role: 'staff', active: true });

        return { ok: true, staff: { id: newUid, ...profile } };
      } catch (error) {
        if (createdUser && secondaryAuth) {
          try {
            await deleteUser(createdUser);
          } catch {
            // Firebase may already have created an incomplete account.
          }
        }
        return { ok: false, error: error?.message || describeFirebaseError(error) };
      } finally {
        if (secondaryAuth) {
          try {
            await signOut(secondaryAuth);
          } catch {
            // Ignore cleanup errors.
          }
        }
        if (secondaryApp) {
          try {
            await deleteApp(secondaryApp);
          } catch {
            // Ignore cleanup errors.
          }
        }
      }
    },
    [isAdminLoggedIn]
  );

  const updateStaff = useCallback(
    async (id, updates) => {
      const profileUpdates = { ...updates };
      delete profileUpdates.id;
      delete profileUpdates.password;
      const result = await runCloudAction(async () => {
        await updateDoc(doc(db, 'staffProfiles', id), profileUpdates);
        if (Object.prototype.hasOwnProperty.call(profileUpdates, 'active')) {
          await updateDoc(doc(db, 'staffRoles', id), { active: profileUpdates.active });
        }
      });
      if (!result.ok) return result;
      setStaffAccounts((previous) =>
        previous.map((staff) => (staff.id === id ? { ...staff, ...profileUpdates } : staff))
      );
      setCurrentStaff((previous) =>
        previous?.id === id ? { ...previous, ...profileUpdates } : previous
      );
      return { ok: true };
    },
    [runCloudAction]
  );

  const deleteStaff = useCallback(
    async (id) => {
      const result = await runCloudAction(async () => {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'staffProfiles', id));
        batch.delete(doc(db, 'staffRoles', id));
        await batch.commit();
      });
      if (result.ok) {
        setStaffAccounts((previous) => previous.filter((staff) => staff.id !== id));
      }
      return result;
    },
    [runCloudAction]
  );

  const addOrder = useCallback(async (order) => {
    if (!db) {
      setCloudError(firebaseConfigError);
      return { ok: false, error: firebaseConfigError };
    }
    try {
      const safeOrder = cloudSafeOrder(order);
      if (safeOrder.source === 'customer' && safeOrder.orderId) {
        const orderRef = doc(db, 'orders', safeOrder.orderId);
        try {
          await setDoc(orderRef, safeOrder);
        } catch {
          // Automatic 1-retry fallback if the first mobile network write fails.
          await new Promise((resolve) => setTimeout(resolve, 600));
          await setDoc(orderRef, safeOrder);
        }
        setCloudError('');
        return { ok: true, order: { ...safeOrder, firestoreId: safeOrder.orderId } };
      }

      const docRef = await addDoc(collection(db, 'orders'), safeOrder);
      setCloudError('');
      return { ok: true, order: { ...safeOrder, firestoreId: docRef.id } };
    } catch (error) {
      const message = error?.message || describeFirebaseError(error);
      setCloudError(message);
      return { ok: false, error: message };
    }
  }, []);

  const updateOrderStatus = useCallback(
    async (orderId, status) => {
      if (!db || (!isAdminLoggedIn && !currentStaff)) {
        return { ok: false, error: 'Sign in as admin or staff to update order statuses.' };
      }
      const order = orders.find((item) => item.firestoreId === orderId || item.orderId === orderId);
      setOrders((previous) =>
        previous.map((item) => (item === order ? { ...item, status } : item))
      );
      if (order?.firestoreId) {
        return runCloudAction(() => updateDoc(doc(db, 'orders', order.firestoreId), { status }));
      }
      return { ok: false, error: 'Order record was not found in Firestore.' };
    },
    [orders, isAdminLoggedIn, currentStaff, runCloudAction]
  );

  const loginAdmin = useCallback(async (email, password) => {
    if (!auth) {
      return { ok: false, error: firebaseConfigError };
    }
    if (email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return { ok: false, error: 'Unauthorized admin email address. Please enter the configured admin email.' };
    }
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: describeFirebaseError(error) };
    }
  }, []);

  const logoutAdmin = useCallback(async () => {
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (error) {
      reportCloudError(error);
    }
  }, [reportCloudError]);

  const loginStaff = useCallback(async (identifier, password) => {
    if (!auth || !db) {
      return { ok: false, error: firebaseConfigError };
    }
    const raw = (identifier || '').trim().toLowerCase();
    if (!raw) {
      return { ok: false, error: 'Enter your staff username or email address.' };
    }
    const loginEmail = raw.includes('@') ? raw : `${raw}@hft.com`;
    try {
      const credential = await signInWithEmailAndPassword(auth, loginEmail, password);
      const [profileSnapshot, roleSnapshot] = await Promise.all([
        getDoc(doc(db, 'staffProfiles', credential.user.uid)),
        getDoc(doc(db, 'staffRoles', credential.user.uid)),
      ]);
      const validProfile =
        profileSnapshot.exists() && profileSnapshot.data().active === true;
      const validRole =
        roleSnapshot.exists() &&
        roleSnapshot.data().role === 'staff' &&
        roleSnapshot.data().active === true;
      if (!validProfile || !validRole) {
        await signOut(auth);
        return {
          ok: false,
          error: 'This staff account is inactive or missing staff permissions. Contact the admin.',
        };
      }
      const staffData = { id: credential.user.uid, ...profileSnapshot.data() };
      setCurrentStaff(staffData);
      return { ok: true, staff: staffData };
    } catch (error) {
      return { ok: false, error: describeFirebaseError(error) };
    }
  }, []);

  const logoutStaff = useCallback(async () => {
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (error) {
      reportCloudError(error);
    }
  }, [reportCloudError]);

  const value = {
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
    isAuthReady,
    isOrdersReady,
    isLoading,
    cloudError,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used inside StoreProvider');
  return context;
}
