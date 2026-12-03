import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Search,
  Check,
  X,
  Eye,
  MailCheck,
  Clock,
  AlertCircle,
  PowerOff,
  RotateCcw,
  Bell,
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
  PendingRegistrationRecord,
  UserRole,
  hasManagerPermission,
} from '../../types/pms';
import {
  approvePendingRegistration,
  rejectPendingRegistration,
  sendVerificationReminder,
  setAccountActiveState,
} from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { formatDate, formatDateTime } from '../../utils/format';

type ApprovalTab =
  | 'all'
  | 'owners'
  | 'tenants'
  | 'awaiting_admin'
  | 'awaiting_email'
  | 'approved'
  | 'inactive'
  | 'rejected';

const PAGE_SIZE = 10;

export function AccountApprovalsPage() {
  const { profile } = useAuth();
  const { pendingRegistrations } = usePmsData();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ApprovalTab>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [detailTarget, setDetailTarget] =
    useState<PendingRegistrationRecord | null>(null);
  const [approveTarget, setApproveTarget] =
    useState<PendingRegistrationRecord | null>(null);
  const [rejectTarget, setRejectTarget] =
    useState<PendingRegistrationRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const canApproveOwners = hasManagerPermission(
    profile,
    'approveOwnerRegistrations'
  );
  const canApproveTenants = hasManagerPermission(
    profile,
    'approveTenantRegistrations'
  );

  const actor = useMemo(
    () => ({
      uid: profile?.uid ?? '',
      fullName: profile?.fullName ?? 'Administrator',
      role: (profile?.role ?? 'admin') as UserRole,
    }),
    [profile]
  );

  const permittedRegistrations = useMemo(() => {
    return pendingRegistrations.filter((reg) => {
      if (isAdmin) return true;
      if (reg.requestedRole === 'owner') return canApproveOwners;
      if (reg.requestedRole === 'tenant') return canApproveTenants;
      return false;
    });
  }, [pendingRegistrations, isAdmin, canApproveOwners, canApproveTenants]);

  const tabCounts = useMemo(() => {
    return {
      all: permittedRegistrations.length,
      owners: permittedRegistrations.filter((r) => r.requestedRole === 'owner')
        .length,
      tenants: permittedRegistrations.filter((r) => r.requestedRole === 'tenant')
        .length,
      awaiting_admin: permittedRegistrations.filter(
        (r) => r.approvalStatus === 'pending_admin'
      ).length,
      awaiting_email: permittedRegistrations.filter((r) => !r.emailVerified)
        .length,
      approved: permittedRegistrations.filter(
        (r) => r.approvalStatus === 'approved' && r.accountStatus !== 'inactive'
      ).length,
      inactive: permittedRegistrations.filter(
        (r) => r.accountStatus === 'inactive'
      ).length,
      rejected: permittedRegistrations.filter(
        (r) => r.approvalStatus === 'rejected'
      ).length,
    };
  }, [permittedRegistrations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return permittedRegistrations.filter((reg) => {
      if (activeTab === 'owners' && reg.requestedRole !== 'owner') return false;
      if (activeTab === 'tenants' && reg.requestedRole !== 'tenant') return false;
      if (
        activeTab === 'awaiting_admin' &&
        reg.approvalStatus !== 'pending_admin'
      ) {
        return false;
      }
      if (activeTab === 'awaiting_email' && reg.emailVerified) {
        return false;
      }
      if (
        activeTab === 'approved' &&
        !(reg.approvalStatus === 'approved' && reg.accountStatus !== 'inactive')
      ) {
        return false;
      }
      if (activeTab === 'inactive' && reg.accountStatus !== 'inactive') {
        return false;
      }
      if (activeTab === 'rejected' && reg.approvalStatus !== 'rejected') {
        return false;
      }
      if (!q) return true;
      return (
        reg.fullName.toLowerCase().includes(q) ||
        reg.email.toLowerCase().includes(q) ||
        reg.phone.toLowerCase().includes(q) ||
        (reg.invitationCode ?? '').toLowerCase().includes(q) ||
        reg.uid.toLowerCase().includes(q)
      );
    });
  }, [permittedRegistrations, activeTab, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    setBusy(true);
    try {
      await approvePendingRegistration(actor, approveTarget);
      showToast(
        `${approveTarget.fullName} approved as ${
          approveTarget.requestedRole === 'owner' ? 'Property Owner' : 'Tenant'
        }. Portal access is now active.`,
        'success'
      );
      setApproveTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    try {
      await rejectPendingRegistration(actor, rejectTarget, rejectReason);
      showToast(
        `Registration for ${rejectTarget.fullName} has been rejected.`,
        'info'
      );
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (
    reg: PendingRegistrationRecord,
    nextStatus: 'active' | 'inactive'
  ) => {
    setBusy(true);
    try {
      await setAccountActiveState(
        actor,
        {
          uid: reg.uid,
          fullName: reg.fullName,
          email: reg.email,
          role: reg.requestedRole,
          linkedRecordId: reg.linkedRecordId,
          previousStatus: reg.accountStatus,
        },
        nextStatus
      );
      showToast(
        `${reg.fullName} has been ${
          nextStatus === 'active' ? 'reactivated' : 'deactivated'
        }.`,
        nextStatus === 'active' ? 'success' : 'info'
      );
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReminder = async (reg: PendingRegistrationRecord) => {
    setBusy(true);
    try {
      await sendVerificationReminder(actor, reg);
      showToast(
        `Verification reminder sent to ${reg.fullName}'s notifications.`,
        'success'
      );
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: ApprovalTab; label: string; count: number }> = [
    { id: 'all', label: 'All Registrations', count: tabCounts.all },
    ...(isAdmin || canApproveOwners
      ? [{ id: 'owners' as const, label: 'Owners', count: tabCounts.owners }]
      : []),
    ...(isAdmin || canApproveTenants
      ? [{ id: 'tenants' as const, label: 'Tenants', count: tabCounts.tenants }]
      : []),
    {
      id: 'awaiting_admin',
      label: 'Pending Admin Approval',
      count: tabCounts.awaiting_admin,
    },
    {
      id: 'awaiting_email',
      label: 'Unverified Email',
      count: tabCounts.awaiting_email,
    },
    { id: 'approved', label: 'Approved / Active', count: tabCounts.approved },
    { id: 'inactive', label: 'Inactive', count: tabCounts.inactive },
    { id: 'rejected', label: 'Rejected', count: tabCounts.rejected },
  ];

  const renderAdminApprovalStatus = (reg: PendingRegistrationRecord) => {
    if (reg.accountStatus === 'inactive') {
      return <StatusText status="Inactive" />;
    }
    if (reg.approvalStatus === 'approved') {
      return <StatusText status="Approved" />;
    }
    if (reg.approvalStatus === 'rejected') {
      return <StatusText status="Rejected" />;
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D99A22] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Pending Admin Approval</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            Account Verification & Approvals
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Track email verification and Administrator approval independently.
            Approve, reject, deactivate, or reactivate Owner and Tenant accounts.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs bg-white border border-[#E2E8F0] rounded-xl px-4 py-2.5 tabular-nums">
          <div>
            <span className="text-[#718096]">Pending Approval: </span>
            <strong className="text-[#D99A22] font-mono">
              {tabCounts.awaiting_admin}
            </strong>
          </div>
          <div className="w-px h-4 bg-[#E2E8F0]" />
          <div>
            <span className="text-[#718096]">Unverified Email: </span>
            <strong className="text-[#173B69] font-mono">
              {tabCounts.awaiting_email}
            </strong>
          </div>
        </div>
      </div>

      {tabCounts.awaiting_admin > 0 && (
        <div className="bg-[#173B69]/5 border border-[#173B69]/20 rounded-xl p-4 flex items-start gap-3 text-xs text-[#182235]">
          <AlertCircle className="w-4 h-4 text-[#173B69] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Independent Verification & Approval:</strong> You can approve
            pending Owner and Tenant accounts immediately—even while their email
            verification status shows <em>Not Verified</em>. Their email
            verification badge updates automatically once they verify their
            inbox link.
          </p>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="border-b border-[#E2E8F0] flex flex-wrap gap-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setPage(1);
              }}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-[#10264A] text-[#10264A]'
                  : 'border-transparent text-[#718096] hover:text-[#10264A]'
              }`}
            >
              {tab.label}{' '}
              <span className="ml-1 font-mono text-[11px] opacity-80 tabular-nums">
                ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E2E8F0]">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by full name, email, phone, invitation code, or UID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ShieldCheck}
              title="No registrations in this view"
              description="New Owner and Tenant self-registrations appear here immediately upon signup so you can review and manage account access."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                    <th className="py-3 px-4">Full Name</th>
                    <th className="py-3 px-4">Email Address</th>
                    <th className="py-3 px-4">Phone Number</th>
                    <th className="py-3 px-4">Requested Role</th>
                    <th className="py-3 px-4">Email Verification</th>
                    <th className="py-3 px-4">Approval / Account Status</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {paginated.map((reg) => {
                    const isPending = reg.approvalStatus === 'pending_admin';
                    const isRejected = reg.approvalStatus === 'rejected';
                    const isApprovedActive =
                      reg.approvalStatus === 'approved' &&
                      reg.accountStatus !== 'inactive';
                    const isInactive = reg.accountStatus === 'inactive';

                    return (
                      <tr key={reg.uid} className="hover:bg-[#F5F7FB]/60">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#10264A]">
                            {reg.fullName}
                          </p>
                          {reg.invitationCode && (
                            <p className="text-[11px] font-mono text-[#718096]">
                              Invite: {reg.invitationCode}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#182235]">{reg.email}</td>
                        <td className="py-3 px-4 text-[#182235] tabular-nums">
                          {reg.phone || '—'}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#10264A]">
                          {reg.requestedRole === 'owner'
                            ? 'Property Owner'
                            : 'Tenant'}
                        </td>
                        <td className="py-3 px-4">
                          {reg.emailVerified ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16865B] whitespace-nowrap">
                              <MailCheck className="w-3.5 h-3.5" />
                              Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D99A22] whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5" />
                              Not Verified
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {renderAdminApprovalStatus(reg)}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#718096] tabular-nums whitespace-nowrap">
                          {formatDate(reg.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {(isPending || isRejected) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setApproveTarget(reg)}
                                title="Approve account and grant portal access"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16865B] hover:bg-[#126B49] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Approve
                              </button>
                            )}
                            {isPending && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setRejectTarget(reg);
                                  setRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#D64545] border border-[#D64545]/30 hover:bg-[#D64545]/5 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                <X className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            )}
                            {isAdmin && isApprovedActive && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleToggleActive(reg, 'inactive')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#D64545] border border-[#D64545]/30 hover:bg-[#D64545]/5 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                title="Deactivate portal access"
                              >
                                <PowerOff className="w-3.5 h-3.5" />
                                Deactivate
                              </button>
                            )}
                            {isAdmin && isInactive && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleToggleActive(reg, 'active')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16865B] hover:bg-[#126B49] rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                title="Reactivate portal access"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reactivate
                              </button>
                            )}
                            {!reg.emailVerified && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSendReminder(reg)}
                                className="p-1.5 text-[#D99A22] hover:bg-[#D99A22]/10 rounded-md cursor-pointer disabled:opacity-50"
                                title="Send email verification reminder"
                              >
                                <Bell className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailTarget(reg)}
                              className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                              title="View registration details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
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

      {/* View Registration Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Registration Details · ${detailTarget?.fullName ?? ''}`}
        subtitle={detailTarget?.email}
        size="md"
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
              <div>
                <p className="text-[#718096]">Requested Role</p>
                <p className="font-semibold text-[#10264A] mt-0.5">
                  {detailTarget.requestedRole === 'owner'
                    ? 'Property Owner'
                    : 'Tenant'}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Phone Number</p>
                <p className="font-semibold text-[#182235] mt-0.5">
                  {detailTarget.phone || '—'}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Email Verification</p>
                <p
                  className={`font-semibold mt-0.5 ${
                    detailTarget.emailVerified
                      ? 'text-[#16865B]'
                      : 'text-[#D99A22]'
                  }`}
                >
                  {detailTarget.emailVerified ? 'Verified' : 'Not Verified'}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Approval / Account Status</p>
                <div className="mt-0.5">
                  {renderAdminApprovalStatus(detailTarget)}
                </div>
              </div>
            </div>

            <div className="space-y-2 text-[#182235]">
              <p>
                <span className="text-[#718096]">Firebase Auth UID:</span>{' '}
                <span className="font-mono">{detailTarget.uid}</span>
              </p>
              <p>
                <span className="text-[#718096]">Registered At:</span>{' '}
                {formatDateTime(detailTarget.createdAt)}
              </p>
              {detailTarget.invitationCode && (
                <p>
                  <span className="text-[#718096]">
                    Property / Invitation Code:
                  </span>{' '}
                  <span className="font-mono font-semibold">
                    {detailTarget.invitationCode}
                  </span>
                </p>
              )}
              {detailTarget.linkedRecordId && (
                <p>
                  <span className="text-[#718096]">
                    Linked Directory Record ID:
                  </span>{' '}
                  <span className="font-mono">{detailTarget.linkedRecordId}</span>
                </p>
              )}
              {detailTarget.approvedAt && (
                <p>
                  <span className="text-[#718096]">Approved At:</span>{' '}
                  {formatDateTime(detailTarget.approvedAt)} (by{' '}
                  <span className="font-mono">{detailTarget.approvedBy}</span>)
                </p>
              )}
              {detailTarget.rejectedAt && (
                <p>
                  <span className="text-[#718096]">Rejected At:</span>{' '}
                  {formatDateTime(detailTarget.rejectedAt)} (by{' '}
                  <span className="font-mono">{detailTarget.rejectedBy}</span>)
                </p>
              )}
              {detailTarget.rejectionReason && (
                <p className="p-2.5 rounded-lg bg-[#D64545]/5 border border-[#D64545]/20 text-[#D64545]">
                  Rejection Reason: {detailTarget.rejectionReason}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Approve Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        onConfirm={handleConfirmApprove}
        title="Approve User Account"
        message={
          approveTarget
            ? `Approve ${approveTarget.fullName} (${approveTarget.email}) as ${
                approveTarget.requestedRole === 'owner'
                  ? 'Property Owner'
                  : 'Tenant'
              }?${
                approveTarget.emailVerified
                  ? ''
                  : ' Note: Their email is currently unverified; approving now will unlock portal access immediately while keeping email verification status tracked independently.'
              }`
            : ''
        }
        confirmLabel="Approve Account"
        loading={busy}
      />

      {/* Reject Registration Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Registration Request"
        subtitle={
          rejectTarget
            ? `${rejectTarget.fullName} (${rejectTarget.email})`
            : undefined
        }
        size="md"
      >
        <form onSubmit={handleConfirmReject} className="space-y-4">
          <p className="text-xs text-[#718096] leading-relaxed">
            Rejecting this registration blocks dashboard access for this
            applicant and records the rejection decision in the audit trail.
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Rejection Reason (Optional)
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Unrecognized property invitation code or incomplete details."
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#D64545] hover:bg-[#B83232] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Rejecting...' : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
