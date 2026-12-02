import React, { useState, useRef, useEffect } from 'react';

export function MenuImage({
  src,
  alt,
  eager = false,
  className = '',
  wrapperClassName = '',
}) {
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    setLoaded(Boolean(imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0));
  }, [src]);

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
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  );
}
