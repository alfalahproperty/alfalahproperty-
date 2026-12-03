import React, { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ui/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PmsDataProvider } from './context/PmsDataContext';
import { AppShell, canAccessRoute, getFirstAccessibleRoute } from './components/layout/AppShell';
import { RoleSelectionPage } from './pages/auth/RoleSelectionPage';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';
import { ManagerLoginPage } from './pages/auth/ManagerLoginPage';
import { OwnerLoginPage } from './pages/auth/OwnerLoginPage';
import { TenantLoginPage } from './pages/auth/TenantLoginPage';
import { OwnerSignupPage } from './pages/auth/OwnerSignupPage';
import { TenantSignupPage } from './pages/auth/TenantSignupPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import {
  AccountGateScreen,
  UnauthorizedPage,
} from './pages/auth/AccessGatePages';
import { DashboardView } from './pages/dashboards/DashboardView';
import { AccountApprovalsPage } from './pages/admin/AccountApprovalsPage';
import { StaffPermissionsPage } from './pages/admin/StaffPermissionsPage';
import { UserManagementPage } from './pages/admin/UserManagementPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { ActivityLogsPage } from './pages/admin/ActivityLogsPage';
import { PropertiesPage } from './pages/modules/PropertiesPage';
import { OwnersPage } from './pages/modules/OwnersPage';
import { TenantsPage } from './pages/modules/TenantsPage';
import { AgreementsPage } from './pages/modules/AgreementsPage';
import { PaymentsPage } from './pages/modules/PaymentsPage';
import { MaintenancePage } from './pages/modules/MaintenancePage';
import { ReportsPage } from './pages/modules/ReportsPage';
import { NotificationsPage } from './pages/modules/NotificationsPage';
import { ProfilePage } from './pages/common/ProfilePage';
import { AppRoute, UserRole } from './types/pms';
import { AL_FALAH_LOGO_URL } from './utils/format';
import {
  AUTH_PATHS,
  ROLE_LOGIN_PATHS,
  getRoleModulePath,
  normalizePathname,
  parseProtectedRolePath,
} from './utils/authRoutes';

function AppContent() {
  const { firebaseUser, profile, authReady, profileLoading } = useAuth();
  const [currentUrl, setCurrentUrl] = useState<string>(
    () => window.location.pathname + window.location.search
  );

  // Sync browser back/forward buttons
  useEffect(() => {
    const onPopState = () => {
      setCurrentUrl(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigatePath = useCallback((path: string, replace = false) => {
    if (replace) {
      window.history.replaceState({}, '', path);
    } else {
      window.history.pushState({}, '', path);
    }
    setCurrentUrl(path);
  }, []);

  const urlObj = new URL(currentUrl, window.location.origin);
  const pathname = normalizePathname(urlObj.pathname);
  const searchParams = urlObj.searchParams;

  // Check URL for Firebase password reset action
  const resetOobCode =
    searchParams.get('mode') === 'resetPassword' ? searchParams.get('oobCode') : null;

  // Redirect unauthenticated users trying to access protected dashboards to that role's login page
  useEffect(() => {
    if (!authReady || profileLoading) return;

    if (!firebaseUser) {
      const parsed = parseProtectedRolePath(pathname);
      if (parsed.rolePrefix) {
        navigatePath(ROLE_LOGIN_PATHS[parsed.rolePrefix], true);
      }
      return;
    }

    const isEmailRequirementMet =
      profile?.role === 'owner' || profile?.role === 'tenant'
        ? true
        : Boolean(firebaseUser.emailVerified);

    // Authenticated & active user landing on /, login, or signup routes -> redirect to their dashboard
    if (isEmailRequirementMet && profile?.status === 'active') {
      const isAuthEntryPath =
        pathname === AUTH_PATHS.selection ||
        pathname === AUTH_PATHS.adminLogin ||
        pathname === AUTH_PATHS.managerLogin ||
        pathname === AUTH_PATHS.ownerLogin ||
        pathname === AUTH_PATHS.tenantLogin ||
        pathname === AUTH_PATHS.ownerSignup ||
        pathname === AUTH_PATHS.tenantSignup ||
        pathname === AUTH_PATHS.forgotPassword ||
        pathname === '/login' ||
        pathname === '/signup';

      if (isAuthEntryPath) {
        const defaultRoute = getFirstAccessibleRoute(
          profile.role,
          profile.permissions
        );
        navigatePath(getRoleModulePath(profile.role, defaultRoute), true);
      }
    }
  }, [authReady, profileLoading, firebaseUser, profile, pathname, navigatePath]);

  if (resetOobCode) {
    return (
      <ResetPasswordPage
        oobCode={resetOobCode}
        onComplete={() => {
          navigatePath(AUTH_PATHS.selection, true);
        }}
      />
    );
  }

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] flex flex-col items-center justify-center p-6">
        <img
          src={AL_FALAH_LOGO_URL}
          alt="Al Falah Property Management Seal"
          className="h-20 w-20 object-contain mb-4"
        />
        <p className="text-sm font-semibold text-[#10264A]">
          Loading Al Falah Property Management System...
        </p>
      </div>
    );
  }

  // Unauthenticated routes: Role selection, 4 separate logins, 2 separate signups, forgot password
  if (!firebaseUser) {
    switch (pathname) {
      case AUTH_PATHS.adminLogin:
        return <AdminLoginPage onNavigatePath={navigatePath} />;
      case AUTH_PATHS.managerLogin:
        return <ManagerLoginPage onNavigatePath={navigatePath} />;
      case AUTH_PATHS.ownerLogin:
        return <OwnerLoginPage onNavigatePath={navigatePath} />;
      case AUTH_PATHS.tenantLogin:
        return <TenantLoginPage onNavigatePath={navigatePath} />;
      case AUTH_PATHS.ownerSignup:
        return <OwnerSignupPage onNavigatePath={navigatePath} />;
      case AUTH_PATHS.tenantSignup:
        return <TenantSignupPage onNavigatePath={navigatePath} />;
      case AUTH_PATHS.forgotPassword: {
        const fromRole = searchParams.get('from') as UserRole | null;
        const returnPath =
          fromRole && ROLE_LOGIN_PATHS[fromRole]
            ? ROLE_LOGIN_PATHS[fromRole]
            : AUTH_PATHS.selection;
        return (
          <ForgotPasswordPage
            returnPath={returnPath}
            onNavigatePath={navigatePath}
          />
        );
      }
      case AUTH_PATHS.selection:
      default:
        return <RoleSelectionPage onNavigatePath={navigatePath} />;
    }
  }

  const isEmailRequirementMet =
    profile?.role === 'owner' || profile?.role === 'tenant'
      ? true
      : Boolean(firebaseUser.emailVerified);

  // Pending / rejected / deactivated / unverified-staff account gate (blocks dashboard access)
  if (!isEmailRequirementMet || !profile || profile.status !== 'active') {
    return <AccountGateScreen />;
  }

  const parsed = parseProtectedRolePath(pathname);
  const rolePrefixMismatch =
    parsed.rolePrefix !== null && parsed.rolePrefix !== profile.role;
  const activeRoute: AppRoute = parsed.moduleRoute ?? 'dashboard';
  const isAllowed =
    !rolePrefixMismatch &&
    canAccessRoute(profile.role, activeRoute, profile.permissions);

  const handleModuleNavigate = (route: AppRoute) => {
    navigatePath(getRoleModulePath(profile.role, route));
  };

  const renderPage = () => {
    if (!isAllowed || pathname === AUTH_PATHS.unauthorized) {
      const fallbackRoute = getFirstAccessibleRoute(
        profile.role,
        profile.permissions
      );
      return (
        <UnauthorizedPage
          onBack={() =>
            navigatePath(getRoleModulePath(profile.role, fallbackRoute), true)
          }
        />
      );
    }

    switch (activeRoute) {
      case 'dashboard':
        return <DashboardView onNavigate={handleModuleNavigate} />;
      case 'approvals':
        return <AccountApprovalsPage />;
      case 'staff-permissions':
        return <StaffPermissionsPage />;
      case 'users':
        return <UserManagementPage />;
      case 'properties':
        return <PropertiesPage />;
      case 'owners':
        return <OwnersPage />;
      case 'tenants':
        return <TenantsPage />;
      case 'agreements':
        return <AgreementsPage />;
      case 'payments':
        return <PaymentsPage />;
      case 'maintenance':
        return <MaintenancePage />;
      case 'reports':
        return <ReportsPage />;
      case 'activity-logs':
        return <ActivityLogsPage />;
      case 'notifications':
        return <NotificationsPage onNavigate={handleModuleNavigate} />;
      case 'profile':
        return <ProfilePage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardView onNavigate={handleModuleNavigate} />;
    }
  };

  return (
    <AppShell activeRoute={activeRoute} onNavigate={handleModuleNavigate}>
      {renderPage()}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <PmsDataProvider>
            <AppContent />
          </PmsDataProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
