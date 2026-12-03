// Security Rules Payload Verification Matrix for Al Falah Property Management System
// Covers the 12 core adversarial vectors plus Primary Admin, Two-Stage Registration, and Delegated Manager Permissions.

export const DIRTY_DOZEN_SECURITY_TESTS = [
  {
    name: '01. Self-Admin Escalation on Signup',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Public users can only self-register with role in ["owner", "tenant"] and status == "pending"; Primary Admin bootstrap requires request.auth.token.email == "ahamvhaag@gmail.com".'
  },
  {
    name: '02. Self-Role Promotion via Profile Update',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'User self-update affectedKeys().hasOnly(["fullName", "phone", "avatarUrl", "updatedAt"]) blocks role/status/permissions mutation.'
  },
  {
    name: '03. Shadow Ghost Field Injection',
    collection: 'maintenanceRequests',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidMaintenanceRequest enforces strict keys().hasOnly(...) allowlist.'
  },
  {
    name: '04. Pending / Unapproved User Write Attempt',
    collection: 'maintenanceRequests',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isActiveTenant() requires users/$(uid).status == "active" (Admin approval); unapproved or rejected users cannot write even if signed in, and Staff accounts additionally enforce email_verified == true.'
  },
  {
    name: '05. Cross-Tenant Payment Read',
    collection: 'rentPayments',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Tenant read requires existing().tenantUid == request.auth.uid.'
  },
  {
    name: '06. Cross-Owner Property Update',
    collection: 'properties',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Property updates are strictly gated to isPrimaryAdmin() or hasManagerPermission("manageProperties" | "manageUnits").'
  },
  {
    name: '07. Orphaned Rental Agreement Creation',
    collection: 'rentalAgreements',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'exists() validates propertyId, ownerId, and tenantId before allowing creation.'
  },
  {
    name: '08. Negative or Mismatched Payment Amount',
    collection: 'rentPayments',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidRentPayment enforces amountPaid >= 0, amountPaid <= rentAmount, and remainingBalance == rentAmount - amountPaid.'
  },
  {
    name: '09. Document ID Poisoning & String Exhaustion',
    collection: 'properties',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId(propertyId) and .size() bounds reject oversized IDs and payloads.'
  },
  {
    name: '10. Timestamp Spoofing on Create/Update',
    collection: 'owners',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'createdAt == request.time and updatedAt == request.time enforce server timestamps.'
  },
  {
    name: '11. Audit Log Modification or Deletion',
    collection: 'activityLogs',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    reason: 'activityLogs enforces allow update, delete: if false.'
  },
  {
    name: '12. Tenant Direct Rent Payment Manipulation',
    collection: 'rentPayments',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Only isPrimaryAdmin() or hasManagerPermission("manageRent" | "managePayments") may create or update rentPayments.'
  },
  {
    name: '13. Secondary Admin Creation or Promotion Block',
    collection: 'users',
    operation: 'create | update',
    expected: 'PERMISSION_DENIED',
    reason: 'isPrimaryAdmin() locks admin role to ahamvhaag@gmail.com only; Primary Admin user updates restrict non-primary targets to ["manager", "owner", "tenant"].'
  },
  {
    name: '14. Primary Admin Account Modification or Deletion Block',
    collection: 'users',
    operation: 'update | delete',
    expected: 'PERMISSION_DENIED',
    reason: 'existing().email != "ahamvhaag@gmail.com" prevents modifying/deleting the Primary Administrator account.'
  },
  {
    name: '15. Spoofed emailVerified Flag & Self-Approval Block',
    collection: 'pendingRegistrations',
    operation: 'create | update',
    expected: 'PERMISSION_DENIED',
    reason: 'pendingRegistrations binds emailVerified == (request.auth.token.email_verified == true) on create, requires request.auth.token.email_verified == true to set emailVerified: true on update, and requires incoming().emailVerified == existing().emailVerified on Admin approval (so Admin can approve unverified registrations without forging verification status).'
  },
  {
    name: '16. Unauthorized Manager Module Mutation Block',
    collection: 'properties | owners | tenants | rentalAgreements | rentPayments | maintenanceRequests | pendingRegistrations',
    operation: 'create | update | delete',
    expected: 'PERMISSION_DENIED',
    reason: 'Managers without the matching delegated ManagerPermissions key (e.g. manageProperties, manageOwners, approveTenantRegistrations) are denied by hasManagerPermission(...) / canApproveRole(...).'
  }
];

