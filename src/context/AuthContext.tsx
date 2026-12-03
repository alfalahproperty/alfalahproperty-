import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  confirmPasswordReset,
  verifyPasswordResetCode,
  sendEmailVerification,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  PendingRegistrationRecord,
  UserProfile,
  UserRole,
} from '../types/pms';
import { ROLE_LABELS, ROLE_LOGIN_PATHS } from '../utils/authRoutes';

export const PRIMARY_ADMIN_EMAIL = 'ahamvhaag@gmail.com';

export function isPrimaryAdminEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  pendingRegistration: PendingRegistrationRecord | null;
  authReady: boolean;
  profileLoading: boolean;
  loginWithEmail: (
    email: string,
    password: string,
    rememberMe: boolean,
    expectedRole: UserRole
  ) => Promise<UserRole>;
  loginWithGoogle: (
    mode: 'login' | 'signup',
    expectedRole: UserRole,
    invitationCode?: string
  ) => Promise<UserRole>;
  signupWithEmail: (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    requestedRole: 'owner' | 'tenant';
    invitationCode?: string;
  }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  verifyResetCode: (oobCode: string) => Promise<string>;
  confirmReset: (oobCode: string, newPassword: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists. Please sign in on your role login page.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completion.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Firebase Console → Authentication → Sign-in method → Email/Password → Enable → Save). You can also use Google Sign-In.';
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code':
      return 'This password reset link is invalid or has expired. Please request a new reset link.';
    default:
      return err instanceof Error ? err.message : 'Authentication error occurred.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authTick, setAuthTick] = useState(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pendingRegistration, setPendingRegistration] =
    useState<PendingRegistrationRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);

  const loginInProgressRef = useRef(false);
  const unsubProfileRef = useRef<(() => void) | null>(null);
  const unsubPendingRef = useRef<(() => void) | null>(null);

  const clearDocListeners = () => {
    if (unsubProfileRef.current) {
      unsubProfileRef.current();
      unsubProfileRef.current = null;
    }
    if (unsubPendingRef.current) {
      unsubPendingRef.current();
      unsubPendingRef.current = null;
    }
  };

  const attachUserListeners = (user: User) => {
    clearDocListeners();

    const pendingPath = `pendingRegistrations/${user.uid}`;
    const pendingRef = doc(db, 'pendingRegistrations', user.uid);
    unsubPendingRef.current = onSnapshot(
      pendingRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setPendingRegistration({
            id: snapshot.id,
            ...(snapshot.data() as Omit<PendingRegistrationRecord, 'id'>),
          });
        } else {
          setPendingRegistration(null);
        }
      },
      (error) => {
        console.warn('Pending registration listener note:', pendingPath, error.message);
      }
    );

    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);

    unsubProfileRef.current = onSnapshot(
      userRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setProfile({
            id: snapshot.id,
            ...(snapshot.data() as Omit<UserProfile, 'id'>),
          });
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, userPath);
      }
    );
  };

  const syncRegistrationRecords = async (
    user: User,
    fallbackRole?: 'owner' | 'tenant'
  ): Promise<void> => {
    const isAdminEmail = isPrimaryAdminEmail(user.email);

    if (user.emailVerified) {
      await user.getIdToken(true);
    } else if (isAdminEmail) {
      return;
    }

    const pendingRef = doc(db, 'pendingRegistrations', user.uid);
    const userRef = doc(db, 'users', user.uid);

    const [pendingSnap, userSnap] = await Promise.all([
      getDoc(pendingRef).catch(() => null),
      getDoc(userRef),
    ]);

    if (isAdminEmail && user.emailVerified) {
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          fullName: (user.displayName || 'Al Falah Primary Administrator').slice(0, 120),
          email: (user.email ?? '').slice(0, 160),
          phone: (user.phoneNumber ?? '').slice(0, 30),
          role: 'admin',
          requestedRole: 'owner',
          status: 'active',
          avatarUrl: (user.photoURL ?? '').slice(0, 500),
          linkedRecordId: '',
          invitationCode: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingData = userSnap.data() as UserProfile;
        if (existingData.role !== 'admin' || existingData.status !== 'active') {
          await updateDoc(userRef, {
            role: 'admin',
            status: 'active',
            updatedAt: serverTimestamp(),
          });
        }
      }
      return;
    }

    const resolvedRequestedRole: 'owner' | 'tenant' | undefined = fallbackRole;

    if (pendingSnap?.exists()) {
      const regData = pendingSnap.data() as PendingRegistrationRecord;
      if (
        user.emailVerified &&
        !regData.emailVerified &&
        (regData.approvalStatus === 'pending_admin' ||
          regData.approvalStatus === 'approved')
      ) {
        await updateDoc(pendingRef, {
          emailVerified: true,
          accountStatus:
            regData.approvalStatus === 'pending_admin'
              ? 'pending_admin_approval'
              : regData.accountStatus,
          updatedAt: serverTimestamp(),
        });
      }
      if (!userSnap.exists()) {
        const nextStatus =
          regData.approvalStatus === 'approved'
            ? regData.accountStatus === 'inactive'
              ? 'inactive'
              : 'active'
            : regData.approvalStatus === 'rejected'
            ? 'rejected'
            : 'pending';
        await setDoc(userRef, {
          uid: user.uid,
          fullName: regData.fullName.slice(0, 120),
          email: regData.email.slice(0, 160),
          phone: regData.phone.slice(0, 30),
          role: regData.requestedRole,
          requestedRole: regData.requestedRole,
          status: nextStatus,
          avatarUrl: (user.photoURL ?? '').slice(0, 500),
          linkedRecordId: regData.linkedRecordId ?? '',
          invitationCode: (regData.invitationCode ?? '').slice(0, 64),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (!userSnap.exists() && resolvedRequestedRole) {
      await setDoc(userRef, {
        uid: user.uid,
        fullName: (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120),
        email: (user.email ?? '').slice(0, 160),
        phone: (user.phoneNumber ?? '').slice(0, 30),
        role: resolvedRequestedRole,
        requestedRole: resolvedRequestedRole,
        status: 'pending',
        avatarUrl: (user.photoURL ?? '').slice(0, 500),
        linkedRecordId: '',
        invitationCode: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (loginInProgressRef.current) {
        return;
      }

      clearDocListeners();
      setFirebaseUser(user);

      if (!user) {
        setProfile(null);
        setPendingRegistration(null);
        setProfileLoading(false);
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      setAuthReady(true);

      try {
        await syncRegistrationRecords(user);
      } catch (err) {
        console.warn('Auth state sync warning:', err);
      }

      attachUserListeners(user);
    });

    return () => {
      clearDocListeners();
      unsubAuth();
    };
  }, []);

  const verifyAndCommitLogin = async (
    user: User,
    expectedRole: UserRole,
    mode: 'login' | 'signup',
    invitationCode?: string
  ): Promise<UserRole> => {
    const isAdminEmail = isPrimaryAdminEmail(user.email);
    const pendingRef = doc(db, 'pendingRegistrations', user.uid);
    const userRef = doc(db, 'users', user.uid);

    if (mode === 'signup') {
      if (expectedRole !== 'owner' && expectedRole !== 'tenant') {
        await signOut(auth);
        throw new Error(
          'Public registration is strictly limited to Property Owner and Tenant accounts.'
        );
      }
      if (isAdminEmail) {
        await signOut(auth);
        throw new Error(
          `This email belongs to the Primary Administrator. Please sign in at ${ROLE_LOGIN_PATHS.admin}.`
        );
      }

      const [userSnap, pendingSnap] = await Promise.all([
        getDoc(userRef),
        getDoc(pendingRef).catch(() => null),
      ]);

      if (userSnap.exists()) {
        const existingData = userSnap.data() as UserProfile;
        if (existingData.role !== expectedRole) {
          await signOut(auth);
          throw new Error(
            `This account is already registered as ${ROLE_LABELS[existingData.role]}. Please sign in at ${ROLE_LOGIN_PATHS[existingData.role]}.`
          );
        }
      } else if (pendingSnap?.exists()) {
        const regData = pendingSnap.data() as PendingRegistrationRecord;
        if (regData.requestedRole !== expectedRole) {
          await signOut(auth);
          throw new Error(
            `This email already has a pending ${ROLE_LABELS[regData.requestedRole]} registration. Please use ${ROLE_LOGIN_PATHS[regData.requestedRole]}.`
          );
        }
      } else {
        if (user.emailVerified) {
          await user.getIdToken(true);
        }
        await setDoc(pendingRef, {
          uid: user.uid,
          fullName: (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120),
          email: (user.email ?? '').slice(0, 160),
          phone: (user.phoneNumber || '+92 000 0000000').slice(0, 30),
          requestedRole: expectedRole,
          invitationCode: (invitationCode ?? '').trim().slice(0, 64),
          emailVerified: Boolean(user.emailVerified),
          approvalStatus: 'pending_admin',
          accountStatus: user.emailVerified
            ? 'pending_admin_approval'
            : 'awaiting_email_verification',
          approvedBy: '',
          rejectedBy: '',
          rejectionReason: '',
          linkedRecordId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(userRef, {
          uid: user.uid,
          fullName: (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120),
          email: (user.email ?? '').slice(0, 160),
          phone: (user.phoneNumber ?? '').slice(0, 30),
          role: expectedRole,
          requestedRole: expectedRole,
          status: 'pending',
          avatarUrl: (user.photoURL ?? '').slice(0, 500),
          linkedRecordId: '',
          invitationCode: (invitationCode ?? '').trim().slice(0, 64),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setFirebaseUser(user);
      setAuthTick((t) => t + 1);
      attachUserListeners(user);
      return expectedRole;
    }

    // Strict login role verification
    if (expectedRole === 'admin') {
      if (!isAdminEmail) {
        await signOut(auth);
        throw new Error(
          'Access denied: Only the authorized Primary Administrator email can sign in on the Administrator Login page.'
        );
      }
      if (!user.emailVerified) {
        await signOut(auth);
        throw new Error(
          'Administrator email address must be verified before signing in.'
        );
      }
      await syncRegistrationRecords(user);
      setFirebaseUser(user);
      setAuthTick((t) => t + 1);
      attachUserListeners(user);
      return 'admin';
    }

    // Non-admin portals must NEVER allow Primary Administrator to log in there
    if (isAdminEmail) {
      await signOut(auth);
      throw new Error(
        `Access denied: This account is the Primary Administrator. Please sign in at ${ROLE_LOGIN_PATHS.admin}.`
      );
    }

    const [userSnap, pendingSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(pendingRef).catch(() => null),
    ]);

    if (userSnap.exists()) {
      const existingData = userSnap.data() as UserProfile;
      if (existingData.role !== expectedRole) {
        await signOut(auth);
        throw new Error(
          `Access denied: Your account is registered as ${ROLE_LABELS[existingData.role]}. Please sign in through ${ROLE_LOGIN_PATHS[existingData.role]}.`
        );
      }
      await syncRegistrationRecords(user, existingData.requestedRole);
      setFirebaseUser(user);
      setAuthTick((t) => t + 1);
      attachUserListeners(user);
      return existingData.role;
    }

    if (pendingSnap?.exists()) {
      const regData = pendingSnap.data() as PendingRegistrationRecord;
      if (regData.requestedRole !== expectedRole) {
        await signOut(auth);
        throw new Error(
          `Access denied: This registration is for the ${ROLE_LABELS[regData.requestedRole]} portal. Please sign in at ${ROLE_LOGIN_PATHS[regData.requestedRole]}.`
        );
      }
      await syncRegistrationRecords(user, regData.requestedRole);
      setFirebaseUser(user);
      setAuthTick((t) => t + 1);
      attachUserListeners(user);
      return regData.requestedRole;
    }

    // No profile and no pending registration
    if (expectedRole === 'manager') {
      await signOut(auth);
      throw new Error(
        'No Property Manager account found for this email. Property Manager accounts must be created and authorized by the Primary Administrator.'
      );
    }

    await signOut(auth);
    throw new Error(
      `No ${ROLE_LABELS[expectedRole]} account found for this email. Please register first at ${
        expectedRole === 'owner' ? '/owner/signup' : '/tenant/signup'
      }.`
    );
  };

  const loginWithEmail = async (
    email: string,
    password: string,
    rememberMe: boolean,
    expectedRole: UserRole
  ): Promise<UserRole> => {
    loginInProgressRef.current = true;
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      return await verifyAndCommitLogin(cred.user, expectedRole, 'login');
    } catch (err) {
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
        setFirebaseUser(null);
        setProfile(null);
        setPendingRegistration(null);
      }
      throw new Error(formatFirebaseAuthError(err));
    } finally {
      loginInProgressRef.current = false;
    }
  };

  const loginWithGoogle = async (
    mode: 'login' | 'signup',
    expectedRole: UserRole,
    invitationCode?: string
  ): Promise<UserRole> => {
    loginInProgressRef.current = true;
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithPopup(auth, googleProvider);
      return await verifyAndCommitLogin(cred.user, expectedRole, mode, invitationCode);
    } catch (err) {
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
        setFirebaseUser(null);
        setProfile(null);
        setPendingRegistration(null);
      }
      throw new Error(formatFirebaseAuthError(err));
    } finally {
      loginInProgressRef.current = false;
    }
  };

  const signupWithEmail = async (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    requestedRole: 'owner' | 'tenant';
    invitationCode?: string;
  }) => {
    loginInProgressRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        input.email.trim(),
        input.password
      );
      await updateProfile(cred.user, {
        displayName: input.fullName.trim().slice(0, 120),
      });

      const cleanName = input.fullName.trim().slice(0, 120);
      const cleanEmail = input.email.trim().slice(0, 160);
      const cleanPhone = input.phone.trim().slice(0, 30);
      const cleanInvite = (input.invitationCode ?? '').trim().slice(0, 64);

      await setDoc(doc(db, 'pendingRegistrations', cred.user.uid), {
        uid: cred.user.uid,
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        requestedRole: input.requestedRole,
        invitationCode: cleanInvite,
        emailVerified: Boolean(cred.user.emailVerified),
        approvalStatus: 'pending_admin',
        accountStatus: cred.user.emailVerified
          ? 'pending_admin_approval'
          : 'awaiting_email_verification',
        approvedBy: '',
        rejectedBy: '',
        rejectionReason: '',
        linkedRecordId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        role: input.requestedRole,
        requestedRole: input.requestedRole,
        status: 'pending',
        avatarUrl: '',
        linkedRecordId: '',
        invitationCode: cleanInvite,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await sendEmailVerification(cred.user);
      } catch (verErr) {
        console.warn('Initial verification email delivery notice:', verErr);
      }

      setFirebaseUser(cred.user);
      setAuthTick((t) => t + 1);
      attachUserListeners(cred.user);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    } finally {
      loginInProgressRef.current = false;
    }
  };

  const requestPasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  };

  const verifyResetCode = async (oobCode: string) => {
    try {
      return await verifyPasswordResetCode(auth, oobCode);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  };

  const confirmReset = async (oobCode: string, newPassword: string) => {
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  };

  const resendVerification = async () => {
    if (!auth.currentUser) throw new Error('No authenticated user.');
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  };

  const refreshAuthUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const current = auth.currentUser;
    setFirebaseUser(current);
    setAuthTick((t) => t + 1);
    if (current) {
      await syncRegistrationRecords(current);
      attachUserListeners(current);
    }
  };

  const logout = async () => {
    clearDocListeners();
    await signOut(auth);
    setProfile(null);
    setPendingRegistration(null);
    setFirebaseUser(null);
    setAuthTick((t) => t + 1);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <AuthContext.Provider
      key={authTick}
      value={{
        firebaseUser,
        profile,
        pendingRegistration,
        authReady,
        profileLoading,
        loginWithEmail,
        loginWithGoogle,
        signupWithEmail,
        requestPasswordReset,
        verifyResetCode,
        confirmReset,
        resendVerification,
        refreshAuthUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
