import React from 'react';

export function BrandLogo({
  compact = false,
  brandColor = '#E4002B',
  storeName = 'New House of Tea Cafeteria',
  nameAr = 'كافتيريا نيو هوس اوف تي',
}) {
  const isArabicSubtitle = /[\u0600-\u06FF]/.test(nameAr || '');

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className="shrink-0 w-10 h-10 rounded-2xl flex items-center justify-center shadow-lg border border-white/10"
        style={{
          background: `linear-gradient(135deg, ${brandColor} 0%, #FF6B00 100%)`,
        }}
      >
        <svg viewBox="0 0 40 40" className="w-6 h-6 text-white" fill="none">
          <path
            d="M17.5 14C17.5 11.2 21 10.2 20.2 6.5C22.8 8.8 23.2 11.4 20.6 14"
            stroke="#FFD166"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M22.5 14C22.5 12 24.8 11.2 24.4 8.5C26 10.2 26.2 12.2 24.4 14"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M11 17.5H29L27 30.2C26.7 32 25.2 33.2 23.4 33.2H16.6C14.8 33.2 13.3 32 13 30.2L11 17.5Z"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M29 19.5H31.2C32.7 19.5 33.8 20.7 33.8 22.2C33.8 23.7 32.7 24.8 31.2 24.8H28.3"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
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
