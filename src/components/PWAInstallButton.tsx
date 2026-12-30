import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-neutral-950 text-white font-semibold transition-all hover:bg-neutral-800 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'h-9 px-2.5 sm:px-3 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>
          Install<span className="hidden sm:inline"> App</span>
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white text-neutral-900 font-semibold transition-all hover:bg-neutral-50 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'h-9 px-2.5 sm:px-3 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
          }`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>Install</span>
        </button>

        {showIOSGuide &&
          typeof document !== 'undefined' &&
          createPortal(
            <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-3xl border border-white/60 bg-white p-6 shadow-2xl dg-slide-up">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-lg font-bold text-neutral-950">Install DukanGo</h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-neutral-600">
                  Add DukanGo to your iPhone or iPad home screen for quick one-tap access.
                </p>
                <ol className="mt-4 space-y-2.5 text-sm text-neutral-800">
                  <li className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold">1</span>
                    <span className="flex items-center gap-1.5">
                      Tap <Share className="h-4 w-4 text-orange-700" /> <strong>Share</strong> in Safari
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold">2</span>
                    <span>Choose <strong>Add to Home Screen</strong></span>
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-6 min-h-[46px] w-full rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] cursor-pointer"
                >
                  Got it
                </button>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return null;
};
