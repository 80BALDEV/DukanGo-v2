import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { deleteStaffMember, upsertStaffMember } from '../../firebase/firestoreService';
import { OrderDoc, ShopDoc, StaffMemberDoc, StaffRoleType } from '../../types/firebase';
import { formatINR, formatTime } from '../../utils/format';
import { exportDukanGoExcelReport, printBillOfSupply } from '../../utils/reports';

interface AdminReportsViewProps {
  orders: OrderDoc[];
  shops: ShopDoc[];
  staffMembers: StaffMemberDoc[];
  activeRoleView: StaffRoleType;
  onChangeRolePreview: (role: StaffRoleType) => void;
  hideSensitiveFinance?: boolean;
}

export const AdminReportsView: React.FC<AdminReportsViewProps> = ({
  orders,
  shops,
  staffMembers,
  activeRoleView,
  onChangeRolePreview,
  hideSensitiveFinance = false,
}) => {
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<StaffRoleType>('packing_staff');
  const [savingStaff, setSavingStaff] = useState(false);

  const shopById = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(
      (o) =>
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.shopName.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q)
    );
  }, [orders, search]);

  const handleExport = () => {
    try {
      exportDukanGoExcelReport({ orders, shops });
      notify('Excel report (.xlsx) downloaded!', 'success');
    } catch {
      notify('Could not export Excel file.', 'error');
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingStaff) return;
    setSavingStaff(true);
    try {
      await upsertStaffMember({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        role,
        active: true,
      });
      setName('');
      setEmail('');
      setPhone('');
      notify('Staff member saved!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save staff.', 'error');
    } finally {
      setSavingStaff(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--dg-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold dg-admin-accent-text">
            <FileSpreadsheet className="h-3 w-3" /> Exports, Invoices &amp; Access Control
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Reports, Receipts &amp; Staff
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            1-click Excel export, printable Bill of Supply receipts, and role-based staff views.
          </p>
        </div>

        {!hideSensitiveFinance && (
          <button
            type="button"
            onClick={handleExport}
            className="dg-admin-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-extrabold cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export Excel (.xlsx)
          </button>
        )}
      </div>

      {/* Bill of Supply / Receipts */}
      <section className="dg-admin-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Order Receipts / Bill of Supply
          </h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by order #, shop, or customer..."
            className="min-h-[38px] w-full sm:w-64 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 text-xs"
          />
        </div>

        {filteredOrders.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">No orders available for receipt.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-100 dark:border-white/5 text-[11px] font-bold uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Order</th>
                  <th className="py-2.5 px-3">Store</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3 text-right">Time</th>
                  <th className="py-2.5 pl-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredOrders.slice(0, 40).map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 font-mono font-bold">#{o.orderNumber}</td>
                    <td className="py-2.5 px-3 font-semibold">{o.shopName}</td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{o.customerName}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                      {formatINR(o.totalAmount)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400 tabular-nums">
                      {formatTime(o.createdAt)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => printBillOfSupply(o, shopById.get(o.shopId))}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Printer className="h-3 w-3" /> Print Bill
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Staff Roles Management */}
      {!hideSensitiveFinance && (
        <section className="dg-admin-surface rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 dg-admin-accent-text" /> Staff Roles &amp; Permissions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Limited staff roles hide net profit, payout ledgers, and rate card settings.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">Preview View:</span>
              <select
                value={activeRoleView}
                onChange={(e) => onChangeRolePreview(e.target.value as StaffRoleType)}
                className="min-h-[36px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-2.5 font-bold"
              >
                <option value="admin">Admin (Full)</option>
                <option value="packing_staff">Packing Staff (Limited)</option>
                <option value="support_staff">Support Staff (Limited)</option>
              </select>
            </div>
          </div>

          <form onSubmit={handleAddStaff} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Staff name"
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 text-xs"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@email.com"
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 text-xs"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 text-xs"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRoleType)}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 text-xs font-bold"
            >
              <option value="admin">Admin</option>
              <option value="packing_staff">Packing Staff</option>
              <option value="support_staff">Support Staff</option>
            </select>
            <button
              type="submit"
              disabled={savingStaff}
              className="dg-admin-btn-primary inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add Staff
            </button>
          </form>

          {staffMembers.length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-white/5 border-t border-slate-100 dark:border-white/5 pt-2">
              {staffMembers.map((st) => (
                <div key={st.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{st.name}</p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {st.email}{st.phone ? ` · ${st.phone}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-md bg-[var(--dg-accent-soft)] px-2 py-0.5 text-[10px] font-bold dg-admin-accent-text uppercase">
                      {st.role.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteStaffMember(st.id).then(() =>
                          notify(`${st.name} removed.`, 'info')
                        )
                      }
                      aria-label={`Remove ${st.name}`}
                      className="rounded-lg border border-rose-300/50 p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </motion.div>
  );
};
