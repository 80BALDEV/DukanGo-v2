import React from 'react';
import { Capacitor } from '@capacitor/core';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../firebase/AuthContext';
import { DukanGoLogo } from '../DukanGoLogo';

interface AdminAuthCardProps {
  isDark: boolean;
}

export const AdminAuthCard: React.FC<AdminAuthCardProps> = ({ isDark }) => {
  const { signInWithGoogle, signingIn, authError } = useAuth();

  return (
    <div className={isDark ? 'dark' : ''}>
      <div className="dg-admin-canvas relative flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden px-4 py-8 pt-safe pb-safe pl-safe pr-safe text-slate-900 dark:text-white">
        {/* Subtle ambient accent orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed -top-28 -left-24 h-80 w-80 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: 'var(--dg-accent)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed -bottom-24 -right-24 h-96 w-96 rounded-full opacity-15 blur-3xl"
          style={{ backgroundColor: 'var(--dg-accent-mid)' }}
        />

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="dg-admin-glass relative z-10 mx-auto my-auto w-full max-w-md rounded-3xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-center gap-3.5">
            <div className="relative rounded-2xl p-0.5">
              <DukanGoLogo size="lg" variant="admin" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Dukan<span className="dg-admin-accent-text">Go</span>
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Admin Console · Rewari
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Authorized Admin Sign-In
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-[#94A3B8]">
              Sign in exclusively with your authorized Google account to manage live Rewari orders, KYC approvals, riders, shops, and payout configs.
            </p>
          </div>

          {/* Admin Auth: Google Account Sign-In Only */}
          <div className="space-y-3">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="dg-admin-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-sm font-bold transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1H12v2.9h5.35c-.25 1.35-1.05 2.5-2.25 3.25v2.7h3.65c2.15-1.95 3.4-4.85 3.4-8.25 0-.55-.05-1.1-.15-1.6z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.82"
                  d="M12 22c3.05 0 5.6-1 7.45-2.7l-3.65-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-1.95-6.3-4.6H1.9v2.85C3.75 19.65 7.55 22 12 22z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.65"
                  d="M5.7 13.1c-.2-.65-.35-1.35-.35-2.1s.15-1.45.35-2.1V6.05H1.9C1.15 7.55.7 9.25.7 11s.45 3.45 1.2 4.95l3.8-2.85z"
                />
                <path
                  fill="currentColor"
                  fillOpacity="0.9"
                  d="M12 4.3c1.65 0 3.15.55 4.3 1.65l3.25-3.25C17.55.9 15 0 12 0 7.55 0 3.75 2.35 1.9 6.05L5.7 8.9C6.6 6.25 9.1 4.3 12 4.3z"
                />
              </svg>
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>

            <div className="flex items-center justify-center gap-2 text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
              <span>
                {Capacitor.isNativePlatform()
                  ? 'Native Google Sign-In · Authorized admin only'
                  : 'Google Sign-In only · Authorized admin only'}
              </span>
            </div>
          </div>

          {authError && (
            <p
              role="alert"
              className="rounded-2xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200 leading-relaxed"
            >
              {authError}
            </p>
          )}

          <p className="text-center text-[10px] leading-snug text-slate-400 dark:text-slate-500">
            Rewari, Haryana · Prepaid-Only Platform (₹ INR) · Admin Google Access Only
          </p>
        </motion.div>
      </div>
    </div>
  );
};
