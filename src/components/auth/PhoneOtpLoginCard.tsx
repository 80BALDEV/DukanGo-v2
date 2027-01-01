import React, { useEffect, useId, useState } from 'react';
import { Bike, KeyRound, Phone, ShieldCheck, ShoppingBag, Store } from 'lucide-react';
import { useAuth } from '../../firebase/AuthContext';
import { DukanGoLogo } from '../DukanGoLogo';
import { PolicyLinksRow } from '../PolicyLinksRow';
import { PWAInstallButton } from '../PWAInstallButton';
import { resolvePolicySlug } from '../../pages/PoliciesPage';
import { PermissionGateCard } from './PermissionGateCard';

export type PortalBrandKind = 'customer' | 'shopkeeper' | 'rider' | 'admin';

const PORTAL_META: Record<
  PortalBrandKind,
  {
    brandTitle: string;
    subtitle: string;
    bullets: string[];
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }
> = {
  customer: {
    brandTitle: 'DukanGo',
    subtitle: 'Enter your mobile number to receive a 6-digit SMS OTP and start ordering from Rewari shops.',
    bullets: [
      'Returning customer? Your saved profile, selfie & Rewari address load instantly.',
      '100% Prepaid via UPI or QR — riders never collect cash.',
      'Dual-OTP protection (Pickup OTP + Drop OTP) on every delivery.',
    ],
    icon: ShoppingBag,
    accent: 'bg-orange-600 text-white',
  },
  shopkeeper: {
    brandTitle: 'DukanGo Partner',
    subtitle: 'Login with your mobile number OTP to manage your shop, live prepaid orders, and KYC.',
    bullets: [
      'Returning shop? Your storefront, KYC & stock load automatically.',
      'New shopkeeper? Click selfie, shop banner, Aadhaar, PAN & license photos.',
      'Instant unlock as soon as Admin approves your shop.',
    ],
    icon: Store,
    accent: 'bg-neutral-950 text-white',
  },
  rider: {
    brandTitle: 'DukanGo Rider',
    subtitle: 'Login with your mobile number OTP to accept nearby prepaid Rewari delivery trips.',
    bullets: [
      'Returning rider? Your profile, bike details & earnings load automatically.',
      'New rider? Upload Aadhaar, PAN, Driving License, Bike RC & live selfie.',
      'Zero cash handling — every delivery is 100% prepaid online.',
    ],
    icon: Bike,
    accent: 'bg-emerald-700 text-white',
  },
  admin: {
    brandTitle: 'DukanGo Admin',
    subtitle: 'Real-time platform operations console for approvals, live tracking, riders & payouts.',
    bullets: [
      'Restricted strictly to authorized administrator accounts.',
      'Monitor live online/closed shops, riders on the way & all customer orders.',
      'Inspect KYC photos (Aadhaar, PAN, License, RC) and approve in real time.',
    ],
    icon: ShieldCheck,
    accent: 'bg-neutral-950 text-white',
  },
};

interface PhoneOtpLoginCardProps {
  portal: PortalBrandKind;
  allowAdminGoogleFallback?: boolean;
}

export const PhoneOtpLoginCard: React.FC<PhoneOtpLoginCardProps> = ({
  portal,
  allowAdminGoogleFallback = false,
}) => {
  const {
    sendPhoneOtp,
    verifyPhoneOtp,
    resetPhoneOtp,
    clearAuthError,
    signInWithGoogle,
    signingIn,
    authError,
    otpSent,
    otpPhone,
  } = useAuth();

  const isPublicPolicyPath =
    typeof window !== 'undefined' && resolvePolicySlug(window.location.pathname) !== null;
  const permKey = `dukango_perm_onboarding_${portal}_v1`;
  const [showPermissions, setShowPermissions] = useState<boolean>(() => {
    if (portal === 'admin' || isPublicPolicyPath) return false;
    try {
      return localStorage.getItem(permKey) !== 'done';
    } catch {
      return true;
    }
  });

  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const reactId = useId();
  const recaptchaId = `recaptcha-${portal}-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const meta = PORTAL_META[portal];

  // Resend timer countdown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  // WebOTP API auto-read SMS OTP on supported Android Chrome browsers
  useEffect(() => {
    if (!otpSent || typeof navigator === 'undefined' || !('OTPCredential' in window)) return;
    const ac = new AbortController();
    const creds = navigator.credentials as unknown as {
      get: (opts: { otp: { transport: string[] }; signal: AbortSignal }) => Promise<{ code?: string } | null>;
    };
    creds
      .get({
        otp: { transport: ['sms'] },
        signal: ac.signal,
      })
      .then((res) => {
        if (res?.code) {
          setOtpInput(res.code.replace(/\D/g, '').slice(0, 6));
        }
      })
      .catch(() => {
        // Silent fallback to manual OTP input
      });

    return () => {
      ac.abort();
    };
  }, [otpSent]);

  const handlePermissionsDone = () => {
    try {
      localStorage.setItem(permKey, 'done');
    } catch {
      // Ignore storage failures
    }
    setShowPermissions(false);
  };

  if (showPermissions && !isPublicPolicyPath) {
    return <PermissionGateCard portal={portal} onComplete={handlePermissionsDone} />;
  }

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await sendPhoneOtp(phoneInput, recaptchaId);
    if (ok) {
      setResendCooldown(30);
      setOtpInput('');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyPhoneOtp(otpInput);
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-gradient-to-b from-[#f9f2e8]/70 via-neutral-50 to-white px-3.5 py-6 sm:px-4 sm:py-10 pt-safe pb-safe pl-safe pr-safe">
      <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-neutral-200/80 bg-white/95 backdrop-blur-md p-5 sm:p-8 shadow-2xl shadow-neutral-950/5">
        <div className="flex items-center justify-between gap-3">
          <DukanGoLogo size="lg" variant={portal} className={portal === 'customer' ? 'dg-float' : ''} />
          <PWAInstallButton compact />
        </div>

        <h1 className="mt-4 sm:mt-5 text-2xl font-extrabold tracking-tight text-neutral-950">
          {portal === 'customer' ? (
            <>
              Dukan<span className="text-[#ff5a1f]">Go</span>
            </>
          ) : (
            meta.brandTitle
          )}
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-neutral-600">{meta.subtitle}</p>

        <ul className="mt-4 space-y-2 border-t border-neutral-100 pt-4">
          {meta.bullets.map((line) => (
            <li key={line} className="flex items-start gap-2.5 text-xs text-neutral-700">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-600" />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        {/* Invisible Firebase reCAPTCHA container */}
        <div id={recaptchaId} className="mt-2" />

        {!otpSent ? (
          <form onSubmit={(e) => void handleSendOtp(e)} className="mt-5 space-y-3.5">
            <label className="block">
              <span className="text-xs font-bold text-neutral-800">Mobile Number (SMS OTP)</span>
              <div className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-neutral-300 bg-white focus-within:border-neutral-950">
                <span className="flex min-h-[50px] items-center gap-1.5 border-r border-neutral-200 bg-neutral-50 px-3.5 font-mono text-sm font-bold text-neutral-700">
                  <Phone className="h-4 w-4 text-orange-600" />
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={14}
                  value={phoneInput}
                  onChange={(e) => {
                    clearAuthError();
                    setPhoneInput(e.target.value);
                  }}
                  placeholder="98120 00000"
                  className="min-h-[50px] w-full px-3.5 font-mono text-base font-bold tracking-wider text-neutral-950 focus:outline-none"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={signingIn}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-5 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-300 disabled:to-neutral-300 disabled:shadow-none cursor-pointer"
            >
              <Phone className="h-4 w-4" />
              <span>{signingIn ? 'Sending OTP...' : 'Send 6-Digit OTP'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVerifyOtp(e)} className="mt-5 space-y-3.5">
            <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              OTP sent to <strong className="font-mono">{otpPhone}</strong>. Enter the 6-digit SMS code below (auto-fills on supported Android Chrome).
            </div>

            <label className="block">
              <span className="text-xs font-bold text-neutral-800">Enter 6-Digit OTP</span>
              <div className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-neutral-300 bg-white focus-within:border-neutral-950">
                <span className="flex min-h-[52px] items-center border-r border-neutral-200 bg-neutral-50 px-3.5 text-orange-600">
                  <KeyRound className="h-4 w-4" />
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpInput}
                  onChange={(e) => {
                    clearAuthError();
                    setOtpInput(e.target.value.replace(/\D/g, ''));
                  }}
                  placeholder="123456"
                  className="min-h-[52px] w-full px-4 font-mono text-xl font-extrabold tracking-[0.35em] text-neutral-950 focus:outline-none"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={signingIn || otpInput.length !== 6}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-5 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-300 disabled:to-neutral-300 disabled:shadow-none cursor-pointer"
            >
              <span>{signingIn ? 'Verifying...' : 'Verify OTP & Continue'}</span>
            </button>

            <div className="flex items-center justify-between text-xs font-semibold">
              <button
                type="button"
                onClick={resetPhoneOtp}
                className="text-neutral-600 hover:text-neutral-950 cursor-pointer"
              >
                ← Change Number
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0 || signingIn}
                onClick={() => {
                  void sendPhoneOtp(otpPhone, recaptchaId).then((ok) => {
                    if (ok) setResendCooldown(30);
                  });
                }}
                className="text-orange-700 disabled:text-neutral-400 cursor-pointer"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        {authError && (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800 leading-relaxed">
            {authError}
          </p>
        )}

        {portal !== 'admin' && (
          <button
            type="button"
            onClick={() => setShowPermissions(true)}
            className="mt-4 w-full text-center text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 cursor-pointer"
          >
            Review App Permissions (Notifications, GPS, Camera)
          </button>
        )}

        {allowAdminGoogleFallback && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-xs font-bold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              <span>Owner Backup: Admin Google Sign-In</span>
            </button>
          </div>
        )}

        <p className="mt-4 text-center text-[11px] text-neutral-500">
          Rewari, Haryana · Prepaid-Only Platform (₹ INR)
        </p>
        <p className="mt-1.5 text-center text-[10px] leading-snug text-neutral-400">
          Protected by reCAPTCHA · Google Privacy Policy &amp; Terms apply.
        </p>
        <PolicyLinksRow compact className="mt-3.5 border-t border-neutral-100 pt-3" />
      </div>
    </div>
  );
};
