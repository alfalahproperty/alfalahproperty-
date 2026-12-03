import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ActivityLogRecord,
  AgreementStatus,
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceRequestRecord,
  MaintenanceStatus,
  ManagerPermissions,
  NotificationType,
  OwnerRecord,
  PaymentMethod,
  PendingRegistrationRecord,
  PropertyRecord,
  PropertyStatus,
  PropertyType,
  RentalAgreementRecord,
  RentPaymentRecord,
  SystemSettingsRecord,
  TenantRecord,
  UserProfile,
  UserRole,
  AccountStatus,
} from '../types/pms';
import {
  buildDueDate,
  computePaymentStatus,
  formatPKR,
  generateCode,
  getTodayISO,
} from '../utils/format';

export interface ActorContext {
  uid: string;
  fullName: string;
  role: UserRole;
}

export async function logActivity(
  actor: ActorContext,
  action: string,
  module: string,
  targetId = '',
  details = ''
): Promise<void> {
  try {
    await addDoc(collection(db, 'activityLogs'), {
      actorUid: actor.uid,
      actorName: actor.fullName.slice(0, 120),
      actorRole: actor.role,
      action: action.slice(0, 120),
      module: module.slice(0, 60),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Activity log write skipped:', error);
  }
}

export async function createNotification(
  recipientUid: string,
  title: string,
  message: string,
  type: NotificationType,
  relatedPath = ''
): Promise<void> {
  if (!recipientUid) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientUid,
      title: title.slice(0, 160),
      message: message.slice(0, 600),
      type,
      relatedPath: relatedPath.slice(0, 200),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Notification write skipped:', error);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds) {
      batch.update(doc(db, 'notifications', id), { isRead: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function uploadFileToStorage(file: File, folder: string): Promise<string> {
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(storage, `${folder}/${safeName}`);
  const snapshot = await uploadBytes(storageRef, file);
  return getDownloadURL(snapshot.ref);
}

// ---------------------------------------------------------------------------
// User Management (Admin)
// ---------------------------------------------------------------------------
export async function updateUserByAdmin(
  actor: ActorContext,
  targetUid: string,
  updates: {
    fullName?: string;
    phone?: string;
    role?: UserRole;
    status?: AccountStatus;
    linkedRecordId?: string;
  }
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      ...updates,
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'users', targetUid), payload);
    if (updates.status === 'active') {
      await createNotification(
        targetUid,
        'Account Approved',
        `Your Al Falah Property Management account has been approved with the ${updates.role ?? 'assigned'} role.`,
        'approval',
        'dashboard'
      );
    }
    await logActivity(
      actor,
      `Updated user ${targetUid}`,
      'Users',
      targetUid,
      `Role: ${updates.role ?? 'unchanged'}, Status: ${updates.status ?? 'unchanged'}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: { fullName: string; phone: string; avatarUrl?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      fullName: updates.fullName.trim().slice(0, 120),
      phone: updates.phone.trim().slice(0, 30),
      updatedAt: serverTimestamp(),
    };
    if (updates.avatarUrl !== undefined) {
      payload.avatarUrl = updates.avatarUrl.trim().slice(0, 500);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserDoc(actor: ActorContext, targetUid: string): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'users', targetUid));
    await logActivity(actor, 'Deleted user record', 'Users', targetUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Independent Registration Approval, Deactivation & Directory Linking
// ---------------------------------------------------------------------------
export async function approvePendingRegistration(
  actor: ActorContext,
  reg: PendingRegistrationRecord
): Promise<string> {
  const regPath = `pendingRegistrations/${reg.uid}`;
  try {
    const isOwner = reg.requestedRole === 'owner';
    const colName = isOwner ? 'owners' : 'tenants';

    // Duplicate-safe lookup by userId first, then by email
    const byUidSnap = await getDocs(
      query(collection(db, colName), where('userId', '==', reg.uid))
    );
    const byEmailSnap = byUidSnap.empty
      ? await getDocs(query(collection(db, colName), where('email', '==', reg.email)))
      : null;

    const existingDoc = !byUidSnap.empty
      ? byUidSnap.docs[0]
      : byEmailSnap && !byEmailSnap.empty
      ? byEmailSnap.docs[0]
      : null;

    const recordRef = existingDoc ? existingDoc.ref : doc(collection(db, colName));
    const recordId = recordRef.id;

    const batch = writeBatch(db);

    if (existingDoc) {
      batch.update(recordRef, {
        userId: reg.uid,
        fullName: reg.fullName.trim().slice(0, 120),
        phone: reg.phone.trim().slice(0, 30),
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } else if (isOwner) {
      batch.set(recordRef, {
        ownerCode: generateCode('OWN'),
        userId: reg.uid,
        fullName: reg.fullName.trim().slice(0, 120),
        email: reg.email.trim().slice(0, 160),
        phone: reg.phone.trim().slice(0, 30),
        cnic: '',
        address: '',
        profileImage: '',
        status: 'active',
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(recordRef, {
        tenantCode: generateCode('TEN'),
        userId: reg.uid,
        fullName: reg.fullName.trim().slice(0, 120),
        email: reg.email.trim().slice(0, 160),
        phone: reg.phone.trim().slice(0, 30),
        cnic: '',
        address: '',
        assignedPropertyId: '',
        assignedPropertyTitle: '',
        ownerUid: '',
        managerUid: '',
        rentalStartDate: '',
        rentalEndDate: '',
        status: 'active',
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'pendingRegistrations', reg.uid), {
      approvalStatus: 'approved',
      accountStatus: 'active',
      approvedBy: actor.uid,
      approvedAt: serverTimestamp(),
      linkedRecordId: recordId,
      updatedAt: serverTimestamp(),
    });

    const userRef = doc(db, 'users', reg.uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      batch.update(userRef, {
        status: 'active',
        linkedRecordId: recordId,
        approvedBy: actor.uid,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRef, {
        uid: reg.uid,
        fullName: reg.fullName.trim().slice(0, 120),
        email: reg.email.trim().slice(0, 160),
        phone: reg.phone.trim().slice(0, 30),
        role: reg.requestedRole,
        requestedRole: reg.requestedRole,
        status: 'active',
        avatarUrl: '',
        linkedRecordId: recordId,
        invitationCode: (reg.invitationCode ?? '').slice(0, 64),
        approvedBy: actor.uid,
        approvedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    await createNotification(
      reg.uid,
      'Account Approved',
      `Your Al Falah ${isOwner ? 'Property Owner' : 'Tenant'} account has been approved. You can now access your dashboard.`,
      'approval',
      'dashboard'
    );

    await logActivity(
      actor,
      `Approved ${reg.requestedRole} registration`,
      'Account Verification',
      reg.uid,
      `Action: APPROVE | Admin: ${actor.uid} | ${reg.fullName} (${reg.email}) | Status: ${reg.accountStatus} -> active | EmailVerified: ${reg.emailVerified ? 'yes' : 'no'} | Linked: ${colName}/${recordId}`
    );

    return recordId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, regPath);
  }
}

export async function rejectPendingRegistration(
  actor: ActorContext,
  reg: PendingRegistrationRecord,
  rejectionReason = ''
): Promise<void> {
  const regPath = `pendingRegistrations/${reg.uid}`;
  try {
    const cleanReason = rejectionReason.trim().slice(0, 500);
    const batch = writeBatch(db);

    batch.update(doc(db, 'pendingRegistrations', reg.uid), {
      approvalStatus: 'rejected',
      accountStatus: 'rejected',
      rejectedBy: actor.uid,
      rejectedAt: serverTimestamp(),
      rejectionReason: cleanReason,
      updatedAt: serverTimestamp(),
    });

    const userRef = doc(db, 'users', reg.uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      batch.update(userRef, {
        status: 'rejected',
        rejectedBy: actor.uid,
        rejectedAt: serverTimestamp(),
        rejectionReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    await createNotification(
      reg.uid,
      'Registration Rejected',
      cleanReason
        ? `Your registration request was rejected: ${cleanReason}`
        : 'Your registration request was not approved by the administrator.',
      'approval',
      'dashboard'
    );

    await logActivity(
      actor,
      `Rejected ${reg.requestedRole} registration`,
      'Account Verification',
      reg.uid,
      `Action: REJECT | Admin: ${actor.uid} | ${reg.fullName} (${reg.email}) | Status: ${reg.accountStatus} -> rejected${cleanReason ? ` | Reason: ${cleanReason}` : ''}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, regPath);
  }
}

export async function setAccountActiveState(
  actor: ActorContext,
  target: {
    uid: string;
    fullName: string;
    email: string;
    role: UserRole;
    linkedRecordId?: string;
    previousStatus?: string;
  },
  nextStatus: 'active' | 'inactive'
): Promise<void> {
  if (target.email.toLowerCase() === 'ahamvhaag@gmail.com') {
    throw new Error('The Primary Administrator account cannot be deactivated.');
  }
  const userPath = `users/${target.uid}`;
  try {
    const batch = writeBatch(db);
    const userRef = doc(db, 'users', target.uid);
    const regRef = doc(db, 'pendingRegistrations', target.uid);
    const [userSnap, regSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(regRef).catch(() => null),
    ]);

    if (userSnap.exists()) {
      batch.update(userRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }

    if (regSnap?.exists()) {
      const regData = regSnap.data() as PendingRegistrationRecord;
      if (regData.approvalStatus === 'approved') {
        batch.update(regRef, {
          accountStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const dirId = target.linkedRecordId || regSnap?.data()?.linkedRecordId;
    if (dirId && (target.role === 'owner' || target.role === 'tenant')) {
      const colName = target.role === 'owner' ? 'owners' : 'tenants';
      const dirRef = doc(db, colName, dirId);
      const dirSnap = await getDoc(dirRef).catch(() => null);
      if (dirSnap?.exists()) {
        batch.update(dirRef, {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();

    await createNotification(
      target.uid,
      nextStatus === 'active' ? 'Account Reactivated' : 'Account Deactivated',
      nextStatus === 'active'
        ? `Your Al Falah Property Management account has been reactivated by Administrator ${actor.fullName}.`
        : `Your Al Falah Property Management account has been deactivated by Administrator ${actor.fullName}.`,
      'approval',
      'dashboard'
    );

    await logActivity(
      actor,
      nextStatus === 'active' ? 'Reactivated user account' : 'Deactivated user account',
      'Account Verification',
      target.uid,
      `Action: ${nextStatus === 'active' ? 'REACTIVATE' : 'DEACTIVATE'} | Admin: ${actor.uid} | ${target.fullName} (${target.email}) | Status: ${target.previousStatus ?? 'unknown'} -> ${nextStatus}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function sendVerificationReminder(
  actor: ActorContext,
  reg: PendingRegistrationRecord
): Promise<void> {
  try {
    await createNotification(
      reg.uid,
      'Email Verification Requested',
      `Administrator ${actor.fullName} sent a verification reminder for ${reg.email}. Please open My Profile (or your account gate screen) and click "Resend Verification Email" to verify your inbox.`,
      'approval',
      'profile'
    );
    await logActivity(
      actor,
      'Sent email verification reminder',
      'Account Verification',
      reg.uid,
      `Action: VERIFICATION_REMINDER | Admin: ${actor.uid} | ${reg.fullName} (${reg.email})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

// ---------------------------------------------------------------------------
// Staff & Delegated Manager Permissions (Primary Administrator Only)
// ---------------------------------------------------------------------------
export async function updateManagerPermissions(
  actor: ActorContext,
  targetUser: UserProfile,
  permissions: ManagerPermissions,
  nextStatus?: 'active' | 'inactive'
): Promise<void> {
  if (targetUser.email.toLowerCase() === 'ahamvhaag@gmail.com') {
    throw new Error('The Primary Administrator account cannot be modified here.');
  }
  const path = `users/${targetUser.uid}`;
  try {
    const updates: Record<string, unknown> = {
      role: 'manager',
      permissions,
      updatedAt: serverTimestamp(),
    };
    if (nextStatus) {
      updates.status = nextStatus;
    }
    await updateDoc(doc(db, 'users', targetUser.uid), updates);

    const enabledCount = Object.values(permissions).filter(Boolean).length;
    await createNotification(
      targetUser.uid,
      'Staff Permissions Updated',
      `Administrator ${actor.fullName} updated your Property Manager permissions (${enabledCount} active permission(s)).`,
      'system',
      'dashboard'
    );
    await logActivity(
      actor,
      'Updated manager permissions',
      'Staff & Permissions',
      targetUser.uid,
      `${targetUser.fullName} (${enabledCount} permissions${nextStatus ? `, status: ${nextStatus}` : ''})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchManagerActivityLogs(
  managerUid: string
): Promise<ActivityLogRecord[]> {
  const path = 'activityLogs';
  try {
    const snap = await getDocs(
      query(collection(db, 'activityLogs'), where('actorUid', '==', managerUid))
    );
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ActivityLogRecord, 'id'>),
    }));
    return items.sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Owner Management
// ---------------------------------------------------------------------------
export async function saveOwner(
  actor: ActorContext,
  data: {
    id?: string;
    ownerCode?: string;
    userId?: string;
    fullName: string;
    email: string;
    phone: string;
    cnic?: string;
    address?: string;
    profileImage?: string;
    status: 'active' | 'inactive';
  }
): Promise<string> {
  const colPath = 'owners';
  try {
    if (data.id) {
      const refDoc = doc(db, colPath, data.id);
      await updateDoc(refDoc, {
        userId: (data.userId ?? '').trim().slice(0, 128),
        fullName: data.fullName.trim().slice(0, 120),
        email: data.email.trim().slice(0, 160),
        phone: data.phone.trim().slice(0, 30),
        cnic: (data.cnic ?? '').trim().slice(0, 30),
        address: (data.address ?? '').trim().slice(0, 300),
        profileImage: (data.profileImage ?? '').trim().slice(0, 500),
        status: data.status,
        updatedAt: serverTimestamp(),
      });
      await logActivity(actor, 'Updated property owner', 'Owners', data.id, data.fullName);
      return data.id;
    } else {
      const ownerCode = data.ownerCode || generateCode('OWN');
      const created = await addDoc(collection(db, colPath), {
        ownerCode,
        userId: (data.userId ?? '').trim().slice(0, 128),
        fullName: data.fullName.trim().slice(0, 120),
        email: data.email.trim().slice(0, 160),
        phone: data.phone.trim().slice(0, 30),
        cnic: (data.cnic ?? '').trim().slice(0, 30),
        address: (data.address ?? '').trim().slice(0, 300),
        profileImage: (data.profileImage ?? '').trim().slice(0, 500),
        status: data.status,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(actor, 'Added property owner', 'Owners', created.id, `${ownerCode} - ${data.fullName}`);
      return created.id;
    }
  } catch (error) {
    handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, colPath);
  }
}

export async function toggleOwnerStatus(
  actor: ActorContext,
  owner: OwnerRecord
): Promise<void> {
  const nextStatus = owner.status === 'active' ? 'inactive' : 'active';
  const path = `owners/${owner.id}`;
  try {
    await updateDoc(doc(db, 'owners', owner.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await logActivity(actor, `Marked owner ${nextStatus}`, 'Owners', owner.id, owner.fullName);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Tenant Management
// ---------------------------------------------------------------------------
export async function saveTenant(
  actor: ActorContext,
  data: {
    id?: string;
    tenantCode?: string;
    userId?: string;
    fullName: string;
    email: string;
    phone: string;
    cnic?: string;
    address?: string;
    status: 'active' | 'inactive';
  }
): Promise<string> {
  const colPath = 'tenants';
  try {
    if (data.id) {
      await updateDoc(doc(db, colPath, data.id), {
        userId: (data.userId ?? '').trim().slice(0, 128),
        fullName: data.fullName.trim().slice(0, 120),
        email: data.email.trim().slice(0, 160),
        phone: data.phone.trim().slice(0, 30),
        cnic: (data.cnic ?? '').trim().slice(0, 30),
        address: (data.address ?? '').trim().slice(0, 300),
        status: data.status,
        updatedAt: serverTimestamp(),
      });
      await logActivity(actor, 'Updated tenant', 'Tenants', data.id, data.fullName);
      return data.id;
    } else {
      const tenantCode = data.tenantCode || generateCode('TEN');
      const created = await addDoc(collection(db, colPath), {
        tenantCode,
        userId: (data.userId ?? '').trim().slice(0, 128),
        fullName: data.fullName.trim().slice(0, 120),
        email: data.email.trim().slice(0, 160),
        phone: data.phone.trim().slice(0, 30),
        cnic: (data.cnic ?? '').trim().slice(0, 30),
        address: (data.address ?? '').trim().slice(0, 300),
        assignedPropertyId: '',
        assignedPropertyTitle: '',
        ownerUid: '',
        managerUid: '',
        rentalStartDate: '',
        rentalEndDate: '',
        status: data.status,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(actor, 'Added tenant', 'Tenants', created.id, `${tenantCode} - ${data.fullName}`);
      return created.id;
    }
  } catch (error) {
    handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, colPath);
  }
}

export async function toggleTenantStatus(
  actor: ActorContext,
  tenant: TenantRecord
): Promise<void> {
  const nextStatus = tenant.status === 'active' ? 'inactive' : 'active';
  const path = `tenants/${tenant.id}`;
  try {
    await updateDoc(doc(db, 'tenants', tenant.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await logActivity(actor, `Marked tenant ${nextStatus}`, 'Tenants', tenant.id, tenant.fullName);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Property Management
// ---------------------------------------------------------------------------
export async function saveProperty(
  actor: ActorContext,
  data: {
    id?: string;
    propertyCode?: string;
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
    status: PropertyStatus;
    images: string[];
  }
): Promise<string> {
  const colPath = 'properties';
  try {
    if (data.id) {
      await updateDoc(doc(db, colPath, data.id), {
        title: data.title.trim().slice(0, 160),
        propertyType: data.propertyType,
        address: data.address.trim().slice(0, 300),
        city: data.city.trim().slice(0, 80),
        area: data.area.trim().slice(0, 120),
        bedrooms: Math.max(0, Number(data.bedrooms)),
        bathrooms: Math.max(0, Number(data.bathrooms)),
        size: data.size.trim().slice(0, 60),
        description: (data.description ?? '').trim().slice(0, 2000),
        monthlyRent: Math.max(0, Number(data.monthlyRent)),
        securityDeposit: Math.max(0, Number(data.securityDeposit)),
        ownerId: data.ownerId,
        ownerName: data.ownerName.trim().slice(0, 120),
        ownerUid: (data.ownerUid ?? '').trim().slice(0, 128),
        managerId: (data.managerId ?? '').trim().slice(0, 128),
        managerName: (data.managerName ?? '').trim().slice(0, 120),
        status: data.status,
        images: data.images.slice(0, 8),
        updatedAt: serverTimestamp(),
      });
      await logActivity(actor, 'Updated property', 'Properties', data.id, data.title);
      return data.id;
    } else {
      const propertyCode = data.propertyCode || generateCode('PROP');
      const created = await addDoc(collection(db, colPath), {
        propertyCode,
        title: data.title.trim().slice(0, 160),
        propertyType: data.propertyType,
        address: data.address.trim().slice(0, 300),
        city: data.city.trim().slice(0, 80),
        area: data.area.trim().slice(0, 120),
        bedrooms: Math.max(0, Number(data.bedrooms)),
        bathrooms: Math.max(0, Number(data.bathrooms)),
        size: data.size.trim().slice(0, 60),
        description: (data.description ?? '').trim().slice(0, 2000),
        monthlyRent: Math.max(0, Number(data.monthlyRent)),
        securityDeposit: Math.max(0, Number(data.securityDeposit)),
        ownerId: data.ownerId,
        ownerName: data.ownerName.trim().slice(0, 120),
        ownerUid: (data.ownerUid ?? '').trim().slice(0, 128),
        managerId: (data.managerId ?? '').trim().slice(0, 128),
        managerName: (data.managerName ?? '').trim().slice(0, 120),
        currentTenantId: '',
        currentTenantUid: '',
        currentTenantName: '',
        status: data.status,
        images: data.images.slice(0, 8),
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(actor, 'Added property', 'Properties', created.id, `${propertyCode} - ${data.title}`);
      if (data.ownerUid) {
        await createNotification(
          data.ownerUid,
          'Property Registered',
          `${data.title} (${propertyCode}) has been added under your portfolio.`,
          'system',
          'properties'
        );
      }
      return created.id;
    }
  } catch (error) {
    handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, colPath);
  }
}

export async function deleteOrArchiveProperty(
  actor: ActorContext,
  property: PropertyRecord
): Promise<'deleted' | 'archived'> {
  const path = `properties/${property.id}`;
  try {
    const [agrSnap, paySnap] = await Promise.all([
      getDocs(query(collection(db, 'rentalAgreements'), where('propertyId', '==', property.id))),
      getDocs(query(collection(db, 'rentPayments'), where('propertyId', '==', property.id))),
    ]);

    if (!agrSnap.empty || !paySnap.empty) {
      await updateDoc(doc(db, 'properties', property.id), {
        status: 'Inactive',
        updatedAt: serverTimestamp(),
      });
      await logActivity(
        actor,
        'Archived property (historical records preserved)',
        'Properties',
        property.id,
        property.title
      );
      return 'archived';
    }

    await deleteDoc(doc(db, 'properties', property.id));
    await logActivity(actor, 'Deleted property', 'Properties', property.id, property.title);
    return 'deleted';
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Rental Agreements
// ---------------------------------------------------------------------------
export async function createRentalAgreement(
  actor: ActorContext,
  input: {
    property: PropertyRecord;
    tenant: TenantRecord;
    monthlyRent: number;
    securityDeposit: number;
    startDate: string;
    endDate: string;
    paymentDueDay: number;
    paymentTerms: string;
    documentUrl?: string;
  }
): Promise<string> {
  const colPath = 'rentalAgreements';
  try {
    const existingActive = await getDocs(
      query(
        collection(db, colPath),
        where('propertyId', '==', input.property.id),
        where('status', '==', 'Active')
      )
    );
    if (!existingActive.empty) {
      throw new Error(`Property "${input.property.title}" already has an active rental agreement.`);
    }

    const agreementRef = doc(collection(db, colPath));
    const agreementCode = generateCode('AGR');

    await runTransaction(db, async (tx) => {
      const propSnap = await tx.get(doc(db, 'properties', input.property.id));
      if (!propSnap.exists()) {
        throw new Error('Selected property does not exist.');
      }

      tx.set(agreementRef, {
        agreementCode,
        propertyId: input.property.id,
        propertyTitle: input.property.title,
        ownerId: input.property.ownerId,
        ownerName: input.property.ownerName,
        ownerUid: input.property.ownerUid ?? '',
        tenantId: input.tenant.id,
        tenantName: input.tenant.fullName,
        tenantUid: input.tenant.userId ?? '',
        managerId: input.property.managerId ?? '',
        monthlyRent: Number(input.monthlyRent),
        securityDeposit: Number(input.securityDeposit),
        startDate: input.startDate,
        endDate: input.endDate,
        paymentDueDay: Number(input.paymentDueDay),
        paymentTerms: input.paymentTerms.trim().slice(0, 1000),
        status: 'Active',
        documentUrl: (input.documentUrl ?? '').trim().slice(0, 500),
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'properties', input.property.id), {
        status: 'Occupied',
        currentTenantId: input.tenant.id,
        currentTenantUid: input.tenant.userId ?? '',
        currentTenantName: input.tenant.fullName,
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'tenants', input.tenant.id), {
        assignedPropertyId: input.property.id,
        assignedPropertyTitle: input.property.title,
        ownerUid: input.property.ownerUid ?? '',
        managerUid: input.property.managerId ?? '',
        rentalStartDate: input.startDate,
        rentalEndDate: input.endDate,
        updatedAt: serverTimestamp(),
      });
    });

    await logActivity(
      actor,
      'Created rental agreement',
      'Agreements',
      agreementRef.id,
      `${agreementCode}: ${input.property.title} → ${input.tenant.fullName}`
    );

    if (input.property.ownerUid) {
      await createNotification(
        input.property.ownerUid,
        'New Rental Agreement Active',
        `Agreement ${agreementCode} created for ${input.property.title} with tenant ${input.tenant.fullName}.`,
        'agreement',
        'agreements'
      );
    }
    if (input.tenant.userId) {
      await createNotification(
        input.tenant.userId,
        'Rental Agreement Activated',
        `Your rental agreement (${agreementCode}) for ${input.property.title} is now active.`,
        'agreement',
        'agreements'
      );
    }

    return agreementRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function updateRentalAgreement(
  actor: ActorContext,
  agreement: RentalAgreementRecord,
  updates: {
    monthlyRent: number;
    securityDeposit: number;
    startDate: string;
    endDate: string;
    paymentDueDay: number;
    paymentTerms: string;
    status: AgreementStatus;
    documentUrl?: string;
  }
): Promise<void> {
  const path = `rentalAgreements/${agreement.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'rentalAgreements', agreement.id), {
      monthlyRent: Number(updates.monthlyRent),
      securityDeposit: Number(updates.securityDeposit),
      startDate: updates.startDate,
      endDate: updates.endDate,
      paymentDueDay: Number(updates.paymentDueDay),
      paymentTerms: updates.paymentTerms.trim().slice(0, 1000),
      status: updates.status,
      documentUrl: (updates.documentUrl ?? agreement.documentUrl ?? '').trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });

    if (updates.status === 'Terminated' || updates.status === 'Expired') {
      batch.update(doc(db, 'properties', agreement.propertyId), {
        status: 'Available',
        currentTenantId: '',
        currentTenantUid: '',
        currentTenantName: '',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'tenants', agreement.tenantId), {
        assignedPropertyId: '',
        assignedPropertyTitle: '',
        rentalStartDate: '',
        rentalEndDate: '',
        updatedAt: serverTimestamp(),
      });
    } else if (updates.status === 'Active') {
      if (agreement.status !== 'Active') {
        const activeSnap = await getDocs(
          query(
            collection(db, 'rentalAgreements'),
            where('propertyId', '==', agreement.propertyId),
            where('status', '==', 'Active')
          )
        );
        const otherActive = activeSnap.docs.find((d) => d.id !== agreement.id);
        if (otherActive) {
          throw new Error(`Property "${agreement.propertyTitle}" already has another active agreement.`);
        }
      }
      batch.update(doc(db, 'tenants', agreement.tenantId), {
        rentalStartDate: updates.startDate,
        rentalEndDate: updates.endDate,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await logActivity(
      actor,
      `Updated agreement (${updates.status})`,
      'Agreements',
      agreement.id,
      agreement.agreementCode
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renewRentalAgreement(
  actor: ActorContext,
  oldAgreement: RentalAgreementRecord,
  renewal: {
    startDate: string;
    endDate: string;
    monthlyRent: number;
    securityDeposit: number;
    paymentDueDay: number;
    paymentTerms: string;
  }
): Promise<string> {
  const colPath = 'rentalAgreements';
  try {
    if (oldAgreement.status !== 'Active') {
      throw new Error(
        `Only Active agreements can be renewed (current status: ${oldAgreement.status}).`
      );
    }

    const activeSnap = await getDocs(
      query(
        collection(db, colPath),
        where('propertyId', '==', oldAgreement.propertyId),
        where('status', '==', 'Active')
      )
    );
    const otherActive = activeSnap.docs.find((d) => d.id !== oldAgreement.id);
    if (otherActive) {
      throw new Error(
        `Property "${oldAgreement.propertyTitle}" already has another active rental agreement.`
      );
    }

    const newAgreementRef = doc(collection(db, colPath));
    const newCode = generateCode('AGR');

    const batch = writeBatch(db);
    batch.update(doc(db, colPath, oldAgreement.id), {
      status: 'Renewed',
      updatedAt: serverTimestamp(),
    });
    batch.set(newAgreementRef, {
      agreementCode: newCode,
      propertyId: oldAgreement.propertyId,
      propertyTitle: oldAgreement.propertyTitle,
      ownerId: oldAgreement.ownerId,
      ownerName: oldAgreement.ownerName,
      ownerUid: oldAgreement.ownerUid ?? '',
      tenantId: oldAgreement.tenantId,
      tenantName: oldAgreement.tenantName,
      tenantUid: oldAgreement.tenantUid ?? '',
      managerId: oldAgreement.managerId ?? '',
      monthlyRent: Number(renewal.monthlyRent),
      securityDeposit: Number(renewal.securityDeposit),
      startDate: renewal.startDate,
      endDate: renewal.endDate,
      paymentDueDay: Number(renewal.paymentDueDay),
      paymentTerms: renewal.paymentTerms.trim().slice(0, 1000),
      status: 'Active',
      documentUrl: oldAgreement.documentUrl ?? '',
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'tenants', oldAgreement.tenantId), {
      rentalStartDate: renewal.startDate,
      rentalEndDate: renewal.endDate,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await logActivity(
      actor,
      'Renewed rental agreement',
      'Agreements',
      newAgreementRef.id,
      `${oldAgreement.agreementCode} → ${newCode}`
    );
    return newAgreementRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

// ---------------------------------------------------------------------------
// Rent & Payment Management (Atomic & Partial-Payment Safe)
// ---------------------------------------------------------------------------
export async function recordRentPayment(
  actor: ActorContext,
  input: {
    agreement: RentalAgreementRecord;
    rentMonth: string;
    paymentAmount: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
    notes?: string;
    mode: 'add_installment' | 'set_total';
  }
): Promise<string> {
  const paymentId = `${input.agreement.id}_${input.rentMonth}`;
  const paymentPath = `rentPayments/${paymentId}`;

  try {
    const dueDate = buildDueDate(input.rentMonth, input.agreement.paymentDueDay);
    const rentAmount = Number(input.agreement.monthlyRent);

    const resultStatus = await runTransaction(db, async (tx) => {
      const paymentRef = doc(db, 'rentPayments', paymentId);
      const existingSnap = await tx.get(paymentRef);

      if (!existingSnap.exists()) {
        const cleanPaid = Math.round(Number(input.paymentAmount));
        if (cleanPaid < 0 || cleanPaid > rentAmount) {
          throw new Error(`Paid amount (${formatPKR(cleanPaid)}) must be between PKR 0 and ${formatPKR(rentAmount)}.`);
        }
        const computed = computePaymentStatus(rentAmount, cleanPaid, dueDate);
        const paymentCode = generateCode('PAY');
        const auditEntry = `[${getTodayISO()}] Initial entry: ${formatPKR(cleanPaid)} recorded via ${input.paymentMethod} by ${actor.fullName}. Status: ${computed.status}. Balance: ${formatPKR(computed.remainingBalance)}.`;

        tx.set(paymentRef, {
          paymentCode,
          agreementId: input.agreement.id,
          propertyId: input.agreement.propertyId,
          propertyTitle: input.agreement.propertyTitle,
          ownerId: input.agreement.ownerId,
          ownerUid: input.agreement.ownerUid ?? '',
          tenantId: input.agreement.tenantId,
          tenantName: input.agreement.tenantName,
          tenantUid: input.agreement.tenantUid ?? '',
          managerId: input.agreement.managerId ?? '',
          rentMonth: input.rentMonth,
          dueDate,
          rentAmount,
          amountPaid: cleanPaid,
          remainingBalance: computed.remainingBalance,
          paymentDate: cleanPaid > 0 ? input.paymentDate || getTodayISO() : '',
          paymentMethod: input.paymentMethod,
          transactionRef: (input.transactionRef ?? '').trim().slice(0, 120),
          status: computed.status,
          notes: (input.notes ?? '').trim().slice(0, 1000),
          auditHistory: [auditEntry.slice(0, 400)],
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return computed;
      } else {
        const existingData = existingSnap.data() as RentPaymentRecord;
        const nextTotalPaid =
          input.mode === 'add_installment'
            ? Math.round(existingData.amountPaid + Number(input.paymentAmount))
            : Math.round(Number(input.paymentAmount));

        if (nextTotalPaid < 0 || nextTotalPaid > existingData.rentAmount) {
          throw new Error(
            `Total paid (${formatPKR(nextTotalPaid)}) cannot exceed monthly rent (${formatPKR(existingData.rentAmount)}). Remaining balance is ${formatPKR(existingData.remainingBalance)}.`
          );
        }

        const computed = computePaymentStatus(existingData.rentAmount, nextTotalPaid, existingData.dueDate);
        const delta = nextTotalPaid - existingData.amountPaid;
        const auditEntry = `[${getTodayISO()}] ${
          input.mode === 'add_installment' ? `Installment ${formatPKR(delta)}` : `Adjusted total to ${formatPKR(nextTotalPaid)}`
        } via ${input.paymentMethod} by ${actor.fullName}. Status: ${computed.status}. Balance: ${formatPKR(computed.remainingBalance)}.`;

        const prevAudit = Array.isArray(existingData.auditHistory) ? existingData.auditHistory : [];
        const nextAudit = [...prevAudit, auditEntry.slice(0, 400)].slice(-30);

        tx.update(paymentRef, {
          amountPaid: nextTotalPaid,
          remainingBalance: computed.remainingBalance,
          paymentDate: nextTotalPaid > 0 ? input.paymentDate || getTodayISO() : '',
          paymentMethod: input.paymentMethod,
          transactionRef: (input.transactionRef ?? existingData.transactionRef ?? '').trim().slice(0, 120),
          status: computed.status,
          notes: (input.notes ?? existingData.notes ?? '').trim().slice(0, 1000),
          auditHistory: nextAudit,
          updatedAt: serverTimestamp(),
        });
        return computed;
      }
    });

    await logActivity(
      actor,
      'Recorded rent payment',
      'Payments',
      paymentId,
      `${input.agreement.propertyTitle} (${input.rentMonth}) — ${resultStatus.status}, Remaining: ${formatPKR(resultStatus.remainingBalance)}`
    );

    if (input.agreement.tenantUid) {
      await createNotification(
        input.agreement.tenantUid,
        'Rent Payment Recorded',
        `Payment update for ${input.agreement.propertyTitle} (${input.rentMonth}): Status is ${resultStatus.status}. Remaining balance: ${formatPKR(resultStatus.remainingBalance)}.`,
        'payment',
        'payments'
      );
    }
    if (input.agreement.ownerUid) {
      await createNotification(
        input.agreement.ownerUid,
        'Rent Collection Update',
        `Rent update for ${input.agreement.propertyTitle} (${input.rentMonth}): ${resultStatus.status}.`,
        'payment',
        'payments'
      );
    }

    return paymentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, paymentPath);
  }
}

// ---------------------------------------------------------------------------
// Maintenance Requests
// ---------------------------------------------------------------------------
export async function submitMaintenanceRequest(
  actor: ActorContext,
  input: {
    property: PropertyRecord;
    tenantId: string;
    tenantName: string;
    tenantUid?: string;
    title: string;
    description: string;
    category: MaintenanceCategory;
    priority: MaintenancePriority;
    images: string[];
  }
): Promise<string> {
  const colPath = 'maintenanceRequests';
  try {
    const requestCode = generateCode('MNT');
    const today = getTodayISO();
    const created = await addDoc(collection(db, colPath), {
      requestCode,
      tenantId: input.tenantId,
      tenantName: input.tenantName.trim().slice(0, 120),
      tenantUid: (input.tenantUid ?? '').trim().slice(0, 128),
      propertyId: input.property.id,
      propertyTitle: input.property.title.trim().slice(0, 160),
      ownerId: input.property.ownerId,
      ownerUid: input.property.ownerUid ?? '',
      managerId: input.property.managerId ?? '',
      title: input.title.trim().slice(0, 160),
      description: input.description.trim().slice(0, 2000),
      category: input.category,
      priority: input.priority,
      requestDate: today,
      images: input.images.slice(0, 5),
      status: 'Submitted',
      resolutionNotes: '',
      history: [`[${today}] Request submitted by ${actor.fullName} (${input.priority} priority).`],
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logActivity(
      actor,
      'Submitted maintenance request',
      'Maintenance',
      created.id,
      `${requestCode}: ${input.title}`
    );

    if (input.property.managerId) {
      await createNotification(
        input.property.managerId,
        'New Maintenance Request',
        `${requestCode} (${input.priority}): ${input.title} at ${input.property.title}.`,
        'maintenance',
        'maintenance'
      );
    }
    if (input.property.ownerUid) {
      await createNotification(
        input.property.ownerUid,
        'Property Maintenance Logged',
        `${requestCode} submitted for ${input.property.title}: ${input.title}.`,
        'maintenance',
        'maintenance'
      );
    }

    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function updateMaintenanceStatus(
  actor: ActorContext,
  request: MaintenanceRequestRecord,
  updates: {
    status: MaintenanceStatus;
    priority: MaintenancePriority;
    managerId?: string;
    resolutionNotes: string;
  }
): Promise<void> {
  const path = `maintenanceRequests/${request.id}`;
  try {
    const today = getTodayISO();
    const prevHistory = Array.isArray(request.history) ? request.history : [];
    const entry = `[${today}] Status changed to ${updates.status} (${updates.priority}) by ${actor.fullName}.${
      updates.resolutionNotes ? ` Notes: ${updates.resolutionNotes.slice(0, 120)}` : ''
    }`;
    const nextHistory = [...prevHistory, entry.slice(0, 400)].slice(-30);

    await updateDoc(doc(db, 'maintenanceRequests', request.id), {
      status: updates.status,
      priority: updates.priority,
      managerId: (updates.managerId ?? request.managerId ?? '').trim().slice(0, 128),
      resolutionNotes: updates.resolutionNotes.trim().slice(0, 1500),
      history: nextHistory,
      updatedAt: serverTimestamp(),
    });

    await logActivity(
      actor,
      `Maintenance ${updates.status}`,
      'Maintenance',
      request.id,
      `${request.requestCode}: ${request.title}`
    );

    if (request.tenantUid) {
      await createNotification(
        request.tenantUid,
        'Maintenance Status Updated',
        `Your request ${request.requestCode} (${request.title}) is now "${updates.status}".`,
        'maintenance',
        'maintenance'
      );
    }
    if (request.ownerUid) {
      await createNotification(
        request.ownerUid,
        'Maintenance Update',
        `${request.requestCode} for ${request.propertyTitle} updated to "${updates.status}".`,
        'maintenance',
        'maintenance'
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// System Settings
// ---------------------------------------------------------------------------
export async function getSystemSettings(): Promise<SystemSettingsRecord | null> {
  const path = 'settings/system';
  try {
    const snap = await getDoc(doc(db, 'settings', 'system'));
    return snap.exists() ? (snap.data() as SystemSettingsRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSystemSettings(
  actor: ActorContext,
  data: {
    organizationName: string;
    defaultDueDay: number;
    gracePeriodDays: number;
    allowPublicRegistration: boolean;
  }
): Promise<void> {
  const path = 'settings/system';
  try {
    await setDoc(doc(db, 'settings', 'system'), {
      organizationName: data.organizationName.trim().slice(0, 160),
      defaultDueDay: Math.min(Math.max(Number(data.defaultDueDay), 1), 28),
      gracePeriodDays: Math.min(Math.max(Number(data.gracePeriodDays), 0), 30),
      allowPublicRegistration: data.allowPublicRegistration,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logActivity(actor, 'Updated system settings', 'Settings', 'system');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type { ActivityLogRecord };
