import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X, Crosshair, Search, Check, MapPin, Loader2, AlertTriangle } from 'lucide-react';
import { isValidCoordinate } from '../../shared/deliveryFee.js';
import {
  fetchDeliveryDistanceQuote,
  reverseGeoapifyPlace,
  searchGeoapifyPlaces,
} from '../utils/deliveryDistance';

function createPinIcon(color, labelText) {
  return L.divIcon({
    className: 'nhot-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="background:${color};color:#fff;font-size:10px;font-weight:800;padding:3px 7px;border-radius:999px;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.45);white-space:nowrap;">${labelText}</div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid ${color};margin-top:-1px;"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function GeoapifyMapPickerModal({
  isOpen,
  title = 'Pin Delivery Location',
  initialLat,
  initialLng,
  deliverySettings,
  mode = 'customer', // 'customer' | 'shop'
  brandColor = '#E4002B',
  onConfirm,
  onClose,
}) {
  const mapKey = String(import.meta.env.VITE_GEOAPIFY_MAP_KEY || '').trim();
  const hasMapKey = Boolean(mapKey);

  const shopLat = deliverySettings?.shopLat ?? 25.747563;
  const shopLng = deliverySettings?.shopLng ?? 55.924063;
  const freeRadiusKm = deliverySettings?.freeRadiusKm ?? 5;
  const maxDeliveryKm = deliverySettings?.maxDeliveryKm ?? 20;
  const currency = deliverySettings?.currency || 'AED';

  const startLat = isValidCoordinate(initialLat, initialLng) ? Number(initialLat) : shopLat;
  const startLng = isValidCoordinate(initialLat, initialLng) ? Number(initialLng) : shopLng;

  const [pickedCoords, setPickedCoords] = useState({ lat: startLat, lng: startLng });
  const [addressLabel, setAddressLabel] = useState('');
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isResolvingAddress, setIsResolvingAddress] = useState(false);
  const [quotePreview, setQuotePreview] = useState(null);
  const [isQuoting, setIsQuoting] = useState(false);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const pinRequestIdRef = useRef(0);
  const skipReverseLabelRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const nextLat = isValidCoordinate(initialLat, initialLng) ? Number(initialLat) : shopLat;
    const nextLng = isValidCoordinate(initialLat, initialLng) ? Number(initialLng) : shopLng;
    skipReverseLabelRef.current = null;
    setPickedCoords({ lat: nextLat, lng: nextLng });
    setAddressLabel('');
    setQuotePreview(null);
    setSearchText('');
    setSuggestions([]);
  }, [isOpen, initialLat, initialLng, shopLat, shopLng]);

  // Initialize Leaflet map when modal opens and mapKey is available
  useEffect(() => {
    if (!isOpen || !hasMapKey || !mapContainerRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      center: [startLat, startLng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer(
      `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}@2x.png?apiKey=${encodeURIComponent(
        mapKey
      )}`,
      {
        maxZoom: 19,
        attribution: '© Geoapify, © OpenStreetMap contributors',
      }
    ).addTo(map);

    if (mode === 'customer') {
      L.circle([shopLat, shopLng], {
        radius: freeRadiusKm * 1000,
        color: '#10b981',
        weight: 1.5,
        fillColor: '#10b981',
        fillOpacity: 0.08,
        dashArray: '4 4',
      }).addTo(map);

      L.circle([shopLat, shopLng], {
        radius: maxDeliveryKm * 1000,
        color: '#f97316',
        weight: 1,
        fill: false,
        dashArray: '6 6',
      }).addTo(map);

      L.marker([shopLat, shopLng], {
        icon: createPinIcon('#16161A', 'Cafeteria'),
        interactive: false,
      }).addTo(map);
    }

    const pin = L.marker([startLat, startLng], {
      draggable: true,
      icon: createPinIcon(brandColor, mode === 'shop' ? 'Shop Origin' : 'Deliver Here'),
    }).addTo(map);

    const updateFromLatLng = (latlng) => {
      const cleanLat = Math.round(latlng.lat * 1e6) / 1e6;
      const cleanLng = Math.round(latlng.lng * 1e6) / 1e6;
      setPickedCoords({ lat: cleanLat, lng: cleanLng });
    };

    pin.on('dragend', () => {
      updateFromLatLng(pin.getLatLng());
    });

    map.on('click', (event) => {
      pin.setLatLng(event.latlng);
      updateFromLatLng(event.latlng);
    });

    mapInstanceRef.current = map;
    markerRef.current = pin;

    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, hasMapKey, mode]);

  // Keep marker synced when coordinates change via GPS or autocomplete
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    markerRef.current.setLatLng([pickedCoords.lat, pickedCoords.lng]);
  }, [pickedCoords.lat, pickedCoords.lng]);

  // Reverse geocode + quote preview whenever pin moves, cancelling stale in-flight lookups.
  useEffect(() => {
    if (!isOpen) {
      setIsResolvingAddress(false);
      setIsQuoting(false);
      return undefined;
    }

    const requestId = ++pinRequestIdRef.current;
    const controller = new AbortController();
    const coordKey = `${pickedCoords.lat.toFixed(6)},${pickedCoords.lng.toFixed(6)}`;
    const prefilled =
      skipReverseLabelRef.current && skipReverseLabelRef.current.key === coordKey
        ? skipReverseLabelRef.current.label
        : null;
    skipReverseLabelRef.current = null;

    if (prefilled !== null) {
      setAddressLabel(prefilled);
      setIsResolvingAddress(false);
    } else if (hasMapKey) {
      setAddressLabel('');
      setIsResolvingAddress(true);
      reverseGeoapifyPlace(pickedCoords.lat, pickedCoords.lng, mapKey, {
        signal: controller.signal,
      })
        .then((label) => {
          if (!controller.signal.aborted && pinRequestIdRef.current === requestId) {
            setAddressLabel(label || '');
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted && pinRequestIdRef.current === requestId) {
            setIsResolvingAddress(false);
          }
        });
    } else {
      setAddressLabel('');
      setIsResolvingAddress(false);
    }

    if (mode === 'customer') {
      setQuotePreview(null);
      setIsQuoting(true);
      fetchDeliveryDistanceQuote({
        destLat: pickedCoords.lat,
        destLng: pickedCoords.lng,
        deliverySettings,
        signal: controller.signal,
      })
        .then((quote) => {
          if (!controller.signal.aborted && pinRequestIdRef.current === requestId) {
            setQuotePreview(quote);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted && pinRequestIdRef.current === requestId) {
            setQuotePreview(null);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted && pinRequestIdRef.current === requestId) {
            setIsQuoting(false);
          }
        });
    } else {
      setQuotePreview(null);
      setIsQuoting(false);
    }

    return () => {
      controller.abort();
    };
  }, [isOpen, pickedCoords.lat, pickedCoords.lng, hasMapKey, mapKey, mode, deliverySettings]);

  // Debounced Geoapify place search
  useEffect(() => {
    if (!isOpen || !hasMapKey || searchText.trim().length < 2) {
      setSuggestions([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const list = await searchGeoapifyPlaces(searchText, mapKey, {
          biasLat: shopLat,
          biasLng: shopLng,
          signal: controller.signal,
        });
        setSuggestions(list);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, hasMapKey, searchText, mapKey, shopLat, shopLng]);

  if (!isOpen) return null;

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1e6) / 1e6;
        const lng = Math.round(pos.coords.longitude * 1e6) / 1e6;
        setPickedCoords({ lat, lng });
        mapInstanceRef.current?.setView([lat, lng], 15);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[600px] bg-[#0B0B0D] border border-[#2A2A32] text-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#16161A] px-4 py-3.5 border-b border-[#2A2A32] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#FF8A00]" />
            <h3 className="text-sm font-extrabold text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center cursor-pointer"
            aria-label="Close map picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3 overflow-y-auto">
          {hasMapKey && (
            <div className="relative flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#B3B3BD] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search area or street in Ras Al Khaimah..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] text-xs text-white placeholder:text-[#7D7D87] focus:outline-none focus:border-[#FF6B00]"
                />
                {isSearching && (
                  <Loader2 className="w-3.5 h-3.5 text-[#FF8A00] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                )}
                {suggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-[#16161A] border border-[#2A2A32] rounded-xl shadow-2xl z-[400] overflow-hidden max-h-44 overflow-y-auto">
                    {suggestions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          const key = `${Number(s.lat).toFixed(6)},${Number(s.lng).toFixed(6)}`;
                          skipReverseLabelRef.current = { key, label: s.label };
                          setPickedCoords({ lat: s.lat, lng: s.lng });
                          setAddressLabel(s.label);
                          setSuggestions([]);
                          setSearchText('');
                          mapInstanceRef.current?.setView([s.lat, s.lng], 15);
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-white hover:bg-[#222229] border-b border-[#2A2A32]/50 last:border-none cursor-pointer"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleUseGps}
                disabled={isLocating}
                className="px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] hover:border-[#FF6B00] text-xs font-bold text-[#FF8A00] flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {isLocating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" />
                )}
                <span>GPS</span>
              </button>
            </div>
          )}

          {hasMapKey ? (
            <div className="rounded-2xl overflow-hidden border border-[#2A2A32] bg-[#16161A] relative">
              <div ref={mapContainerRef} className="w-full h-[270px] sm:h-[320px] z-0" />
              <div className="px-3 py-1.5 bg-[#16161A] border-t border-[#2A2A32] text-[10px] text-[#B3B3BD] flex items-center justify-between gap-2">
                <span>Tap map or drag pin to exact villa / building</span>
                <span className="font-mono text-[#FF8A00]">
                  {pickedCoords.lat.toFixed(5)}, {pickedCoords.lng.toFixed(5)}
                </span>
              </div>
            </div>
          ) : (
            <div className="app-card p-4 space-y-3 text-xs">
              <p className="text-[#B3B3BD]">
                Interactive map tiles require <code className="text-[#FF8A00]">VITE_GEOAPIFY_MAP_KEY</code>. You can still use GPS or enter exact coordinates below:
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={pickedCoords.lat}
                  onChange={(e) =>
                    setPickedCoords((p) => ({ ...p, lat: Number(e.target.value) || 0 }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
                  placeholder="Latitude"
                />
                <input
                  type="number"
                  step="any"
                  value={pickedCoords.lng}
                  onChange={(e) =>
                    setPickedCoords((p) => ({ ...p, lng: Number(e.target.value) || 0 }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
                  placeholder="Longitude"
                />
              </div>
              <button
                type="button"
                onClick={handleUseGps}
                disabled={isLocating}
                className="px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] text-xs font-bold text-[#FF8A00] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{isLocating ? 'Detecting GPS...' : 'Use Current GPS Location'}</span>
              </button>
            </div>
          )}

          {addressLabel && (
            <p className="text-[11px] text-[#B3B3BD] bg-[#16161A] px-3 py-2 rounded-xl border border-[#2A2A32] truncate">
              <strong className="text-white">Pin:</strong> {addressLabel}
            </p>
          )}

          {mode === 'customer' && quotePreview && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                quotePreview.withinRange
                  ? 'bg-[#16161A] border-[#2A2A32] text-white'
                  : 'bg-[#E4002B]/15 border-[#E4002B]/50 text-[#FFB0B0]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {!quotePreview.withinRange && <AlertTriangle className="w-4 h-4 text-[#FF8A00] shrink-0" />}
                <span className="truncate">
                  {isQuoting
                    ? 'Calculating road distance...'
                    : quotePreview.withinRange
                      ? `${quotePreview.distanceKm} km (~${quotePreview.durationMinutes} min)${
                          quotePreview.isEstimated ? ' • Est.' : ''
                        }`
                      : `Outside ${maxDeliveryKm} km delivery zone (${quotePreview.distanceKm} km)`}
                </span>
              </div>
              <span className="font-extrabold text-[#FF8A00] shrink-0">
                {quotePreview.withinRange
                  ? quotePreview.isFree
                    ? `FREE (0 ${currency})`
                    : `${quotePreview.deliveryFeeAed} ${currency}`
                  : 'Out of Range'}
              </span>
            </div>
          )}
        </div>

        <div className="bg-[#16161A] px-4 py-3 border-t border-[#2A2A32] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs font-bold text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              isLocating ||
              isResolvingAddress ||
              (mode === 'customer' && (isQuoting || !quotePreview))
            }
            onClick={() =>
              onConfirm({
                lat: pickedCoords.lat,
                lng: pickedCoords.lng,
                label: addressLabel,
                quote: quotePreview,
              })
            }
            className="px-5 py-2 rounded-full text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
            }}
          >
            {isLocating || isResolvingAddress || (mode === 'customer' && isQuoting) ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Resolving Pin...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Confirm Location</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
