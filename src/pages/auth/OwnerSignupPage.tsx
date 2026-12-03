import React, { useState } from 'react';
import {
  Building2,
  Building,
  User,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AL_FALAH_LOGO_URL } from '../../utils/format';
import { isValidEmail, isValidPhone } from '../../utils/validation';
import { AUTH_PATHS } from '../../utils/authRoutes';

interface OwnerSignupPageProps {
  onNavigatePath: (path: string) => void;
}

export function OwnerSignupPage({ onNavigatePath }: OwnerSignupPageProps) {
  const { signupWithEmail, loginWithGoogle } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [invitationCode, setInvitationCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!isValidPhone(phone)) {
      setError('Please enter a valid phone number (7–16 digits).');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('You must accept the terms and conditions to register.');
      return;
    }

    setLoading(true);
    try {
      await signupWithEmail({
        fullName,
        email,
        phone,
        password,
        requestedRole: 'owner',
        invitationCode: invitationCode.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Owner account.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle('signup', 'owner', invitationCode.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
        <div className="bg-[#10264A] px-6 py-4 flex items-center justify-between border-b-2 border-[#D4A72C]">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
            <Building2 className="w-4 h-4 text-[#D4A72C]" />
            Property Owner Registration
          </span>
          <span className="text-[11px] font-mono text-slate-300">/owner/signup</span>
        </div>

        <div className="p-7 sm:p-8">
          <div className="flex flex-col items-center text-center mb-5">
            <img
              src={AL_FALAH_LOGO_URL}
              alt="Al Falah Property Management Seal"
              className="h-20 w-20 object-contain mb-3"
            />
            <h1 className="text-2xl font-bold text-[#10264A]">
              Create Property Owner Account
            </h1>
            <p className="text-xs sm:text-sm text-[#718096] mt-1">
              Register as a Property Owner in Al Falah Property Management System
            </p>
          </div>

          <div className="mb-5 p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E2E8F0] flex items-start gap-2.5 text-xs text-[#182235]">
            <ShieldCheck className="w-4 h-4 text-[#173B69] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Your account requires <strong>Administrator approval</strong> before Owner
              Dashboard access is unlocked. A verification link will also be sent to your
              email address to verify your inbox.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg border border-[#D64545]/30 bg-[#D64545]/5 text-xs font-medium text-[#D64545]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="owner-signup-name"
                  className="block text-xs font-semibold text-[#182235] mb-1.5"
                >
                  Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-signup-name"
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Muhammad Tariq"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="owner-signup-phone"
                  className="block text-xs font-semibold text-[#182235] mb-1.5"
                >
                  Phone Number *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-signup-phone"
                    type="tel"
                    required
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="owner-signup-email"
                  className="block text-xs font-semibold text-[#182235] mb-1.5"
                >
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-signup-email"
                    type="email"
                    required
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="owner-signup-code"
                  className="block text-xs font-semibold text-[#182235] mb-1.5"
                >
                  Property / Invitation Code (Optional)
                </label>
                <div className="relative">
                  <Building className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-signup-code"
                    type="text"
                    maxLength={64}
                    value={invitationCode}
                    onChange={(e) => setInvitationCode(e.target.value)}
                    placeholder="e.g. PROP-101 or invite code"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="owner-signup-password"
                  className="block text-xs font-semibold text-[#182235] mb-1.5"
                >
                  Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-signup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full pl-9 pr-9 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#182235] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="owner-signup-confirm"
                  className="block text-xs font-semibold text-[#182235] mb-1.5"
                >
                  Confirm Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-signup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#718096] cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 rounded border-[#CBD5E1] text-[#10264A] focus:ring-[#173B69]"
              />
              <span>
                I agree to the Al Falah Property Management System terms of service
                and property owner portal policies.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Creating Owner Account...' : 'Register Property Owner Account'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px bg-[#E2E8F0] flex-1" />
            <span className="text-xs text-[#718096]">or register with Google</span>
            <div className="h-px bg-[#E2E8F0] flex-1" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignup}
            className="w-full py-2.5 px-4 text-sm font-medium text-[#182235] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            Register as Property Owner with Google
          </button>

          <div className="mt-6 pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigatePath(AUTH_PATHS.selection)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#718096] hover:text-[#10264A] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Role Selection
            </button>
            <p className="text-[#718096]">
              Already registered?{' '}
              <button
                type="button"
                onClick={() => onNavigatePath(AUTH_PATHS.ownerLogin)}
                className="font-semibold text-[#173B69] hover:text-[#10264A] hover:underline cursor-pointer"
              >
                Owner Login
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
