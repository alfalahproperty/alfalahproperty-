import React from 'react';
import { AL_FALAH_LOGO_URL } from '../utils/format';
import { extractErrorMessage } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Uncaught application error:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      const message = extractErrorMessage(
        this.state.error,
        'An unexpected error interrupted this view.'
      );
      return (
        <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E2E8F0] rounded-xl p-8 text-center">
            <img
              src={AL_FALAH_LOGO_URL}
              alt="Al Falah Property Management Seal"
              className="h-16 w-auto mx-auto mb-5 object-contain"
            />
            <h1 className="text-xl font-bold text-[#10264A] mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-[#718096] mb-6 leading-relaxed">{message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#10264A] rounded-lg hover:bg-[#173B69] transition-colors cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
