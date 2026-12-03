import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Plus,
  Search,
  Eye,
  Printer,
  History,
  DollarSign,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { StatusText } from '../../components/ui/StatusText';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import {
  PaymentMethod,
  PaymentStatus,
  RentPaymentRecord,
  hasAnyManagerPermission,
} from '../../types/pms';
import { recordRentPayment } from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import {
  AL_FALAH_LOGO_URL,
  buildDueDate,
  computePaymentStatus,
  formatDate,
  formatPKR,
  formatRentMonth,
  getCurrentMonthISO,
  getTodayISO,
  isPaymentOverdue,
} from '../../utils/format';

const PAGE_SIZE = 10;

export function PaymentsPage() {
  const { profile } = useAuth();
  const { payments, agreements, properties, tenants } = usePmsData();
  const { showToast } = useToast();

  const isStaff = hasAnyManagerPermission(profile, [
    'manageRent',
    'managePayments',
  ]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [propertyFilter, setPropertyFilter] = useState('all');
  const [tenantFilter, setTenantFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');
  const [page, setPage] = useState(1);

  const [recordOpen, setRecordOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<RentPaymentRecord | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<RentPaymentRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const [payForm, setPayForm] = useState({
    agreementId: '',
    rentMonth: getCurrentMonthISO(),
    paymentAmount: 0,
    paymentDate: getTodayISO(),
    paymentMethod: 'Bank Transfer' as PaymentMethod,
    transactionRef: '',
    notes: '',
    mode: 'add_installment' as 'add_installment' | 'set_total',
  });

  const activeAgreements = useMemo(
    () => agreements.filter((a) => a.status === 'Active'),
    [agreements]
  );

  // Normalize live overdue flag for display and metrics
  const enrichedPayments = useMemo(() => {
    return payments.map((p) => {
      const overdue = isPaymentOverdue(p);
      const effectiveStatus: PaymentStatus =
        overdue && p.status === 'Pending' ? 'Overdue' : p.status;
      return { ...p, effectiveStatus, overdue };
    });
  }, [payments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedPayments.filter((p) => {
      if (statusFilter !== 'all' && p.effectiveStatus !== statusFilter) return false;
      if (propertyFilter !== 'all' && p.propertyId !== propertyFilter) return false;
      if (tenantFilter !== 'all' && p.tenantId !== tenantFilter) return false;
      if (monthFilter && p.rentMonth !== monthFilter) return false;
      if (!q) return true;
      return (
        p.paymentCode.toLowerCase().includes(q) ||
        p.propertyTitle.toLowerCase().includes(q) ||
        p.tenantName.toLowerCase().includes(q) ||
        (p.transactionRef ?? '').toLowerCase().includes(q)
      );
    });
  }, [enrichedPayments, search, statusFilter, propertyFilter, tenantFilter, monthFilter]);

  const summary = useMemo(() => {
    return filtered.reduce(
      (acc, p) => {
        acc.totalRent += p.rentAmount;
        acc.totalCollected += p.amountPaid;
        acc.totalPending += p.remainingBalance;
        if (p.overdue) acc.overdueAmount += p.remainingBalance;
        return acc;
      },
      { totalRent: 0, totalCollected: 0, totalPending: 0, overdueAmount: 0 }
    );
  }, [filtered]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const selectedAgreement = useMemo(
    () => agreements.find((a) => a.id === payForm.agreementId) ?? null,
    [agreements, payForm.agreementId]
  );

  const existingPeriodEntry = useMemo(() => {
    if (!payForm.agreementId || !payForm.rentMonth) return null;
    const targetId = `${payForm.agreementId}_${payForm.rentMonth}`;
    return payments.find((p) => p.id === targetId) ?? null;
  }, [payments, payForm.agreementId, payForm.rentMonth]);

  const openRecordModal = (prefillPayment?: RentPaymentRecord) => {
    if (prefillPayment) {
      setPayForm({
        agreementId: prefillPayment.agreementId,
        rentMonth: prefillPayment.rentMonth,
        paymentAmount: prefillPayment.remainingBalance,
        paymentDate: getTodayISO(),
        paymentMethod: prefillPayment.paymentMethod,
        transactionRef: '',
        notes: '',
        mode: 'add_installment',
      });
      setRecordOpen(true);
      return;
    }

    if (activeAgreements.length === 0) {
      showToast(
        'No active rental agreements found. Create an active rental agreement first.',
        'error'
      );
      return;
    }
    const first = activeAgreements[0];
    setPayForm({
      agreementId: first.id,
      rentMonth: getCurrentMonthISO(),
      paymentAmount: first.monthlyRent,
      paymentDate: getTodayISO(),
      paymentMethod: 'Bank Transfer',
      transactionRef: '',
      notes: '',
      mode: 'add_installment',
    });
    setRecordOpen(true);
  };

  const livePreview = useMemo(() => {
    if (!selectedAgreement) return null;
    const dueDate = buildDueDate(payForm.rentMonth, selectedAgreement.paymentDueDay);
    const rentAmount = selectedAgreement.monthlyRent;
    const currentPaid = existingPeriodEntry?.amountPaid ?? 0;
    const nextTotal =
      existingPeriodEntry && payForm.mode === 'add_installment'
        ? currentPaid + Number(payForm.paymentAmount || 0)
        : Number(payForm.paymentAmount || 0);
    const valid = nextTotal >= 0 && nextTotal <= rentAmount;
    const calc = computePaymentStatus(
      rentAmount,
      Math.min(Math.max(0, nextTotal), rentAmount),
      dueDate
    );
    return {
      rentAmount,
      currentPaid,
      nextTotal,
      valid,
      dueDate,
      ...calc,
    };
  }, [selectedAgreement, existingPeriodEntry, payForm]);

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedAgreement || !livePreview) return;

    if (!/^[0-9]{4}-[0-9]{2}$/.test(payForm.rentMonth)) {
      showToast('Select a valid billing month (YYYY-MM).', 'error');
      return;
    }
    if (!Number.isFinite(Number(payForm.paymentAmount)) || Number(payForm.paymentAmount) < 0) {
      showToast('Payment amount cannot be negative.', 'error');
      return;
    }
    if (!livePreview.valid) {
      showToast(
        `Total paid (${formatPKR(livePreview.nextTotal)}) cannot exceed monthly rent (${formatPKR(
          livePreview.rentAmount
        )}).`,
        'error'
      );
      return;
    }

    setBusy(true);
    try {
      await recordRentPayment(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        {
          agreement: selectedAgreement,
          rentMonth: payForm.rentMonth,
          paymentAmount: Number(payForm.paymentAmount),
          paymentDate: payForm.paymentDate,
          paymentMethod: payForm.paymentMethod,
          transactionRef: payForm.transactionRef,
          notes: payForm.notes,
          mode: existingPeriodEntry ? payForm.mode : 'set_total',
        }
      );
      showToast(
        `Payment saved (${livePreview.status}). Remaining balance: ${formatPKR(
          livePreview.remainingBalance
        )}.`,
        'success'
      );
      setRecordOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            {profile?.role === 'tenant'
              ? 'My Rent & Payment History'
              : profile?.role === 'owner'
              ? 'Rent Collection & Payment History'
              : 'Rent & Payment Ledger'}
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Track monthly rent billing, partial installments, overdue balances, and receipts in PKR.
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={() => openRecordModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Record Rent Payment
          </button>
        )}
      </div>

      {/* Financial Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#718096]">Total Rent Billed</p>
          <p className="text-xl font-bold text-[#10264A] font-mono tabular-nums mt-1">
            {formatPKR(summary.totalRent)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#718096]">Total Collected</p>
          <p className="text-xl font-bold text-[#16865B] font-mono tabular-nums mt-1">
            {formatPKR(summary.totalCollected)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#718096]">Outstanding Balance</p>
          <p className="text-xl font-bold text-[#D99A22] font-mono tabular-nums mt-1">
            {formatPKR(summary.totalPending)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#718096]">Overdue Amount</p>
          <p className="text-xl font-bold text-[#D64545] font-mono tabular-nums mt-1">
            {formatPKR(summary.overdueAmount)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden no-print">
        <div className="p-4 border-b border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search payment ID, ref..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <select
            value={propertyFilter}
            onChange={(e) => {
              setPropertyFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <select
            value={tenantFilter}
            onChange={(e) => {
              setTenantFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Tenants</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
            aria-label="Filter by rent month"
          />

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | PaymentStatus);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Pending">Pending</option>
            <option value="Overdue">Overdue</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Banknote}
              title="No rent payments recorded"
              description={
                isStaff
                  ? 'Record monthly rent payments or partial installments against active rental agreements.'
                  : 'No rent payment records match your filter criteria.'
              }
              actionLabel={isStaff ? 'Record Rent Payment' : undefined}
              onAction={isStaff ? () => openRecordModal() : undefined}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                    <th className="py-3 px-4">Payment ID</th>
                    <th className="py-3 px-4">Tenant & Property</th>
                    <th className="py-3 px-4">Month / Due</th>
                    <th className="py-3 px-4 text-right">Rent</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Balance</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {paginated.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F5F7FB]/60">
                      <td className="py-3 px-4">
                        <p className="font-mono font-semibold text-[#173B69]">
                          {p.paymentCode}
                        </p>
                        <p className="text-xs text-[#718096]">{p.paymentMethod}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#10264A]">{p.tenantName}</p>
                        <p className="text-xs text-[#718096]">{p.propertyTitle}</p>
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums">
                        <p className="font-semibold text-[#182235]">
                          {formatRentMonth(p.rentMonth)}
                        </p>
                        <p className="text-[#718096]">Due {formatDate(p.dueDate)}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#182235]">
                        {formatPKR(p.rentAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#16865B]">
                        {formatPKR(p.amountPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#D99A22]">
                        {formatPKR(p.remainingBalance)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={p.effectiveStatus} />
                        {p.overdue && p.effectiveStatus === 'Partially Paid' && (
                          <p className="text-[11px] font-semibold text-[#D64545] mt-0.5">
                            Overdue balance
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(p)}
                            className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                            title="View audit history"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReceiptTarget(p)}
                            className="p-1.5 text-[#10264A] hover:bg-[#10264A]/10 rounded-md cursor-pointer"
                            title="Generate receipt"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {isStaff && p.remainingBalance > 0 && (
                            <button
                              type="button"
                              onClick={() => openRecordModal(p)}
                              className="p-1.5 text-[#16865B] hover:bg-[#16865B]/10 rounded-md cursor-pointer"
                              title="Record installment"
                            >
                              <DollarSign className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={page}
              totalItems={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {/* Record / Update Rent Payment Modal */}
      <Modal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        title="Record Rent Payment"
        subtitle="Atomic ledger update with partial-payment and duplicate-month protection"
        size="lg"
      >
        <form onSubmit={handleSubmitPayment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Rental Agreement *
              </label>
              <select
                required
                value={payForm.agreementId}
                onChange={(e) => {
                  const ag = agreements.find((a) => a.id === e.target.value);
                  setPayForm((f) => ({
                    ...f,
                    agreementId: e.target.value,
                    paymentAmount: ag ? ag.monthlyRent : f.paymentAmount,
                  }));
                }}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {activeAgreements.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.agreementCode} · {a.propertyTitle} ({a.tenantName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Billing Month *
              </label>
              <input
                type="month"
                required
                value={payForm.rentMonth}
                onChange={(e) =>
                  setPayForm((f) => ({ ...f, rentMonth: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          {existingPeriodEntry && (
            <div className="p-3.5 rounded-lg bg-[#D4A72C]/10 border border-[#D4A72C]/40 text-xs space-y-2">
              <p className="font-semibold text-[#10264A]">
                Existing Ledger Entry Found ({existingPeriodEntry.paymentCode})
              </p>
              <p className="text-[#182235] tabular-nums">
                Already paid: <strong>{formatPKR(existingPeriodEntry.amountPaid)}</strong> ·
                Remaining balance:{' '}
                <strong>{formatPKR(existingPeriodEntry.remainingBalance)}</strong>
              </p>
              <div className="flex items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={payForm.mode === 'add_installment'}
                    onChange={() =>
                      setPayForm((f) => ({
                        ...f,
                        mode: 'add_installment',
                        paymentAmount: existingPeriodEntry.remainingBalance,
                      }))
                    }
                  />
                  <span>Add installment to paid amount</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={payForm.mode === 'set_total'}
                    onChange={() =>
                      setPayForm((f) => ({
                        ...f,
                        mode: 'set_total',
                        paymentAmount: existingPeriodEntry.amountPaid,
                      }))
                    }
                  />
                  <span>Correct total paid amount</span>
                </label>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                {existingPeriodEntry && payForm.mode === 'add_installment'
                  ? 'Installment Amount (PKR) *'
                  : 'Amount Paid (PKR) *'}
              </label>
              <input
                type="number"
                min={0}
                required
                value={payForm.paymentAmount}
                onChange={(e) =>
                  setPayForm((f) => ({
                    ...f,
                    paymentAmount: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Payment Date
              </label>
              <input
                type="date"
                value={payForm.paymentDate}
                onChange={(e) =>
                  setPayForm((f) => ({ ...f, paymentDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Payment Method *
              </label>
              <select
                value={payForm.paymentMethod}
                onChange={(e) =>
                  setPayForm((f) => ({
                    ...f,
                    paymentMethod: e.target.value as PaymentMethod,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Online Payment">Online Payment</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Transaction Reference / Receipt #
              </label>
              <input
                type="text"
                maxLength={120}
                value={payForm.transactionRef}
                onChange={(e) =>
                  setPayForm((f) => ({ ...f, transactionRef: e.target.value }))
                }
                placeholder="TXN-984321 / Cheque #"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Notes
              </label>
              <input
                type="text"
                maxLength={1000}
                value={payForm.notes}
                onChange={(e) =>
                  setPayForm((f) => ({ ...f, notes: e.target.value }))
                }
                placeholder="Optional payment remarks"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          {livePreview && (
            <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div>
                <p className="text-[#718096]">Monthly Rent</p>
                <p className="font-bold text-[#10264A] font-mono">
                  {formatPKR(livePreview.rentAmount)}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Resulting Total Paid</p>
                <p
                  className={`font-bold font-mono ${
                    livePreview.valid ? 'text-[#16865B]' : 'text-[#D64545]'
                  }`}
                >
                  {formatPKR(livePreview.nextTotal)}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Remaining Balance</p>
                <p className="font-bold text-[#D99A22] font-mono">
                  {formatPKR(livePreview.remainingBalance)}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Computed Status</p>
                <div className="mt-0.5">
                  <StatusText status={livePreview.status} />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setRecordOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !livePreview?.valid}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Recording...' : 'Save Rent Record'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Audit Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Payment Ledger · ${detailTarget?.paymentCode ?? ''}`}
        subtitle={`${detailTarget?.propertyTitle ?? ''} · ${detailTarget?.rentMonth ?? ''}`}
        size="lg"
      >
        {detailTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] text-xs tabular-nums">
              <div>
                <p className="text-[#718096]">Rent Amount</p>
                <p className="text-base font-bold font-mono text-[#10264A]">
                  {formatPKR(detailTarget.rentAmount)}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Total Paid</p>
                <p className="text-base font-bold font-mono text-[#16865B]">
                  {formatPKR(detailTarget.amountPaid)}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Remaining Balance</p>
                <p className="text-base font-bold font-mono text-[#D99A22]">
                  {formatPKR(detailTarget.remainingBalance)}
                </p>
              </div>
            </div>

            <div className="text-xs space-y-1.5 text-[#182235]">
              <p>
                <span className="text-[#718096]">Tenant:</span> {detailTarget.tenantName}
              </p>
              <p>
                <span className="text-[#718096]">Payment Method:</span>{' '}
                {detailTarget.paymentMethod}
                {detailTarget.transactionRef ? ` · Ref: ${detailTarget.transactionRef}` : ''}
              </p>
              {detailTarget.notes && (
                <p>
                  <span className="text-[#718096]">Notes:</span> {detailTarget.notes}
                </p>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#10264A] flex items-center gap-1.5 mb-2">
                <History className="w-3.5 h-3.5" />
                Payment Audit Trail
              </h4>
              <ul className="space-y-1.5 text-xs bg-[#F5F7FB] border border-[#E2E8F0] rounded-lg p-3">
                {(detailTarget.auditHistory ?? []).map((entry, idx) => (
                  <li key={idx} className="text-[#182235] leading-relaxed">
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* Printable Payment Receipt Modal */}
      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title="Official Rent Payment Receipt"
        size="md"
      >
        {receiptTarget && (
          <div className="space-y-5">
            <div className="border border-[#E2E8F0] rounded-xl p-6 bg-white">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4 mb-4">
                <div className="flex items-center gap-3">
                  <img
                    src={AL_FALAH_LOGO_URL}
                    alt="Al Falah Seal"
                    className="h-14 w-14 object-contain"
                  />
                  <div>
                    <h3 className="text-base font-bold text-[#10264A]">
                      Al Falah Property Management
                    </h3>
                    <p className="text-xs text-[#718096]">Official Rent Receipt</p>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <p className="font-mono font-bold text-[#173B69]">
                    {receiptTarget.paymentCode}
                  </p>
                  <p className="text-[#718096] tabular-nums">
                    {formatDate(receiptTarget.paymentDate || getTodayISO())}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#718096]">Tenant</span>
                  <span className="font-semibold text-[#182235]">
                    {receiptTarget.tenantName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096]">Property</span>
                  <span className="font-semibold text-[#182235]">
                    {receiptTarget.propertyTitle}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096]">Billing Month</span>
                  <span className="font-semibold text-[#182235]">
                    {formatRentMonth(receiptTarget.rentMonth)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096]">Payment Method</span>
                  <span className="font-semibold text-[#182235]">
                    {receiptTarget.paymentMethod}
                  </span>
                </div>
                {receiptTarget.transactionRef && (
                  <div className="flex justify-between">
                    <span className="text-[#718096]">Reference</span>
                    <span className="font-mono text-[#182235]">
                      {receiptTarget.transactionRef}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#718096]">Monthly Rent</span>
                  <span className="font-mono text-[#182235]">
                    {formatPKR(receiptTarget.rentAmount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096]">Amount Paid</span>
                  <span className="font-mono font-bold text-[#16865B]">
                    {formatPKR(receiptTarget.amountPaid)}
                  </span>
                </div>
                <div className="flex justify-between text-sm pt-1 border-t border-dashed border-[#CBD5E1]">
                  <span className="font-bold text-[#10264A]">Remaining Balance</span>
                  <span className="font-mono font-bold text-[#10264A]">
                    {formatPKR(receiptTarget.remainingBalance)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 no-print">
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
