import React, { useState } from 'react';
import {
  User,
  Phone,
  Mail,
  KeyRound,
  Upload,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ui/ToastContext';
import { StatusText } from '../../components/ui/StatusText';
import { updateOwnProfile, uploadFileToStorage } from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { formatDate } from '../../utils/format';
import { isValidPhone, validateUploadFile } from '../../utils/validation';

export function ProfilePage() {
  const {
    profile,
    firebaseUser,
    requestPasswordReset,
    resendVerification,
    refreshAuthUser,
  } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [verBusy, setVerBusy] = useState(false);

  const isEmailVerified = Boolean(firebaseUser?.emailVerified);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (fullName.trim().length < 2) {
      showToast('Full name must be at least 2 characters.', 'error');
      return;
    }
    if (phone && !isValidPhone(phone)) {
      showToast('Please enter a valid phone number.', 'error');
      return;
    }

    setSaving(true);
    try {
      await updateOwnProfile(profile.uid, {
        fullName,
        phone,
        avatarUrl,
      });
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    const errMsg = validateUploadFile(
      file,
      ['image/jpeg', 'image/png', 'image/webp'],
      3
    );
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadFileToStorage(file, `profiles/${profile.uid}`);
      setAvatarUrl(url);
      await updateOwnProfile(profile.uid, { fullName, phone, avatarUrl: url });
      showToast('Profile photo uploaded.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Storage upload failed.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleResetPasswordEmail = async () => {
    if (!profile?.email) return;
    try {
      await requestPasswordReset(profile.email);
      showToast(`Password reset email sent to ${profile.email}.`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleResendVerification = async () => {
    setVerBusy(true);
    try {
      await resendVerification();
      showToast(
        `Verification link sent to ${profile?.email ?? 'your email'}.`,
        'success'
      );
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setVerBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    setVerBusy(true);
    try {
      await refreshAuthUser();
      showToast('Email verification status refreshed.', 'info');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setVerBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={profile?.fullName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-[#E2E8F0]"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#10264A] text-white flex items-center justify-center text-lg font-bold">
              {(profile?.fullName ?? 'U').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="text-lg font-bold text-[#10264A]">
              {profile?.fullName}
            </h2>
            <p className="text-xs text-[#718096]">
              <span className="capitalize font-semibold text-[#173B69]">
                {profile?.role}
              </span>{' '}
              · Member since {formatDate(profile?.createdAt)}
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <StatusText status={profile?.status ?? 'active'} />
              <span
                className={`text-xs font-semibold ${
                  isEmailVerified ? 'text-[#16865B]' : 'text-[#D99A22]'
                }`}
              >
                · Email {isEmailVerified ? 'Verified' : 'Not Verified'}
              </span>
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#10264A] bg-[#F5F7FB] border border-[#CBD5E1] rounded-lg hover:bg-slate-100 cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          {uploading ? 'Uploading...' : 'Upload Photo'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarUpload}
            className="hidden"
            disabled={uploading}
          />
        </label>
      </div>

      {!isEmailVerified && (
        <div className="bg-[#D4A72C]/10 border border-[#D4A72C]/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-[#182235]">
            <MailCheck className="w-4 h-4 text-[#D99A22] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Your portal account is active, and your email address (
              <strong>{profile?.email}</strong>) is currently{' '}
              <strong>Not Verified</strong>. You can verify your inbox anytime.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={verBusy}
              onClick={handleResendVerification}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              Send Verification Email
            </button>
            <button
              type="button"
              disabled={verBusy}
              onClick={handleRefreshVerification}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#10264A] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
        <h3 className="text-base font-bold text-[#10264A] mb-4">
          Personal Information
        </h3>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1.5">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1.5">
                Email Address ({isEmailVerified ? 'Verified' : 'Not Verified'})
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  disabled
                  value={profile?.email ?? ''}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#E2E8F0] bg-[#F5F7FB] text-[#718096] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1.5">
                System User UID
              </label>
              <input
                type="text"
                disabled
                value={firebaseUser?.uid ?? ''}
                className="w-full px-3 py-2 text-xs font-mono border border-[#E2E8F0] bg-[#F5F7FB] text-[#718096] rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={handleResetPasswordEmail}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#173B69] border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Send Password Reset Email
            </button>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
