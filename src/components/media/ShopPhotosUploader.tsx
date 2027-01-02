import React, { useState } from 'react';
import { AlertTriangle, Camera, Trash2 } from 'lucide-react';
import { fingerprintPhotoData, SHOP_PHOTO_ANGLE_SLOTS } from '../../utils/accountHelpers';
import { CameraPhotoCapture } from './CameraPhotoCapture';

interface ShopPhotosUploaderProps {
  photos: string[];
  onChange: (nextPhotos: string[]) => void;
  title?: string;
}

export const ShopPhotosUploader: React.FC<ShopPhotosUploaderProps> = ({
  photos,
  onChange,
  title = 'Shop Exterior & Interior Photos (3–4 Angles)',
}) => {
  const [dupWarning, setDupWarning] = useState<string | null>(null);

  const slots = [0, 1, 2, 3].map((idx) => photos[idx] || '');

  const handleSlotChange = (idx: number, dataUrl: string) => {
    setDupWarning(null);
    if (!dataUrl) {
      const next = [...slots];
      next[idx] = '';
      onChange(next.filter(Boolean));
      return;
    }

    const incomingFp = fingerprintPhotoData(dataUrl);
    const duplicateIdx = slots.findIndex(
      (existing, otherIdx) =>
        otherIdx !== idx && existing && fingerprintPhotoData(existing) === incomingFp
    );
    if (duplicateIdx !== -1) {
      setDupWarning(
        `Duplicate photo blocked — that looks identical to "${SHOP_PHOTO_ANGLE_SLOTS[duplicateIdx].label}". Please upload a different angle of your shop.`
      );
      return;
    }

    const next = [...slots];
    next[idx] = dataUrl;
    onChange(next);
  };

  const filledCount = slots.filter(Boolean).length;

  return (
    <div className="space-y-3 rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#0f1412] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
            <Camera className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold text-neutral-900 dark:text-zinc-100">{title}</p>
            <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
              Upload 3–4 clear photos from different angles (not duplicate photos) so riders can easily find your shop.
            </p>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
            filledCount >= 3
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
          }`}
        >
          {filledCount}/4 uploaded {filledCount < 3 ? '· min 3' : ''}
        </span>
      </div>

      {dupWarning && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{dupWarning}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SHOP_PHOTO_ANGLE_SLOTS.map((slot, idx) => (
          <div key={slot.key} className="relative space-y-1">
            <CameraPhotoCapture
              label={`${idx + 1}. ${slot.label}`}
              helperText={slot.required ? 'Required angle · WebP compressed' : 'Optional angle · WebP compressed'}
              value={slots[idx]}
              onChange={(url) => handleSlotChange(idx, url)}
              facingMode="environment"
              required={slot.required && idx === 0 && !slots[idx]}
              maxDimension={720}
              maxChars={60000}
            />
            {slots[idx] && idx > 0 && (
              <button
                type="button"
                onClick={() => handleSlotChange(idx, '')}
                aria-label={`Remove ${slot.label}`}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Remove photo
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
