import React, { useState } from 'react';
import { MapPin, Store, AlertCircle, MessageCircle } from 'lucide-react';
import { roundCurrency, toSafeNumber } from '../utils/pricing';

export function useCheckoutState(defaultOrderType = 'Delivery') {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderType, setOrderType] = useState(defaultOrderType);
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState({});
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const isDelivery = orderType === 'Delivery';

  const errors = {
    customerName: !customerName.trim() ? 'Customer Name is required' : '',
    customerPhone: !customerPhone.trim() ? 'Phone Number is required' : '',
    address: isDelivery && !address.trim() ? 'Delivery Address is required' : '',
  };

  const isValid = !errors.customerName && !errors.customerPhone && !errors.address;

  const markTouched = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const resetForm = () => {
    setTouched({});
    setAttemptedSubmit(false);
  };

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
    notes,
    setNotes,
    touched,
    attemptedSubmit,
    setAttemptedSubmit,
    markTouched,
    errors,
    isValid,
    isDelivery,
    resetForm,
  };
}

export function OrderCheckoutForm({
  formId,
  checkout,
  subtotal,
  configuredDeliveryFee = 5,
  currency = 'DHS',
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
    notes,
    setNotes,
    touched,
    attemptedSubmit,
    setAttemptedSubmit,
    markTouched,
    errors,
    isValid,
    isDelivery,
  } = checkout;

  const parsedDeliveryFee = Math.max(0, toSafeNumber(configuredDeliveryFee, 5));
  const activeDeliveryFee = isDelivery ? roundCurrency(parsedDeliveryFee) : 0;
  const cleanSubtotal = roundCurrency(toSafeNumber(subtotal, 0));
  const grandTotal = roundCurrency(cleanSubtotal + activeDeliveryFee);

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
      deliveryFee: activeDeliveryFee,
      total: grandTotal,
    });
  };

  return (
    <form id={formId} onSubmit={handleFormSubmit} noValidate className="space-y-3.5">
      {/* Order Type Toggle: Default Delivery */}
      <div className="app-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-white">
            Order Type & Delivery Details
          </span>
          <span className="text-[11px] font-bold text-[#FF8A00]">* Required fields</span>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 bg-[#0B0B0D] rounded-2xl border border-[#2A2A32]">
          {[
            {
              id: 'Delivery',
              icon: MapPin,
              label: `Delivery (+${parsedDeliveryFee} ${currency})`,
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

        {/* Mandatory Delivery Address & Optional Landmark, or Store Pickup Location */}
        {isDelivery ? (
          <div className="space-y-3">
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
            <p className="font-extrabold text-white">
              Pickup at: {storeInfo.nameEn}
            </p>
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
          <span>Delivery Fee ({isDelivery ? 'Delivery' : 'Store Pickup'})</span>
          <span className="font-bold text-white">
            {activeDeliveryFee} {currency}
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
              Fill in required fields (<span className="text-[#E4002B] font-bold">*</span>) to place your order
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
            <span>Place Order / Send on WhatsApp • {grandTotal} {currency}</span>
          </button>
        </div>
      )}
    </form>
  );
}
