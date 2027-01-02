import React, { useEffect, useId, useRef, useState } from 'react';
import { Bike, KeyRound, Phone, ShieldCheck, ShoppingBag, Store } from 'lucide-react';
import { useAuth } from '../../firebase/AuthContext';
import { normalizeIndianPhone } from '../../utils/format';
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
    initRecaptcha,
    clearRecaptcha,
    sendPhoneOtp,
    verifyPhoneOtp,
    resetPhoneOtp,
    clearAuthError,
    signInWithGoogle,
    signingIn,
    authError,
    otpSent,
    otpSending,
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
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendCooldown, setResendCooldown] = useState(0);
  const digitRefs = useRef<(HTMLInputElement | null)[]>([]);
  const reactId = useId();
  const recaptchaId = `recaptcha-${portal}-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const otpInput = otpDigits.join('');

  const meta = PORTAL_META[portal];

  // Pre-initialize and pre-render invisible reCAPTCHA once when login screen mounts
  useEffect(() => {
    if (showPermissions || isPublicPolicyPath) return;
    initRecaptcha(recaptchaId);
    return () => {
      clearRecaptcha();
    };
  }, [showPermissions, isPublicPolicyPath, recaptchaId, initRecaptcha, clearRecaptcha]);

  // Auto-focus first OTP digit input immediately on screen transition
  useEffect(() => {
    if (!otpSent) return;
    const t = window.setTimeout(() => {
      digitRefs.current[0]?.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [otpSent]);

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
          const clean = res.code.replace(/\D/g, '').slice(0, 6);
          const next = Array.from({ length: 6 }, (_, i) => clean[i] || '');
          setOtpDigits(next);
          digitRefs.current[Math.min(5, Math.max(0, clean.length - 1))]?.focus();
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

  const applyPastedCode = (raw: string, startIdx = 0) => {
    const digits = raw.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    clearAuthError();
    setOtpDigits((prev) => {
      const next = [...prev];
      if (digits.length === 6) {
        for (let i = 0; i < 6; i += 1) next[i] = digits[i] || '';
      } else {
        for (let i = 0; i < digits.length && startIdx + i < 6; i += 1) {
          next[startIdx + i] = digits[i];
        }
      }
      return next;
    });
    const targetIdx =
      digits.length === 6 ? 5 : Math.min(5, startIdx + digits.length);
    window.setTimeout(() => digitRefs.current[targetIdx]?.focus(), 0);
  };

  const handleDigitChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      clearAuthError();
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }
    // Handle multi-digit autofill / SMS keyboard suggestion on box 0 or any box
    if (clean.length > 1) {
      applyPastedCode(clean, index);
      return;
    }
    clearAuthError();
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = clean;
      return next;
    });
    if (index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      e.preventDefault();
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index - 1] = '';
        return next;
      });
      digitRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      digitRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitPaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (text && /\d/.test(text)) {
      e.preventDefault();
      applyPastedCode(text, index);
    }
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeIndianPhone(phoneInput);
    if (!normalized) {
      void sendPhoneOtp(phoneInput, recaptchaId);
      return;
    }
    // Optimistic instant transition: clear digits & start countdown immediately
    setOtpDigits(['', '', '', '', '', '']);
    setResendCooldown(30);
    void sendPhoneOtp(phoneInput, recaptchaId);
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
          <form onSubmit={handleSendOtp} className="mt-5 space-y-3.5">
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
                  autoComplete="tel-national"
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
              <span>Send 6-Digit OTP</span>
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVerifyOtp(e)} className="mt-5 space-y-3.5">
            <div className="flex items-start justify-between gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              <p className="leading-relaxed">
                {otpSending ? (
                  <>
                    Sending 6-digit SMS code to <strong className="font-mono">{otpPhone}</strong>. You can type or paste it as soon as it arrives.
                  </>
                ) : (
                  <>
                    OTP sent to <strong className="font-mono">{otpPhone}</strong>. Enter the 6-digit SMS code below (auto-fills on supported Android Chrome).
                  </>
                )}
              </p>
              {otpSending && (
                <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-1 text-[10px] font-bold text-orange-800 whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-full bg-orange-600 animate-pulse" />
                  Sending SMS...
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-800">
                <KeyRound className="h-3.5 w-3.5 text-orange-600" />
                <span>Enter 6-Digit OTP</span>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      digitRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    aria-label={`OTP digit ${idx + 1}`}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    onPaste={(e) => handleDigitPaste(idx, e)}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-12 sm:h-[52px] w-full rounded-2xl border border-neutral-300 bg-white text-center font-mono text-xl font-extrabold text-neutral-950 transition focus:border-[#ff5a1f] focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]/20"
                  />
                ))}
              </div>
            </div>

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
                onClick={() => {
                  setOtpDigits(['', '', '', '', '', '']);
                  setResendCooldown(0);
                  resetPhoneOtp();
                }}
                className="text-neutral-600 hover:text-neutral-950 cursor-pointer"
              >
                ← Change Number
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0 || signingIn || otpSending}
                onClick={() => {
                  setOtpDigits(['', '', '', '', '', '']);
                  setResendCooldown(30);
                  void sendPhoneOtp(otpPhone, recaptchaId);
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
