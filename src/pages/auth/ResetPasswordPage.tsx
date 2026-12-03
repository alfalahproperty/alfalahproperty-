import React, { useEffect, useState } from 'react';
import { Lock, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AL_FALAH_LOGO_URL } from '../../utils/format';

interface ResetPasswordPageProps {
  oobCode: string;
  onComplete: () => void;
}

export function ResetPasswordPage({ oobCode, onComplete }: ResetPasswordPageProps) {
  const { verifyResetCode, confirmReset } = useAuth();
  const [targetEmail, setTargetEmail] = useState('');
  const [verifying, setVerifying] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    verifyResetCode(oobCode)
      .then((email) => {
        if (active) {
          setTargetEmail(email);
          setVerifying(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Invalid reset code.');
          setVerifying(false);
        }
      });
    return () => {
      active = false;
    };
  }, [oobCode, verifyResetCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await confirmReset(oobCode, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password.');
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
          <h1 className="text-2xl font-bold text-[#10264A]">Reset Password</h1>
          {targetEmail && (
            <p className="text-xs text-[#718096] mt-1">Account: {targetEmail}</p>
          )}
        </div>

        {verifying ? (
          <p className="text-sm text-center text-[#718096]">
            Verifying password reset link...
          </p>
        ) : done ? (
          <div className="text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#16865B]/10 text-[#16865B] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <p className="text-sm text-[#182235]">
              Your password has been updated successfully. You may now sign in.
            </p>
            <button
              type="button"
              onClick={onComplete}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer"
            >
              Proceed to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg border border-[#D64545]/30 bg-[#D64545]/5 text-xs font-medium text-[#D64545]">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1.5">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 text-sm border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#718096] cursor-pointer"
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
              <label className="block text-xs font-semibold text-[#182235] mb-1.5">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || Boolean(error && !targetEmail)}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
