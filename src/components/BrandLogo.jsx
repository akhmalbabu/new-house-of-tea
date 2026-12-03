import React from 'react';

export function BrandLogo({
  compact = false,
  storeName = 'New House of Tea Cafeteria',
  nameAr = 'كافتيريا نيو هوس اوف تي',
}) {
  const isArabicSubtitle = /[\u0600-\u06FF]/.test(nameAr || '');

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/95 p-1 flex items-center justify-center shadow-lg border border-white/20 overflow-hidden">
        <img
          src="/logo.webp"
          alt="HFC - New House of Tea Cafeteria"
          className="w-full h-full object-contain"
        />
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5 flex-wrap">
            {storeName ? (
              <span className="font-extrabold text-[15px] tracking-tight text-white truncate">
                {storeName}
              </span>
            ) : (
              <span className="inline-block h-4 w-36 sm:w-44 rounded-full bg-[#222229] animate-pulse" />
            )}
          </div>
          {nameAr ? (
            <p
              dir={isArabicSubtitle ? 'rtl' : 'ltr'}
              className={`${isArabicSubtitle ? 'font-arabic text-right' : ''} text-[12px] font-bold truncate text-[#FF8A00]`}
            >
              {nameAr}
            </p>
          ) : !storeName ? (
            <span className="inline-block h-3 w-28 rounded-full bg-[#222229] animate-pulse mt-1" />
          ) : null}
        </div>
      )}
    </div>
  );
}
