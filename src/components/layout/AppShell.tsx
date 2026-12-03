import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  UserCheck,
  UserSquare2,
  FileText,
  Banknote,
  Wrench,
  BarChart3,
  History,
  Bell,
  UserCircle,
  Settings,
  LogOut,
  Menu,
  X,
  Search,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { AppRoute, UserRole } from '../../types/pms';
import {
  canAccessRoute,
  getFirstAccessibleRoute,
  ROUTE_ALLOWED_ROLES,
} from '../../utils/authRoutes';
import { AL_FALAH_LOGO_URL, formatPKR } from '../../utils/format';

export { canAccessRoute, getFirstAccessibleRoute };

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ROUTE_ALLOWED_ROLES.dashboard },
  { id: 'approvals', label: 'Account Verification & Approvals', icon: ShieldCheck, roles: ROUTE_ALLOWED_ROLES.approvals },
  { id: 'staff-permissions', label: 'Staff & Permissions', icon: KeyRound, roles: ROUTE_ALLOWED_ROLES['staff-permissions'] },
  { id: 'users', label: 'User Management', icon: Users, roles: ROUTE_ALLOWED_ROLES.users },
  { id: 'properties', label: 'Properties', icon: Building2, roles: ROUTE_ALLOWED_ROLES.properties },
  { id: 'owners', label: 'Owners', icon: UserCheck, roles: ROUTE_ALLOWED_ROLES.owners },
  { id: 'tenants', label: 'Tenants', icon: UserSquare2, roles: ROUTE_ALLOWED_ROLES.tenants },
  { id: 'agreements', label: 'Rental Agreements', icon: FileText, roles: ROUTE_ALLOWED_ROLES.agreements },
  { id: 'payments', label: 'Rent & Payments', icon: Banknote, roles: ROUTE_ALLOWED_ROLES.payments },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench, roles: ROUTE_ALLOWED_ROLES.maintenance },
  { id: 'reports', label: 'Reports', icon: BarChart3, roles: ROUTE_ALLOWED_ROLES.reports },
  { id: 'activity-logs', label: 'Activity Logs', icon: History, roles: ROUTE_ALLOWED_ROLES['activity-logs'] },
  { id: 'notifications', label: 'Notifications', icon: Bell, roles: ROUTE_ALLOWED_ROLES.notifications },
  { id: 'profile', label: 'My Profile', icon: UserCircle, roles: ROUTE_ALLOWED_ROLES.profile },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ROUTE_ALLOWED_ROLES.settings },
];

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export function AppShell({ activeRoute, onNavigate, children }: AppShellProps) {
  const { profile, logout } = useAuth();
  const {
    pendingRegistrations,
    properties,
    owners,
    tenants,
    agreements,
    payments,
    notifications,
  } = usePmsData();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const role = profile?.role ?? 'tenant';
  const permissions = profile?.permissions;

  const visibleNav = useMemo(() => {
    return NAV_ITEMS.filter((item) =>
      canAccessRoute(role, item.id, permissions)
    ).map((item) => {
      if (role === 'owner') {
        if (item.id === 'properties') return { ...item, label: 'My Properties' };
        if (item.id === 'tenants') return { ...item, label: 'My Tenants' };
        if (item.id === 'agreements') return { ...item, label: 'Rental Info' };
        if (item.id === 'payments') return { ...item, label: 'Payment History' };
      }
      if (role === 'tenant') {
        if (item.id === 'properties') return { ...item, label: 'My Property' };
        if (item.id === 'agreements') return { ...item, label: 'My Agreement' };
        if (item.id === 'payments') return { ...item, label: 'My Rent & History' };
      }
      return item;
    });
  }, [role, permissions]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const awaitingApprovalCount = useMemo(() => {
    return pendingRegistrations.filter((reg) => {
      if (reg.approvalStatus !== 'pending_admin') return false;
      if (role === 'admin') return true;
      if (role === 'manager') {
        if (reg.requestedRole === 'owner') return Boolean(permissions?.approveOwnerRegistrations);
        if (reg.requestedRole === 'tenant') return Boolean(permissions?.approveTenantRegistrations);
      }
      return false;
    }).length;
  }, [pendingRegistrations, role, permissions]);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return [];

    const results: Array<{
      type: string;
      title: string;
      subtitle: string;
      route: AppRoute;
    }> = [];

    if (canAccessRoute(role, 'properties', permissions)) {
      properties.forEach((p) => {
        if (
          p.propertyCode.toLowerCase().includes(q) ||
          p.title.toLowerCase().includes(q) ||
          p.area.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'Property',
            title: `${p.propertyCode} · ${p.title}`,
            subtitle: `${p.area}, ${p.city} · ${p.status}`,
            route: 'properties',
          });
        }
      });
    }

    if (canAccessRoute(role, 'owners', permissions)) {
      owners.forEach((o) => {
        if (
          o.fullName.toLowerCase().includes(q) ||
          o.ownerCode.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'Owner',
            title: `${o.ownerCode} · ${o.fullName}`,
            subtitle: `${o.phone} · ${o.email}`,
            route: 'owners',
          });
        }
      });
    }

    if (canAccessRoute(role, 'tenants', permissions)) {
      tenants.forEach((t) => {
        if (
          t.fullName.toLowerCase().includes(q) ||
          t.tenantCode.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'Tenant',
            title: `${t.tenantCode} · ${t.fullName}`,
            subtitle: t.assignedPropertyTitle || t.phone,
            route: 'tenants',
          });
        }
      });
    }

    if (canAccessRoute(role, 'agreements', permissions)) {
      agreements.forEach((a) => {
        if (
          a.agreementCode.toLowerCase().includes(q) ||
          a.propertyTitle.toLowerCase().includes(q) ||
          a.tenantName.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'Agreement',
            title: `${a.agreementCode} · ${a.propertyTitle}`,
            subtitle: `${a.tenantName} · ${a.status}`,
            route: 'agreements',
          });
        }
      });
    }

    if (canAccessRoute(role, 'payments', permissions)) {
      payments.forEach((p) => {
        if (
          p.paymentCode.toLowerCase().includes(q) ||
          p.propertyTitle.toLowerCase().includes(q) ||
          p.tenantName.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'Payment',
            title: `${p.paymentCode} · ${p.tenantName}`,
            subtitle: `${p.rentMonth} · ${formatPKR(p.amountPaid)} (${p.status})`,
            route: 'payments',
          });
        }
      });
    }

    return results.slice(0, 8);
  }, [globalQuery, properties, owners, tenants, agreements, payments, role, permissions]);

  const activeNavLabel =
    visibleNav.find((n) => n.id === activeRoute)?.label ?? 'Dashboard';

  const handleNavClick = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const roleLabel =
    role === 'admin'
      ? 'Administrator'
      : role === 'manager'
      ? 'Property Manager'
      : role === 'owner'
      ? 'Property Owner'
      : 'Tenant Portal';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#10264A] text-white">
      <div className="p-5 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-white rounded-full p-0.5 shrink-0">
            <img
              src={AL_FALAH_LOGO_URL}
              alt="Al Falah Property Management Seal"
              className="h-11 w-11 object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">Al Falah PMS</p>
            <p className="text-xs text-[#D4A72C] font-medium truncate">{roleLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-300 hover:text-white cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#173B69] text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#D4A72C]' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'notifications' && unreadCount > 0 && (
                <span className="text-xs font-mono font-semibold text-[#D4A72C] tabular-nums">
                  {unreadCount}
                </span>
              )}
              {item.id === 'approvals' && awaitingApprovalCount > 0 && (
                <span className="text-xs font-mono font-semibold text-[#D4A72C] tabular-nums">
                  {awaitingApprovalCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10">
        <div className="flex items-center gap-3 mb-3 px-1">
          <div className="w-9 h-9 rounded-full bg-[#173B69] border border-[#D4A72C]/40 flex items-center justify-center text-xs font-bold text-white shrink-0">
            {(profile?.fullName ?? 'U').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {profile?.fullName}
            </p>
            <p className="text-[11px] text-slate-400 truncate">{profile?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 bg-white/8 hover:bg-[#D64545] hover:text-white rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#10264A]/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#E2E8F0] text-[#10264A] hover:bg-[#F5F7FB] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-[#718096] hidden sm:block truncate">
                Al Falah PMS / {roleLabel}
              </p>
              <h1 className="text-base sm:text-lg font-bold text-[#10264A] truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden md:block w-72">
              <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search ID, property, owner, tenant..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F5F7FB] border border-[#CBD5E1] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
              />
              {searchFocused && globalQuery.trim().length >= 2 && (
                <div className="absolute right-0 mt-2 w-96 bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden z-50">
                  {searchResults.length === 0 ? (
                    <p className="p-4 text-xs text-[#718096]">
                      No matching records found for &ldquo;{globalQuery}&rdquo;.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#E2E8F0]">
                      {searchResults.map((res, idx) => (
                        <li key={idx}>
                          <button
                            type="button"
                            onMouseDown={() => {
                              onNavigate(res.route);
                              setGlobalQuery('');
                            }}
                            className="w-full text-left px-4 py-2.5 hover:bg-[#F5F7FB] transition-colors cursor-pointer"
                          >
                            <p className="text-[11px] font-semibold text-[#D4A72C]">
                              {res.type}
                            </p>
                            <p className="text-xs font-semibold text-[#10264A] truncate">
                              {res.title}
                            </p>
                            <p className="text-[11px] text-[#718096] truncate">
                              {res.subtitle}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="relative p-2 rounded-lg border border-[#E2E8F0] text-[#182235] hover:bg-[#F5F7FB] transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D64545] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F5F7FB] text-xs font-semibold text-[#10264A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCircle className="w-4 h-4 text-[#173B69]" />
              <span>{profile?.fullName?.split(' ')[0] ?? 'Profile'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
