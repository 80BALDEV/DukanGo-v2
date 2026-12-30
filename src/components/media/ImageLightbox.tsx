import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ImageLightboxProps {
  src: string | null;
  title?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, title, onClose }) => {
  if (!src || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-sm touch-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative flex w-full max-w-2xl max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col overflow-hidden rounded-3xl bg-white p-3 shadow-2xl touch-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex shrink-0 items-center justify-between px-2 pt-1">
          <p className="text-sm font-bold text-neutral-950 truncate">{title || 'Document Photo'}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-800 hover:bg-neutral-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <img
          src={src}
          alt={title || 'Document Photo'}
          referrerPolicy="no-referrer"
          className="min-h-0 flex-1 max-h-[75dvh] w-full rounded-2xl object-contain bg-neutral-950"
        />
      </div>
    </div>,
    document.body
  );
};
