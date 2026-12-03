import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  INITIAL_STORE_SETTINGS,
  INITIAL_MENU_ITEMS,
  INITIAL_BANNERS,
} from '../data/seedData';
import { formatItemNumber, sortItemsByNumber } from './whatsapp';
import { roundCurrency, toSafeNumber } from './pricing';
import {
  ADMIN_EMAIL,
  auth,
  db,
  firebaseConfigError,
  getStaffCreatorAuth,
  isFirebaseConfigured,
} from '../firebase';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

const STORAGE_NAMESPACE = 'nhot_prod_v1';
const CART_STORAGE_KEY = `${STORAGE_NAMESPACE}_cart`;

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

function clearNonCartStorage() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('nhot_') && key !== CART_STORAGE_KEY) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage access errors.
  }
}

clearNonCartStorage();

function withoutLegacyPassword(settings) {
  const safe = { ...INITIAL_STORE_SETTINGS, ...(settings || {}) };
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

async function replaceCollection(collectionName, items) {
  const current = await getDocs(collection(db, collectionName));
  const batch = writeBatch(db);
  current.docs.forEach((snapshot) => batch.delete(snapshot.ref));
  items.forEach((item) => {
    const { id, ...data } = item;
    batch.set(doc(db, collectionName, String(id)), data);
  });
  await batch.commit();
}

function cloudSafeOrder(order) {
  const { firestoreId, ...orderData } = order;
  return {
    ...orderData,
    subtotal: roundCurrency(orderData.subtotal),
    deliveryFee: roundCurrency(orderData.deliveryFee),
    total: roundCurrency(orderData.total),
    items: (orderData.items || []).map(({ image, ...item }) => ({
      ...item,
      unitPrice: roundCurrency(item.unitPrice),
      quantity: Math.max(1, Math.round(toSafeNumber(item.quantity, 1))),
    })),
  };
}

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [storeSettings, setStoreSettings] = useState(() => withoutLegacyPassword(INITIAL_STORE_SETTINGS));
  const [menuItems, setMenuItems] = useState(() => sortItemsByNumber(INITIAL_MENU_ITEMS));
  const [banners, setBanners] = useState(() => INITIAL_BANNERS);
  const [staffAccounts, setStaffAccounts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState(readCart);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [currentStaff, setCurrentStaff] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(!isFirebaseConfigured);
  const [isCloudInitialized, setIsCloudInitialized] = useState(false);
  const [cloudError, setCloudError] = useState(() => (isFirebaseConfigured ? '' : firebaseConfigError));
  const [isSeedingCloudData, setIsSeedingCloudData] = useState(false);
  const initializedRef = useRef(false);
  const seedAttemptedRef = useRef(false);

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

  // Firestore real-time listeners for public menu, banners, and store settings.
  useEffect(() => {
    if (!db) {
      setCloudError(firebaseConfigError);
      return undefined;
    }

    const settingsUnsub = onSnapshot(
      doc(db, 'settings', 'main'),
      (snapshot) => {
        if (snapshot.exists()) {
          setStoreSettings(withoutLegacyPassword(snapshot.data().value));
        }
        setCloudError('');
      },
      reportCloudError
    );

    const menuUnsub = onSnapshot(
      collection(db, 'menuItems'),
      (snapshot) => {
        if (snapshot.size > 0 || initializedRef.current) {
          setMenuItems(sortItemsByNumber(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))));
        }
        setCloudError('');
      },
      reportCloudError
    );

    const bannersUnsub = onSnapshot(
      collection(db, 'banners'),
      (snapshot) => {
        if (snapshot.size > 0 || initializedRef.current) {
          setBanners(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
        }
        setCloudError('');
      },
      reportCloudError
    );

    const metaUnsub = onSnapshot(
      doc(db, 'metadata', 'app'),
      async (snapshot) => {
        const initialized = snapshot.exists() && snapshot.data().initialized === true;
        initializedRef.current = initialized;
        setIsCloudInitialized(initialized);
        if (!initialized) return;

        try {
          const [settingsSnapshot, menuSnapshot, bannersSnapshot] = await Promise.all([
            getDoc(doc(db, 'settings', 'main')),
            getDocs(collection(db, 'menuItems')),
            getDocs(collection(db, 'banners')),
          ]);
          if (settingsSnapshot.exists()) {
            setStoreSettings(withoutLegacyPassword(settingsSnapshot.data().value));
          }
          setMenuItems(sortItemsByNumber(menuSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }))));
          setBanners(bannersSnapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
          setCloudError('');
        } catch (error) {
          reportCloudError(error);
        }
      },
      reportCloudError
    );

    return () => {
      settingsUnsub();
      menuUnsub();
      bannersUnsub();
      metaUnsub();
    };
  }, [reportCloudError]);

  // Seed Firestore from seedData.js ONLY if the menuItems collection is genuinely empty.
  const seedInitialDataIfEmpty = useCallback(async () => {
    if (!isAdminLoggedIn || !db) {
      return { ok: false, error: 'Sign in as admin before initializing Firestore.' };
    }
    setIsSeedingCloudData(true);
    const result = await runCloudAction(async () => {
      const [existingMenu, existingBanners] = await Promise.all([
        getDocs(query(collection(db, 'menuItems'), limit(1))),
        getDocs(query(collection(db, 'banners'), limit(1))),
      ]);
      const metadataRef = doc(db, 'metadata', 'app');
      const settingsRef = doc(db, 'settings', 'main');

      if (!existingMenu.empty) {
        await runTransaction(db, async (transaction) => {
          const [metaSnap, settingsSnap] = await Promise.all([
            transaction.get(metadataRef),
            transaction.get(settingsRef),
          ]);
          if (!metaSnap.exists()) {
            transaction.set(metadataRef, { initialized: true, importedAt: serverTimestamp() });
          }
          if (!settingsSnap.exists()) {
            transaction.set(settingsRef, { value: withoutLegacyPassword(INITIAL_STORE_SETTINGS) });
          }
        });
        initializedRef.current = true;
        setIsCloudInitialized(true);
        return;
      }

      await runTransaction(db, async (transaction) => {
        const [metaSnap, settingsSnap] = await Promise.all([
          transaction.get(metadataRef),
          transaction.get(settingsRef),
        ]);
        if (metaSnap.exists() && metaSnap.data().initialized === true) {
          return;
        }
        transaction.set(metadataRef, { initialized: true, importedAt: serverTimestamp() });
        if (!settingsSnap.exists()) {
          transaction.set(settingsRef, { value: withoutLegacyPassword(INITIAL_STORE_SETTINGS) });
        }
        INITIAL_MENU_ITEMS.forEach((item) => {
          const { id, ...data } = item;
          transaction.set(doc(db, 'menuItems', String(id)), data);
        });
        if (existingBanners.empty) {
          INITIAL_BANNERS.forEach((banner) => {
            const { id, ...data } = banner;
            transaction.set(doc(db, 'banners', String(id)), data);
          });
        }
      });

      initializedRef.current = true;
      setIsCloudInitialized(true);
    });
    setIsSeedingCloudData(false);
    return result;
  }, [isAdminLoggedIn, runCloudAction]);

  // Automatically check and seed empty database once when Admin is authenticated.
  useEffect(() => {
    if (!isAdminLoggedIn) {
      seedAttemptedRef.current = false;
      return;
    }
    if (isCloudInitialized || seedAttemptedRef.current) return;
    seedAttemptedRef.current = true;
    seedInitialDataIfEmpty();
  }, [isAdminLoggedIn, isCloudInitialized, seedInitialDataIfEmpty]);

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
        const profileSnapshot = await getDoc(doc(db, 'staffProfiles', user.uid));
        if (!active) return;
        if (!profileSnapshot.exists() || profileSnapshot.data().active !== true) {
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
    if ((!isAdminLoggedIn && !currentStaff) || !db) {
      setOrders([]);
      return undefined;
    }
    return onSnapshot(
      collection(db, 'orders'),
      (snapshot) => {
        const nextOrders = snapshot.docs
          .map((item) => ({ firestoreId: item.id, ...item.data() }))
          .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setOrders(nextOrders);
      },
      reportCloudError
    );
  }, [isAdminLoggedIn, currentStaff, reportCloudError]);

  // Cart operations stay local to the customer's device with safe arithmetic.
  const addToCart = useCallback((item, variant = null, quantity = 1) => {
    const variantId = variant ? variant.id : 'default';
    const variantLabel = variant ? variant.label : '';
    const unitPrice = roundCurrency(variant ? toSafeNumber(variant.price, 0) : toSafeNumber(item.price, 0));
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
    (newItem) => {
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
        runCloudAction(() => setDoc(doc(db, 'menuItems', String(id)), data));
      }
    },
    [isAdminLoggedIn, runCloudAction]
  );

  const updateMenuItem = useCallback(
    (id, updates) => {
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
        runCloudAction(() => setDoc(doc(db, 'menuItems', String(itemId)), data));
      }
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

  const resetMenuToDefault = useCallback(() => {
    setMenuItems(sortItemsByNumber(INITIAL_MENU_ITEMS));
    setBanners(INITIAL_BANNERS);
    if (isAdminLoggedIn && db) {
      runCloudAction(async () => {
        await replaceCollection('menuItems', INITIAL_MENU_ITEMS);
        await replaceCollection('banners', INITIAL_BANNERS);
        await setDoc(doc(db, 'metadata', 'app'), { initialized: true, importedAt: serverTimestamp() });
      });
    }
  }, [isAdminLoggedIn, runCloudAction]);

  const addBanner = useCallback(
    (banner) => {
      const item = { ...banner, id: `banner-${Date.now()}`, active: true };
      setBanners((previous) => [...previous, item]);
      if (isAdminLoggedIn && db) {
        const { id, ...data } = item;
        runCloudAction(() => setDoc(doc(db, 'banners', id), data));
      }
    },
    [isAdminLoggedIn, runCloudAction]
  );

  const updateBanner = useCallback(
    (id, updates) => {
      const next = banners.map((banner) => (banner.id === id ? { ...banner, ...updates } : banner));
      setBanners(next);
      const item = next.find((banner) => banner.id === id);
      if (item && isAdminLoggedIn && db) {
        const { id: bannerId, ...data } = item;
        runCloudAction(() => setDoc(doc(db, 'banners', bannerId), data));
      }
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

  const createStaff = useCallback(
    async (staff) => {
      if (!isAdminLoggedIn || !db) {
        return { ok: false, error: 'Sign in as admin before creating staff accounts.' };
      }
      if (staff.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        return { ok: false, error: 'The admin email cannot be assigned as a staff account.' };
      }
      let credential;
      try {
        const creatorAuth = getStaffCreatorAuth();
        credential = await createUserWithEmailAndPassword(creatorAuth, staff.email.trim(), staff.password);
        const profile = {
          email: staff.email.trim().toLowerCase(),
          username: staff.email.trim().split('@')[0],
          name: staff.name.trim(),
          role: staff.role?.trim() || 'Counter Cashier',
          active: true,
        };
        const batch = writeBatch(db);
        batch.set(doc(db, 'staffProfiles', credential.user.uid), profile);
        batch.set(doc(db, 'staffRoles', credential.user.uid), { role: 'staff', active: true });
        await batch.commit();
        await signOut(creatorAuth);
        return { ok: true, staff: { id: credential.user.uid, ...profile } };
      } catch (error) {
        if (credential?.user) {
          try {
            await deleteUser(credential.user);
          } catch {
            // Firebase may already have created an incomplete account.
          }
        }
        return { ok: false, error: describeFirebaseError(error) };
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

  const addOrder = useCallback(
    async (order) => {
      if (!db) {
        setCloudError(firebaseConfigError);
        return { ok: false, error: firebaseConfigError };
      }
      const orderRef = doc(collection(db, 'orders'));
      const safeOrder = cloudSafeOrder(order);
      const nextOrder = { ...safeOrder, firestoreId: orderRef.id };
      if (isAdminLoggedIn || currentStaff) {
        setOrders((previous) => [nextOrder, ...previous]);
      }
      const result = await runCloudAction(() => setDoc(orderRef, safeOrder));
      return { ...result, order: nextOrder };
    },
    [isAdminLoggedIn, currentStaff, runCloudAction]
  );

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

  const loginStaff = useCallback(async (email, password) => {
    if (!auth || !db) {
      return { ok: false, error: firebaseConfigError };
    }
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const profileSnapshot = await getDoc(doc(db, 'staffProfiles', credential.user.uid));
      if (!profileSnapshot.exists() || profileSnapshot.data().active !== true) {
        await signOut(auth);
        return { ok: false, error: 'This staff account is disabled. Contact the admin.' };
      }
      return { ok: true, staff: { id: credential.user.uid, ...profileSnapshot.data() } };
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
    isCloudInitialized,
    cloudError,
    isSeedingCloudData,
    seedInitialDataIfEmpty,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used inside StoreProvider');
  return context;
}
