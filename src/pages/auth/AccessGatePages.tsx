import React, { useState } from 'react';
import {
  ShieldAlert,
  MailCheck,
  Clock,
  LogOut,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AL_FALAH_LOGO_URL } from '../../utils/format';

export function AccountGateScreen() {
  const {
    firebaseUser,
    profile,
    pendingRegistration,
    resendVerification,
    refreshAuthUser,
    logout,
  } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const isEmailVerified = Boolean(firebaseUser?.emailVerified);
  const isStaffAccount =
    profile?.role === 'admin' || profile?.role === 'manager';

  const isRejected =
    profile?.status === 'rejected' ||
    pendingRegistration?.approvalStatus === 'rejected';

  const isInactive =
    profile?.status === 'inactive' ||
    pendingRegistration?.accountStatus === 'inactive';

  const isStaffAwaitingVerification = Boolean(
    isStaffAccount && profile?.status === 'active' && !isEmailVerified
  );

  const isPendingApproval =
    !isRejected &&
    !isInactive &&
    !isStaffAwaitingVerification &&
    (profile?.status === 'pending' ||
      pendingRegistration?.approvalStatus === 'pending_admin' ||
      !profile);

  const displayName =
    profile?.fullName ||
    pendingRegistration?.fullName ||
    firebaseUser?.displayName ||
    'Applicant';

  const displayEmail =
    profile?.email || pendingRegistration?.email || firebaseUser?.email || '';

  const resolvedRole =
    pendingRegistration?.requestedRole || profile?.requestedRole || profile?.role;
  const requestedRoleLabel =
    resolvedRole === 'owner'
      ? 'Property Owner'
      : resolvedRole === 'manager'
      ? 'Property Manager'
      : resolvedRole === 'admin'
      ? 'Administrator'
      : 'Tenant';

  const rejectionReason =
    profile?.rejectionReason || pendingRegistration?.rejectionReason || '';

  const handleResend = async () => {
    setBusy(true);
    setMessage('');
    try {
      await resendVerification();
      setMessage('Verification email sent. Please check your inbox and spam folder.');
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : 'Unable to send verification email.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setMessage('');
    try {
      await refreshAuthUser();
      setMessage('Account and verification status refreshed.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to refresh status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-[#E2E8F0] rounded-xl p-8 text-center">
        <img
          src={AL_FALAH_LOGO_URL}
          alt="Al Falah Property Management Seal"
          className="h-20 w-20 mx-auto object-contain mb-4"
        />

        {isRejected ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#D64545]/10 text-[#D64545] flex items-center justify-center mx-auto mb-3">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#10264A] mb-2">
              Registration Rejected
            </h1>
            <p className="text-sm text-[#718096] leading-relaxed mb-4">
              Your registration request for <strong>{displayEmail}</strong> was
              declined by the Al Falah Property Management Administrator.
            </p>
            {rejectionReason && (
              <p className="text-xs text-[#D64545] bg-[#D64545]/5 border border-[#D64545]/20 rounded-lg p-3 mb-4">
                Reason: {rejectionReason}
              </p>
            )}
          </>
        ) : isInactive ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#D64545]/10 text-[#D64545] flex items-center justify-center mx-auto mb-3">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#10264A] mb-2">
              Account Deactivated
            </h1>
            <p className="text-sm text-[#718096] leading-relaxed mb-5">
              Your account ({displayEmail}) is currently{' '}
              <strong className="text-[#D64545]">Inactive</strong>. Please contact
              the Al Falah Property Management Primary Administrator to restore access.
            </p>
          </>
        ) : isStaffAwaitingVerification ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#173B69]/10 text-[#173B69] flex items-center justify-center mx-auto mb-3">
              <MailCheck className="w-6 h-6" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D99A22] mb-1">
              Staff Security Requirement
            </p>
            <h1 className="text-xl font-bold text-[#10264A] mb-2">
              Verify Your Staff Email Address
            </h1>
            <p className="text-sm text-[#718096] leading-relaxed mb-5">
              {requestedRoleLabel} accounts must verify{' '}
              <strong className="text-[#182235]">{displayEmail}</strong> before
              accessing administrative operations.
            </p>
            {message && (
              <p className="text-xs font-medium text-[#173B69] bg-[#F5F7FB] border border-[#E2E8F0] rounded-lg p-3 mb-4">
                {message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleRefresh}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-4 h-4" />
                I Have Verified My Email
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleResend}
                className="px-4 py-2 text-sm font-medium text-[#182235] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg cursor-pointer disabled:opacity-50"
              >
                Resend Verification Email
              </button>
            </div>
          </>
        ) : isPendingApproval ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#D99A22]/10 text-[#D99A22] flex items-center justify-center mx-auto mb-3">
              <Clock className="w-6 h-6" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D99A22] mb-1">
              Account Pending Administrator Approval
            </p>
            <h1 className="text-xl font-bold text-[#10264A] mb-2">
              Waiting for Administrator Approval
            </h1>
            <p className="text-sm text-[#718096] leading-relaxed mb-5">
              Your {requestedRoleLabel} registration for{' '}
              <strong className="text-[#182235]">{displayName}</strong> (
              {displayEmail}) is waiting for review. Once approved by the
              Administrator, your portal access activates immediately.
            </p>

            {/* Independent Email Verification & Approval Status Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left mb-5">
              <div className="p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <p className="text-[11px] font-semibold text-[#718096]">
                  Email Verification
                </p>
                {isEmailVerified ? (
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16865B] mt-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D99A22] mt-1">
                    <MailCheck className="w-3.5 h-3.5" />
                    Not Verified Yet
                  </p>
                )}
              </div>
              <div className="p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0]">
                <p className="text-[11px] font-semibold text-[#718096]">
                  Admin Approval
                </p>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D99A22] mt-1">
                  <Clock className="w-3.5 h-3.5" />
                  Pending Review
                </p>
              </div>
            </div>

            {message && (
              <p className="text-xs font-medium text-[#173B69] bg-[#F5F7FB] border border-[#E2E8F0] rounded-lg p-3 mb-4">
                {message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleRefresh}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh Status
              </button>
              {!isEmailVerified && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResend}
                  className="px-4 py-2 text-sm font-medium text-[#182235] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Resend Verification Email
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#D64545]/10 text-[#D64545] flex items-center justify-center mx-auto mb-3">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#10264A] mb-2">
              Portal Access Unavailable
            </h1>
            <p className="text-sm text-[#718096] leading-relaxed mb-5">
              Your account status is currently{' '}
              <strong className="text-[#D64545] capitalize">
                {profile?.status ?? 'unavailable'}
              </strong>
              . Please contact your Al Falah Property Management Primary
              Administrator.
            </p>
          </>
        )}

        <div className="mt-6 pt-5 border-t border-[#E2E8F0] flex justify-center">
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#718096] hover:text-[#D64545] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

export function UnauthorizedPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center max-w-lg mx-auto my-12">
      <div className="w-12 h-12 rounded-xl bg-[#D64545]/10 text-[#D64545] flex items-center justify-center mx-auto mb-4">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h2 className="text-xl font-bold text-[#10264A] mb-2">
        Unauthorized Access
      </h2>
      <p className="text-sm text-[#718096] mb-6 leading-relaxed">
        Your current role does not have permission to view or modify this
        module. All restricted routes and Firestore collections are protected.
      </p>
      <button
        type="button"
        onClick={onBack}
        className="px-5 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer"
      >
        Return to Dashboard
      </button>
    </div>
  );
}
