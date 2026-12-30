import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useToast } from '../context/ToastContext';

export const ToastBar: React.FC = () => {
  const { toast } = useToast();
  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed top-[calc(4rem+env(safe-area-inset-top,0px))] left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 justify-center">
      <div
        role="status"
        className={`dg-pop flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-xl ${
          toast.tone === 'success'
            ? 'bg-neutral-950 text-white'
            : toast.tone === 'error'
              ? 'bg-rose-700 text-white'
              : 'bg-neutral-900 text-white'
        }`}
      >
        {toast.tone === 'success' ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        ) : toast.tone === 'error' ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-200" />
        ) : (
          <Info className="h-4 w-4 shrink-0 text-orange-400" />
        )}
        <span>{toast.text}</span>
      </div>
    </div>
  );
};
