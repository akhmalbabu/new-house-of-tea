import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Upload,
  X,
  Calendar,
  Sparkles,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react';
import {
  MAX_OFFER_IMAGE_LENGTH,
  getOfferImageUrl,
  getSpecialOfferStatus,
  getTodayUAE,
  normalizeOfferNumber,
} from '../utils/specialOffers';
import { roundCurrency, toSafeNumber } from '../utils/pricing';

const BADGE_PRESETS = ['Weekend Special', 'Today Only', 'Combo Deal', 'Limited Offer'];

function statusBadgeStyle(code) {
  switch (code) {
    case 'live':
      return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40';
    case 'scheduled':
      return 'bg-sky-500/20 text-sky-300 border border-sky-500/40';
    case 'expired':
      return 'bg-[#E4002B]/20 text-[#FF8A00] border border-[#E4002B]/40';
    case 'out_of_stock':
      return 'bg-amber-500/20 text-amber-300 border border-amber-500/40';
    default:
      return 'bg-[#222229] text-[#B3B3BD] border border-[#2A2A32]';
  }
}

export function AdminSpecialOffersTab({
  specialOffers = [],
  specialOffersError = '',
  onCreateOffer,
  onUpdateOffer,
  onDeleteOffer,
  currency = 'AED',
  brandColor = '#E4002B',
  notify,
}) {
  const todayUAE = useMemo(() => getTodayUAE(), []);
  const [editingOffer, setEditingOffer] = useState(null);
  const [isNewOffer, setIsNewOffer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [formError, setFormError] = useState('');
  const uploadSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const openNewOfferModal = () => {
    const nextIdx = specialOffers.length + 1;
    uploadSeqRef.current += 1;
    setIsProcessingImage(false);
    setFormError('');
    setEditingOffer({
      offerNumber: `SP${String(nextIdx).padStart(2, '0')}`,
      titleEn: '',
      titleAr: '',
      description: '',
      price: '',
      originalPrice: '',
      image: '',
      badge: 'Weekend Special',
      startDate: todayUAE,
      endDate: todayUAE,
      active: true,
      inStock: true,
    });
    setIsNewOffer(true);
  };

  const openEditOfferModal = (offer) => {
    uploadSeqRef.current += 1;
    setIsProcessingImage(false);
    setFormError('');
    setEditingOffer({
      ...offer,
      offerNumber: normalizeOfferNumber(offer.offerNumber),
      originalPrice: offer.originalPrice || '',
    });
    setIsNewOffer(false);
  };

  // Compress uploaded 1:1 poster image cleanly to fit Firestore rules & doc limits.
  const handlePosterUpload = (e) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const seq = ++uploadSeqRef.current;
    setIsProcessingImage(true);
    setFormError('');

    const reader = new FileReader();
    reader.onerror = () => {
      if (!isMountedRef.current || uploadSeqRef.current !== seq) return;
      setIsProcessingImage(false);
      setFormError('Could not read the selected image file. Please try another photo.');
    };
    reader.onload = () => {
      if (!isMountedRef.current || uploadSeqRef.current !== seq) return;
      if (typeof reader.result !== 'string') {
        setIsProcessingImage(false);
        return;
      }
      const img = new Image();
      img.onerror = () => {
        if (!isMountedRef.current || uploadSeqRef.current !== seq) return;
        setIsProcessingImage(false);
        setFormError('Selected file could not be decoded as an image.');
      };
      img.onload = () => {
        if (!isMountedRef.current || uploadSeqRef.current !== seq) return;
        const attempts = [
          [800, 0.82],
          [800, 0.7],
          [640, 0.68],
          [512, 0.62],
          [420, 0.56],
        ];
        const largest = Math.max(img.width, img.height);
        let compressed = '';

        for (const [maxSide, quality] of attempts) {
          const scale = largest > maxSide ? maxSide / largest : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          compressed = canvas.toDataURL('image/jpeg', quality);
          if (compressed.length <= 450_000) {
            break;
          }
        }

        if (!compressed && reader.result.length <= MAX_OFFER_IMAGE_LENGTH) {
          compressed = reader.result;
        }

        if (!compressed || compressed.length > MAX_OFFER_IMAGE_LENGTH) {
          setIsProcessingImage(false);
          setFormError(
            'Image exceeds Firestore 480 KB limit even after compression. Please use a smaller photo or image URL.'
          );
          return;
        }

        setEditingOffer((p) => (p ? { ...p, image: compressed, updatedAt: '' } : p));
        setIsProcessingImage(false);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const setWeekendDates = () => {
    // Quick Fri-Sun weekend helper anchored around current date
    const now = new Date(`${todayUAE}T12:00:00Z`);
    const day = now.getUTCDay(); // 0 Sun .. 6 Sat
    const diffToFri = day === 0 ? -2 : day <= 5 ? 5 - day : -1;
    const fri = new Date(now.getTime() + diffToFri * 86400000);
    const sun = new Date(fri.getTime() + 2 * 86400000);
    setEditingOffer((p) => ({
      ...p,
      startDate: fri.toISOString().slice(0, 10),
      endDate: sun.toISOString().slice(0, 10),
      badge: 'Weekend Special',
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!editingOffer || isSaving || isProcessingImage) return;

    if (!editingOffer.titleEn?.trim()) {
      setFormError('Enter an English offer title.');
      return;
    }
    if (!editingOffer.startDate || !editingOffer.endDate) {
      setFormError('Select both Start Date and End Date.');
      return;
    }
    if (editingOffer.endDate < editingOffer.startDate) {
      setFormError('End Date cannot be earlier than Start Date.');
      return;
    }
    const deal = roundCurrency(toSafeNumber(editingOffer.price, -1));
    if (deal < 0) {
      setFormError('Enter a valid Special Offer Price.');
      return;
    }
    const cleanImg = String(editingOffer.image || '').trim();
    if (cleanImg.length > MAX_OFFER_IMAGE_LENGTH) {
      setFormError('Poster image exceeds 480 KB Firestore limit. Upload a smaller image or URL.');
      return;
    }

    setFormError('');
    setIsSaving(true);
    try {
      const payload = { ...editingOffer, image: cleanImg };
      const res = isNewOffer
        ? await onCreateOffer(payload)
        : await onUpdateOffer(editingOffer.id, payload);
      if (!res?.ok) {
        const msg = res?.error || 'Could not save special offer.';
        setFormError(msg);
        notify(msg);
        return;
      }
      notify(
        isNewOffer
          ? `Special Offer ${normalizeOfferNumber(editingOffer.offerNumber)} created`
          : `Updated ${normalizeOfferNumber(editingOffer.offerNumber)}`
      );
      setEditingOffer(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {specialOffersError && (
        <div className="app-card p-3.5 border border-[#FF6B00]/50 bg-[#FF6B00]/10 text-xs text-[#FFD199] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#FF8A00] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-extrabold text-white">Firestore `specialOffers` Notice</p>
            <p>{specialOffersError}</p>
            <p className="text-[11px] text-[#B3B3BD]">
              Ensure your Firestore Security Rules allow public read and Admin write on `specialOffers/{'{offerId}'}`.
            </p>
          </div>
        </div>
      )}

      <div className="app-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#FF8A00]" />
            <span>Special Offers (1:1 Daily &amp; Weekend Combos)</span>
          </h2>
          <p className="text-xs text-[#B3B3BD]">
            Appears in full 1:1 square cards right above Categories when active for today ({todayUAE}, UAE time). Expired offers auto-hide.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewOfferModal}
          className="px-4 py-2.5 rounded-full text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          style={{
            background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
          }}
        >
          <Plus className="w-4 h-4" />
          <span>Add Special Offer</span>
        </button>
      </div>

      {specialOffers.length === 0 ? (
        <div className="app-card p-8 text-center space-y-2">
          <Sparkles className="w-8 h-8 mx-auto text-[#FF8A00]/70" />
          <p className="text-sm font-extrabold text-white">No special offers added yet</p>
          <p className="text-xs text-[#B3B3BD] max-w-md mx-auto">
            Create a 1:1 daily deal or weekend combo poster (`SP01`, `SP02`). The Special Offers showcase hides automatically whenever there are no active offers for today.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {specialOffers.map((offer) => {
            const status = getSpecialOfferStatus(offer, todayUAE);
            const offerNum = normalizeOfferNumber(offer.offerNumber);
            const deal = roundCurrency(toSafeNumber(offer.price, 0));
            const orig = roundCurrency(toSafeNumber(offer.originalPrice, 0));

            return (
              <div key={offer.id} className="app-card p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="relative w-full aspect-square rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] overflow-hidden">
                    {offer.image ? (
                      <img
                        src={getOfferImageUrl(offer.image, offer.updatedAt || offer.createdAt)}
                        alt={offer.titleEn}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#7D7D87]">
                        No Poster Image
                      </div>
                    )}
                    <span
                      className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-lg text-white text-[11px] font-extrabold"
                      style={{
                        background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                      }}
                    >
                      {offerNum}
                    </span>
                    <span
                      className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${statusBadgeStyle(
                        status.code
                      )}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold text-[#FF8A00] uppercase">
                        {offer.badge || 'Special Offer'}
                      </span>
                      <span className="text-[10px] font-mono text-[#B3B3BD]">
                        {offer.startDate} → {offer.endDate}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-white truncate">
                      {offer.titleEn}
                    </h3>
                    {offer.titleAr && (
                      <p className="font-arabic text-xs text-[#B3B3BD] truncate">
                        {offer.titleAr}
                      </p>
                    )}
                    {offer.description && (
                      <p className="text-xs text-[#B3B3BD] line-clamp-2">{offer.description}</p>
                    )}
                    <div className="flex items-baseline gap-2 pt-1">
                      <span className="text-base font-extrabold text-[#FF8A00]">
                        {deal} {currency}
                      </span>
                      {orig > deal && (
                        <span className="text-xs text-[#8E8E99] line-through font-bold">
                          {orig} {currency}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2.5 border-t border-[#2A2A32]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await onUpdateOffer(offer.id, { active: !offer.active });
                        notify(
                          res?.ok
                            ? `${offerNum} ${offer.active ? 'hidden' : 'activated'}`
                            : res?.error
                        );
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 border cursor-pointer ${
                        offer.active
                          ? 'bg-[#0B0B0D] text-white border-[#2A2A32]'
                          : 'bg-[#222229] text-[#B3B3BD] border-[#2A2A32]'
                      }`}
                    >
                      {offer.active ? (
                        <>
                          <Eye className="w-3 h-3 text-[#FF8A00]" />
                          <span>Active</span>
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
                      onClick={async () => {
                        const res = await onUpdateOffer(offer.id, { inStock: !offer.inStock });
                        notify(
                          res?.ok
                            ? `${offerNum} marked ${offer.inStock ? 'Out of Stock' : 'In Stock'}`
                            : res?.error
                        );
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${
                        offer.inStock
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-[#E4002B]/20 text-[#FF8A00] border border-[#E4002B]/40'
                      }`}
                    >
                      {offer.inStock ? 'In Stock' : 'Out'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditOfferModal(offer)}
                      className="px-3 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] hover:border-[#FF6B00] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3 text-[#FF8A00]" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await onDeleteOffer(offer.id);
                        notify(res?.ok ? `Deleted ${offerNum}` : res?.error);
                      }}
                      className="p-1.5 rounded-full bg-[#E4002B]/15 text-[#E4002B] cursor-pointer"
                      aria-label="Delete special offer"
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

      {/* Create / Edit Special Offer Modal */}
      {editingOffer && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingOffer(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#16161A] border border-[#2A2A32] text-white w-full max-w-[580px] rounded-t-[24px] sm:rounded-[24px] max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-slide-up"
          >
            <div className="px-5 py-4 border-b border-[#2A2A32] flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                {isNewOffer
                  ? 'Add New 1:1 Special Offer'
                  : `Edit ${normalizeOfferNumber(editingOffer.offerNumber)}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOffer(null)}
                className="w-8 h-8 rounded-full bg-[#0B0B0D] border border-[#2A2A32] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">
                    Offer Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="SP01"
                    value={editingOffer.offerNumber}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, offerNumber: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-[#FF8A00] font-extrabold uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#B3B3BD] mb-1">Badge Text</label>
                  <input
                    type="text"
                    placeholder="e.g. Weekend Special, Today Only"
                    value={editingOffer.badge}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, badge: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {BADGE_PRESETS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setEditingOffer((p) => ({ ...p, badge: b }))}
                        className="px-2 py-0.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-[10px] text-[#B3B3BD] hover:text-white cursor-pointer"
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">
                    Title (English) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Weekend Family Bucket Combo"
                    value={editingOffer.titleEn}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, titleEn: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">
                    Title (Arabic / Malayalam)
                  </label>
                  <input
                    type="text"
                    placeholder="وجبة نهاية الأسبوع / സ്പെഷ്യൽ കോംബോ"
                    value={editingOffer.titleAr}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, titleAr: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white font-arabic"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#B3B3BD] mb-1">
                  Combo Description / Included Items
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. 1 Zinker Burger + 1 Crispy Chicken + Fries + Pepsi"
                  value={editingOffer.description}
                  onChange={(e) =>
                    setEditingOffer((p) => ({ ...p, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">
                    Special Offer Price ({currency}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    placeholder="25"
                    value={editingOffer.price}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, price: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] font-extrabold text-[#FF8A00]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#B3B3BD] mb-1">
                    Original Price (Optional Strikethrough)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="35"
                    value={editingOffer.originalPrice}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, originalPrice: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] text-[#B3B3BD]"
                  />
                </div>
              </div>

              {/* Start Date & End Date Schedule */}
              <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-white flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#FF8A00]" />
                    <span>Offer Validity Dates (UAE Time)</span>
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingOffer((p) => ({
                          ...p,
                          startDate: todayUAE,
                          endDate: todayUAE,
                          badge: 'Today Only',
                        }))
                      }
                      className="px-2.5 py-1 rounded-full bg-[#16161A] border border-[#2A2A32] text-[10px] font-bold text-[#FF8A00] cursor-pointer"
                    >
                      Today Only
                    </button>
                    <button
                      type="button"
                      onClick={setWeekendDates}
                      className="px-2.5 py-1 rounded-full bg-[#16161A] border border-[#2A2A32] text-[10px] font-bold text-white cursor-pointer"
                    >
                      This Weekend
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#B3B3BD] mb-1">
                      Start Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={editingOffer.startDate}
                      onChange={(e) =>
                        setEditingOffer((p) => ({ ...p, startDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#B3B3BD] mb-1">
                      End Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={editingOffer.endDate}
                      onChange={(e) =>
                        setEditingOffer((p) => ({ ...p, endDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] text-white"
                    />
                  </div>
                </div>
              </div>

              {/* 1:1 Square Poster Image Upload & Live Aspect-Square Preview */}
              <div className="p-3 rounded-2xl bg-[#0B0B0D] border border-[#2A2A32] space-y-2.5">
                <span className="block font-extrabold text-white">
                  1:1 Square Offer Poster Image
                </span>
                <div className="flex flex-col sm:flex-row items-start gap-3">
                  <div className="w-32 aspect-square rounded-xl bg-[#16161A] border border-[#2A2A32] overflow-hidden shrink-0 flex items-center justify-center">
                    {editingOffer.image ? (
                      <img
                        src={getOfferImageUrl(
                          editingOffer.image,
                          editingOffer.updatedAt || editingOffer.createdAt
                        )}
                        alt="1:1 poster preview"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-[#7D7D87] text-center px-2">
                        1:1 Preview
                      </span>
                    )}
                  </div>
                  <div className="flex-1 w-full space-y-2">
                    <input
                      type="text"
                      placeholder="Paste poster image URL or upload 1:1 square file..."
                      value={editingOffer.image}
                      onChange={(e) =>
                        setEditingOffer((p) => ({ ...p, image: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#16161A] border border-[#2A2A32] text-white"
                    />
                    <label className="px-3 py-1.5 rounded-full bg-[#16161A] border border-[#2A2A32] hover:border-[#FF6B00] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#FF8A00]" />
                      <span>
                        {isProcessingImage ? 'Compressing Photo...' : 'Upload 1:1 Poster Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handlePosterUpload}
                      />
                    </label>
                    <p className="text-[10px] text-[#B3B3BD]">
                      Displayed cleanly inside a full 1:1 (`aspect-square`) card with zero cropping.
                    </p>
                  </div>
                </div>
              </div>

              {/* Active / In Stock Switches */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex items-center justify-between p-3 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] cursor-pointer">
                  <span className="font-bold text-white">Active on Storefront</span>
                  <input
                    type="checkbox"
                    checked={Boolean(editingOffer.active)}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, active: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#FF6B00] cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between p-3 rounded-xl bg-[#0B0B0D] border border-[#2A2A32] cursor-pointer">
                  <span className="font-bold text-white">In Stock</span>
                  <input
                    type="checkbox"
                    checked={Boolean(editingOffer.inStock)}
                    onChange={(e) =>
                      setEditingOffer((p) => ({ ...p, inStock: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-500 cursor-pointer"
                  />
                </label>
              </div>

              {formError && (
                <p className="text-[11px] font-bold text-[#FF8A00] bg-[#E4002B]/20 border border-[#E4002B]/40 px-3 py-2 rounded-xl">
                  {formError}
                </p>
              )}
            </div>

            <div className="px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)] border-t border-[#2A2A32] flex justify-end gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setEditingOffer(null)}
                className="px-5 py-2.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || isProcessingImage}
                className="px-6 py-2.5 rounded-full text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${brandColor}, #FF6B00)`,
                }}
              >
                {isProcessingImage
                  ? 'Processing Photo...'
                  : isSaving
                    ? 'Saving...'
                    : isNewOffer
                      ? 'Publish Special Offer'
                      : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
