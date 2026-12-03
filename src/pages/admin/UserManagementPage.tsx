import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Check,
  X,
  Edit3,
  Trash2,
  Shield,
  Lock,
  Eye,
  PowerOff,
  RotateCcw,
  MailCheck,
  Clock,
} from 'lucide-react';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import firebaseConfigJson from '../../../firebase-applet-config.json';
import {
  db,
  extractErrorMessage,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';
import { isPrimaryAdminEmail, useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { StatusText } from '../../components/ui/StatusText';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Pagination } from '../../components/ui/Pagination';
import {
  AccountStatus,
  DEFAULT_MANAGER_PERMISSIONS,
  UserProfile,
  UserRole,
} from '../../types/pms';
import {
  approvePendingRegistration,
  deleteUserDoc,
  logActivity,
  rejectPendingRegistration,
  setAccountActiveState,
  updateUserByAdmin,
} from '../../services/pmsService';
import { formatDate, formatDateTime, formatPKR } from '../../utils/format';
import { isValidEmail, isValidPhone } from '../../utils/validation';

const PAGE_SIZE = 10;

export function UserManagementPage() {
  const { profile: currentUser } = useAuth();
  const {
    users,
    pendingRegistrations,
    owners,
    tenants,
    properties,
    agreements,
    activityLogs,
  } = usePmsData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [page, setPage] = useState(1);

  const [detailUser, setDetailUser] = useState<UserProfile | null>(null);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editForm, setEditForm] = useState<{
    fullName: string;
    phone: string;
    role: UserRole;
    status: AccountStatus;
    linkedRecordId: string;
  }>({
    fullName: '',
    phone: '',
    role: 'tenant',
    status: 'active',
    linkedRecordId: '',
  });

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState<{
    fullName: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    status: AccountStatus;
  }>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'manager',
    status: 'active',
  });

  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [busy, setBusy] = useState(false);

  const actor = useMemo(
    () => ({
      uid: currentUser?.uid ?? '',
      fullName: currentUser?.fullName ?? 'Admin',
      role: currentUser?.role ?? ('admin' as UserRole),
    }),
    [currentUser]
  );

  const regByUid = useMemo(() => {
    const map = new Map<string, (typeof pendingRegistrations)[number]>();
    pendingRegistrations.forEach((r) => map.set(r.uid, r));
    return map;
  }, [pendingRegistrations]);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.status === 'pending'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredUsers.slice(start, start + PAGE_SIZE);
  }, [filteredUsers, page]);

  const detailContext = useMemo(() => {
    if (!detailUser) return null;
    const reg = regByUid.get(detailUser.uid);
    const linkedProps = properties.filter(
      (p) =>
        p.ownerUid === detailUser.uid ||
        p.currentTenantUid === detailUser.uid ||
        p.managerId === detailUser.uid ||
        (detailUser.linkedRecordId &&
          (p.ownerId === detailUser.linkedRecordId ||
            p.currentTenantId === detailUser.linkedRecordId))
    );
    const linkedAgreements = agreements.filter(
      (a) =>
        a.ownerUid === detailUser.uid ||
        a.tenantUid === detailUser.uid ||
        a.managerId === detailUser.uid ||
        (detailUser.linkedRecordId &&
          (a.ownerId === detailUser.linkedRecordId ||
            a.tenantId === detailUser.linkedRecordId))
    );
    const userLogs = activityLogs
      .filter(
        (l) => l.actorUid === detailUser.uid || l.targetId === detailUser.uid
      )
      .slice(0, 10);

    return {
      reg,
      linkedProps,
      linkedAgreements,
      userLogs,
    };
  }, [detailUser, regByUid, properties, agreements, activityLogs]);

  const openEditModal = (u: UserProfile) => {
    if (isPrimaryAdminEmail(u.email)) {
      showToast(
        'The Primary Administrator account is protected and cannot be modified here.',
        'error'
      );
      return;
    }
    setEditingUser(u);
    setEditForm({
      fullName: u.fullName,
      phone: u.phone ?? '',
      role: u.role === 'admin' ? 'manager' : u.role,
      status: u.status,
      linkedRecordId: u.linkedRecordId ?? '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (isPrimaryAdminEmail(editingUser.email) || editForm.role === 'admin') {
      showToast(
        'Only the single Primary Administrator account may hold the Administrator role.',
        'error'
      );
      return;
    }
    if (editForm.fullName.trim().length < 2) {
      showToast('Full name is required.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateUserByAdmin(actor, editingUser.uid, {
        fullName: editForm.fullName.trim(),
        phone: editForm.phone.trim(),
        role: editForm.role,
        status: editForm.status,
        linkedRecordId: editForm.linkedRecordId.trim(),
      });
      if (editForm.status === 'active' || editForm.status === 'inactive') {
        await setAccountActiveState(
          actor,
          {
            uid: editingUser.uid,
            fullName: editForm.fullName.trim(),
            email: editingUser.email,
            role: editForm.role,
            linkedRecordId: editForm.linkedRecordId.trim(),
            previousStatus: editingUser.status,
          },
          editForm.status
        );
      }
      showToast(`Updated ${editForm.fullName} successfully.`, 'success');
      setEditingUser(null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickApproval = async (
    u: UserProfile,
    approved: boolean,
    assignedRole?: UserRole
  ) => {
    if (isPrimaryAdminEmail(u.email) || assignedRole === 'admin') {
      showToast('Cannot modify or assign Administrator role.', 'error');
      return;
    }
    setBusy(true);
    try {
      const matchingReg = regByUid.get(u.uid);
      if (matchingReg) {
        if (approved) {
          await approvePendingRegistration(actor, matchingReg);
        } else {
          await rejectPendingRegistration(actor, matchingReg);
        }
      } else {
        await updateUserByAdmin(actor, u.uid, {
          role: assignedRole ?? u.role,
          status: approved ? 'active' : 'rejected',
        });
      }
      showToast(
        approved
          ? `${u.fullName} approved as ${assignedRole ?? u.role}.`
          : `${u.fullName} registration rejected.`,
        approved ? 'success' : 'info'
      );
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserStatus = async (
    u: UserProfile,
    nextStatus: 'active' | 'inactive'
  ) => {
    setBusy(true);
    try {
      await setAccountActiveState(
        actor,
        {
          uid: u.uid,
          fullName: u.fullName,
          email: u.email,
          role: u.role,
          linkedRecordId: u.linkedRecordId,
          previousStatus: u.status,
        },
        nextStatus
      );
      showToast(
        `${u.fullName} is now ${nextStatus}.`,
        nextStatus === 'active' ? 'success' : 'info'
      );
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addForm.role === 'admin' || isPrimaryAdminEmail(addForm.email)) {
      showToast(
        'Secondary Administrator accounts are strictly prohibited.',
        'error'
      );
      return;
    }
    if (addForm.fullName.trim().length < 2) {
      showToast('Full name must be at least 2 characters.', 'error');
      return;
    }
    if (!isValidEmail(addForm.email)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    if (addForm.phone && !isValidPhone(addForm.phone)) {
      showToast('Please enter a valid phone number.', 'error');
      return;
    }
    if (addForm.password.length < 6) {
      showToast('Initial password must be at least 6 characters.', 'error');
      return;
    }

    setBusy(true);
    const secondaryName = `SecondaryCreate_${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfigJson, secondaryName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        addForm.email.trim(),
        addForm.password
      );
      try {
        await sendEmailVerification(cred.user);
      } catch (verErr) {
        console.warn('Initial verification email warning:', verErr);
      }
      const newUid = cred.user.uid;
      await signOut(secondaryAuth);

      try {
        await setDoc(doc(db, 'users', newUid), {
          uid: newUid,
          fullName: addForm.fullName.trim().slice(0, 120),
          email: addForm.email.trim().slice(0, 160),
          phone: addForm.phone.trim().slice(0, 30),
          role: addForm.role,
          requestedRole: addForm.role === 'owner' ? 'owner' : 'tenant',
          status: addForm.status,
          ...(addForm.role === 'manager'
            ? { permissions: DEFAULT_MANAGER_PERMISSIONS }
            : {}),
          avatarUrl: '',
          linkedRecordId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${newUid}`);
      }

      await logActivity(
        actor,
        'Created user account',
        'Users',
        newUid,
        `${addForm.fullName} (${addForm.role})`
      );

      showToast(
        `User ${addForm.fullName} created. A verification email has been sent.`,
        'success'
      );
      setAddModalOpen(false);
      setAddForm({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        role: 'manager',
        status: 'active',
      });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      await deleteApp(secondaryApp).catch(() => {});
      setBusy(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteUserDoc(actor, deleteTarget.uid);
      showToast(`Removed user record for ${deleteTarget.fullName}.`, 'success');
      setDeleteTarget(null);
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
            System Users & Role Access
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Approve registrations, inspect complete profiles, assign roles, and
            activate or deactivate portal access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Add System User
        </button>
      </div>

      {pendingUsers.length > 0 && (
        <section className="bg-white border border-[#D4A72C]/50 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#D4A72C]/10 border-b border-[#D4A72C]/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#D99A22]" />
              <h3 className="text-sm font-bold text-[#10264A]">
                Pending Account Approvals ({pendingUsers.length})
              </h3>
            </div>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {pendingUsers.map((u) => {
              const reg = regByUid.get(u.uid);
              return (
                <div
                  key={u.uid}
                  className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-[#10264A]">
                        {u.fullName}
                      </p>
                      {reg && (
                        <span
                          className={`text-[11px] font-semibold ${
                            reg.emailVerified
                              ? 'text-[#16865B]'
                              : 'text-[#D99A22]'
                          }`}
                        >
                          · {reg.emailVerified ? 'Email Verified' : 'Email Not Verified'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#718096]">
                      {u.email} · {u.phone || 'No phone'} · Requested:{' '}
                      <span className="capitalize font-medium text-[#182235]">
                        {u.requestedRole || u.role}
                      </span>
                      {u.invitationCode ? (
                        <>
                          {' '}
                          · Property / Invite Code:{' '}
                          <span className="font-mono font-semibold text-[#10264A]">
                            {u.invitationCode}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleQuickApproval(u, true, u.requestedRole || u.role)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#16865B] hover:bg-[#126B49] rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve as {u.requestedRole || u.role}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEditModal(u)}
                      className="px-3 py-1.5 text-xs font-medium text-[#10264A] border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
                    >
                      Assign Role
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleQuickApproval(u, false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#D64545] border border-[#D64545]/30 rounded-lg hover:bg-[#D64545]/5 cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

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
              placeholder="Search by name, email, phone, or UID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as 'all' | UserRole);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Roles</option>
            <option value="admin">Administrator</option>
            <option value="manager">Property Manager</option>
            <option value="owner">Property Owner</option>
            <option value="tenant">Tenant</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | AccountStatus);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Email Verification</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {paginatedUsers.map((u) => {
                const isPrimary = isPrimaryAdminEmail(u.email);
                const reg = regByUid.get(u.uid);
                return (
                  <tr key={u.uid} className="hover:bg-[#F5F7FB]/60">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#10264A]">
                        {u.fullName}
                      </p>
                      <p className="text-xs font-mono text-[#718096]">
                        {u.uid.slice(0, 14)}…
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#182235]">{u.email}</p>
                      <p className="text-xs text-[#718096]">{u.phone || '—'}</p>
                    </td>
                    <td className="py-3 px-4 capitalize font-medium text-[#182235]">
                      {isPrimary ? 'Primary Administrator' : u.role}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {isPrimary ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#16865B]">
                          <MailCheck className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      ) : reg ? (
                        reg.emailVerified ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#16865B]">
                            <MailCheck className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#D99A22]">
                            <Clock className="w-3.5 h-3.5" />
                            Not Verified
                          </span>
                        )
                      ) : (
                        <span className="text-[#718096]">Staff / Direct</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={u.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#718096] tabular-nums">
                      {formatDate(u.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailUser(u)}
                          className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                          title="View complete profile"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {isPrimary ? (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#718096] pl-1"
                            title="Primary Administrator is protected"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Protected
                          </span>
                        ) : (
                          <>
                            {u.status === 'pending' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleQuickApproval(
                                    u,
                                    true,
                                    u.requestedRole || u.role
                                  )
                                }
                                className="p-1.5 text-[#16865B] hover:bg-[#16865B]/10 rounded-md cursor-pointer"
                                title="Approve account"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            )}
                            {u.status === 'active' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleToggleUserStatus(u, 'inactive')
                                }
                                className="p-1.5 text-[#D99A22] hover:bg-[#D99A22]/10 rounded-md cursor-pointer"
                                title="Deactivate account"
                              >
                                <PowerOff className="w-4 h-4" />
                              </button>
                            )}
                            {u.status === 'inactive' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleToggleUserStatus(u, 'active')
                                }
                                className="p-1.5 text-[#16865B] hover:bg-[#16865B]/10 rounded-md cursor-pointer"
                                title="Activate account"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="p-1.5 text-[#173B69] hover:bg-[#173B69]/10 rounded-md cursor-pointer"
                              title="Edit user"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {u.uid !== currentUser?.uid && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                className="p-1.5 text-[#D64545] hover:bg-[#D64545]/10 rounded-md cursor-pointer"
                                title="Delete user profile"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paginatedUsers.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-sm text-[#718096]"
                  >
                    No users match your search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={page}
          totalItems={filteredUsers.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* View Complete Profile Modal */}
      <Modal
        open={Boolean(detailUser)}
        onClose={() => setDetailUser(null)}
        title={`Complete User Profile · ${detailUser?.fullName ?? ''}`}
        subtitle={detailUser?.email}
        size="lg"
      >
        {detailUser && detailContext && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
              <div>
                <p className="text-[#718096]">Role</p>
                <p className="font-semibold text-[#10264A] capitalize mt-0.5">
                  {isPrimaryAdminEmail(detailUser.email)
                    ? 'Primary Administrator'
                    : detailUser.role}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Account / Approval Status</p>
                <div className="mt-0.5">
                  <StatusText status={detailUser.status} />
                </div>
              </div>
              <div>
                <p className="text-[#718096]">Email Verification</p>
                <p
                  className={`font-semibold mt-0.5 ${
                    isPrimaryAdminEmail(detailUser.email) ||
                    detailContext.reg?.emailVerified
                      ? 'text-[#16865B]'
                      : detailContext.reg
                      ? 'text-[#D99A22]'
                      : 'text-[#718096]'
                  }`}
                >
                  {isPrimaryAdminEmail(detailUser.email)
                    ? 'Verified'
                    : detailContext.reg
                    ? detailContext.reg.emailVerified
                      ? 'Verified'
                      : 'Not Verified'
                    : 'Staff / Admin Created'}
                </p>
              </div>
              <div>
                <p className="text-[#718096]">Registration Date</p>
                <p className="font-semibold text-[#182235] mt-0.5 tabular-nums">
                  {formatDateTime(detailUser.createdAt)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[#182235]">
              <p>
                <span className="text-[#718096]">User UID:</span>{' '}
                <span className="font-mono">{detailUser.uid}</span>
              </p>
              <p>
                <span className="text-[#718096]">Phone:</span>{' '}
                {detailUser.phone || '—'}
              </p>
              {detailUser.invitationCode && (
                <p>
                  <span className="text-[#718096]">Invitation Code:</span>{' '}
                  <span className="font-mono font-semibold">
                    {detailUser.invitationCode}
                  </span>
                </p>
              )}
              {detailUser.linkedRecordId && (
                <p>
                  <span className="text-[#718096]">Linked Directory ID:</span>{' '}
                  <span className="font-mono">{detailUser.linkedRecordId}</span>
                </p>
              )}
              {detailUser.approvedAt && (
                <p>
                  <span className="text-[#718096]">Approved At:</span>{' '}
                  {formatDateTime(detailUser.approvedAt)}
                </p>
              )}
            </div>

            <div>
              <h4 className="font-bold text-[#10264A] mb-2">
                Linked Properties ({detailContext.linkedProps.length})
              </h4>
              {detailContext.linkedProps.length === 0 ? (
                <p className="text-[#718096]">No linked properties found.</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
                  {detailContext.linkedProps.map((p) => (
                    <div
                      key={p.id}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong className="font-mono text-[#173B69]">
                          {p.propertyCode}
                        </strong>{' '}
                        · {p.title} ({p.area}, {p.city})
                      </span>
                      <StatusText status={p.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-bold text-[#10264A] mb-2">
                Linked Rental Agreements ({detailContext.linkedAgreements.length})
              </h4>
              {detailContext.linkedAgreements.length === 0 ? (
                <p className="text-[#718096]">No linked agreements found.</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
                  {detailContext.linkedAgreements.map((a) => (
                    <div
                      key={a.id}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong className="font-mono text-[#173B69]">
                          {a.agreementCode}
                        </strong>{' '}
                        · {a.propertyTitle} · {formatPKR(a.monthlyRent)}/mo
                      </span>
                      <StatusText status={a.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-bold text-[#10264A] mb-2">
                User Activity History ({detailContext.userLogs.length})
              </h4>
              {detailContext.userLogs.length === 0 ? (
                <p className="text-[#718096]">No recorded activity logs yet.</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
                  {detailContext.userLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-3 py-2 flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-[#10264A]">
                          {log.action}
                        </p>
                        <p className="text-[#718096]">
                          {log.details || log.module}
                        </p>
                      </div>
                      <span className="text-[#718096] tabular-nums shrink-0">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Manage User Role & Status"
        subtitle={editingUser?.email}
        size="md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={editForm.fullName}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, fullName: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Phone Number
            </label>
            <input
              type="tel"
              value={editForm.phone}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, phone: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Assigned Role
              </label>
              <select
                value={editForm.role}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    role: e.target.value as UserRole,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="manager">Property Manager</option>
                <option value="owner">Property Owner</option>
                <option value="tenant">Tenant</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Account Status
              </label>
              <select
                value={editForm.status}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    status: e.target.value as AccountStatus,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="inactive">Inactive</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          {(editForm.role === 'owner' || editForm.role === 'tenant') && (
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Link to {editForm.role === 'owner' ? 'Owner' : 'Tenant'} Directory
                Record
              </label>
              <select
                value={editForm.linkedRecordId}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, linkedRecordId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="">None linked</option>
                {editForm.role === 'owner'
                  ? owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.ownerCode} · {o.fullName}
                      </option>
                    ))
                  : tenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tenantCode} · {t.fullName}
                      </option>
                    ))}
              </select>
              <p className="text-[11px] text-[#718096] mt-1">
                Also set the User UID ({editingUser?.uid}) on the Owner/Tenant
                record to enable portal access.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add User Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add System User"
        subtitle="Create a user account with an assigned role"
        size="md"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={addForm.fullName}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, fullName: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={addForm.email}
                onChange={(e) =>
                  setAddForm((f) => ({ ...f, email: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={addForm.phone}
                onChange={(e) =>
                  setAddForm((f) => ({ ...f, phone: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Initial Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={addForm.password}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, password: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Role
              </label>
              <select
                value={addForm.role}
                onChange={(e) =>
                  setAddForm((f) => ({
                    ...f,
                    role: e.target.value as UserRole,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="manager">Property Manager</option>
                <option value="owner">Property Owner</option>
                <option value="tenant">Tenant</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Initial Status
              </label>
              <select
                value={addForm.status}
                onChange={(e) =>
                  setAddForm((f) => ({
                    ...f,
                    status: e.target.value as AccountStatus,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteUser}
        title="Delete User Profile"
        message={`Are you sure you want to remove the system profile for ${deleteTarget?.fullName} (${deleteTarget?.email})? This revokes their portal permissions immediately.`}
        confirmLabel="Delete User"
        danger
        loading={busy}
      />
    </div>
  );
}
