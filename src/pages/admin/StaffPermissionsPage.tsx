import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  KeyRound,
  Power,
  History,
  UserCheck,
  Lock,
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
import {
  PRIMARY_ADMIN_EMAIL,
  isPrimaryAdminEmail,
  useAuth,
} from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { StatusText } from '../../components/ui/StatusText';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  ActivityLogRecord,
  DEFAULT_MANAGER_PERMISSIONS,
  MANAGER_PERMISSION_DEFINITIONS,
  ManagerPermissionKey,
  ManagerPermissions,
  UserProfile,
  UserRole,
} from '../../types/pms';
import {
  fetchManagerActivityLogs,
  logActivity,
  updateManagerPermissions,
} from '../../services/pmsService';
import { formatDateTime } from '../../utils/format';
import { isValidEmail, isValidPhone } from '../../utils/validation';

function normalizePermissions(
  partial?: Partial<ManagerPermissions>
): ManagerPermissions {
  return {
    ...DEFAULT_MANAGER_PERMISSIONS,
    ...(partial ?? {}),
  };
}

function buildAllPermissions(value: boolean): ManagerPermissions {
  const result = { ...DEFAULT_MANAGER_PERMISSIONS };
  (Object.keys(result) as ManagerPermissionKey[]).forEach((k) => {
    result[k] = value;
  });
  return result;
}

export function StaffPermissionsPage() {
  const { profile: currentUser } = useAuth();
  const { users } = usePmsData();
  const { showToast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [permTarget, setPermTarget] = useState<UserProfile | null>(null);
  const [activityTarget, setActivityTarget] = useState<UserProfile | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [busy, setBusy] = useState(false);

  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    status: 'active' as 'active' | 'inactive',
    permissions: { ...DEFAULT_MANAGER_PERMISSIONS },
  });

  const [assignForm, setAssignForm] = useState({
    targetUid: '',
    status: 'active' as 'active' | 'inactive',
    permissions: { ...DEFAULT_MANAGER_PERMISSIONS },
  });

  const [permDraft, setPermDraft] = useState<ManagerPermissions>({
    ...DEFAULT_MANAGER_PERMISSIONS,
  });

  const actor = useMemo(
    () => ({
      uid: currentUser?.uid ?? '',
      fullName: currentUser?.fullName ?? 'Primary Administrator',
      role: (currentUser?.role ?? 'admin') as UserRole,
    }),
    [currentUser]
  );

  const managers = useMemo(
    () =>
      users.filter(
        (u) => u.role === 'manager' && !isPrimaryAdminEmail(u.email)
      ),
    [users]
  );

  const assignableUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role !== 'admin' &&
          !isPrimaryAdminEmail(u.email) &&
          u.role !== 'manager'
      ),
    [users]
  );

  const handleOpenPermissions = (mgr: UserProfile) => {
    setPermTarget(mgr);
    setPermDraft(normalizePermissions(mgr.permissions));
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permTarget) return;
    setBusy(true);
    try {
      await updateManagerPermissions(actor, permTarget, permDraft);
      showToast(
        `Updated permissions for ${permTarget.fullName}.`,
        'success'
      );
      setPermTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleManagerStatus = async (mgr: UserProfile) => {
    const nextStatus = mgr.status === 'active' ? 'inactive' : 'active';
    setBusy(true);
    try {
      await updateManagerPermissions(
        actor,
        mgr,
        normalizePermissions(mgr.permissions),
        nextStatus
      );
      showToast(
        `${mgr.fullName} marked ${nextStatus}.`,
        nextStatus === 'active' ? 'success' : 'info'
      );
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenActivity = async (mgr: UserProfile) => {
    setActivityTarget(mgr);
    setActivityLogs([]);
    setLoadingLogs(true);
    try {
      const logs = await fetchManagerActivityLogs(mgr.uid);
      setActivityLogs(logs);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleCreateManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createForm.fullName.trim().length < 2) {
      showToast('Full name must be at least 2 characters.', 'error');
      return;
    }
    if (!isValidEmail(createForm.email)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    if (isPrimaryAdminEmail(createForm.email)) {
      showToast('Cannot create a manager with the Primary Admin email.', 'error');
      return;
    }
    if (createForm.phone && !isValidPhone(createForm.phone)) {
      showToast('Please enter a valid phone number.', 'error');
      return;
    }
    if (createForm.password.length < 6) {
      showToast('Initial password must be at least 6 characters.', 'error');
      return;
    }

    setBusy(true);
    const secondaryName = `SecondaryManagerCreate_${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfigJson, secondaryName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        createForm.email.trim(),
        createForm.password
      );
      await sendEmailVerification(cred.user);
      const newUid = cred.user.uid;
      await signOut(secondaryAuth);

      try {
        await setDoc(doc(db, 'users', newUid), {
          uid: newUid,
          fullName: createForm.fullName.trim().slice(0, 120),
          email: createForm.email.trim().slice(0, 160),
          phone: createForm.phone.trim().slice(0, 30),
          role: 'manager',
          requestedRole: 'owner',
          status: createForm.status,
          permissions: createForm.permissions,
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
        'Created Property Manager account',
        'Staff & Permissions',
        newUid,
        `${createForm.fullName} (${Object.values(createForm.permissions).filter(Boolean).length} permissions)`
      );

      showToast(
        `Property Manager ${createForm.fullName} created. Verification email sent.`,
        'success'
      );
      setCreateOpen(false);
      setCreateForm({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        status: 'active',
        permissions: { ...DEFAULT_MANAGER_PERMISSIONS },
      });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      await deleteApp(secondaryApp).catch(() => {});
      setBusy(false);
    }
  };

  const handleAssignExistingManager = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = assignableUsers.find((u) => u.uid === assignForm.targetUid);
    if (!target) {
      showToast('Please select an existing non-admin user.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateManagerPermissions(
        actor,
        target,
        assignForm.permissions,
        assignForm.status
      );
      showToast(`${target.fullName} assigned as Property Manager.`, 'success');
      setAssignOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const renderPermissionCheckboxes = (
    perms: ManagerPermissions,
    onChange: (next: ManagerPermissions) => void
  ) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#10264A]">
          Delegated Module & Approval Permissions
        </span>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onChange(buildAllPermissions(true))}
            className="text-[#173B69] font-semibold hover:underline cursor-pointer"
          >
            Grant All
          </button>
          <span className="text-[#CBD5E1]">|</span>
          <button
            type="button"
            onClick={() => onChange(buildAllPermissions(false))}
            className="text-[#D64545] font-semibold hover:underline cursor-pointer"
          >
            Revoke All
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
        {MANAGER_PERMISSION_DEFINITIONS.map((def) => (
          <label
            key={def.key}
            className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
              perms[def.key]
                ? 'border-[#173B69]/40 bg-[#173B69]/5'
                : 'border-[#E2E8F0] bg-white hover:bg-[#F5F7FB]'
            }`}
          >
            <input
              type="checkbox"
              checked={Boolean(perms[def.key])}
              onChange={(e) =>
                onChange({
                  ...perms,
                  [def.key]: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-[#CBD5E1] text-[#10264A] focus:ring-[#173B69]"
            />
            <div>
              <p className="font-semibold text-[#10264A]">{def.label}</p>
              <p className="text-[11px] text-[#718096] leading-snug mt-0.5">
                {def.description}
              </p>
            </div>
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            Staff & Permissions Management
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Create Property Manager accounts, delegate granular module permissions,
            activate/deactivate staff, and audit manager activity.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setAssignForm({
                targetUid: assignableUsers[0]?.uid ?? '',
                status: 'active',
                permissions: { ...DEFAULT_MANAGER_PERMISSIONS },
              });
              setAssignOpen(true);
            }}
            disabled={assignableUsers.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#10264A] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg cursor-pointer disabled:opacity-50"
          >
            <UserCheck className="w-4 h-4" />
            Assign Existing Manager
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Create Property Manager
          </button>
        </div>
      </div>

      {/* Primary Administrator Lock Banner */}
      <div className="bg-white border border-[#D4A72C]/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#10264A] text-[#D4A72C] flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#10264A]">
              Single Primary Administrator Protection
            </p>
            <p className="text-xs text-[#718096] mt-0.5">
              Authorized Primary Administrator:{' '}
              <strong className="text-[#10264A] font-mono">
                {PRIMARY_ADMIN_EMAIL}
              </strong>
              . Property Managers receive only delegated operational permissions and
              cannot elevate roles or manage Primary Admin authority.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16865B] shrink-0">
          <ShieldCheck className="w-4 h-4" />
          Protected Root Account
        </span>
      </div>

      {/* Property Managers Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#10264A]">
            Property Managers ({managers.length})
          </h3>
        </div>

        {managers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ShieldCheck}
              title="No Property Managers configured"
              description="Create a Property Manager account or assign an existing user to delegate module permissions."
              actionLabel="Create Property Manager"
              onAction={() => setCreateOpen(true)}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F5F7FB] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Manager</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Granted Permissions</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {managers.map((mgr) => {
                  const perms = normalizePermissions(mgr.permissions);
                  const activeDefs = MANAGER_PERMISSION_DEFINITIONS.filter(
                    (d) => perms[d.key]
                  );
                  return (
                    <tr key={mgr.uid} className="hover:bg-[#F5F7FB]/60">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#10264A]">
                          {mgr.fullName}
                        </p>
                        <p className="text-xs font-mono text-[#718096]">
                          {mgr.uid.slice(0, 14)}…
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#182235]">{mgr.email}</p>
                        <p className="text-xs text-[#718096]">
                          {mgr.phone || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={mgr.status} />
                      </td>
                      <td className="py-3 px-4 max-w-sm">
                        <p className="text-xs font-semibold text-[#173B69] tabular-nums">
                          {activeDefs.length} /{' '}
                          {MANAGER_PERMISSION_DEFINITIONS.length} active
                        </p>
                        <p className="text-[11px] text-[#718096] truncate">
                          {activeDefs.length > 0
                            ? activeDefs.map((d) => d.label).join(', ')
                            : 'No permissions assigned'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleOpenPermissions(mgr)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#10264A] border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Permissions
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleManagerStatus(mgr)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                              mgr.status === 'active'
                                ? 'text-[#D64545] border-[#D64545]/30 hover:bg-[#D64545]/5'
                                : 'text-[#16865B] border-[#16865B]/30 hover:bg-[#16865B]/5'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {mgr.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOpenActivity(mgr)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#173B69] border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            Activity
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Property Manager Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Property Manager Account"
        subtitle="Creates a dedicated Property Manager account with explicit delegated permissions"
        size="xl"
      >
        <form onSubmit={handleCreateManager} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={createForm.fullName}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, fullName: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={createForm.email}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, email: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, phone: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Initial Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={createForm.password}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, password: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Account Status
              </label>
              <select
                value={createForm.status}
                onChange={(e) =>
                  setCreateForm((f) => ({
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

          {renderPermissionCheckboxes(createForm.permissions, (next) =>
            setCreateForm((f) => ({ ...f, permissions: next }))
          )}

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
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create Manager'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Existing User as Manager Modal */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign Existing User as Property Manager"
        subtitle="Select an existing user account and set their delegated permissions"
        size="xl"
      >
        <form onSubmit={handleAssignExistingManager} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Select User *
              </label>
              <select
                required
                value={assignForm.targetUid}
                onChange={(e) =>
                  setAssignForm((f) => ({ ...f, targetUid: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {assignableUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({u.email}) · Current: {u.role}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Manager Account Status
              </label>
              <select
                value={assignForm.status}
                onChange={(e) =>
                  setAssignForm((f) => ({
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

          {renderPermissionCheckboxes(assignForm.permissions, (next) =>
            setAssignForm((f) => ({ ...f, permissions: next }))
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setAssignOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Assigning...' : 'Assign as Manager'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Manager Permissions Modal */}
      <Modal
        open={Boolean(permTarget)}
        onClose={() => setPermTarget(null)}
        title={`Manage Permissions · ${permTarget?.fullName ?? ''}`}
        subtitle={permTarget?.email}
        size="xl"
      >
        <form onSubmit={handleSavePermissions} className="space-y-4">
          {renderPermissionCheckboxes(permDraft, setPermDraft)}
          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setPermTarget(null)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Permissions'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manager Activity Modal */}
      <Modal
        open={Boolean(activityTarget)}
        onClose={() => setActivityTarget(null)}
        title={`Manager Activity · ${activityTarget?.fullName ?? ''}`}
        subtitle={activityTarget?.email}
        size="lg"
      >
        {loadingLogs ? (
          <p className="text-sm text-[#718096] py-6 text-center">
            Loading manager activity history...
          </p>
        ) : activityLogs.length === 0 ? (
          <p className="text-sm text-[#718096] py-6 text-center">
            No activity records logged by this Property Manager yet.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0] max-h-96 overflow-y-auto text-xs">
            {activityLogs.map((log) => (
              <div
                key={log.id}
                className="py-3 flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#10264A]">{log.action}</p>
                  <p className="text-[#718096] mt-0.5">
                    {log.module}
                    {log.details ? ` · ${log.details}` : ''}
                  </p>
                </div>
                <span className="text-[11px] text-[#718096] shrink-0 tabular-nums">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
