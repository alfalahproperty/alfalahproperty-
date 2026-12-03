import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  collection,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  Query,
  DocumentData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  ActivityLogRecord,
  MaintenanceRequestRecord,
  NotificationRecord,
  OwnerRecord,
  PendingRegistrationRecord,
  PropertyRecord,
  RentalAgreementRecord,
  RentPaymentRecord,
  TenantRecord,
  UserProfile,
  hasAnyManagerPermission,
  hasManagerPermission,
} from '../types/pms';

interface PmsDataContextValue {
  users: UserProfile[];
  pendingRegistrations: PendingRegistrationRecord[];
  owners: OwnerRecord[];
  tenants: TenantRecord[];
  properties: PropertyRecord[];
  agreements: RentalAgreementRecord[];
  payments: RentPaymentRecord[];
  maintenanceRequests: MaintenanceRequestRecord[];
  notifications: NotificationRecord[];
  activityLogs: ActivityLogRecord[];
  loading: boolean;
}

const PmsDataContext = createContext<PmsDataContextValue>({
  users: [],
  pendingRegistrations: [],
  owners: [],
  tenants: [],
  properties: [],
  agreements: [],
  payments: [],
  maintenanceRequests: [],
  notifications: [],
  activityLogs: [],
  loading: true,
});

function sortByCreatedAtDesc<T extends { createdAt?: { toMillis?: () => number } }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const am = a.createdAt?.toMillis?.() ?? 0;
    const bm = b.createdAt?.toMillis?.() ?? 0;
    return bm - am;
  });
}

export function PmsDataProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [pendingRegistrations, setPendingRegistrations] = useState<
    PendingRegistrationRecord[]
  >([]);
  const [owners, setOwners] = useState<OwnerRecord[]>([]);
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [agreements, setAgreements] = useState<RentalAgreementRecord[]>([]);
  const [payments, setPayments] = useState<RentPaymentRecord[]>([]);
  const [maintenanceRequests, setMaintenanceRequests] = useState<MaintenanceRequestRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const isEmailRequirementMet =
      profile?.role === 'owner' || profile?.role === 'tenant'
        ? true
        : Boolean(firebaseUser?.emailVerified);

    if (!firebaseUser || !profile || profile.status !== 'active' || !isEmailRequirementMet) {
      setUsers([]);
      setPendingRegistrations([]);
      setOwners([]);
      setTenants([]);
      setProperties([]);
      setAgreements([]);
      setPayments([]);
      setMaintenanceRequests([]);
      setNotifications([]);
      setActivityLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubs: Array<() => void> = [];
    const uid = firebaseUser.uid;
    const role = profile.role;

    const attach = <T extends { id: string }>(
      q: Query<DocumentData>,
      path: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortFn?: (items: T[]) => T[]
    ) => {
      const unsub = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<T, 'id'>),
          })) as T[];
          setter(sortFn ? sortFn(rows) : rows);
          setLoading(false);
        },
        (err) => {
          setLoading(false);
          handleFirestoreError(err, OperationType.LIST, path);
        }
      );
      unsubs.push(unsub);
    };

    // Notifications (scoped to recipientUid)
    attach<NotificationRecord>(
      query(
        collection(db, 'notifications'),
        where('recipientUid', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      ),
      'notifications',
      setNotifications
    );

    if (role === 'admin') {
      attach<UserProfile>(collection(db, 'users'), 'users', setUsers, sortByCreatedAtDesc);
      attach<PendingRegistrationRecord>(
        collection(db, 'pendingRegistrations'),
        'pendingRegistrations',
        setPendingRegistrations,
        sortByCreatedAtDesc
      );
      attach<OwnerRecord>(collection(db, 'owners'), 'owners', setOwners, sortByCreatedAtDesc);
      attach<TenantRecord>(collection(db, 'tenants'), 'tenants', setTenants, sortByCreatedAtDesc);
      attach<PropertyRecord>(collection(db, 'properties'), 'properties', setProperties, sortByCreatedAtDesc);
      attach<RentalAgreementRecord>(
        collection(db, 'rentalAgreements'),
        'rentalAgreements',
        setAgreements,
        sortByCreatedAtDesc
      );
      attach<RentPaymentRecord>(
        collection(db, 'rentPayments'),
        'rentPayments',
        setPayments,
        sortByCreatedAtDesc
      );
      attach<MaintenanceRequestRecord>(
        collection(db, 'maintenanceRequests'),
        'maintenanceRequests',
        setMaintenanceRequests,
        sortByCreatedAtDesc
      );
      attach<ActivityLogRecord>(
        query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(200)),
        'activityLogs',
        setActivityLogs
      );
    } else if (role === 'manager') {
      // Scoped subscriptions matching Manager's delegated permissions
      const canOwners = hasAnyManagerPermission(profile, [
        'manageOwners',
        'manageProperties',
        'viewReports',
        'approveOwnerRegistrations',
      ]);
      const canTenants = hasAnyManagerPermission(profile, [
        'manageTenants',
        'manageAgreements',
        'viewReports',
        'approveTenantRegistrations',
      ]);
      const canProperties = hasAnyManagerPermission(profile, [
        'manageProperties',
        'manageUnits',
        'manageAgreements',
        'manageMaintenance',
        'viewReports',
        'viewDashboard',
      ]);
      const canAgreements = hasAnyManagerPermission(profile, [
        'manageAgreements',
        'manageRent',
        'managePayments',
        'viewReports',
        'viewDashboard',
      ]);
      const canPayments = hasAnyManagerPermission(profile, [
        'manageRent',
        'managePayments',
        'viewReports',
        'viewDashboard',
      ]);
      const canMaintenance = hasAnyManagerPermission(profile, [
        'manageMaintenance',
        'viewReports',
        'viewDashboard',
      ]);

      const canApproveOwner = hasManagerPermission(profile, 'approveOwnerRegistrations');
      const canApproveTenant = hasManagerPermission(profile, 'approveTenantRegistrations');

      if (canApproveOwner && canApproveTenant) {
        attach<PendingRegistrationRecord>(
          collection(db, 'pendingRegistrations'),
          'pendingRegistrations',
          setPendingRegistrations,
          sortByCreatedAtDesc
        );
      } else if (canApproveOwner) {
        attach<PendingRegistrationRecord>(
          query(collection(db, 'pendingRegistrations'), where('requestedRole', '==', 'owner')),
          'pendingRegistrations',
          setPendingRegistrations,
          sortByCreatedAtDesc
        );
      } else if (canApproveTenant) {
        attach<PendingRegistrationRecord>(
          query(collection(db, 'pendingRegistrations'), where('requestedRole', '==', 'tenant')),
          'pendingRegistrations',
          setPendingRegistrations,
          sortByCreatedAtDesc
        );
      } else {
        setPendingRegistrations([]);
      }

      // Scoped users query strictly by permitted roles
      const roleBuckets: Record<'manager' | 'owner' | 'tenant', UserProfile[]> = {
        manager: [],
        owner: [],
        tenant: [],
      };
      const syncUsersFromBuckets = () => {
        setUsers(
          sortByCreatedAtDesc([
            ...roleBuckets.manager,
            ...roleBuckets.owner,
            ...roleBuckets.tenant,
          ])
        );
      };
      const attachUserBucket = (targetRole: 'manager' | 'owner' | 'tenant') => {
        const unsub = onSnapshot(
          query(collection(db, 'users'), where('role', '==', targetRole)),
          (snap) => {
            roleBuckets[targetRole] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<UserProfile, 'id'>),
            }));
            syncUsersFromBuckets();
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, `users?role=${targetRole}`);
          }
        );
        unsubs.push(unsub);
      };

      attachUserBucket('manager');
      if (hasAnyManagerPermission(profile, ['manageOwners', 'approveOwnerRegistrations'])) {
        attachUserBucket('owner');
      }
      if (hasAnyManagerPermission(profile, ['manageTenants', 'approveTenantRegistrations'])) {
        attachUserBucket('tenant');
      }

      if (canOwners) {
        attach<OwnerRecord>(collection(db, 'owners'), 'owners', setOwners, sortByCreatedAtDesc);
      } else {
        setOwners([]);
      }
      if (canTenants) {
        attach<TenantRecord>(collection(db, 'tenants'), 'tenants', setTenants, sortByCreatedAtDesc);
      } else {
        setTenants([]);
      }
      if (canProperties) {
        attach<PropertyRecord>(collection(db, 'properties'), 'properties', setProperties, sortByCreatedAtDesc);
      } else {
        setProperties([]);
      }
      if (canAgreements) {
        attach<RentalAgreementRecord>(
          collection(db, 'rentalAgreements'),
          'rentalAgreements',
          setAgreements,
          sortByCreatedAtDesc
        );
      } else {
        setAgreements([]);
      }
      if (canPayments) {
        attach<RentPaymentRecord>(
          collection(db, 'rentPayments'),
          'rentPayments',
          setPayments,
          sortByCreatedAtDesc
        );
      } else {
        setPayments([]);
      }
      if (canMaintenance) {
        attach<MaintenanceRequestRecord>(
          collection(db, 'maintenanceRequests'),
          'maintenanceRequests',
          setMaintenanceRequests,
          sortByCreatedAtDesc
        );
      } else {
        setMaintenanceRequests([]);
      }
      setActivityLogs([]);
      setLoading(false);
    } else if (role === 'owner') {
      setPendingRegistrations([]);
      attach<OwnerRecord>(
        query(collection(db, 'owners'), where('userId', '==', uid)),
        'owners',
        setOwners
      );
      attach<PropertyRecord>(
        query(collection(db, 'properties'), where('ownerUid', '==', uid)),
        'properties',
        setProperties,
        sortByCreatedAtDesc
      );
      attach<TenantRecord>(
        query(collection(db, 'tenants'), where('ownerUid', '==', uid)),
        'tenants',
        setTenants,
        sortByCreatedAtDesc
      );
      attach<RentalAgreementRecord>(
        query(collection(db, 'rentalAgreements'), where('ownerUid', '==', uid)),
        'rentalAgreements',
        setAgreements,
        sortByCreatedAtDesc
      );
      attach<RentPaymentRecord>(
        query(collection(db, 'rentPayments'), where('ownerUid', '==', uid)),
        'rentPayments',
        setPayments,
        sortByCreatedAtDesc
      );
      attach<MaintenanceRequestRecord>(
        query(collection(db, 'maintenanceRequests'), where('ownerUid', '==', uid)),
        'maintenanceRequests',
        setMaintenanceRequests,
        sortByCreatedAtDesc
      );
    } else if (role === 'tenant') {
      setPendingRegistrations([]);
      attach<TenantRecord>(
        query(collection(db, 'tenants'), where('userId', '==', uid)),
        'tenants',
        setTenants
      );
      attach<PropertyRecord>(
        query(collection(db, 'properties'), where('currentTenantUid', '==', uid)),
        'properties',
        setProperties
      );
      attach<RentalAgreementRecord>(
        query(collection(db, 'rentalAgreements'), where('tenantUid', '==', uid)),
        'rentalAgreements',
        setAgreements,
        sortByCreatedAtDesc
      );
      attach<RentPaymentRecord>(
        query(collection(db, 'rentPayments'), where('tenantUid', '==', uid)),
        'rentPayments',
        setPayments,
        sortByCreatedAtDesc
      );
      attach<MaintenanceRequestRecord>(
        query(collection(db, 'maintenanceRequests'), where('tenantUid', '==', uid)),
        'maintenanceRequests',
        setMaintenanceRequests,
        sortByCreatedAtDesc
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, profile]);

  return (
    <PmsDataContext.Provider
      value={{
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
      }}
    >
      {children}
    </PmsDataContext.Provider>
  );
}

export function usePmsData() {
  return useContext(PmsDataContext);
}
