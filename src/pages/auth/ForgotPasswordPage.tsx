import React, { useState } from 'react';
import { Mail, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AL_FALAH_LOGO_URL } from '../../utils/format';
import { isValidEmail } from '../../utils/validation';
import { AUTH_PATHS } from '../../utils/authRoutes';

interface ForgotPasswordPageProps {
  returnPath?: string;
  onNavigatePath: (path: string) => void;
}

export function ForgotPasswordPage({
  returnPath = AUTH_PATHS.selection,
  onNavigatePath,
}: ForgotPasswordPageProps) {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src={AL_FALAH_LOGO_URL}
            alt="Al Falah Property Management Seal"
            className="h-20 w-20 object-contain mb-3"
          />
          <h1 className="text-2xl font-bold text-[#10264A]">Forgot Password</h1>
          <p className="text-sm text-[#718096] mt-1">
            Receive a secure password reset link via email
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg border border-[#D64545]/30 bg-[#D64545]/5 text-xs font-medium text-[#D64545]">
            {error}
          </div>
        )}

        {sent ? (
          <div className="text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#16865B]/10 text-[#16865B] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <p className="text-sm text-[#182235] leading-relaxed">
              If an account exists for <strong>{email}</strong>, a password
              reset link has been dispatched via Firebase Authentication.
            </p>
            <button
              type="button"
              onClick={() => onNavigatePath(returnPath)}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer"
            >
              Back to Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-semibold text-[#182235] mb-1.5"
              >
                Registered Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@alfalahpms.pk"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20 focus:border-[#173B69]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Sending Link...' : 'Send Reset Link'}
            </button>

            <button
              type="button"
              onClick={() => onNavigatePath(returnPath)}
              className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#718096] hover:text-[#10264A] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
