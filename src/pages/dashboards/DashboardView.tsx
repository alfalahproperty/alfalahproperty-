import React, { useMemo } from 'react';
import {
  Building2,
  Users,
  UserCheck,
  UserSquare2,
  Banknote,
  AlertCircle,
  Wrench,
  FileText,
  Plus,
  ArrowRight,
  Bell,
  ShieldCheck,
  MailCheck,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { StatusText } from '../../components/ui/StatusText';
import { AppRoute, hasAnyManagerPermission, hasManagerPermission } from '../../types/pms';
import {
  daysUntil,
  formatDate,
  formatDateTime,
  formatPKR,
  formatRentMonth,
  isPaymentOverdue,
} from '../../utils/format';

interface DashboardViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const { profile } = useAuth();
  const {
    users,
    pendingRegistrations,
    owners,
    tenants,
    properties,
    agreements,
    payments,
    maintenanceRequests,
    notifications,
    activityLogs,
    loading,
  } = usePmsData();

  const role = profile?.role ?? 'tenant';

  const metrics = useMemo(() => {
    const totalProperties = properties.length;
    const occupiedProperties = properties.filter((p) => p.status === 'Occupied').length;
    const vacantProperties = properties.filter((p) => p.status === 'Available').length;
    const maintenanceProperties = properties.filter(
      (p) => p.status === 'Under Maintenance'
    ).length;

    const totalManagers = users.filter(
      (u) => u.role === 'manager' && u.status === 'active'
    ).length;
    const totalStaff = 1 + totalManagers;

    const regUidSet = new Set(pendingRegistrations.map((r) => r.uid));
    const userUidSet = new Set(users.map((u) => u.uid));
    const extraUserCount = pendingRegistrations.filter(
      (r) => !userUidSet.has(r.uid)
    ).length;
    const totalRegisteredUsers = users.length + extraUserCount;

    const pendingOwnerRegs = pendingRegistrations.filter(
      (r) => r.requestedRole === 'owner' && r.approvalStatus === 'pending_admin'
    ).length;
    const pendingTenantRegs = pendingRegistrations.filter(
      (r) => r.requestedRole === 'tenant' && r.approvalStatus === 'pending_admin'
    ).length;
    const emailVerificationPending = pendingRegistrations.filter(
      (r) => !r.emailVerified
    ).length;
    const awaitingAdminApproval = pendingRegistrations.filter(
      (r) => r.approvalStatus === 'pending_admin'
    ).length;
    const approvedAccounts =
      users.filter((u) => u.status === 'active').length +
      pendingRegistrations.filter(
        (r) =>
          r.approvalStatus === 'approved' &&
          r.accountStatus !== 'inactive' &&
          !userUidSet.has(r.uid)
      ).length;
    const rejectedAccounts =
      pendingRegistrations.filter((r) => r.approvalStatus === 'rejected').length +
      users.filter((u) => u.status === 'rejected' && !regUidSet.has(u.uid)).length;

    const expectedMonthlyRent = agreements
      .filter((a) => a.status === 'Active')
      .reduce((sum, a) => sum + a.monthlyRent, 0);
    const totalRentCollected = payments.reduce((sum, p) => sum + p.amountPaid, 0);
    const pendingRent = payments.reduce((sum, p) => sum + p.remainingBalance, 0);
    const overduePayments = payments.filter((p) => isPaymentOverdue(p));
    const overdueAmount = overduePayments.reduce(
      (sum, p) => sum + p.remainingBalance,
      0
    );

    const openMaintenance = maintenanceRequests.filter(
      (m) => !['Completed', 'Rejected'].includes(m.status)
    );

    const expiringAgreements = agreements.filter((a) => {
      if (a.status !== 'Active') return false;
      const d = daysUntil(a.endDate);
      return d !== null && d <= 30;
    });

    return {
      totalProperties,
      occupiedProperties,
      vacantProperties,
      maintenanceProperties,
      totalOwners: owners.length,
      totalTenants: tenants.length,
      totalManagers,
      totalStaff,
      totalRegisteredUsers,
      pendingOwnerRegs,
      pendingTenantRegs,
      emailVerificationPending,
      awaitingAdminApproval,
      approvedAccounts,
      rejectedAccounts,
      expectedMonthlyRent,
      totalRentCollected,
      pendingRent,
      overduePayments,
      overdueAmount,
      openMaintenance,
      expiringAgreements,
    };
  }, [properties, users, pendingRegistrations, owners, tenants, payments, maintenanceRequests, agreements]);

  // Aggregate last 6 months from real rentPayments records
  const monthlySeries = useMemo(() => {
    const map = new Map<string, { collected: number; billed: number }>();
    payments.forEach((p) => {
      const curr = map.get(p.rentMonth) ?? { collected: 0, billed: 0 };
      curr.collected += p.amountPaid;
      curr.billed += p.rentAmount;
      map.set(p.rentMonth, curr);
    });
    const keys = Array.from(map.keys()).sort().slice(-6);
    const maxVal = Math.max(
      1,
      ...keys.map((k) => Math.max(map.get(k)!.billed, map.get(k)!.collected))
    );
    return {
      items: keys.map((k) => ({
        month: k,
        collected: map.get(k)!.collected,
        billed: map.get(k)!.billed,
      })),
      maxVal,
    };
  }, [payments]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 bg-white border border-[#E2E8F0] rounded-xl animate-pulse"
          />
        ))}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // TENANT PORTAL DASHBOARD
  // -------------------------------------------------------------------------
  if (role === 'tenant') {
    const activeAgreement = agreements.find((a) => a.status === 'Active') ?? agreements[0];
    const myProperty = properties[0];
    const unreadNotifs = notifications.filter((n) => !n.isRead);

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#10264A]">
              Welcome back, {profile?.fullName}
            </h2>
            <p className="text-sm text-[#718096]">
              Your rented property, active lease terms, rent balance, and repair requests.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('maintenance')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Submit Maintenance Request
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <p className="text-xs text-[#718096]">Monthly Rent</p>
            <p className="text-2xl font-bold text-[#10264A] font-mono tabular-nums mt-1">
              {formatPKR(activeAgreement?.monthlyRent ?? myProperty?.monthlyRent ?? 0)}
            </p>
            <p className="text-xs text-[#718096] mt-1">
              {activeAgreement
                ? `Due on Day ${activeAgreement.paymentDueDay} monthly`
                : 'No active lease'}
            </p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <p className="text-xs text-[#718096]">Total Paid Rent</p>
            <p className="text-2xl font-bold text-[#16865B] font-mono tabular-nums mt-1">
              {formatPKR(metrics.totalRentCollected)}
            </p>
            <p className="text-xs text-[#718096] mt-1 tabular-nums">
              {payments.filter((p) => p.status === 'Paid').length} settled period(s)
            </p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <p className="text-xs text-[#718096]">Pending Rent Balance</p>
            <p className="text-2xl font-bold text-[#D99A22] font-mono tabular-nums mt-1">
              {formatPKR(metrics.pendingRent)}
            </p>
            <p className="text-xs text-[#D64545] mt-1 tabular-nums">
              {metrics.overduePayments.length > 0
                ? `${formatPKR(metrics.overdueAmount)} overdue`
                : 'No overdue balance'}
            </p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <p className="text-xs text-[#718096]">Maintenance Tickets</p>
            <p className="text-2xl font-bold text-[#173B69] font-mono tabular-nums mt-1">
              {metrics.openMaintenance.length}
            </p>
            <p className="text-xs text-[#718096] mt-1">Open repair requests</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#10264A]">
                Rented Property & Agreement
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('agreements')}
                className="text-xs font-semibold text-[#173B69] hover:underline cursor-pointer"
              >
                View Agreement
              </button>
            </div>
            {myProperty ? (
              <div className="space-y-2.5 text-sm">
                <p className="font-bold text-[#10264A] text-base">
                  {myProperty.title}{' '}
                  <span className="text-xs font-mono text-[#718096]">
                    ({myProperty.propertyCode})
                  </span>
                </p>
                <p className="text-xs text-[#718096]">
                  {myProperty.address}, {myProperty.area}, {myProperty.city}
                </p>
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E2E8F0] text-xs">
                  <div>
                    <span className="text-[#718096]">Type & Size</span>
                    <p className="font-semibold text-[#182235]">
                      {myProperty.propertyType} · {myProperty.size}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#718096]">Lease Term</span>
                    <p className="font-semibold text-[#182235] tabular-nums">
                      {activeAgreement
                        ? `${formatDate(activeAgreement.startDate)} – ${formatDate(
                            activeAgreement.endDate
                          )}`
                        : '—'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#718096]">
                No property is currently assigned to your tenant account. Contact your
                property manager if your lease has not been linked yet.
              </p>
            )}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#10264A]">
                Recent Notifications ({unreadNotifs.length} unread)
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-[#173B69] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-[#718096]">No notifications yet.</p>
            ) : (
              <ul className="divide-y divide-[#E2E8F0] text-xs">
                {notifications.slice(0, 4).map((n) => (
                  <li key={n.id} className="py-2.5 flex items-start gap-2.5">
                    <Bell className="w-3.5 h-3.5 text-[#D4A72C] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#10264A]">{n.title}</p>
                      <p className="text-[#718096]">{n.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="text-base font-bold text-[#10264A]">
              Recent Rent Payments
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-semibold text-[#173B69] hover:underline cursor-pointer"
            >
              Full History
            </button>
          </div>
          {payments.length === 0 ? (
            <p className="p-6 text-sm text-[#718096]">No rent ledger entries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                    <th className="py-2.5 px-4">Month</th>
                    <th className="py-2.5 px-4 text-right">Rent</th>
                    <th className="py-2.5 px-4 text-right">Paid</th>
                    <th className="py-2.5 px-4 text-right">Balance</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {payments.slice(0, 5).map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-medium">
                        {formatRentMonth(p.rentMonth)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPKR(p.rentAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#16865B] tabular-nums">
                        {formatPKR(p.amountPaid)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#D99A22] tabular-nums">
                        {formatPKR(p.remainingBalance)}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusText status={p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // ADMIN, PROPERTY MANAGER & OWNER DASHBOARDS
  // -------------------------------------------------------------------------
  const isAdmin = role === 'admin';
  const isStaff = role === 'admin' || role === 'manager';

  const occupancyPct =
    metrics.totalProperties > 0
      ? Math.round((metrics.occupiedProperties / metrics.totalProperties) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            {isAdmin
              ? 'Executive System Overview'
              : role === 'manager'
              ? 'Property Operations Overview'
              : 'Property Owner Portfolio'}
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Live portfolio performance, rent collection ledger, and maintenance status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isStaff ? (
            <>
              {hasAnyManagerPermission(profile, ['manageProperties', 'manageUnits']) && (
                <button
                  type="button"
                  onClick={() => onNavigate('properties')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Properties
                </button>
              )}
              {hasManagerPermission(profile, 'manageAgreements') && (
                <button
                  type="button"
                  onClick={() => onNavigate('agreements')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#10264A] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Agreements
                </button>
              )}
              {hasAnyManagerPermission(profile, ['manageRent', 'managePayments']) && (
                <button
                  type="button"
                  onClick={() => onNavigate('payments')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#10264A] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Banknote className="w-3.5 h-3.5" />
                  Record Rent
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('staff-permissions')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#10264A] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Staff Permissions
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Portfolio Reports
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Registration & Verification Alert (Primary Admin & Authorized Managers) */}
      {(isAdmin ||
        hasAnyManagerPermission(profile, [
          'approveOwnerRegistrations',
          'approveTenantRegistrations',
        ])) &&
        metrics.awaitingAdminApproval > 0 && (
          <div className="bg-[#D4A72C]/12 border border-[#D4A72C]/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-[#D99A22] shrink-0" />
              <p className="text-sm font-medium text-[#10264A]">
                <strong className="tabular-nums">
                  {metrics.awaitingAdminApproval}
                </strong>{' '}
                registration(s) pending Administrator approval
                {metrics.emailVerificationPending > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <strong className="tabular-nums">
                      {metrics.emailVerificationPending}
                    </strong>{' '}
                    with unverified email
                  </>
                )}
                .
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Verification & Approvals
            </button>
          </div>
        )}

      {/* User & Registration Overview (Admin only — 8 live metrics) */}
      {isAdmin && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#10264A]">
              User & Registration Overview
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="text-xs font-semibold text-[#173B69] hover:underline cursor-pointer"
            >
              Manage Account Approvals
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Total Registered Users</span>
                <Users className="w-4 h-4 text-[#173B69]" />
              </div>
              <p className="text-xl font-bold text-[#10264A] font-mono tabular-nums mt-1">
                {metrics.totalRegisteredUsers}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Pending Owner Registrations</span>
                <UserCheck className="w-4 h-4 text-[#D99A22]" />
              </div>
              <p className="text-xl font-bold text-[#D99A22] font-mono tabular-nums mt-1">
                {metrics.pendingOwnerRegs}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Pending Tenant Registrations</span>
                <UserSquare2 className="w-4 h-4 text-[#D99A22]" />
              </div>
              <p className="text-xl font-bold text-[#D99A22] font-mono tabular-nums mt-1">
                {metrics.pendingTenantRegs}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Email Verification Pending</span>
                <MailCheck className="w-4 h-4 text-[#173B69]" />
              </div>
              <p className="text-xl font-bold text-[#173B69] font-mono tabular-nums mt-1">
                {metrics.emailVerificationPending}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Awaiting Admin Approval</span>
                <Clock className="w-4 h-4 text-[#D99A22]" />
              </div>
              <p className="text-xl font-bold text-[#D99A22] font-mono tabular-nums mt-1">
                {metrics.awaitingAdminApproval}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Approved Accounts</span>
                <CheckCircle2 className="w-4 h-4 text-[#16865B]" />
              </div>
              <p className="text-xl font-bold text-[#16865B] font-mono tabular-nums mt-1">
                {metrics.approvedAccounts}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Rejected Accounts</span>
                <XCircle className="w-4 h-4 text-[#D64545]" />
              </div>
              <p className="text-xl font-bold text-[#D64545] font-mono tabular-nums mt-1">
                {metrics.rejectedAccounts}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-center justify-between text-[#718096]">
                <span className="text-xs">Total Staff (Admin + Managers)</span>
                <ShieldCheck className="w-4 h-4 text-[#16865B]" />
              </div>
              <p className="text-xl font-bold text-[#10264A] font-mono tabular-nums mt-1">
                {metrics.totalStaff}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-medium">Total Properties</span>
            <Building2 className="w-4 h-4 text-[#173B69]" />
          </div>
          <p className="text-2xl font-bold text-[#10264A] font-mono tabular-nums">
            {metrics.totalProperties}
          </p>
          <p className="text-xs text-[#718096] mt-1 tabular-nums">
            {metrics.occupiedProperties} Occupied · {metrics.vacantProperties} Vacant
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-medium">Expected Monthly Rent</span>
            <Banknote className="w-4 h-4 text-[#173B69]" />
          </div>
          <p className="text-2xl font-bold text-[#10264A] font-mono tabular-nums">
            {formatPKR(metrics.expectedMonthlyRent)}
          </p>
          <p className="text-xs text-[#718096] mt-1 tabular-nums">
            From {agreements.filter((a) => a.status === 'Active').length} active lease(s)
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-medium">Total Rent Collected</span>
            <Banknote className="w-4 h-4 text-[#16865B]" />
          </div>
          <p className="text-2xl font-bold text-[#16865B] font-mono tabular-nums">
            {formatPKR(metrics.totalRentCollected)}
          </p>
          <p className="text-xs text-[#718096] mt-1 tabular-nums">
            Across {payments.length} ledger period(s)
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-medium">Pending / Outstanding Rent</span>
            <AlertCircle className="w-4 h-4 text-[#D99A22]" />
          </div>
          <p className="text-2xl font-bold text-[#D99A22] font-mono tabular-nums">
            {formatPKR(metrics.pendingRent)}
          </p>
          <p className="text-xs text-[#D64545] mt-1 tabular-nums">
            {formatPKR(metrics.overdueAmount)} overdue ({metrics.overduePayments.length})
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-medium">Pending Maintenance</span>
            <Wrench className="w-4 h-4 text-[#173B69]" />
          </div>
          <p className="text-2xl font-bold text-[#10264A] font-mono tabular-nums">
            {metrics.openMaintenance.length}
          </p>
          <p className="text-xs text-[#718096] mt-1 tabular-nums">
            {maintenanceRequests.length} total requests logged
          </p>
        </div>
      </div>

      {/* Secondary Directory Stats (Admin & Manager) */}
      {isStaff && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#718096]">Owners</p>
              <p className="text-lg font-bold text-[#10264A] font-mono tabular-nums">
                {metrics.totalOwners}
              </p>
            </div>
            <UserCheck className="w-5 h-5 text-[#173B69]/60" />
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#718096]">Tenants</p>
              <p className="text-lg font-bold text-[#10264A] font-mono tabular-nums">
                {metrics.totalTenants}
              </p>
            </div>
            <UserSquare2 className="w-5 h-5 text-[#173B69]/60" />
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#718096]">Property Managers</p>
              <p className="text-lg font-bold text-[#10264A] font-mono tabular-nums">
                {metrics.totalManagers}
              </p>
            </div>
            <Users className="w-5 h-5 text-[#173B69]/60" />
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#718096]">Active Leases</p>
              <p className="text-lg font-bold text-[#10264A] font-mono tabular-nums">
                {agreements.filter((a) => a.status === 'Active').length}
              </p>
            </div>
            <FileText className="w-5 h-5 text-[#D4A72C]" />
          </div>
        </div>
      )}

      {/* Charts Row: Monthly Rent Collection & Occupancy */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#10264A]">
                Monthly Rent Collection vs Billed (PKR)
              </h3>
              <p className="text-xs text-[#718096]">
                Computed directly from Firestore rent ledger records
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#718096]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" />
                Billed
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#10264A] font-medium">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#10264A]" />
                Collected
              </span>
            </div>
          </div>

          {monthlySeries.items.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-[#718096] border border-dashed border-[#E2E8F0] rounded-lg">
              Record rent payments to visualize monthly collection trends.
            </div>
          ) : (
            <div className="h-52 flex items-end gap-4 pt-6">
              {monthlySeries.items.map((item) => {
                const billedH = Math.max(
                  8,
                  Math.round((item.billed / monthlySeries.maxVal) * 140)
                );
                const collectedH = Math.max(
                  4,
                  Math.round((item.collected / monthlySeries.maxVal) * 140)
                );
                return (
                  <div
                    key={item.month}
                    className="flex-1 flex flex-col items-center gap-2 min-w-0"
                  >
                    <div className="w-full flex items-end justify-center gap-1.5 h-36">
                      <div
                        className="w-5 sm:w-7 bg-[#E2E8F0] rounded-t"
                        style={{ height: `${billedH}px` }}
                        title={`Billed: ${formatPKR(item.billed)}`}
                      />
                      <div
                        className="w-5 sm:w-7 bg-[#10264A] rounded-t"
                        style={{ height: `${collectedH}px` }}
                        title={`Collected: ${formatPKR(item.collected)}`}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-[11px] font-semibold text-[#182235] tabular-nums">
                        {item.month}
                      </p>
                      <p className="text-[10px] font-mono text-[#16865B] tabular-nums truncate">
                        {formatPKR(item.collected)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-[#10264A] mb-1">
              Occupancy Summary
            </h3>
            <p className="text-xs text-[#718096] mb-5">
              Live portfolio utilization across all properties
            </p>

            <div className="mb-5">
              <div className="flex items-baseline justify-between mb-1.5">
                <span className="text-3xl font-bold text-[#10264A] font-mono tabular-nums">
                  {occupancyPct}%
                </span>
                <span className="text-xs text-[#718096] tabular-nums">
                  {metrics.occupiedProperties} / {metrics.totalProperties} Occupied
                </span>
              </div>
              <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#16865B] rounded-full transition-all"
                  style={{ width: `${occupancyPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2.5 text-xs border-t border-[#E2E8F0] pt-4 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#718096]">Occupied</span>
                <span className="font-semibold text-[#173B69]">
                  {metrics.occupiedProperties}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#718096]">Available / Vacant</span>
                <span className="font-semibold text-[#16865B]">
                  {metrics.vacantProperties}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#718096]">Under Maintenance</span>
                <span className="font-semibold text-[#D99A22]">
                  {metrics.maintenanceProperties}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#718096]">Agreements Expiring ≤30d</span>
                <span className="font-semibold text-[#D64545]">
                  {metrics.expiringAgreements.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tables Row: Recent Payments & Maintenance / Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#10264A]">
              Recent & Pending Rent Payments
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-semibold text-[#173B69] hover:underline cursor-pointer"
            >
              Open Ledger
            </button>
          </div>
          {payments.length === 0 ? (
            <p className="p-5 text-xs text-[#718096]">No rent records yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] text-xs">
              {payments.slice(0, 5).map((p) => (
                <div
                  key={p.id}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#10264A] truncate">
                      {p.propertyTitle}
                    </p>
                    <p className="text-[#718096] truncate">
                      {p.tenantName} · {p.rentMonth}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="font-mono font-semibold text-[#10264A]">
                      {formatPKR(p.amountPaid)}
                    </p>
                    <StatusText status={p.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#10264A]">
              {isAdmin && activityLogs.length > 0
                ? 'Recent System Activity'
                : 'Recent Maintenance Requests'}
            </h3>
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  isAdmin && activityLogs.length > 0
                    ? 'activity-logs'
                    : 'maintenance'
                )
              }
              className="text-xs font-semibold text-[#173B69] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {isAdmin && activityLogs.length > 0 ? (
            <div className="divide-y divide-[#E2E8F0] text-xs">
              {activityLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#10264A] truncate">
                      {log.action}
                    </p>
                    <p className="text-[#718096] truncate">
                      {log.actorName} ({log.actorRole}) · {log.details || log.module}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#718096] shrink-0 tabular-nums">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          ) : maintenanceRequests.length === 0 ? (
            <p className="p-5 text-xs text-[#718096]">
              No maintenance requests submitted yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] text-xs">
              {maintenanceRequests.slice(0, 5).map((m) => (
                <div
                  key={m.id}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#10264A] truncate">
                      {m.title}
                    </p>
                    <p className="text-[#718096] truncate">
                      {m.propertyTitle} · {m.category}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <StatusText status={m.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
