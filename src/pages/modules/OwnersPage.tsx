import React, { useMemo, useState } from 'react';
import {
  UserCheck,
  Plus,
  Search,
  Eye,
  Edit3,
  Power,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { StatusText } from '../../components/ui/StatusText';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import { OwnerRecord, hasManagerPermission } from '../../types/pms';
import {
  saveOwner,
  toggleOwnerStatus,
  uploadFileToStorage,
} from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { formatDate, formatPKR, generateCode } from '../../utils/format';
import {
  isValidEmail,
  isValidPhone,
  validateUploadFile,
} from '../../utils/validation';

const PAGE_SIZE = 10;

export function OwnersPage() {
  const { profile } = useAuth();
  const { owners, users, properties, agreements, payments } = usePmsData();
  const { showToast } = useToast();

  const isStaff = hasManagerPermission(profile, 'manageOwners');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OwnerRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<OwnerRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    ownerCode: '',
    userId: '',
    fullName: '',
    email: '',
    phone: '',
    cnic: '',
    address: '',
    profileImage: '',
    status: 'active' as 'active' | 'inactive',
  });

  const ownerPortalUsers = useMemo(
    () => users.filter((u) => u.role === 'owner' && u.status === 'active'),
    [users]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return owners.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.ownerCode.toLowerCase().includes(q) ||
        o.fullName.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q)
      );
    });
  }, [owners, search, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ownerCode: generateCode('OWN'),
      userId: '',
      fullName: '',
      email: '',
      phone: '',
      cnic: '',
      address: '',
      profileImage: '',
      status: 'active',
    });
    setFormOpen(true);
  };

  const openEdit = (o: OwnerRecord) => {
    setEditing(o);
    setForm({
      ownerCode: o.ownerCode,
      userId: o.userId ?? '',
      fullName: o.fullName,
      email: o.email,
      phone: o.phone,
      cnic: o.cnic ?? '',
      address: o.address ?? '',
      profileImage: o.profileImage ?? '',
      status: o.status,
    });
    setFormOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const errMsg = validateUploadFile(
      file,
      ['image/jpeg', 'image/png', 'image/webp'],
      3
    );
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadFileToStorage(file, `owners/${form.ownerCode}`);
      setForm((f) => ({ ...f, profileImage: url }));
      showToast('Owner photo uploaded.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (form.fullName.trim().length < 2) {
      showToast('Owner full name is required.', 'error');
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
      await saveOwner(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        { id: editing?.id, ...form }
      );
      showToast(
        editing ? 'Owner record updated.' : 'Owner added successfully.',
        'success'
      );
      setFormOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (o: OwnerRecord) => {
    if (!profile) return;
    try {
      await toggleOwnerStatus(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        o
      );
      showToast(`${o.fullName} marked ${o.status === 'active' ? 'inactive' : 'active'}.`, 'info');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const ownerProperties = useMemo(() => {
    if (!detailTarget) return [];
    return properties.filter((p) => p.ownerId === detailTarget.id);
  }, [detailTarget, properties]);

  const ownerAgreements = useMemo(() => {
    if (!detailTarget) return [];
    return agreements.filter((a) => a.ownerId === detailTarget.id);
  }, [detailTarget, agreements]);

  const ownerPayments = useMemo(() => {
    if (!detailTarget) return [];
    return payments.filter((p) => p.ownerId === detailTarget.id);
  }, [detailTarget, payments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">Property Owners</h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Maintain owner profiles, linked properties, and rental payout summaries.
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Owner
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
              placeholder="Search owner ID, name, email, or phone..."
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
              icon={UserCheck}
              title="No owners registered"
              description="Add property owners so you can link properties, rental agreements, and rent collections."
              actionLabel={isStaff ? 'Add First Owner' : undefined}
              onAction={isStaff ? openCreate : undefined}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                    <th className="py-3 px-4">Owner</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Properties</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {paginated.map((o) => {
                    const propCount = properties.filter((p) => p.ownerId === o.id).length;
                    return (
                      <tr key={o.id} className="hover:bg-[#F5F7FB]/60">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#10264A]">{o.fullName}</p>
                          <p className="text-xs font-mono text-[#718096]">
                            {o.ownerCode}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-[#182235]">{o.phone}</p>
                          <p className="text-xs text-[#718096]">{o.email}</p>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[#182235]">
                          {propCount}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#718096] tabular-nums">
                          {formatDate(o.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={o.status} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailTarget(o)}
                              className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                              title="View owner portfolio"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {isStaff && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEdit(o)}
                                  className="p-1.5 text-[#10264A] hover:bg-[#10264A]/10 rounded-md cursor-pointer"
                                  title="Edit owner"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(o)}
                                  className="p-1.5 text-[#718096] hover:bg-slate-100 rounded-md cursor-pointer"
                                  title={
                                    o.status === 'active'
                                      ? 'Deactivate owner'
                                      : 'Activate owner'
                                  }
                                >
                                  <Power className="w-4 h-4" />
                                </button>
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

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Owner · ${editing.ownerCode}` : 'Add Property Owner'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Owner ID
              </label>
              <input
                type="text"
                disabled
                value={form.ownerCode}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                CNIC (Optional, Restricted Access)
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
                Link Owner Portal Account (Optional)
              </label>
              <select
                value={form.userId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, userId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="">Not linked to portal login</option>
                {ownerPortalUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Address
            </label>
            <input
              type="text"
              maxLength={300}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#10264A] bg-[#F5F7FB] border border-[#CBD5E1] rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : 'Upload Profile Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
              {form.profileImage && (
                <span className="text-xs text-[#16865B] font-medium">
                  Image attached
                </span>
              )}
            </div>

            <select
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  status: e.target.value as 'active' | 'inactive',
                }))
              }
              className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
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
              disabled={busy || uploading}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : editing ? 'Update Owner' : 'Save Owner'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Owner Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.fullName ?? ''}
        subtitle={`${detailTarget?.ownerCode} · ${detailTarget?.email}`}
        size="xl"
      >
        {detailTarget && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] text-sm">
              <div>
                <p className="text-xs text-[#718096]">Phone & Address</p>
                <p className="font-semibold text-[#182235]">{detailTarget.phone}</p>
                <p className="text-xs text-[#718096]">{detailTarget.address || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">CNIC (Staff Access)</p>
                <p className="font-mono text-sm text-[#182235]">
                  {detailTarget.cnic || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Total Rent Collected</p>
                <p className="text-base font-bold text-[#16865B] font-mono tabular-nums">
                  {formatPKR(
                    ownerPayments.reduce((sum, p) => sum + p.amountPaid, 0)
                  )}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#10264A] mb-2">
                Owned Properties ({ownerProperties.length})
              </h4>
              {ownerProperties.length === 0 ? (
                <p className="text-xs text-[#718096]">No properties assigned.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {ownerProperties.map((p) => (
                    <div
                      key={p.id}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#173B69]">
                          {p.propertyCode}
                        </span>{' '}
                        · <span className="font-medium text-[#182235]">{p.title}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-mono tabular-nums">
                          {formatPKR(p.monthlyRent)}
                        </span>
                        <StatusText status={p.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="text-sm font-bold text-[#10264A] mb-2">
                  Rental Agreements ({ownerAgreements.length})
                </h4>
                <div className="space-y-1.5 text-xs">
                  {ownerAgreements.map((a) => (
                    <div
                      key={a.id}
                      className="p-2.5 rounded-lg border border-[#E2E8F0] flex justify-between"
                    >
                      <span>
                        {a.agreementCode} · {a.tenantName}
                      </span>
                      <StatusText status={a.status} />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#10264A] mb-2">
                  Recent Payments ({ownerPayments.length})
                </h4>
                <div className="space-y-1.5 text-xs">
                  {ownerPayments.slice(0, 5).map((pay) => (
                    <div
                      key={pay.id}
                      className="p-2.5 rounded-lg border border-[#E2E8F0] flex justify-between tabular-nums"
                    >
                      <span>
                        {pay.rentMonth} · {pay.propertyTitle}
                      </span>
                      <span className="font-mono font-semibold text-[#10264A]">
                        {formatPKR(pay.amountPaid)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
