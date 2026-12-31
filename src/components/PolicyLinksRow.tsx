import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { TranslationKey } from '../i18n/types';
import { POLICY_LIST, POLICY_META, PolicySlug } from '../pages/PoliciesPage';

interface PolicyLinksRowProps {
  compact?: boolean;
  className?: string;
}

const POLICY_KEYS: Record<PolicySlug, { label: TranslationKey; short: TranslationKey }> = {
  about: { label: 'policy.about', short: 'policy.aboutShort' },
  contact: { label: 'policy.contact', short: 'policy.contactShort' },
  privacy: { label: 'policy.privacy', short: 'policy.privacyShort' },
  terms: { label: 'policy.terms', short: 'policy.termsShort' },
  refund: { label: 'policy.refund', short: 'policy.refundShort' },
};

export function openPolicyPage(slug: PolicySlug): void {
  window.dispatchEvent(new CustomEvent<PolicySlug>('dukango:open-policy', { detail: slug }));
}

export const PolicyLinksRow: React.FC<PolicyLinksRowProps> = ({
  compact = false,
  className = '',
}) => {
  const { t } = useLanguage();
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center ${
        compact ? 'text-[10px]' : 'text-[11px]'
      } font-semibold text-neutral-500 dark:text-slate-400 ${className}`}
    >
      {POLICY_LIST.map((slug) => {
        const meta = POLICY_META[slug];
        const keys = POLICY_KEYS[slug];
        return (
          <a
            key={slug}
            href={meta.path}
            onClick={(e) => {
              e.preventDefault();
              openPolicyPage(slug);
            }}
            className="underline-offset-2 transition hover:text-[#ff5a1f] hover:underline cursor-pointer"
          >
            {t(compact ? keys.short : keys.label)}
          </a>
        );
      })}
    </div>
  );
};
