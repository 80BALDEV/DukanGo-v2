import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  Save,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  saveShopPayoutBankDetails,
  subscribeShopPayoutBank,
} from '../../firebase/firestoreService';
import { ShopPayoutBankDoc } from '../../types/firebase';

export interface PayoutBankDraft {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  ifscCode: string;
  upiId: string;
}

interface ShopPayoutBankFormProps {
  shopId: string;
  /** When used inside onboarding form, pass draft + onDraftChange to submit together with KYC. */
  draft?: PayoutBankDraft;
  onDraftChange?: (next: PayoutBankDraft) => void;
  readOnlyHeader?: boolean;
}

export function validatePayoutBankDraft(draft: PayoutBankDraft): string | null {
  if (draft.accountHolderName.trim().length < 2) {
    return 'Please enter the bank Account Holder Name.';
  }
  if (draft.bankName.trim().length < 2) {
    return 'Please enter the Bank Name.';
  }
  const cleanAcct = draft.accountNumber.replace(/\s+/g, '');
  const cleanConfirm = draft.confirmAccountNumber.replace(/\s+/g, '');
  if (!/^\d{9,18}$/.test(cleanAcct)) {
    return 'Bank Account Number must be 9 to 18 digits.';
  }
  if (cleanAcct !== cleanConfirm) {
    return 'Bank Account Number and Confirm Account Number do not match.';
  }
  const cleanIfsc = draft.ifscCode.trim().toUpperCase();
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
    return 'Enter a valid 11-character IFSC Code (e.g. HDFC0001234).';
  }
  return null;
}

export const ShopPayoutBankForm: React.FC<ShopPayoutBankFormProps> = ({
  shopId,
  draft,
  onDraftChange,
  readOnlyHeader = false,
}) => {
  const { notify } = useToast();
  const [savedBank, setSavedBank] = useState<ShopPayoutBankDoc | null>(null);
  const [local, setLocal] = useState<PayoutBankDraft>({
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    ifscCode: '',
    upiId: '',
  });
  const [saving, setSaving] = useState(false);

  const isControlled = Boolean(draft && onDraftChange);
  const value = isControlled ? (draft as PayoutBankDraft) : local;

  const updateField = (key: keyof PayoutBankDraft, val: string) => {
    const next = { ...value, [key]: val };
    if (isControlled && onDraftChange) {
      onDraftChange(next);
    } else {
      setLocal(next);
    }
  };

  useEffect(() => {
    if (!shopId || isControlled) return;
    return subscribeShopPayoutBank(shopId, (docData) => {
      setSavedBank(docData);
      if (docData) {
        setLocal({
          accountHolderName: docData.accountHolderName || '',
          bankName: docData.bankName || '',
          accountNumber: docData.accountNumber || '',
          confirmAccountNumber: docData.accountNumber || '',
          ifscCode: docData.ifscCode || '',
          upiId: docData.upiId || '',
        });
      }
    });
  }, [shopId, isControlled]);

  const handleSave = async () => {
    const err = validatePayoutBankDraft(value);
    if (err) {
      notify(err, 'error');
      return;
    }
    setSaving(true);
    try {
      await saveShopPayoutBankDetails(shopId, {
        accountHolderName: value.accountHolderName,
        bankName: value.bankName,
        accountNumber: value.accountNumber,
        ifscCode: value.ifscCode,
        upiId: value.upiId,
      });
      notify('Bank account saved! Admin will verify before unlocking payouts.', 'success');
    } catch (saveErr) {
      notify(saveErr instanceof Error ? saveErr.message : 'Could not save bank details.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const status = savedBank?.verificationStatus;

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#0f1412] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-orange-600 dark:text-orange-400" />
          <h3 className="text-sm font-extrabold text-neutral-950 dark:text-zinc-100">
            {readOnlyHeader ? 'Payout Bank Details' : 'Payout Bank Account Details *'}
          </h3>
        </div>
        {!isControlled && status && (
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[10px] font-bold uppercase ${
              status === 'verified'
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                : status === 'rejected'
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
            }`}
          >
            {status === 'verified' ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : status === 'rejected' ? (
              <XCircle className="h-3 w-3" />
            ) : (
              <Clock className="h-3 w-3" />
            )}
            {status.replace('_', ' ')}
          </span>
        )}
      </div>

      {!isControlled && status !== 'verified' && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300/70 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
          {savedBank ? <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0" /> : <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />}
          <span>
            {savedBank
              ? 'Weekly payouts remain locked until Admin verifies your bank details.'
              : 'Add your payout bank account to receive weekly settlements.'}
            {savedBank?.adminNote ? ` Admin note: ${savedBank.adminNote}` : ''}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
            Account Holder Name *
          </span>
          <input
            type="text"
            required
            value={value.accountHolderName}
            onChange={(e) => updateField('accountHolderName', e.target.value)}
            placeholder="As per bank passbook"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm text-neutral-950 dark:text-zinc-100"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
            Bank Name *
          </span>
          <input
            type="text"
            required
            value={value.bankName}
            onChange={(e) => updateField('bankName', e.target.value)}
            placeholder="e.g. HDFC Bank, SBI"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm text-neutral-950 dark:text-zinc-100"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
            Account Number *
          </span>
          <input
            type="text"
            inputMode="numeric"
            required
            maxLength={18}
            value={value.accountNumber}
            onChange={(e) => updateField('accountNumber', e.target.value.replace(/\D/g, ''))}
            placeholder="9 to 18 digits"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 font-mono text-sm text-neutral-950 dark:text-zinc-100"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
            Confirm Account Number *
          </span>
          <input
            type="text"
            inputMode="numeric"
            required
            maxLength={18}
            value={value.confirmAccountNumber}
            onChange={(e) =>
              updateField('confirmAccountNumber', e.target.value.replace(/\D/g, ''))
            }
            placeholder="Re-enter account number"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 font-mono text-sm text-neutral-950 dark:text-zinc-100"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
            IFSC Code *
          </span>
          <input
            type="text"
            required
            maxLength={11}
            value={value.ifscCode}
            onChange={(e) => updateField('ifscCode', e.target.value.toUpperCase())}
            placeholder="HDFC0001234"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 font-mono text-sm uppercase text-neutral-950 dark:text-zinc-100"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
            UPI ID (Optional)
          </span>
          <input
            type="text"
            maxLength={100}
            value={value.upiId}
            onChange={(e) => updateField('upiId', e.target.value.trim())}
            placeholder="shop@okaxis"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 font-mono text-sm text-neutral-950 dark:text-zinc-100"
          />
        </label>
      </div>

      {!isControlled && (
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 dark:bg-orange-600 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? 'Saving Bank Details...' : 'Save & Request Verification'}</span>
        </button>
      )}
    </div>
  );
};
