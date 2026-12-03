import React, { useState, useRef, useEffect } from 'react';
import { UtensilsCrossed } from 'lucide-react';

export function MenuImage({
  src,
  alt,
  eager = false,
  className = '',
  wrapperClassName = '',
}) {
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    setHasError(false);
    setLoaded(Boolean(imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0));
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className={`relative overflow-hidden bg-neutral-900 flex items-center justify-center text-[#7D7D87] ${wrapperClassName}`}
        aria-label={alt}
      >
        <UtensilsCrossed className="w-6 h-6 opacity-60" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-neutral-900 ${wrapperClassName}`}>
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setHasError(true)}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  );
}
