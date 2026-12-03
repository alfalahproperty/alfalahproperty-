import React, { useMemo, useState } from 'react';
import { UserSquare2, Plus, Search, Eye, Edit3, Power } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { StatusText } from '../../components/ui/StatusText';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import { TenantRecord, hasManagerPermission } from '../../types/pms';
import { saveTenant, toggleTenantStatus } from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { formatDate, formatPKR, generateCode, maskCnic } from '../../utils/format';
import { isValidEmail, isValidPhone } from '../../utils/validation';

const PAGE_SIZE = 10;

export function TenantsPage() {
  const { profile } = useAuth();
  const { tenants, users, agreements, payments } = usePmsData();
  const { showToast } = useToast();

  const isStaff = hasManagerPermission(profile, 'manageTenants');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TenantRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<TenantRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    tenantCode: '',
    userId: '',
    fullName: '',
    email: '',
    phone: '',
    cnic: '',
    address: '',
    status: 'active' as 'active' | 'inactive',
  });

  const tenantPortalUsers = useMemo(
    () => users.filter((u) => u.role === 'tenant' && u.status === 'active'),
    [users]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.tenantCode.toLowerCase().includes(q) ||
        t.fullName.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        (t.assignedPropertyTitle ?? '').toLowerCase().includes(q)
      );
    });
  }, [tenants, search, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      tenantCode: generateCode('TEN'),
      userId: '',
      fullName: '',
      email: '',
      phone: '',
      cnic: '',
      address: '',
      status: 'active',
    });
    setFormOpen(true);
  };

  const openEdit = (t: TenantRecord) => {
    setEditing(t);
    setForm({
      tenantCode: t.tenantCode,
      userId: t.userId ?? '',
      fullName: t.fullName,
      email: t.email,
      phone: t.phone,
      cnic: t.cnic ?? '',
      address: t.address ?? '',
      status: t.status,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (form.fullName.trim().length < 2) {
      showToast('Tenant full name is required.', 'error');
      return;
    }
    if (!isValidEmail(form.email)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    if (!isValidPhone(form.phone)) {
      showToast('Please enter a valid phone number.', 'error');
      return;
    }

    setBusy(true);
    try {
      await saveTenant(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        { id: editing?.id, ...form }
      );
      showToast(
        editing ? 'Tenant record updated.' : 'Tenant added successfully.',
        'success'
      );
      setFormOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (t: TenantRecord) => {
    if (!profile) return;
    try {
      await toggleTenantStatus(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        t
      );
      showToast(`${t.fullName} marked ${t.status === 'active' ? 'inactive' : 'active'}.`, 'info');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const tenantAgreements = useMemo(() => {
    if (!detailTarget) return [];
    return agreements.filter((a) => a.tenantId === detailTarget.id);
  }, [detailTarget, agreements]);

  const tenantPayments = useMemo(() => {
    if (!detailTarget) return [];
    return payments.filter((p) => p.tenantId === detailTarget.id);
  }, [detailTarget, payments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            {profile?.role === 'owner' ? 'My Tenants' : 'Tenant Directory'}
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            {isStaff
              ? 'Manage tenant records, property assignments, lease dates, and portal access.'
              : 'View tenants residing in your properties and their active lease status.'}
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Tenant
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
              placeholder="Search tenant ID, name, email, phone, or assigned property..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={UserSquare2}
              title="No tenants found"
              description={
                isStaff
                  ? 'Add tenants here, then connect them to a property through a Rental Agreement.'
                  : 'No tenants are currently assigned to your properties.'
              }
              actionLabel={isStaff ? 'Add First Tenant' : undefined}
              onAction={isStaff ? openCreate : undefined}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                    <th className="py-3 px-4">Tenant</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Assigned Property</th>
                    <th className="py-3 px-4">Lease Period</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {paginated.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F5F7FB]/60">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#10264A]">{t.fullName}</p>
                        <p className="text-xs font-mono text-[#718096]">
                          {t.tenantCode}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#182235]">{t.phone}</p>
                        <p className="text-xs text-[#718096]">{t.email}</p>
                      </td>
                      <td className="py-3 px-4 text-[#182235]">
                        {t.assignedPropertyTitle || (
                          <span className="text-xs text-[#718096]">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#718096] tabular-nums">
                        {t.rentalStartDate
                          ? `${formatDate(t.rentalStartDate)} – ${formatDate(
                              t.rentalEndDate
                            )}`
                          : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={t.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(t)}
                            className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                            title="View tenant details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isStaff && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(t)}
                                className="p-1.5 text-[#10264A] hover:bg-[#10264A]/10 rounded-md cursor-pointer"
                                title="Edit tenant"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(t)}
                                className="p-1.5 text-[#718096] hover:bg-slate-100 rounded-md cursor-pointer"
                                title={
                                  t.status === 'active'
                                    ? 'Deactivate tenant'
                                    : 'Activate tenant'
                                }
                              >
                                <Power className="w-4 h-4" />
                              </button>
                            </>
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

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Tenant · ${editing.tenantCode}` : 'Add Tenant'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Tenant ID
              </label>
              <input
                type="text"
                disabled
                value={form.tenantCode}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F5F7FB] border border-[#E2E8F0] rounded-lg text-[#718096]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.fullName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fullName: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                maxLength={160}
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                maxLength={30}
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                CNIC (Restricted Access)
              </label>
              <input
                type="text"
                maxLength={30}
                value={form.cnic}
                onChange={(e) => setForm((f) => ({ ...f, cnic: e.target.value }))}
                placeholder="36502-1234567-1"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Link Tenant Portal Account
              </label>
              <select
                value={form.userId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, userId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="">Not linked to portal login</option>
                {tenantPortalUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as 'active' | 'inactive',
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Permanent Address
            </label>
            <input
              type="text"
              maxLength={300}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : editing ? 'Update Tenant' : 'Save Tenant'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.fullName ?? ''}
        subtitle={`${detailTarget?.tenantCode} · ${detailTarget?.email}`}
        size="xl"
      >
        {detailTarget && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] text-sm">
              <div>
                <p className="text-xs text-[#718096]">Contact</p>
                <p className="font-semibold text-[#182235]">{detailTarget.phone}</p>
                <p className="text-xs text-[#718096]">{detailTarget.address || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">CNIC</p>
                <p className="font-mono text-sm text-[#182235]">
                  {isStaff
                    ? detailTarget.cnic || 'Not provided'
                    : maskCnic(detailTarget.cnic)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Assigned Property</p>
                <p className="font-semibold text-[#10264A]">
                  {detailTarget.assignedPropertyTitle || 'Unassigned'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="text-sm font-bold text-[#10264A] mb-2">
                  Rental Agreements ({tenantAgreements.length})
                </h4>
                <div className="space-y-2 text-xs">
                  {tenantAgreements.length === 0 ? (
                    <p className="text-[#718096]">No agreements on file.</p>
                  ) : (
                    tenantAgreements.map((a) => (
                      <div
                        key={a.id}
                        className="p-3 rounded-lg border border-[#E2E8F0] flex justify-between items-center"
                      >
                        <div>
                          <p className="font-semibold text-[#10264A]">
                            {a.agreementCode} · {a.propertyTitle}
                          </p>
                          <p className="text-[#718096] tabular-nums">
                            {formatDate(a.startDate)} – {formatDate(a.endDate)}
                          </p>
                        </div>
                        <StatusText status={a.status} />
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-[#10264A] mb-2">
                  Payment History ({tenantPayments.length})
                </h4>
                <div className="space-y-2 text-xs">
                  {tenantPayments.length === 0 ? (
                    <p className="text-[#718096]">No rent payments recorded.</p>
                  ) : (
                    tenantPayments.slice(0, 6).map((pay) => (
                      <div
                        key={pay.id}
                        className="p-3 rounded-lg border border-[#E2E8F0] flex justify-between items-center tabular-nums"
                      >
                        <div>
                          <p className="font-semibold text-[#10264A]">
                            {pay.rentMonth} ({pay.paymentCode})
                          </p>
                          <p className="text-[#718096]">
                            Paid {formatPKR(pay.amountPaid)} · Bal{' '}
                            {formatPKR(pay.remainingBalance)}
                          </p>
                        </div>
                        <StatusText status={pay.status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
