import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, CheckCircle2, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { compressImageToDataUrl, sanitizeUrl } from '../../utils/format';

interface CameraPhotoCaptureProps {
  label: string;
  helperText?: string;
  value: string;
  onChange: (dataUrl: string) => void;
  facingMode?: 'user' | 'environment';
  required?: boolean;
  maxDimension?: number;
  maxChars?: number;
}

export const CameraPhotoCapture: React.FC<CameraPhotoCaptureProps> = ({
  label,
  helperText,
  value,
  onChange,
  facingMode = 'environment',
  required = false,
  maxDimension = 600,
  maxChars = 68000,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [compressing, setCompressing] = useState(false);
  const [liveCamOpen, setLiveCamOpen] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const closeLiveCamera = () => {
    stopStream();
    setLiveCamOpen(false);
  };

  useEffect(() => {
    return () => stopStream();
  }, []);

  // Attach active MediaStream reliably once the portal video node mounts
  useEffect(() => {
    if (!liveCamOpen) return;
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (videoEl && stream) {
      videoEl.srcObject = stream;
      void videoEl.play().catch(() => {
        // Ignore autoplay rejection; playsInline + muted handles Android WebView
      });
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLiveCamera();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveCamOpen]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCamError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageToDataUrl(file, maxDimension, 0.78, maxChars);
      onChange(compressed);
    } catch {
      setCamError('Could not process photo. Try taking a clearer image.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const openLiveCamera = async () => {
    setCamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
      });
      streamRef.current = stream;
      setLiveCamOpen(true);
    } catch {
      // Fallback to native file/camera picker if getUserMedia is unavailable
      fileInputRef.current?.click();
    }
  };

  const snapLivePhoto = async () => {
    if (!videoRef.current) return;
    setCompressing(true);
    try {
      const dataUrl = await compressImageToDataUrl(videoRef.current, maxDimension, 0.78, maxChars);
      onChange(dataUrl);
      closeLiveCamera();
    } catch {
      setCamError('Could not capture frame. Please try again.');
    } finally {
      setCompressing(false);
    }
  };

  const safePreview = sanitizeUrl(value);

  const cameraModal =
    liveCamOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={closeLiveCamera}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-sm touch-none"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="dg-slide-up flex w-full max-w-sm max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col overflow-hidden rounded-3xl border border-white/60 bg-white p-4 gap-3 shadow-2xl touch-auto"
            >
              <div className="flex shrink-0 items-center justify-between gap-2">
                <p className="truncate text-sm font-extrabold text-neutral-950">{label}</p>
                <button
                  type="button"
                  aria-label="Close camera"
                  onClick={closeLiveCamera}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-800 hover:bg-neutral-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full max-h-[58dvh] min-h-[240px] w-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => void snapLivePhoto()}
                disabled={compressing}
                className="min-h-[48px] w-full shrink-0 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
              >
                {compressing ? 'Optimizing image...' : 'Capture Photo'}
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-neutral-900">
            {label} {required && <span className="text-rose-600">*</span>}
          </p>
          {helperText && <p className="text-[11px] text-neutral-500 mt-0.5">{helperText}</p>}
        </div>
        {compressing ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 shrink-0">
            <Loader2 className="h-3 w-3 animate-spin" /> Optimizing image...
          </span>
        ) : safePreview ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
            <CheckCircle2 className="h-3 w-3" /> Ready
          </span>
        ) : null}
      </div>

      {safePreview ? (
        <div className="relative overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <img
            src={safePreview}
            alt={label}
            className="h-32 w-full object-cover"
          />
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`Remove ${label}`}
            className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-neutral-950/80 text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture={facingMode}
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void openLiveCamera()}
          disabled={compressing}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-neutral-950 px-3 text-xs font-bold text-white hover:bg-neutral-800 disabled:bg-neutral-300 cursor-pointer"
        >
          {compressing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : safePreview ? (
            <RefreshCw className="h-3.5 w-3.5" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          <span>{compressing ? 'Optimizing...' : safePreview ? 'Retake' : 'Click Photo'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (fileInputRef.current) {
              fileInputRef.current.removeAttribute('capture');
              fileInputRef.current.click();
              window.setTimeout(() => {
                fileInputRef.current?.setAttribute('capture', facingMode);
              }, 400);
            }
          }}
          disabled={compressing}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 text-xs font-bold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Upload</span>
        </button>
      </div>

      {camError && <p className="text-[11px] font-semibold text-rose-700">{camError}</p>}

      {cameraModal}
    </div>
  );
};
