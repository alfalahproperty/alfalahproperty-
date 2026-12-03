import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'manager' | 'owner' | 'tenant';
export type AccountStatus = 'active' | 'pending' | 'inactive' | 'rejected';

export type ManagerPermissionKey =
  | 'viewDashboard'
  | 'manageProperties'
  | 'manageOwners'
  | 'manageTenants'
  | 'manageUnits'
  | 'manageAgreements'
  | 'manageRent'
  | 'managePayments'
  | 'manageMaintenance'
  | 'viewReports'
  | 'approveOwnerRegistrations'
  | 'approveTenantRegistrations';

export type ManagerPermissions = Record<ManagerPermissionKey, boolean>;

export const DEFAULT_MANAGER_PERMISSIONS: ManagerPermissions = {
  viewDashboard: true,
  manageProperties: false,
  manageOwners: false,
  manageTenants: false,
  manageUnits: false,
  manageAgreements: false,
  manageRent: false,
  managePayments: false,
  manageMaintenance: false,
  viewReports: false,
  approveOwnerRegistrations: false,
  approveTenantRegistrations: false,
};

export const MANAGER_PERMISSION_DEFINITIONS: Array<{
  key: ManagerPermissionKey;
  label: string;
  description: string;
}> = [
  {
    key: 'viewDashboard',
    label: 'View Dashboard',
    description: 'Access operational overview dashboard metrics and summaries.',
  },
  {
    key: 'manageProperties',
    label: 'Manage Properties',
    description: 'Create, edit, and organize property catalog records.',
  },
  {
    key: 'manageOwners',
    label: 'Manage Owners',
    description: 'Add, edit, and manage property owner directory profiles.',
  },
  {
    key: 'manageTenants',
    label: 'Manage Tenants',
    description: 'Add, edit, and manage tenant directory records.',
  },
  {
    key: 'manageUnits',
    label: 'Manage Units',
    description: 'Update unit/property room details, sizes, and availability statuses.',
  },
  {
    key: 'manageAgreements',
    label: 'Manage Rental Agreements',
    description: 'Create, renew, terminate, and update rental agreements.',
  },
  {
    key: 'manageRent',
    label: 'Manage Rent',
    description: 'Manage monthly rent schedules and billing entries.',
  },
  {
    key: 'managePayments',
    label: 'Manage Payments',
    description: 'Record rent installments, payment methods, and receipts.',
  },
  {
    key: 'manageMaintenance',
    label: 'Manage Maintenance Requests',
    description: 'Review, assign, and update maintenance repair tickets.',
  },
  {
    key: 'viewReports',
    label: 'View Reports',
    description: 'Access portfolio, financial, occupancy, and ledger reports.',
  },
  {
    key: 'approveOwnerRegistrations',
    label: 'Approve Owner Registrations',
    description: 'Approve or reject email-verified Property Owner registrations.',
  },
  {
    key: 'approveTenantRegistrations',
    label: 'Approve Tenant Registrations',
    description: 'Approve or reject email-verified Tenant registrations.',
  },
];

export type RegistrationAccountStatus =
  | 'awaiting_email_verification'
  | 'pending_admin_approval'
  | 'active'
  | 'inactive'
  | 'rejected';

export type ApprovalDecisionStatus = 'pending_admin' | 'approved' | 'rejected';

export interface PendingRegistrationRecord {
  id: string;
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  requestedRole: 'owner' | 'tenant';
  invitationCode?: string;
  emailVerified: boolean;
  approvalStatus: ApprovalDecisionStatus;
  accountStatus: RegistrationAccountStatus;
  approvedBy?: string;
  approvedAt?: Timestamp | null;
  rejectedBy?: string;
  rejectedAt?: Timestamp | null;
  rejectionReason?: string;
  linkedRecordId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserProfile {
  id: string;
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  requestedRole?: 'owner' | 'tenant';
  status: AccountStatus;
  permissions?: Partial<ManagerPermissions>;
  avatarUrl?: string;
  linkedRecordId?: string;
  invitationCode?: string;
  approvedBy?: string;
  approvedAt?: Timestamp | null;
  rejectedBy?: string;
  rejectedAt?: Timestamp | null;
  rejectionReason?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OwnerRecord {
  id: string;
  ownerCode: string;
  userId?: string;
  fullName: string;
  email: string;
  phone: string;
  cnic?: string;
  address?: string;
  profileImage?: string;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TenantRecord {
  id: string;
  tenantCode: string;
  userId?: string;
  fullName: string;
  email: string;
  phone: string;
  cnic?: string;
  address?: string;
  assignedPropertyId?: string;
  assignedPropertyTitle?: string;
  ownerUid?: string;
  managerUid?: string;
  rentalStartDate?: string;
  rentalEndDate?: string;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type PropertyType =
  | 'House'
  | 'Apartment'
  | 'Flat'
  | 'Commercial Property'
  | 'Shop'
  | 'Office'
  | 'Other';

export type PropertyStatus = 'Available' | 'Occupied' | 'Under Maintenance' | 'Inactive';

export interface PropertyRecord {
  id: string;
  propertyCode: string;
  title: string;
  propertyType: PropertyType;
  address: string;
  city: string;
  area: string;
  bedrooms: number;
  bathrooms: number;
  size: string;
  description?: string;
  monthlyRent: number;
  securityDeposit: number;
  ownerId: string;
  ownerName: string;
  ownerUid?: string;
  managerId?: string;
  managerName?: string;
  currentTenantId?: string;
  currentTenantUid?: string;
  currentTenantName?: string;
  status: PropertyStatus;
  images: string[];
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type AgreementStatus = 'Active' | 'Expired' | 'Terminated' | 'Renewed';

export interface RentalAgreementRecord {
  id: string;
  agreementCode: string;
  propertyId: string;
  propertyTitle: string;
  ownerId: string;
  ownerName: string;
  ownerUid?: string;
  tenantId: string;
  tenantName: string;
  tenantUid?: string;
  managerId?: string;
  monthlyRent: number;
  securityDeposit: number;
  startDate: string;
  endDate: string;
  paymentDueDay: number;
  paymentTerms?: string;
  status: AgreementStatus;
  documentUrl?: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Online Payment' | 'Other';
export type PaymentStatus = 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue';

export interface RentPaymentRecord {
  id: string;
  paymentCode: string;
  agreementId: string;
  propertyId: string;
  propertyTitle: string;
  ownerId: string;
  ownerUid?: string;
  tenantId: string;
  tenantName: string;
  tenantUid?: string;
  managerId?: string;
  rentMonth: string;
  dueDate: string;
  rentAmount: number;
  amountPaid: number;
  remainingBalance: number;
  paymentDate?: string;
  paymentMethod: PaymentMethod;
  transactionRef?: string;
  status: PaymentStatus;
  notes?: string;
  auditHistory: string[];
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type MaintenanceCategory =
  | 'Plumbing'
  | 'Electrical'
  | 'Structural'
  | 'Cleaning'
  | 'General Repair'
  | 'Other';

export type MaintenancePriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type MaintenanceStatus =
  | 'Submitted'
  | 'Under Review'
  | 'In Progress'
  | 'Completed'
  | 'Rejected';

export interface MaintenanceRequestRecord {
  id: string;
  requestCode: string;
  tenantId: string;
  tenantName: string;
  tenantUid?: string;
  propertyId: string;
  propertyTitle: string;
  ownerId: string;
  ownerUid?: string;
  managerId?: string;
  title: string;
  description: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  requestDate: string;
  images: string[];
  status: MaintenanceStatus;
  resolutionNotes?: string;
  history: string[];
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type NotificationType = 'maintenance' | 'payment' | 'agreement' | 'approval' | 'system';

export interface NotificationRecord {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedPath?: string;
  isRead: boolean;
  createdAt: Timestamp;
}

export interface ActivityLogRecord {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  module: string;
  targetId?: string;
  details?: string;
  createdAt: Timestamp;
}

export interface SystemSettingsRecord {
  organizationName: string;
  defaultDueDay: number;
  gracePeriodDays: number;
  allowPublicRegistration: boolean;
  updatedBy: string;
  updatedAt: Timestamp;
}

export type AppRoute =
  | 'dashboard'
  | 'approvals'
  | 'staff-permissions'
  | 'users'
  | 'properties'
  | 'owners'
  | 'tenants'
  | 'agreements'
  | 'payments'
  | 'maintenance'
  | 'reports'
  | 'activity-logs'
  | 'notifications'
  | 'profile'
  | 'settings';

export function hasManagerPermission(
  profile: UserProfile | null | undefined,
  permission: ManagerPermissionKey
): boolean {
  if (!profile || profile.status !== 'active') return false;
  if (profile.role === 'admin') return true;
  if (profile.role !== 'manager') return false;
  return Boolean(profile.permissions?.[permission]);
}

export function hasAnyManagerPermission(
  profile: UserProfile | null | undefined,
  permissions: ManagerPermissionKey[]
): boolean {
  if (!profile || profile.status !== 'active') return false;
  if (profile.role === 'admin') return true;
  if (profile.role !== 'manager') return false;
  return permissions.some((p) => Boolean(profile.permissions?.[p]));
}
