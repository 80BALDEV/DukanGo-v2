import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { SHOP_PHOTO_ANGLE_SLOTS } from '../../utils/accountHelpers';

interface ShopPhotosGalleryModalProps {
  open: boolean;
  shopName: string;
  photos: string[];
  initialIndex?: number;
  onClose: () => void;
}

export const ShopPhotosGalleryModal: React.FC<ShopPhotosGalleryModalProps> = ({
  open,
  shopName,
  photos,
  initialIndex = 0,
  onClose,
}) => {
  const cleanPhotos = photos.filter((p) => typeof p === 'string' && p.trim().length > 0);
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    if (open) {
      setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, cleanPhotos.length - 1)));
    }
  }, [open, initialIndex, cleanPhotos.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && cleanPhotos.length > 1) {
        setIndex((prev) => (prev + 1) % cleanPhotos.length);
      }
      if (e.key === 'ArrowLeft' && cleanPhotos.length > 1) {
        setIndex((prev) => (prev - 1 + cleanPhotos.length) % cleanPhotos.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, cleanPhotos.length]);

  if (!open || cleanPhotos.length === 0) return null;

  const currentUrl = cleanPhotos[index] || cleanPhotos[0];
  const angleLabel = SHOP_PHOTO_ANGLE_SLOTS[index]?.label || `Angle ${index + 1}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-black/92 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${shopName} photos`}
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{shopName}</p>
          <p className="text-xs text-white/70">
            {angleLabel} · {index + 1} of {cleanPhotos.length}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close gallery"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div
        className="relative flex flex-1 items-center justify-center p-4"
        onClick={(e) => e.stopPropagation()}
      >
        {cleanPhotos.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev - 1 + cleanPhotos.length) % cleanPhotos.length)}
            aria-label="Previous photo"
            className="absolute left-3 sm:left-6 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white border border-white/20 hover:bg-black/80 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <img
          src={currentUrl}
          alt={`${shopName} - ${angleLabel}`}
          className="max-h-[72dvh] max-w-full rounded-2xl object-contain shadow-2xl"
        />

        {cleanPhotos.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev + 1) % cleanPhotos.length)}
            aria-label="Next photo"
            className="absolute right-3 sm:right-6 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white border border-white/20 hover:bg-black/80 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {cleanPhotos.length > 1 && (
        <div
          className="flex items-center justify-center gap-2 border-t border-white/10 px-4 py-3 overflow-x-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {cleanPhotos.map((url, i) => (
            <button
              key={`${i}-${url.slice(0, 24)}`}
              type="button"
              onClick={() => setIndex(i)}
              className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition cursor-pointer ${
                i === index ? 'border-emerald-400 scale-105' : 'border-white/20 opacity-65 hover:opacity-100'
              }`}
            >
              <img src={url} alt={`Thumb ${i + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
};
