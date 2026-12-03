import React, { useState } from 'react';
import {
  Building2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AL_FALAH_LOGO_URL } from '../../utils/format';
import { isValidEmail } from '../../utils/validation';
import { AUTH_PATHS, ROLE_DASHBOARD_PATHS } from '../../utils/authRoutes';

interface OwnerLoginPageProps {
  onNavigatePath: (path: string) => void;
}

export function OwnerLoginPage({ onNavigatePath }: OwnerLoginPageProps) {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) {
      setError('Please enter a valid Property Owner email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setLoading(true);
    try {
      await loginWithEmail(email, password, rememberMe, 'owner');
      onNavigatePath(ROLE_DASHBOARD_PATHS.owner);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle('login', 'owner');
      onNavigatePath(ROLE_DASHBOARD_PATHS.owner);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
        <div className="bg-[#10264A] px-6 py-4 flex items-center justify-between border-b-2 border-[#D4A72C]">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
            <Building2 className="w-4 h-4 text-[#D4A72C]" />
            Property Owner Portal
          </span>
          <span className="text-[11px] font-mono text-slate-300">/owner/login</span>
        </div>

        <div className="p-7 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <img
              src={AL_FALAH_LOGO_URL}
              alt="Al Falah Property Management Seal"
              className="h-20 w-20 object-contain mb-3"
            />
            <h1 className="text-2xl font-bold text-[#10264A]">
              Property Owner Login
            </h1>
            <p className="text-xs sm:text-sm text-[#718096] mt-1">
              Access your properties, occupancy overview, PKR rent collections, and reports
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg border border-[#D64545]/30 bg-[#D64545]/5 text-xs font-medium text-[#D64545] leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm font-semibold text-[#10264A] bg-white border-2 border-[#D4A72C] hover:bg-[#F5F7FB] rounded-lg transition-colors cursor-pointer disabled:opacity-60 mb-4"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span>Sign in as Property Owner with Google</span>
          </button>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px bg-[#E2E8F0] flex-1" />
            <span className="text-xs text-[#718096]">or sign in with email</span>
            <div className="h-px bg-[#E2E8F0] flex-1" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="owner-email"
                className="block text-xs font-semibold text-[#182235] mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="owner-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@example.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white text-[#182235] focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="owner-password"
                  className="block text-xs font-semibold text-[#182235]"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onNavigatePath(`${AUTH_PATHS.forgotPassword}?from=owner`)
                  }
                  className="text-xs font-medium text-[#173B69] hover:text-[#10264A] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="owner-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white text-[#182235] focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#182235] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#718096] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-[#CBD5E1] text-[#10264A] focus:ring-[#173B69]"
              />
              Remember me on this device
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? 'Authenticating...' : 'Login to Owner Dashboard'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-center text-xs text-[#718096] mt-5">
            New Property Owner?{' '}
            <button
              type="button"
              onClick={() => onNavigatePath(AUTH_PATHS.ownerSignup)}
              className="font-semibold text-[#173B69] hover:text-[#10264A] hover:underline cursor-pointer"
            >
              Register Owner Account
            </button>
          </p>

          <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex justify-center">
            <button
              type="button"
              onClick={() => onNavigatePath(AUTH_PATHS.selection)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#718096] hover:text-[#10264A] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Role Selection
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
