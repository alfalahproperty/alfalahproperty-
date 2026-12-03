import React, { useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Eye,
  Edit3,
  RefreshCw,
  XCircle,
  Upload,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { StatusText } from '../../components/ui/StatusText';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import {
  AgreementStatus,
  RentalAgreementRecord,
  hasManagerPermission,
} from '../../types/pms';
import {
  createRentalAgreement,
  renewRentalAgreement,
  updateRentalAgreement,
  uploadFileToStorage,
} from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { daysUntil, formatDate, formatPKR, getTodayISO } from '../../utils/format';
import {
  isSafeHttpUrl,
  validateDateRange,
  validatePositiveNumber,
  validateUploadFile,
} from '../../utils/validation';

const PAGE_SIZE = 10;

export function AgreementsPage() {
  const { profile } = useAuth();
  const { agreements, properties, tenants } = usePmsData();
  const { showToast } = useToast();

  const isStaff = hasManagerPermission(profile, 'manageAgreements');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AgreementStatus>('all');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<RentalAgreementRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<RentalAgreementRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<RentalAgreementRecord | null>(null);
  const [endTarget, setEndTarget] = useState<RentalAgreementRecord | null>(null);

  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [createForm, setCreateForm] = useState({
    propertyId: '',
    tenantId: '',
    monthlyRent: 45000,
    securityDeposit: 90000,
    startDate: getTodayISO(),
    endDate: '',
    paymentDueDay: 5,
    paymentTerms: 'Rent due monthly on or before the 5th day of each calendar month.',
    documentUrl: '',
  });

  const [editForm, setEditForm] = useState({
    monthlyRent: 45000,
    securityDeposit: 90000,
    startDate: '',
    endDate: '',
    paymentDueDay: 5,
    paymentTerms: '',
    status: 'Active' as AgreementStatus,
    documentUrl: '',
  });

  const [renewForm, setRenewForm] = useState({
    startDate: '',
    endDate: '',
    monthlyRent: 45000,
    securityDeposit: 90000,
    paymentDueDay: 5,
    paymentTerms: '',
  });

  const availableProperties = useMemo(() => {
    const activePropIds = new Set(
      agreements.filter((a) => a.status === 'Active').map((a) => a.propertyId)
    );
    return properties.filter(
      (p) => p.status !== 'Inactive' && !activePropIds.has(p.id)
    );
  }, [properties, agreements]);

  const activeTenants = useMemo(
    () => tenants.filter((t) => t.status === 'active'),
    [tenants]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agreements.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.agreementCode.toLowerCase().includes(q) ||
        a.propertyTitle.toLowerCase().includes(q) ||
        a.tenantName.toLowerCase().includes(q) ||
        a.ownerName.toLowerCase().includes(q)
      );
    });
  }, [agreements, search, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const openCreateModal = () => {
    if (availableProperties.length === 0) {
      showToast(
        'No available properties without an active agreement. Add or free a property first.',
        'error'
      );
      return;
    }
    if (activeTenants.length === 0) {
      showToast('Please add at least one active Tenant first.', 'error');
      return;
    }
    const firstProp = availableProperties[0];
    const start = getTodayISO();
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    const end = nextYear.toISOString().slice(0, 10);

    setCreateForm({
      propertyId: firstProp.id,
      tenantId: activeTenants[0].id,
      monthlyRent: firstProp.monthlyRent,
      securityDeposit: firstProp.securityDeposit,
      startDate: start,
      endDate: end,
      paymentDueDay: 5,
      paymentTerms: 'Rent payable monthly in PKR on or before the due day.',
      documentUrl: '',
    });
    setCreateOpen(true);
  };

  const handlePropertySelect = (propId: string) => {
    const p = properties.find((item) => item.id === propId);
    setCreateForm((f) => ({
      ...f,
      propertyId: propId,
      monthlyRent: p ? p.monthlyRent : f.monthlyRent,
      securityDeposit: p ? p.securityDeposit : f.securityDeposit,
    }));
  };

  const handleDocUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'create' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const errMsg = validateUploadFile(
      file,
      ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
      10
    );
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadFileToStorage(file, 'agreements/docs');
      if (target === 'create') {
        setCreateForm((f) => ({ ...f, documentUrl: url }));
      } else {
        setEditForm((f) => ({ ...f, documentUrl: url }));
      }
      showToast('Agreement document uploaded.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const prop = properties.find((p) => p.id === createForm.propertyId);
    const tenant = tenants.find((t) => t.id === createForm.tenantId);
    if (!prop || !tenant) {
      showToast('Select both a property and a tenant.', 'error');
      return;
    }
    const rentErr = validatePositiveNumber(createForm.monthlyRent, 'Monthly Rent');
    const depErr = validatePositiveNumber(createForm.securityDeposit, 'Security Deposit', true);
    const dateErr = validateDateRange(createForm.startDate, createForm.endDate);
    if (rentErr || depErr || dateErr) {
      showToast(rentErr || depErr || dateErr || 'Invalid agreement fields.', 'error');
      return;
    }

    setBusy(true);
    try {
      await createRentalAgreement(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        {
          property: prop,
          tenant,
          monthlyRent: createForm.monthlyRent,
          securityDeposit: createForm.securityDeposit,
          startDate: createForm.startDate,
          endDate: createForm.endDate,
          paymentDueDay: createForm.paymentDueDay,
          paymentTerms: createForm.paymentTerms,
          documentUrl: createForm.documentUrl,
        }
      );
      showToast('Rental agreement created and property marked Occupied.', 'success');
      setCreateOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (a: RentalAgreementRecord) => {
    setEditTarget(a);
    setEditForm({
      monthlyRent: a.monthlyRent,
      securityDeposit: a.securityDeposit,
      startDate: a.startDate,
      endDate: a.endDate,
      paymentDueDay: a.paymentDueDay,
      paymentTerms: a.paymentTerms ?? '',
      status: a.status,
      documentUrl: a.documentUrl ?? '',
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !editTarget) return;
    const rentErr = validatePositiveNumber(editForm.monthlyRent, 'Monthly Rent');
    const dateErr = validateDateRange(editForm.startDate, editForm.endDate);
    if (rentErr || dateErr) {
      showToast(rentErr || dateErr || 'Validation failed.', 'error');
      return;
    }

    setBusy(true);
    try {
      await updateRentalAgreement(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        editTarget,
        editForm
      );
      showToast('Rental agreement updated.', 'success');
      setEditTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const openRenewModal = (a: RentalAgreementRecord) => {
    const start = a.endDate;
    const nextEnd = new Date(a.endDate + 'T00:00:00');
    nextEnd.setFullYear(nextEnd.getFullYear() + 1);
    setRenewTarget(a);
    setRenewForm({
      startDate: start,
      endDate: nextEnd.toISOString().slice(0, 10),
      monthlyRent: a.monthlyRent,
      securityDeposit: a.securityDeposit,
      paymentDueDay: a.paymentDueDay,
      paymentTerms: a.paymentTerms ?? '',
    });
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !renewTarget) return;
    const dateErr = validateDateRange(renewForm.startDate, renewForm.endDate);
    const rentErr = validatePositiveNumber(renewForm.monthlyRent, 'Monthly Rent');
    if (dateErr || rentErr) {
      showToast(dateErr || rentErr || 'Invalid renewal data.', 'error');
      return;
    }
    setBusy(true);
    try {
      await renewRentalAgreement(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        renewTarget,
        renewForm
      );
      showToast('Agreement renewed successfully. Historical agreement preserved.', 'success');
      setRenewTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEndConfirm = async () => {
    if (!profile || !endTarget) return;
    setBusy(true);
    try {
      await updateRentalAgreement(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        endTarget,
        {
          monthlyRent: endTarget.monthlyRent,
          securityDeposit: endTarget.securityDeposit,
          startDate: endTarget.startDate,
          endDate: endTarget.endDate,
          paymentDueDay: endTarget.paymentDueDay,
          paymentTerms: endTarget.paymentTerms ?? '',
          status: 'Terminated',
          documentUrl: endTarget.documentUrl,
        }
      );
      showToast('Agreement terminated and property returned to Available.', 'info');
      setEndTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            {profile?.role === 'tenant'
              ? 'My Rental Agreement'
              : profile?.role === 'owner'
              ? 'Property Rental Agreements'
              : 'Rental Agreements'}
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Track lease contracts, monthly rent terms, renewals, and expiration dates.
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Agreement
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search agreement ID, property, tenant, or owner..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | AgreementStatus);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Renewed">Renewed</option>
            <option value="Expired">Expired</option>
            <option value="Terminated">Terminated</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileText}
              title="No rental agreements found"
              description={
                isStaff
                  ? 'Create a rental agreement to link a tenant and property and begin rent billing.'
                  : 'No rental agreements are currently associated with your account.'
              }
              actionLabel={isStaff ? 'Create First Agreement' : undefined}
              onAction={isStaff ? openCreateModal : undefined}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                    <th className="py-3 px-4">Agreement</th>
                    <th className="py-3 px-4">Property & Owner</th>
                    <th className="py-3 px-4">Tenant</th>
                    <th className="py-3 px-4 text-right">Monthly Rent</th>
                    <th className="py-3 px-4">Term</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {paginated.map((a) => {
                    const remainingDays = a.status === 'Active' ? daysUntil(a.endDate) : null;
                    const expiringSoon =
                      remainingDays !== null && remainingDays >= 0 && remainingDays <= 30;
                    return (
                      <tr key={a.id} className="hover:bg-[#F5F7FB]/60">
                        <td className="py-3 px-4">
                          <p className="font-mono font-semibold text-[#173B69]">
                            {a.agreementCode}
                          </p>
                          <p className="text-xs text-[#718096]">
                            Due day: {a.paymentDueDay}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#10264A]">
                            {a.propertyTitle}
                          </p>
                          <p className="text-xs text-[#718096]">{a.ownerName}</p>
                        </td>
                        <td className="py-3 px-4 font-medium text-[#182235]">
                          {a.tenantName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#10264A] tabular-nums">
                          {formatPKR(a.monthlyRent)}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#718096] tabular-nums">
                          <div>
                            {formatDate(a.startDate)} – {formatDate(a.endDate)}
                          </div>
                          {expiringSoon && (
                            <div className="text-[#D99A22] font-semibold">
                              Expires in {remainingDays} day(s)
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={a.status} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailTarget(a)}
                              className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                              title="View agreement"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {isStaff && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(a)}
                                  className="p-1.5 text-[#10264A] hover:bg-[#10264A]/10 rounded-md cursor-pointer"
                                  title="Edit agreement"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                {a.status === 'Active' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openRenewModal(a)}
                                      className="p-1.5 text-[#16865B] hover:bg-[#16865B]/10 rounded-md cursor-pointer"
                                      title="Renew agreement"
                                    >
                                      <RefreshCw className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEndTarget(a)}
                                      className="p-1.5 text-[#D64545] hover:bg-[#D64545]/10 rounded-md cursor-pointer"
                                      title="End / Terminate agreement"
                                    >
                                      <XCircle className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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

      {/* Create Agreement Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Rental Agreement"
        subtitle="Links an available property, its owner, and an active tenant"
        size="lg"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Property *
              </label>
              <select
                required
                value={createForm.propertyId}
                onChange={(e) => handlePropertySelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {availableProperties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.propertyCode} · {p.title} ({p.ownerName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Tenant *
              </label>
              <select
                required
                value={createForm.tenantId}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, tenantId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {activeTenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tenantCode} · {t.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Monthly Rent (PKR) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={createForm.monthlyRent}
                onChange={(e) =>
                  setCreateForm((f) => ({
                    ...f,
                    monthlyRent: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Security Deposit (PKR) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={createForm.securityDeposit}
                onChange={(e) =>
                  setCreateForm((f) => ({
                    ...f,
                    securityDeposit: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Payment Due Day (1–28)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                required
                value={createForm.paymentDueDay}
                onChange={(e) =>
                  setCreateForm((f) => ({
                    ...f,
                    paymentDueDay: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={createForm.startDate}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, startDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                End Date *
              </label>
              <input
                type="date"
                required
                value={createForm.endDate}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, endDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Payment & Lease Terms
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={createForm.paymentTerms}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, paymentTerms: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#10264A] bg-[#F5F7FB] border border-[#CBD5E1] rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : 'Attach Signed Agreement (PDF/Image)'}
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => handleDocUpload(e, 'create')}
                className="hidden"
                disabled={uploading}
              />
            </label>
            {createForm.documentUrl && (
              <span className="text-xs font-medium text-[#16865B]">
                Document attached
              </span>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || uploading}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create Agreement'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Agreement Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit Agreement · ${editTarget?.agreementCode ?? ''}`}
        size="lg"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Monthly Rent (PKR)
              </label>
              <input
                type="number"
                min={1}
                required
                value={editForm.monthlyRent}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, monthlyRent: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Security Deposit (PKR)
              </label>
              <input
                type="number"
                min={0}
                required
                value={editForm.securityDeposit}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    securityDeposit: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Status
              </label>
              <select
                value={editForm.status}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    status: e.target.value as AgreementStatus,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="Active">Active</option>
                <option value="Expired">Expired</option>
                <option value="Terminated">Terminated</option>
                <option value="Renewed">Renewed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={editForm.startDate}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, startDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                End Date
              </label>
              <input
                type="date"
                required
                value={editForm.endDate}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, endDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Due Day (1–28)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                required
                value={editForm.paymentDueDay}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    paymentDueDay: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Payment Terms
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={editForm.paymentTerms}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, paymentTerms: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#10264A] bg-[#F5F7FB] border border-[#CBD5E1] rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : editForm.documentUrl ? 'Replace Agreement Document' : 'Attach Signed Agreement (PDF/Image)'}
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => handleDocUpload(e, 'edit')}
                className="hidden"
                disabled={uploading}
              />
            </label>
            {editForm.documentUrl && isSafeHttpUrl(editForm.documentUrl) && (
              <a
                href={editForm.documentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16865B] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Document attached (View)
              </a>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || uploading}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Updating...' : 'Update Agreement'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Renew Modal */}
      <Modal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        title={`Renew Agreement · ${renewTarget?.agreementCode ?? ''}`}
        subtitle="Preserves the current agreement as Renewed and issues a new Active contract"
        size="md"
      >
        <form onSubmit={handleRenewSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                New Start Date
              </label>
              <input
                type="date"
                required
                value={renewForm.startDate}
                onChange={(e) =>
                  setRenewForm((f) => ({ ...f, startDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                New End Date
              </label>
              <input
                type="date"
                required
                value={renewForm.endDate}
                onChange={(e) =>
                  setRenewForm((f) => ({ ...f, endDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Monthly Rent (PKR)
              </label>
              <input
                type="number"
                min={1}
                required
                value={renewForm.monthlyRent}
                onChange={(e) =>
                  setRenewForm((f) => ({ ...f, monthlyRent: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Due Day (1–28)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                required
                value={renewForm.paymentDueDay}
                onChange={(e) =>
                  setRenewForm((f) => ({
                    ...f,
                    paymentDueDay: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setRenewTarget(null)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#16865B] hover:bg-[#126B49] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Renewing...' : 'Confirm Renewal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Agreement · ${detailTarget?.agreementCode ?? ''}`}
        subtitle={detailTarget?.propertyTitle}
        size="lg"
      >
        {detailTarget && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
              <div>
                <p className="text-xs text-[#718096]">Monthly Rent</p>
                <p className="font-bold font-mono text-[#10264A] tabular-nums">
                  {formatPKR(detailTarget.monthlyRent)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Security Deposit</p>
                <p className="font-bold font-mono text-[#10264A] tabular-nums">
                  {formatPKR(detailTarget.securityDeposit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Due Day</p>
                <p className="font-semibold text-[#182235] tabular-nums">
                  Day {detailTarget.paymentDueDay} of month
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Status</p>
                <div className="mt-1">
                  <StatusText status={detailTarget.status} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <p>
                <span className="text-[#718096]">Property Owner:</span>{' '}
                <strong className="text-[#182235]">{detailTarget.ownerName}</strong>
              </p>
              <p>
                <span className="text-[#718096]">Tenant:</span>{' '}
                <strong className="text-[#182235]">{detailTarget.tenantName}</strong>
              </p>
              <p>
                <span className="text-[#718096]">Start Date:</span>{' '}
                <span className="tabular-nums">{formatDate(detailTarget.startDate)}</span>
              </p>
              <p>
                <span className="text-[#718096]">End Date:</span>{' '}
                <span className="tabular-nums">{formatDate(detailTarget.endDate)}</span>
              </p>
            </div>

            {detailTarget.paymentTerms && (
              <div className="p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <p className="text-xs font-semibold text-[#718096] mb-1">
                  Payment & Lease Terms
                </p>
                <p className="text-xs text-[#182235] leading-relaxed">
                  {detailTarget.paymentTerms}
                </p>
              </div>
            )}

            {detailTarget.documentUrl && isSafeHttpUrl(detailTarget.documentUrl) && (
              <a
                href={detailTarget.documentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#173B69] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View Attached Agreement Document
              </a>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(endTarget)}
        onClose={() => setEndTarget(null)}
        onConfirm={handleEndConfirm}
        title="Terminate Rental Agreement"
        message={`Ending agreement ${endTarget?.agreementCode} will preserve the agreement in history and mark "${endTarget?.propertyTitle}" as Available. Continue?`}
        confirmLabel="Terminate Agreement"
        danger
        loading={busy}
      />
    </div>
  );
}
