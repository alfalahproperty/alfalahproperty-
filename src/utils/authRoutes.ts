import { AppRoute, ManagerPermissions, UserRole } from '../types/pms';

export const AUTH_PATHS = {
  selection: '/',
  adminLogin: '/admin/login',
  managerLogin: '/manager/login',
  ownerLogin: '/owner/login',
  tenantLogin: '/tenant/login',
  ownerSignup: '/owner/signup',
  tenantSignup: '/tenant/signup',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  unauthorized: '/unauthorized',
} as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  manager: 'Property Manager',
  owner: 'Property Owner',
  tenant: 'Tenant',
};

export const ROLE_LOGIN_PATHS: Record<UserRole, string> = {
  admin: AUTH_PATHS.adminLogin,
  manager: AUTH_PATHS.managerLogin,
  owner: AUTH_PATHS.ownerLogin,
  tenant: AUTH_PATHS.tenantLogin,
};

export const ROLE_DASHBOARD_PATHS: Record<UserRole, string> = {
  admin: '/admin/dashboard',
  manager: '/manager/dashboard',
  owner: '/owner/dashboard',
  tenant: '/tenant/dashboard',
};

export const VALID_APP_ROUTES: AppRoute[] = [
  'dashboard',
  'approvals',
  'staff-permissions',
  'users',
  'properties',
  'owners',
  'tenants',
  'agreements',
  'payments',
  'maintenance',
  'reports',
  'activity-logs',
  'notifications',
  'profile',
  'settings',
];

export const ROUTE_ALLOWED_ROLES: Record<AppRoute, UserRole[]> = {
  dashboard: ['admin', 'manager', 'owner', 'tenant'],
  approvals: ['admin', 'manager'],
  'staff-permissions': ['admin'],
  users: ['admin'],
  properties: ['admin', 'manager', 'owner', 'tenant'],
  owners: ['admin', 'manager'],
  tenants: ['admin', 'manager', 'owner'],
  agreements: ['admin', 'manager', 'owner', 'tenant'],
  payments: ['admin', 'manager', 'owner', 'tenant'],
  maintenance: ['admin', 'manager', 'owner', 'tenant'],
  reports: ['admin', 'manager', 'owner'],
  'activity-logs': ['admin'],
  notifications: ['admin', 'manager', 'owner', 'tenant'],
  profile: ['admin', 'manager', 'owner', 'tenant'],
  settings: ['admin'],
};

export function canAccessRoute(
  role: UserRole,
  route: AppRoute,
  permissions?: Partial<ManagerPermissions>
): boolean {
  const allowed = ROUTE_ALLOWED_ROLES[route];
  if (!allowed || !allowed.includes(role)) return false;

  if (role !== 'manager') return true;

  const p = permissions ?? {};
  switch (route) {
    case 'dashboard':
      return Boolean(p.viewDashboard);
    case 'approvals':
      return Boolean(p.approveOwnerRegistrations || p.approveTenantRegistrations);
    case 'properties':
      return Boolean(p.manageProperties || p.manageUnits);
    case 'owners':
      return Boolean(p.manageOwners);
    case 'tenants':
      return Boolean(p.manageTenants);
    case 'agreements':
      return Boolean(p.manageAgreements);
    case 'payments':
      return Boolean(p.manageRent || p.managePayments);
    case 'maintenance':
      return Boolean(p.manageMaintenance);
    case 'reports':
      return Boolean(p.viewReports);
    case 'notifications':
    case 'profile':
      return true;
    default:
      return false;
  }
}

export function getFirstAccessibleRoute(
  role: UserRole,
  permissions?: Partial<ManagerPermissions>
): AppRoute {
  const found = VALID_APP_ROUTES.find((route) =>
    canAccessRoute(role, route, permissions)
  );
  return found ?? 'profile';
}

export function normalizePathname(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

export function getRoleModulePath(role: UserRole, moduleRoute: AppRoute): string {
  const prefix = `/${role}`;
  return `${prefix}/${moduleRoute}`;
}

export function parseProtectedRolePath(pathname: string): {
  rolePrefix: UserRole | null;
  moduleRoute: AppRoute | null;
} {
  const normalized = normalizePathname(pathname);
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) {
    return { rolePrefix: null, moduleRoute: null };
  }

  const first = parts[0];
  if (first === 'admin' || first === 'manager' || first === 'owner' || first === 'tenant') {
    const second = parts[1];
    if (!second) {
      return { rolePrefix: first, moduleRoute: 'dashboard' };
    }
    if (second === 'login' || second === 'signup') {
      return { rolePrefix: null, moduleRoute: null };
    }
    if (VALID_APP_ROUTES.includes(second as AppRoute)) {
      return { rolePrefix: first, moduleRoute: second as AppRoute };
    }
    return { rolePrefix: first, moduleRoute: null };
  }

  return { rolePrefix: null, moduleRoute: null };
}
