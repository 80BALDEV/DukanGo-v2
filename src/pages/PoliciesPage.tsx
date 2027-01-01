import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  FileText,
  Info,
  Mail,
  MapPin,
  RefreshCcw,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { ThemeToggleButton } from '../context/ThemeContext';
import { DukanGoLogo } from '../components/DukanGoLogo';
import { useLanguage } from '../i18n/LanguageContext';
import { LanguageSelector } from '../components/LanguageSelector';

export type PolicySlug = 'about' | 'contact' | 'privacy' | 'terms' | 'refund';

export const POLICY_META: Record<
  PolicySlug,
  {
    slug: PolicySlug;
    path: string;
    label: string;
    shortLabel: string;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  about: {
    slug: 'about',
    path: '/about',
    label: 'About Us',
    shortLabel: 'About',
    title: 'About DukanGo',
    icon: Store,
  },
  contact: {
    slug: 'contact',
    path: '/contact',
    label: 'Contact Us',
    shortLabel: 'Contact',
    title: 'Contact & Support',
    icon: Mail,
  },
  privacy: {
    slug: 'privacy',
    path: '/privacy',
    label: 'Privacy Policy',
    shortLabel: 'Privacy',
    title: 'Privacy Policy',
    icon: ShieldCheck,
  },
  terms: {
    slug: 'terms',
    path: '/terms',
    label: 'Terms & Conditions',
    shortLabel: 'Terms',
    title: 'Terms & Conditions',
    icon: FileText,
  },
  refund: {
    slug: 'refund',
    path: '/refund',
    label: 'Refund & Cancellation Policy',
    shortLabel: 'Refunds',
    title: 'Refund & Cancellation Policy',
    icon: RefreshCcw,
  },
};

export const POLICY_LIST: PolicySlug[] = ['about', 'contact', 'privacy', 'terms', 'refund'];

export const SUPPORT_EMAIL = 'support.dukango@gmail.com';
export const EFFECTIVE_DATE = '30 December 2026';

export function resolvePolicySlug(pathname: string): PolicySlug | null {
  const clean = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/about' || clean === '/about-us') return 'about';
  if (clean === '/contact' || clean === '/contact-us') return 'contact';
  if (clean === '/privacy' || clean === '/privacy-policy') return 'privacy';
  if (clean === '/terms' || clean === '/terms-and-conditions') return 'terms';
  if (
    clean === '/refund' ||
    clean === '/refund-policy' ||
    clean === '/cancellation' ||
    clean === '/refund-and-cancellation'
  ) {
    return 'refund';
  }
  if (clean === '/policies' || clean === '/legal') return 'about';
  return null;
}

interface PoliciesPageProps {
  initialSlug: PolicySlug;
  onClose: () => void;
}

export const PoliciesPage: React.FC<PoliciesPageProps> = ({ initialSlug, onClose }) => {
  const { t } = useLanguage();
  const [active, setActive] = useState<PolicySlug>(initialSlug);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const policyShortLabel = (slug: PolicySlug) => {
    switch (slug) {
      case 'about': return t('policy.aboutShort');
      case 'contact': return t('policy.contactShort');
      case 'privacy': return t('policy.privacyShort');
      case 'terms': return t('policy.termsShort');
      case 'refund': return t('policy.refundShort');
    }
  };
  const policyFullLabel = (slug: PolicySlug) => {
    switch (slug) {
      case 'about': return t('policy.about');
      case 'contact': return t('policy.contact');
      case 'privacy': return t('policy.privacy');
      case 'terms': return t('policy.terms');
      case 'refund': return t('policy.refund');
    }
  };

  useEffect(() => {
    setActive(initialSlug);
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [initialSlug]);

  const selectTab = (slug: PolicySlug) => {
    setActive(slug);
    document.title = `${POLICY_META[slug].title} — DukanGo`;
    try {
      window.history.pushState({ policy: slug }, '', POLICY_META[slug].path);
    } catch {
      // Ignore history restrictions in sandboxed webviews
    }
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const current = POLICY_META[active];

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-neutral-50 text-neutral-900 dark:bg-[#0b1210] dark:text-slate-100">
      {/* Top Fixed Header */}
      <header className="shrink-0 z-30 border-b border-neutral-200/80 bg-white/90 backdrop-blur-md dark:border-white/10 dark:bg-[#0f1714]/90 pt-safe">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 transition hover:bg-neutral-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 cursor-pointer"
              aria-label={t('common.back')}
            >
              <ArrowLeft className="h-4 w-4 rtl-flip" />
            </button>
            <DukanGoLogo size="sm" variant="customer" className="shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-neutral-950 dark:text-white">
                DukanGo
              </p>
              <p className="truncate text-[11px] text-neutral-500 dark:text-slate-400">
                {t('policy.headerTitle')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <LanguageSelector variant="compact" />
            <ThemeToggleButton />
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Legal policies"
          className="mx-auto flex max-w-4xl gap-1.5 overflow-x-auto px-4 pb-3 no-scrollbar"
        >
          {POLICY_LIST.map((slug) => {
            const meta = POLICY_META[slug];
            const Icon = meta.icon;
            const isActive = active === slug;
            return (
              <button
                key={slug}
                type="button"
                onClick={() => selectTab(slug)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-white shadow-sm'
                    : 'border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{policyShortLabel(slug)}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Scrollable Content Container */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain pb-24 px-4 [-webkit-overflow-scrolling:touch]"
      >
        <main className="mx-auto max-w-4xl py-6 sm:py-10">
          <article className="rounded-3xl border border-neutral-200/80 bg-white p-6 sm:p-10 shadow-sm dark:border-white/10 dark:bg-[#111b17] space-y-6">
          <div className="border-b border-neutral-100 pb-5 dark:border-white/10">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#ff5a1f]">
              DukanGo · Rewari, Haryana
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
              {current.title}
            </h1>
            <p className="mt-1.5 text-xs text-neutral-500 dark:text-slate-400">
              {t('policy.lastUpdated')}: {EFFECTIVE_DATE}
            </p>
          </div>

          {active === 'about' && <AboutContent />}
          {active === 'contact' && <ContactContent />}
          {active === 'privacy' && <PrivacyContent />}
          {active === 'terms' && <TermsContent />}
          {active === 'refund' && <RefundContent />}
        </article>

        {/* Footer Legal Bar */}
        <footer className="mt-8 flex flex-col items-center gap-3 text-center text-xs text-neutral-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {POLICY_LIST.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => selectTab(slug)}
                className="font-semibold underline-offset-4 hover:text-neutral-900 hover:underline dark:hover:text-white cursor-pointer"
              >
                {policyFullLabel(slug)}
              </button>
            ))}
          </div>
          <p className="text-[11px]">
            © {new Date().getFullYear()} DukanGo · Hyperlocal Delivery Platform, Rewari, Haryana, India
          </p>
        </footer>
        </main>
      </div>
    </div>
  );
};

const Section: React.FC<{ heading: string; children: React.ReactNode }> = ({
  heading,
  children,
}) => (
  <section className="space-y-2">
    <h2 className="text-base sm:text-lg font-extrabold text-neutral-950 dark:text-white">
      {heading}
    </h2>
    <div className="space-y-2 text-sm leading-relaxed text-neutral-700 dark:text-slate-300">
      {children}
    </div>
  </section>
);

const AboutContent: React.FC = () => (
  <div className="space-y-6">
    <Section heading="Who We Are">
      <p>
        <strong>DukanGo</strong> is a hyperlocal multi-shop delivery platform built for{' '}
        <strong>Rewari, Haryana</strong>. We connect local residents directly with trusted
        neighbourhood shops and verified local delivery riders so everyday essentials reach your
        doorstep quickly, safely, and transparently.
      </p>
    </Section>

    <Section heading="What We Offer">
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Local Shops Marketplace:</strong> Kirana &amp; grocery stores, garments, handloom,
          general stores, food outlets, and licensed medical stores — all KYC-verified before going
          live.
        </li>
        <li>
          <strong>Direct &amp; Transparent Prepaid Orders:</strong> Every order is prepaid in Indian
          Rupees (₹ INR) via UPI / QR or approved payment gateway so transactions stay clear and
          cash-free.
        </li>
        <li>
          <strong>Live GPS Tracking &amp; OTP Safety:</strong> Orders are protected by Pickup OTP,
          Delivery OTP, and Return OTP verification along with live rider location tracking from the
          shop to your doorstep.
        </li>
        <li>
          <strong>Empowering Local Partners:</strong> DukanGo gives independent Rewari shopkeepers
          and delivery riders their own dedicated apps with fair, transparent distance-based rider
          fees.
        </li>
      </ul>
    </Section>

    <Section heading="Service Area & Platform Model">
      <p>
        DukanGo operates primarily within <strong>Rewari, Haryana (PIN 123401), India</strong>.
        DukanGo acts as a technology facilitator connecting customers, independent merchant shops,
        and independent delivery riders. Product availability, quality, pricing, and statutory
        licenses (such as FSSAI or Drug License where applicable) remain the responsibility of the
        respective listed merchant.
      </p>
    </Section>
  </div>
);

const ContactContent: React.FC = () => (
  <div className="space-y-6">
    <Section heading="Customer, Shop & Rider Support">
      <p>
        Have a question about an order, refund, shop onboarding, or rider registration? Reach our
        DukanGo Rewari support desk using the official details below.
      </p>
    </Section>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-white/10 dark:bg-white/5 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#ff5a1f]">
          <Mail className="h-4 w-4" />
          <span>Official Email</span>
        </div>
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="block break-all text-sm font-extrabold text-neutral-950 hover:text-[#ff5a1f] dark:text-white"
        >
          {SUPPORT_EMAIL}
        </a>
        <p className="text-xs text-neutral-500 dark:text-slate-400">
          For order issues, refunds, KYC queries &amp; legal notices.
        </p>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-white/10 dark:bg-white/5 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#ff5a1f]">
          <MapPin className="h-4 w-4" />
          <span>Operating Location</span>
        </div>
        <p className="text-sm font-extrabold text-neutral-950 dark:text-white">
          DukanGo (Rewari Operations)
        </p>
        <p className="text-xs text-neutral-600 dark:text-slate-300">
          Rewari, Haryana 123401, India
        </p>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-white/10 dark:bg-white/5 space-y-1.5 sm:col-span-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#ff5a1f]">
          <Clock className="h-4 w-4" />
          <span>Support Hours &amp; Response Time</span>
        </div>
        <p className="text-sm font-semibold text-neutral-800 dark:text-slate-200">
          Monday – Sunday: 9:30 AM – 8:30 PM IST
        </p>
        <p className="text-xs text-neutral-500 dark:text-slate-400">
          We aim to acknowledge all support emails within 24 hours and resolve order or payment
          disputes within 3–5 business days.
        </p>
      </div>
    </div>

    <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 dark:border-orange-500/25 dark:bg-orange-950/25 flex items-start gap-3">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5a1f]" />
      <p className="text-xs leading-relaxed text-orange-950 dark:text-orange-100">
        When emailing us about an order or refund, please include your <strong>Order Number</strong>,
        registered <strong>mobile number</strong>, and payment reference / UTR so our team can help
        you faster.
      </p>
    </div>
  </div>
);

const PrivacyContent: React.FC = () => (
  <div className="space-y-6">
    <Section heading="1. Introduction">
      <p>
        This Privacy Policy explains how <strong>DukanGo</strong> (&ldquo;we&rdquo;, &ldquo;our&rdquo;,
        &ldquo;us&rdquo;) collects, uses, stores, and protects your personal information when you
        use the DukanGo Customer, Partner (Shopkeeper), and Rider apps or website, in line with
        applicable Indian laws including the Digital Personal Data Protection Act, 2023.
      </p>
    </Section>

    <Section heading="2. Information We Collect">
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Account &amp; Profile Details:</strong> Name, verified mobile number (OTP login),
          email address, and profile photo.
        </li>
        <li>
          <strong>Location &amp; Delivery Data:</strong> Saved delivery address, landmark, and GPS
          coordinates (with your permission) to display nearby shops, calculate delivery distance,
          and show live rider tracking during active orders.
        </li>
        <li>
          <strong>Order &amp; Payment Metadata:</strong> Order items, order totals, payment status,
          merchant UPI details, and transaction references. We do <strong>not</strong> store UPI
          PINs, debit/credit card numbers, CVVs, or banking passwords.
        </li>
        <li>
          <strong>Partner &amp; Rider Verification (KYC):</strong> Shop licenses, FSSAI/Drug
          licenses where required, Aadhaar/PAN, Driving License, Vehicle RC, and live selfies
          submitted solely for identity verification and safety compliance.
        </li>
        <li>
          <strong>Device &amp; Notification Preferences:</strong> Optional local reminder preferences
          (such as morning/evening greetings and dark/light theme stored on your device).
        </li>
      </ul>
    </Section>

    <Section heading="3. How We Use Your Information">
      <ul className="list-disc space-y-1.5 pl-5">
        <li>To authenticate your account via OTP and maintain order history.</li>
        <li>To fulfill orders, match nearby riders, verify Pickup/Delivery/Return OTPs, and show live delivery tracking.</li>
        <li>To process prepaid payments and refunds securely through UPI or authorized payment gateways such as Cashfree Payments.</li>
        <li>To prevent fraud, resolve disputes, and provide customer support.</li>
        <li>To verify shopkeepers and riders and maintain platform safety.</li>
      </ul>
    </Section>

    <Section heading="4. Data Sharing & Security">
      <p>
        We do <strong>not</strong> sell your personal data. Information is shared strictly on a
        need-to-know basis: order details and delivery location with the selected shop and assigned
        rider; payment metadata with authorized payment processors/UPI apps; and cloud hosting via
        Google Firebase with role-based security rules and HTTPS encryption in transit.
      </p>
    </Section>

    <Section heading="5. Your Rights & Account Deletion">
      <p>
        You can view or update your saved profile and delivery address inside the app at any time,
        and disable optional daily reminders using the <strong>Mute</strong> option. To request
        correction or permanent deletion of your account and personal data, email us at{' '}
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="font-bold text-[#ff5a1f] underline underline-offset-2"
        >
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </Section>
  </div>
);

const TermsContent: React.FC = () => (
  <div className="space-y-6">
    <Section heading="1. Acceptance of Terms">
      <p>
        By accessing or placing an order on <strong>DukanGo</strong>, you agree to these Terms &amp;
        Conditions. If you do not agree, please do not use the platform.
      </p>
    </Section>

    <Section heading="2. Eligibility & Accounts">
      <p>
        You must provide accurate information during registration and verify your account via
        mobile OTP or authorized sign-in. You are responsible for safeguarding access to your phone
        and all activity under your account.
      </p>
    </Section>

    <Section heading="3. Orders, Pricing & Prepaid Payments">
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          All prices are listed in <strong>Indian Rupees (₹ INR)</strong>. Item prices are set by
          the respective listed shop.
        </li>
        <li>
          DukanGo operates on a <strong>prepaid-only model</strong> (UPI / merchant QR / approved
          online payment gateways). Delivery charges are calculated transparently based on route
          distance and displayed according to the live rate card.
        </li>
        <li>
          Orders are confirmed only after payment completion and acceptance by the merchant shop.
        </li>
      </ul>
    </Section>

    <Section heading="4. OTP Verification & Delivery">
      <p>
        Customers and shopkeepers must share the respective <strong>Pickup OTP</strong>,{' '}
        <strong>Delivery OTP</strong>, and (where applicable) <strong>Return OTP</strong> only at
        the moment of actual handover. Delivery timelines shown in the app are estimates and may
        vary due to traffic, weather, or shop preparation time.
      </p>
    </Section>

    <Section heading="5. Prohibited Conduct & Account Actions">
      <p>
        Users, shops, and riders must not misuse OTP flows, place fraudulent orders, submit fake
        KYC documents, or trade illegal/restricted items. DukanGo reserves the right to{' '}
        <strong>pause, block, or permanently remove</strong> any account that violates these terms,
        with notice shown inside the app.
      </p>
    </Section>

    <Section heading="6. Merchant Responsibility & Liability">
      <p>
        Independent shops are responsible for product quality, freshness, packaging, billing, and
        applicable legal licenses. DukanGo acts as a digital platform facilitator and shall not be
        liable for indirect or consequential damages beyond the value of the disputed order, to the
        maximum extent permitted by Indian law.
      </p>
    </Section>

    <Section heading="7. Governing Law">
      <p>
        These Terms are governed by the laws of <strong>India</strong>. Any disputes shall be
        subject to the jurisdiction of competent courts in <strong>Rewari, Haryana</strong>.
      </p>
    </Section>
  </div>
);

const RefundContent: React.FC = () => (
  <div className="space-y-6">
    <Section heading="1. Order Cancellation Before Pickup">
      <p>
        Customers may cancel an order directly inside the DukanGo app while its status is{' '}
        <strong>Placed</strong>, <strong>Accepted</strong>, or <strong>Rider Assigned</strong>{' '}
        (before the Pickup OTP is verified).
      </p>
      <p>
        In such cases, you are eligible for a <strong>100% refund of the order amount</strong> paid
        online.
      </p>
    </Section>

    <Section heading="2. Cancellation After Pickup (In Transit)">
      <p>
        Once a rider has verified the <strong>Pickup OTP</strong> and collected the order from the
        shop, cancelling triggers a <strong>Return to Shop</strong> flow protected by a Return OTP.
      </p>
      <p>
        Because the rider has already travelled for pickup and return, applicable{' '}
        <strong>delivery and return distance charges</strong> may be deducted from the refundable
        balance before the remainder is refunded. Perishable or custom-prepared food/medical items
        may be non-refundable once picked up.
      </p>
    </Section>

    <Section heading="3. Shop Rejection or Failed Fulfillment">
      <p>
        If a listed shop rejects your order (e.g., item out of stock or shop closed) or the order
        cannot be fulfilled, a <strong>100% full refund</strong> is initiated automatically.
      </p>
    </Section>

    <Section heading="4. Missing, Wrong, or Damaged Items">
      <p>
        Please inspect your order at the time of delivery. If any item is missing, incorrect, or
        damaged, contact us within <strong>2 hours of delivery</strong> at{' '}
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="font-bold text-[#ff5a1f] underline underline-offset-2"
        >
          {SUPPORT_EMAIL}
        </a>{' '}
        with your <strong>Order Number</strong> and clear photos so we can verify with the shop and
        arrange a replacement or refund.
      </p>
    </Section>

    <Section heading="5. Refund Method & Timeline">
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          All approved refunds are processed back to the <strong>original payment method</strong>{' '}
          (UPI / source bank account / card used via the payment gateway).
        </li>
        <li>
          Approved refunds are initiated within <strong>24–48 hours</strong> and typically reflect in
          your bank account within <strong>5–7 business days</strong> depending on your bank or UPI
          provider.
        </li>
        <li>
          For direct shop UPI QR payments, merchant settlements and verified refunds are coordinated
          by DukanGo support with the respective shop.
        </li>
      </ul>
    </Section>
  </div>
);
