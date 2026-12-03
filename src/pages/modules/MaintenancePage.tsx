import React, { useMemo, useState } from 'react';
import { Wrench, Plus, Search, Eye, Edit3, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { StatusText } from '../../components/ui/StatusText';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import {
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceRequestRecord,
  MaintenanceStatus,
  hasManagerPermission,
} from '../../types/pms';
import {
  submitMaintenanceRequest,
  updateMaintenanceStatus,
  uploadFileToStorage,
} from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { formatDate } from '../../utils/format';
import { validateUploadFile } from '../../utils/validation';

const CATEGORIES: MaintenanceCategory[] = [
  'Plumbing',
  'Electrical',
  'Structural',
  'Cleaning',
  'General Repair',
  'Other',
];

const PRIORITIES: MaintenancePriority[] = ['Low', 'Medium', 'High', 'Urgent'];
const STATUSES: MaintenanceStatus[] = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Completed',
  'Rejected',
];

const PAGE_SIZE = 10;

export function MaintenancePage() {
  const { profile } = useAuth();
  const { maintenanceRequests, properties, tenants, users } = usePmsData();
  const { showToast } = useToast();

  const isStaff = hasManagerPermission(profile, 'manageMaintenance');
  const isTenant = profile?.role === 'tenant';
  const canSubmit = isStaff || isTenant;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MaintenanceStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | MaintenancePriority>('all');
  const [page, setPage] = useState(1);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [updateTarget, setUpdateTarget] = useState<MaintenanceRequestRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<MaintenanceRequestRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [submitForm, setSubmitForm] = useState({
    propertyId: '',
    title: '',
    description: '',
    category: 'Plumbing' as MaintenanceCategory,
    priority: 'Medium' as MaintenancePriority,
    images: [] as string[],
  });

  const [updateForm, setUpdateForm] = useState({
    status: 'Under Review' as MaintenanceStatus,
    priority: 'Medium' as MaintenancePriority,
    managerId: '',
    resolutionNotes: '',
  });

  const managers = useMemo(
    () =>
      users.filter(
        (u) =>
          (u.role === 'manager' || u.role === 'admin') && u.status === 'active'
      ),
    [users]
  );

  const eligibleProperties = useMemo(() => {
    if (isTenant) {
      return properties.filter((p) => p.currentTenantUid === profile?.uid);
    }
    return properties.filter((p) => Boolean(p.currentTenantId));
  }, [properties, isTenant, profile?.uid]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return maintenanceRequests.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && m.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        m.requestCode.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.propertyTitle.toLowerCase().includes(q) ||
        m.tenantName.toLowerCase().includes(q)
      );
    });
  }, [maintenanceRequests, search, statusFilter, priorityFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const openSubmitModal = () => {
    if (eligibleProperties.length === 0) {
      showToast(
        isTenant
          ? 'You must be assigned to an active rented property before submitting a maintenance request.'
          : 'No occupied properties available for maintenance logging.',
        'error'
      );
      return;
    }
    setSubmitForm({
      propertyId: eligibleProperties[0].id,
      title: '',
      description: '',
      category: 'Plumbing',
      priority: 'Medium',
      images: [],
    });
    setSubmitOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    if (submitForm.images.length + files.length > 5) {
      showToast('Maximum 5 attachments allowed.', 'error');
      return;
    }
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const f of files) {
        const errMsg = validateUploadFile(
          f,
          ['image/jpeg', 'image/png', 'image/webp'],
          5
        );
        if (errMsg) {
          showToast(errMsg, 'error');
          continue;
        }
        const url = await uploadFileToStorage(f, 'maintenance/attachments');
        urls.push(url);
      }
      if (urls.length > 0) {
        setSubmitForm((prev) => ({
          ...prev,
          images: [...prev.images, ...urls].slice(0, 5),
        }));
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const prop = properties.find((p) => p.id === submitForm.propertyId);
    if (!prop) {
      showToast('Select a valid property.', 'error');
      return;
    }
    if (!submitForm.title.trim() || !submitForm.description.trim()) {
      showToast('Title and description are required.', 'error');
      return;
    }

    const matchedTenant = tenants.find(
      (t) => t.id === prop.currentTenantId || t.userId === profile.uid
    );
    const tenantId = prop.currentTenantId || matchedTenant?.id || profile.uid;
    const tenantName = prop.currentTenantName || matchedTenant?.fullName || profile.fullName;
    const tenantUid = prop.currentTenantUid || matchedTenant?.userId || profile.uid;

    setBusy(true);
    try {
      await submitMaintenanceRequest(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        {
          property: prop,
          tenantId,
          tenantName,
          tenantUid,
          title: submitForm.title,
          description: submitForm.description,
          category: submitForm.category,
          priority: submitForm.priority,
          images: submitForm.images,
        }
      );
      showToast('Maintenance request submitted.', 'success');
      setSubmitOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const openUpdateModal = (req: MaintenanceRequestRecord) => {
    setUpdateTarget(req);
    setUpdateForm({
      status: req.status,
      priority: req.priority,
      managerId: req.managerId ?? '',
      resolutionNotes: req.resolutionNotes ?? '',
    });
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !updateTarget) return;
    setBusy(true);
    try {
      await updateMaintenanceStatus(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        updateTarget,
        updateForm
      );
      showToast('Maintenance ticket updated.', 'success');
      setUpdateTarget(null);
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
            Maintenance & Repair Requests
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Track repair tickets, priority levels, resolution notes, and status history.
          </p>
        </div>
        {canSubmit && (
          <button
            type="button"
            onClick={openSubmitModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Submit Maintenance Request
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
              placeholder="Search request ID, title, property, or tenant..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as 'all' | MaintenancePriority);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | MaintenanceStatus);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Wrench}
              title="No maintenance requests found"
              description="Submitted repair tickets and resolution logs will appear here."
              actionLabel={canSubmit ? 'Submit New Request' : undefined}
              onAction={canSubmit ? openSubmitModal : undefined}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                    <th className="py-3 px-4">Request</th>
                    <th className="py-3 px-4">Property & Tenant</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {paginated.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F5F7FB]/60">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#10264A]">{m.title}</p>
                        <p className="text-xs font-mono text-[#718096]">
                          {m.requestCode}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#182235]">
                          {m.propertyTitle}
                        </p>
                        <p className="text-xs text-[#718096]">{m.tenantName}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#182235]">
                        {m.category}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={m.priority} />
                      </td>
                      <td className="py-3 px-4 text-xs text-[#718096] tabular-nums">
                        {formatDate(m.requestDate)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={m.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(m)}
                            className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                            title="View ticket details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isStaff &&
                            (profile?.role === 'admin' ||
                              !['Completed', 'Rejected'].includes(m.status)) && (
                              <button
                                type="button"
                                onClick={() => openUpdateModal(m)}
                                className="p-1.5 text-[#10264A] hover:bg-[#10264A]/10 rounded-md cursor-pointer"
                                title="Update status"
                              >
                                <Edit3 className="w-4 h-4" />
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

      {/* Submit Request Modal */}
      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit Maintenance Request"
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
                value={submitForm.propertyId}
                onChange={(e) =>
                  setSubmitForm((f) => ({ ...f, propertyId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {eligibleProperties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.propertyCode} · {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Request Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={submitForm.title}
                onChange={(e) =>
                  setSubmitForm((f) => ({ ...f, title: e.target.value }))
                }
                placeholder="e.g. Kitchen sink pipe leakage"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Category *
              </label>
              <select
                value={submitForm.category}
                onChange={(e) =>
                  setSubmitForm((f) => ({
                    ...f,
                    category: e.target.value as MaintenanceCategory,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Priority *
              </label>
              <select
                value={submitForm.priority}
                onChange={(e) =>
                  setSubmitForm((f) => ({
                    ...f,
                    priority: e.target.value as MaintenancePriority,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Issue Description *
            </label>
            <textarea
              rows={4}
              required
              maxLength={2000}
              value={submitForm.description}
              onChange={(e) =>
                setSubmitForm((f) => ({ ...f, description: e.target.value }))
              }
              placeholder="Describe the repair issue, room location, and preferred visit timing..."
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#182235]">
                Attached Photos (Optional, {submitForm.images.length}/5)
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#10264A] bg-[#F5F7FB] border border-[#CBD5E1] rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : 'Attach Photos'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>
            {submitForm.images.length > 0 && (
              <div className="flex gap-2 flex-wrap mt-2">
                {submitForm.images.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative w-20 h-20 rounded-lg overflow-hidden border border-[#E2E8F0]"
                  >
                    <img
                      src={url}
                      alt={`Attachment ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSubmitForm((f) => ({
                          ...f,
                          images: f.images.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setSubmitOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || uploading}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Status Modal */}
      <Modal
        open={Boolean(updateTarget)}
        onClose={() => setUpdateTarget(null)}
        title={`Update Request · ${updateTarget?.requestCode ?? ''}`}
        subtitle={updateTarget?.title}
        size="md"
      >
        <form onSubmit={handleUpdateSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Request Status
              </label>
              <select
                value={updateForm.status}
                onChange={(e) =>
                  setUpdateForm((f) => ({
                    ...f,
                    status: e.target.value as MaintenanceStatus,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Priority
              </label>
              <select
                value={updateForm.priority}
                onChange={(e) =>
                  setUpdateForm((f) => ({
                    ...f,
                    priority: e.target.value as MaintenancePriority,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Assigned Property Manager
            </label>
            <select
              value={updateForm.managerId}
              onChange={(e) =>
                setUpdateForm((f) => ({ ...f, managerId: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
            >
              <option value="">Unassigned</option>
              {managers.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Resolution / Technician Notes
            </label>
            <textarea
              rows={3}
              maxLength={1500}
              value={updateForm.resolutionNotes}
              onChange={(e) =>
                setUpdateForm((f) => ({ ...f, resolutionNotes: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setUpdateTarget(null)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Updating...' : 'Save Update'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Request Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.title ?? ''}
        subtitle={`${detailTarget?.requestCode ?? ''} · ${detailTarget?.propertyTitle ?? ''}`}
        size="lg"
      >
        {detailTarget && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] text-xs">
              <div>
                <p className="text-[#718096]">Category</p>
                <p className="font-semibold text-[#182235]">{detailTarget.category}</p>
              </div>
              <div>
                <p className="text-[#718096]">Priority</p>
                <div className="mt-0.5">
                  <StatusText status={detailTarget.priority} />
                </div>
              </div>
              <div>
                <p className="text-[#718096]">Status</p>
                <div className="mt-0.5">
                  <StatusText status={detailTarget.status} />
                </div>
              </div>
              <div>
                <p className="text-[#718096]">Submitted On</p>
                <p className="font-semibold text-[#182235] tabular-nums">
                  {formatDate(detailTarget.requestDate)}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#718096] mb-1">
                Description
              </p>
              <p className="text-sm text-[#182235] leading-relaxed">
                {detailTarget.description}
              </p>
            </div>

            {detailTarget.resolutionNotes && (
              <div className="p-3.5 rounded-lg bg-[#16865B]/5 border border-[#16865B]/20">
                <p className="text-xs font-semibold text-[#16865B] mb-1">
                  Resolution Notes
                </p>
                <p className="text-xs text-[#182235]">
                  {detailTarget.resolutionNotes}
                </p>
              </div>
            )}

            {detailTarget.images && detailTarget.images.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5">
                {detailTarget.images.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`Issue photo ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-28 w-full object-cover rounded-lg border border-[#E2E8F0]"
                  />
                ))}
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold text-[#10264A] mb-2">
                Request History
              </h4>
              <ul className="space-y-1.5 text-xs bg-[#F5F7FB] border border-[#E2E8F0] rounded-lg p-3">
                {(detailTarget.history ?? []).map((entry, idx) => (
                  <li key={idx} className="text-[#182235]">
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
