import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useId,
  lazy,
  Suspense,
} from 'react';
import {
  MapPin,
  Store,
  AlertCircle,
  MessageCircle,
  CheckCircle2,
  Crosshair,
  Loader2,
  Navigation,
  X,
} from 'lucide-react';
import { roundCurrency, toSafeNumber } from '../utils/pricing';
import { useStore } from '../utils/storeContext';
import { DEFAULT_DELIVERY_SETTINGS, isValidCoordinate } from '../../shared/deliveryFee.js';
import {
  fetchDeliveryDistanceQuote,
  recalculateQuoteWithRules,
  reverseGeoapifyPlace,
} from '../utils/deliveryDistance';

const GeoapifyMapPickerModal = lazy(() =>
  import('./GeoapifyMapPickerModal').then((m) => ({
    default: m.GeoapifyMapPickerModal,
  }))
);

const CUSTOMER_DETAILS_KEY = 'nhot_customer_details';
const DETAILS_SYNC_EVENT = 'nhot-customer-details-updated';

function readSavedCustomerDetails(defaultOrderType = 'Delivery') {
  const empty = {
    customerName: '',
    customerPhone: '',
    orderType: defaultOrderType,
    address: '',
    landmark: '',
    customerLat: null,
    customerLng: null,
    locationLabel: '',
    areaPreset: '',
    hasSaved: false,
  };
  try {
    const raw = localStorage.getItem(CUSTOMER_DETAILS_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    const customerName = String(parsed.customerName || '');
    const customerPhone = String(parsed.customerPhone || '');
    const orderType =
      parsed.orderType === 'Pickup' || parsed.orderType === 'Delivery'
        ? parsed.orderType
        : defaultOrderType;
    const address = String(parsed.address || '');
    const landmark = String(parsed.landmark || '');
    const hasCoords = isValidCoordinate(parsed.customerLat, parsed.customerLng);
    const customerLat = hasCoords ? Number(parsed.customerLat) : null;
    const customerLng = hasCoords ? Number(parsed.customerLng) : null;
    const locationLabel = hasCoords ? String(parsed.locationLabel || '') : '';
    const areaPreset = hasCoords ? String(parsed.areaPreset || '') : '';
    const hasSaved = Boolean(
      customerName.trim() ||
        customerPhone.trim() ||
        address.trim() ||
        landmark.trim() ||
        hasCoords
    );
    return {
      customerName,
      customerPhone,
      orderType,
      address,
      landmark,
      customerLat,
      customerLng,
      locationLabel,
      areaPreset,
      hasSaved,
    };
  } catch {
    return empty;
  }
}

function writeSavedCustomerDetails(details, sourceId = '') {
  try {
    const hasCoords = isValidCoordinate(details.customerLat, details.customerLng);
    const payload = {
      customerName: String(details.customerName || ''),
      customerPhone: String(details.customerPhone || ''),
      orderType: details.orderType === 'Pickup' ? 'Pickup' : 'Delivery',
      address: String(details.address || ''),
      landmark: String(details.landmark || ''),
      ...(hasCoords
        ? {
            customerLat: Number(details.customerLat),
            customerLng: Number(details.customerLng),
            locationLabel: String(details.locationLabel || ''),
            ...(details.areaPreset ? { areaPreset: String(details.areaPreset) } : {}),
          }
        : {}),
    };
    const hasContent = Boolean(
      payload.customerName.trim() ||
        payload.customerPhone.trim() ||
        payload.address.trim() ||
        payload.landmark.trim() ||
        hasCoords
    );
    if (!hasContent) {
      localStorage.removeItem(CUSTOMER_DETAILS_KEY);
    } else {
      localStorage.setItem(CUSTOMER_DETAILS_KEY, JSON.stringify(payload));
    }
    window.dispatchEvent(new CustomEvent(DETAILS_SYNC_EVENT, { detail: sourceId }));
    return hasContent;
  } catch {
    return false;
  }
}

export function useCheckoutState(defaultOrderType = 'Delivery') {
  const { storeSettings, deliverySettings } = useStore();
  const activeDeliverySettings = deliverySettings || DEFAULT_DELIVERY_SETTINGS;
  const fallbackFlatFee = Math.max(
    0,
    roundCurrency(
      toSafeNumber(storeSettings?.deliveryFee, activeDeliverySettings.baseFeeAfterFree ?? 5)
    )
  );

  const instanceId = useId();
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = readSavedCustomerDetails(defaultOrderType);
  }

  const [customerName, setCustomerName] = useState(initialRef.current.customerName);
  const [customerPhone, setCustomerPhone] = useState(initialRef.current.customerPhone);
  const [orderType, setOrderType] = useState(initialRef.current.orderType);
  const [address, setAddress] = useState(initialRef.current.address);
  const [landmark, setLandmark] = useState(initialRef.current.landmark);
  const [customerLat, setCustomerLat] = useState(initialRef.current.customerLat);
  const [customerLng, setCustomerLng] = useState(initialRef.current.customerLng);
  const [locationLabel, setLocationLabel] = useState(initialRef.current.locationLabel);
  const [areaPreset, setAreaPreset] = useState(initialRef.current.areaPreset);
  const [hasSavedDetails, setHasSavedDetails] = useState(initialRef.current.hasSaved);
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState({});
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const [deliveryQuote, setDeliveryQuote] = useState(null);
  const [isCalculatingFee, setIsCalculatingFee] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [locationError, setLocationError] = useState('');

  const skipNextWriteRef = useRef(false);
  const gpsAbortRef = useRef(null);
  const gpsReqIdRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      gpsAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const handleSync = (event) => {
      if (event?.detail === instanceId) return;
      const latest = readSavedCustomerDetails(defaultOrderType);
      skipNextWriteRef.current = true;
      setCustomerName(latest.customerName);
      setCustomerPhone(latest.customerPhone);
      setOrderType(latest.orderType);
      setAddress(latest.address);
      setLandmark(latest.landmark);
      setCustomerLat(latest.customerLat);
      setCustomerLng(latest.customerLng);
      setLocationLabel(latest.locationLabel);
      setAreaPreset(latest.areaPreset);
      setHasSavedDetails(latest.hasSaved);
    };
    window.addEventListener(DETAILS_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(DETAILS_SYNC_EVENT, handleSync);
  }, [defaultOrderType, instanceId]);

  useEffect(() => {
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    const saved = writeSavedCustomerDetails(
      {
        customerName,
        customerPhone,
        orderType,
        address,
        landmark,
        customerLat,
        customerLng,
        locationLabel,
        areaPreset,
      },
      instanceId
    );
    setHasSavedDetails(saved);
  }, [
    customerName,
    customerPhone,
    orderType,
    address,
    landmark,
    customerLat,
    customerLng,
    locationLabel,
    areaPreset,
    instanceId,
  ]);

  const isDelivery = orderType === 'Delivery';
  const distanceEnabled = activeDeliverySettings.enabled !== false;
  const hasPinnedCoords = isValidCoordinate(customerLat, customerLng);

  // Fetch / read cached distance quote when coordinates or origin change, and recalculate on Admin rule updates.
  useEffect(() => {
    if (!isDelivery || !distanceEnabled || !hasPinnedCoords) {
      setDeliveryQuote(null);
      setIsCalculatingFee(false);
      return undefined;
    }

    const controller = new AbortController();
    setDeliveryQuote(null);
    setIsCalculatingFee(true);
    setLocationError('');

    fetchDeliveryDistanceQuote({
      destLat: customerLat,
      destLng: customerLng,
      deliverySettings: activeDeliverySettings,
      signal: controller.signal,
    })
      .then((quote) => {
        setDeliveryQuote(quote);
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') {
          setDeliveryQuote(null);
          setLocationError('Could not calculate route distance. Please try again.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsCalculatingFee(false);
        }
      });

    return () => controller.abort();
  }, [
    isDelivery,
    distanceEnabled,
    hasPinnedCoords,
    customerLat,
    customerLng,
    activeDeliverySettings,
  ]);

  // Always reflect latest Firestore delivery rules immediately on any active quote.
  const effectiveDeliveryQuote = useMemo(() => {
    if (!deliveryQuote) return null;
    return recalculateQuoteWithRules(deliveryQuote, activeDeliverySettings) || deliveryQuote;
  }, [deliveryQuote, activeDeliverySettings]);

  const isOutOfRange = Boolean(
    isDelivery &&
      distanceEnabled &&
      hasPinnedCoords &&
      effectiveDeliveryQuote &&
      !effectiveDeliveryQuote.withinRange
  );

  const hasValidDeliveryQuote = Boolean(
    !distanceEnabled ||
      (hasPinnedCoords &&
        !isCalculatingFee &&
        effectiveDeliveryQuote &&
        effectiveDeliveryQuote.withinRange === true &&
        Number.isFinite(Number(effectiveDeliveryQuote.deliveryFeeAed)))
  );

  // When distance pricing is enabled, NEVER fall back to flat or 0 AED without an in-range quote.
  const activeDeliveryFee = !isDelivery
    ? 0
    : !distanceEnabled
      ? fallbackFlatFee
      : hasValidDeliveryQuote
        ? roundCurrency(toSafeNumber(effectiveDeliveryQuote.deliveryFeeAed, 0))
        : null;

  const errors = {
    customerName: !customerName.trim() ? 'Customer Name is required' : '',
    customerPhone: !customerPhone.trim() ? 'Phone Number is required' : '',
    address: isDelivery && !address.trim() ? 'Delivery Address is required' : '',
    range: isOutOfRange
      ? `Location is ${effectiveDeliveryQuote.distanceKm} km away (max delivery radius is ${activeDeliverySettings.maxDeliveryKm} km).`
      : '',
    location:
      isDelivery && distanceEnabled && !isOutOfRange && !isCalculatingFee && !isLocatingGps && !hasValidDeliveryQuote
        ? hasPinnedCoords
          ? 'Unable to verify delivery fee. Please re-pin your delivery location.'
          : 'Pin your delivery location (GPS, Map, or Quick Area) to calculate delivery fee.'
        : '',
  };

  const isValid =
    !errors.customerName &&
    !errors.customerPhone &&
    !errors.address &&
    !errors.range &&
    !errors.location &&
    (!isDelivery || (!isLocatingGps && hasValidDeliveryQuote));

  const markTouched = useCallback((field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }, []);

  const resetForm = useCallback(() => {
    setTouched({});
    setAttemptedSubmit(false);
  }, []);

  const applyPinnedLocation = useCallback(
    ({ lat, lng, label = '', quote = null, areaPreset: nextPreset = '' }) => {
      if (!isValidCoordinate(lat, lng)) return;
      gpsReqIdRef.current += 1;
      gpsAbortRef.current?.abort();
      setIsLocatingGps(false);
      const cleanLat = Math.round(Number(lat) * 1e6) / 1e6;
      const cleanLng = Math.round(Number(lng) * 1e6) / 1e6;
      setCustomerLat(cleanLat);
      setCustomerLng(cleanLng);
      setLocationLabel(label || '');
      setAreaPreset(String(nextPreset || '').trim());
      setLocationError('');
      if (quote) {
        setDeliveryQuote(
          recalculateQuoteWithRules(quote, activeDeliverySettings) || quote
        );
      }
      if (label && (!address.trim() || address.trim() === locationLabel.trim())) {
        setAddress(label);
      }
    },
    [address, locationLabel, activeDeliverySettings]
  );

  const clearPinnedLocation = useCallback(() => {
    gpsReqIdRef.current += 1;
    gpsAbortRef.current?.abort();
    setIsLocatingGps(false);
    setCustomerLat(null);
    setCustomerLng(null);
    setLocationLabel('');
    setAreaPreset('');
    setDeliveryQuote(null);
    setLocationError('');
  }, []);

  const handleUseGpsLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('GPS is not supported on this browser. Please pick your location on the map.');
      return;
    }
    const reqId = ++gpsReqIdRef.current;
    gpsAbortRef.current?.abort();
    const controller = new AbortController();
    gpsAbortRef.current = controller;

    setIsLocatingGps(true);
    setLocationError('');
    const mapKey = String(import.meta.env.VITE_GEOAPIFY_MAP_KEY || '').trim();

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (!isMountedRef.current || controller.signal.aborted || gpsReqIdRef.current !== reqId) {
          return;
        }
        const cleanLat = Math.round(pos.coords.latitude * 1e6) / 1e6;
        const cleanLng = Math.round(pos.coords.longitude * 1e6) / 1e6;
        setCustomerLat(cleanLat);
        setCustomerLng(cleanLng);
        setLocationLabel('');
        setDeliveryQuote(null);
        setAreaPreset('');
        if (mapKey) {
          const resolvedLabel = await reverseGeoapifyPlace(cleanLat, cleanLng, mapKey, {
            signal: controller.signal,
          });
          if (
            !isMountedRef.current ||
            controller.signal.aborted ||
            gpsReqIdRef.current !== reqId
          ) {
            return;
          }
          if (resolvedLabel) {
            setLocationLabel(resolvedLabel);
            setAddress((prev) =>
              !prev.trim() || prev.trim() === locationLabel.trim() ? resolvedLabel : prev
            );
          }
        }
        if (isMountedRef.current && gpsReqIdRef.current === reqId) {
          setIsLocatingGps(false);
        }
      },
      () => {
        if (!isMountedRef.current || controller.signal.aborted || gpsReqIdRef.current !== reqId) {
          return;
        }
        setIsLocatingGps(false);
        setLocationError('Location permission denied. Tap "Pick on Map" or select an area preset.');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  }, [locationLabel]);

  const saveDetails = useCallback(() => {
    const saved = writeSavedCustomerDetails(
      {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        orderType,
        address: address.trim(),
        landmark: landmark.trim(),
        customerLat,
        customerLng,
        locationLabel,
        areaPreset,
      },
      instanceId
    );
    setHasSavedDetails(saved);
  }, [
    customerName,
    customerPhone,
    orderType,
    address,
    landmark,
    customerLat,
    customerLng,
    locationLabel,
    areaPreset,
    instanceId,
  ]);

  const clearSavedDetails = useCallback(() => {
    gpsReqIdRef.current += 1;
    gpsAbortRef.current?.abort();
    setIsLocatingGps(false);
    try {
      localStorage.removeItem(CUSTOMER_DETAILS_KEY);
    } catch {
      // Ignore storage access errors.
    }
    skipNextWriteRef.current = true;
    setCustomerName('');
    setCustomerPhone('');
    setOrderType(defaultOrderType);
    setAddress('');
    setLandmark('');
    setCustomerLat(null);
    setCustomerLng(null);
    setLocationLabel('');
    setAreaPreset('');
    setDeliveryQuote(null);
    setLocationError('');
    setHasSavedDetails(false);
    setTouched({});
    setAttemptedSubmit(false);
    window.dispatchEvent(new CustomEvent(DETAILS_SYNC_EVENT, { detail: instanceId }));
  }, [defaultOrderType, instanceId]);

  return {
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    orderType,
    setOrderType,
    address,
    setAddress,
    landmark,
    setLandmark,
    customerLat,
    customerLng,
    locationLabel,
    areaPreset,
    hasPinnedCoords,
    deliveryQuote: effectiveDeliveryQuote,
    hasValidDeliveryQuote,
    isCalculatingFee,
    isLocatingGps,
    locationError,
    isOutOfRange,
    activeDeliveryFee,
    deliverySettings: activeDeliverySettings,
    applyPinnedLocation,
    clearPinnedLocation,
    handleUseGpsLocation,
    notes,
    setNotes,
    touched,
    attemptedSubmit,
    setAttemptedSubmit,
    markTouched,
    errors,
    isValid,
    isDelivery,
    hasSavedDetails,
    saveDetails,
    clearSavedDetails,
    resetForm,
  };
}

export function OrderCheckoutForm({
  formId,
  checkout,
  subtotal,
  currency = 'AED',
  brandColor = '#E4002B',
  storeInfo = null,
  onSubmit,
  showSubmitButton = false,
}) {
  const {
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    orderType,
    setOrderType,
    address,
    setAddress,
    landmark,
    setLandmark,
    customerLat,
    customerLng,
    locationLabel,
    areaPreset,
    hasPinnedCoords,
    deliveryQuote,
    hasValidDeliveryQuote,
    isCalculatingFee,
    isLocatingGps,
    locationError,
    isOutOfRange,
    activeDeliveryFee,
    deliverySettings,
    applyPinnedLocation,
    clearPinnedLocation,
    handleUseGpsLocation,
    notes,
    setNotes,
    touched,
    attemptedSubmit,
    setAttemptedSubmit,
    markTouched,
    errors,
    isValid,
    isDelivery,
    hasSavedDetails,
    clearSavedDetails,
  } = checkout;

  const [mapOpen, setMapOpen] = useState(false);

  const cleanSubtotal = roundCurrency(toSafeNumber(subtotal, 0));
  const hasFeeNumber = !isDelivery || activeDeliveryFee !== null;
  const cleanDeliveryFee = !isDelivery
    ? 0
    : activeDeliveryFee !== null
      ? roundCurrency(activeDeliveryFee)
      : 0;
  const grandTotal = roundCurrency(cleanSubtotal + cleanDeliveryFee);

  const distanceEnabled = deliverySettings?.enabled !== false;
  const activePresets = Array.isArray(deliverySettings?.areaPresets)
    ? deliverySettings.areaPresets.filter((p) => p && p.active !== false)
    : [];

  const deliveryTabLabel =
    distanceEnabled && hasPinnedCoords && deliveryQuote
      ? deliveryQuote.withinRange
        ? deliveryQuote.isFree
          ? 'Delivery (FREE)'
          : `Delivery (+${cleanDeliveryFee} ${currency})`
        : 'Delivery (Out of Range)'
      : distanceEnabled
        ? `Delivery (Free ≤ ${deliverySettings.freeRadiusKm} km)`
        : `Delivery (+${cleanDeliveryFee} ${currency})`;

  const showError = (field) => Boolean((touched[field] || attemptedSubmit) && errors[field]);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    setAttemptedSubmit(true);
    if (!isValid) return;
    onSubmit({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      orderType,
      address: isDelivery ? address.trim() : 'Store Pickup',
      landmark: isDelivery ? landmark.trim() : '',
      notes: notes.trim(),
      subtotal: cleanSubtotal,
      deliveryFee: cleanDeliveryFee,
      total: grandTotal,
      customerLat: isDelivery && hasPinnedCoords ? customerLat : null,
      customerLng: isDelivery && hasPinnedCoords ? customerLng : null,
      areaPreset: isDelivery && areaPreset ? areaPreset : '',
      deliveryQuote: isDelivery && hasValidDeliveryQuote ? deliveryQuote : null,
    });
  };

  return (
    <>
      <form id={formId} onSubmit={handleFormSubmit} noValidate className="space-y-3.5">
        {/* Order Type Toggle: Default Delivery */}
        <div className="app-card p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-white">
              Order Type & Delivery Details
            </span>
            <span className="text-[11px] font-bold text-[#FF8A00]">* Required fields</span>
          </div>

          {hasSavedDetails && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px]">
              <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Saved on this device
              </span>
              <button
                type="button"
                onClick={clearSavedDetails}
                className="text-[#B3B3BD] hover:text-white underline font-bold cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 p-1 bg-[#0B0B0D] rounded-2xl border border-[#2A2A32]">
            {[
              {
                id: 'Delivery',
                icon: MapPin,
                label: deliveryTabLabel,
              },
              {
                id: 'Pickup',
                icon: Store,
                label: `Pickup (0 ${currency})`,
              },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = orderType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOrderType(opt.id)}
                  className={`py-2.5 px-2 sm:px-2.5 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#16161A] text-white border border-[#FF6B00]/60 shadow-sm'
                      : 'text-[#B3B3BD] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#FF8A00] shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Mandatory Customer Name & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#B3B3BD] mb-1">
                Customer Name <span className="text-[#E4002B] font-extrabold">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Enter your full name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                onBlur={() => markTouched('customerName')}
                className={`w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border text-sm text-white placeholder:text-[#7D7D87] focus:outline-none ${
                  showError('customerName')
                    ? 'border-[#E4002B] focus:border-[#E4002B]'
                    : 'border-[#2A2A32] focus:border-[#FF6B00]'
                }`}
              />
              {showError('customerName') && (
                <p className="mt-1 text-[11px] font-bold text-[#FF8A00] flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{errors.customerName}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#B3B3BD] mb-1">
                Phone Number <span className="text-[#E4002B] font-extrabold">*</span>
              </label>
              <input
                type="tel"
                required
                placeholder="e.g. 056 123 4567"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                onBlur={() => markTouched('customerPhone')}
                className={`w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border text-sm text-white placeholder:text-[#7D7D87] focus:outline-none ${
                  showError('customerPhone')
                    ? 'border-[#E4002B] focus:border-[#E4002B]'
                    : 'border-[#2A2A32] focus:border-[#FF6B00]'
                }`}
              />
              {showError('customerPhone') && (
                <p className="mt-1 text-[11px] font-bold text-[#FF8A00] flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{errors.customerPhone}</span>
                </p>
              )}
            </div>
          </div>

          {/* Delivery Location Pin + Distance Calculator + Address */}
          {isDelivery ? (
            <div className="space-y-3">
              {distanceEnabled && (
                <div className="p-3 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-white flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-[#FF8A00]" />
                      <span>
                        Distance-Based Delivery Fee{' '}
                        <span className="text-[#E4002B] font-extrabold">*</span>
                      </span>
                    </span>
                    <span className="text-[10px] font-bold text-emerald-400">
                      Free ≤ {deliverySettings.freeRadiusKm} km
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleUseGpsLocation}
                      disabled={isLocatingGps}
                      className="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-[#16161A] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-extrabold text-[#FF8A00] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isLocatingGps ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Crosshair className="w-3.5 h-3.5" />
                      )}
                      <span>{isLocatingGps ? 'Detecting...' : 'Use My GPS'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapOpen(true)}
                      className="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-[#16161A] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#FF8A00]" />
                      <span>{hasPinnedCoords ? 'Change Map Pin' : 'Pick on Map'}</span>
                    </button>
                    {hasPinnedCoords && (
                      <button
                        type="button"
                        onClick={clearPinnedLocation}
                        className="px-2.5 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] text-[#B3B3BD] hover:text-white cursor-pointer"
                        aria-label="Clear location pin"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {activePresets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] font-bold text-[#B3B3BD]">Quick Areas:</span>
                      {activePresets.map((preset) => {
                        const selected =
                          areaPreset === preset.name ||
                          (hasPinnedCoords &&
                            Math.abs(customerLat - preset.lat) < 0.0005 &&
                            Math.abs(customerLng - preset.lng) < 0.0005);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              applyPinnedLocation({
                                lat: preset.lat,
                                lng: preset.lng,
                                label: preset.name,
                                areaPreset: preset.name,
                              })
                            }
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                              selected
                                ? 'bg-[#FF6B00]/20 border-[#FF6B00] text-[#FF8A00]'
                                : 'bg-[#16161A] border-[#2A2A32] text-[#B3B3BD] hover:text-white'
                            }`}
                          >
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isCalculatingFee ? (
                    <div className="flex items-center gap-2 text-[11px] text-[#FF8A00] font-bold">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Calculating exact road distance...</span>
                    </div>
                  ) : hasPinnedCoords && deliveryQuote ? (
                    deliveryQuote.withinRange ? (
                      <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-[#2A2A32]">
                        <span className="text-[#B3B3BD] truncate">
                          {deliveryQuote.distanceKm} km (~{deliveryQuote.durationMinutes} min)
                          {deliveryQuote.isEstimated ? ' • Est.' : ''}
                          {locationLabel ? ` • ${locationLabel}` : ''}
                        </span>
                        <span
                          className={`font-extrabold shrink-0 ${
                            deliveryQuote.isFree ? 'text-emerald-400' : 'text-[#FF8A00]'
                          }`}
                        >
                          {deliveryQuote.isFree
                            ? `FREE (0 ${currency})`
                            : `${deliveryQuote.deliveryFeeAed} ${currency}`}
                        </span>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-[#E4002B]/15 border border-[#E4002B]/40 text-[11px] text-[#FFB0B0] space-y-2">
                        <p className="font-bold flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-[#FF8A00] shrink-0" />
                          <span>{errors.range}</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setOrderType('Pickup')}
                          className="px-3 py-1 rounded-full bg-[#16161A] border border-[#FF6B00]/60 text-white font-extrabold text-[10px] cursor-pointer"
                        >
                          Switch to Store Pickup (0 {currency})
                        </button>
                      </div>
                    )
                  ) : (
                    <p className="text-[11px] font-bold text-[#FF8A00]">
                      {errors.location ||
                        `Pin GPS, Pick on Map, or tap a Quick Area to calculate fee (FREE within ${deliverySettings.freeRadiusKm} km).`}
                    </p>
                  )}

                  {locationError && (
                    <p className="text-[11px] font-bold text-[#FF8A00]">{locationError}</p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#B3B3BD] mb-1">
                  Delivery Address <span className="text-[#E4002B] font-extrabold">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Building / Villa No., Street, Area (Ras Al Khaimah)"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onBlur={() => markTouched('address')}
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border text-sm text-white placeholder:text-[#7D7D87] focus:outline-none ${
                    showError('address')
                      ? 'border-[#E4002B] focus:border-[#E4002B]'
                      : 'border-[#2A2A32] focus:border-[#FF6B00]'
                  }`}
                />
                {showError('address') && (
                  <p className="mt-1 text-[11px] font-bold text-[#FF8A00] flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{errors.address}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#B3B3BD] mb-1">
                  Landmark <span className="text-[#7D7D87]">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Near Al Naeem Mall, mosque, school, etc."
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
              </div>
            </div>
          ) : storeInfo ? (
            <div className="p-3 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] space-y-1 text-[11px]">
              <p className="font-extrabold text-white">Pickup at: {storeInfo.nameEn}</p>
              {storeInfo.nameAr && (
                <p dir="rtl" className="font-arabic font-bold text-[#FF8A00] text-right">
                  {storeInfo.nameAr}
                </p>
              )}
              <p className="text-[#B3B3BD]">{storeInfo.address}</p>
              {storeInfo.addressAr && (
                <p dir="rtl" className="font-arabic text-[#B3B3BD] text-right">
                  {storeInfo.addressAr}
                </p>
              )}
              <p className="text-[#FF8A00] font-bold">
                {storeInfo.displayPhone} / {storeInfo.landline}
              </p>
            </div>
          ) : null}

          {/* Special Notes explicitly labeled (Optional) */}
          <div>
            <label className="block text-[11px] font-bold text-[#B3B3BD] mb-1">
              Special Notes / Instructions <span className="text-[#7D7D87]">(Optional)</span>
            </label>
            <textarea
              rows={2}
              placeholder="Extra garlic sauce, spicy, ring bell, etc. (Optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-sm text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00] resize-none"
            />
          </div>
        </div>

        {/* Live Bill Summary */}
        <div className="app-card p-4 space-y-2">
          <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#B3B3BD]">
            Bill Summary
          </span>
          <div className="flex items-center justify-between text-xs text-[#B3B3BD]">
            <span>Subtotal</span>
            <span className="font-bold text-white">
              {cleanSubtotal} {currency}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#B3B3BD]">
            <span>
              Delivery Fee (
              {isDelivery
                ? deliveryQuote?.distanceKm !== undefined
                  ? `${deliveryQuote.distanceKm} km${deliveryQuote.isEstimated ? ' est.' : ''}`
                  : 'Pin location'
                : 'Store Pickup'}
              )
            </span>
            <span className="font-bold text-white">
              {isOutOfRange
                ? 'Out of Range'
                : hasFeeNumber
                  ? `${cleanDeliveryFee} ${currency}`
                  : 'Pin required'}
            </span>
          </div>
          <div className="pt-2 border-t border-[#2A2A32] flex items-center justify-between">
            <span className="text-sm font-extrabold text-white">Total Amount</span>
            <span className="text-lg font-extrabold text-[#FF8A00]">
              {grandTotal} {currency}
            </span>
          </div>
        </div>

        {showSubmitButton && (
          <div className="space-y-1.5">
            {!isValid && (
              <p className="text-[11px] text-[#B3B3BD] text-center">
                {errors.range || errors.location || (
                  <>
                    Fill in required fields (<span className="text-[#E4002B] font-bold">*</span>) to place your order
                  </>
                )}
              </p>
            )}
            <button
              type="submit"
              disabled={!isValid}
              className="w-full py-3.5 px-5 rounded-full text-white font-extrabold text-sm shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
              }}
            >
              <MessageCircle className="w-5 h-5" />
              <span>
                Place Order / Send on WhatsApp • {grandTotal} {currency}
              </span>
            </button>
          </div>
        )}
      </form>

      <Suspense fallback={null}>
        <GeoapifyMapPickerModal
          isOpen={mapOpen}
          title="Pin Your Delivery Location"
          mode="customer"
          initialLat={customerLat}
          initialLng={customerLng}
          deliverySettings={deliverySettings}
          brandColor={brandColor}
          onClose={() => setMapOpen(false)}
          onConfirm={(selection) => {
            applyPinnedLocation({ ...selection, areaPreset: '' });
            setMapOpen(false);
          }}
        />
      </Suspense>
    </>
  );
}
