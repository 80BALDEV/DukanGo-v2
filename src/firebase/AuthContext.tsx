import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  ConfirmationResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithCredential,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { normalizeIndianPhone } from '../utils/format';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  testConnection,
} from './config';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  signingIn: boolean;
  authError: string | null;
  otpSent: boolean;
  otpSending: boolean;
  otpPhone: string;
  initRecaptcha: (containerId: string) => void;
  clearRecaptcha: () => void;
  sendPhoneOtp: (rawPhone: string, containerId: string) => Promise<boolean>;
  verifyPhoneOtp: (otp: string) => Promise<User | null>;
  resetPhoneOtp: () => void;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function friendlyPhoneAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code.includes('operation-not-allowed') || msg.includes('operation-not-allowed')) {
    return 'Phone OTP is turned OFF in Firebase Console (project: dukango-rewari-app-ff233 → Authentication → Sign-in method → Phone → Enable). Also add "localhost" to Authorized domains.';
  }
  if (code.includes('billing-not-enabled') || msg.includes('billing-not-enabled')) {
    return 'Firebase Phone SMS requires Blaze billing or a test phone number in Firebase Console (Authentication → Sign-in method → Phone → Phone numbers for testing).';
  }
  if (code.includes('invalid-app-credential') || code.includes('missing-client-identifier')) {
    return 'Phone OTP credential check failed. In Firebase Console → Authentication → Settings → Authorized domains, add "localhost" and your app domain.';
  }
  if (code.includes('invalid-phone-number') || msg.includes('invalid-phone-number')) {
    return 'Please enter a valid 10-digit Indian mobile number.';
  }
  if (code.includes('too-many-requests') || msg.includes('too-many-requests')) {
    return 'Too many OTP attempts. Please wait a few minutes and try again.';
  }
  if (code.includes('captcha-check-failed') || code.includes('unauthorized-domain') || code.includes('app-not-authorized')) {
    return 'reCAPTCHA domain verification failed. Add "localhost" and your web URL to Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code.includes('invalid-verification-code') || msg.includes('invalid-verification-code')) {
    return 'Incorrect OTP. Please check the 6-digit SMS code and try again.';
  }
  if (code.includes('code-expired') || msg.includes('code-expired')) {
    return 'OTP expired. Please request a new OTP.';
  }
  if (code.includes('quota-exceeded') || msg.includes('quota-exceeded')) {
    return 'Firebase SMS OTP daily quota reached. Try a Firebase test phone number or upgrade your SMS plan.';
  }
  return 'Could not complete OTP verification. Please check your number and try again.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpPhone, setOtpPhone] = useState('');

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<string | null>(null);
  const recaptchaRenderRef = useRef<Promise<number> | null>(null);
  const otpRequestIdRef = useRef(0);
  const inFlightSendRef = useRef<Promise<boolean> | null>(null);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore if DOM already removed
      }
      recaptchaRef.current = null;
      recaptchaContainerRef.current = null;
      recaptchaRenderRef.current = null;
    }
  }, []);

  const ensureRecaptcha = useCallback(
    (containerId: string): RecaptchaVerifier | null => {
      const container = document.getElementById(containerId);
      if (!container) return null;

      // Reuse existing pre-rendered invisible RecaptchaVerifier instance
      if (
        recaptchaRef.current &&
        recaptchaContainerRef.current === containerId
      ) {
        return recaptchaRef.current;
      }

      clearRecaptcha();
      container.replaceChildren();

      const verifier = new RecaptchaVerifier(auth, containerId, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;
      recaptchaContainerRef.current = containerId;
      recaptchaRenderRef.current = verifier.render().catch(() => -1);
      return verifier;
    },
    [clearRecaptcha]
  );

  const initRecaptcha = useCallback(
    (containerId: string) => {
      try {
        ensureRecaptcha(containerId);
      } catch {
        // Will retry cleanly if user taps Send OTP
      }
    },
    [ensureRecaptcha]
  );

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      const isBootstrapped =
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (isBootstrapped) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdmin(adminSnap.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsub();
      clearRecaptcha();
    };
  }, [clearRecaptcha]);

  const sendPhoneOtp = useCallback(
    async (rawPhone: string, containerId: string): Promise<boolean> => {
      const normalized = normalizeIndianPhone(rawPhone);
      if (!normalized) {
        setAuthError('Please enter a valid 10-digit Indian mobile number.');
        return false;
      }

      // Optimistic instant transition to the 6-digit OTP entry screen
      const reqId = ++otpRequestIdRef.current;
      confirmationRef.current = null;
      setAuthError(null);
      setOtpPhone(normalized);
      setOtpSent(true);
      setOtpSending(true);

      const dispatch = (async (): Promise<boolean> => {
        try {
          const verifier = ensureRecaptcha(containerId);
          if (!verifier) {
            if (otpRequestIdRef.current === reqId) {
              setOtpSent(false);
              setAuthError('Security check element not ready. Please try again.');
            }
            return false;
          }

          if (recaptchaRenderRef.current) {
            await recaptchaRenderRef.current;
          }

          const confirmation = await signInWithPhoneNumber(auth, normalized, verifier);
          if (otpRequestIdRef.current !== reqId) {
            return false;
          }
          confirmationRef.current = confirmation;
          return true;
        } catch (err) {
          if (otpRequestIdRef.current !== reqId) {
            return false;
          }
          // Reset verifier cleanly on error so the next attempt starts fresh
          clearRecaptcha();
          setOtpSent(false);
          setAuthError(friendlyPhoneAuthError(err));
          return false;
        } finally {
          if (otpRequestIdRef.current === reqId) {
            setOtpSending(false);
            inFlightSendRef.current = null;
          }
        }
      })();

      inFlightSendRef.current = dispatch;
      return dispatch;
    },
    [clearRecaptcha, ensureRecaptcha]
  );

  const verifyPhoneOtp = useCallback(async (otp: string): Promise<User | null> => {
    const cleanOtp = otp.replace(/\D/g, '').trim();
    if (cleanOtp.length !== 6) {
      setAuthError('Please enter the 6-digit OTP sent to your phone.');
      return null;
    }

    // Wait briefly if the user pasted the OTP before the background send resolved
    if (!confirmationRef.current && inFlightSendRef.current) {
      setSigningIn(true);
      const sentOk = await inFlightSendRef.current;
      if (!sentOk) {
        setSigningIn(false);
        return null;
      }
    }

    if (!confirmationRef.current) {
      setAuthError('Session expired. Please request a new OTP.');
      setOtpSent(false);
      return null;
    }

    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await confirmationRef.current.confirm(cleanOtp);
      confirmationRef.current = null;
      setOtpSent(false);
      setOtpSending(false);
      clearRecaptcha();
      return cred.user;
    } catch (err) {
      setAuthError(friendlyPhoneAuthError(err));
      return null;
    } finally {
      setSigningIn(false);
    }
  }, [clearRecaptcha]);

  const resetPhoneOtp = useCallback(() => {
    otpRequestIdRef.current += 1;
    inFlightSendRef.current = null;
    confirmationRef.current = null;
    setOtpSent(false);
    setOtpSending(false);
    setAuthError(null);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle({
          skipNativeAuth: true,
        });
        const idToken = result.credential?.idToken;
        if (!idToken) {
          setAuthError(
            'Native Google Sign-In did not return an ID token. Check default_web_client_id and google-services.json in Firebase Console (dukango-rewari-app-ff233).'
          );
          return null;
        }
        const credential = GoogleAuthProvider.credential(idToken);
        const userCred = await signInWithCredential(auth, credential);
        return userCred.user;
      }

      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const message =
        err instanceof Error ? err.message : String(err ?? '');
      const combined = `${code} ${message}`.toLowerCase();

      if (
        combined.includes('popup-closed-by-user') ||
        combined.includes('12501') ||
        combined.includes('canceled') ||
        combined.includes('cancelled')
      ) {
        return null;
      }

      if (Capacitor.isNativePlatform()) {
        if (combined.includes('10:') || combined.includes('developer_error') || combined.includes('code: 10')) {
          setAuthError(
            'Google Sign-In SHA-1 mismatch (Error 10). Add your release keystore SHA-1 fingerprint and updated google-services.json for in.dukango.admin in Firebase Console (dukango-rewari-app-ff233).'
          );
        } else if (
          combined.includes('default_web_client_id') ||
          combined.includes('invalid_client') ||
          combined.includes('28444')
        ) {
          setAuthError(
            'Google Web Client ID is missing or invalid. Add google-services.json or GOOGLE_WEB_CLIENT_ID in your APK build configuration.'
          );
        } else if (combined.includes('not implemented') || combined.includes('unimplemented')) {
          setAuthError(
            'Native Google Sign-In plugin is not bundled in this APK build. Rebuild the latest Admin APK from GitHub Actions.'
          );
        } else {
          setAuthError(`Native Google Sign-In failed: ${message || 'Please try again.'}`);
        }
      } else {
        setAuthError('Sign-in failed. Please allow popups and try again.');
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    resetPhoneOtp();
    if (Capacitor.isNativePlatform()) {
      try {
        await FirebaseAuthentication.signOut();
      } catch {
        // Ignore if native Google session was already cleared
      }
    }
    await signOut(auth);
  }, [resetPhoneOtp]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        signingIn,
        authError,
        otpSent,
        otpSending,
        otpPhone,
        initRecaptcha,
        clearRecaptcha,
        sendPhoneOtp,
        verifyPhoneOtp,
        resetPhoneOtp,
        clearAuthError,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
